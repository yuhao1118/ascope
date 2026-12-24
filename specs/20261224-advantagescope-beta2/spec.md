# AdvantageScope 2027 Beta 2 adaptation
2026-12-24 · Full · r1 · Awaiting visible-desktop verification and PR review

Baseline: main, 497b37921f4996d0612b59667c191f77ab1f479f8.
User approval: r1 explicitly approved in ChatGPT on December 24 at 20:48 (UTC+8): exact Beta 2 support, preserve existing workflows, distinguish samples from changes, adapt affected views and export, test on Dot cloud, open PR only.

## Goals and exclusions

Adapt ascope to the official 27.0.0-beta-2 release. Support investigation of logging gaps, Commands v3, statistics and multiple cameras through existing interfaces. No generic unsupported-version fallback, hardware acquisition inference, new command family, real-robot connection, user's Mac/Codex, merge or publishing.

## Public behavior

- Desktop version is exactly 27.0.0-beta-2; mismatches remain restricted.
- Data get and multi-key sample retain latest-change semantics. Data series defaults to changes, with an optional samples mode that uses the native sample index and includes last change timestamp.
- Export changes and samples work for all four formats; fixed interval remains CSV-table only. Removed akit mode returns USAGE, with migration guidance.
- Graph sample markers and change values are indexed separately. Native Commands v3 and per-binding statistical weighting are exposed through view options. Camera objects and camera-parented vision use the native roles and indices.
- Old layouts cannot bypass exact version checks; no automatic migration or package release.

## Acceptance criteria

- A1. Exact package and adapter version; other app versions remain restricted.
- A2. Changes vs samples remain distinct, including repeated values, interval boundaries, pagination and no pre-first data. Do not call the sample timestamp hardware acquisition.
- A3. All export formats support samples; invalid sampling and removed modes fail without file writes.
- A4. Sample graphs read correct values; settings and bindings use Beta 2 configuration, including multi-parent camera vision, Commands v3, and per-sample statistics. Invalid child reparenting fails safely.
- A5. Build, ordinary tests, native sample fixture, offline package and installed Skill verified. Verify independent Beta 2 headless Electron and CLI; attempt normal visible desktop and report environmental or fixture gaps, no real robot.

## Revision history

- r1: native Beta 2 adaptation with narrow compatibility and sampling support, no additional command families.
