# First verification of desktop feature parity

2026-12-17 · r1 · Local ascope 0.2.0 · [Requirements](spec.md) · [Gap inventory](research.md) · [Per-item tests](test-plan.md)

The user approved development of A, B, C, and X01 robot connections. Testing used only local and isolated loopback addresses. Dedicated DS diagnostics, X02 log downloads, X03 publishing and tuning, X04 network video, and X05 XR were outside the implementation. This verification used a locally built npm package.

## Reproducible environment

- macOS arm64, Node.js 22.23.2, AdvantageScope WPILib 27.0.0-alpha-6. The app and log matched the research baseline. `akit_26-12-02_00-49-41.wpilog` initially had 452 fields. Windows, Linux, other versions, and real hardware were untested.
- `npm run build` succeeded and `npm test` passed 27 tests. `npm run test:desktop` passed against both the source build and installed package entry point. Tests used temporary home directories and independent managed processes. See the [README](../../README.md) for environment variables and fixture requirements.
- `npm pack` generated `artifacts/ascope-0.2.0.tgz`. Tests verified offline installation in a temporary directory, an offline npx listing of 13 types, project and isolated user Skill installation, and directory comparisons. Skill structure validation passed. Neither the global CLI nor the user's Skill changed.
- See [parity.test.mjs](../../test/parity.test.mjs) for unit tests and [desktop.mjs](../../test/desktop.mjs) for desktop scenarios. Test artifacts and local samples stayed out of the package. CI retained the existing three-platform matrix. No remote CI results were available for this round.

## Tabs and layouts

The desktop suite added each of the 12 types and selected the fixed Documentation tab. It ran `view show`, `view options`, and `view read` for each, then round-tripped the mixed layout. All types were recognized. A successful read on an empty tab establishes only that its state can be queried. Controls and assets were not exhaustively tested.

| ID | Observations and remaining checks |
| --- | --- |
| T00, G01, G08 | Documentation was protected and Metadata reused its UUID. Tested add, select, rename, close, move, stale references, preview, and mixed-layout restore. An uninitialized 3D camera once became a default on restore. Now only absent camera state may initialize to native defaults. Saved cameras are still compared and pending initialization is reported in a queue. Interruptions and cross-window rollback remain partially tested. |
| T01 | Tested dual axes, discrete entries, smoothing, ranges, differentiation, and robot mode. Unit presets, integration, and all Alerts combinations remain unverified. |
| T02, T03 | Verified robots, models, fields, vision relationships, visibility, and a 62° camera FOV round trip. Trajectories, heatmaps, game pieces, camera overrides, and custom models need more fixtures. |
| T04, T05 | Tested table timestamps and jump, Console messages, exclusion filters, highlighting, and filtered text export. The sample lines were `SUCCESS` and `CANCELLED`. Some ANSI and DS message types remain untested. |
| T06 | Opened a log and a copy together and bound their BatteryVolts fields as reference and absolute error. Observed 9,425 values and maximum error 0. Repeated recipe application worked. Rolling live intervals were untested. |
| T07 | The desktop confirmed the empty tab and unready state. A mock controller covered stepping, automatic sync, and lock guards. Native local selection exposes only a dialog. `video open --interactive` requests selection. Check readiness separately. No video was actually selected, decoded, or played. |
| T08, T09 | Verified joystick slot 0, target and measured module velocities, Rotation2d heading, settings, reads at another instant, and type rejection. Both sets returned four modules. Local `artifacts/swerve-0.2.0.png` showed 61.2 seconds with the display scale at 0.4 m/s. Some wheel orders and joystick assets were untested. |
| T10, T11 | Native settings and result interfaces were connected. Tested empty tabs and the split-array parent in Points. The sample lacked a complete Mechanism2d. Ligaments and all point combinations remain unverified. |
| T12 | Read ProjectName. Adding Metadata again selected the existing tab. Same-name keys across logs were not exhaustively tested. |

## Sources, export, and workspaces

| ID | Observations and limitations |
| --- | --- |
| G02, G03, G04 | Verified parent-child bindings, idempotent application, stale revision rejection, sidebar expansion and visibility, field trees, types, simultaneous sampling, step, preview, pan, enabled zoom, and segments. Changing the selected tab after preflight invalidated the old revision. |
| G05 | Reopened WPILOG, exported WPILOG, and CSV list. Simultaneous opening gave `/Log0` and `/Log1`. Appending preserved original root keys. AdvantageScope handled alignment. Each source reported UUID, prefix, and indexing state. Internal numeric offsets were not returned separately. Other extensions reached native readers, but converter and license combinations were untested. |
| G06, X01 | The local WPILib test service failed to start. An NT4 WebSocket test endpoint listened only on 127.0.0.1:5810. The installed package ran `source connect --address 127.0.0.1 --mode nt4`, `source reconnect`, and `source sim --mode nt4`. Each `data get NT:/AscopeTest` returned time 9 seconds and value 42.5. The server observed closure after each `source disconnect` and only subscribe text requests. Also verified timeout and stopping an unsuccessful search with no service. Systemcore USB and Wi-Fi checks only previewed addresses. Other modes, real links, and protocol compatibility were untested. |
| G07 | For prefix `/RealOutputs/Auto/Result`, csv-list, csv-table, wpilog, and mcap all completed encoding and passed file header and size checks. Checked CSV events and reopened WPILOG. No complete independent MCAP comparison. Timeouts clean CLI temporary files while app decoding may continue. No separate cross-process cancellation command exists. |
| G08, G09, G10 | Verified starting, saving, previewing, and restoring two Hubs in place. Satellite creation, separate capture, closure, and restoration in a new session passed. Verified resizing and reload preview. Adding a Hub at runtime, app zoom, and full screen remain native menu actions. In-place loading requires equal window counts and no satellites and preserves geometry. Full restore uses `app start --layout FILE --session NEW`. |
| G11, G12, H01 | Verified preference preview and theme writeback, asset counts, and help links. Tokens remained hidden. Attached instances refused preference writes. Separate downloader progress and system interactions still require the GUI. |

## Further verification

Prioritize cross-platform desktop runs, non-WPILOG converters, local media, complete mechanisms, and invalid asset samples. Multi-window interruption recovery, large exports, and independent format readers still need tests. Recheck Hub module references, controller configurations, and native state structures on upstream upgrades.
