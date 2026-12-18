# Gaps between the GUI and CLI

2026-12-16 · r1 · [Requirements](spec.md) · [Verification by ID](test-plan.md)

## Scope and evidence

- CLI baseline [yuhao1118/ascope@946ff46](https://github.com/yuhao1118/ascope/tree/946ff466fffd2143fcd07244650b0160b873534c), npm 0.1.1. See `src/core/arguments.ts` for command entry points, `src/session/app.ts` and `src/cdp/client.ts` for session and window filtering, and `src/advantagescope/` for the four main operation modules.
- Desktop baseline [Mechanical-Advantage/AdvantageScope@3f064a6](https://github.com/Mechanical-Advantage/AdvantageScope/tree/3f064a69ae5342fce0b34daffc4d665c9bcc5c47). All upstream paths refer to that commit. Cross-check main-process menus, Hub messages, shortcuts, context menus, controllers, renderers, and static controls. Count each user action once. Determine platform differences and dynamic options from the actual build.
- Compare the official [navigation](https://docs.advantagescope.org/overview/navigation/), [Swerve](https://docs.advantagescope.org/tab-reference/swerve/), and [export](https://docs.advantagescope.org/overview/log-files/export/) guides. Online docs evolve. For example, compressed logs require checking the reader and platform constraints of the specific build.
- Existing support means the public CLI can directly express the action. Handwritten layout JSON, raw field reads, or screenshots after manual GUI setup do not establish control support.

## Local probes

Research used a temporary HOME, independent managed instances, and `akit_26-12-02_00-49-41.wpilog` on macOS arm64, Node.js 22.23.2, and WPILib 27.0.0-alpha-6. The existing CLI and internal client performed the probes. Both research sessions stopped. Existing user sessions stayed untouched.

1. `source open` reported 452 fields and state `indexed` while 19 fields were still loading. Check indexing and view readiness independently. `/Drive/State/ModuleTargets` and `/Drive/State/ModuleVelocities` were both `SwerveModuleVelocity[]`. `/Drive/State/RawHeading` was `Rotation2d`. ModulePositions uses a different structure and cannot be treated as velocities.
2. Initial tab types were 0, 1, 2, and 3. Calling native `tabs.addTab(1..12)` in order added and selected the requested type each time. A new tab follows the current tab and can land in the middle. A second type 12 reused the original ID. Read creation results from the selected tab.
3. In that same instance, 0.1.1 `tab list` showed 8 of 16 tabs as unsupported. `tab add swerve` returned `USAGE`, Metadata `view show` returned `UNSUPPORTED`, and `layout save` returned `INVALID_LAYOUT`. Source inspection showed `tab select` could target these UUIDs, but a numeric type ceiling blocked rename and close. `snapshot.actions` still recommended saving.
4. A native mixed-tab `tabs.saveState → restoreState → saveState` round trip kept 16 tabs and selected index 13. After 200 ms one 3D renderer value differed. In a second probe, switching to a 3D tab exposed camera index, FOV, position, and target with the same UUID. Neither probe established lossless restore for arbitrary layouts or explained the difference. Wait for expected values before declaring success.
5. Joysticks defaulted to an array of six. Console kept `highlight` on the renderer. Video returned empty state on both sides. Metadata had empty controller state but its render command exposed data grouped by source. A generic `sources` shape cannot represent every type.

<a id="tabs"></a>

## Tab inventory

Numeric types identify upstream evidence. Commands use stable names. Stage A covers management and persistence recognition for every row. Remaining work belongs to B unless marked C or D. Each item must expose available options and effective state.

| ID · GUI / CLI | Available in 0.1.1 | Missing operations and results | Native state or constraints |
| --- | --- | --- | --- |
| T01 Line Graph · `graph` | Basic left/right numeric and discrete bindings and visibility | Stepped, smooth, points, stripes, discrete graphs, and Alerts. Colors, line widths, order, axis clearing, robot mode bar, range locking and editing, automatic units, manual conversion, presets, reset, differentiation, and integration. Read series and units at the cursor. | Three source lists, dual-axis ranges, conversions, filters, and `showRobotMode`. Expose conflicting units and missing metadata. |
| T02 2D Field · `field2d` | Field and robot | Orientation, robot size, ghost, vision, module velocities, rotation override, trajectories, heatmaps, and arrows. Support position, color, style, time range, and units where configured. Read layers and objects at a time. | `sources`, `field`, `orientation`, and `size`. Robots and ghosts can have children. |
| T03 3D Field · `field3d` | Field, model, robot, component, vision, game-piece | Ghost, Mechanism2d, module velocities, rotation override, trajectories, heatmaps, AprilTags and IDs, axes, cones, camera overrides, component and model options. Field/robot orbit, driver station view, fixed cameras, FOV, position, and target. Read objects and camera. | Separate controller and renderer. Assets determine FRC/FTC options, models, game pieces, and cameras. XR is X05. |
| T04 Table · `table` | Add/remove columns | Bind multiple columns, reorder, clear, jump, select and preview rows. Page through rows formed by changes in any displayed column using native deduplication. | Ordered field array. Scroll position and preview are transient. |
| T05 Console · `console` | No dedicated support | Bind, replace, or remove a single String field. Include or exclude with `!`, highlight warnings and errors, display ANSI and plain text, jump, select, page, and export text. | Nullable field and `renderer.highlight`. Native state omits filters. Distinguish full and filtered exports. |
| T06 Statistics · `statistics` | None | Independent values, references, relative and absolute error children. Visible, full, enabled, autonomous, teleop, and 10/30-second live intervals. Histogram limits and step size. Read every bin and available metric. | `sources`, `timeRange`, `rangeMin/Max`, `stepSize`. Histogram clipping must preserve the sample set for statistics. |
| T07 Video · `video` | None | Local selection, processing progress, play and pause, frame stepping, seek and ±5 seconds, automatic/manual synchronization, lock and unlock. Read frame, time, and offset. Online sources are X04. | Both controller and renderer return null. Layouts restore only the empty tab. Media path and sync state have no restore guarantee. |
| T08 Joysticks · `joysticks` | None | Configure or clear slots 0–5 individually with generic and custom controller layouts. Read names, buttons, axes, POVs, and availability. | Six selections mapped from native DS data. Distinguish no data, unconfigured, and an unpressed button. |
| T09 Swerve · `swerve` | None | Overlay multiple module and chassis velocity sets. Configure rotation, color, six native wheel orders, scalar angle units, max speed, frame dimensions, and orientation. Read module and chassis vectors per set. | `sources`, `maxSpeed`, `sizeX/Y`, `orientation`. Distinguish Velocity/State, ChassisVelocities/Speeds, and numeric rotation. |
| T10 Mechanism · `mechanism` | None | Bind, overlay, hide/show, reorder, and remove multiple Mechanism2d entries. Read the canvas, roots, and ligament tree at a time. | The source list itself holds state. A 3D model component has separate semantics. |
| T11 Points · `points` | None | Translation2d, TargetCorner, separate X/Y arrays, pairing and grouping, plus/cross/circle, size, width, height, orientation, and origin. Read grouped points. | `sources`, `width`, `height`, `orientation`, `origin`. A split array's `component` belongs to its matching parent. |
| T12 Metadata · `metadata` | None | Automatically aggregate, filter by name and source, and page through generic, real, replay, and merged log origins. | Singleton with empty native state. No simulated bindings or metadata writes. |
| T00 Documentation · `documentation` | Selectable and protected | Read the current documentation location, locate related help, and preserve native navigation state. | Fixed tab. Reject creation, movement, rename, and deletion. Return links for external docs. |

Source locations include [TabType.ts](https://github.com/Mechanical-Advantage/AdvantageScope/blob/3f064a69ae5342fce0b34daffc4d665c9bcc5c47/src/shared/TabType.ts#L10-L24), `src/hub/Tabs.ts:410–450,501–778`, `www/hub.html`, `src/hub/controllers/*Controller{,_Config}.ts`, `src/shared/renderers/*Renderer.ts`, and `src/hub/SourceList.ts`. Use configuration definitions for roles, including Legacy numeric rotation, conditional options, and `parentKey/childOf`. Menu labels alone cannot establish these rules.

## Operations outside tabs

| ID · GUI entry | 0.1.1 status | Remaining work by stage |
| --- | --- | --- |
| G01 Tabs, tab bar, context menus | Partial | A · Previous/next, move to position, reset title, and distinguish displayed and custom titles. C · Pop out and close satellites. |
| G02 Drag and drop, source menus, controls | Partial | B · Multi-select drops, parent-child grouping, type switching, options, movement, bulk visibility and clearing, type help, value previews, panel collapse, and height. Identify tab-local options. |
| G03 Sidebar | Flat field list and queries | B · Tree, raw/generated fields, types, units and origin metadata, expansion, collapse, width, reveal, short names and full paths, values at a time, and multi-key selection. Return text for copy actions. Tuning is X03. |
| G04 Playback bar, timeline, graph gestures | Seek, playback speed, pause, range, follow | B · Clear selection, hover preview, forward/back cycle step, loop visible range, independent speed controls, unlock, enabled and full zoom, pan, mode segments, and time display. |
| G05 File → Open / Add | One local WPILOG | C · Multi-file replacement, append, auto-alignment, source and LogN paths. Cover .wpilog, .wpilogxz, .rlog, .hoot, .revlog, Road Runner .log, CSV table/list, and .dslog/.dsevents pairs. Diagnose decompression, Owlet, converters, and licensing. |
| G06 Connect to Simulator | Current nt4/nt4-akit preference | C · Discover and choose modes, inspect state, reconnect, stop, and report subscription policy and discard window. Verify each available loopback combination for nt4, nt4-akit, nt4-systemcore, phoenix, rlog, and ftcdashboard. |
| G07 Export Data | Only `data series` JSON and screenshots | C · CSV table/list, WPILOG, MCAP, prefixes, generated fields, changes/fixed/akit sampling for CSV tables, period in ms, progress, cancellation capabilities, and warnings for incomplete live data. Console text is T05. |
| G08 Import / Export Layout | Same-version single window, types 0–4 | A · Mixed tabs, renderer, control heights, sidebar, selected tab, and list of transient state. C · Multiple Hubs, satellite mappings, geometry, preflight, and rollback. |
| G09 File / Tabs / Window | List and target Hubs, capture a Hub | C · Distinguish Hubs and satellites. Create, close, target, position, resize, focus, link popouts, capture individually, and coordinate state. Probe main-process capabilities first. |
| G10 View | Time range only | B · Sidebar and controls visibility. C · Window zoom, full screen, and observable state. Guard reload separately due to unsaved state. See H01 for DevTools. |
| G11 Settings / Preferences | Diagnostics and startup asset directory | C · Theme, coordinates, timestamps, 3D performance and antialiasing, live modes, subscriptions, cache, remote paths, addresses, RLOG port, and publishing filters. Distinguish read and write. Report only whether a TBA key is configured. |
| G12 App / Assets | Some field, model, and variant options | C · Fields, robots, components, game pieces, joysticks, custom directories, missing assets, asset and Owlet download status, app version, and help. Confirm external downloads and licensing separately. |
| X01 Connect to Robot / Driver Station | None | D · Read-only real target connections, default or explicit protocol, local DS diagnostics, Systemcore USB/Wi-Fi address selection, status, and disconnect. No DS control. |
| X02 Download Logs | None | D · Query targets and paths, filter and select files, download several to an explicit local destination, track progress, cancel, and report failures. No remote deletion. |
| X03 Publish NT Data / Tuning | None | D · Distinguish historical republishing, continuous writes, and tuning. First inspect state, scope, filters, preview, and stop controls. Review writes separately. Reads, layout loads, and connections must never trigger them implicitly. |
| X04 Network video | None | D · YouTube, The Blue Alliance match selection, cache and download diagnostics. Respect authorization and leave license acceptance to the user. |
| X05 3D → XR | None | D · Active links, calibration, streaming mode, floor/field/model visibility, start, and stop. Require explicit authorization for a network service. |
| H01 System and help | No independent controls | Supply About, license, documentation, feedback, and resource paths. Keep native editing, window gestures, system services, Touch Bar, DevTools, update installation, Welcome, file selection, and license confirmation in system UI. Avoid duplicating gestures already represented by commands. |

## Interface boundaries that affect the design

| Evidence | Implication |
| --- | --- |
| `src/main/electron/main.ts:1844–2490` and `src/hub/hub.ts:567–999` | A menu action may lack a corresponding Hub handler. The main process creates Hubs, owns system pickers and download windows, and coordinates layout windows. |
| `src/hub/hub.ts:747–781`, `src/hub/dataSources/HistoricalDataSource.ts:26–35,82`, and `historical-start` in `src/main/electron/main.ts` | Merge parameters and extension routing exist. DS events resolve to associated logs. Check conversion dependencies and availability separately. A single-file title cannot prove multi-file success. |
| `src/hub/SelectionImpl.ts:114–388`, `Sidebar.ts`, `Timeline.ts` | `stepCycle` prefers AdvantageKit timestamps with a native fallback. Sidebar serializes only width and expanded nodes. Expansion may change subscriptions and loading, so pure queries must leave it alone. |
| `src/hub/hub.ts:921–994`, `src/hub/exportWorker.ts`, `src/shared/ExportOptions.ts` | Native export loads historical fields before Worker encoding. The export flag can clear separately from the main process finishing the file write. |
| `src/main/electron/main.ts:1186–1315,1523–1690,2533,3056`, `VideoProcessor.ts` | Satellites, video, and export involve the main process. A synthetic completion event cannot substitute for native file selection, video processing, or a real destination write. |
| `src/shared/Preferences.ts`, `src/main/electron/main.ts:288–295`, `www/preferences.html` | Writes persist and broadcast to every window. Never emit the whole Preferences object, copy it to a layout, or accept it as an unrestricted patch. |
| CLI `src/advantagescope/layout.ts`, `view.ts`, `hub.ts` | Type limits were scattered. Layout checks, parent-child rules, and snapshot capabilities lacked a shared source. Layout comparison omitted some renderer content. Removing numeric guards alone is insufficient. |
