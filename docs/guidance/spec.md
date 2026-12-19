# Choosing a spec

Assess the scope and cost of failure. Maintain one current revision per request. Begin with read-only research to identify the user workflow, existing contracts, and a reproducible way to verify the result.

| Track | Typical changes | Required records |
| --- | --- | --- |
| Full | New command family, cross-process architecture, session ownership, protocol, or runtime dependencies | `spec`, `research`, `plan`, `tasks`, `test-plan`, then `report` after verification |
| Lite | A well-defined fix to one command or a localized change to Skill behavior | `spec` with research and design, separate `tasks` and `test-plan`, then results in the spec |
| Fast track | Typos, navigation links, or local cleanup covered by tests, with clear scope and unchanged behavior, protocol, and safety boundaries | Explain scope and rationale in the work summary and report verification on delivery |

For Full and Lite, use the [templates](../reference/spec-templates.md) and [directory conventions](../../specs/AGENTS.md). Present the goals, exclusions, approach, acceptance criteria, and open decisions to the user. Wait for explicit approval of the current revision before implementation. You may write the spec and create an isolated worktree first. If the user explicitly asks to skip this step, record that instruction and still verify the change.

## Revisions

- For corrections within the approved scope, update tasks and tests directly. If the public interface, scope, key approach, or acceptance criteria change, increment the revision, summarize the differences, and pause affected work for renewed approval.
- Reclassify a fast-track change as soon as it affects public behavior. Fixing a spelling error in help qualifies for the fast track. Making an optional argument mandatory requires reviewing script compatibility and exit codes.
- Design review establishes what to build. PR review checks the actual changes and evidence. Neither approval triggers a merge or release.
