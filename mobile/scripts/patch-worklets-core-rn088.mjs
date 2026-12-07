import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const packagePath = path.join(root, 'node_modules', 'react-native-worklets-core', 'package.json');
const sourcePath = path.join(root, 'node_modules', 'react-native-worklets-core', 'ios', 'Worklets.mm');

const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
if (pkg.version !== '1.6.3') {
  throw new Error(
    `Expected react-native-worklets-core 1.6.3 for the RN 0.88 compatibility patch, found ${pkg.version}. Review this patch before upgrading the package.`,
  );
}

let source = await readFile(sourcePath, 'utf8');
const legacyCast = 'RCTCxxBridge *cxxBridge = (RCTCxxBridge *)_bridge;';
const replacementCast = 'RCTBridge *cxxBridge = (RCTBridge *)_bridge;';
const occurrences = source.split(legacyCast).length - 1;

if (occurrences === 0) {
  if (!source.includes('RCTBridge (WorkletsCoreRuntime)')) {
    throw new Error(
      'react-native-worklets-core Worklets.mm no longer matches the expected source. Review the upstream change instead of silently skipping the RN 0.88 patch.',
    );
  }
} else {
  source = source.replaceAll(legacyCast, replacementCast);
  const marker = '#import <React/RCTBridge.h>';
  if (!source.includes(marker)) {
    throw new Error('Could not find the RCTBridge import anchor in Worklets.mm.');
  }

  const declaration = `
#import <ReactCommon/CallInvoker.h>

// React Native 0.87+ removed RCTCxxBridge. In the New Architecture,
// RCTBridgeProxy still provides these bridge accessors for interop modules.
@interface RCTBridge (WorkletsCoreRuntime)
- (void *)runtime;
- (std::shared_ptr<facebook::react::CallInvoker>)jsCallInvoker;
@end
`;
  if (!source.includes('RCTBridge (WorkletsCoreRuntime)')) {
    source = source.replace(marker, marker + declaration);
  }
  await writeFile(sourcePath, source);
}

if (source.includes('RCTCxxBridge *cxxBridge')) {
  throw new Error('The RN 0.88 compatibility patch did not replace all RCTCxxBridge casts.');
}

const gradleSettingsPath = path.join(
  root,
  'node_modules',
  '@react-native',
  'gradle-plugin',
  'settings.gradle.kts',
);
let gradleSettings = await readFile(gradleSettingsPath, 'utf8');
const foojayPluginLine = 'plugins { id("org.gradle.toolchains.foojay-resolver-convention").version("1.0.0") }';
const foojayDisabledMarker = '// ClearSign: CI and documented local setup provide JDK 17; do not auto-download toolchains.';
if (gradleSettings.includes(foojayPluginLine)) {
  gradleSettings = gradleSettings.replace(
    foojayPluginLine,
    foojayDisabledMarker,
  );
  await writeFile(gradleSettingsPath, gradleSettings);
} else if (!gradleSettings.includes(foojayDisabledMarker)) {
  throw new Error(
    'The React Native Gradle settings no longer match the expected Foojay resolver line. Review the upstream change rather than silently modifying build settings.',
  );
}

console.log(
  'Applied/verified React Native 0.88 WorkletsCore bridge compatibility and disabled automatic Foojay JDK resolution (JDK 17 is provisioned by the build environment).',
);
