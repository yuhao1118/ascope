# GUI 与 CLI 的功能差距

2026-12-16 · r1 · [返回需求](spec.md) · [按编号验收](test-plan.md)

## 范围与证据

- CLI 基线 [yuhao1118/ascope@946ff46](https://github.com/yuhao1118/ascope/tree/946ff466fffd2143fcd07244650b0160b873534c)，npm 0.1.1。命令的实际入口见 `src/core/arguments.ts`，会话和窗口过滤见 `src/session/app.ts`、`src/cdp/client.ts`，四个核心操作模块见 `src/advantagescope/`。
- 桌面基线 [Mechanical-Advantage/AdvantageScope@3f064a6](https://github.com/Mechanical-Advantage/AdvantageScope/tree/3f064a69ae5342fce0b34daffc4d665c9bcc5c47)。下述上游路径都相对该提交。按主进程菜单、Hub 消息、快捷键、右键菜单、控制器、渲染器和静态控件交叉盘点。同一个用户操作只计一次。平台差异和动态选项以该构建的实际能力为准。
- 对照官方[导航](https://docs.advantagescope.org/overview/navigation/)、[Swerve](https://docs.advantagescope.org/tab-reference/swerve/) 和[导出说明](https://docs.advantagescope.org/overview/log-files/export/)。在线说明会演进。例如压缩日志需要再查对应构建的读取器与平台条件。
- 本文的“已有”指公开 CLI 能直接表达该操作。可以手工生成布局 JSON、读原始字段或在 GUI 打开后截图，都不算已支持相应控件。

## 现场探查

使用临时 HOME、独立托管实例和样例 `akit_26-12-02_00-49-41.wpilog`，macOS arm64、Node 22.23.2、WPILib 27.0.0-alpha-6。未使用现有用户会话，两个探查会话均已停止。操作通过现有 CLI 及内部客户端完成，仅用于研究。

1. `source open` 回报 452 个字段、状态 indexed，同时仍有 19 个字段加载中。索引完成和视图数据可读需要分开判断。字段包括 `/Drive/State/ModuleTargets`、`/Drive/State/ModuleVelocities`（均为 SwerveModuleVelocity[]）和 `/Drive/State/RawHeading`（Rotation2d）。ModulePositions 是另一种结构，不能自动当速度使用。
2. 初始标签类型为 0、1、2、3。依次调用原生 `tabs.addTab(1..12)`，每次新增一页且选中类型正确。新页在当前页之后插入，不一定在末尾。第二次添加 12 复用了原 ID。故创建结果应从选中页回读。
3. 在同一实例执行 0.1.1 的 `tab list`，16 个标签里有 8 个显示为 unsupported。`tab add swerve` 返回 USAGE，Metadata 上的 `view show` 返回 UNSUPPORTED，`layout save` 返回 INVALID_LAYOUT。源码还显示 `tab select` 按 UUID 可选到这些页，改名和关闭被类型上限阻止。`snapshot.actions` 仍静态推荐保存。
4. 对混合页做原生 `tabs.saveState → restoreState → saveState`。16 页和选中索引 13 均保留，200 ms 时一个 3D 页的 renderer 值有差异。第二轮单独检查 3D 页，切换后能读到相机索引、FOV、位置和目标，UUID 一致。两次探查不能证明任意布局无损，也未定位差异原因。实施时按目标值等候，不能用固定延时判成功。
5. 默认状态中 Joysticks 是长度为 6 的数组，Console 的 highlight 位于 renderer，Video 两份状态均为空。Metadata 的 controller 为空但能从其渲染命令获得按来源整理的数据。不能给所有类型套一份 `sources` 结构。

<a id="tabs"></a>
## 标签逐项清单

类型号用于上游取证，命令只使用稳定名称。A 阶段覆盖全表的基础管理和持久化识别。下表“待补”默认属于 B，标 C/D 的依赖另列。每项都要能查询可用选项及当前生效状态。

| ID · GUI / CLI | 0.1.1 已有 | 待补操作与可读结果 | 原生状态或限制 |
| --- | --- | --- | --- |
| T01 Line Graph · `graph` | 左右数值轴、离散区基础绑定与显隐 | 阶梯、平滑、散点、条带、离散图、Alerts；颜色线宽、排序、整轴清空、机器人模式条、锁定与编辑范围、自动单位、手动换算、预设、重置、微分与积分；读游标处的系列及单位 | 三份源列表、双轴范围、换算、滤波、showRobotMode。单位冲突和无元数据要可见 |
| T02 2D Field · `field2d` | 场地与 robot | 朝向、机器人大小、ghost、视觉、模块速度、旋转覆盖、轨迹、热图、箭头；按配置支持位置、颜色、样式、时间范围与单位，读图层和时刻对象 | sources、field、orientation、size；robot/ghost 可带子项 |
| T03 3D Field · `field3d` | 场地、模型、robot、component、vision、game-piece | ghost、Mechanism2d、模块速度、旋转覆盖、轨迹、热图、AprilTag 及 ID、坐标轴、锥体、相机覆盖、组件与模型选项；场地/机器人环绕、驾驶站视角、固定相机、FOV、相机位置和目标；读当前对象和相机 | controller 与 renderer 分开，FRC/FTC 选项、模型、道具、相机随资源变化。XR 见 X05 |
| T04 Table · `table` | 增删列 | 多列绑定、重排、列清空、跳时刻、按行选择和预览，分页读取任一展示列变化形成的行，遵守上游去重 | 有序字段数组，滚动位置与预览单列为瞬态 |
| T05 Console · `console` | 无专用支持 | 单个 String 字段、替换/移除、包含和 `!` 排除过滤、警告错误高亮、ANSI 展示与纯文本、跳时刻、行选择、分页读行、文本导出 | nullable 字段和 renderer.highlight；过滤器未写入原生状态。须标明全量或筛选导出 |
| T06 Statistics · `statistics` | 无 | 独立值、参考值及相对/绝对误差子项；可见、全程、使能、自动、手动和实时 10/30 秒区间；直方图上下限、步长，读各桶及统计表全部可用指标 | sources、timeRange、rangeMin/Max、stepSize。直方图截断不应改变统计指标的样本集合 |
| T07 Video · `video` | 无 | 本地视频选择、处理进度、播放暂停、上一帧/下一帧、定位和 ±5 秒、自动或手动同步、锁定与解锁，读帧、时间和偏移。在线来源见 X04 | controller/renderer 均返回 null。原生布局只能恢复标签壳；媒体路径、同步状态不作恢复承诺 |
| T08 Joysticks · `joysticks` | 无 | 分别配置 0–5 号槽位的控制器布局、清空、通用与自定义资源；读名称、按键、轴、POV 和可用性 | 六个选择值，按日志原生 DS 数据映射。无数据、未配置、按键未按下必须区分 |
| T09 Swerve · `swerve` | 无 | 多组模块速度及底盘速度叠加、旋转、颜色、六种原生轮序、标量角度单位、最大速度、车架长宽和朝向；读各组模块和底盘向量 | sources、maxSpeed、sizeX/Y、orientation。区分 Velocity/State、ChassisVelocities/Speeds 和数字旋转 |
| T10 Mechanism · `mechanism` | 无 | 绑定、叠加、显隐、排序、移除多组 Mechanism2d；读时刻画布、根节点和连杆树 | 源列表本身即状态。与 3D 模型的 component 不同 |
| T11 Points · `points` | 无 | Translation2d、TargetCorner、分离 X/Y 数组，配对和点分组、十字/叉/圆、大小、宽高、方向和原点，读分组点 | sources、width、height、orientation、origin。分离数组的 component 从属于相应父项 |
| T12 Metadata · `metadata` | 无 | 自动聚合、按名称和来源筛选、分页读 generic/real/replay 及合并日志来源 | 单例，原生状态为空。不模拟字段绑定或写元数据 |
| T00 Documentation · `documentation` | 可选中，受保护 | 读当前文档位置，定位到相关帮助，保留原生导航状态 | 固定页，禁止创建、移动、改名和删除。外部文档返回链接 |

源位置：[TabType.ts](https://github.com/Mechanical-Advantage/AdvantageScope/blob/3f064a69ae5342fce0b34daffc4d665c9bcc5c47/src/shared/TabType.ts#L10-L24)、`src/hub/Tabs.ts:410–450,501–778`、`www/hub.html`、`src/hub/controllers/*Controller{,_Config}.ts`、`src/shared/renderers/*Renderer.ts`、`src/hub/SourceList.ts`。角色枚举以配置文件为准，含 Legacy 数字旋转、条件选项和 parentKey/childOf，不能只照菜单文本猜测。

## 标签之外的清单

| ID · GUI 入口 | 0.1.1 状态 | 待补内容与阶段 |
| --- | --- | --- |
| G01 Tabs、标签栏、右键 | 部分 | A · 上一页/下一页、移动到指定位置、恢复默认标题、区分显示标题和自定义标题。C · 弹出与回收 |
| G02 拖拽、源菜单、控制面板 | 部分 | B · 多选拖入、父子分组、类型切换、改选项、移动、批量显示/隐藏/清空、类型帮助、当前值预览、面板折叠和高度。记录哪些选项只影响当前页 |
| G03 Sidebar | 仅字段平面列表与查询 | B · 树、原始/生成字段、类型、单位和来源元数据、展开折叠、宽度、定位、短名与完整路径、时刻值、多键选择。复制操作返回文本，调参另见 X03 |
| G04 播放条、时间轴、图表手势 | 已有定位、播放速度、暂停、范围和跟随 | B · 清空选择、hover 预览、单周期前后步进、循环可见区间、速度单独读写、解锁、启用段缩放、全范围、平移、模式区段和时间显示方式 |
| G05 File → Open / Add | 单个本地 WPILOG | C · 多选替换、追加、自动对齐、来源和 LogN 路径。覆盖 .wpilog、.wpilogxz、.rlog、.hoot、.revlog、Road Runner .log、CSV 表/列表、.dslog/.dsevents 配对。依赖解压支持、Owlet、转换器、许可时可诊断 |
| G06 Connect to Simulator | 仅按现有偏好用 nt4/nt4-akit | C · 查可用模式，显式选择、状态、重连、停止能力、订阅策略和丢弃窗口。覆盖 nt4、nt4-akit、nt4-systemcore、phoenix、rlog、ftcdashboard 中本构建可用的回环组合，逐组合验证 |
| G07 Export Data | 仅有 data series JSON 和截图 | C · CSV table/list、WPILOG、MCAP，前缀、生成字段、CSV 表的 changes/fixed/akit 采样、周期毫秒、进度、取消能力、实时不完整警告。Console 文本见 T05 |
| G08 Import / Export Layout | 同版单窗口，限制类型 0–4 | A · 混合标签、renderer 和控制高度、侧栏与选中页、非持久状态清单。C · 多 Hub、卫星映射、窗口几何、导入预检及回滚 |
| G09 File / Tabs / Window | 列出和指定 Hub，截图 Hub | C · 列表区分 Hub 和卫星，创建、关闭、指定目标、位置尺寸、焦点、弹出窗关联、独立截图、状态联动；主进程能力先探查 |
| G10 View | 仅时间范围 | B · 侧栏及控件开关。C · 窗口缩放、全屏和可观测窗口状态。Reload 有未保存状态风险，单列保护。开发者工具见 H01 |
| G11 Settings / Preferences | 应用诊断和启动时指定资产目录 | C · 主题、坐标、时间戳、3D 性能与抗锯齿、实时模式、订阅、缓存、远程路径、地址、RLOG 端口和发布过滤；分清查看与修改。TBA 密钥仅报告是否配置 |
| G12 App / Assets | 局部字段、模型和变体可选项 | C · 可用场地、机器人、组件、游戏道具、手柄、自定义目录、缺失资源诊断、资源与 Owlet 下载状态、应用版本和帮助。获取外部内容与许可另行确认 |
| X01 Connect to Robot / Driver Station | 无 | D · 真实目标只读连接、默认/指定协议、DS 本地诊断、Systemcore USB/Wi-Fi 地址选择、状态与断开，不控制 DS |
| X02 Download Logs | 无 | D · 查询目标与路径、筛选选择、多文件下载到明确本地位置、进度、取消和失败项。无远端删除 |
| X03 Publish NT Data / Tuning | 无 | D · 区分历史数据重发布、持续写入、调参。先查状态、范围、过滤、预览与停止；写操作单独评审，禁止由读取、加载布局或连接隐式触发 |
| X04 Video 网络来源 | 无 | D · YouTube、The Blue Alliance 比赛选择、缓存与下载诊断。不能绕过授权或代替用户接受许可 |
| X05 3D → XR | 无 | D · 活跃关联、校准模式、流模式、地板/场地/模型可见性、开始与停止。开启网络服务需显式授权 |
| H01 系统和帮助 | 无独立控制 | 提供 About、许可、文档、问题反馈和资源路径信息。原生编辑菜单、窗口管理手势、系统服务、Touch Bar、DevTools、更新安装、欢迎页、文件选择和许可确认保留系统交互，有等效命令的手势不重复实现 |

## 容易误判的接口边界

| 取证点 | 设计影响 |
| --- | --- |
| `src/main/electron/main.ts:1844–2490` 与 `src/hub/hub.ts:567–999` | 菜单能启动的行为不一定有同名 Hub 接收入口。主进程负责新建 Hub、系统选择框、下载窗口和布局的窗口编排。 |
| `src/hub/hub.ts:747–781`、`src/hub/dataSources/HistoricalDataSource.ts:26–35,82`、`src/main/electron/main.ts` 的 historical-start | 有 merge 参数和扩展名路由。DS 事件入口会换算对应日志，转换依赖与可用性需分别检查。多个文件不能沿用单文件标题作为成功证据。 |
| `src/hub/SelectionImpl.ts:114–388`、`Sidebar.ts`、`Timeline.ts` | stepCycle 优先用 AdvantageKit 时间戳，否则走原生回退。Sidebar 只序列化宽度和展开项。展开可能改变订阅和加载，纯查询不能偷偷展开。 |
| `src/hub/hub.ts:921–994`、`src/hub/exportWorker.ts`、`src/shared/ExportOptions.ts` | 原生导出先加载历史字段再由 Worker 编码。导出标志清除与主进程完成写盘是不同事件。 |
| `src/main/electron/main.ts:1186–1315,1523–1690,2533,3056`、`VideoProcessor.ts` | 卫星、视频和导出涉及主进程。原生文件对话框、视频工具和目标写入不能靠伪造成功事件替代。 |
| `src/shared/Preferences.ts`、`src/main/electron/main.ts:288–295`、`www/preferences.html` | 写入会持久保存并广播给全部窗口。不可把整个 Preferences 对象输出、复制到布局或作为任意 patch。 |
| `src/advantagescope/layout.ts`、`view.ts`、`hub.ts`（CLI） | 类型上限分散，布局校验、父子关系和 snapshot 能力列表没有共享依据。原布局比较未覆盖全部 renderer 内容。移除数字判断只是第一步。 |
