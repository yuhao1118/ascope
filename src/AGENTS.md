# Source guidelines

Trace the command from [cli.ts](cli.ts) to the module that owns its behavior. For new commands, also check argument validation, help, structured results, the [Skill](../docs/guidance/skill.md), and [tests](../test/AGENTS.md).

- `core` owns the public protocol. Preserve existing JSON fields, error codes, exit codes, and stdout behavior. Keep debug logs out of machine-readable output.
- `commands` coordinates operations and host files. Check targets and overwrite permission before writing. Clean up temporary files created by a failed operation.
- `session` owns platform discovery and process identity. Use path APIs and argument arrays. Attaching by port never grants managed-instance privileges.
- `cdp` handles local endpoints, messages, and timeouts. Use fixed renderer code and pass arguments by value. Never interpolate user strings into executable expressions.
- `advantagescope` adapts upstream APIs. Check the version, select the target, and read back writes. Share a deadline across waits. Restore temporary overrides and release connections and locks on failure.

Separate functions that change for different reasons. Leave a blank line between independent definitions. Explain native API restrictions and recovery logic in comments. Keep each rule in one place.
