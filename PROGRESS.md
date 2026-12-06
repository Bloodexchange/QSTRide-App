# Progress

- QSTRide 0.5.2 replaces raw connection failures with readable feedback and retries in search, profiles and followers. Tab history returns to the previous screen, and chat media actions align the labels and icons. Navigation uses a 460 ms timeline with a bounded number of animated sections, one-time scroll entrances and native freezing of inactive tabs. Workout history loads saved metadata in one native SQL query, and the Record screen stops ticking while idle or paused and reuses map geometry. Unchanged conversation polls return 304. Playwright verified both profile routes, saving a nickname, recovery from simulated search and follower failures, and chat button alignment at 320 px. A 4× CPU slowdown run captured 12 intermediate frames on an Activities transition. TypeScript and all eight tests passed.

- Samsung follow-up: Installed the existing signed 0.5.1 USB APK in place on SM-S906N, confirmed version code 6, and verified QSTRide launched in the foreground. Restored ADB forwarding to the running local account server. Android animation scales were enabled; animation quality on the device was not assessed during this installation check.

- 2026-12-06: QSTRide 0.5.1 animates the shared page sections and chat panels on every navigation focus. Page sections use short staggered entrances, a viewport-driven scroll reveal, and a scroll progress bar. Tab icons and shared buttons animate selection, and the reduced-motion mode leaves only a short fade on the page. Browser frame sampling verified movement and settling on all seven primary tabs and chat, scroll reveal and progress on Home, and the reduced-motion fade without translation. Account and workout details received browser smoke checks. TypeScript and all eight tests passed.

- 2026-12-06: Built and verified QSTRide 0.5.1 ARM64 USB APK (version code 6), SHA-256 `1bbc8d734f52a4bbb4884548e907d7fa3b7f95e24c10e0ce92dc7e4ade33223e`. Verified the previous signing certificate and the new motion code in the Android bundle. The test build omitted Android release lint. Physical device and iOS motion remain unverified; verification was requested in the browser.

- 2026-12-06: QSTRide 0.5.0 centres Record in the tab bar. Chat has accessible message history, reply typing indicators, read receipts, inline voice playback with waveforms, and video covers. Tab, inbox, message and scroll feedback respect the system motion preference. TypeScript and eight API/domain tests passed, including receipt access rules, voice metadata and existing media uploads.

- 2026-12-06: Playwright verified 320 px and 390 px screens with two isolated accounts. Tested centred Record, accessible chat history, jump to the latest message, delivered and read states, typing start and stop, composer position with a simulated 280 px keyboard, recording and inline playback of a voice note, and video cover and playback. The final run reported no page exceptions.

- 2026-12-06: Built and installed the signed 0.5.0 ARM64 USB test APK over 0.4.0 on Samsung SM-S906N. SHA-256 `c2f2d644d1b6141d03bb5707fa349267cb3a0c57f077358814292cd6cd8c9bfc`. Verified the same signing certificate and the microphone and camera permissions. On the Samsung, typed and sent a test message with the composer above the Android keyboard and confirmed the video cover rendered. Android UI automation stopped before verifying voice playback and video playback. Removed the temporary rider and conversation. The local build omitted the Gradle lint tasks after release lint stalled. iOS and internet deployment remain unverified.

- 2026-12-05: QSTRide 0.4.0 moves rider search to Home and adds Inbox next to Ranks with Chats, Notifications and News. The chat composer adjusts to the keyboard and keeps the draft. Accepted chats support voice recording, short video attachments and private playback. API tests passed for both media formats, permission before acceptance, third-party access, block, upload retry and notification deduplication. Playwright with a synthetic microphone and clip checked search, 280 px visual viewport insets, notifications, news, and sending and playing both media types across separate accounts.

- 2026-12-05: Reproduced `Network request failed` on the connected Samsung with 0.2.0. The GitHub APK had no native account server URL. Android build checks now require a responding HTTPS account API or the explicit USB verification settings. The API test also verifies Better Auth registration with the Expo native request headers.

- 2026-12-05: Added discoverable profiles with editable JPEG avatars, following and followers, request-based text conversations, blocking, an updates inbox, and distance medals. Workouts are shared individually. The server trims both route endpoints and retains only shared geometry. The real API test exercises three separate sessions, request consent, follow deduplication, blocked contacts, route access, deletion and medal eligibility. Automatic remote notification delivery requires configured Expo and FCM credentials. The shared internet server and Google OAuth credentials remain unconfigured.

- 2026-12-05: Exported the web bundle. Playwright verified registration and profile discoverability at 390 px and used a second 320 px browser session to search, follow, send a request and receive a reply after acceptance. A JPEG avatar saved and persisted across a reload. TypeScript and all eight tests passed.

- 2026-12-05: Built the 0.3.0 ARM64 USB test APK, SHA-256 `65c3c3b64fd5ae79a7e4537cf99684b4298e4a03a30605aeb9999c414ee3ff26`. Verified its original APK signing certificate and Android notification permission. Installed over 0.2.0 on Samsung SM-S906N. Using the local API through ADB reverse, registered an account, synced the profile, received a follow and a message request, accepted the request and exchanged messages with a separate test session. Observed the Android permission dialog and a posted QSTRide notification on the Community channel. Signed out of the test account. Native photo picking, iOS, and push delivery with the app closed remain unverified.

- 2026-12-05: Published QSTRide 0.2.0 in the new public GitHub repository https://github.com/Bloodexchange/QSTRide-App. Gradle assembled an ARM64 APK for `app.qstride.mobile` with version code 2. Verified its embedded bundle and APK v2 signature against the previous APK certificate. GitHub reports SHA-256 `cb424001caf403a9d2198bd92ff20cbeb6213b2cd1dc775b8df2364fc702f6ab`, matching the local file. The release APK was not installed on a device and was built without a shared account API URL.

- 2026-12-05: Added Better Auth username/password and Google OAuth, account-scoped workout sync, optional private GPS backup, and opt-in distance rankings for Tashkent day, week, month and year. Playwright checked account creation, sign-out, sign-in, recording simulated fixes, sync, restore and all four ranking tabs at 320 and 390 px widths. TypeScript, eight tests and the Expo Android bundle export passed. Server-side Google URL generation passed with test credentials. Real Google sign-in needs project OAuth credentials. The native flow has not been verified on a device.

- 2026-12-01: Created a new public GitHub repository at https://github.com/Bloodexchange/QSTRide. Verified it is public, populated and uses main as its default branch. The source history excludes test routes, APKs and signing keys.

- 2026-12-01: Incremental Android release rebuilt successfully, with 737 cached tasks and 23 executed. Verified the updated development signature, installed over the first APK, and launched Record on the Samsung. The Done button is fully above the system navigation bar and tapping it closed the statistics sheet.

- 2026-12-01: On Samsung, the export button opened Android's share chooser with a GPX attachment when full routes were allowed. With Hide ends enabled, the short test route disabled export and showed an explanation. Privacy left enabled. The fixed statistics sheet's Done button opened and closed cleanly in Playwright at 390 × 844 and 320 × 422. Inspected the mobile capture. TypeScript passed.

- 2026-12-01: With Wi-Fi and cellular data off and no default network, the physical Samsung resumed the draft and accepted a new location point. Verified both network switches were restored. Found the statistics sheet Done button partly overlapped Android 16's navigation bar. Applied the root safe-area inset to the sheet scroll content. Device revalidation pending.

- 2026-12-01: Gradle completed all 828 tasks. A physical walk recorded on the Samsung with the screen locked, as confirmed by the tester. The 0.09 km workout remained in history after force-stop and cold launch. A separate interrupted recording recovered paused with one accepted fix and a stable elapsed timer. No real route coordinates were copied to source control.

- 2026-12-01: Produced a 58,238,401-byte standalone ARM64 APK with embedded JS and a verified APK v2 development signature. Installed it via ADB and confirmed cold launch on a Samsung running Android API 36. The Record screen reported foreground permission denial, then Android granted precise and background location and started the foreground location service. Lock-screen GPS delivery is under test.

- 2026-12-01: Gradle compiled Expo and Dev Launcher, prepared library metadata and entered release JS bundling. The build checkout includes the verified transitions and chart fix. Samsung remains authorized. The waiting installer now follows the current build process instead of expiring before the APK is produced.

- 2026-12-01: Added brief tab transitions, recording state fades and chart entrances. Playwright verified all five tabs at 390 × 844, recording with two controlled fixes, the statistics sheet, pause, resume, completion, save and keyboard chart inspection. Reduced motion disabled the chart animation. Inspected the completion screenshot. No browser console errors. MapLibre style and WebGL warnings remain. TypeScript and all six tests passed.

- ADB confirmed the Samsung reconnected. Gradle passed the ARM64 C++ builds and reached expo-modules-core Java precompilation. Re-armed APK verification and phone installation after the first wait expired. Headroom snapshot restored exactly with zero tokens saved.

- 2026-12-01: Fixed weekday alignment, locale consistency and day selection on Home. Playwright verified all seven Russian labels, no clipping or overlapping controls, pointer and Enter selection at 390 × 844 and 320 × 844. Visually inspected the 390 × 844 capture. No console errors in that run. ADB sees the authorized Samsung (Android API 36, ARM64).
- The ARM64 build completed the Worklets C++ targets and began compiling Reanimated. The chart fix is in the Android checkout before JS bundling. A local process will verify the arriving APK and attempt installation and launch on the same authorized phone.

- On the Subst drive, MapLibre codegen failed because paths mixed R: and C:. In a separate checkout on a regular ASCII path, clean dependency installation, Expo prebuild, autolinking and Gradle codegen for MapLibre and the other native modules succeeded. Gradle reached ARM64 CMake configuration. APK creation and device tests remain pending.

- Added an Android acceptance procedure for the standalone APK, permission denial, real lock-screen and offline fixes, pause boundaries, persistence, GPX and forced-stop recovery. Device checks remain pending.

- Cold-start recovery now preserves the route, pauses at the last reliable location time and clears any stale native task registration. Resuming starts a new segment. All six Node tests, including the SQLite lifecycle regression with a simulated runtime restart, and TypeScript passed. Playwright at 390 × 844 delivered a controlled location, reloaded the page, confirmed the retained fix, resumed and discarded the draft. No console errors in the successful run. The Android retry resolved all eight cached React Native project paths and reached native configuration.

- Headroom round trip verified byte for byte. Gradle resolved Expo modules and failed on React Native variants because a cached autolinking JSON file still held misdecoded paths. Invalidated that generated file and restarted with UTF-8. The Windows build script now refreshes it. APK pending and no device currently connected.

- Browser regression: four controlled GPS points, pause/resume, implausible jump rejection for both stored route and live marker, and confirmed discard passed. Imperial elevation conversion passed Home/Profile checks and was restored to Metric. TypeScript passed. Added GPX empty-route explanation and precise resume-timeline wording.

- Added Windows build script and usage instructions; PowerShell syntax validation passed. Connected Samsung reports Android API 36. GitHub account verified as Bloodexchange; publication waits for application readiness, as requested.

- Accessibility refinement: selected choices expose state plus a checkmark; input boundary contrast measured at 4.44:1 dark / 4.50:1 light. Playwright exercised Space selection, Escape dismissal and the scrollable statistics sheet at 320 × 422, then visually inspected 390 × 844. Zero console errors; TypeScript passed. Screen-reader hardware testing remains unverified.

- 2026-11-30: Samsung SM-S906N connected and authorized through ADB. UTF-8 fixes JDK 17 autolinking path decoding; Gradle reached Expo native plugin configuration. Added the encoding config plugin. Six domain/SQLite lifecycle tests and TypeScript passed after fixing gradual ascent and live GPS jump rejection. Native install and lock-screen delivery are pending APK creation.

30 November update. MapLibre GL JS upgraded to 6.20 with locally served ES module workers. Browser map rendered and style/zoom/recenter controls passed. Critical npm audit count is zero, with 5 high and 16 moderate items remaining in dependencies. TypeScript and five tests passed. Fixed browser location unsubscribe using a platform-specific adapter and verified pause/resume/save in Playwright. Added lifetime statistics and personal records. Android SDK/NDK and verified Gradle are available; native compilation is in progress. No Android device is attached.
Initial inspection: empty repository with local design skills. Read UI UX Pro Max, Animate, Apple Design and Better Interface. Native motion uses Reanimated. MapLibre 11.4 supports Expo 54 / RN 0.81 new architecture. Headroom and Playwright tools discovered.

## Implementation ledger

1. Foundation. Added Expo Router tabs and the development-client entry point. Expo selected SDK 54 native dependency versions.
2. Design. Added shared dark/light tokens, scalable type, accessible buttons, responsive cards, empty states and an original provisional launcher icon.
3. Maps. Connected native MapLibre and a platform-specific MapLibre GL JS preview. Included online style selection, route overlays, zoom, full screen and attribution.
4. Recording. Added native location task, durable start/pause/resume/finish state and interrupted-session reconciliation. Four Node tests passed for filtering, gaps, privacy and elapsed time.
5. Storage. Added private native SQLite database with foreign keys, one unfinished session, transactional GPS batches and persisted settings. Added history, local favourites, GPX and JSON exports.
6. Analytics. Connected weekly distance, time, ascent, goals, measured speed and elevation charts, running pace and session timeline to locally recorded activities.
7. Motion. Added reduced-motion-aware measurement transitions and a swipe-dismiss statistics sheet. Profile, History and Explore share selectable filters.
8. Validation in progress. Playwright opened the local preview at 390 × 844. Verified the startup page beside the Codex chat inside the existing VS Code workspace. The installed MCP exposes its own browser. ADB reported zero connected devices. Physical background delivery still needs device validation.

- 2026-11-30: Tested all three Headroom commands: local retrieval works, compression noop (0 tokens saved), configured proxy unavailable. Reproduced and resolved Expo autolinking failure caused by drive-root project path. Autolinking succeeds at R:/QSTRide; Android assembleRelease restarted. APK and device execution remain unverified.
