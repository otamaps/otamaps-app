const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Turns on Android's back preview from Android 16 up, through a value that
 * `modules/back-preview` sets for each version.
 *
 * Expo's own `predictiveBackGestureEnabled` turns it on for every version. On
 * Android 13 to 15 that takes back away from React Native, which catches it in
 * the new way only from 16: every back would then close the app.
 */
const withAndroidBackPreview = (config) =>
  withAndroidManifest(config, (config) => {
    config.modResults.manifest.application[0].$['android:enableOnBackInvokedCallback'] =
      '@bool/back_preview_enabled';
    return config;
  });

module.exports = withAndroidBackPreview;
