# Desktop feature parity for ascope

Drafted 2026-12-16 · Revised 2026-12-17 · Full · r1 · **Implementation approved for r1. First local verification complete.**

[Feature inventory and research](research.md) · [Command and implementation design](plan.md) · [Tasks](tasks.md) · [Test plan](test-plan.md) · [Results](report.md)

## User goals

Perform routine AdvantageScope GUI tasks from a terminal or coding agent. Compare several logs, inspect drivetrain, joystick, and mechanism behavior at the same instant, check alerts and statistics, and save workspaces, screenshots, and exported data. Unrelated operations must preserve layout content even when the CLI does not recognize a GUI control.

The baseline is ascope 0.1.1 with AdvantageScope WPILib 27.0.0-alpha-6 desktop. Of the 12 creatable tab types in the screenshot, the CLI can create only four and covers only some of their controls. There is also a fixed Documentation tab. Support Windows, Linux, and macOS. Report capabilities according to actual app version and platform. Measure parity by **the result the user gets**. For example, express drag reordering with a UUID and destination, and timeline gestures as a time range.

## Review priorities

1. Cover all 12 tabs and mixed layouts before expanding across the app. Verify creation and management, configuration and binding, reading results, and save/restore separately for each type. An empty Video tab proves nothing about loading media. Successful configuration cannot establish whether data exists at the selected time.
2. Support local analysis and loopback simulation by default. Stage device connections, remote downloads, network writes, and XR streaming separately. Reviewing their requirements and boundaries grants no permission to connect to devices, operate a robot, write NetworkTables, or transmit data externally.
3. Keep the official desktop app and ship matching CLI and Skill versions. Prefer existing release interfaces. Verify system dialogs and main-process dependencies separately. If unattended operation is impossible, report the reason, steps completed, and manual entry point. Opening a dialog alone never counts as completion.

## Delivery and acceptance boundaries

| Stage | User tasks | Completion criteria |
| --- | --- | --- |
| A · Tabs and layouts | Identify, create, select, move, rename, and close 12 types. Preserve Documentation. Inspect, save, preview, and restore mixed layouts. | Basic management passes for 12/12. All 13 states have explicit handling. Preserve persistable content in mixed layouts. Reject writes to unknown structures safely. |
| B · Views and analysis | Inspect configuration, select valid data, adjust controls, and read observable results on every tab. Complete shared timeline, sidebar, and query operations. | Verify every [tab inventory](research.md#tabs) and navigation item. Expand the existing four types as well. Determine the local video loading path before B. |
| C · Files and workspaces | Multiple formats and logs, exports, windows and satellites, preferences, asset management, and full loopback live sources. | Reproducible comparisons for each item. Document main-process limitations with test evidence and a follow-up decision. Never mark unimplemented work as passed. |
| D · External integrations | Read-only robot and Driver Station observation, log downloads, network video, XR, NT publishing, and tuning. | Probe capabilities, classify risk, and test in isolation. Review external effects independently per feature. Require authorization, stop controls, visible status, and recovery before enabling each one. |

On 2026-12-17 the user approved A, B, C, and the read-only robot connection in X01. Dedicated DS diagnostics and X02–X05 were excluded. Retain GUI handoffs only for system requirements, third-party authorization, or human confirmation. Report implemented, limited, pending, untested, and inapplicable items separately. A single percentage would hide those distinctions.

## Target workflow

The example includes proposed commands unavailable in 0.1.1. The three fields came from the same tested log. Discover actual fields and options first. Operations target the newly created tab by default. Use explicit IDs with multiple windows or concurrent edits.

```sh
ascope app start
ascope source open ./match.wpilog
ascope tab types --json
ascope data list --match /Drive/State
ascope tab add swerve --title "Target vs. measured"
ascope view options --json
ascope view bind /Drive/State/ModuleTargets --as module-velocities --set "color=#0000ff"
ascope view bind /Drive/State/ModuleVelocities --as module-velocities --set "color=#ff0000"
ascope view bind /Drive/State/RawHeading --as rotation
ascope view set --set maxSpeed=5 --set sizeX=0.65 --set sizeY=0.65
ascope time seek 30
ascope view read --json
ascope screenshot ./swerve.png
ascope tab add joysticks
ascope view options --json
ascope view set --set "slot0=Generic Joystick"
ascope view read --json
ascope tab add metadata
ascope view read --json
ascope layout save ./review.json
ascope layout inspect ./review.json --json
ascope layout load ./review.json --dry-run
```

A second workflow loads two logs, keeps native alignment and namespaces, selects a shared time interval, compares graphs, statistics, and Console output, then exports selected fields. In a third workflow the user opens or edits a GUI view. The CLI discovers the change, reads the current configuration, and continues without overwriting the user's latest edit.

## Requirements

| ID | Contract |
| --- | --- |
| F01 Discovery | `capabilities` identifies available, conditional, GUI-only, and unavailable operations with reasons. `tab types` lists the 12 types, Documentation, and singleton rules. `snapshot.actions` recommends only currently possible actions. Omit save for unsavable layouts. |
| F02 Tabs | Preserve aliases and controller UUIDs. Unify next/previous, movement, displayed titles, and control panels. Repeated Metadata creation returns the existing ID and `reused`. Handle linked external views, fixed tabs, and stale IDs explicitly. |
| F03 Views | Support applicable `show/options/read` operations for every type. Distinguish configuration, time-specific data, and rendering state. Cover optional roles, field types, choices, parents and children, bulk binding, reordering, editing, visibility, removal, and clearing. Never invent options or write capabilities for missing controls. |
| F04 Search and time | Field trees, search and reveal, units and origin, lazy decoding, and simultaneous multi-field reads. Native cycle stepping, looping, speed, deselection, live unlock, zoom, and seek. Preserve relative seconds and `--absolute` regardless of GUI timestamp display preferences. |
| F05 Logs and live data | Separate replacement from append. Support upstream formats and companion files. Report indexing, time alignment, invalidation, and loading per source. Preserve `source sim` defaults. Support explicit modes, subscription inspection, and disconnect status. |
| F06 Export | Keep PNG capture and add CSV table, CSV list, WPILOG, MCAP, and Console text. State scope, sampling, generated fields, and omissions. Verify completion and contents. Require authorization to overwrite. |
| F07 Layouts and windows | Support same-version layouts accepted by 0.1.1. Distinguish single Hub, mixed tabs, multiple Hubs, and satellites. Save native state and identify transient information the app omits. Provide preview, conflict checks, rollback, and a list of partial failures. |
| F08 Application | Query platform, environment, panels, allowed preferences, asset inventory and errors, and version capabilities. Separate window settings from instance-wide settings. Never apply credentials, licensing, or external operations implicitly. |
| F09 External capabilities | Label unsupported real targets and network actions. Distinguish observation, file transfer, continuous writing, and external services. Never escalate read requests into writes. See research and design for scope. |
| F10 Delivery | Update the CLI, grouped help, README, and Skill together. Provide human-readable and structured output, real workflows, migration instructions, and verification evidence. |

## Compatibility and exclusions

- Preserve working 0.1.1 commands, exit codes, `schemaVersion: 1`, session isolation, and parameters. Add fields without changing existing ones. If strict enums require a breaking change, propose a migration for review first.
- Keep discovery and read-only diagnostics for unverified versions. Enable verified interfaces individually. Neither a similar version nor a page title justifies unrestricted writes. Scope newer releases, older layout migration, and Lite separately.
- Avoid copying upstream renderers, log algorithms, applications, or assets. Exclude arbitrary JavaScript, raw CDP, generic IPC, and unrestricted state writes. Automation must operate independently of mouse input, keyboard focus, and clipboard contents.
- Deliver the CLI, Skill, tests, and documentation. Exclude actual device connections and npm publication from this delivery.

## Revision history

- r1 Cataloged gaps using the 12-tab screenshot, 0.1.1 source, upstream implementation, and local probes. Added implementation order and per-item acceptance criteria.
- On 2026-12-17 the user explicitly approved r1 and included robot connection development, permitting omission of real robot testing. See the [verification record](report.md) for coverage and retained GUI steps.
