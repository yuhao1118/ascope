# 验收矩阵

按变更选择所有相关行。记录基线、实际运行的 Node、平台、应用版本和测试对象。未执行的项目写明原因。

| 改动 | 最小证据 |
| --- | --- |
| 文档与导航 | 相对链接目标、示例命令与帮助一致、diff 无多余文件 |
| TypeScript 或 CLI 契约 | 干净构建和普通测试，成功及失败示例的 JSON、stderr 与退出码 |
| 会话、CDP、页面行为 | 加跑隔离桌面套件，记录目标选取、版本、恢复结果和失败后的会话清理 |
| Skill、打包或安装 | 临时目录离线安装 tarball，检查版本、帮助、许可证和安装后的 Skill 文件 |
| 实时数据 | 区分模拟、回环和真实设备，记录连接及断开。未获授权只验证隔离环境 |

## 普通测试

```sh
npm ci
npm run build
npm test
node dist/cli.js --help
node dist/cli.js --version
```

测试读取 dist。改过源码后重新构建。跨平台 CI 的实际步骤以 [ci.yml](../../.github/workflows/ci.yml) 为准。

## 安装包验证

以下示例使用 Bash 或 Git Bash。在临时路径安装，避免调用系统全局 ascope。

```sh
set -eu
client="$(mktemp -d)"
npm pack --pack-destination "$client"
npm install --offline --no-audit --no-fund --prefix "$client" "$client"/*.tgz
bin="$client/node_modules/.bin/ascope"
test "$("$bin" --version)" = "$(node -p 'require("./package.json").version')"
"$bin" --help
"$bin" skill install --project "$client"
diff LICENSE "$client/node_modules/ascope/LICENSE"
diff -r skills/ascope "$client/.agents/skills/ascope"
```

## 桌面验证

配置可执行文件 ASCOPE_APP 和已知样本 ASCOPE_LOG，夹具条件见 [README](../../README.md)。先运行 `npm run test:desktop`。涉及分发时再用上一步的临时路径运行以下命令。

```sh
ASCOPE_BIN="$client/node_modules/ascope/dist/cli.js" npm run test:desktop
```

检查测试创建的实例已退出。保留必要的本地截图或布局供复查。普通测试中的模拟对象不能证明真实应用兼容，桌面打开日志也不能证明实车链路已验证。
