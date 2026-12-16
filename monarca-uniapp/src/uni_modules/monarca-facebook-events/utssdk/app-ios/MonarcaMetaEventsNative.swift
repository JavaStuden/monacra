import Foundation
import UIKit
import AppTrackingTransparency
import FBSDKCoreKit

public final class MonarcaMetaEventsNative {
    private static var hasConsent = false
    private static var initialized = false
    private static var requesting = false

    static func isConfigured() -> Bool {
        // Meta Settings gets its plist provider during SDK initialization.
        guard let purpose = Bundle.main.object(forInfoDictionaryKey: "NSUserTrackingUsageDescription") as? String,
              !purpose.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              let appID = Bundle.main.object(forInfoDictionaryKey: "FacebookAppID") as? String,
              let token = Bundle.main.object(forInfoDictionaryKey: "FacebookClientToken") as? String else {
            return false
        }
        return appID.range(of: "^[0-9]{5,}$", options: .regularExpression) != nil
            && token.range(of: "^[A-Za-z0-9]{10,}$", options: .regularExpression) != nil
    }

    static func trackingStatus() -> String {
        switch ATTrackingManager.trackingAuthorizationStatus {
        case .authorized: return "authorized"
        case .denied: return "denied"
        case .restricted: return "restricted"
        case .notDetermined: return "notDetermined"
        @unknown default: return "unavailable"
        }
    }

    // Only the iOS settings control requests ATT, never launch or checkout.
    static func requestTracking(_ callback: @escaping (String) -> Void) {
        DispatchQueue.main.async {
            guard isConfigured() else { callback("unavailable"); return }
            let status = trackingStatus()
            guard status == "notDetermined", !requesting,
                  UIApplication.shared.applicationState == .active else {
                callback(status)
                return
            }
            requesting = true
            ATTrackingManager.requestTrackingAuthorization { _ in
                DispatchQueue.main.async {
                    requesting = false
                    callback(trackingStatus())
                }
            }
        }
    }

    static func setConsent(_ enabled: Bool) -> Bool {
        return onMain {
            hasConsent = enabled && isConfigured() && trackingStatus() == "authorized"
            if initialized {
                applyTrackingConsent()
            }
            return !enabled || hasConsent
        }
    }

    private static func applyTrackingConsent() {
        let allowed = hasConsent && trackingStatus() == "authorized"
        Settings.shared.isAutoLogAppEventsEnabled = allowed
        Settings.shared.isAdvertiserIDCollectionEnabled = allowed
        if #available(iOS 17.0, *) {
            // Meta reads App Tracking Transparency status directly on iOS 17 and later.
        } else {
            Settings.shared.isAdvertiserTrackingEnabled = allowed
        }
    }

    private static func maySend() -> Bool {
        guard hasConsent, ATTrackingManager.trackingAuthorizationStatus == .authorized else {
            hasConsent = false
            return false
        }
        return true
    }

    static func activateApp() -> Bool {
        return onMain {
            guard maySend() else { return false }
            if !initialized {
                ApplicationDelegate.shared.initializeSDK()
                // Initialization only occurs after in-app consent and ATT authorization.
                applyTrackingConsent()
                AppEvents.shared.flushBehavior = .explicitOnly
                initialized = true
            }
            guard maySend() else { return false }
            // Queue the flush after CoreKit's main-queue activation restore.
            AppEvents.shared.activateApp()
            DispatchQueue.main.async {
                guard maySend() else { return }
                AppEvents.shared.flush()
            }
            return true
        }
    }

    static func logPurchase(_ value: NSNumber, _ currency: String) -> Bool {
        let amount = value.doubleValue
        guard amount > 0, amount <= 1_000_000, currency == "USD" || currency == "AED" else { return false }
        return onMain {
            guard initialized, maySend() else { return false }
            AppEvents.shared.logPurchase(amount: amount, currency: currency)
            AppEvents.shared.flush()
            return true
        }
    }

    private static func onMain(_ action: () -> Bool) -> Bool {
        if Thread.isMainThread { return action() }
        return DispatchQueue.main.sync(execute: action)
    }
}
