# Verification matrix

Use every row that applies. Record the baseline, actual Node.js version, platform, app version, and build under test. Explain any checks you skipped.

| Change | Minimum evidence |
| --- | --- |
| Documentation and navigation | Check relative links, compare examples with help, and inspect the diff for unrelated files. |
| TypeScript or CLI contract | Run a clean build and ordinary tests. Check JSON, stderr, and exit codes for successful and failing commands. |
| Sessions, CDP, or renderer behavior | Also run the isolated desktop suite. Record target selection, version, recovery, and session cleanup after failures. |
| Skill, packaging, or installation | Install the tarball offline in a temporary directory. Verify version, help, license, and installed Skill files. |
| Live data | Distinguish simulation, loopback, and real devices. Record connection and disconnection. Without permission, test only isolated environments. |

## Ordinary tests

```sh
npm ci
npm run build
npm test
node dist/cli.js --help
node dist/cli.js --version
```

Tests read `dist/`. Rebuild after source changes. See [ci.yml](../../.github/workflows/ci.yml) for the exact cross-platform CI steps.

## Package checks

Use Bash or Git Bash. Install into a temporary prefix to exercise the packaged CLI independently of any global ascope installation.

```sh
set -eu
client="$(mktemp -d)"
npm pack --pack-destination "$client"
npm install --offline --no-audit --no-fund --prefix "$client" "$client"/*.tgz
bin="$client/node_modules/.bin/ascope"
test "$("$bin" --version)" = "$(node -p 'require("./package.json").version')"
"$bin" --help
node scripts/check-skill.mjs "$client"
diff LICENSE "$client/node_modules/ascope/LICENSE"
diff -r skills/ascope "$client/.agents/skills/ascope"
```

## Desktop checks

Set `ASCOPE_APP` to the app path and `ASCOPE_LOG` to the known fixture described in the [README](../../README.md#contributing). Run `npm run test:desktop` first. For distribution changes, also test the installed package in the same shell using the temporary prefix above.

```sh
ASCOPE_BIN="$client/node_modules/ascope/dist/cli.js" npm run test:desktop
```

Confirm that the test instance exited. Keep any necessary screenshots and layouts locally for review. Mocks cannot establish desktop compatibility. Opening a local log provides no evidence about a real robot connection.

## Beta 2 headless smoke (Linux)

For a reproducible synthetic fixture without the historical private log, build the CLI, extract the official pinned application's app.asar with Electron ASAR into a temporary directory, and point ASCOPE_NATIVE_BUNDLES to the extracted bundles directory. If necessary, put a temporary package.json containing {"type":"module"} beside bundles so Node can import the native modules. Use:

```sh
ASCOPE_APP=/path/to/official/app ASCOPE_NATIVE_BUNDLES=/path/to/extracted/bundles node --test test/beta2-native.mjs test/beta2-headless.mjs
```

Set ASCOPE_BIN to an installed package's dist/cli.js to repeat the headless smoke using the installed CLI. The second test launches the real desktop executable with the official headless Ozone backend and ordinary software GL driver, opens a synthetic WPILOG, and drives the Hub through the CLI's external-port interface. It verifies sample timestamps, Commands v3, numeric samples in all four export formats (including reopening the exported WPILOG and checking MCAP records), statistics, 2D/3D camera binding, the original tab types and layout round trip. The test terminates only its own isolated process. It does not replace the managed-session visible-desktop checks above, and does not disable Chromium's safety flags.
