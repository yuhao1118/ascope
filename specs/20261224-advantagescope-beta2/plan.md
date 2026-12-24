# Plan

1. Pin the package compatibility metadata and protocol version together. Keep existing session, target and version protections.
2. Add optional series sampling using the upstream sample index and existing timestamp bounds; paginate without materializing the full value history. Keep point and default series results stable.
3. Validate native export options in the host before file creation; forward supported values to the unmodified upstream worker. Remove obsolete export enum handling.
4. Adapt view schema and binding options to string values and multi-parent relationships. Keep transactional restore/readback; reject any incompatible child when editing a parent. Use native custom-camera indices, update layout validation and queued documentation hash normalization and map sample graph values by change timestamps.
5. Update help, README and Skill. Verify source build, bundled declarations, offline package, and actual released native data and export modules. Attempt the isolated desktop launch separately; do not infer renderer/CDP success from native-module tests.
6. Document evidence and submit a draft PR for review. No release or merge.

## File boundaries for implementation and review

| Directory / files | Responsibility |
| --- | --- |
| `src/core/{commands,help,validate}.ts`, `package.json`, `src/advantagescope/protocol.ts` | Public option contract and exact desktop version. |
| `src/advantagescope/data.ts`, `src/advantagescope/view/frame.ts` | Interpret native time indexes, preserve the last changed value and report samples distinctly. |
| `src/commands/export.ts`, `src/advantagescope/encode.ts`, `src/cdp/client.ts` | Host-side option/file guards and native worker/transport, without a second encoder. |
| `src/advantagescope/view/{schema,bindings,options,settings}.ts` | Native roles/choices, parent checks and camera selection. |
| `src/advantagescope/layout.ts`, `src/advantagescope/layout/{primitives,tab-state}.ts` | Capture, validate and read back the Beta 2 layout. |
| `test/beta2-*.mjs`, existing `test/*.test.mjs` | Synthetic fixtures, released-module and real Electron verification, ordinary regressions. |
| `README.md`, `skills/ascope/`, `docs/guidance/verification.md` | User and agent-facing migration, semantics and reproducible verification. |

No new runtime module or parallel desktop adapter is needed; keep the existing module responsibilities.
