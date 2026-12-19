# Separate CLI orchestration from the renderer adapter

2026-12-17 · r1 · Baseline `55bba22` · The user specified the scope. See the [architecture map](../../ARCHITECTURE.md) for the design.

## Problems and boundaries

The 531-line view editor handled control discovery, proposed state, and rollback together. The 362-line Hub mixed status, timeline, and tab operations. Arguments were split between two generations of command catalogs. The entry point nested locks, connections, and command logic. Simply extracting imported functions would lose their closures during CDP transport.

Preserve existing CLI syntax, JSON, exit codes, read-only restrictions, and ownership checks. Bundle renderer operations at build time to retain normal TypeScript module boundaries and zero runtime dependencies. Develop workflow documentation separately. App upgrades, new GUI operations, and publication are out of scope.

## Sequence and verification

1. Document execution boundaries and source navigation, then consolidate command metadata and Node orchestration.
2. Define a renderer entry point list. Separate views, layouts, Hub, data, and workspace operations. Add comments at process boundaries and formatting checks.
3. Compare help and offline output before and after refactoring. Test renderer entry points in a context without Node. Run the full unit suite, package installation, and isolated desktop regressions. Verify recovery after failures by reading state back.

## Verification record

2026-12-17 · Design `0bdb12b`, implementation `63ffc30`. Earlier GUI verification is preserved in a [separate report](../20261216-gui-parity/report.md).

- The entry point shrank from 173 lines to 17. The view transaction, Hub, and layout entry points now contain 78, 67, and 101 lines respectively. The catalog groups related commands together. Sorted help lines for all 92 commands matched the baseline.
- On macOS arm64 with Node.js 22.23.2, a clean dependency install, formatting checks, compilation, and 32 ordinary tests passed. New coverage included isolated renderer bundles, command routing, offline layout consistency, rollback, and source replacement guards.
- Compared with the earlier local 0.2.0 package, JSON, stderr, and exit codes matched for version, tab catalog, missing layout, illegal speed, and invalid IP.
- With AdvantageScope WPILib 27.0.0-alpha-6 and the README's 452-field log, the full desktop suite passed once against the source build and once against an npm package installed offline in a temporary directory. Skill contents and the license in the temporary project matched.
- The candidate merge with workflow branch `5940df9` had no conflicts. In a separate export of the merge tree, `npm ci`, formatting checks, `npm pack`, and all 32 ordinary tests passed. The package included 13 standalone renderer entry points and excluded repository development rules.
- No real robot connection or Windows or Linux graphical desktop run took place. esbuild and Prettier remained development dependencies. No npm release was published.
