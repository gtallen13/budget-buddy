# Budget Buddy — Mobile Build & Beta Testing Guide (Capacitor 9)

Budget Buddy runs **Desktop Web (Vercel)**, **Android**, and **iOS** from this single repository using **Capacitor 9**.

- **App Name:** Budget Buddy
- **Bundle / Application ID:** `com.gtallen.budgetbuddy`
- **Mobile Branch:** `capacitor-mobile`
- **Hosted Web / API URL:** `https://budget-buddy-one-beige.vercel.app`

---

## 1. Free Android Beta APK (Works Today — \$0)

GitHub Actions builds a downloadable **Android Beta APK** automatically every time code is pushed to `capacitor-mobile` (or manually via **Actions → Android Beta APK → Run workflow**).

### Download & Install on Your Android Phone
1. Open your GitHub repository → **Actions** tab.
2. Click the latest green **Android Beta APK (Capacitor 9)** workflow run.
3. Under **Artifacts**, download **`budget-buddy-android-beta-apk`** (`.zip`).
4. Unzip and transfer `app-debug.apk` to your Android phone (or download it directly on the phone).
5. Tap `app-debug.apk` → allow **"Install unknown apps"** for your browser/Files app if prompted → install and launch!

> Without Firebase secrets added yet, the APK launches in **Local-First Guest Mode** (all data saved on the device). Follow Step 2 below to connect it to your live Cloud Firestore database.

---

## 2. Connect the Mobile Builds to Your Live Firebase Project

Go to **GitHub → Settings → Secrets and variables → Actions → New repository secret** and add the exact same 6 keys you configured in Vercel:

| Secret Name | Value |
| :--- | :--- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Your Firebase Web `apiKey` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Your Firebase `authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Your Firebase `projectId` |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Your Firebase `storageBucket` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Your Firebase `messagingSenderId` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Your Firebase `appId` |

Optional:
| Secret Name | Default / Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_API_BASE_URL` | Defaults to `https://budget-buddy-one-beige.vercel.app` |

Once those 6 secrets are added, re-run the **Android Beta APK** workflow. **Email & Password login, Guest Mode, and full Cloud Firestore sync** will work immediately inside the APK!

*(Note: reCAPTCHA App Check is automatically skipped on native origins so it doesn't block mobile requests.)*

---

## 3. Enable Native Google Sign-In on Android

Google blocks browser OAuth popups inside mobile WebViews, so native Google Sign-In uses **Android Credential Manager + Firebase**. It requires two things to match: a **stable keystore SHA-1** and a **`google-services.json` downloaded *after* adding that SHA-1**.

1. **Generate one reusable keystore** on your computer and back it up safely (losing it prevents future Play Store updates):
   ```bash
   keytool -genkey -v -keystore budget-buddy-release.jks -alias budget-buddy -keyalg RSA -keysize 2048 -validity 10000
   ```
   Print its SHA-1 fingerprint:
   ```bash
   keytool -list -v -keystore budget-buddy-release.jks -alias budget-buddy
   ```
2. **Add the SHA-1 to Firebase & re-download `google-services.json`:**
   - Open **Firebase Console → Project settings → General → Your apps → Android (`com.gtallen.budgetbuddy`)**.
   - Click **Add fingerprint** and paste your **SHA-1** (you can also add your local Android Studio `~/.android/debug.keystore` SHA-1 if you build directly from Android Studio).
   - **Important:** Download a **fresh `google-services.json`** *after* adding the SHA-1 so it includes your `oauth_client` entries (`client_type: 1` and `client_type: 3` / `default_web_client_id`).
3. **Add these 5 GitHub Secrets** (**GitHub → Settings → Secrets and variables → Actions**):
   - `ANDROID_GOOGLE_SERVICES_JSON_B64` (base64-encoded fresh `google-services.json`: PowerShell `[Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json")) | Set-Clipboard`, macOS/Linux `base64 -i google-services.json | tr -d '\n'`)
   - `ANDROID_KEYSTORE_BASE64` (base64-encoded `budget-buddy-release.jks`)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`budget-buddy`)
   - `ANDROID_KEY_PASSWORD`
4. Re-run the **Android Beta APK** workflow — both **debug beta** and **release** builds will now use your reusable keystore so the SHA-1 stays identical across every build. The workflow summary also prints the exact APK SHA-1 and verifies `client_type: 1` / `client_type: 3` in `google-services.json`.
5. **Emulator tip:** Use a virtual device image with **Google Play / Google APIs** and sign into a Google account in **Emulator Settings** (or Play Store) so Credential Manager has an account to offer.

*(If you haven't added `ANDROID_GOOGLE_SERVICES_JSON_B64` yet, the workflow automatically creates a safe fallback config so the APK still builds and launches cleanly in Guest / Email mode without crashing.)*

---

## 4. Test on iPhone for Free Today (PWA — \$0)

Apple requires a Mac or the \$99/year Apple Developer Program to install a native `.ipa` on a physical iPhone. While you beta test on Android, you can install Budget Buddy on your iPhone immediately for free:

1. Open `https://budget-buddy-one-beige.vercel.app` in **Safari** (once merged to your Vercel branch).
2. Tap the **Share** icon → **Add to Home Screen**.
3. Launch **Budget Buddy** from your home screen — it opens full-screen without Safari's address bar, with Buddy's custom icon and safe-area padding.

---

## 5. Activating iOS TestFlight Later (When Ready for Apple Developer \$99/yr)

The workflow `.github/workflows/ios-testflight.yml` is already set up and set to **manual trigger only (`workflow_dispatch`)** so it consumes **0 macOS CI minutes** until you run it.

### A. One-Time Apple & Firebase Setup
1. Enroll in the **Apple Developer Program** (\$99/yr).
2. In **Apple Developer Portal**:
   - Register App ID **`com.gtallen.budgetbuddy`** and enable **Sign In with Apple**.
   - Create an **Apple Distribution** certificate and export it as a `.p12` file with a password.
   - Create an **App Store Connect** provisioning profile for `com.gtallen.budgetbuddy`.
3. In **App Store Connect**:
   - Create a new app record with Bundle ID **`com.gtallen.budgetbuddy`**.
   - Create an **App Store Connect API Key** (`.p8`) with **App Manager** role; save the Key ID and Issuer ID.
4. In **Firebase Console**:
   - Add an **iOS app** with Bundle ID **`com.gtallen.budgetbuddy`** and download **`GoogleService-Info.plist`**.
   - For native Google Sign-In on iOS, copy `REVERSED_CLIENT_ID` from `GoogleService-Info.plist` and add it as a `CFBundleURLSchemes` entry in `ios/App/App/Info.plist` (plus add the `Google` trait to `@capacitor-firebase/authentication` in `ios/App/CapApp-SPM/Package.swift` when enabling native Google Sign-In).
   - Under **Authentication → Sign-in method**, enable **Apple** (Apple App Store Guideline 4.8 requires Sign in with Apple alongside Google Sign-In on iOS — the UI button is already wired in!).
   - Under **Xcode** (or `ios/App/App/App.entitlements`), ensure the Sign in with Apple capability is enabled when archiving.

### B. Add These GitHub Secrets
| Secret Name | Value |
| :--- | :--- |
| `IOS_GOOGLE_SERVICE_INFO_PLIST_B64` | Base64-encoded `GoogleService-Info.plist` |
| `APPLE_TEAM_ID` | Your 10-character Apple Developer Team ID |
| `APPLE_CERTIFICATE_BASE64` | Base64-encoded `.p12` Distribution Certificate |
| `APPLE_CERTIFICATE_PASSWORD` | Password used when exporting the `.p12` |
| `APPLE_PROVISIONING_PROFILE_BASE64` | Base64-encoded `.mobileprovision` App Store profile |
| `APP_STORE_CONNECT_API_KEY_ID` | API Key ID (e.g. `ABC1234DEF`) |
| `APP_STORE_CONNECT_ISSUER_ID` | Issuer UUID |
| `APP_STORE_CONNECT_API_KEY_BASE64` | Base64-encoded `.p8` key file |

### C. Run TestFlight Upload
1. Open **GitHub → Actions → iOS TestFlight (Capacitor 9) → Run workflow**.
2. Keep `dry_run_unsigned` unchecked (or check it first to verify compilation without signing!).
3. Once finished, your build appears in **App Store Connect → TestFlight** for internal/external beta testers.

---

## 6. Android Play Store Release Signing (When Ready for \$25 Google Play)

1. Generate a release keystore once and **back it up safely** (losing it prevents future Play Store updates):
   ```bash
   keytool -genkey -v -keystore budget-buddy-release.jks -alias budget-buddy -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Add GitHub Secrets:
   - `ANDROID_KEYSTORE_BASE64` (base64 of `.jks`)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`budget-buddy`)
   - `ANDROID_KEY_PASSWORD`
3. Run **Actions → Android Beta APK → Run workflow** with `build_type: release` to produce both a signed `.apk` and Play-ready `.aab`.
4. Note: New personal Google Play accounts require a **14-day closed test with at least 12 opted-in testers** before publishing to production.

---

## 7. Updating Web, Android & iOS Together

Your single codebase drives all three platforms:
- **Desktop Web (Vercel):** `npm run build` *(unchanged — keeps `/api/exchange-rate` active)*
- **Mobile Static Bundle:** `npm run build:mobile` *(automatically stashes `src/app/api` during export and restores it afterwards)*
- **Sync Native Projects:** `npx cap sync` *(requires **Node 24+** for Capacitor 9 CLI)*
- **Regenerate Icons & Splashes:** `npm run mobile:assets` *(reads from `resources/`)*
- **Run Engine Tests:** `npm test`
