# Developer documentation

The [user guide](../README.md) covers the distributed CLI and Skill. Start with the [contributor workflow](../AGENTS.md) when changing the repository. Use the pages relevant to your task.

| Question | Where to look |
| --- | --- |
| What should I write and who needs to approve it? | [Change classification](guidance/spec.md) and [spec templates](reference/spec-templates.md) |
| How do I work on two changes at once? | [Worktrees and pull requests](guidance/git.md) |
| Where does a command run? | [Architecture map](../ARCHITECTURE.md) and [source guidelines](../src/AGENTS.md) |
| How do I update the bundled Skill? | [Skill maintenance](guidance/skill.md) |
| How do I verify the CLI, Skill, and desktop together? | [Verification matrix](guidance/verification.md) and [test guidelines](../test/AGENTS.md) |
| Where can I find earlier decisions? | [Task records](../specs/AGENTS.md) |
| How do I publish a verified package? | [Publishing guide](guidance/publishing.md) |

## Design history

Earlier specs preserve the requirements and verification limits of each revision. Use the [current user guide](../README.md) and `ascope --help` for supported commands.

| Topic | Records |
| --- | --- |
| Initial CLI and Skill | [Design](../specs/20261216-ascope/plan.md) and [verification](../specs/20261216-ascope/report.md) |
| Platform support and MIT licensing | [Cross-platform spec](../specs/20261216-cross-platform/spec.md) |
| Desktop automation | [GUI inventory](../specs/20261216-gui-parity/research.md) and [tested features](../specs/20261216-gui-parity/report.md) |
| Renderer bundles and module boundaries | [Architecture refactor](../specs/20261217-architecture/spec.md) |
| Global CLI updates and user Skills | [Update contract](../specs/20261217-cli-auto-update/spec.md) and [verification](../specs/20261217-cli-auto-update/report.md) |
| Platform selection in CI | [PR workflow spec](../specs/20261217-pr-ci/spec.md) |

## Maintaining these docs

Keep workflows in `guidance/` and reusable templates or lookup tables in `reference/`. Keep task-specific plans, trade-offs, and results in `specs/`. Put lasting development constraints in the nearest `AGENTS.md` and link to them with relative paths. Maintain a single copy of each checklist.
