# ascope

[![CI](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml/badge.svg)](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml)

ascope 让你和编程助手都能从命令行操作 AdvantageScope。你可以打开 WPILOG 日志、观察本机 NT4 数据、查询时间序列、配置图表和场地视图，再保存布局或截图。

ascope 支持 Windows、Linux 和 macOS，随 CLI 提供 Agent Skill。

## 安装

### 通过 npm 使用

安装好 Node.js 和 AdvantageScope 桌面应用后，可以直接用 `npx` 运行 [ascope](https://www.npmjs.com/package/ascope)。首次运行需要连接 npm。

```sh
npx ascope@latest --version
npx ascope@latest doctor --json
npx ascope@latest skill install --user
```

如果只想给当前项目安装 Skill，在项目根目录运行 `npx ascope@latest skill install --project .`。安装后，Skill 会保留在所选目录中。后续示例里的 `ascope` 可以替换为 `npx ascope@latest`。

经常使用时可运行 `npm install -g ascope` 全局安装。团队项目可用 `npm install -D --save-exact ascope@0.1.1` 固定版本，再用 `npx ascope` 运行项目内的 CLI。

### 本地或离线安装

可从 [CI](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml) 的成功运行中下载 `ascope-package`，解压后从安装包所在目录运行。

```sh
npm install -g ./ascope-0.1.1.tgz
ascope --version
ascope doctor --json
```

如需直接试用本地包，执行 `npx --offline --yes --package="$PWD/ascope-0.1.1.tgz" ascope --version`。只装到当前项目可执行 `npm install -D ./ascope-0.1.1.tgz`，后续将 `ascope` 换成 `./node_modules/.bin/ascope`。安装 CLI 不会自动修改 agent 配置。按需选择一种 skill 安装范围。

| 目的 | 命令 |
| --- | --- |
| 当前项目 | `ascope skill install --project .` |
| 当前用户 | `ascope skill install --user` |
| 查看包内 skill 源目录 | `ascope skill path` |
| 已有源码并使用 skills 工具 | 在目标项目执行 `npx skills add /path/to/ascope --skill ascope -a codex` |

安装目标在所选根目录下的 `.agents/skills/ascope`，按客户端要求刷新技能或重启会话。重装时相同内容直接复用，检测到不同内容会保留现有版本。更新时先比较、备份或移走旧目录，再安装同版 skill。卸载用 `npm uninstall -g ascope` 或项目内 `npm uninstall ascope`。单独检查并移走已安装的 skill 和不再需要的托管会话数据。

## 找到应用

先运行 `ascope doctor`。CLI 优先使用 `--app`，其次读取 `ASCOPE_APP`，两者都未指定时搜索常见安装位置和 WPILib 年份目录。发现多个可用版本时，用 `--app` 选择其中一个。路径示例需要按实际安装位置替换。

| 系统 | `ascope app start` 指定应用 | 默认会话目录 |
| --- | --- | --- |
| Windows | `ascope app start --app "C:\Users\Public\wpilib\2027\advantagescope\AdvantageScope (WPILib).exe"` | `%LOCALAPPDATA%\ascope\sessions` |
| Linux | `ascope app start --app ~/wpilib/2027/advantagescope/advantagescope-wpilib` | `$XDG_STATE_HOME/ascope/sessions`，默认 `~/.local/state/ascope/sessions` |
| macOS | `ascope app start --app "/Applications/AdvantageScope (WPILib).app"` | `~/Library/Application Support/ascope/sessions` |

Windows 也可指定 `AdvantageScope.exe`，Linux 可指定 `advantagescope`，macOS 也可指定应用包内的可执行文件。使用压缩包时先完整解压，保留配套的 `resources/app.asar`。Linux 的 AppImage 需先解包，再指定内部可执行文件。托管会话在 Windows 使用系统自带的 PowerShell 和 CIM，在 Linux 读取 `/proc`，在 macOS 使用 `ps` 核对进程身份。

应用、模型和日志需自行提供。无需打开 DevTools 面板。上游首次欢迎页可能同时出现，CLI 只定位 Hub。

## 从事件到截图

以下键来自一份历史日志。先查当前文件的实际键、时间范围和可用模型。

```sh
ascope app start
ascope source open ./match.wpilog
ascope snapshot --json
ascope data list --match Auto/Result
ascope data series /RealOutputs/Auto/Result --from 0 --to 90
ascope time seek 30
ascope data get /RealOutputs/Auto/Result --at 30
ascope data list --match FusedPose
ascope tab add field3d --title "Auto review"
ascope view options
ascope view field --game FRC:Axes
ascope view bind /RealOutputs/Localization/FusedPose --as robot --model KitBot
ascope view show --json
ascope screenshot ./auto-30s.png
ascope layout save ./auto-review.json
ascope app stop
```

`ascope --help` 列出全部命令。按组或子命令查选项，例如 `ascope view --help` 和 `ascope data series --help`。图表、组件和道具示例见 [视图配方](skills/ascope/references/views.md)。自定义模型在首次启动时传 `app start --assets <包含 Robot_... 子目录的父目录>`。同一托管会话会记住这个路径。

### 时间与数据

- 默认相对起点秒，`--absolute` 为原始时间戳。历史日志切换成功后游标回到 idle。单点返回请求时刻及此前最近的样本。区间包含两端，只列应用保留的变化点。默认 50 项，最大 500 项，按 `--offset` 翻页。
- 原始结构需先 `data get` 激活父键，再读已展开的数值子键。托管实例可能短暂出现用于解码的 Table 标签。没有样本的字段可能等到超时，返回 DATA_NOT_READY。NO_SAMPLE 表示查询早于首条已知记录。
- `source sim` 使用当前 NT4 或 NT4 AdvantageKit 模式连接 127.0.0.1。以 `data list` 返回的键为准。低带宽模式下建议将连续观察的键绑定到表格。搜索超时后应用可能继续重连，换成本地文件或停止托管实例即可结束。命令不启动仿真、控制 DS 或向机器人写值。

### 窗口与隔离

应用在命令之间保持运行，CLI 通过本机 Chrome DevTools Protocol 连接同一个 Hub。默认会话为 default，所有相关命令用相同的 `--session NAME` 可隔离任务。会话保存在上表列出的用户目录中。应用首选项、布局和临时目录独立于常用实例。运行中 CLI 仅连接本机端口，本机其他进程也可能访问调试接口，使用完毕可执行 `app stop`。

已用本机调试端口启动的应用可传 `--port N`，和 `--session` 互斥。外接模式不会启动或结束应用、改偏好文件或自动建表，显式的视图和数据源命令仍会改变窗口。多 Hub 用 `window list` 取 ID，再传 `--window ID`。手动未启用调试的实例无法接入。

`tab list` 返回的 UUID 用于标签操作和 `--tab`。绑定 ID 在视图结构变化后刷新。只导入受支持的同版本单 Hub 原生布局，不含卫星窗。切换布局前保存需要保留的视图，旧版 4.1.0 文件需先在对应应用检查。输出不会默认覆盖同名文件。截图只捕获 Hub，3D 模型可能延迟出现，请检查实际图片。

### Agent 返回值

`--json` 每次只输出一条带 schemaVersion、command、ok 的 JSON。成功包含 data，失败含 error.code、message、hint、retryable。默认截止时间 15000 ms，可用 `--timeout` 调整。超时或断线后先重新观察状态，避免重复写入。BUSY 表示另一个操作持有锁，进程被强制终止时先核对报错中锁文件的 PID，确认失效才清理该锁。

| 退出码 | 含义 |
| --- | --- |
| 0 | 成功 |
| 1 | 未分类异常 |
| 2 | 参数 |
| 3 | 连接、进程或窗口 |
| 4 | 版本或功能不支持 |
| 5 | 数据、引用或操作状态 |
| 6 | 执行超时 |
| 7 | 文件或权限 |

## 开发与验收

贡献代码前请读[开发入口](https://github.com/yuhao1118/ascope/blob/main/AGENTS.md)，按[文档索引](https://github.com/yuhao1118/ascope/blob/main/docs/README.md)选择任务流程和验收方式。

CI 在 Windows、Linux 和 macOS 构建并测试 CLI，离线安装打包产物，再比对安装后的 skill。桌面验收需要本机应用和日志。发布步骤见[发布指南](https://github.com/yuhao1118/ascope/blob/main/PUBLISHING.md)。

```sh
npm ci
npm run build
npm test
node dist/cli.js --help
npm pack
```

`npm run test:desktop` 另需可用的图形桌面、`ASCOPE_APP` 和 `ASCOPE_LOG`。桌面套件使用已知 452 字段样例 `akit_26-12-02_00-49-41.wpilog` 的时间和键作为断言，文件不随包分发。可选 `ASCOPE_BIN` 指定包内的 `dist/cli.js`。测试使用临时用户目录，并保留截图和布局用于检查。

ascope 是独立工具，没有运行时 npm 依赖。实现分为命令入口、session、cdp、advantagescope 适配层、core 及文件与 skill 命令。页面函数只接收按值传递的参数，依赖上游内部接口。版本迁移需先核对这些接口，再用实际安装的桌面程序回归。

## 许可证

ascope 的代码和 Skill 使用 [MIT 许可证](https://github.com/yuhao1118/ascope/blob/main/LICENSE)。AdvantageScope 和用户提供的资源各自遵循原有许可。

## 运行环境与兼容性

- **Node.js** 需要 22.15 或更高版本。使用 fnm 时可运行 `fnm use 22` 切换版本。
- **AdvantageScope** 当前适配 WPILib 27.0.0-alpha-6。其他版本仅提供应用发现、诊断和兼容性摘要。运行 `ascope doctor` 可检查本机安装。
