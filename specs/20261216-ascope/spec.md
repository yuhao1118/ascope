# ascope · 用命令操作 AdvantageScope

2026-12-16 · Full · r1 · **approved** · 用户确认版本：r1（2026-12-16「可以，开始搞吧」）

新项目 `frc-workspace/ascope`，分支 `feature/ascope`，空仓库起步。与 `frc-2027` 同级，无前置 spec。本文与[设计](plan.md)、[调研](research.md)、[任务](tasks.md)、[测试](test-plan.md)一起评审。

## 要交付什么

用户或编程 agent 用 TypeScript CLI 操作真正的 AdvantageScope。典型任务是打开日志，定位事件，把位姿绑到 3D 场地，截图并保存布局。第二条路径是观察本机 SIM 的实时数据。所有关键步骤可由命令完成，结果可机器读取。配套的 `ascope` skill 教 agent 怎样选择这些动作、核实结果和处理失败。

首个验收环境为 macOS arm64、Node 22.23.2、AdvantageScope WPILib 27.0.0-alpha-6。以 Electron 的 Chrome DevTools Protocol（CDP）连接 Hub 渲染进程，无需打开 DevTools 面板。已实测入口、回放、解码、3D 和本机 NT4，详见[调研](research.md)。上游内部对象没有稳定 API 保证，其他版本先做兼容性诊断。

## 一条可复现的目标流程

下列是拟交付接口，假设从 `frc-workspace` 执行，`ASCOPE_APP` 指向完整应用。示例路径来自本次测过的历史日志，字段名由日志决定。

```sh
ascope app start --app "$ASCOPE_APP"
ascope source open ./frc-2027/logs/akit_26-12-02_00-49-41.wpilog
ascope snapshot --json
ascope data list --match FusedPose
ascope data series /RealOutputs/Auto/Result --from 0 --to 90 --json
ascope time seek 30
ascope data get /RealOutputs/Auto/Result --at 30 --json
ascope tab add field3d --title "Auto review"
ascope view field --game FRC:Axes
ascope view bind /RealOutputs/Localization/FusedPose --as robot --model KitBot
ascope view show --json
ascope screenshot ./auto-30s.png
ascope layout save ./auto-review.json
ascope app stop
```

预期 `data get` 返回 SUCCESS。时间 30 指日志开始后 30 秒，结果附实际采样时刻。切换为实时观察时使用 `source sim`，再用 `data list --match Auto/Result` 查应用实际展示的键。

## 命令分组与验收

以下各行都以 `ascope` 开头。命令用名词分组，动词明确副作用。尖括号表示必填，方括号表示选填。每组与子命令都提供针对当前层级的 `--help` 和示例。

| ID | 接口 | 用户可核验的结果 |
| --- | --- | --- |
| FR-01 应用 | `doctor [--app <路径>]`、`app start [--app <路径>] [--assets <目录>]`、`app status`、`app stop` | 查安装、版本、调试连接和兼容性。重复启动复用同一托管实例。只关闭本工具启动并验证身份的进程。 |
| FR-02 窗口 | `window list`、`snapshot` | 只列 Hub。快照含窗口 ID、版本、数据源状态、时间范围、游标、原始字段数、标签摘要、当前视图和可用操作。多 Hub 必须指定 `--window <id>`。 |
| FR-03 数据源 | `source open <file.wpilog>`、`source sim`、`source status` | 明确切换当前 Hub 的数据源。新日志完成索引或本机 NT4 实际连通才成功。断连、加载中、失败分开报告。 |
| FR-04 数据 | `data list [--match <文本>] [--offset N] [--limit N]`、`data get <key> [--at T]`、`data series <key> --from T --to T [--limit N]` | 分页发现键、原生类型和结构类型。能按需加载历史字段，查标量、基础数组及已解码结构子键。单点取不晚于 T 的最后一条，区间只取范围内记录。 |
| FR-05 时间 | `time status`、`time seek <T>`、`time play [--speed N]`、`time pause`、`time range <from> <to>`、`time follow` | seek 停在指定时刻。播放后游标前进，暂停后稳定。range 改可视区间。follow 只在实时连接时锁定最新值。 |
| FR-06 标签 | `tab list`、`tab add <graph\|table\|field2d\|field3d> [--title <名称>]`、`tab select <id>`、`tab rename <id> <名称>`、`tab close <id>` | 用 controller UUID 操作，新增后选中并返回 ID。保护文档页，过期 ID 不回退到当前页。 |
| FR-07 可视化 | `view show`、`view options`、`view field --game <id>`、`view bind <key> --as <角色> [选项]`、`view remove <id>`、`view hide <id>`、`view show-item <id>` | 读取当前标签允许的角色、资源和绑定。表格列、折线图、2D/3D 位置及父子绑定生效。写后回读，失败不虚报。 |
| FR-08 留证 | `layout save <file.json>`、`layout load <file.json>`、`screenshot <file.png>` | 同版本单 Hub 原生布局往返，恢复标签、侧栏、选中项与绑定。截图仅含指定 Hub，返回路径、像素尺寸、标签和时间。已有文件须显式 `--overwrite`。 |
| FR-09 自动化 | `--json`、`--timeout <ms>`、`--session <name>`、`--port <n>`、`--window <id>`、`--version` | 成败均有稳定输出和退出码。agent 可根据状态选择下一步，默认无交互和无限等待。 |
| FR-10 分发 | `skill path`、`skill install (--project <dir> \| --user)` | 同一 npm 包交付 CLI 和标准 skill。全新临时目录能从 tarball 离线安装并执行，安装 CLI 本身不改 agent 配置。 |

### 视图和时间约定

- 操作对象为当前标签，可用 `--tab <id>` 指定目标。图表角色为 `left`、`right`、`discrete`，表格为 `column`，2D 支持 `robot`，3D 支持 `robot --model <名称>`、`component --parent <绑定id>`、`vision --parent <绑定id>`、`game-piece --variant <名称>`。表格只增删列。隐藏和恢复显示只用于具备 visible 属性的绑定。
- `view options` 以当前场地和实际可用模型为准。绑定结果返回 ID。同配置重复绑定返回原项。父项有子项时要求先移除子项。视图结构变化后重新查询 ID。
- T 为有限秒数，默认相对日志或实时缓存起点，`--absolute` 改用应用原始时间戳。一次调用只取一次起点。单点省略时间时用选中时间，空闲时用最新值。每次返回时间基准和实际样本时间。越界明确报错。
- 列表及区间默认 50 项，最多 500 项。结果带截断标记。保留实际键，包括 `NT:` 前缀。键不存在、未解码、首条样本尚未发生分别处理。不会把未知值写成 0。

## 首版边界及待确认取舍

- 默认隔离启动。已有应用需启动时启用本机 CDP，显式 `--port` 连接。普通未启用 CDP 的实例保持原样。保留上游欢迎提示，不替用户作出选择。
- 数据源限本地单份 wpilog 与回环 NT4。切换日志或停止托管应用可结束实时观察，暂停时间轴不会断开连接。无实车连接、NT 写入、调参、发布、DS 控制或远程文件下载。
- 首版不迁移跨版本布局，包括现有 4.1.0 文件。跳过多窗口布局、卫星窗、视频、XR 及完整数据分析套件。保留 `wpilog_query.py` 的独立离线分析职责。无任意 JS、原始 CDP、坐标点击或 Computer Use 回退命令。
- 不改 AdvantageScope、机器人代码、日志和已有配置。不随包分发上游程序、模型或日志。不自动发布 npm、推送 Git 或安装到用户全局环境。

| 修订 | 范围 | 文档 | 用户确认 |
| --- | --- | --- | --- |
| r1 | 本机实测后的首版 | spec / plan / research / tasks / test-plan | 已批准 r1 |

已在同一分支实施，实际验证和覆盖边界见[验收记录](report.md)。
