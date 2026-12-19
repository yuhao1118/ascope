# Implementation tasks · r1

## Before review

- [x] Create an independent task repository and confirm the original project baseline. Direct trials preceded documentation in the new repository.
- [x] Check the matching upstream version. Verify isolated startup, log and live sources, lazy loading, playback, 3D, screenshots, and distribution practices.
- [x] Write the five r1 review documents.
- [x] Obtain explicit user approval and record the revision and message before implementation.

## Implementation order

1. [x] FR-09/10 Initialize the package, build, tests, CLI routing, help, JSON, and exit codes. Test failures first.
2. [x] FR-01/02 Implement app discovery, isolated sessions, target selection, connection, capability probes, and shutdown. Smoke-test reuse across invocations.
3. [x] FR-03/04/05 Implement source switching, snapshots, time controls, fields, and temporary Table cleanup. Check against historical samples and loopback NT4.
4. [x] FR-06/07 Implement tab IDs and view bindings. Check relationships, assets, repeated writes, stale IDs, and recovery.
5. [x] FR-08 Implement single-Hub layout import and export, screenshots, file protection, and recovery.
6. [x] FR-10 Write the README, Skill, and references. Package and install offline. Verify project and user installation isolation.
7. [x] Complete the [verification matrix](test-plan.md). Record commands, outcomes, remaining risks, and untested platforms. Review new files and the diff.
8. [x] Write `report.md` after verification and submit for user acceptance. Observe separate authorization for commits, pushes, publishing, and installation in the user's actual environment.
