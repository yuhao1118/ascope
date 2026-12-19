# Contributing to ascope

ascope ships a CLI and an Agent Skill together. Start with the relevant user workflow in the [README](README.md), then follow the links below. Instructions in subdirectories cover local concerns.

| Task | Read next |
| --- | --- |
| Scope a request, bug fix, or contract change | [Choose a spec](docs/guidance/spec.md) and [maintain task records](specs/AGENTS.md) |
| Create a branch, work in parallel, or submit a PR | [Worktrees and review](docs/guidance/git.md) |
| Change commands, sessions, or the desktop adapter | [Source guidelines](src/AGENTS.md) |
| Change instructions for agents | [Skill maintenance](docs/guidance/skill.md) |
| Choose tests and collect evidence | [Test guidelines](test/AGENTS.md) and [verification matrix](docs/guidance/verification.md) |
| Maintain documentation or prepare a release | [Documentation index](docs/README.md) and [publishing guide](docs/guidance/publishing.md) |

## Workflow

1. Verify the repository, worktree, baseline, and requested scope. Classify the task. For Full and Lite, show the current spec to the user before implementation. Proceed if that revision already has explicit approval. Explain why a fast-track change qualifies.
2. Use a separate branch and worktree for each independently mergeable task. Read the applicable directory guidelines before editing. Keep help, README, Skill, and tests in sync with public behavior.
3. Verify the affected paths. Record the actual environment, failures, and untested cases. Review the diff against the baseline. Report results and remaining review risks.
4. Commit, push, and open a PR within the user's authorization. Confirm the scope of merging, publishing, accessing a real robot, or changing external systems separately. Even read-only robot observation requires an explicit target and authorization.

Preserve uncommitted user files and running sessions. Keep logs, personal settings, tokens, screenshots, and build artifacts out of Git. Never weaken managed-instance, version, window, or source checks to pass tests.
