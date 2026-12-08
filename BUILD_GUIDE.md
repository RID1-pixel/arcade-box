# Arcade Box by RID1 Labs — Native Build & Distribution Guide

Your exported project includes pre-configured tooling for Web PWA, Android (.APK), and Windows (.EXE), with all 90+ games bundled locally for offline play and Firebase multiplayer/cloud sync preserved online.

---

## Option 1: Automated Cloud Build + Public Direct-Download Release (Recommended)
1. Push this extracted folder to a GitHub repository (on `main` or `master`).
2. GitHub Actions (`.github/workflows/build-native.yml`) will automatically:
   - Build `ArcadeBox-Android.apk` (Capacitor + Gradle)
   - Build `ArcadeBox-Windows.exe` (Electron Builder NSIS)
   - Publish both files to your repository's **Releases -> latest** page.
3. Your permanent direct-download links will be:
   - `https://github.com/<owner>/<repo>/releases/latest/download/ArcadeBox-Android.apk`
   - `https://github.com/<owner>/<repo>/releases/latest/download/ArcadeBox-Windows.exe`
4. Open `/download` on your deployed web app and enter `<owner>/<repo>` (or set `VITE_GITHUB_REPO=<owner>/<repo>` before building) so users can share one link and click **Download Android APK** or **Download Windows EXE** directly!

---

## Option 2: Build Android .APK Locally (Capacitor)
Requirements: Node.js 20+, Java JDK 17, Android Studio / Android SDK.
```bash
npm install
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
```
Your APK will be created at:
`android/app/build/outputs/apk/debug/app-debug.apk`

---

## Option 3: Build Windows .EXE Locally (Electron)
Requirements: Node.js 20+ on Windows (or Wine on macOS/Linux).
```bash
npm install
npm run build
npm install --no-save electron electron-builder
npx electron-builder --win nsis --x64
```
Your Windows installer & portable executable will be created inside `release/`.
