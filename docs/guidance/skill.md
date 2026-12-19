# Maintaining the bundled Skill

Users install the contents of [skills/ascope/](../../skills/ascope/). Keep the use cases, first command, and common workflows in [SKILL.md](../../skills/ascope/SKILL.md). Link to details in `references/` as needed. Keep repository workflows in the [developer documentation](../README.md).

Check each change against the built CLI's `--help`, JSON results, and permission boundaries. Verify argument order, the source of referenced IDs and values, recovery steps, and versions. Follow the [package checks](verification.md#package-checks) to compare the entire installed copy in a temporary home directory. Leave existing user Skills untouched.
