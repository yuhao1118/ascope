# Test plan

Baseline main 497b379. Linux x86_64 cloud, Node 24.24.0. Official source and release tag 27.0.0-beta-2.

- Build, ordinary tests and format check. Verify unchanged point, default series, session, and invalid argument behavior. New cases cover sample mode bounds/paging, graph timestamp mismatch, all-samples export validation and camera/robot child grouping.
- Install the packed CLI with npm install --offline into a temporary prefix; check version, help, license and installed Skill content. Run doctor against the official extracted Linux app.
- Independently test actual released log model and export worker. Extract app.asar with the Electron ASAR utility into a temporary directory, keeping its bundles intact; if necessary add a temporary package.json containing {"type":"module"} beside bundles. Run ASCOPE_NATIVE_BUNDLES=/path/to/extracted/bundles node --test test/beta2-native.mjs. A synthetic AdvantageKit field updates at 10 and 13 seconds, with loop timestamps 10–14; an NT field has five recorded samples with two changes. Expect both sample series to contain all five timestamps, values 4,4,4,7,7 and change times 10,10,10,13,13; default series has two changes. Actual native export worker returns five CSV-table rows, repeated CSV-list entries, and WPILOG/MCAP signatures.
- Desktop: use isolated temporary HOME and official Linux release with npm run test:desktop when a display and documented historical fixture (452 fields, specific auto/pose events) are available. Verify session cleanup, app version, all existing controls and layout/readback, then test new styles, statistics and camera roles. A blocked launch must not be treated as a pass.
- No real robot, user desktop or user's Codex.
