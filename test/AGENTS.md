# Test guidelines

Choose checks from the [verification matrix](../docs/guidance/verification.md). Keep ordinary tests offline using `node:test` and the build output. Desktop tests live in `desktop.mjs` and require a real installation and a known fixture.

- Reproduce bugs before adding regression assertions. Cover success and failure for public commands. Check observable state, exit codes, and error fields.
- Isolate user settings, sessions, and installations in temporary directories. Release resources with test cleanup hooks. Never terminate a pre-existing user process.
- Use Node path APIs and `process.execPath` across platforms. Keep logs, screenshots, temporary packages, and output containing private paths local.
