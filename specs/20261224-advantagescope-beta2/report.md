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

## Independent PR review (December 24, 21:53 UTC+8)

Re-read the project guidelines, inspected the exact PR head 17faa818 and compared affected native APIs against the official 4d3a53d tag. No new blocking functional defect found in that implementation. Corrected the user-facing ambiguity: `data get` and `data sample` return the last changed value and their `sampleSec` is a change time. Kept the JSON contract and default behavior unchanged. Grouped sample paging and value lookup to make the two indexes explicit; recorded file ownership in the plan. Tightened isolation cleanup and bounded the CLI subprocess in the headless test. No new production dependency, app permission, or CI workflow change.

Reverified independently on the same Dot cloud platform (Linux x86_64, Node 24.24.0), using a new checkout and the official Beta 2 ZIP. Ordinary 54 tests, format, build, offline installation, license and installed Skill comparison, and installed `data series --help` passed. The expanded real official Electron smoke passed with the source build and again with the offline-installed CLI; native-module test passed as well.

- Late-starting AdvantageKit field: first value at 12 seconds, exactly the three sample times 12, 13, 14; no synthetic sample before first value.
- Both CSV formats: the five numeric sample times and values were checked individually. Reopened the actual `/Drive` WPILOG export through the real app/CLI, without the original AdvantageKit clock in the export, and observed five recorded entries `[10,11,12,13,14]` with `[4,4,4,7,7]` versus two changes. Checked the actual MCAP numeric messages (channel, log time, JSON value) in the generated uncompressed chunks, rather than merely the file signature; the native module test also checked the ordinary NT channel. The MCAP fixture assertion is test-only, not a production reader.
- Exercised `view show`, `view options` and `view read` for the remaining original creatable tab types on the synthetic log; layout round trip including those tabs and the new 3D cameras passed.

The above strengthens evidence for the already approved r1, not a redesign or expanded public contract. No private log or screenshot in Git. Standard managed startup with visible display, full historical fixture, platform desktop tests and hardware remain unverified, as before.
