# Publishing ascope

npm distributes the CLI and Agent Skill together under one version. GitHub hosts the source and version history. No separate GitHub Release attachment is required. Merging a PR, pushing to `main`, or tagging a commit does not trigger an npm release.

## Continuous integration

[CI](../../.github/workflows/ci.yml) tests Node.js 22.15.0 and 24 on Ubuntu. PRs that change only Markdown at the repository root or under `docs/` or `specs/` run those two jobs. Other PRs add Node.js 24 on Windows and a [separate advisory check](../../.github/workflows/pr-macos.yml) with Node.js 22.15.0 on macOS. Markdown under `skills/` ships with the package and receives the same checks as code.

Pushes to `main`, manual CI runs, and pre-publish verification require all four jobs to pass. Each installs dependencies, checks formatting, builds and packs the CLI, runs unit tests, installs the tarball offline, and checks the CLI version, MIT license, and Skill contents. Only Ubuntu with Node.js 24 uploads the verified `ascope-package` artifact. Run real AdvantageScope tests separately on a machine with a graphical desktop and the test log.

## Before a release

- Check versions in `package.json`, `package-lock.json`, Skill metadata, and pinned examples. Verify the package name, MIT license, and `repository.url`.
- Run the [package checks](verification.md#package-checks). If desktop behavior is affected, also run the [desktop checks](verification.md#desktop-checks) with the packaged CLI. See [ci.yml](../../.github/workflows/ci.yml) for the exact CI steps.
- Confirm that `ascope.advantageScope` in `package.json` matches the desktop protocol. Increment `ascope.protocol` if the CLI, updater, or Skill registration format breaks backward compatibility. This prevents older clients from automatically installing an incompatible version.
- Publish only a verified tarball. Check for `dist/`, `skills/`, the README, package metadata, and license. Exclude local logs, credentials, and developer documentation.

## First public npm release

1. Enable two-factor authentication on the npm account. A maintainer runs `npm login` in their own terminal and checks `npm whoami`. Keep credentials, verification codes, and any `.npmrc` containing credentials out of Git.
2. Run `npm view ascope name version` to check the name and published version. A 404 indicates no public record was found. It grants no right to register that name. If switching to a scoped package, update the package name, lockfile, README, and Skill examples. Keep the command name `ascope` and review name restrictions in the publishing workflow.
3. Set `PKG` to the verified tarball path. A dry run neither registers the name nor verifies publishing permission.

```sh
npm publish "$PKG" --access public --dry-run
```

Only after public release is authorized should a maintainer run `npm publish "$PKG" --access public`. See [npm's guide to public packages](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/).

## Subsequent releases with GitHub Actions

Configure [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) in the npm package settings. The workflow authenticates with OIDC and needs no `NPM_TOKEN`.

| Field | Value |
| --- | --- |
| Publisher | GitHub Actions |
| Organization or user | `yuhao1118` |
| Repository | `ascope` |
| Workflow filename | `publish.yml` without a directory |
| Environment name | Leave blank |
| Allowed actions | Allow `npm publish`. No `npm dist-tag` permission is needed. |

After verification, merge the prepared release changes into `main`. Open [Publish to npm](https://github.com/yuhao1118/ascope/actions/workflows/publish.yml), choose **Run workflow** and `main`, and enter the package name and version in `package`, for example `ascope@0.2.0`.

The [publishing workflow](../../.github/workflows/publish.yml) accepts only this repository's `main` branch. It reruns CI, matches the resulting tarball's name and version against the input, and publishes that file with provenance.

## After publishing

In an empty temporary directory, set `VERSION` to the published version and run

```sh
npm view "ascope@$VERSION" version
npx "ascope@$VERSION" --version
```

Follow the [package checks](verification.md#package-checks) to verify the full Skill in a temporary home directory. Check the source and build provenance on npm and tag the corresponding Git commit. Published versions are immutable. Increment the version for corrections.
