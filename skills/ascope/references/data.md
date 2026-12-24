# Time and data

Keep the same session throughout. Substitute actual keys and times from the current source.

```sh
ascope source status --json
ascope data list --match Auto/Result --json
ascope data series /RealOutputs/Auto/Result --from 0 --to 60 --json
ascope time seek 30
ascope data get /RealOutputs/Auto/Result --at 30 --json
ascope time range 20 40
ascope time play --speed 0.5
ascope time pause
```

- Times default to seconds from the source start at query time. A live buffer's start can move. Use `--absolute` for original AdvantageScope timestamps.
- `data series` includes both endpoints and returns only changes by default. Add `--sampling samples` to include repeated recorded samples or reconstructed AdvantageKit loop timestamps; `valueChangedSec` identifies the last value change. Neither timestamp guarantees a new hardware measurement. If the interval is empty, use `data get` to check the held value. Change counts do not measure sample rate.
- `data get` defaults to the cursor, or the latest value when idle. It preserves change-only semantics: `sampleSec` is the last value change. `NO_SAMPLE` means the first sample occurs later. `DATA_NOT_READY` means decoding could not be confirmed. Neither implies zero. For `truncated` results, continue with `--offset` and `--limit`.
- For a raw structure, request the parent with `data get` to trigger decoding. Find generated children such as `/translation/x` with `data list --match`. A managed instance can briefly create a table. In attached mode, only add a table with the user's permission. Use `tab add table` and `view bind "$KEY" --as column`, then close only the temporary tab by its returned UUID.
- Historical keys often start with `/RealOutputs` or `/ReplayOutputs`. NT4 keys may start with `NT:/AdvantageKit/RealOutputs`. Preserve the exact key the app reports.

## Compare logs

Open multiple files with `source open a.wpilog b.wpilog` or keep the existing log with `source add b.wpilog`. Inspect `data.sources` in `source list --json`. Opening files together often yields `/Log0` and `/Log1`. After appending, the original log may have no prefix. Confirm with `data tree` and `data describe KEY`.

Use `data sample KEY1 KEY2 --at 30 --json` to request a common instant. Check each sample time and any `reason`. `time segments` returns absolute seconds for robot modes such as autonomous and teleop. After seeking or pausing, `time step -1` goes back one application cycle. `time preview 30` and `time preview --clear` affect only the preview.

## Observe a live source

`source sim` uses loopback only. Never turn a simulation request into a real robot connection. For an explicitly authorized robot, preview one of the following targets.

```sh
ascope source connect --address HOST --mode nt4 --dry-run --json
ascope source connect --mode nt4-systemcore --systemcore usb --dry-run --json
```

If the address is uncertain, check `prefs get robotAddress` and `prefs get systemcoreStaticAddress`. Remove `--dry-run` only when the resolved target matches the user's authorization.

Keep the fields you want to monitor bound to a Table in low-bandwidth mode. In `time follow` mode, use `data sample KEY1 KEY2 --json` without `--at`. The clock can run ahead of the last packet. Each field returns its last known value at or before the shared `requestedSec`, or a `reason`. Check `sampleSec` for every field. `sampleSec` is a change time; an older timestamp may reflect a constant value or a gap in updates. This read does not subscribe to new fields. For an explicit `--at`, stay inside the stored range from `time status`.

The app can keep searching after a timeout. Inspect `source status`. Leave the connection active or disconnect as requested. `source disconnect` stops only the current CLI-initiated connection. Stale images and cached values after a disconnect cannot establish current state. Check `source reconnect --dry-run` before reconnecting to the previous target.

## Export data

```sh
ascope data export out.csv --format csv-table --prefix /Drive --sampling fixed --period-ms 20 --timeout 60000
ascope data export all.wpilog --format wpilog --sampling samples --timeout 60000
```

Repeat `--prefix` to select multiple groups. Other formats are `csv-list`, `wpilog`, and `mcap`. The visible interval does not trim the export. Low-bandwidth live data may be incomplete. Preserve any `warnings`.

Beta 2 accepts changes or samples in all four export formats. Only CSV tables accept fixed with --period-ms. The removed akit option is rejected; samples also includes samples from non-AdvantageKit fields.
