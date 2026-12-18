# ascope

[![CI](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml/badge.svg)](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml)

ascope 让你和编程助手都能从命令行操作 AdvantageScope。你可以对比多份比赛日志，在同一时刻查看底盘、手柄和机构，或连接模拟器与机器人观察实时数据。12 种标签都可以创建、管理并保存到布局。

ascope 支持 Windows、Linux 和 macOS，随 CLI 提供 Agent Skill。

## 安装

### 给编程助手安装

准备 Node.js 22.15 或更高版本和 AdvantageScope 桌面应用。每位队员在自己的电脑上执行一次。

```sh
npm install -g ascope
ascope skill install
ascope update --enable
```

前两步安装全局 CLI 和当前用户的完整 Skill。第三步可选，开启后允许 ascope 从 npm 公共源下载并安装兼容的稳定版。仅安装 npm 包不会修改 agent 配置或开启更新。

`ascope skill install` 和 `ascope skill install --user` 都写入 `~/.agents/skills/ascope/`。安装后按客户端要求刷新 Skill 或重启会话。`ascope skill path` 显示当前包内的源目录。

### 更新

| 命令 | 行为 |
| --- | --- |
| `ascope update --check` | 查询 npm 的 latest，检查版本与兼容性，不安装 |
| `ascope update` | 立即尝试升级，并同步已登记的用户 Skill。保持自动更新开关不变 |
| `ascope update --enable` | 为当前全局安装开启自动更新，并立即尝试一次 |
| `ascope update --disable` | 关闭自动检查，保留已安装的版本 |

开启后，`ascope doctor` 和 `ascope doctor --json` 在诊断前检查更新。成功后 6 小时内复用结果，网络失败后 15 分钟内跳过检查。其他业务命令不触发升级。受管会话或其他桌面操作进行中时推迟升级。自动检查失败仍继续诊断。JSON 成功时可查看 `data.update`，例如 `status` 为 `updated`、`cached`、`deferred` 或 `failed`。用 `ascope --version` 确认实际版本。

- 设置 `ASCOPE_AUTO_UPDATE=0` 可临时跳过自动更新。CI、外接端口、短于约 3 秒的超时预算和离线模式也会跳过。显式离线可用 `ASCOPE_OFFLINE=1` 或 `npm_config_offline=true`。
- 只支持可验证的 npm 全局安装。使用当前 Node 配套的 npm，要求全局目录和命令入口匹配。只升级到更高且支持当前 Node、相同 CLI 协议和桌面版本的稳定版。准备阶段限制耗时，开始替换后会等待本地 npm 完成，可能超出超时预算。
- 同步只更新由这套安装登记、内容未变的用户 Skill。即使 CLI 已是最新版也可运行 `ascope update` 补同步。结果中的 `skill` 为 `modified`、`unmanaged` 或 `missing` 时保留现状。对照 `ascope skill path`，备份定制内容，按需移走旧副本并重新安装。CLI 升级与 Skill 同步分别完成，后者失败不会回退 CLI。
- 升级旧版时，先用同一 Node 的 `npm install -g ascope` 安装带更新功能的版本，再执行上面的两步。旧的 `--project DIR` 已移除。项目副本不会被扫描、改写或删除。请维护者检查原有项目副本，保留团队定制，避免加载同名 Skill。
- 中断安装后先查 `ascope --version`。如果之后报 `BUSY` 并指出 `replace.lock` 或 `update.lock`，先确认锁文件记录的 ascope 进程和它启动的 npm 安装进程都已退出，再移除报错指出的那个锁。只重装不会清锁。入口损坏时，用相同 npm 前缀重装已知可用的确切版本。卸载前可先关闭更新，再运行 `npm uninstall -g ascope`。用户 Skill 和会话数据需要单独处理。

### 临时使用和项目固定版本

可用 `npx ascope@latest doctor --json` 临时运行 [ascope](https://www.npmjs.com/package/ascope)。团队可用 `npm install -D --save-exact ascope@latest` 固定项目版本，再用 `npx ascope` 运行。项目依赖、npx 缓存和源码检出不参与自动升级。

### 本地或离线安装

可从 [CI](https://github.com/yuhao1118/ascope/actions/workflows/ci.yml) 的成功运行中下载 `ascope-package`，解压后从安装包所在目录运行。

```sh
npm install -g ./ascope-0.2.0.tgz
ascope update --disable
ascope --version
ascope doctor --json
```

如需直接试用本地包，执行 `npx --offline --yes --package="$PWD/ascope-0.2.0.tgz" ascope --version`。只装到当前项目可执行 `npm install -D ./ascope-0.2.0.tgz`，后续将 `ascope` 换成 `./node_modules/.bin/ascope`。全局安装本地包后，若需要保持离线版本，请关闭该安装路径上的自动更新。

## 找到应用

先运行 `ascope doctor`。CLI 优先使用 `--app`，其次读取 `ASCOPE_APP`，两者都未指定时搜索常见安装位置和 WPILib 年份目录。发现多个可用版本时，用 `--app` 选择其中一个。路径示例需要按实际安装位置替换。

| 系统 | `ascope app start` 指定应用 | 默认会话目录 |
| --- | --- | --- |
| Windows | `ascope app start --app "C:\Users\Public\wpilib\2027\advantagescope\AdvantageScope (WPILib).exe"` | `%LOCALAPPDATA%\ascope\sessions` |
| Linux | `ascope app start --app ~/wpilib/2027/advantagescope/advantagescope-wpilib` | `$XDG_STATE_HOME/ascope/sessions`，默认 `~/.local/state/ascope/sessions` |
| macOS | `ascope app start --app "/Applications/AdvantageScope (WPILib).app"` | `~/Library/Application Support/ascope/sessions` |

Windows 也可指定 `AdvantageScope.exe`，Linux 可指定 `advantagescope`，macOS 也可指定应用包内的可执行文件。使用压缩包时先完整解压，保留配套的 `resources/app.asar`。Linux 的 AppImage 需先解包，再指定内部可执行文件。托管会话在 Windows 使用系统自带的 PowerShell 和 CIM，在 Linux 读取 `/proc`，在 macOS 使用 `ps` 核对进程身份。

应用、模型和日志需自行提供。无需打开 DevTools 面板。上游首次欢迎页可能同时出现，CLI 默认定位 Hub。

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

## 选择标签和配置

`ascope tab types` 离线列出全部标签。`ascope capabilities --json` 查询当前窗口的限制。`view options` 根据当前应用、资产和字段类型列出可用角色、父子关系与选项。`view show` 查当前设置，`view read` 读实际结果。空页或数据尚未准备好时检查 `ready` 和缺失项。

| 标签 | CLI 类型 | 常用操作 |
| --- | --- | --- |
| Line Graph | `graph` | 数值双轴、离散量、样式、轴范围、单位和滤波 |
| 2D Field / 3D Field | `field2d`、`field3d` | 机器人、轨迹、热图、相机与模型子项 |
| Table / Console | `table`、`console` | 分页、跳转、控制台过滤与文本导出 |
| Statistics | `statistics` | 指标、直方图、参考值和误差 |
| Video | `video` | 本地文件选择、状态、定位、逐帧、同步 |
| Joysticks / Swerve | `joysticks`、`swerve` | 六个手柄槽位、多组轮速和朝向 |
| Mechanism / Points | `mechanism`、`points` | 机构树、结构点、分离的 X/Y 数组 |
| Metadata | `metadata` | 单例，按名称和来源读取 |
| Documentation | `documentation` | 固定页，读取文档位置 |

例如在打开日志后，对比两组轮速。替换为实际的键，`view options --key` 可核对角色。

```sh
ascope tab add swerve --title "Drive"
ascope view options --key /Drive/State/ModuleTargets --json
ascope view bind /Drive/State/ModuleTargets --as module-velocities --set "color=#0000ff"
ascope view bind /Drive/State/ModuleVelocities --as module-velocities --set "color=#ff0000"
ascope view bind /Drive/State/RawHeading --as rotation
ascope view set --set maxSpeed=5 --set sizeX=0.65 --set sizeY=0.65
ascope time seek 30
ascope view read --json
ascope tab add joysticks
ascope view set --set "slot0=Generic Joystick"
ascope view read --json
```

可以用 `view apply recipe.json --dry-run` 预检[批量配置](skills/ascope/references/views.md)，再用 `--if-revision TOKEN` 防止覆盖刚在 GUI 进行的编辑。`video open --interactive` 请求本地文件选择框。应用只提供人工选文件入口，需用 `video status` 确认媒体就绪。`video seek 5 --relative` 前进五秒，`video step -1` 后退一帧。

## 数据与工作区

### 时间与数据

- 默认相对起点秒，`--absolute` 为原始时间戳。历史日志切换成功后游标回到 idle。单点返回请求时刻及此前最近的样本。区间包含两端，只列应用保留的变化点。默认 50 项，最大 500 项，按 `--offset` 翻页。
- 原始结构需先 `data get` 激活父键，再读已展开的数值子键。托管实例可能短暂出现用于解码的 Table 标签。没有样本的字段可能等到超时，返回 DATA_NOT_READY。NO_SAMPLE 表示查询早于首条已知记录。
- `source sim` 使用当前 NT4 或 NT4 AdvantageKit 模式连接 127.0.0.1。以 `data list` 返回的键为准。低带宽模式下建议将连续观察的键绑定到表格。搜索超时后应用可能继续重连，用 `source disconnect` 结束当前 CLI 连接。命令不启动仿真、控制 DS 或向机器人写值。

多文件打开会替换当前来源，`source add` 追加到已有历史源。自动对齐、命名空间和解码由应用处理，`source list` 返回每份文件的实际前缀和加载状态。支持 WPILOG、WPILOGXZ、RLOG、HOOT、REVLOG、Road Runner LOG、CSV 和 DS 日志入口。格式、转换器和许可取决于应用。

```sh
ascope source open ./practice.wpilog ./match.wpilog
ascope source list --json
ascope data tree --prefix /Log0
ascope time segments
ascope time zoom enabled
ascope data sample /Log0/DriverStation/Enabled /Log1/DriverStation/Enabled --at 30
ascope data export ./comparison.csv --format csv-table --sampling fixed --period-ms 20 --prefix /Log0/DriverStation --prefix /Log1/DriverStation --timeout 60000
```

`data export` 用应用原生编码器导出整份来源。可用格式为 `csv-table`、`csv-list`、`wpilog`、`mcap`。CSV 表采样支持 `changes`、`fixed`、`akit`。默认排除生成字段，按需用 `--include-generated`。原生编码需要加载字段，大文件应留足时间和内存。控制台文本另用 `view export ./console.txt --filtered`。

### 观察实车

`source connect` 通过当前桌面应用连接目标，默认读取实例偏好。执行会替换当前数据源，先用 `--dry-run` 检查地址、协议和订阅方式。仅在已获准连接目标时执行实际连接。

```sh
ascope source connect --address robot.local --mode nt4 --dry-run
ascope source connect --address robot.local --mode nt4
ascope source status --json
ascope data list --match DriverStation
ascope source disconnect
```

也可用 `--systemcore usb` 或 `--systemcore wifi` 配合 `--mode nt4-systemcore`，地址由应用根据平台计算。`--address` 和 `--systemcore` 互斥。临时参数不修改持久偏好。`source reconnect --dry-run` 查看上次 CLI 连接，去掉预览参数才重连。连接成功后仍要确认字段和样本是否可用。CLI 不提供远程日志下载、NT 发布、调参、网络视频或 XR。

### 窗口与隔离

应用在命令之间保持运行，CLI 通过本机 Chrome DevTools Protocol 连接同一个 Hub。默认会话为 default，所有相关命令用相同的 `--session NAME` 可隔离任务。会话保存在上表列出的用户目录中。应用首选项、布局和临时目录独立于常用实例。运行中 CLI 仅连接本机端口，本机其他进程也可能访问调试接口，使用完毕可执行 `app stop`。

已用本机调试端口启动的应用可传 `--port N`，和 `--session` 互斥。外接模式不会启动或结束应用、改偏好文件或自动建表，显式的视图和数据源命令仍会改变窗口。多 Hub 用 `window list` 取 ID，再传 `--window ID`。手动未启用调试的实例无法接入。

`tab list` 的 UUID 用于标签操作和 `--tab`。`window list --all` 会列出卫星窗，`window popout --tab UUID` 为选中页创建卫星窗。`screenshot file.png --window ID` 可捕获指定窗口。`window set --window ID --set width=1100` 调整受管窗口。运行中新建 Hub、应用缩放和全屏仍通过原生菜单操作。

- 单窗口可用 `layout save review.json`、`layout inspect review.json` 和 `layout load review.json --dry-run`。去掉 `--dry-run` 才会替换。布局不含日志、游标、已加载媒体和控制台筛选。3D 相机若仍在等待初始化会列入 `queuedCameras`。
- `layout save workspace.json --all-windows` 保存受管会话的多个 Hub 和卫星窗。恢复窗口数量、位置和卫星关联可用 `app start --session review-new --layout workspace.json`，会话名必须全新。已有同数量且无卫星窗的 Hub 可用 `layout load workspace.json --all-windows --dry-run` 核对按窗口 ID 排序的目标，原位加载保留当前窗口位置。
- `prefs list` 和 `assets status` 检查实例偏好和资源。`prefs set theme dark --dry-run` 可预览影响。写入偏好会影响该受管实例所有窗口。`--port` 附加模式限制偏好和窗口操作。
- 从 0.1.1 升级时可沿用同版单 Hub 布局和已有命令。绑定 ID 会随来源、配置或关联变化重新生成，每次修改后重新获取。写文件默认不覆盖，按需显式指定 `--overwrite`。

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

CI 在 Windows、Linux 和 macOS 构建并测试 CLI，离线安装打包产物，再比对安装后的 skill。桌面验收需要本机应用和日志。发布步骤见[发布指南](https://github.com/yuhao1118/ascope/blob/main/docs/guidance/publishing.md)。

```sh
npm ci
npm run build
npm test
node dist/cli.js --help
npm pack
```

`npm run test:desktop` 另需可用的图形桌面、`ASCOPE_APP` 和 `ASCOPE_LOG`。桌面套件使用已知 452 字段样例 `akit_26-12-02_00-49-41.wpilog` 的时间和键作为断言，文件不随包分发。可选 `ASCOPE_BIN` 指定包内的 `dist/cli.js`。测试使用临时用户目录，并保留截图和布局用于检查。

ascope 没有运行时 npm 依赖。构建时用 esbuild 将页面操作和它们的依赖分别打包，CLI 通过 CDP 按值传递用户参数。源码分层、命令调用路径和版本迁移注意事项见[架构说明](https://github.com/yuhao1118/ascope/blob/main/ARCHITECTURE.md)。提交前运行 `npm run format:check`，需要自动排版时运行 `npm run format`。

## 许可证

ascope 的代码和 Skill 使用 [MIT 许可证](https://github.com/yuhao1118/ascope/blob/main/LICENSE)。AdvantageScope 和用户提供的资源各自遵循原有许可。

## 运行环境与兼容性

- **Node.js** 需要 22.15 或更高版本。使用 fnm 时可运行 `fnm use 22` 切换版本。
- **AdvantageScope** 当前适配 WPILib 27.0.0-alpha-6。其他版本仅提供应用发现、诊断和兼容性摘要。运行 `ascope doctor` 可检查本机安装。
