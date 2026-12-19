# Reduce PR wait time for macOS runners

2026-12-17 · Lite · r1 · Local verification complete

Baseline `origin/main` at `d9e3f616722936001fab7e0a809ca7507424d7b3`. The user approved the r1 split and Linux coverage for the minimum supported Node.js version.

## Research and goal

The [PR #3 rerun](https://github.com/yuhao1118/ascope/actions/runs/50065826306/attempts/2) was canceled after about 15 minutes in the queue due to insufficient macOS ARM64 capacity. Even an allowed failure in the same workflow holds up completion until scheduling ends. Let the main checks finish independently and retain three-platform verification before publishing. Leave the CLI, Skill, branch protection, and npm publishing permissions unchanged.

## Design and acceptance criteria

- A1 Run documentation-only PRs on Ubuntu with Node.js 22.15.0 and 24. Inspect deleted and added paths in the PR diff. Treat Skill documentation, mixed changes, and unknown paths as code.
- A2 Add Windows with Node.js 24 for code PRs. A separate advisory workflow reuses CI to request macOS with Node.js 22.15.0 only for code PRs. Main CI finishes independently.
- A3 Require all four jobs for pushes to `main`, manual CI, and release verification. Only Ubuntu with Node.js 24 uploads `ascope-package`. Publishing depends on complete verification.

## Revision history

- r1 Covers the four trigger scenarios above. See the [test plan](test-plan.md) and [tasks](tasks.md).

## Verification results

- A1 and A2 ran the workflow's Bash steps on macOS arm64 against baseline `d9e3f61`. PR #3 (`4e53182`) selected two Linux jobs and an empty advisory matrix. PR #4 (`1b8503b`) selected two Linux jobs and Windows, with only macOS in the advisory matrix. An invalid commit failed the selection step.
- A3 passed actionlint. Push, manual, and reusable workflow calls each selected four jobs. Publishing still depended on `verify`, with one uploader and a consistent artifact name. Node.js 22.15.0 and 24.24.0 each passed formatting, `npm pack`, 35 tests, and offline installation. Version, help, license, and Skill checks passed.
- See the PR checks for hosted results. No release or desktop suite ran for this CI and documentation change.
