# NTS mobile app (iOS and Android)

This folder wraps the live NTS website (https://narayanadritechnology.com/) as a native
iOS and Android app using [Capacitor](https://capacitorjs.com/) 9. It is separate from
`2-PROD/` and does not change or deploy anything on the live site.

The app opens the website in a full-screen native web view, so any change to the site
shows up in the app without a new app release.

## What is included

- `capacitor.config.json` - app id `com.narayanadritechnology.nts`, name "NTS", loads the live site.
  Links to other domains open in the phone's browser; NTS pages stay inside the app.
- `www/offline.html` - shown when the phone has no connection, with a "Try again" button.
- `android/` - Android Studio project .
- `ios/` - Xcode project (iOS 16+, Swift Package Manager, no CocoaPods needed).
- `resources/` - source images for the app icon and splash screen (made from `assets/logoL.webp`).
  Generated icons and splash screens are already in `android/` and `ios/`.
- Splash screen, navy status bar, and the Android back button moving back through pages.

## Requirements

- Node.js 24 or newer (Capacitor 9 CLI requires it)
- Android: Android Studio (includes the Android SDK and JDK 21)
- iOS: a Mac with Xcode 16+ and an Apple Developer account ($99/year) to publish

## Build and run

```bash
cd mobile-app
npm install
npx cap sync            # after any change to capacitor.config.json or www/
npx cap open android    # opens Android Studio -> Run, or Build > Generate Signed Bundle (.aab)
npx cap open ios        # opens Xcode -> pick your Team under Signing, then Run or Product > Archive
```

To regenerate icons after changing images in `resources/`:

```bash
npx capacitor-assets generate --iconBackgroundColor '#ffffff' --splashBackgroundColor '#ffffff'
```

## Publishing

- **Google Play**: create the app in Play Console ($25 one-time), upload the signed `.aab`.
  Keep the upload keystore safe and out of git.
- **App Store**: archive in Xcode, upload to App Store Connect, submit for review.
  Apple can reject apps that only show a website (guideline 4.2, "minimum functionality").
  Adding native features such as push notifications improves the odds.
- Both stores need a privacy policy URL: https://narayanadritechnology.com/privacy.html

## Changing the website address

Edit `server.url` and `server.allowNavigation` in `capacitor.config.json`, then run `npx cap sync`.
