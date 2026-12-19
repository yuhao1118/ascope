# Inspect an incident at the same time across views

2026-12-20 · Full · r2 · Complete

Baseline `origin/main` at `264825f58cf466c4bda906bc752c436fe27aaafe`. On 2026-12-20 the user explicitly authorized implementation after reviewing the r2 summary and examples for all three changes.

## Goal and scope

A team watches a simulator and later reviews the recorded incident. Read several already bound fields at one live cursor time. Read the nearby Table rows and Console messages without scrolling through the whole file or moving a teammate's cursor. Never report an earlier graph viewport as evidence for that event. Scope covers `data sample` and `view read`. Keep existing bindings, source authorization, export, playback, live subscriptions and layouts intact. No new analysis engine, background watcher, robot access, tuning, downloads or release.

See the [baseline comparisons](research.md) and [implementation plan](plan.md).

## Public behavior

- For a bound Table or Console, `ascope view read --from 62 --to 62.1 --limit 20 --json` reads the inclusive interval. Use `--tab UUID` for a background tab and `--absolute` for log timestamps. Return absolute `fromSec` and `toSec`, preserve the existing cursor metadata and item shapes. Keep native rows only, including held column values from earlier samples. Never use future values. Keep all Console lines at either boundary and apply the current text filter. Count and page only matching entries. An empty interval in a populated view has zero matches. Unbounded reads and exports keep their behavior.
- Require both finite endpoints, in order, with no `--at`. Reject bad combinations or unsupported views with USAGE (2), and times outside the source with OUT_OF_RANGE (5). Keep existing guards for unavailable data, source changes and oversized responses.
- For a Line Graph cursor outside the plotted interval, return `ready: false` with the visible bounds and recovery guidance instead of stale plotted values. This covers explicit and implicit times. Use `data sample` for raw values without moving the viewport, or intentionally adjust `time range` and read again for transformed values. Keep in-range graph results, including native filters and units. Avoid synthetic viewport changes and controller cache overrides.
- In a connected Hub following live time, `ascope data sample KEY1 KEY2 --json` uses a single live cursor timestamp for every key even when the most recent received sample is slightly earlier. Preserve the requested time and the last available sample time per field. A missing sample stays unknown. Keep the stored-range check for explicit `--at`, historical logs and paused queries. Never change subscriptions, attach new fields, or assume an old value is fresh.
- Preserve user selection, scroll, zoom, bindings and filters. Update help, README and bundled Skill together.

## Acceptance criteria

- A1 A bound Table returns just the matching changes, with aligned values, accurate page metadata, absolute and relative input parity, and no fabricated boundary rows.
- A2 Console ranges compose with inclusion and exclusion filters, tied timestamps, empty windows and pagination. Export remains unchanged.
- A3 An off-screen graph time never returns another time's values as ready. In-range reads match the native series. These reads preserve the workspace.
- A4 Invalid requests fail predictably. Existing protection, no-range behavior and the JSON envelope remain intact. Verify the built and offline-installed CLI and Skill against the desktop.
- A5 A loopback NT4 feed in follow mode returns advancing multi-key samples at or before a shared request time. Paused and explicit reads keep their time semantics. After disconnect, sampling fails with SOURCE_NOT_READY.

## Revision history

- r2 adds A5 after reproducing a live multi-field failure. This expands the scope to two existing commands and uses the Full track. No new protocol, runtime dependency or connection permissions. Approved for implementation and a draft PR.
- r1 proposed A1–A4 for `view read` only (Lite). Presented for review before implementation. No approval assumed.

See [tasks](tasks.md), the [test plan](test-plan.md) and the [verification report](report.md).
