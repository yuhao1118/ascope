# Team debugging workflows

2026-12-20 · r2 · [Requirements](spec.md)

The [previous inventory](../20261216-gui-parity/research.md) established broad tab support. The baseline probes used [AdvantageScope 27.0.0-alpha-6](https://github.com/Mechanical-Advantage/AdvantageScope/tree/3f064a69ae5342fce0b34daffc4d665c9bcc5c47/src/hub/controllers) on an isolated macOS desktop with the 452-field fixture in the [README](../../README.md#contributing).

- Finding an event already works. `data series /RealOutputs/Auto/Result --from 0 --to 90` found SUCCESS at +26.076324 s and CANCELLED at +62.031138 s. `data sample` can check a single instant. Statistics, multi-log views, screenshots and layouts already serve separate steps.
- A Table with DriverStation Enabled, Auto Result, Auto Status and drive battery voltage showed the cancellation at index 2524 of 2650. `view jump` scrolled there. `view read --limit 3` still returned the first rows. A Console bound to Auto Result likewise returned SUCCESS first. Both rejected `--at`. The [Table](https://docs.advantagescope.org/tab-reference/table/) and [Console](https://docs.advantagescope.org/tab-reference/console/) let a person inspect nearby entries directly.
- With a stepped voltage trace and discrete result, `time range 20 30` followed by `view read --at 62.031138` reported ready, 12.5 V and SUCCESS. With `time range 61.95 62.1`, it reported 9.354 V and CANCELLED, consistent with the log. `LineGraphController.getCommand` clips data to the viewport. Taking the last plotted point outside that interval can misidentify the event. An independent WPILOG reader confirmed the exact timestamp shared by the cancellation, the switch to disabled and the voltage change. Simultaneous changes alone do not explain the cancellation.
- A second reproduction used a 6.41-second elevator simulation. A graph zoomed to 3.9–4.7 s reported a 1.1 m target for a query at 5.6 s. The raw sample, a graph covering 5.6 s and the matching replay all gave 0.2 m. The table showed the move request and the target change about 11 ms apart. Reviewing a small interval preserves that ordering.

| Team workflow | Decision |
| --- | --- |
| Find a state transition, compare SIM with replay | Keep `data series`, `data sample` and native multi-log alignment. Confirm the actual field prefixes. |
| Investigate an incident across views | Prioritize the demonstrated wrong result and access to nearby rows. Neither a full export nor an estimated row offset is necessary in the GUI. |
| Monitor a simulator, capture evidence and share layouts | Keep existing bindings, follow mode, screenshots and layouts. Correct the live multi-field read described below. Low-bandwidth sources can lack earlier values. |
| Download from the robot, publish NetworkTables data, tune or use network media | The GUI has additional operations. They involve different permissions or external services and are unnecessary for this investigation. |

## Live follow

A local RobotPy ntcore server listened exclusively on IPv4 loopback, with mDNS disabled. The publisher changed a numeric counter about every 25 ms, plus a boolean and a string. In a dedicated profile, `source sim --mode nt4` confirmed the connection. A Table bound all three fields to accommodate [low-bandwidth subscriptions](https://docs.advantagescope.org/overview/live-sources/).

After `time follow`, eight consecutive `data sample` calls for the three fields failed with OUT_OF_RANGE. `data get` returned changing numbers and the Table contained 71 rows. In another run the live graph also advanced. Pausing long enough for data to arrive, seeking into the buffer, or asking for an earlier explicit timestamp worked. An explicit future request failed and a post-disconnect call returned SOURCE_NOT_READY. The probes closed the sessions and stopped the servers.

`SelectionImpl.getSelectedTime` in locked mode follows a live clock. The end of the retained data can be milliseconds behind that clock. On the baseline, `sampleFields` rejects that difference even for an implicit live query. Clamping the timestamp to the last event would hide the delay. Polling until the cursor catches up can stall on constant values. Preserve the query time and each actual sample timestamp. This check does not establish network performance or hardware behavior.

The baseline passed formatting, all 42 ordinary tests and the existing desktop suite on macOS arm64 with Node.js 22.23.2. The probes expose cases absent from that suite.
