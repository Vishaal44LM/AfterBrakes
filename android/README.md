# After Brakes Android app

This app opens https://afterbrakes.in full screen. Website updates appear in it automatically.

- App ID: `in.afterbrakes.app` (permanent once uploaded to Google Play)
- Version: 1.0.1 (code 2). Raise `versionCode` in `app/build.gradle` for every new upload.
- Targets Android 16 (API 36)
- Phone notifications are on. Android asks the person the first time they book, post a ride or tap Notify me.

## Make the file for Google Play

1. In Android Studio, choose **File > Open** and select this folder. Wait for the sync to finish.
2. Choose **Build > Generate Signed App Bundle or APK > Android App Bundle**.
3. Create a new key. Save the key file and its password in two safe places, outside this folder and outside GitHub.
4. Choose **release** and finish. The `.aab` file is what you upload to Play Console.

## Remove the browser bar at the top

The bar disappears once the website confirms it owns the app. After the first upload, open the app signing page
in Play Console and copy the SHA-256 fingerprint of the **app signing key certificate**. It is not a secret.
It goes in `https://afterbrakes.in/.well-known/assetlinks.json`.
