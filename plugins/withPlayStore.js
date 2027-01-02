// What Google Play asks for, and what the app doesn't need:
//   - Agora (the calls) brings a screen-sharing service that getit never uses. Play would ask why the app may record
//     the screen, so the service, its helper screen and their permissions are left out (the permissions: app.json,
//     blockedPermissions).
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

const UNUSED = {
  service: ['io.agora.rtc2.extensions.MediaProjectionMgr$LocalScreenSharingService'],
  activity: ['io.agora.rtc2.extensions.MediaProjectionMgr$LocalScreenCaptureAssistantActivity'],
};

module.exports = function withPlayStore(config) {
  return withAndroidManifest(config, (c) => {
    c.modResults.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    for (const [kind, names] of Object.entries(UNUSED)) {
      app[kind] = (app[kind] || []).filter((x) => !names.includes(x.$['android:name']));
      for (const name of names) app[kind].push({ $: { 'android:name': name, 'tools:node': 'remove' } });
    }
    return c;
  });
};
