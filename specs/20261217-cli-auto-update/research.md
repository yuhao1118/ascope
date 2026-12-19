# Existing behavior and trade-offs

See the [spec](spec.md) for the baseline. This investigation covered only behavior present at that point.

## Entry points and constraints

- The [Skill](../../skills/ascope/SKILL.md) already asked agents to check the version and run diagnostics. Agents use noninteractive JSON. Checking during `doctor` allows updates before inspecting capabilities or manipulating windows. Callers that skip diagnostics keep using the local version.
- The [CLI](../../src/cli.ts) statically imports parsing and execution logic. The [parser](../../src/core/arguments.ts) depends on the current command catalog. [Command execution](../../src/commands/run.ts) reads the version at runtime and renderer operations load bundled files. Replacing the global directory in place can mix versions within one operation. Make replacement exclusive with desktop commands and prevent uncoordinated background writes.
- The [protocol](../../src/advantagescope/protocol.ts) targets AdvantageScope 27.0.0-alpha-6. [Target validation](../../src/commands/target.ts) checks the exact version. Comparing only npm versions could break a working CLI and desktop combination.
- [Skill installation](../../src/commands/skill.ts) copies a directory and refuses to overwrite different content. Retain this protection at first install. Later syncs must distinguish an unmodified older distribution from user edits.

## Local inspection and isolated installation

The global ascope on macOS was 0.1.1. Its wrapper used Node.js 22.23.2 while the shell default was 20.19.4. The default npm and the npm paired with the CLI's Node reported different global prefixes. Calling npm via `PATH` could update the wrong installation.

With Node.js 22 in a worktree with an existing `dist/`, `npm pack --offline --ignore-scripts` produced a 0.2.0 tarball. Installing it with `npm install --global --offline --ignore-scripts --prefix` in a temporary path containing spaces linked the global binary to `lib/node_modules/ascope/dist/cli.js`. The installed `package.json` matched the source byte for byte. `--version` and `skill path --json` worked. The temporary directory was removed. Neither a global path nor a manifest establishes consent for online updates. No new features or publication status were tested.

## Decisions for r3

At the baseline, `skill install` without arguments returned `USAGE`. Help examples, CI, tests, and release checks depended on project installation and needed to migrate together. A complete user copy shares general guidance across repositories. Each team member must install it once, and repositories cannot pin that copy through Git.

The [lark-cli update command](https://github.com/larksuite/cli/blob/main/cmd/update/update.go) and [global Skill sync](https://github.com/larksuite/cli/blob/main/internal/selfupdate/updater.go) informed the single entry point and the ability to sync even when the CLI is current. ascope already distributes the full Skill in its npm package, so the installed version supplies the content. Automatic installation of compatible releases is an additional ascope choice.

Letting npm manage one version removes r2's launcher and multiple cached versions. In-place installation cannot guarantee atomic rollback. Test concurrency, interrupted installs, and recovery. Defer updates and report why when writes cannot be scheduled safely.
