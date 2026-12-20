# Event review verification

2026-12-20 · [Full r2](spec.md) · Baseline `origin/main` at `264825f58cf466c4bda906bc752c436fe27aaafe`

Tested the source build and a temporary offline installation of its npm tarball on macOS 27.3 arm64, Node.js 22.23.2, npm 10.9.8 and AdvantageScope (WPILib) 27.0.0-alpha-6. The package version remains 0.2.0. Tests used isolated profiles and only the managed test Hubs. The [reproductions](research.md) describe the original failures.

## Results

- **A1 Table.** In the 452-field log, the interval from 62 to 62.1 s returned five of 2,650 rows for Enabled, Auto Result and battery voltage. An exact absolute request at the cancellation returned one row with `false`, `CANCELLED` and 9.354 V. The timestamps matched the raw series and the values matched a single multi-field sample. Eight intervals matched a full paged read filtered independently. A background read by tab ID and a read by port on our own Hub left the selection intact.
- **A2 Console.** The exclusion filter hid the cancellation and a case-insensitive inclusion filter returned it. Filtered export still worked. A second log returned the expected 17 of 19 messages. Bundled renderer tests covered equal timestamps, empty intervals and pagination. An additional local check compared 4,000 generated Table and Console reads with a linear reference.
- **A3 Graph.** With 20–30 s visible, both the cursor and an explicit request for 62.031138 s returned `ready: false`, the visible range and no plotted values. After intentionally zooming to 61.95–62.1 s, both plotted values matched the log. Snapshots retained the time, tabs and view. An initial screenshot comparison caught the fading scrollbar. After it settled, the installed client's before and after Table screenshots were byte-identical.
- **A4 Compatibility.** Five regression checks failed against the old build. After `npm ci`, `npm run format:check` and `npm run build`, all 48 ordinary tests passed with `npm test`. Both `npm run test:desktop` and the installed run with `ASCOPE_BIN` passed. Probes verified one JSON object on stdout, empty stderr and exit codes 0, 2 and 5 for success, invalid usage and data errors. Source replacement and response size limits were exercised in the bundled renderer.
- **A5 Live follow.** A local NT4 simulator published a counter, a boolean and a string. The baseline failed eight consecutive implicit samples. Each new build returned all ten samples, with an advancing counter and no field timestamp after the request. A paused read used the selected time. Following resumed, an explicit future time failed with OUT_OF_RANGE, and after disconnect the command failed with SOURCE_NOT_READY. Both failures exited 5. The managed instances and loopback servers exited.

## Additional evidence and limits

A 6.41 s elevator simulation showed five rows from 4.83 to 4.902 s. The `MOVE_LOWER` state preceded the 0.2 m goal by 10.803 ms. This measures only the time between log entries. At 5.6 s the raw sample and the in-range graph agreed on the 0.2 m target and 0.2011 m position. A graph showing 3.9–4.7 s declined to supply the earlier target. Loading the simulation and replay together produced four matching rows for the two goal and position pairs.

Followed the [package checks](../../docs/guidance/verification.md#package-checks) with `npm pack`, an offline install, version and help checks, and `node scripts/check-skill.mjs`. The license, installed Skill and build output matched. Local links resolved and 87 example invocations parsed against both builds. The global installation and user Skill were untouched.

Reproduce the automated checks in [argument tests](../../test/arguments.test.mjs), [renderer tests](../../test/renderer.test.mjs) and [desktop tests](../../test/desktop.mjs) using the [test plan](test-plan.md). Logs, transient NT4 samples and screenshots stay in the local test directories. Desktop testing covered macOS only. No real robot was contacted. A live sample gives the last recorded value and timestamp. It cannot distinguish a constant signal from missing updates.
