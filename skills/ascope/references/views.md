# Configure and inspect views

Discover keys and structured types first. In these shell examples, replace variables with keys, model names, and IDs from command results. Run the binding steps one at a time so you can use the latest IDs.

```sh
ascope tab add graph --title "Drive"
ascope view bind "$SPEED" --as left
ascope view bind "$CURRENT" --as right
ascope view bind "$PHASE" --as discrete
ascope tab add field2d
ascope view bind "$POSE" --as robot
ascope tab add field3d
ascope view options --json
ascope view field --game FRC:Axes
ascope view bind "$POSE" --as robot --model "$MODEL" --json
ascope view bind "$COMPONENTS" --as component --parent "$ROBOT_ID" --json
ascope view show --json
ascope view bind "$VISION_TARGETS" --as vision --parent "$UPDATED_ROBOT_ID" --json
```

Use the robot binding's `id` as the parent. Refresh it from `data.bindings` after each structural change. Component poses are relative to the robot. A visible vision target does not prove the pose estimator accepted that observation. Use `view hide ID`, `view show-item ID`, and `view remove ID` to manage bindings. Remove children before their parent.

For game pieces, choose a field with `view field --game "$FIELD"` and run `view options` again. If `Fuel` is available, use `view bind "$PIECES" --as game-piece --variant Fuel`. Game pieces use field coordinates and have no parent. The Axes field has no Fuel variant.

## Select tabs and read results

Use `--tab UUID` to target a specific tab. `view show` reports settings and bindings, `view options --key KEY` lists roles, styles, and parent requirements, and `view read --json` returns results. Check allowed values for settings such as orientation. Use `view set --set KEY=VALUE` for tab settings or `view edit ID --set KEY=VALUE` for one binding. `view move ID --before OTHER` moves a parent with its children. Use `view clear --all` only at the user's request.

- **Swerve.** Run `tab add swerve`. Bind targets with `view bind "$MODULE_TARGETS" --as module-velocities --set "color=#0000ff"` and measurements with `view bind "$MEASURED" --as module-velocities --set "color=#ff0000"`. Use `--as rotation` for heading. Verify `arrangement` and units. Module positions cannot supply velocities.
- **Joysticks.** Use `tab add joysticks` and `view set --set "slot0=Generic Joystick"`. Compare buttons and drivetrain state at the same `--at` time. Check both `configured` and `available` for each slot.
- **Table and Console.** Bind Table fields as `column` or a Console field as `message`. Use `view set --set 'filter=!debug' --set highlight=true` to exclude debug messages and highlight warnings and errors. `view export console.txt --filtered` exports all matching messages across the log. See [event review](#review-an-event) for time ranges.
- **Mechanism and Points.** Bind a `mechanism` to a Mechanism tab. For separate X and Y arrays in Points, use a parent such as `plus-split` and a `component` child.
- **Metadata.** The tab is a singleton. Use `view read --match ProjectName --source real` to filter by key and source.
- **Video.** Select the Video tab first. The user chooses a local file. Run `video open --interactive` only when interaction was requested. Verify readiness with `video status`. Use `video sync lock` to link the current frame to the selected log time. Before independent frame stepping, run `video sync unlock` and `video pause`. Reload video after restoring a layout.

## Review an event

1. Locate the event with `data series KEY --from 0 --to 90 --json`, using the actual log duration. Keep its full timestamp. Check `view show` for bindings and Console filters.
2. On a bound Table or Console, run `view read --tab UUID --from 62 --to 62.1 --json` with an interval around the event. Use both endpoints together. Add `--absolute` for original timestamps. The returned `fromSec`, `toSec`, Table `time` and Console `timestamp` use absolute seconds. `timeSec` describes the current cursor. The read leaves the cursor and scroll position alone. To scroll the selected tab, use `view jump 62`. To move the cursor, use `time seek 62`.
3. The interval includes both endpoints. `total` counts matching rows after filtering. Continue with the same interval and `--offset` if `truncated`. Table rows carry forward earlier samples. A `null` cell has no known value, and an empty interval can mean nothing changed. For a single instant use `data sample KEY1 KEY2 --at 62.031138 --json`. Simultaneous changes alone do not prove causation.
4. For a Line Graph, check `ready` before using any value. When the requested time falls outside the absolute bounds in `visible`, use `view show` to identify keys and read their raw values with `data sample` at the same time. To reuse the exact `timeSec` from the graph response, pass `--at TIME --absolute`. Label raw values clearly. If the question requires graph units or filters and changing the view is in scope, run `time range 62 62.1` and repeat `view read --at 62.031138 --json` on the graph.

## Compare voltages with a Statistics recipe

Run `tab add statistics` and verify both fields are numeric. Save this example as `recipe.json`, replacing the prefixes with those from your logs.

```json
{
  "version": 1,
  "type": "statistics",
  "settings": {"timeRange":"visible","rangeMin":0,"rangeMax":5,"stepSize":0.1},
  "bindings": [
    {"ref":"base","key":"/Log0/Drive/State/BatteryVolts","as":"reference"},
    {"parent":"base","key":"/Log1/Drive/State/BatteryVolts","as":"absolute-error"}
  ]
}
```

First run `view apply recipe.json --dry-run --json`. Use `data.revision` as `TOKEN` in `view apply recipe.json --if-revision TOKEN` to merge the recipe. If the GUI changed, inspect it again and repeat the preview. Keep the revision check in place. Compare metrics, sample counts, and histograms with `view read --json`.

## Beta 2 sampling and cameras

- Inspect logging gaps with `view bind KEY --as discrete --set style=samples`. A sample can represent a logging loop, not a new hardware measurement.
- Bind a structured Scheduler key with `view bind KEY --as discrete --set style=commandsV3`; `view read` includes command intervals in the visible range.
- Statistics bindings support `--set sampling=time` (time-weighted default) or `--set sampling=samples` (per-sample). Compare only equivalent weighting modes.
- Use `view bind POSE --as camera` in 2D/3D fields, and consult `view options` before specifying camera options or using a camera as a vision parent. Select a rendered 3D tab and inspect available indices before using `view set --set camera=INDEX`.

## Save and restore a workspace

Save the current Hub with `layout save "$FILE"` before changing it. `layout load "$FILE"` replaces the single-Hub view for the same app version. Layouts omit source logs and the cursor. Preview replacements with `--dry-run` and verify with `snapshot` and `view show`. For `queuedCameras`, select the corresponding 3D tab and check its camera with `view show`.

Use `window list --all` to identify satellites. Select the tab before `window popout --tab UUID`. Save multiple windows with `layout save workspace.json --all-windows`. Inspect the file offline with `layout inspect workspace.json`. Restore satellite links and positions in a new managed session with `app start --session NEW --layout workspace.json`. Leave the original session running. For in-place loading, match the number of Hubs and preview the change first. Keep windows the user is viewing open.
