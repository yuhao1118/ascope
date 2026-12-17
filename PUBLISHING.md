# ascope 发布指南

GitHub 保存代码和版本历史，npm 分发同版 CLI 和 skill。使用者通过 [npx](https://docs.npmjs.com/cli/v11/commands/npx/) 调用包里唯一的 `bin`。无需维护 GitHub Release 附件。

## 持续集成

[CI](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml) 在 Ubuntu 上测试 Node 22.15.0 和 24。只改根目录、`docs/` 或 `specs/` 下 Markdown 的 PR 只跑这两项。其余 PR 增加 Windows Node 24，另由[独立工作流](.github/workflows/pr-macos.yml)运行 macOS Node 22.15.0 供参考。`skills/` 下的 Markdown 随包分发，按代码改动处理。

推送到 `main`、手动运行 CI 和发布前验证都要求四项通过。每项执行依赖安装、格式检查、打包编译、单元测试和离线安装，检查 CLI 版本、MIT 许可证和 Skill 内容。只有 Ubuntu Node 24 上传验证过的 `ascope-package`。涉及真实 AdvantageScope 的测试在有图形桌面和测试日志的机器上单独执行。

## 首次发布前

1. 确认根目录 LICENSE 随包分发，package.json 和锁文件中声明的许可证均为 MIT。
2. 维护者在 npm 账号启用双因素认证，在自己终端运行 `npm login` 并用 `npm whoami` 确认账号。不要把登录凭据、验证码或 .npmrc 提交给仓库。
3. 确认 npm 发布账号与包名。`npm view ascope name version` 返回 404 只代表当前未查到公开记录。若改成 `@OWNER/ascope`，同步包名、锁文件、README 和 skill 中的 npx 示例，保留命令名 `ascope`。使用 `npx @OWNER/ascope@0.1.0 --help`。参考 [npm 公共作用域包](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/)。

## 构建、验证和发布

以下以 0.1.0 为例，命令使用 Bash（Windows 可使用 Git Bash）。每次发布都核对 package.json、package-lock.json、skill metadata 及示例中的版本。使用 Node 22.15 或更高版本。

```sh
npm ci
npm run build
npm test
npm run test:desktop
mkdir -p artifacts
npm pack --pack-destination artifacts
PKG="$PWD/artifacts/ascope-0.1.0.tgz"
tar -tzf "$PKG"
npx --offline --yes --package="$PKG" ascope --version
npm publish "$PKG" --access public --dry-run
```

桌面验收前按 README 配置 ASCOPE_APP 和 ASCOPE_LOG。检查包内只含 dist、skills、README、package.json 和 LICENSE。dry-run 不会注册包名，也不证明账号有发布权限。只有在确认公开发布后，维护者才执行 `npm publish "$PKG" --access public`，按 npm 提示完成认证。发布已测试的同一份 tarball。详见 [npm 首次公开发布](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/)。

发布后从空目录执行 `npm view ascope@0.1.0 version`、`npx ascope@0.1.0 --version` 和 `npx ascope@0.1.0 skill install --project .`，检查生成的 `.agents/skills/ascope`。用对应 Git 提交标记版本。同名同版本无法覆盖，修复时递增版本。

## 后续通过 GitHub Actions 手动发布

首次发布后，进入 npm 网站的 **Packages → ascope → Settings → Trusted publishing → Add trusted publisher**。配置 [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) 后，npm 使用 GitHub Actions 提供的短期 OIDC 身份核对发布来源。无需在 GitHub Secrets 配置 `NPM_TOKEN`，也无需在 runner 上执行 `npm login`。

| 字段 | 配置 |
| --- | --- |
| Publisher | GitHub Actions |
| Organization or user | `yuhao1118` |
| Repository | `ascope` |
| Workflow filename | `publish.yml`，不带目录 |
| Environment name | 留空，与工作流一致 |
| Allowed actions | 允许 `npm publish`，无需 `npm dist-tag` |

新绑定需要在 **2 天内**首次成功发布才能生效并保留。建议先准备好下一个版本再绑定。过期时删除旧绑定并重新创建。版本升级后保留 package.json 的 repository.url 与 GitHub 仓库一致。

1. 更新版本，完成桌面验收后将修改合入 main。打开 [Publish to npm](https://github.com/yuhao1118/ascope/actions/workflows/publish.yml)，选择 Run workflow 和 main，输入待发包名与版本，例如 `ascope@0.1.1`。
2. 工作流重新运行完整 CI。只有发布任务有 `id-token: write` 权限，且只接受本仓库 main 分支。它核对 tarball 内的包名和版本与输入一致后直接发布该文件，附带 provenance。普通 push、PR 和标签不会触发发布。
3. 用新版本重复上文的空目录验证，确认 npm 包页的源码和构建信息正确。
