# Research

Upstream [release](https://github.com/Mechanical-Advantage/AdvantageScope/releases/tag/v27.0.0-beta-2) at 4d3a53d138fb60f26f6543ca45bd9092c64a1147. Compared the cloned tagged sources and the official Linux WPILib archive.

- src/shared/log/Log.ts: getTimestamps is change-only. getSampleTimestamps returns actual recorded sample times or reconstructs the AdvantageKit loop index from the relevant log namespace, after the first field value. Neither necessarily reflects a hardware acquisition.
- src/shared/ExportOptions.ts and src/hub/exportWorker.ts: modes are changes, samples, fixed. The former akit enum would silently fall through to change-only behavior in the new worker. Samples mode is available in every format; fixed period is kept as CSV-table only at the CLI boundary.
- src/hub/controllers/LineGraphController.ts: sample timestamps and change values use separate arrays. commandsV3 uses the native Scheduler timeline, not an independent CLI-created interval calculation.
- src/shared/SourceListConfig.ts: configuration option values are now strings and childOf accepts multiple parent keys. StatisticsController_Config exposes time/samples weighting. 2D/3D FieldController configs support camera objects with vision children.
- src/shared/renderers/Field3dRendererImpl.ts: menu indices list fixed robot cameras first, then cameraObjectNames. Use rendered names instead of guessing geometry availability.
- Beta 2 Field2dRenderer saves zoom, pan, trackingMode and isFTC rather than null. DocumentationRenderer saves language-independent paths but queues a localized hash. The headless layout round trip reproduced both mismatches; validate real native 2D state and use the native cleanHash for the queued documentation path.
- The TabType enum is unchanged. Do not add separate tabs for driver-station diagnostic presets or recreate related-fields browsing.

Alternatives: retain Alpha6 as a second adapter, or translate obsolete akit mode silently. Both would blur the existing exact-version or export semantics; rejected. Native app controls remain the source of truth, and the host retains its ownership, file and version guards.
