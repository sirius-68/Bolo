// app.json holds the app's settings; this adds the build's number, which CI passes in.
// Google Play (and Android itself) only takes an update whose versionCode is higher than the one before.
module.exports = ({ config }) => {
  const build = Number(process.env.EXPO_PUBLIC_BUILD) || 0;
  if (!build) return config;
  return { ...config, version: `1.0.${build}`, android: { ...config.android, versionCode: build }, ios: { ...config.ios, buildNumber: String(build) } };
};
