# ISG Student Portal — AdaptiveAuth integration sample

A small Android app (grades, timetable, news) whose login is protected by **AdaptiveAuth**.
Signing in from the usual place goes straight in; signing in from somewhere unusual asks for the
student's personal drawing.

```
isg-portal/
├── backend/   Cloudflare Worker: student accounts + AdaptiveAuth secret key
└── android/   Android app (Kotlin, Jetpack Compose)
```

## How the login works

1. The app sends student ID + password (+ location) to the **backend** (`POST /api/login`).
2. The backend checks the password, then asks AdaptiveAuth `create-session` (with the **secret** key):
   - `allow` → backend returns a portal session right away.
   - `enroll_required` → first sign-in: the app records the drawing 3 times and sends it to AdaptiveAuth.
   - `step_up` → unusual place: the app sends one drawing to AdaptiveAuth.
3. AdaptiveAuth returns a one-time token to the app; the app gives it to the backend
   (`POST /api/login/complete`), which checks it with `verify-token` and only then opens the session.

The app only ever holds the **public** key. The secret key exists only as a Worker secret.

## Demo accounts

| Student ID | Name | Password |
|---|---|---|
| 20240101 | Amira Ben Salah | isg2026 |
| 20240102 | Youssef Trabelsi | isg2026 |
| 20240103 | Sarra Mansouri | isg2026 |

The login screen has a **demo location switch** (ISG campus, Tunis centre, Sousse, Paris, or real GPS).
Typical demo: sign in from *ISG campus* (first time → set up drawing), sign in again from *Tunis centre*
(allowed, 5 km), then from *Sousse* or *Paris* (asks for the drawing).

## Backend (Cloudflare Worker)

Deployed at `https://isg-portal-api.nassim-rached777.workers.dev`.

Set its two secrets once (from `isg-portal/backend`):

```bash
npx wrangler secret put ADAPTIVE_AUTH_SECRET_KEY   # paste the app's sk_live_... key
npx wrangler secret put SESSION_SECRET             # paste any long random string
```

Redeploy after changes: `npx wrangler deploy` (from `isg-portal/backend`).

## Android app

Open `isg-portal/android` in Android Studio (File → Open), let Gradle sync, then Run ▶, or build an
APK with Build → Generate App Bundles or APKs → Generate APKs. From a terminal:

```bash
cd isg-portal/android
./gradlew assembleDebug     # app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease   # app/build/outputs/apk/release/app-release.apk (signed with the debug key, for demos)
```

Endpoints and the public key are set in `app/build.gradle.kts` (`buildConfigField`).
