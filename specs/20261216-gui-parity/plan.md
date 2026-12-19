# Command and implementation design

r1 · [Approved scope and results](report.md) · [Requirements](spec.md) · [Feature inventory](research.md)

This proposal includes commands that remained GUI-only. See the [verification report](report.md) for what shipped and the [user guide](../../README.md) for current commands.

## 1. Command structure

Keep `ascope <group> <action>` and existing group names and spellings. This table describes proposed additions. Braces list alternatives. Common `--session / --port / --window / --timeout / --json` options are omitted. Group related controls by task. Model listing, reading, setting, and triggering separately. Use explicit target values for writes so retries cannot toggle state a second time.

| Stage | Entry point, omitting ascope | Behavior |
| --- | --- | --- |
| A | `capabilities [--tab ID]`, `tab types` | List recognized tabs and version information offline. In a running window, evaluate source, assets, roles, and permissions. Offline results cannot establish runtime availability. |
| A | `tab add TYPE [--title NAME]`, `tab next`, `tab prev`, `tab move ID --before ID` or `--after ID`, `tab rename ID --reset` | Extend list, select, close, and rename. Locate by UUID. Return ID, type, position, title, and selection. At a nonwrapping boundary, report actual position and `unchanged`. |
| A/C | `layout inspect FILE`, `layout load FILE [--all-windows] [--dry-run]`, `layout save FILE [--all-windows]` | Inspect version and structure offline. Preview assets, affected windows, and potential losses online. Require explicit `--all-windows` for multi-window import. Never silently take the first window. |
| B | `view show`, `view options [--key KEY] [--binding ID]`, `view read [--at T] [--offset N] [--limit N]` | Read configuration, allowed values, and actual view data respectively. Default to the current tab and support `--tab ID`. Reject `--at` for timeless views. Offer time-specific reads only where computation is read-only. |
| B | `view set --set NAME=VALUE ...`, `view bind KEY --as ROLE [--parent ID] [--set NAME=VALUE ...]`, `view edit ID [--as ROLE] [--set NAME=VALUE ...]` | Change tab settings, add a source, or edit one binding. Retain `--model`, `--variant`, `--parent`, and `view field --game`. Reject duplicate properties. |
| B | `view move ID --before ID` or `--after ID`, `view clear --axis AXIS` or `--all`, `view apply FILE [--dry-run]` | Reorder sources within a group. Move parents with their subtrees. Batch changes target one tab. Retain remove, hide, and show-item. Require explicit clear scope. |
| B | `view jump T`, `view export FILE [--filtered] [--overwrite]` | Scroll Table or Console. Use `time seek` for time selection. Export all Console text by default. Require explicit filtering and report line count and filter. |
| B | `video open --interactive`, `video status`, `video seek T [--relative]`, `video step N`, `video play`, `video pause`, `video sync {auto,lock,unlock}` | Accept `--tab`. T is seconds from the media start. N is a signed frame count. Use `video seek -5 --relative` or `video seek 5 --relative` for ±5 seconds. Return matching video and log times and offset. Reject independent steps while locked. |
| B | `data tree [--prefix PATH]`, `data describe KEY`, `data sample KEY... [--at T]`, `sidebar show`, `sidebar reveal KEY`, `sidebar expand PATH`, `sidebar collapse PATH`, `sidebar set --width N` | Data queries preserve selection. Sample one log at one instant and return actual time or a missing-value reason per key. Explicit sidebar actions change the GUI. Preserve width on hide and restore. |
| B | `time step N`, `time idle`, `time preview T` or `--clear`, `time unlock`, `time speed N`, `time loop {on,off}`, `time zoom {enabled,all}`, `time pan SECONDS`, `time segments` | Step by native cycles and return actual steps and boundaries. Loop over the visible interval. Preview preserves selection. Keep range, play --speed, and follow. |
| B/C | `window controls {show,hide} [--height N]`, `window sidebar {show,hide}` | Controls affect the selected tab and return the effective value after fixed-height and window constraints. Sidebar applies to the Hub. |
| C | `source open FILE...`, `source add FILE...`, `source list`, `source sim [--mode MODE]`, `source reconnect`, `source disconnect` | Preserve single-file use. Append only to a historical source. At this stage reconnect only to verified loopback targets. Disconnect through supported controls. Neither pausing nor closing the whole app counts as disconnect. |
| C | `data export FILE --format FORMAT [--sampling MODE] [--period-ms N] [--prefix P ...] [--include-generated] [--overwrite]` | Export the full source using native settings. Sampling applies only to csv-table. Fixed sampling requires a positive period and akit requires a matching timestamp key. |
| C | `window list --all`, `window new`, `window popout --tab ID`, `window close --window ID`, `window set --window ID --set NAME=VALUE`, `screenshot FILE --window ID` | Default to Hubs only. Extended results include type and linked UUID. Gate window state operations on capabilities. Require an explicit ID to close. Use app stop for the last Hub. |
| C | `window reload --window ID --dry-run`, `window reload --window ID --confirm` | Managed windows only. Check media, connections, and linked windows first. Reject automatic reload for unrecoverable state. Allow only verified x, y, width, height, zoom, fullscreen, and focused settings. Request focus explicitly. |
| C | `app info [--topic TOPIC]` | Return version, About, license, help and feedback links, or resource locations. `tab types` links to per-tab help. Leave the browser closed by default. |
| C | `prefs list`, `prefs get NAME`, `prefs set NAME VALUE [--dry-run]`, `assets list [--kind KIND]`, `assets show ID`, `assets status` | Show instance-wide scope before preference writes. Asset queries return real IDs, dependencies, loadability, and errors without initiating downloads by default. |

Allow repeated `--set` and `data export` `--prefix`. Reject duplicates for other single-value options. Parse signed numbers in declared numeric positions, including negative steps. Split each name and value at the first equals sign. Match field and asset IDs exactly. Parse values according to each view's schema. Reject unknown keys, nonfinite numbers, out-of-range values, and invalid enums. Exclude arbitrary property paths and execution of expressions from configuration files.

### Targeting and concurrency

`tab types` works offline. `capabilities` queries a specific running instance for currently available actions. `view` and `video` default to the selected tab and accept `--tab ID`. `view apply`, single-tab writes, and `layout load` accept `--if-revision TOKEN`. Preflight returns the revision of the target tab or all windows being replaced. Include relevant configuration, sources, and links. Exclude the natural advance of playback. Reject stale requests after target switches, recreation, or edits. Even without a supplied token, check for changes between read and write within one request.

### Lists and selection

Metadata accepts optional combined filters with `view read --match TEXT --source NAME`. Set a persistent Console filter with `view set --set filter=TEXT`. Table and Console rows include timestamps. Use `time seek` to select a row's time or `time preview` to preview it. `view hide ID...`, `view show-item ID...`, and `view remove ID...` accept references from one tab only. Use `view apply` for bulk binding. `data describe` returns short names and full paths. `data sample` represents multi-key selection. Add loop, speed, preview, and display basis to `time status`. Store persistent time display preferences under `prefs`.

## 2. View contract

Each type describes configuration, readable results, and persistence independently. A single support flag cannot represent all three.

| Interface | Minimum result |
| --- | --- |
| tab types / capabilities | Type, display name, singleton, action status (available, conditional, manual, unavailable), reasons, dependencies, and next command |
| view options | Setting names, value types, units, ranges, current choices, roles, input types, parent constraints, operations, paging, and time selection. Follow available assets. |
| view show | Tab, type, title, settings, original bindings, parents, order, persistence scope, and revision. Report configuration even without bindings. |
| view read | Tab, type, ready, effective time and source, data or pages, missing inputs, and reasons. Default to 50 and cap at 500. Mark or reject oversized nested data explicitly. |
| Write result | Effective values, updated references, scope, unchanged, and warnings. Require successful readback before reporting success. |

### View vocabulary

These are canonical names. Derive fields, units, and enums from current configurations and assets. See [T00–T12](research.md#tabs) for full option coverage. Centralize short-name mappings and avoid using native names as unrestricted write paths.

| Type | Binding roles | Example settings and output |
| --- | --- | --- |
| graph | left, right, discrete. Styles include stepped, smooth, points, stripes, graph, alerts | leftRange, rightRange, leftUnits, rightUnits, leftFilter, rightFilter, showRobotMode. Read series and displayed values. |
| field2d / field3d | robot, ghost, vision, module-velocities, rotation, trajectory, heatmap. Only 2D has arrow. Only 3D has component, mechanism, game-piece, april-tag, tag-ids, axes, cone, camera-override | 2D orientation and size. 3D camera, fov, cameraPosition, cameraTarget. Read scene objects and visibility. Route numeric and structured rotations by input type. |
| table / console | column / message. Console has one source | filter and highlight only on Console. Rows include original time, value, and optional display text. |
| statistics | independent, reference, relative-error, absolute-error | timeRange, rangeMin, rangeMax, stepSize. Read measures and histogram separately. |
| swerve | module-velocities, robot-velocities, rotation | maxSpeed, sizeX, sizeY, orientation. Per-source arrangement, color, or units depend on role. |
| mechanism / points | mechanism / plus, cross, circle, their split forms, and component | Mechanism tree. Point width, height, orientation, origin, groupSize, components, and styles. |
| joysticks / metadata / video | No generic field binding | For slot0…slot5 choose None, Generic Joystick, or an asset name. Read Metadata source columns, video frames, and lock state. Documentation provides a read-only location. |

### Batch configuration

A recipe describes semantic operations. Local aliases let one request refer to another binding without predicting generated IDs. Select a Statistics tab and preview `ascope view apply ./errors.json --dry-run` to validate fields and ranges. Remove `--dry-run` to apply. The keys below are examples.

```json
{
  "version": 1,
  "type": "statistics",
  "settings": {"timeRange": "visible", "rangeMin": 0, "rangeMax": 5, "stepSize": 0.1},
  "bindings": [
    {"ref": "goal", "key": "/Drive/TargetSpeed", "as": "reference"},
    {"key": "/Drive/MeasuredSpeed", "as": "absolute-error", "parent": "goal"}
  ]
}
```

Merge in declaration order by default and retain omitted entries. Reuse a binding only when role, field, parent, and options match. Match duplicate occurrences one to one. Use `view edit` for one existing binding. Explicitly clear before replacement if required. Reapplying the same recipe creates no duplicates. Validate the entire plan, including types, duplicate references, order, units, and groups, then commit once and read back. A failed item must leave no partial bindings. Use `--if-revision` to guard against GUI changes since preview. Return `STALE_REF` for expired IDs.

## 3. Implementation

1. Share definitions for tab descriptions, per-type configuration and reads, and layout validation in `src/advantagescope/`. Keep command definitions and boundary validation in `src/core/`. Reuse descriptions for type numbers, roles, help, capabilities, and state comparison. The CLI chooses the operation. The renderer verifies version and discovers local assets. Never trust user-supplied type numbers.
2. Existing `Client.call` executes serialized function source with by-value arguments in the Hub. It cannot close over Node modules. Send serializable descriptions and constrained requests to self-contained functions selected by a fixed mapping. Return only necessary results. Exclude arbitrary script and message entry points. Extract the four existing behaviors, verify equivalence, then add types individually.
3. Prefer native operations. Use Tabs methods, controller and renderer state for single-tab configuration, native callbacks for transient controls, and generated view data for read-only results. Audit `getCommand` for queue consumption, loading, or progress changes before using it. A virtualized table's visible DOM represents only a subset. Request a native dialog only for explicit interactive operations.
4. Check session, Hub, controller UUID, source identity, and revision. Compare again before writing and read back afterward. Include role, relationships, order, and relevant options in binding IDs. Roll back only changes still owned by the request. On races, disconnection, or timeout, report known state, scope, and a follow-up command. Never replay automatically. Preserve exit codes and distinguish `UNSUPPORTED`, `PROTECTED`, `STALE_REF`, `SOURCE_CHANGED`, `TIMEOUT`, user cancellation, and partial completion.
5. Fix one log object, origin, effective time, and range per request. Track each source independently. Distinguish indexing, field loading, and renderer readiness. Verify keys and actual data before success. Titles, index counts, elapsed time, and dispatched messages alone cannot prove completion. Report limited support when reliable per-source signals are missing. Reject cached results from previous logs.
6. Preflight layout version, size, URIs and paths, unique UUIDs, singletons, Documentation, parent-child relationships, numbers, assets, windows, and satellite references. List lost media, unloaded scenes, and unsaved filters. Reject risky replacements that could destroy media or external links. Read back sidebar, titles, order, selected UUID, panel heights, controller, and renderer with per-field numeric tolerances. Wait for delayed 3D initialization until comparable, or mark it unverified. A null value alone cannot establish success. Keep native JSON free of private fields. Report transient information separately.
7. Keep CDP on loopback and verify managed process identity. Attaching with `--port` never takes ownership. Use session-wide exclusive locking for global settings and cross-window actions. Acquire Hub locks in a fixed order and release on failure. Leave attached preferences alone. Never automatically open or close attached windows. Target only verified local Hubs and linked satellites. Use scoped preference allowlists. Exclude user directories and tokens from diagnostic snapshots.
8. Validate paths and overwrite policy before long operations. Prefer a private temporary directory on the destination filesystem. Verify structure before committing under the overwrite policy. On cancellation clean only owned temporary files. Keep progress on stderr with one JSON record on stdout. Probe for real cancellation support. If cancellation cannot be confirmed, warn that work may continue. After timeout, never resend the export or start a second job against the same destination.

## 4. Main-process capabilities and external boundaries

| Probe first | Preferred path | When a capability is absent |
| --- | --- | --- |
| File export | Reuse Hub `prepare-export`, field loading, and native Worker. Check main-process completion and failure signals, file contents, and incomplete low-bandwidth data warnings. | Support only verifiable workflows. Document the GUI when a save dialog is required. Never silently substitute custom CSV. |
| Video | Probe the local picker and frame-processing pipeline. Distinguish user selection, dependency downloads, and media readiness. | Keep verifiable controls for loaded media. Mark open as manual when a direct path is unavailable. |
| Hubs, satellites, and menus | Verify existing messages, satellite UUIDs, native layout orchestration, and window queries. A new Hub must belong to the same instance. | Retain inspection and single-window operations if creation, shutdown, and readback cannot be completed. Never substitute an independent session for another Hub. |
| Live connections and preferences | Verify mode, loopback target, subscription, disconnect, and preference scope separately. Distinguish temporary overrides and persistent settings. | Suggest a next step for unavailable modes or required instance-wide changes. Never silently change preferences. UI indicators alone cannot prove connection or disconnect. |
| Remaining gaps | Summarize the minimum upstream interface, version impact, and evidence for review. | Revise the design for user decision before changing the app or adding a bridge, persistent service, or dependency. |

Reserve `download`, `publish`, `tuning`, `xr`, and online video sources for D. Keep unimplemented commands out of help. Review dedicated DS connections and X02–X05 separately. Before writes, support previews of target, fields, and duration. Provide actual status, explicit stop, and client-exit handling. Authorize connections, tuning, republishing, external downloads, and streaming individually. Never accept licenses automatically, expose secrets, or put them on command lines. For operations that cannot be stopped safely unattended, provide diagnostics and a GUI entry only.

## 5. Approved robot connection feature and release constraints

- `source connect [--address HOST | --systemcore usb|wifi] [--mode MODE] [--dry-run]` uses the robot branch of native `start-live`. `source sim` uses only the sim branch. Use the app's `getRobotAddress`. An explicit address clears the static override for this call. Apply temporary preferences only during the synchronous native call and restore them on exit. Limit `source reconnect` to the same live source in the current Hub. `source disconnect` calls native stop and checks state. Cached values after disconnect cannot establish live state.
- Read-only observation never starts publishing or tuning. The CLI exposes no such writes. After a timeout inspect `source status` because the app may still be searching. Authorization to develop the feature grants no permission to connect to a specific robot.
- This build keeps historical and live sources, robot segment calculations, and exporters in the Hub module. After version checks, acquire fixed named references through CDP. Pass user arguments by value. Reuse the native Worker for export. The CLI receives chunks, verifies header and length, and commits the private temporary file to its destination. No general scripting interface is exposed.
- New Hubs are available only through the main-process menu at runtime. `app start --layout FILE --session NEW` uses first-launch restoration and requires a fresh session. In-place multi-Hub import preserves geometry and maps windows in ID order after preflight. Use a new session for full satellite and geometry reconstruction. Video opening only requests the picker explicitly. Check readiness separately with `video status`.
