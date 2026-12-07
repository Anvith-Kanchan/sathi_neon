const fs = require('node:fs');
const path = require('node:path');
const {
  createRunOncePlugin,
  withAppBuildGradle,
  withDangerousMod,
  withMainApplication,
  withXcodeProject,
} = require('expo/config-plugins');

const ANDROID_PACKAGE = 'org.clearsign.mobile.vision';
const FRAME_PROCESSOR_NAME = 'poseLandmarker';
const MEDIAPIPE_SWIFT_PACKAGE = 'https://github.com/google-ai-edge/mediapipe';
const MEDIAPIPE_SWIFT_VERSION = '1.3.0';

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
    if (source.includes('FrameProcessorPluginRegistry.addFrameProcessorPlugin')) return mod;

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

function addIosSwiftPackageDependency(config) {
  return withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const rootUuid = project.hash.project.rootObject;
    const rootProject = project.hash.project.objects.PBXProject?.[rootUuid];
    if (!rootProject) throw new Error('Could not find the root PBXProject object to add MediaPipeTasksVision.');

    const target = project.getFirstTarget().uuid;
    const targetInfo = project.pbxNativeTargetSection()[target];
    if (!targetInfo) throw new Error('Could not find the ClearSign iOS application target.');

    project.hash.project.objects.XCRemoteSwiftPackageReference ??= {};
    project.hash.project.objects.XCSwiftPackageProductDependency ??= {};
    project.hash.project.objects.PBXBuildFile ??= {};
    rootProject.packageReferences ??= [];
    targetInfo.packageProductDependencies ??= [];

    const packageSection = project.hash.project.objects.XCRemoteSwiftPackageReference;
    let packageUuid = Object.keys(packageSection).find((key) => {
      if (key.endsWith('_comment')) return false;
      return packageSection[key]?.repositoryURL === MEDIAPIPE_SWIFT_PACKAGE;
    });

    if (!packageUuid) {
      packageUuid = project.generateUuid();
      packageSection[packageUuid] = {
        isa: 'XCRemoteSwiftPackageReference',
        repositoryURL: MEDIAPIPE_SWIFT_PACKAGE,
        requirement: {
          kind: 'upToNextMajorVersion',
          minimumVersion: MEDIAPIPE_SWIFT_VERSION,
        },
      };
      packageSection[`${packageUuid}_comment`] = 'XCRemoteSwiftPackageReference "mediapipe"';
      rootProject.packageReferences.push({
        value: packageUuid,
        comment: 'XCRemoteSwiftPackageReference "mediapipe"',
      });
    } else if (!rootProject.packageReferences.some((item) => item.value === packageUuid)) {
      rootProject.packageReferences.push({
        value: packageUuid,
        comment: 'XCRemoteSwiftPackageReference "mediapipe"',
      });
    }

    const productSection = project.hash.project.objects.XCSwiftPackageProductDependency;
    let productUuid = Object.keys(productSection).find((key) => {
      if (key.endsWith('_comment')) return false;
      const entry = productSection[key];
      return entry?.productName === 'MediaPipeTasksVision' && entry?.package === packageUuid;
    });

    if (!productUuid) {
      productUuid = project.generateUuid();
      productSection[productUuid] = {
        isa: 'XCSwiftPackageProductDependency',
        package: packageUuid,
        productName: 'MediaPipeTasksVision',
      };
      productSection[`${productUuid}_comment`] = 'MediaPipeTasksVision';
      targetInfo.packageProductDependencies.push({
        value: productUuid,
        comment: 'MediaPipeTasksVision',
      });
    } else if (!targetInfo.packageProductDependencies.some((item) => item.value === productUuid)) {
      targetInfo.packageProductDependencies.push({
        value: productUuid,
        comment: 'MediaPipeTasksVision',
      });
    }

    const frameworkPhaseRef = targetInfo.buildPhases.find((reference) =>
      project.hash.project.objects.PBXFrameworksBuildPhase?.[reference.value],
    );
    if (!frameworkPhaseRef) throw new Error('Could not find the iOS Frameworks build phase for MediaPipeTasksVision.');

    const frameworkPhase = project.hash.project.objects.PBXFrameworksBuildPhase[frameworkPhaseRef.value];
    frameworkPhase.files ??= [];
    const buildFileSection = project.hash.project.objects.PBXBuildFile;
    const buildFilePresent = Object.keys(buildFileSection).some((key) => {
      if (key.endsWith('_comment')) return false;
      return buildFileSection[key]?.productRef === productUuid;
    });

    if (!buildFilePresent) {
      const buildFileUuid = project.generateUuid();
      buildFileSection[buildFileUuid] = {
        isa: 'PBXBuildFile',
        productRef: productUuid,
        productRef_comment: 'MediaPipeTasksVision',
      };
      buildFileSection[`${buildFileUuid}_comment`] = 'MediaPipeTasksVision in Frameworks';
      frameworkPhase.files.push({
        value: buildFileUuid,
        comment: 'MediaPipeTasksVision in Frameworks',
      });
    }

    return mod;
  });
}

function addIosSourcesToProject(config) {
  return withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const target = project.getFirstTarget().uuid;

    // node-xcode's addSourceFile/addResourceFile third argument is a PBXGroup
    // UUID, not a display name. Ensure a real group exists under the main group.
    let groupKey = project.findPBXGroupKey({ name: 'ClearSign' });
    if (!groupKey) {
      groupKey = project.pbxCreateGroup('ClearSign', 'ClearSign');
      const mainGroupKey = project.getFirstProject().firstProject.mainGroup;
      project.addToPbxGroup(groupKey, mainGroupKey);
    }

    // The file paths are relative to the ClearSign group path on disk.
    for (const file of [
      'PoseLandmarkerPlugin.swift',
      'PoseLandmarkerPlugin.m',
    ]) {
      if (!project.hasFile(file)) project.addSourceFile(file, { target }, groupKey);
    }
    for (const file of [
      'pose_landmarker_lite.task',
      'hand_landmarker.task',
    ]) {
      if (!project.hasFile(file)) project.addResourceFile(file, { target }, groupKey);
    }

    const targetInfo = project.pbxNativeTargetSection()[target];
    const configList = project.pbxXCConfigurationList()[targetInfo.buildConfigurationList];
    for (const entry of configList.buildConfigurations) {
      const buildConfig = project.pbxXCBuildConfigurationSection()[entry.value];
      buildConfig.buildSettings.SWIFT_OBJC_BRIDGING_HEADER = '"$(SRCROOT)/ClearSign/BridgingHeader.h"';
      buildConfig.buildSettings.IPHONEOS_DEPLOYMENT_TARGET = '16.4';
    }
    return mod;
  });
}

function withClearSignMediaPipe(config) {
  config = addAndroidGradleDependency(config);
  config = registerAndroidFrameProcessor(config);
  config = addIosSwiftPackageDependency(config);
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

  return config;
}

module.exports = createRunOncePlugin(withClearSignMediaPipe, 'withClearSignMediaPipe', '0.3.1');
