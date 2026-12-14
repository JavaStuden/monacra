# App Review 5.6 remediation

Apple rejected an earlier submission under Guideline 5.6. The old Capacitor iOS project contained prototype-only behavior: a hidden `preview=1` state, a fixed demo OTP, simulated payment success/failure, locally fabricated orders and refunds, demo reviews, and automated support conversations. These behaviors can make the app shown to App Review differ from the customer experience.

Do not submit `monarca-mobile-app/ios`. Keep that project only as a historical Android/WebView project. The iOS submission source is `monarca-uniapp`; its Bundle ID and Android package name are both `com.itsmonarca.shopping`.

## Submission checklist

1. Run `npm ci`, `npm run appstore:audit`, `npm test`, `npm run build:h5`, and `npm run build:app` in `monarca-uniapp`.
2. Build the native iOS package from the `monarca-uniapp` project with HBuilderX/DCloud. Do not open the old Capacitor Xcode project.
3. Install the resulting build through TestFlight on a real iPhone. Check browsing, department switching, product options, cart, address validation, Stripe checkout launch, payment status recovery, privacy policy, and support links.
4. Submit only the resulting `com.itsmonarca.shopping` build. Increase the build number for every resubmission.

## App Review notes

Monarca is a shopping app for physical clothing, shoes, bags, and accessories delivered in Iraq. The app can be browsed and added to a bag without an account or special login. Products, prices, inventory, categories, sizes, colors, delivery source, and shipping quotes are loaded from the live Monarca service.

To review the purchase flow, add a product to the bag, enter an Iraqi delivery address, accept the terms, and tap the card payment button. The app opens Stripe Checkout in the system browser. Do not complete a purchase during review; it is a real physical-goods transaction. If a payment is completed by mistake, contact `Info@monarca.com` with the order reference so the store can handle it.

The app connects to the public Monarca HTTPS service and does not discover or connect to devices on the local Wi-Fi network. If iOS displays its first-use network-access prompt, either “Wi-Fi & Cellular Data” or “Wi-Fi Only” is sufficient. The app does not add a custom network-permission prompt.

Meta ad measurement is optional and off by default. On iPhone, open Account → Settings → Meta ad measurement → Turn on sharing with Meta. If tracking permission is undetermined and iOS permits a request, the system presents the App Tracking Transparency prompt. Shopping works with either choice. Only after both opt-ins does Monarca initialize the Facebook SDK to measure app opens and confirmed purchases. IDFA collection is disabled. You can turn sharing off in the same settings screen.

The app does not contain a review-only mode, hidden catalog, simulated payment, fabricated order, fixed verification code, automatic customer-support conversation, or photo-search feature that is unavailable to customers.

Support: https://itsmonarca.com/support.html#english
Privacy: https://itsmonarca.com/privacy.html#english
