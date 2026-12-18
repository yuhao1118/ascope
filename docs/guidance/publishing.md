# ascope 发布指南

npm 分发同一版本的 CLI 和 Agent Skill；GitHub 保存源码和版本历史，不需要另传 GitHub Release 附件。合并 PR、推送 `main` 或打标签都不会触发 npm 发布。

## 持续集成

[CI](../../.github/workflows/ci.yml) 在 Ubuntu 上测试 Node 22.15.0 和 24。只改根目录、`docs/` 或 `specs/` 下 Markdown 的 PR 只跑这两项。其余 PR 增加 Windows Node 24，另由[独立工作流](../../.github/workflows/pr-macos.yml)运行 macOS Node 22.15.0 供参考。`skills/` 下的 Markdown 随包分发，按代码改动处理。

推送到 `main`、手动运行 CI 和发布前验证都要求四项通过。每项执行依赖安装、格式检查、打包编译、单元测试和离线安装，检查 CLI 版本、MIT 许可证和 Skill 内容。只有 Ubuntu Node 24 上传验证过的 `ascope-package`。涉及真实 AdvantageScope 的测试在有图形桌面和测试日志的机器上单独执行。

## 发版前

- 核对 `package.json`、`package-lock.json`、Skill 元数据和固定版本的示例。检查包名、MIT 许可证及 `repository.url`。
- 按[验收矩阵](verification.md#安装包验证)验证打包和离线安装；涉及桌面行为时，按[桌面验证](verification.md#桌面验证)用已打包的 CLI 跑一次。CI 的实际步骤以 [ci.yml](../../.github/workflows/ci.yml) 为准。
- 核对 `package.json` 的 `ascope.advantageScope` 与桌面协议一致。若 CLI、更新器或 Skill 登记格式不再向后兼容，递增 `ascope.protocol`，防止旧版自动安装。
- 只发布验收过的 tarball。确认 `dist`、`skills`、README、包元数据和许可证都在包里，没有本地日志、凭据或开发文档。

## npm 首次发布

1. 在 npm 账号开启双因素认证；维护者在自己的终端运行 `npm login`，用 `npm whoami` 核对账号。不要把凭据、验证码或含凭据的 `.npmrc` 提交到仓库。
2. 用 `npm view ascope name version` 核对包名和已发布版本。404 只表示没有查到公开记录，不代表有权注册。若改为作用域包，同步包名、锁文件、README 和 Skill 示例，保留命令名 `ascope`，并重新核对发布工作流的包名约束。
3. 将下面的 `PKG` 替换为已验收的 tarball 路径。预演不会注册包名，也不证明账号有发布权限。

```sh
npm publish "$PKG" --access public --dry-run
```

确认允许公开发布后，维护者才执行 `npm publish "$PKG" --access public`。详见 [npm 首次公开发布](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/)。

## 后续发布：GitHub Actions

在 npm 的包设置中配置 [Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)。工作流通过 OIDC 验证身份，无需配置 `NPM_TOKEN`。

| 字段 | 值 |
| --- | --- |
| Publisher | GitHub Actions |
| Organization or user | `yuhao1118` |
| Repository | `ascope` |
| Workflow filename | `publish.yml`（不带目录） |
| Environment name | 留空 |
| Allowed actions | 允许 `npm publish`，无需 `npm dist-tag` |

完成必要验收后，把准备好的发版改动合入 `main`。在 [Publish to npm](https://github.com/yuhao1118/ascope/actions/workflows/publish.yml) 选择 **Run workflow** 和 `main`，在 `package` 字段填入待发布的包名和版本（例如 `ascope@0.2.0`）。

[发布工作流](../../.github/workflows/publish.yml) 只接受本仓库的 `main`，会重跑 CI，核对 CI 产出的 tarball 与输入的包名和版本一致，再带 provenance 发布该文件。

## 发布后

在空的临时目录运行下面的命令。将 `VERSION` 设成刚发布的版本：

```sh
npm view "ascope@$VERSION" version
npx "ascope@$VERSION" --version
```

按[安装包验证](verification.md#安装包验证)检查临时用户目录里的完整 Skill，再核对 npm 包页的源码及构建出处，并给对应的 Git 提交打版本标签。已发布的同名同版本不能覆盖；需要修正时递增版本。
