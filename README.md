# QSTRide
Every Move Matters. A local-first activity recorder built with Expo, React Native, TypeScript and MapLibre. The QS monogram is a replaceable brand concept.

## Run
Use Node 24 and npm. Run `npm ci`, then `npm start` for an installed development client. For the browser run `npm run web -- --localhost --port 8081`. Open http://localhost:8081. In VS Code use the **QSTRide · Live preview** launch configuration. Metro serves Fast Refresh. Playwright uses a separate browser context on the same address.

## Android

For a persistent VS Code preview on port 8081 run `node scripts/preview.cjs`. This keeps Metro running across development phases and retries after an unexpected bundler exit.
Install JDK 17, Android SDK Platform 36, build tools, NDK 27.1.12297006 and CMake. Set ANDROID_HOME and JAVA_HOME. Run `npx expo prebuild --platform android` and `npx expo run:android` with an attached device. Expo Go cannot load MapLibre or run this background task. For a self-contained local APK run `android/gradlew.bat -p android assembleRelease`. The default generated release variant uses the local development signing key. Supply your own private signing configuration for store distribution. Keep signing material outside source control. Build iOS with Xcode on macOS.

On Windows, use a regular project directory with an ASCII path. React Native codegen can resolve a `subst` alias back to its original path and then fail when it tries to relativize paths across drives. Keep the VS Code preview in your existing checkout. If needed, build from a second checkout with `git worktree add --detach C:/src/QSTRide HEAD`, then run `npm ci` there.

After setting the SDK/JDK environment variables, run `powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/build-android.ps1`. It builds arm64 by default with one worker, uses UTF-8 for Windows paths, copies the APK into the current checkout and prints SHA-256. For an x86_64 emulator add `-Architecture x86_64`. This command uses the generated development signing key unless you configure private release signing separately.

## Recording and privacy
Choose a sport, allow precise and background location, start, pause/resume, finish, then save. Android uses a foreground service. Native sessions and points persist in SQLite. After a cold restart, an interrupted recording opens paused at its last reliable location time. Resume to start a new route segment, or finish and save the recovered activity. System force-stop, battery restrictions and withdrawn permissions can interrupt delivery. GPS requires a usable satellite/location fix. Map tiles require network access. No downloadable offline map packs. OpenFreeMap, OpenMapTiles and OpenStreetMap attribution is shown on maps.

Saved map previews and exports hide fixes within 200 metres of the first and last points by default, including return visits. Complete records stay locally available to the user. This setting cannot guarantee anonymity. Browser preview uses browser-local storage, browser location and foreground tracking. Changing origin or clearing site data affects preview history.

## Current limitations

Physical Android testing covered locked-screen recording and GPS delivery without network access on a Samsung running Android 16. Battery usage, behaviour on other Android devices and iOS still need device testing. GPS moving time, speed between fixes and elevation gain are estimates and depend on sensor accuracy. Altitude is omitted when its accuracy is unavailable or poor. Explicit pause periods and location gaps longer than 90 seconds are excluded from connecting route segments. Map tiles require network access. The browser preview's geolocation runs while the page is open.

The dependency audit after updating MapLibre GL JS reports zero critical issues, five high and sixteen moderate issues in the SDK dependency tree. A distribution release needs an SDK/dependency upgrade review and a private signing key. The current native project uses a development signing configuration.

## Test commands
Run `npm test`, `npm run typecheck` and `npx expo install --check`. See PROGRESS.md for executed checks.

### Android acceptance

1. Run `adb devices -l`, then `adb install -r QSTRide-arm64.apk` on an authorized ARM64 device. Launch QSTRide and confirm it opens independently of Metro.
2. Deny foreground location once and confirm the app reports the missing permission without creating an activity. Retry with precise location enabled. Check Profile's GPS permission status and enable background access for the lock-screen test.
3. Start a walking activity outdoors. Wait for a fix and a few accepted points, then lock the screen, continue walking, and unlock. Confirm accepted points and distance increased while the screen was locked.
4. Pause and keep walking. Elapsed time and accepted point count should freeze. Resume and confirm the map does not connect the gap across the pause.
5. Turn off Wi-Fi and mobile data with location still enabled. Walk far enough to receive more fixes. Confirm GPS points still arrive, then finish and save offline. The map can lose tiles while offline.
6. Reopen the saved activity and check its route, charts and local persistence after closing and reopening the app. Export GPX and inspect point count, segment boundaries and hidden ends on a route long enough to extend past the privacy radius.
7. Start a disposable test activity and wait for a fix. Run `adb shell am force-stop app.qstride.mobile`, reopen QSTRide and confirm the draft is paused with its stored points. Resume and verify that the recording starts a new segment. Confirm discard removes the draft.

An emulator with an injected route can exercise the workflow and persistence. Use a physical device to verify satellite fixes, lock-screen delivery and battery behaviour. Avoid publishing test routes containing personal locations.

## Accounts, automatic sync and rankings

Use Node.js 24. Start the account API with `npm run server`. In a second terminal, run `npm run web -- --localhost` and open the Profile tab or `http://localhost:8081/account`. The web dev build on ports 8081 and 8082 uses `http://localhost:8787` for the API. The server keeps SQLite and its development session secret in the ignored `.qstride-data/` directory.

Username accounts need a 3–24 character username and a password of at least eight characters. Choose **Move guest workouts to this account** in Profile to transfer older guest workouts. Saved workouts and summary statistics sync automatically. Enable **Back up GPS routes from this device** to include route coordinates in the private backup. Turning it off stops uploads from that device. Deleting a workout removes its cloud copy and its ranking contribution.

Open **Ranks** to switch between the current day, week, month and year. Periods use Tashkent time, with the week starting on Monday. The top 50 rows sum distance from workouts that finished in the selected period. **Ranking settings** lets users opt in with a public nickname. The chart shows the nickname, total distance and workout count.

### Google and shared deployments

Create a Google OAuth **Web application** client and register these authorized redirect URIs as appropriate:

- `http://localhost:8787/api/auth/callback/google` for local browser testing
- `https://YOUR-QSTRIDE-HOST/api/auth/callback/google` for a shared HTTPS server

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the server environment and restart it. For a shared deployment, also set `NODE_ENV=production`, `BETTER_AUTH_URL=https://YOUR-QSTRIDE-HOST`, a random `BETTER_AUTH_SECRET` of at least 32 characters, and `QSTRIDE_DATA_DIR` to a persistent volume. Set `QSTRIDE_HOST=0.0.0.0` if required by your host. Export the web app with `npx expo export --platform web` and set `QSTRIDE_WEB_DIR=dist` to serve it from the same HTTPS origin. Keep server variables out of the Expo public environment.

For Android or iOS, build the native app again with `EXPO_PUBLIC_QSTRIDE_API_URL` set to the shared HTTPS server. Expo opens Google in the system browser and returns to the app via the existing `qstride://` scheme.

## Community and messages

Search at the top of **Home** for riders who enabled **Show me in rider search**. A rider can follow a profile, send a text request and continue the conversation after the recipient accepts. The recipient can decline the request or block the sender. A block removes both follows and closes the conversation on both accounts.

Open **Inbox** next to **Ranks** for chats, notifications and release news. In an accepted chat, **Record voice** records up to 60 seconds and **Video message** lets the sender record on mobile or select a short video. Video selection is limited to 30 seconds and 12 MB. Preview, send or discard the recording before it is shared. Recordings are stored with the conversation and served only to its participants.

Voice notes play inside the conversation. New voice notes show the recorded waveform and duration, and video messages show a frame from the clip. Accepted chats show a temporary typing indicator and mark the latest sent message **Delivered** when the server saves it or **Read** after the other rider views it. The recording tab is in the centre of the bottom bar.

In **Edit community profile**, select an avatar from the photo library, choose a nickname and pin an earned distance medal. The thresholds are 10, 50, 100, 250, 500 and 1,000 km of synced workouts. Open a saved workout to publish its summary or its summary and trimmed route. The server omits coordinates within 200 metres of both ends before saving the shared geometry. Private backups remain separate.

**Inbox → Notifications** lists followers, message requests, replies and distance medals. **Enable phone notifications** requests native permission. With the account server available, local notification delivery works while the app is active. To send remote notifications while it is closed, configure an Expo EAS project and Android FCM v1 credentials. Set `EXPO_PUBLIC_QSTRIDE_EAS_PROJECT_ID` and `QSTRIDE_GOOGLE_SERVICES_FILE` at native build time and `QSTRIDE_EXPO_PUSH=1` on the server. Set `EXPO_ACCESS_TOKEN` on the server if the Expo project's push security requires it. Set up APNs credentials separately for iOS. The OS notification shows the event type. Message text stays in the conversation.

### Samsung and other USB test devices

For an isolated Android test, start the API with `BETTER_AUTH_URL=http://127.0.0.1:8787` and a separate `QSTRIDE_DATA_DIR`. Use `adb reverse tcp:8787 tcp:8787`. Build with `EXPO_PUBLIC_QSTRIDE_API_URL=http://127.0.0.1:8787` and `QSTRIDE_ANDROID_USB=1`. This build reaches the test API through USB. For a distributed APK, use a shared HTTPS API and a persistent server volume and leave the USB flag unset.
