# Verification report

Baseline 497b37921f4996d0612b59667c191f77ab1f479f8; Linux x86_64 Dot cloud, Debian 13, Node v24.24.0. Downloaded official WPILib Linux x64 27.0.0-beta-2 archive and cloned upstream release commit 4d3a53d138fb60f26f6543ca45bd9092c64a1147.

## Passed

- npm ci; npm run build; npm test: 54 passing ordinary tests (including new sample, export validation and view regression cases).
- npm run format:check; npm pack and npm install --offline into an isolated prefix; CLI version and help; installed Skill and license matched source.
- Real upstream native modules extracted from the release archive: node --test test/beta2-native.mjs, 1 passing. Native change index [10,13] and sample index [10,11,12,13,14]. Adapter returned the expected values and timestamps for reconstructed AdvantageKit loop samples and ordinary NT repeated records. Actual native export worker succeeded for csv-table, csv-list, wpilog and mcap, including repeated entries and file signatures.
- Packaged CLI doctor recognized the official executable path and reported the new exact support version. Packaged app start failed cleanly; subsequent app status reported running:false.

## Real Electron headless follow-up

The same Dot cloud was reattached and the exact PR build and official Linux executable downloaded again. Electron's documented headless display backend and Chromium's normal SwiftShader OpenGL ES driver allowed the real app to run with no X server. Launch flags: --ozone-platform=headless --use-gl=angle --use-angle=swiftshader. No unsafe fallback, sandbox or ownership changes. The smoke used an explicitly isolated user-data directory and the existing loopback external-port CLI mode, not managed app start. The default headless driver initially failed 3D WebGL context creation; selecting the supported software graphics driver resolved this.

Build then run ASCOPE_APP=/path/to/official/app ASCOPE_NATIVE_BUNDLES=/path/to/extracted/bundles node --test test/beta2-headless.mjs. One full real Electron test passed both with the source build and with the freshly packed and offline-installed CLI (ASCOPE_BIN pointing to the installed dist/cli.js):

- doctor reported version 27.0.0-beta-2, ready and compatible, no asset failures; snapshot and actual log open succeeded.
- Synthetic WPILOG: both AdvantageKit and ordinary NT values, two changes versus five samples; exact sample and change times and values checked. Samples graph returned value 4 at sample 12, last change 10. Actual CLI four-format exports checked rows and signatures.
- Real WPILib Beta1 Commands v3 protobuf schema: Parent running 11–14 and Child 12–13, parent relationship and requirement verified in real native graph.
- Statistics per-sample count 5 and mean 5.2; time-weighted duration 4 s and mean 4.75.
- 2D and 3D two cameras with a vision target attached to one, 3D FOV 80 and aspect ratio 16:9, native index list and camera 1 selected. PNG screenshot captured.
- Layout save initially exposed the new 2D renderer state, and real load exposed the queued documentation hash versus canonical path. Both corrected without weakening state validation. Actual round trip and restored selected 3D camera and bindings passed.
- External-port mode correctly reports managed:false; isolated child process stopped and temporary files removed.

The test uses the official released native Log and export worker for fixture generation and the real CLI for all interactions. The scheduler descriptor and bytes are generated from public WPILib Beta1 schema; all values are synthetic.

## Not verified

- Normal managed application startup in a visible Linux desktop remains unverified. Initial cloud Xorg attempts failed to establish listening sockets, and normal app start failed due missing X server. Headless Electron verifies actual native renderer and CDP behavior including software-rendered 3D, but is not a real X/Wayland window or the full historical 452-field fixture suite.
- Windows/macOS, live-data and real robot remain untested; no user's Mac or Codex was used.

## Review

Draft only, no merge or release. Complete ordinary managed/display desktop and historical fixture checks before declaring full platform compatibility. Headless real Electron now verifies the affected Beta 2 workflows, not only mocks or native module tests.
