# ascope 发布指南

GitHub 保存代码和版本历史，npm 分发同版 CLI 和 skill。使用者通过 [npx](https://docs.npmjs.com/cli/v11/commands/npx/) 调用包里唯一的 `bin`。无需维护 GitHub Release 附件。

## 持续集成

向 `main` 推送、提交 PR 或手动运行 [CI](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml) 时，macOS 使用最低支持版本 Node 22.15.0，Ubuntu 使用 Node 24。两者都执行 `npm ci`、`npm pack`（通过 prepack 编译）、单元测试和离线安装测试。CI 检查 CLI 版本和 skill 目录内容，保留 Ubuntu 上验证过的 tarball 作为 `ascope-package`。涉及真实 AdvantageScope 的测试在 macOS 本地单独执行。

## 首次发布前

1. 确认分发许可。当前 `UNLICENSED` 没有提供开源授权。选择开源时同步根目录 LICENSE、package.json 和锁文件。
2. 维护者在 npm 账号启用双因素认证，在自己终端运行 `npm login` 并用 `npm whoami` 确认账号。不要把登录凭据、验证码或 .npmrc 提交给仓库。
3. 确认 npm 发布账号与包名。`npm view ascope name version` 返回 404 只代表当前未查到公开记录。若改成 `@OWNER/ascope`，同步包名、锁文件、README 和 skill 中的 npx 示例，保留命令名 `ascope`。使用 `npx @OWNER/ascope@0.1.0 --help`。参考 [npm 公共作用域包](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/)。

## 构建、验证和发布

以下以 0.1.0 为例。每次发布都核对 package.json、package-lock.json、skill metadata 及示例中的版本。使用 Node 22.15 或更高版本。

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

桌面验收前按 README 配置 ASCOPE_APP 和 ASCOPE_LOG。检查包内只含 dist、skills、README、package.json 和适用的许可证。dry-run 不会注册包名，也不证明账号有发布权限。只有在确认公开发布后，维护者才执行 `npm publish "$PKG" --access public`，按 npm 提示完成认证。发布已测试的同一份 tarball。详见 [npm 首次公开发布](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages/)。

发布后从空目录执行 `npm view ascope@0.1.0 version`、`npx ascope@0.1.0 --version` 和 `npx ascope@0.1.0 skill install --project .`，检查生成的 `.agents/skills/ascope`。用对应 Git 提交标记版本。同名同版本无法覆盖，修复时递增版本。

## 后续通过 GitHub Actions 手动发布

1. 首次发布后，在 npm 的 ascope 包设置中添加 [Trusted Publisher](https://docs.npmjs.com/trusted-publishers/)。选择 GitHub Actions，所有者填 `yuhao1118`，仓库填 `ascope`，工作流文件填 `publish.yml`，Environment 留空。仓库无需保存 npm token。
2. 更新版本，完成桌面验收后将修改合入 main。打开 [Publish to npm](https://github.com/yuhao1118/ascope/actions/workflows/publish.yml)，选择 Run workflow 和 main，输入待发包名与版本，例如 `ascope@0.1.1`。
3. 工作流重新运行完整 CI。只有通过 CI 的发布任务能申请 OIDC 身份，且只接受本仓库 main 分支。它核对 tarball 内的包名和版本与输入一致后直接发布该文件，附带 provenance。普通 push、PR 和标签不会触发发布。
4. 用新版本重复上文的空目录验证，确认 npm 包页的源码和构建信息正确。
