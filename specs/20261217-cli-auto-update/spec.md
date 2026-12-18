# Update the global ascope CLI and user Skill together

2026-12-17 · Full · r3 · Complete

Baseline `main` at `d9e3f616722936001fab7e0a809ca7507424d7b3`. After reviewing r3, the user explicitly requested implementation, a push, and a PR.

## Installation and migration

Each team member should set this up once on their machine.

```sh
npm install -g ascope
ascope skill install
ascope update --enable
```

- A1 Install the full `SKILL.md` and references only under `~/.agents/skills/ascope/` for the current user. Retain `--user` for older scripts. `skill path` still points to the bundled source. Leave the user's agent configuration untouched until an explicit Skill install.
- A2 Remove `skill install --project DIR`. Return `USAGE` (exit 2) with guidance to run `ascope skill install`. Never redirect this old invocation to the user directory. Leave existing project copies unscanned, unchanged, and in place. Project maintainers should review custom content and duplicate names before deciding whether to remove a copy. Team asset paths and observation procedures still belong in the project's own Skill or `AGENTS.md`.
- Continue supporting npx, project dependencies, and offline use without automatic updates. Projects retain control of pinned versions. Each member installs the user Skill separately. Cloning a repository alone does not install it.

## Update contract

- A3 `ascope update --check` only checks. Plain `ascope update` upgrades the global npm package and syncs the managed user Skill. Check for a pending Skill sync even if the CLI is current. Never recreate an absent or deleted Skill automatically. Preserve edited copies, copies of unknown origin, and those owned by a different installation. Report conflicts and separate package and Skill outcomes.
- A4 `ascope update --enable` opts this global installation into automatic updates and tries an update immediately. `--disable` stops further automatic checks without downgrading or uninstalling. Once enabled, the agent's existing `doctor --json` path checks for compatible stable releases. Cache successes for six hours and back off for 15 minutes after failures. Defer installation during managed sessions or competing commands. Skip automatic updates in CI, offline, on attached ports, or with `ASCOPE_AUTO_UPDATE=0`. Other operations never initiate checks or replay commands.
- Preserve one JSON record. Attach the update status to `data` on successful diagnostics. A failed automatic check leaves the diagnostic result intact. Explicit update failures return structured errors and recovery advice. An active agent may still hold old instructions. Consult the matching version after an update and reload the Skill or restart the session as needed.

## Acceptance criteria

Verify A1 through A4 against the [test plan](test-plan.md). Isolate user directories and npm prefixes throughout. Preserve real projects, global installations, and running desktop sessions. See the [verification report](report.md) for results and gaps.

## Revision history

- r1 Interactive notices and manual updates missed noninteractive agents.
- r2 A multi-version launcher used bundled Skill instructions and left installed copies unchanged.
- r3 Remove project installation and maintain one complete user copy. Let npm manage the global CLI and sync the Skill with it. Drop the multi-version launcher. See [research](research.md), [plan](plan.md), and [tasks](tasks.md).
