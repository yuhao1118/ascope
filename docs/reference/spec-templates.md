# Task templates

Copy the relevant sections into the [task directory](../../specs/AGENTS.md). Replace brackets with actual details. Mark unresolved items as pending. Give each acceptance criterion an observable outcome.

## spec.md

```md
# [User goal]
[Date] · [Full / Lite] · r1 · [Researching / Awaiting review / Implementing / Awaiting verification / Complete]
Baseline [branch and SHA]. User approval [revision and evidence, or pending].

## Goals and exclusions
[Who needs to accomplish what, in which environment, and what stays unchanged]

## Public behavior
[Examples, defaults, JSON, error codes, permissions, and compatibility]

## Acceptance criteria
- A1 [Preconditions, action, and observable result]
- A2 [Expected error, absence of side effects, or recovery path]

## Revision history
- r1 [Decisions and outstanding questions]
```

## Supporting files

| File | What to record |
| --- | --- |
| `research.md` | Current reproduction steps, version and entry points, alternatives, and trade-offs |
| `plan.md` | Module boundaries, call sequence, state ownership, recovery, and migration |
| `tasks.md` | Use `- [ ] A1 Implementation and verification method` per task. Check completed items and explain deferrals. |
| `test-plan.md` | Platform, fixtures, commands, expected success and failure, and cleanup for each criterion |
| `report.md` | Baseline, build under test, environment, commands, results, evidence locations, failures, and gaps |

For Lite, put research, planning, and results in sections of `spec.md`. Review every acceptance criterion before delivery. See the [initial CLI verification report](../../specs/20261216-ascope/report.md) for an example.
