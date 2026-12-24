# Plan

1. Pin the package compatibility metadata and protocol version together. Keep existing session, target and version protections.
2. Add optional series sampling using the upstream sample index and existing timestamp bounds; paginate without materializing the full value history. Keep point and default series results stable.
3. Validate native export options in the host before file creation; forward supported values to the unmodified upstream worker. Remove obsolete export enum handling.
4. Adapt view schema and binding options to string values and multi-parent relationships. Keep transactional restore/readback; reject any incompatible child when editing a parent. Use native custom-camera indices, update layout validation and queued documentation hash normalization and map sample graph values by change timestamps.
5. Update help, README and Skill. Verify source build, bundled declarations, offline package, and actual released native data and export modules. Attempt the isolated desktop launch separately; do not infer renderer/CDP success from native-module tests.
6. Document evidence and submit a draft PR for review. No release or merge.
