/** @type {import('@bacons/apple-targets/app.config').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "LessonActivity",
  // The Live Activity only renders what the app hands it. The Home Screen
  // widgets read what the app last wrote to the shared App Group, so the
  // extension joins the same group as the app (and its variants, which each
  // have their own). No network: the widgets fetch nothing themselves.
  entitlements: {
    "com.apple.security.application-groups":
      config.ios?.entitlements?.["com.apple.security.application-groups"] ?? [],
  },
  deploymentTarget: "16.4",
});
