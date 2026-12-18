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
