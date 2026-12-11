# Non-web builds — architecture and plan

Status: **proposal, 2026-12-11.** Nothing here is built beyond what "What exists" lists.

The game is one renderer — a Pixi canvas plus DOM overlays — and every target below runs *that
same bundle*. No platform gets its own fork of the game. The work is shells, storage, platform
services and input, in that order of risk.

## What exists

Verified in the tree on 2026-12-11:

- `electron/main.cjs`, `electron/preload.cjs` — an Electron 45 wrapper that loads `dist/index.html`,
  with `contextIsolation` on, `nodeIntegration` off, and a single preload bridge.
- `steamworks.js` 0.4 and `steam_appid.txt` (currently `480`, Spacewar).
- `src/steam.ts` — the achievement bridge. `src/main.ts` calls `unlockAchievement(id)` after the
  existing toast; the wrapper forwards to `steam.achievement.activate(id)`. The game remains the
  only source of truth for *when* an achievement happens.
- `electron-builder` config: Windows NSIS, Linux AppImage, `steamworks.js` unpacked from the asar.
- `npm run build:steam` — the same build with `--base=./` so assets resolve from `file://`.
- `docs/steam.md` — the wrapper's design and the manual partner-portal steps.

What does **not** exist:

- No file-based saves: the profile is `localStorage` under a `file://` origin.
- No Steam overlay call (`electronEnableSteamOverlay`), no Steam Cloud, no Workshop.
- No touch, gamepad or hover-free input path: `src/input/mouse.ts` binds `pointermove`,
  `pointerdown`, `pointerup` and nothing else. The game assumes a cursor and a hover state.
- No Android shell, no Play Games, no distribution pipeline for either store.

## Decision: Electron for desktop, Capacitor for Android

One bundle, two shells:

| Target | Shell | Renderer | Why |
| --- | --- | --- | --- |
| Windows | Electron | bundled Chromium | already built; Steamworks via `steamworks.js` |
| Linux (Ubuntu) | Electron | bundled Chromium | same binary, same engine |
| Steam Deck | Electron | bundled Chromium | runs inside Steam Linux Runtime with no extra system libraries |
| Android | Capacitor | system WebView (Chromium) | the only mainstream path to Android that reuses a web bundle |
| Web | none | browser | unchanged, still the GitHub Pages build |

**Why Electron rather than Tauri.** Tauri is the smaller binary and would put the Steamworks calls
in Rust, but on Linux it renders with WebKitGTK. That is an engine this game has never run on, on
the platform with the least performance headroom, where WebKitGTK must also be shipped or found as
a system library — and Steam Linux Runtime does not carry it. The renderer we test in Electron is
the renderer we already test in the browser. Binary size is the price and it is paid once.

**Android cannot use Electron**; there is no supported Electron on Android. Capacitor wraps the
same bundle in the system WebView, which on every supported Android version is Chromium — the same
engine family as Electron, so a rendering difference on a phone is a bug, not an engine port.

The door stays open: `src/` must never import `electron` or a Capacitor plugin directly. Everything
goes through a `src/platform/` bridge that is absent (web), injected by the preload (desktop), or
registered by a Capacitor plugin (Android).

## The bridge

```
src/platform/
  index.ts        detect() -> 'web' | 'desktop' | 'android'; typed accessors
  storage.ts      StorageAdapter: read(key), write(key, value), flush()
  achievements.ts AchievementProvider: unlock(id), unlockMany(ids), isAvailable()
  maps.ts         MapSource: workshopList(), workshopPublish(level), shareImage(level)
  lifecycle.ts    onPause, onResume, onQuit
```

`src/steam.ts` becomes one provider behind `src/platform/achievements.ts`; its current shape (call
into the bridge, degrade to a no-op) is already right and should be preserved.

### Storage — the blocking item

Today's saves live in `localStorage` under `file://`. That is per-origin, survives most upgrades by
accident, and is not backed up, not cloud-synced and not visible to the user. Before release:

- **Desktop**: write the profile to `app.getPath('userData')/profile.json` (atomic write: temp file
  then rename), keep `localStorage` as a read-only fallback for the first launch after the change,
  and migrate its contents on first successful disk write.
- **Android**: `@capacitor/filesystem` for the profile, `@capacitor/preferences` for small flags.
- **Steam Cloud**: once the profile is a file, either Steam Auto-Cloud (path configured in the
  partner portal, no code) or `ISteamRemoteStorage` through `steamworks.js`. Prefer Auto-Cloud —
  less code, and Valve's own conflict handling.
- Run saves (`src/core/runsave.ts`) follow the same adapter; a run in progress must survive an
  alt-tab and a phone call.

### Achievements

The catalogue is `src/core/achievements.ts` — **118 entries today**. Two consequences:

1. **Steam's default cap is 100 achievements.** More are unlocked only after the app qualifies for
   profile features. At 118 the portal will refuse the list until that is resolved. This is the
   first thing to settle, because the API names are registered by hand and renamed later costs the
   players' unlocks.
2. Play Games issues its own opaque achievement ids, so a mapping table is unavoidable. Add two
   fields to `AchievementDef` — `steamName`, `playId` — and keep `id` as the game's stable key.

Naming: assume the Steam API name is limited to alphanumerics and underscores. The game's ids are
hyphenated (`first-blood`), so the mapping should be explicit (`ACH_FIRST_BLOOD`), not a transform
that someone later "simplifies".

Retro-sync: on first launch with a live provider, push every achievement already unlocked in the
local profile. A player who finished the web build should not start Steam at zero.

### Maps: Workshop on desktop, QR everywhere

Map codes already exist and are the transport: `PD2.` + base64url, 114–555 characters across the 17
official maps (`encodeLevel`). A 555-character payload fits a single QR code with room to spare, so
**no server is needed for sharing** — the code is the payload.

- Desktop: publish and subscribe through Steam Workshop. Enable Workshop in the partner portal,
  store the level code as the item's content, and read subscribed items from the UGC folder.
- Cross-device: generate a QR of the level code (desktop shows, phone scans), and accept the same
  code pasted as text. Desktop→desktop keeps the code.
- Every map can also render a share image: thumbnail, name, and the QR in the corner. That is the
  Wallpaper Engine trick — the QR travels with an image that can be posted anywhere, and it works
  whether or not Steam is involved.
- Add `#PD2…` URL handling so a shared link opens the map on web and Android.
- Android has no Workshop, by design. Workshop maps reach a phone only as a code or a QR.

### Input and scaling

- The Deck's trackpads and touchscreens deliver pointer events, so the game is already *playable*
  on a Deck with no input work. What it is not is comfortable: hover tooltips never appear, and the
  UI is sized for a desktop monitor.
- Phones: **decided — ship the same build, no touch redesign in v1.** Sydney's call, 2026-12-11:
  modern phones are 2400×1080 or better, the renderer lays out from the window size and every art
  asset is rasterised per size, so the constraint is DPI comfort rather than absolute pixels. The v1
  change is to fill the screen — no letterbox, no background margin — plus the same UI-scale preset
  the Deck uses. The number worth watching when it is tested on hardware: a 2400×1080 phone in
  landscape is about 800×360 CSS px, so a board cell lands near 19 CSS px, under the 44 CSS px touch
  guideline. If that reads badly, pan/zoom is the first remedy, not a redesign.
- `effectiveUiScale()` already clamps the scale to the screen, and `docs/UI-SCALE.md` already
  documents the presets — the Deck mode and the phone mode are presets over that system, plus a
  minimum hit-target size.
- Text entry already uses real DOM inputs positioned over the canvas (`applyOverlayRect`), so the
  Android soft keyboard and the Deck's on-screen keyboard will work without new UI.

## Build and release automation

One workflow per target, each triggered by a push to `main` and by `workflow_dispatch`:

- `web.yml` — build, upload the Pages artifact, deploy, and keep a zipped `dist/` as an artifact.
- `windows.yml` — `windows-latest`, `npm run pack:win`, artifact `release/*` (NSIS installer + zip).
- `linux.yml` — `ubuntu-latest`, `npm run pack:linux`, artifact `release/*` (AppImage + tar.gz).
- `deck.yml` — the same Linux build under its own artifact name, so Deck packaging can diverge here
  without touching the Linux target.
- `android.yml` — `ubuntu-latest` with a JDK and the Android SDK: `npx cap add android`, `cap sync`,
  `./gradlew assembleDebug`, upload the APK.

Each workflow is standalone on purpose. The shared steps are five copies of `npm ci` and one build,
which is cheap, and a broken workflow cannot take the others down with it. Collapse them into a
composite action once the shapes stop moving.

`electron-builder` writes to `release/`, and every desktop artifact is named
`pointer-defense-<version>-<os>-<arch>.<ext>`. The builds are unsigned: Windows shows a SmartScreen
warning until a certificate exists, which is acceptable for depot uploads and internal testing.

### What the first runs cost

Every failure below is now a comment in the workflow that hit it, so the next person does not pay
for it twice:

- `electron-builder` infers a publish target the moment it detects CI ("Implicit publishing triggered
  by CI detection") and then fails demanding `GH_TOKEN`. All three `pack*` scripts pass
  `--publish never`. Without it the build succeeds and the job still dies on the last step.
- `android-actions/setup-android@v3` fails in its own setup on the current `ubuntu-latest` image: it
  replaces the preinstalled cmdline-tools and dies on `sdkmanager --licenses`. The workflow accepts
  the licences itself and lets AGP provision the SDK.
- `platforms;android-37` cannot be installed by name, even though Capacitor 9's Gradle template
  compiles against it — `sdkmanager` answers `Failed to find package`. AGP provisions it correctly
  on its own once the licences are accepted.
- Capacitor 9 needs **Node 24**, not the 22 the web build uses: `@capacitor/cli` declares
  `engines.node >= 24.0.0` and its bin exits 1 below that. The Android workflow pins 24.

`${arch}` in `artifactName` is not consistent across targets: the AppImage comes out as
`linux-x86_64` and the tarball as `linux-x64`, so the globs must stay wildcards.

Verified end to end on `fcfab0e` with all five workflows green: a web `dist` zip, 
`pointer-defense-0.48.0-win-x64.exe` and `.zip`, `pointer-defense-0.48.0-linux-x86_64.AppImage`
and `-linux-x64.tar.gz`, the same pair published as `pointer-defense-deck`, and a 5.7 MB debug APK
whose `assets/public/` carries the art.

## Phases

**Phase 1 — desktop release hardening.** Storage adapter and migration, Steam overlay, Steam Cloud,
single-instance lock, clean quit flush, fullscreen and display settings, `dir` target for Steam
depots alongside the NSIS installer. Exit: a packaged Windows build and a packaged Linux build both
launch, save, quit and resume with Steam live and without it.

**Phase 2 — Steamworks registration.** Resolve the 100-achievement cap; register the achievement set
with final API names; enable Workshop; create depots; automate upload with `steamcmd` + a VDF
written by a script. Exit: a build installed from a depot on a clean machine.

**Phase 3 — Deck.** Run the Linux build under Steam Linux Runtime on real hardware, measure frame
time at 1280×800, add the Deck UI-scale preset, verify text entry with the on-screen keyboard, and
pick the default controller layout. Exit: playable at 60 fps at 800p with no desk.

> Deferred by request: the Steam Deck build is a special mode that adjusts UI scale. Not designed
> yet, not started. It is listed here so it is not lost.

**Phase 4 — Android.** Capacitor shell, storage adapter, Play Games achievements with the same
mapping table, the full-bleed window, the Deck UI-scale preset on phones and the QR share surface.
No touch redesign: test the shipped build on real hardware first. Exit: an internal-testing build on
a mid-range phone that plays a full run.

**Phase 5 — store readiness.** Play Console listing, 64-bit target SDK, adaptive icon, tablet pass,
privacy policy (the game collects nothing, which makes this short), and the review build.

## Open decisions, with a proposed answer

1. **What happens to the 18 achievements over Steam's cap?** Proposed: hold them back from the
   portal and register the first 100 by player-visible weight, then add the rest once profile
   features unlock. Alternative: cut to 100 permanently. Do not shrink the in-game list — the game
   can own achievements Steam does not.
2. **Do saves sync between Steam and Android?** Proposed: no server, no account. Each platform keeps
   its own profile, and a profile can be moved between them with the same code-and-QR mechanism used
   for maps. Cross-platform cloud sync is a backend and a privacy policy, and it is not worth it for
   v1.
3. **Which Android distribution?** Proposed: Google Play only, phones and tablets, no sideload
   channel. The bundle is small enough that an APK on the website is tempting but it puts a second
   update path in the tree.
4. **Does the web build stay?** Proposed: yes, as the demo and the itch-style link, and as the thing
   the smoke tests drive. It is also the only zero-install way to play.

## Risks

- **Achievement renames after release** are permanent for players. Settle the mapping before Phase 2
  ends.
- **localStorage migration** can lose a profile if the first disk write is not atomic; write to a
  temp file, fsync, rename, then delete the old key.
- **Android WebView is not Electron.** Vendor WebView versions lag; test on a real low-end phone,
  not an emulator, before believing the frame budget.
- **Steam Deck verification is not something the repo can do.** It needs hardware, and the frame
  numbers in `docs/PERFORMANCE.md` are desktop numbers.
- **Workshop moderation and the content policy** apply the moment maps can be published. A map is
  only a code, but Steam still reviews the item.
