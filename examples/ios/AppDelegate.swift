import UIKit
import React
import RNAppAuth

class AppDelegate: UIResponder, UIApplicationDelegate, RNAppAuthAuthorizationFlowManager {
    weak var authorizationFlowManagerDelegate: RNAppAuthAuthorizationFlowManagerDelegate?

    func application(
        _ application: UIApplication,
        open url: URL,
        options: [UIApplication.OpenURLOptionsKey: Any] = [:]
    ) -> Bool {
        if let authorizationFlowManagerDelegate,
           authorizationFlowManagerDelegate.resumeExternalUserAgentFlow(with: url) {
            return true
        }
        return RCTLinkingManager.application(application, open: url, options: options)
    }

    func application(
        _ application: UIApplication,
        continue userActivity: NSUserActivity,
        restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void
    ) -> Bool {
        RCTLinkingManager.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }
}
