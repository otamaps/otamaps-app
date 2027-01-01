const { withAppDelegate, withInfoPlist } = require('@expo/config-plugins');

const MARKER = '// withIosSceneLifecycle';

// The iOS 27 SDK asserts at launch (`UIApplication` "no scene lifecycle
// adoption") unless the app is scene-based. Expo ships the scene delegate
// (`ExpoAppSceneDelegate`) in SDK 57 but only SDK 58's template uses it, so
// this applies the same change to the SDK 57 template.

//
// Without a window React Native would then never start, and iOS opens none when
// it starts the app in the background for a beacon. So background tracking
// ended for good once iOS had closed the app. `startWithoutWindowIfWoken`
// starts it into a window nobody sees, and the scene takes its contents over
// when the user opens the app.
const SCENE_DELEGATE_SWIFT = `
${MARKER}
@objc(SceneDelegate)
class SceneDelegate: ExpoAppSceneDelegate {
  override func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
      let app = UIApplication.shared.delegate as? AppDelegate,
      let hidden = app.windowWithoutScene,
      let root = hidden.rootViewController
    else {
      super.scene(scene, willConnectTo: session, options: connectionOptions)
      return
    }
    app.windowWithoutScene = nil
    hidden.rootViewController = nil
    hidden.isHidden = true
    let window = UIWindow(windowScene: windowScene)
    self.window = window
    app.window = window
    window.rootViewController = root
    window.makeKeyAndVisible()
    // JavaScript is running, so a link reaches it as one opened later would.
    self.scene(scene, openURLContexts: connectionOptions.urlContexts)
    connectionOptions.userActivities.forEach { self.scene(scene, continue: $0) }
  }
}

extension AppDelegate {
  func startWithoutWindowIfWoken(_ launchOptions: [UIApplication.LaunchOptionsKey: Any]?) {
#if !DEBUG
    // Written by lib/bleTrackingRuntime.ts. Nothing else is done out of sight.
    guard UserDefaults.standard.bool(forKey: "otamaps_background_tracking_active") else { return }
    // When the user opens the app its scene connects right after the launch.
    // One that comes later still finds the app here.
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
      guard UIApplication.shared.applicationState == .background,
        UIApplication.shared.connectedScenes.isEmpty, self.window == nil,
        let factory = self.reactNativeFactory
      else { return }
      let hidden = UIWindow(frame: UIScreen.main.bounds)
      self.windowWithoutScene = hidden
      // expo-updates looks for it here.
      self.window = hidden
      factory.startReactNative(withModuleName: "main", in: hidden, launchOptions: launchOptions)
    }
#endif
  }
}
`;

// The window is now created, and React Native started, by the scene delegate.
const WINDOW_AND_START_BLOCK = /#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\(\n\s*withModuleName: "main",\n\s*in: window,\n\s*launchOptions: launchOptions\)\n#endif\n\n?/;

const SCENE_REPLACEMENT = `    // The window is created and React Native is started by \`SceneDelegate\` under the
    // scene-based life cycle (required by the iOS 27 SDK).
    startWithoutWindowIfWoken(launchOptions)
`;

const withSceneAppDelegate = (config) =>
  withAppDelegate(config, (config) => {
    const appDelegate = config.modResults;
    if (appDelegate.language !== 'swift') {
      throw new Error(
        'withIosSceneLifecycle expects a Swift AppDelegate.swift (found: ' + appDelegate.language + ')'
      );
    }

    let contents = appDelegate.contents;
    if (contents.includes(MARKER)) return config;

    const classDecl = 'class AppDelegate: ExpoAppDelegate {';
    if (!contents.includes(classDecl)) {
      throw new Error(
        'withIosSceneLifecycle could not find "' + classDecl + '" in AppDelegate.swift. ' +
          'If the template already adopts scenes, remove this plugin.'
      );
    }
    contents = contents.replace(
      classDecl,
      'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {\n  var windowWithoutScene: UIWindow?'
    );

    if (!WINDOW_AND_START_BLOCK.test(contents)) {
      throw new Error(
        'withIosSceneLifecycle could not find the window/startReactNative block in AppDelegate.swift to remove.'
      );
    }
    contents = contents.replace(WINDOW_AND_START_BLOCK, SCENE_REPLACEMENT);

    appDelegate.contents = contents.trimEnd() + '\n' + SCENE_DELEGATE_SWIFT;
    return config;
  });

const withSceneInfoPlist = (config) =>
  withInfoPlist(config, (config) => {
    config.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    };
    return config;
  });

const withIosSceneLifecycle = (config) => withSceneInfoPlist(withSceneAppDelegate(config));

module.exports = withIosSceneLifecycle;
