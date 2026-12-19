# Desktop platform support and MIT distribution

2026-12-16 · r1 · The user requested Windows, Linux, and macOS support and a switch to the MIT license. The initial spec and report describe the environment verified at that time. This extension preserves commands, the data protocol, and AdvantageScope version checks.

- Use `.github/workflows/build.yml` and `src/hub/hub.ts` from AdvantageScope `3f064a6` as references. Recognize Electron packages, WPILib executables, and log paths on all three systems. Keep explicit path precedence, ambiguity errors for multiple installations, and installation integrity checks.
- Centralize system directories, executable handling, and process identity checks in the session layer. Keep existing macOS sessions usable. Isolate temporary directories at launch. Refuse to take ownership of or stop a process whose identity cannot be verified. Attached mode remains limited to loopback ports and Hub pages.
- Update the README, Skill, publishing notes, and MIT license. Verify unit tests, build, installation, CLI version, license, and Skill contents in CI on all three platforms. Run a desktop regression with the local app and sample log. Report CI and desktop coverage separately.
