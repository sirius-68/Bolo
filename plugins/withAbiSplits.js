// Builds one APK per CPU type (much smaller downloads) plus a universal APK.
// Not for the bundle made for Google Play (bundleRelease): Play does that split itself, and the build fails with both.
const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withAbiSplits(config) {
  return withAppBuildGradle(config, (c) => {
    if (c.modResults.contents.includes('splits {')) return c;
    c.modResults.contents = c.modResults.contents.replace(
      /android\s*\{/,
      `android {
    splits {
        abi {
            enable !gradle.startParameter.taskNames.any { it.toLowerCase().contains('bundle') }
            reset()
            include "arm64-v8a", "armeabi-v7a", "x86_64"
            universalApk true
        }
    }`,
    );
    return c;
  });
};
