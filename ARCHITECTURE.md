# How ascope runs a command

Each command follows one execution path. ascope checks whether it can finish offline, selects a session and window if needed, then calls the renderer. To trace a feature, start with its command definition and follow it into the relevant operation.

| Entry point | Responsibility | Typical change |
| --- | --- | --- |
| `src/cli.ts` | Read argv, emit one result, preserve exit codes | Top-level error handling |
| `src/core/` | Command catalog, help, argument constraints, result protocol | Options, mutually exclusive flags, examples |
| `src/commands/` | Offline operations, locks and connections, dispatch, host files | Exports, multi-window restore, polling |
| `src/update/` | npm source and version checks, update state, exclusive access | Global upgrades and user Skill sync |
| `src/session/` | App discovery, identity checks, managed startup and shutdown | Platform support, startup layouts |
| `src/cdp/` | Target filtering, sockets, timeouts, arguments and fixed module references | DevTools protocol changes |
| `src/advantagescope/` | Renderer operations and validation shared with offline commands | Sampling, view bindings, layouts |

## Trace a command

Start in `src/core/commands.ts`. The parser and help generator share its signatures and descriptions. For user-facing changes, check the README, Skill, and tests as well.

For `view apply`, Node reads the recipe and checks the target Hub's version. The view module snapshots the current state, discovers available options from native controls, and computes bindings and settings on a copy. A dry run returns the proposed state. After a write, the module reads the view back. On failure it attempts to restore the previous state and reports the outcome.

`layout inspect` works offline. It shares structural validation with desktop restore. Only a running app can check installed assets. Node coordinates locks and rollback across multiple windows.

Acquire the session lock before window locks. Close the connection, release the window lock, then release the session lock. All waits share the remaining time for the invocation. Attaching to a port grants no ownership of the process.

## Running code in the Electron renderer

Converting an ordinary function to a string loses its module scope. Export renderer operations that depend on imports from `src/advantagescope/operations.ts`. At build time, esbuild bundles browser-side dependencies separately for each entry point. The CLI sends just the selected operation. The package contains no runtime compiler. Renderer modules cannot depend on Node's file, process, or network APIs.

CDP runs fixed internal operations. Paths, field names, and settings cross the boundary as values. The bridge supplies allowlisted native module references when necessary. Simple probes can use self-contained functions with no captured variables. Before adapting a new desktop version, verify the version probe, module references, and native state, then run desktop checks.

## Maintenance guidelines

Keep each module focused on one responsibility. Entry points coordinate stages. Give functions names that explain their rules and leave a blank line between independent definitions. Explain cross-process constraints, short-lived overrides, asynchronous races, and rollback conditions in comments. Keep dynamic types for private app objects inside the adapter. Use explicit types across boundaries.

## Where to make changes

| Task | Start with | Then check |
| --- | --- | --- |
| Add a command or option | [Catalog](src/core/commands.ts), [validation](src/core/validate.ts), [help](src/core/help.ts) | [Offline and session routing](src/commands/run.ts), [dispatch](src/commands/dispatch.ts) |
| Add a renderer operation | [Entry points](src/advantagescope/operations.ts), [request](src/advantagescope/protocol.ts) | [Build](scripts/build.mjs), [isolated tests](test/renderer.test.mjs) |
| Add a binding role | [Native type mapping](src/core/catalog.ts), [controls and options](src/advantagescope/view/schema.ts) | [Binding rules](src/advantagescope/view/bindings.ts), [layout state](src/advantagescope/layout/tab-state.ts) |
| Change how views are edited | [Snapshot and draft](src/advantagescope/view/draft.ts), [edits](src/advantagescope/view/edit.ts) | [Commit and rollback](src/advantagescope/view.ts) |
| Diagnose missing log data | [Source switching](src/commands/source.ts), [status](src/advantagescope/status.ts) | [Field loading](src/advantagescope/data/load.ts), [batch sampling](src/advantagescope/data/sample.ts) |
| Diagnose connections and process ownership | [Identity](src/session/owner.ts), [launch](src/session/launch.ts) | [Discovery](src/cdp/discovery.ts), [protocol](src/cdp/client.ts) |

Run `npm run build` to produce Node modules and standalone renderer functions. Running `tsc` alone produces only the Node modules. Use `npm run format` for source and tests. CI runs `npm run format:check`. Unit tests cover failures, isolated renderer tests exercise the bundled functions across the transport boundary, and desktop tests verify the real app's private interfaces.
