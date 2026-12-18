# r3 verification report

2026-12-17 · Baseline `main` at `d9e3f61` · macOS arm64, Node.js 22.23.2, npm 10.9.8. Tests used temporary user directories and npm prefixes without invoking the system-wide ascope installation.

- `npm ci --no-audit --no-fund`, `npm run format:check`, `npm run build`, and `npm test` passed. All 39 ordinary tests passed.
- A1/A2 Used `npm pack` and installed offline in isolation. Verified `--version`, help, `LICENSE`, and the entire user Skill directory. Both forms of the old `--project` invocation were rejected without writing user or project copies. The script verified the temporary home before running installation with no arguments.
- A3 Built fixture packages labeled 0.1.0 and 0.2.0 from the current code. Replaced `fetch` in the test process and used real npm to upgrade in a temporary global prefix containing spaces. Verified that `--check` did not install and source, project, and npx layouts rejected writes. Covered wrong prefix, digest failure, user-added and deleted files, other owners, whole-directory deletion, and catch-up sync. Injecting a Skill directory rename failure restored the original copy and left the upgraded CLI in place. A second update finished the Skill sync.
- A4 Used noninteractive `doctor` to verify enabling, caching, backoff, network loss, CI and offline skips, disabling, and automatic upgrades. Lock and session fixtures exercised busy guards. Both the source build and offline-installed package passed `npm run test:desktop` against AdvantageScope WPILib 27.0.0-alpha-6 and the README's 452-field log. Assertions covered sessions, data, time, windows, views, and layouts. Both test instances stopped.

## CI follow-up

The first macOS and Ubuntu runs passed. All update tests passed on Windows, but the existing process identity check reported `CONNECTION` after 6.47 seconds. Ordinary test files were serialized to avoid simultaneous npm packaging, installation, and PowerShell process checks competing for resources. Identity rules, assertions, and timeouts stayed intact. Logs did not retain the underlying PowerShell error, so resource contention remains unconfirmed.

## Limits

- No public npm release, real user upgrade, or robot connection took place. Windows and Linux ordinary tests ran in CI. Their graphical desktops were untested.
- npm replaces files in place. Preparation has a deadline and actual writes wait for npm to finish. Power loss mid-write was untested. Atomic rollback of the global installation cannot be guaranteed. In-process coordination excludes external npm operations and new processes started at the instant the launcher is replaced.
- Only registered, unmodified user copies refresh. An active agent may still have older instructions loaded. Failed syncs can be retried. Retained backups need manual review.
