const fs = require('node:fs');
const path = require('node:path');
const {
  createRunOncePlugin,
  withAppBuildGradle,
  withDangerousMod,
  withMainApplication,
  withPodfile,
  withXcodeProject,
} = require('expo/config-plugins');

const ANDROID_PACKAGE = 'org.clearsign.mobile.vision';
const FRAME_PROCESSOR_NAME = 'poseLandmarker';
const MEDIAPIPE_POD = "pod 'MediaPipeTasksVision', '~> 0.10.14'";

function copyRequired(source, destination, label) {
  if (!fs.existsSync(source)) {
    throw new Error(
      `ClearSign native build is missing ${label}: ${source}. Run "npm run models:download" from mobile/ and retry.`,
    );
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function addAndroidGradleDependency(config) {
  return withAppBuildGradle(config, (mod) => {
    let gradle = mod.modResults.contents;
    if (!gradle.includes('com.google.mediapipe:tasks-vision')) {
      gradle = gradle.replace(
        /dependencies\s*\{/,
        (match) => `${match}\n    implementation 'com.google.mediapipe:tasks-vision:0.10.29'`,
      );
    }
    if (!gradle.includes('noCompress += "task"')) {
      gradle = gradle.replace(
        /android\s*\{/,
        (match) => `${match}\n    androidResources {\n        noCompress += "task"\n    }`,
      );
    }
    mod.modResults.contents = gradle;
    return mod;
  });
}

function registerAndroidFrameProcessor(config) {
  return withMainApplication(config, (mod) => {
    let source = mod.modResults.contents;
    if (source.includes('FrameProcessorPluginRegistry.addFrameProcessorPlugin')) {
      return mod;
    }

    source = source.replace(
      /^(package [^\n]+\n)/m,
      `$1\nimport com.mrousavy.camera.frameprocessors.FrameProcessorPluginRegistry\nimport ${ANDROID_PACKAGE}.PoseLandmarkerFrameProcessorPlugin\n`,
    );

    const registration = `
  companion object {
    init {
      FrameProcessorPluginRegistry.addFrameProcessorPlugin("${FRAME_PROCESSOR_NAME}") { proxy, options ->
        PoseLandmarkerFrameProcessorPlugin(proxy, options)
      }
    }
  }
`;
    const closingBrace = source.lastIndexOf('\n}');
    if (closingBrace < 0) {
      throw new Error('Could not locate the MainApplication Kotlin class closing brace for MediaPipe registration.');
    }
    source = source.slice(0, closingBrace) + registration + source.slice(closingBrace);
    mod.modResults.contents = source;
    return mod;
  });
}

function addIosPodAndLinkerFix(config) {
  return withPodfile(config, (mod) => {
    let podfile = mod.modResults.contents;
    if (!podfile.includes('MediaPipeTasksVision')) {
      const targetMatch = podfile.match(/target ['"][^'"]+['"] do\n/);
      if (!targetMatch || targetMatch.index == null) {
        throw new Error('Could not locate the iOS app target in Podfile to add MediaPipeTasksVision.');
      }
      const insertAt = targetMatch.index + targetMatch[0].length;
      podfile = podfile.slice(0, insertAt) + `  ${MEDIAPIPE_POD}\n` + podfile.slice(insertAt);
    }

    if (!podfile.includes('CLEAR_SIGN_MEDIAPIPE_LINKER_FIX')) {
      const postInstallAt = podfile.indexOf('react_native_post_install(');
      if (postInstallAt < 0) {
        throw new Error('Could not locate react_native_post_install in Podfile to apply MediaPipe linker settings.');
      }
      const postInstallEnd = podfile.indexOf('\n  end', postInstallAt);
      if (postInstallEnd < 0) {
        throw new Error('Could not locate the post_install block end in Podfile.');
      }
      const fix = String.raw`
    # CLEAR_SIGN_MEDIAPIPE_LINKER_FIX: MediaPipe's static xcframeworks need framework linking.
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        build_config.build_settings['CLANG_CXX_LANGUAGE_STANDARD'] = 'c++20'
        build_config.build_settings['CLANG_CXX_LIBRARY'] = 'libc++'
      end
    end

    xcf_vision = '${PODS_ROOT}/MediaPipeTasksVision/frameworks/MediaPipeTasksVision.xcframework'
    xcf_common = '${PODS_ROOT}/MediaPipeTasksCommon/frameworks/MediaPipeTasksCommon.xcframework'
    Dir.glob(File.join(installer.sandbox.root, 'Target Support Files', 'Pods-ClearSign', '*.xcconfig')).each do |xcconfig_path|
      contents = File.read(xcconfig_path)
      contents = contents.gsub('-l"MediaPipeTasksCommon"', '-framework "MediaPipeTasksCommon"')
      contents = contents.gsub('-l"MediaPipeTasksVision"', '-framework "MediaPipeTasksVision"')
      unless contents.include?('MediaPipeTasksVision.xcframework/ios-arm64')
        contents += "\\nFRAMEWORK_SEARCH_PATHS = $(inherited) \"#{xcf_vision}/ios-arm64\" \"#{xcf_common}/ios-arm64\""
      end
      File.write(xcconfig_path, contents)
    end

    Dir.glob(File.join(installer.sandbox.root, 'Target Support Files', '**', '*.xcconfig')).each do |xcconfig_path|
      contents = File.read(xcconfig_path)
      patched = contents.gsub(/CLANG_CXX_LANGUAGE_STANDARD = (?:\"?(?:gnu\\+\\+14|gnu\\+\\+17|c\\+\\+14|c\\+\\+17)\"?)/, 'CLANG_CXX_LANGUAGE_STANDARD = c++20')
      File.write(xcconfig_path, patched) if patched != contents
    end
`;
      podfile = podfile.slice(0, postInstallEnd) + fix + podfile.slice(postInstallEnd);
    }
    mod.modResults.contents = podfile;
    return mod;
  });
}

function addIosSourcesToProject(config) {
  return withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const target = project.getFirstTarget().uuid;
    const sourceFiles = [
      'ClearSign/PoseLandmarkerPlugin.swift',
      'ClearSign/PoseLandmarkerPlugin.m',
    ];
    for (const file of sourceFiles) {
      if (!project.hasFile(file)) {
        project.addSourceFile(file, { target }, 'ClearSign');
      }
    }
    for (const file of [
      'ClearSign/pose_landmarker_lite.task',
      'ClearSign/hand_landmarker.task',
    ]) {
      if (!project.hasFile(file)) {
        project.addResourceFile(file, { target }, 'ClearSign');
      }
    }

    const targetInfo = project.pbxNativeTargetSection()[target];
    const configList = project.pbxXCConfigurationList()[targetInfo.buildConfigurationList];
    for (const entry of configList.buildConfigurations) {
      const buildConfig = project.pbxXCBuildConfigurationSection()[entry.value];
      buildConfig.buildSettings.SWIFT_OBJC_BRIDGING_HEADER = '"$(SRCROOT)/ClearSign/BridgingHeader.h"';
      buildConfig.buildSettings.IPHONEOS_DEPLOYMENT_TARGET = '15.1';
    }
    return mod;
  });
}

function withClearSignMediaPipe(config) {
  config = addAndroidGradleDependency(config);
  config = registerAndroidFrameProcessor(config);
  config = addIosPodAndLinkerFix(config);
  config = addIosSourcesToProject(config);

  config = withDangerousMod(config, ['android', async (mod) => {
    const projectRoot = mod.modRequest.platformProjectRoot;
    const sourceRoot = path.resolve(mod.modRequest.projectRoot, 'modules/mediapipe-native/android');
    const javaDirectory = path.join(projectRoot, 'app/src/main/java/org/clearsign/mobile/vision');
    copyRequired(
      path.join(sourceRoot, 'PoseLandmarkerFrameProcessorPlugin.kt'),
      path.join(javaDirectory, 'PoseLandmarkerFrameProcessorPlugin.kt'),
      'the Kotlin MediaPipe frame processor source',
    );
    const assetDirectory = path.join(projectRoot, 'app/src/main/assets');
    copyRequired(
      path.resolve(mod.modRequest.projectRoot, 'assets/models/pose_landmarker_lite.task'),
      path.join(assetDirectory, 'pose_landmarker_lite.task'),
      'pose_landmarker_lite.task',
    );
    copyRequired(
      path.resolve(mod.modRequest.projectRoot, 'assets/models/hand_landmarker.task'),
      path.join(assetDirectory, 'hand_landmarker.task'),
      'hand_landmarker.task',
    );
    return mod;
  }]);

  config = withDangerousMod(config, ['ios', async (mod) => {
    const projectRoot = mod.modRequest.platformProjectRoot;
    const appName = mod.modRequest.projectName || 'ClearSign';
    const sourceRoot = path.resolve(mod.modRequest.projectRoot, 'modules/mediapipe-native/ios');
    const appDirectory = path.join(projectRoot, appName);
    for (const file of ['PoseLandmarkerPlugin.swift', 'PoseLandmarkerPlugin.m', 'BridgingHeader.h']) {
      copyRequired(path.join(sourceRoot, file), path.join(appDirectory, file), `the iOS ${file} source`);
    }
    const modelDirectory = path.resolve(mod.modRequest.projectRoot, 'assets/models');
    copyRequired(path.join(modelDirectory, 'pose_landmarker_lite.task'), path.join(appDirectory, 'pose_landmarker_lite.task'), 'pose_landmarker_lite.task');
    copyRequired(path.join(modelDirectory, 'hand_landmarker.task'), path.join(appDirectory, 'hand_landmarker.task'), 'hand_landmarker.task');
    return mod;
  }]);

  return createRunOncePlugin(config, 'withClearSignMediaPipe', '0.2.0');
}

module.exports = withClearSignMediaPipe;
