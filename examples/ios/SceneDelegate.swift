import UIKit
import React
import RNAppAuth

/// React Native 0.88 scene-based apps deliver OAuth redirects to the SceneDelegate.
/// AppDelegate URL methods are not called when UIApplicationSceneManifest is present.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        guard let url = URLContexts.first?.url else { return }
        if resumeAppAuth(url) { return }
        RCTLinkingManager.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        if userActivity.activityType == NSUserActivityTypeBrowsingWeb,
           let url = userActivity.webpageURL,
           resumeAppAuth(url) {
            return
        }
        RCTLinkingManager.scene(scene, continue: userActivity)
    }

    private func resumeAppAuth(_ url: URL) -> Bool {
        guard let appDelegate = UIApplication.shared.delegate as? AppDelegate,
              let authorizationFlowManagerDelegate = appDelegate.authorizationFlowManagerDelegate
        else {
            return false
        }
        return authorizationFlowManagerDelegate.resumeExternalUserAgentFlow(with: url)
    }
}
