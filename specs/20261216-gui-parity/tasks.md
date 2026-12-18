# Implementation tasks

r1 · [Approved scope and results](report.md) · [Requirements](spec.md) · [Design](plan.md) · [Tests](test-plan.md)

Tasks follow independently deliverable outcomes. F refers to requirements. T, G, X, and H refer to the [gap inventory](research.md) and matching verification items. Update help, Skill, and tests at each stage. Document limitations for anything that has yet to pass.

## Before review

- [x] Compare 0.1.1 with upstream desktop code, docs, and screenshots. Inventory 12 creatable types, the fixed Documentation tab, and 18 groups of app operations.
- [x] Verify existing CLI failures, native tabs, mixed layouts, and sample fields in isolation. See [local probes](research.md).
- [x] Document stages, commands, known limits, dependencies, and acceptance criteria.
- [x] The user approved r1 stages A, B, C, and robot connection support on 2026-12-17. Unchecked items include implemented features with incomplete verification. See the report for details.

## A · Support existing workspaces

- [x] A1 · F01, F10. Define a common tab catalog for T00–T12, preserving aliases. List types offline, check capabilities online, and replace static snapshot recommendations. Keep IDs and read-only diagnostics for unknown types.
- [x] A2 · F02, G01. Extend UUID management for selection, reordering, titles, singleton reuse, fixed tabs, the last tab, external links, and concurrent edits. Verify creation and management separately.
- [ ] A3 · F07, G08. Validate same-version single-Hub layouts per type. Implement inspection, preview, restore, readback, and conditional rollback. Test mixed layouts with nondefault cameras and document losses of media and temporary controls.
- [ ] A4 · F03, F05–F08. Probe video paths, native export writes, multiple windows, preferences, and loopback modes in a temporary managed instance. Record entry points, completion and failure signals, cancellation, and GUI handoffs. Submit a revised design first if upstream changes or a new bridge are needed.
- [ ] A5 · Verify creation and management for 12 types, T00 protection, existing 0.1.1 layouts, and mixed layouts. Deliver A once these pass. Record actual configuration and readback capability per tab.

## B · Configure views and read analysis results

- [x] B1 · F03, G02. Extract shared operations from the four existing adapters and run regression tests on the existing commands first. Validate against option definitions. Support parent-child relationships, batch application, stale detection, readback, and read-only paging.
- [x] B2 · F04, G03, G04, G10. Implement trees, time queries, sidebar navigation, panels, timeline, and segment selection. Prepare comparisons for simultaneous samples, multiple fields, loading, and missing values.
- [x] B3 · F03, T09, T08. Start end-to-end comparisons with drivetrain and joysticks. Cover targets versus measurements, wheel order, angular units, joystick layouts, and absent inputs.
- [ ] B4 · F03, F06, T04, T05, T06, T12. Complete Table, Console, Statistics, and Metadata. Verify paging, navigation, text export, error relationships, bins, and source columns.
- [ ] B5 · F03, T01, T02, T03, T10, T11. Complete graphs, fields, mechanisms, and points. Handle units, filtering, special roles, dynamic assets, coordinates, cameras, and child order.
- [ ] B6 · F03, T00, T07. Discover documentation location. Use A4 to integrate local video processing, synchronization, playback, frame stepping, and diagnostics. Verify loaded-media control and automatic file opening separately.
- [ ] B7 · Test GUI-to-CLI and CLI-to-GUI behavior, layout round trips, and missing dependencies per tab. Verify consistent paging for large results. Pass the main workflow only when cross-tab review is reproducible with the same source and time.

## C · Complete data and workspace workflows

- [ ] C1 · F05, G05. Expand local formats, companion files, replacement, and append. Record alignment, prefix, loading, and errors per source. Repeat B's statistics, graph, and metadata checks with multiple logs.
- [ ] C2 · F05, G06. Verify loopback connection, subscriptions, reconnection, invalidation, and disconnect per mode. Keep modes unavailable when their loopback target cannot be verified.
- [ ] C3 · F06, G07. Integrate native export. Verify sampling, scope, progress, cancellation, file writes, and contents. Inject failures to check temporary directory cleanup and protection of existing files.
- [ ] C4 · F07, G01, G08, G09, G10. Complete window targeting, satellite links, screenshots, placement and display settings, multi-window preflight, restore, and partial failure handling.
- [ ] C5 · F08, G11, G12, H01. List preferences, assets, dependencies, and help read-only first. Enable verified allowlisted changes individually. Check cross-window broadcasts, privacy, and focus preservation.
- [ ] C6 · Use two same-version logs for comparison, export, reopening, and workspace restore. Document the actual blocker, GUI entry, and proposed follow-up for each limited capability.

## Every delivery · F10

- [x] Update grouped CLI help, README, `skills/ascope/SKILL.md`, `references/data.md`, and `references/views.md`. Examples check capabilities before acting. Cover explicit multi-window targets, missing fields, read-only fallback, video limitations, and checks after failure. Retain npm, npx, project, and user installation paths for this revision.
- [ ] Run unit tests and package installation checks on the existing CI matrix. Record actual desktop results and skips per platform with reasons. Commit only sanitized redistributable fixtures. Exclude logs, private paths, credentials, and temporary artifacts.
- [x] Maintain the [verification record](report.md) with support per operation. Check 0.1.1 behavior, JSON, error codes, and upgrade guidance. Commit, push, and publish within actual authorization.

## D · Separate follow-up review · F09

- [x] Implemented X01 robot observation entry point. Loopback verified connection, reads, reconnection, and disconnect. No real device connection.
- [ ] X01 independent DS observation and X02 remote listing and download. Specify network targets, authorization, timeouts, disconnection, and local file handling separately.
- [ ] X03 Evaluate historical republishing and live tuning separately. Design preview, write scope, leases, stop, and abnormal exit before isolated verification.
- [ ] X04 Network video authorization, selection, caching, and downloads. X05 XR service binding, pairing, calibration, visibility, and shutdown. Verify network, privacy, and cleanup conditions separately.
- [ ] By default A through C expose only limitations and safe entry points for these features. Approval for one D item never enables the others.
