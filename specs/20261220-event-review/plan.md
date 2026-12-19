# Reading time consistently

2026-12-20 · r2 · [Requirements](spec.md)

1. Keep the command registry as the source of help and allowed options. Validate paired range options before opening a session. Validate the target tab in the renderer. Retain the existing lock, version, Hub, source and time checks.
2. Resolve the requested interval against one source origin. Use the native union of change timestamps for the Table and ordered controller messages for the Console. Restrict both before paging. Look up held column values in the original fields, including samples before the interval. Materialize only the requested page of rows. Keep the renderer payload limit.
3. Compare the graph cursor with the actual plotted bounds from the same render command. Return a recoverable unready result for out-of-view times. Keep the existing synchronous frame read with guaranteed restoration of the render time getter. Do not pan or zoom automatically.
4. For implicit sampling in active live follow, capture one valid live time. Select the last stored value at or before it for each requested key. Keep out-of-range checks for stored data queries. Reuse existing field-level reasons and timestamps and reject disconnected sources. Avoid subscription changes and new waits.
5. Update the examples and bundled Skill. Test source and installed builds. No saved state migration is needed. For failures inspect source and time status, then adjust the query or the visible interval intentionally.
