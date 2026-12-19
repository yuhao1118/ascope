# Verification plan

r1 · [Requirements](spec.md) · [Feature inventory](research.md) · [Recorded results](report.md)

This document defines post-implementation tests. See the report for actual results. The 0.1.1 probes establish only a comparison baseline.

## Environment and comparison method

1. Reuse Node tests and existing CI. Run `npm ci`, `npm run build`, and `npm test` in isolation. Set `ASCOPE_APP` and `ASCOPE_LOG` before `npm run test:desktop`. Optionally point `ASCOPE_BIN` to the installed package entry point. Record OS, architecture, Node.js, CLI, and app versions for each build separately.
2. Use temporary user directories on each platform and pass the same dedicated `--session` on every call. Specify `--window` with multiple windows and `--tab` for cross-tab operations. Clean up only test-created processes, settings, and files. Use another test instance for attached-mode protection tests. No real devices, personal credentials, or public network writes are needed.
3. L1 is the 452-field research WPILOG. For L2, use redistributable synthetic or sanitized logs with different origins, duplicate timestamps, missing values, type conflicts, DS, Metadata, and known visualization and statistics values. For L3, prepare each format and cases with corruption, missing components, or missing licenses. M1 is a short local video with a known frame rate and sync points. W1 is readable by the old CLI. W2 is a same-version GUI layout with all 13 types. W3 has two windows and linked satellites. Fix data, units, viewpoint, and time. Record fixture availability separately.
4. Configure the upstream GUI, record state, visible output, and corresponding native data, then read them with the CLI. Rebuild with the CLI in a fresh instance and check the GUI, native saved state, and reload. A tester may prepare the GUI. The CLI must leave the system pointer alone. Use screenshots as supporting evidence. Compare enums, order, references, counts, and strings exactly. Use native unrounded numbers and GUI precision for display values. Record tolerances per floating-point field, including cameras, before testing. Never relax tolerances to conceal missing state.
5. Record actual inputs, command, exit code, sanitized JSON, expected and actual differences, and evidence locations. Mark operations implemented, limited, pending, untested, or inapplicable. Explain missing fixtures, missing dependencies, and manual-only paths. Exclude them from automated passes.

## A · Basic operations and layouts

- **F01, F02, G01** — Offline `tab types` must list 12 creatable types and one fixed page. From a middle tab in an idle instance, add each type and compare selected UUID and order after each addition. Adding Metadata twice selects the original tab and returns `reused` and its UUID. Repeatable types receive new UUIDs. Test next/previous, reordering, Chinese titles, reset, close, and boundaries per type. Expect `STALE_REF` for expired IDs. Reject destructive actions for fixed tabs or protected links.
- **F07, G08** — Inspect W1 and W2 separately. Run inspect and dry-run first and confirm the layout, media, and disk remain unchanged. Save, rearrange, load, and save again. Compare UUID, selection, order, title, controls height, sidebar, relationships, controller, and renderer per tab. Compare losses of transient state against a native round trip. Wait for delayed 3D targets or report uncertainty. Elapsed time alone does not establish success.
- **Failure cases** — Provide actionable diagnostics for wrong versions, unknown types, duplicate UUIDs or Metadata, missing Documentation, orphaned children, invalid assets, unusual paths, and damaged or oversized files. Keep other tabs inspectable in the presence of an unknown tab. Omit save from snapshots when unsafe. Verify rollback boundaries during disconnect, mid-restore failure, and concurrent user edits. Never overwrite a fresh edit with an old snapshot.

## B · Per-tab comparisons · F03

Exercise the [full set of roles and options](research.md#tabs) with the key assertions below. Test defaults, nondefaults, and invalid inputs for each writable setting. Verify read-only calls leave selection, time, settings, and continuous subscriptions unchanged for current, unselected, and empty tabs.

| ID | Procedure and expected result |
| --- | --- |
| T00 Documentation | Read location and help links. Check navigation state after restore. Creation, movement, rename, close, and binding are unavailable. |
| T01 Line Graph | Mix both axes and discrete entries. Test each style, width, range lock, robot mode, conversion, preset, filter, and reset. Use series with known slopes and integrals to verify cursor values and units. Clear only the target axis. |
| T02 2D Field | Switch field and orientation, resize the robot, and overlay robot, ghost, trajectories, heatmaps, arrows, and children. Compare position, rotation, color, layer order, and heatmap intervals. |
| T03 3D Field | Switch models and cameras. Change FOV, position, and target. Include components, vision, mechanisms, modules, game pieces, AprilTags, and IDs. Check invalidated assets after changes, delayed restoration of nondefault views, and behavior without a model. |
| T04 Table | Add, reorder, remove, and clear columns. For repeated timestamps, asynchronous changes, and missing values, compare pages against native deduplication. Scrolling, preview, and row selection are independent. |
| T05 Console | Add and replace a string source. Verify inclusion and exclusion, ANSI, warning and error highlighting, and time jumps. Compare page totals before and after filtering and UTF-8 export order. Distinguish saved highlighting and transient filters after restore. |
| T06 Statistics | Compare independent, reference, and both error roles. Exercise every time range and verify all metrics and bin edges with known samples. Histogram bounds must preserve metric samples. Cover empty sets, zero references, and invalid steps. |
| T07 Video | With M1, test automatic opening separately from control after loading. Verify processing, failure, readiness, frame stepping, ±5 seconds, endpoints, playback and pause, sync offset, and locking. Reject independent seeks while locked. Layout restores only the empty tab. Preview reports media loss. |
| T08 Joysticks | Assign, switch, and clear layouts in slots 0–5. Compare buttons, axes, and POVs. Distinguish empty slots, missing DS, missing assets, and true zeros. Reject a seventh slot. |
| T09 Swerve | With L1 overlay target, measurement, and heading at one instant. Check all four module angles, speeds, and colors for every wheel order. L2 adds chassis velocity, older types, scalar angles, frame dimensions, and orientation. Reject ModulePositions as velocity input and preserve the view. |
| T10 Mechanism | Overlay, reorder, hide, and remove multiple mechanisms. Compare canvas, positions, angles, lengths, and colors for roots and nested ligaments at different times. Diagnose missing nodes. |
| T11 Points | Use structured points, TargetCorner, and split X/Y inputs. Change group size, shape, dimensions, orientation, and origin. Check pairing and grouping, especially unequal lengths, empty arrays, and invalid parents. |
| T12 Metadata | Compare single and merged logs, generic/real/replay, duplicate names, empty sources, combined filters, and paging. Reuse on repeated creation. Reject writes, bindings, and time-specific reads. |

### Shared operations · F03, F04

- **G02** — Generate valid and invalid combinations from `view options`. Cover relationships, type switching, reordering, visibility, and clearing. With the [batch example](plan.md#batch-configuration), verify no mutation on preview, no duplicates after repeated application, and no residue after duplicate references or mid-operation failure. Edit the same tab in the GUI after preview. Reject a write with the old revision and preserve the user edit.
- **G03** — Compare tree paths, short names, types, units, generated fields, origins, and simultaneous multi-key samples. Avoid false empty values when indexing finishes before loading. Check sidebar and subscription effects of explicit reveal/expand and read-only queries separately.
- **G04** — Test with and without AdvantageKit cycle markers. Verify signed steps, endpoints, speed, pause, preview, deselection, visible looping, pan, enabled zoom, full range, loopback follow, and unlock. Absolute and relative seconds must identify the same sample even after a display format change.
- **G10** — Collapse and restore the sidebar and adjust panel height. Check effective values with fixed heights, small windows, and tab changes. Verify zoom and full screen in C.

## C · Workspaces and files

| ID | Test and pass criteria |
| --- | --- |
| G05 · F05 | Open each L3 format in the research inventory. Check companion files, spaces and Unicode paths, missing converters, cancellation, and partial failures. Compare open and add with L1 and L2 for source counts, LogN, alignment, prefixes, and sample times. Old caches cannot establish readiness for new sources. |
| G06 · F05 | For each mode, verify connection, subscription policy, rolling data, signal loss, reconnection, and stop on isolated loopback endpoints. Reject nonloopback or unverifiable simulator targets. Default sim leaves persistent preferences intact. |
| G07 · F06 | Check all four formats against native exports or independent compatible readers for fields, types, times, values, and counts. Test three CSV table sampling modes, missing timestamps, invalid periods, prefixes, multiple selections, and generated fields. Never claim full success on cancellation, competing names, disk failures, timeouts, or incomplete low-bandwidth data. |
| G08 · F07 | With W3 reject implicit multi-window replacement from a default single-window operation. Preview scope explicitly. Compare geometry, tab-to-window mappings, and satellite references after restore. Inject failure on the second window and target invalidation. List completed, untouched, and pending recovery windows. |
| G09, G01 · F07 | Create a Hub in the same instance, pop out a tab, switch targets, capture a specific window, and close the satellite. Check each window's content, PNG, focus, and links. Protect the last Hub and unrelated CDP targets. |
| G10 · F07 | Test zoom, full screen, size, position, and reload preview. Avoid focus changes without explicit requests. Block automatic reload for media and unrecoverable links. |
| G11 · F08 | For each allowed preference, read, preview, write, observe across windows, restart, and restore the original value. Reject attached writes, unknown fields, and invalid addresses. Exclude plaintext secrets from help, diagnostics, logs, errors, and layouts. |
| G12, H01 · F08 | Compare asset types, directories, model dependencies, versions, downloads, and errors. Simulate missing assets and licenses. Check documentation, license, and feedback links. No default dialogs, installation, or downloads. |

## D · F09

This revision includes the X01 robot entry point tested with an isolated NT4 service. For the other items, verify only that no operation is exposed. Reserve the following independent tests for subsequent approved tasks.

| ID | Independent test conditions |
| --- | --- |
| X01 | Compare protocol, observable DS state, address, disconnect, and timeout against a mock target. Observation must never tune, publish, or control. |
| X02 | Use a test directory to check filtering, destination restrictions, name conflicts, multi-file progress, cancellation, retries, and unchanged remote files. |
| X03 | Use an isolated NT service to check target, filters, read-only preview, authorization, expiry, explicit stop, and stop after abnormal exit. Publishing and tuning require independent authorization. |
| X04 | Use mock services for missing authorization, match selection, unavailable media, cancellation, and cache cleanup. Never leak tokens or automatically accept licenses. |
| X05 | Verify linking, calibration, streaming mode, visibility, and stop on an isolated network. No listener before authorization. Confirm closure after stop or abnormal exit. |

## Delivery regression · F01, F10

1. Check original commands and aliases, `--help`, exit codes, `schemaVersion: 1`, and agreement between `ok` and the process result. `--json` writes one complete result on stdout with progress separate. Test negatives, repeated options, invalid enums, nonfinite values, 50/500 page sizes, and complete pages without duplication. Expose only substantiated read-only operations for unknown versions.
2. Install the `npm pack` artifact offline in a temporary directory. For this historical revision, run the CLI and `skill install --project`, then test `--user` under an isolated home. Compare Skill files, references, help, README, and actual commands. Exclude private samples and outdated examples. Record three-platform CI and desktop results separately. See [current Skill installation](../../README.md#coding-agents) for the replacement workflow.
3. Repeat three complete workflows. First use the [target commands](spec.md) to check drivetrain, joystick, and screenshot at 30 seconds. Then merge two logs, limit the visible interval, compare statistics and alerts, export fields, and verify the full source range was exported. Finally, edit the GUI midway, verify CLI change detection, and continue safely. Check instances, files, and the original workspace for unintended changes after each workflow.
