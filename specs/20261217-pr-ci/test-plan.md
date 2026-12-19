# Verification plan

- A1 Run `node --test test/ci-matrix.test.mjs` for documentation, Skill, mixed, and unknown paths. Verify that the actual PR #3 diff selects no Windows or macOS jobs.
- A2 Use PR #4's code diff to verify Linux and Windows in main CI and macOS alone in the advisory workflow. Check references and expressions with actionlint. Confirm both workflows finish independently on a draft PR.
- A3 Check job sets and upload conditions for `push`, `workflow_dispatch`, and release calls. Confirm `publish` depends on `verify`. With Node.js 22.15.0 and 24, run CI's dependency installation, formatting, packaging, testing, and offline installation in temporary directories. Clean up the temporary installations. No npm publication is required.
