# 命令与实现设计

r1 · 已批准范围见[验收记录](report.md) · [需求](spec.md) · [功能清单](research.md)

## 1. 命令形状

保持 `ascope <组> <动作>`，保留已有组和拼写。以下是增量设计。花括号列举互斥动作，省略共同的 `--session / --port / --window / --timeout / --json`。不按每个按钮另起一组命令。列出、读取、设置、触发动作分别建模，写入使用明确的目标值，重试不把状态再翻转一次。

| 阶段 | 入口（省略 ascope） | 行为 |
| --- | --- | --- |
| A | `capabilities [--tab ID]`、`tab types` | 离线列出 CLI 认识的标签和版本；在线返回当前窗口、数据源、资源、角色和权限下的可用性。离线不能断言运行时可用 |
| A | `tab add TYPE [--title NAME]`、`tab next`、`tab prev`、`tab move ID --before ID` 或 `--after ID`、`tab rename ID --reset` | 扩展原 list/select/close/rename。按 UUID 定位，返回 ID、类型、位置、标题和选中状态。边界不循环时返回实际位置和 unchanged |
| A/C | `layout inspect FILE`、`layout load FILE [--all-windows] [--dry-run]`、`layout save FILE [--all-windows]` | 离线检查结构和版本；在线预检资源、将替换的窗口、潜在损失。多窗口导入要显式 `--all-windows`，不能默默取第一窗 |
| B | `view show`、`view options [--key KEY] [--binding ID]`、`view read [--at T] [--offset N] [--limit N]` | 分别读配置、合法取值、实际可视数据。默认当前页，均支持 `--tab ID`。没有时间语义的页拒绝 --at。只有能只读计算的视图才提供指定时刻读取 |
| B | `view set --set NAME=VALUE ...`、`view bind KEY --as ROLE [--parent ID] [--set NAME=VALUE ...]`、`view edit ID [--as ROLE] [--set NAME=VALUE ...]` | 分别改标签设置、添加来源、修改单条绑定。保留 --model/--variant/--parent 和 view field --game。相同属性不能重复指定 |
| B | `view move ID --before ID` 或 `--after ID`、`view clear --axis AXIS` 或 `--all`、`view apply FILE [--dry-run]` | 重排同组来源，父项携子树；批量操作只影响一个标签。原 remove/hide/show-item 继续有效，清空必须指明范围 |
| B | `view jump T`、`view export FILE [--filtered] [--overwrite]` | Table/Console 视口定位，选择时间仍用 time seek。Console 默认全量文本，筛选结果须显式选择，标注输出行数和过滤条件 |
| B | `video open --interactive`、`video status`、`video seek T [--relative]`、`video step N`、`video play`、`video pause`、`video sync {auto,lock,unlock}` | 均可指定 --tab。T 是该媒体起点秒，N 为有符号帧数，用 `video seek -5 --relative` 或 `video seek 5 --relative` 表达 ±5 秒。同步返回视频与日志的对应时刻和偏移。锁定后拒绝独立跳帧 |
| B | `data tree [--prefix PATH]`、`data describe KEY`、`data sample KEY... [--at T]`、`sidebar show`、`sidebar reveal KEY`、`sidebar expand PATH`、`sidebar collapse PATH`、`sidebar set --width N` | data 组不改变用户选择。sample 使用同一日志与时刻，每个键带实际样本时间或缺值原因。sidebar 操作显式改变 GUI；隐藏和恢复保留宽度 |
| B | `time step N`、`time idle`、`time preview T` 或 `--clear`、`time unlock`、`time speed N`、`time loop {on,off}`、`time zoom {enabled,all}`、`time pan SECONDS`、`time segments` | step 以原生周期为单位，返回实际步数和边界。loop 作用于可见范围。preview 不提交选择。保留 range、play --speed、follow |
| B/C | `window controls {show,hide} [--height N]`、`window sidebar {show,hide}` | controls 作用于当前标签，返回经固定高度和窗口尺寸约束后的值。sidebar 作用于 Hub |
| C | `source open FILE...`、`source add FILE...`、`source list`、`source sim [--mode MODE]`、`source reconnect`、`source disconnect` | 单文件保持兼容。add 仅限已有历史源。仅对已确认的回环目标重连。按实际支持情况断开，不把暂停或关闭整个应用作为断开 |
| C | `data export FILE --format FORMAT [--sampling MODE] [--period-ms N] [--prefix P ...] [--include-generated] [--overwrite]` | 按原生导出设置整份来源，非当前视图截屏。仅 csv-table 可选 sampling，fixed 要求正周期，akit 需匹配时间戳键 |
| C | `window list --all`、`window new`、`window popout --tab ID`、`window close --window ID`、`window set --window ID --set NAME=VALUE`、`screenshot FILE --window ID` | 默认列表仍仅有 Hub。扩展结果带类型和关联 UUID。窗口状态按能力开放，关闭需明示 ID，不关闭最后一个 Hub 代替 app stop |
| C | `window reload --window ID --dry-run`、`window reload --window ID --confirm` | 仅受管窗口。预检媒体、连接与关联窗口，发现无法恢复的状态则拒绝自动重载。window set 仅接受已探明的 x、y、width、height、zoom、fullscreen、focused，焦点只能显式请求 |
| C | `app info [--topic TOPIC]` | 返回版本、About、许可、帮助与反馈链接或资源位置。`tab types` 提供各页帮助链接，默认不唤起浏览器 |
| C | `prefs list`、`prefs get NAME`、`prefs set NAME VALUE [--dry-run]`、`assets list [--kind KIND]`、`assets show ID`、`assets status` | 偏好是实例级，写入前展示影响范围；资产查询返回实际标识、依赖、可加载性和错误，默认不触发下载 |

`--set` 和 data export 的 `--prefix` 可重复。其他单值参数仍拒绝重复。负数按已声明数值参数解析，不能把负步数当选项。名称和值在首个等号处分隔，精确匹配字段和资源 ID。所有值按具体视图定义解析，拒绝未知键、非有限数、越界值和不匹配的枚举。禁止任意属性路径和从配置文件执行表达式。

**定位与并发。** `tab types` 可离线运行。`capabilities` 查询明确的运行实例，返回本次可执行的操作。`view` 与 `video` 的目标默认是当前标签，允许传 `--tab ID`。`view apply`、单页写操作和 `layout load` 接受 `--if-revision TOKEN`。预检返回当前目标的版本标记，作用域分别是标签或将被替换的全部窗口。标记涵盖相关配置、来源和关联关系，排除自然流逝的播放时间。目标被切换、重建或编辑时拒绝过期请求。没有显式传入标记时仍核对同一请求读写之间的变化。

**列表和选择。** `view read --match TEXT --source NAME` 可在 Metadata 上组合筛选，两项均可省略。Console 的持续过滤由 `view set --set filter=TEXT` 控制。Table 和 Console 读出的行附带时间，提交或预览该行分别使用 `time seek` 和 `time preview`。`view hide ID...`、`view show-item ID...`、`view remove ID...` 只接受同页引用，批量绑定用 `view apply`。`data describe` 同时返回短名和完整路径，`data sample` 可表达多键选择。`time status` 补充循环、速度、预览和显示基准，持久时间显示偏好归 `prefs`。

## 2. 视图契约

每个类型声明下列能力。独立处理可配置、可读结果、可持久化，避免一个布尔值代表“支持该标签”。

| 接口 | 至少返回的内容 |
| --- | --- |
| tab types / capabilities | type、显示名、singleton、每项操作的状态（available、conditional、manual、unavailable）、原因、依赖及下一条可用命令 |
| view options | 设置名、值类型、单位、范围、当前可选值，角色、输入类型、父项约束、可用动作、能否分页和指定时间。选项跟随实际资源变化 |
| view show | tab、type、title、settings、原 bindings、父项和顺序、持久化范围、revision。无绑定的视图仍报告自己的配置 |
| view read | tab、type、ready、有效时刻和来源、数据或分页结果，缺失项和原因。大结果沿用默认 50、上限 500，嵌套结构超限显式标记或拒绝 |
| 写入结果 | 实际生效值、更新后的引用、变更范围、unchanged、warnings。仅当重新读取成功才报告成功 |

**视图词汇。** 表中为规范名称。源字段、单位与枚举取自当前配置及资产；完整选项覆盖以 [T00–T12](research.md#tabs) 为准。短名映射集中定义，原生命名不直接透传成写入路径。

| 类型 | 绑定角色 | 设置及输出举例 |
| --- | --- | --- |
| graph | left、right、discrete，style 选择 stepped/smooth/points/stripes/graph/alerts | leftRange、rightRange、leftUnits、rightUnits、leftFilter、rightFilter、showRobotMode；读系列与显示值 |
| field2d / field3d | robot、ghost、vision、module-velocities、rotation、trajectory、heatmap；2D 专有 arrow；3D 专有 component、mechanism、game-piece、april-tag、tag-ids、axes、cone、camera-override | 2D orientation、size；3D camera、fov、cameraPosition、cameraTarget；读场景对象和可见性。数字旋转与结构旋转按输入类型分流 |
| table / console | column / message，Console 单源 | filter、highlight 仅 Console；读行包括原始时刻、值、可选展示文本 |
| statistics | independent、reference、relative-error、absolute-error | timeRange、rangeMin、rangeMax、stepSize；分别读取 measures 和 histogram |
| swerve | module-velocities、robot-velocities、rotation | maxSpeed、sizeX、sizeY、orientation；单源可选 arrangement、color 或 units，按角色限制 |
| mechanism / points | mechanism / plus、cross、circle 及其 split 形式和 component | 机构树；点集的 width、height、orientation、origin、groupSize、分量和样式 |
| joysticks / metadata / video | 无通用字段绑定 | slot0…slot5 选 None、Generic Joystick 或当前资源名称；Metadata 来源列；视频帧与锁定状态。Documentation 提供只读文档位置 |

**批量配置示例。** 文件只描述语义操作，角色别名仅在本次请求内引用，避免让用户预测下一次写入产生的绑定 ID。下例先指定统计标签，再执行 `ascope view apply ./errors.json --dry-run` 检查字段与范围；去掉 --dry-run 才执行。键名是示例。

```json
{
  "version": 1,
  "type": "statistics",
  "settings": {"timeRange": "visible", "rangeMin": 0, "rangeMax": 5, "stepSize": 0.1},
  "bindings": [
    {"ref": "goal", "key": "/Drive/TargetSpeed", "as": "reference"},
    {"key": "/Drive/MeasuredSpeed", "as": "absolute-error", "parent": "goal"}
  ]
}
```

默认按声明顺序合并，不删除未列项。只复用角色、字段、父项及选项均一致的已有绑定，按出现次数一对一匹配。更改单条已有绑定使用 `view edit`。要求清空时先执行明确的 clear。相同配置重复应用不新增副本。先验证完整计划（类型、重复 ref、引用顺序、单位与父子分组），再一次提交并回读。单项失败不保留半套绑定。支持 --if-revision 防止预检后 GUI 已变化。结果中的过期 ID 返回 STALE_REF。

## 3. 实现路径

1. **集中定义。** 在现有 `src/advantagescope/` 内拆出标签描述、分类型配置与读取、布局校验；`src/core/` 保存命令定义和边界校验。类型号、角色、帮助、能力清单、状态比较共用描述。CLI 侧确定操作，渲染器侧读取本窗口可用资源并核对应用版本，不能信任用户传入的类型号。
2. **跨上下文执行。** 现有 Client.call 通过函数源码和按值参数在 Hub 执行，不能闭包引用 Node 模块。以可序列化数据传入描述和受限请求，按固定映射选择自包含函数。按请求返回必要结果，禁止公开任意脚本或消息入口。先抽取已有四类行为做等价回归，再逐个接入新类型。
3. **优先使用原生操作。** 标签使用 Tabs 方法；单页配置优先 controller 和 renderer 状态，临时控件使用原生回调；只读结果优先已生成的视图数据。先审计 getCommand 是否消耗队列、触发加载或改变进度，再决定读取路径。不能靠读虚拟滚动表的可见 DOM 代表整张表。遇到只能通过原生对话框完成的操作，默认不弹窗，明确交互请求才可引导。
4. **一致性。** 先检查 session、Hub、controller UUID、来源身份和 revision，写入前再比较，写完回读。绑定 ID 覆盖角色、父子、顺序和影响操作的选项。仅在仍拥有本次变更时回滚；竞态、断线、时间耗尽返回已知状态、影响范围和复查命令，不自动重放。保持已有退出码，区分 UNSUPPORTED、PROTECTED、STALE_REF、SOURCE_CHANGED、TIMEOUT、用户取消和部分完成。
5. **时间与加载。** 同一请求固定一次日志对象、时间原点、有效时间和范围。多源逐个跟踪，已索引、字段已加载、渲染已就绪分开。先验证可读键与真实数据，再返回成功。不能用标题、索引数量、时间经过或消息已发送代替完成。没有可靠的逐源信号就标记受限，禁止把上个日志的缓存当成新结果。
6. **布局事务。** 预检版本、大小、URI/路径、UUID 唯一性、单例、文档页、父子关系、数值、资源、窗口和卫星引用。明确列出丢失媒体、未载入场景和未保存的过滤等。按风险先拒绝可能销毁当前媒体或外部关联的替换。回读包括 sidebar、标题、顺序、选中 UUID、面板高度、controller 和 renderer，以字段定义比较允许的数值容差。3D 延迟初始化需等到可比较或明确未验证；不能将 null 一律视作成功。原生 JSON 不增添私有字段，瞬态信息单独报告。
7. **窗口与配置隔离。** 保持仅回环 CDP、受管进程身份校验、外接 --port 不接管实例。会话级排他锁覆盖全局设置及跨窗口动作，多个 Hub 锁按固定顺序获取，失败时释放。不改外接实例偏好、不自动打开或关闭外接窗口。只处理已验证的本地 Hub 和关联卫星，不访问其他网页。偏好按白名单和作用域更新，用户目录与令牌不进入诊断快照。
8. **文件与长任务。** 先验证路径和覆盖策略。优先在目标同文件系统的私有临时目录生成，完成后验证结构并按覆盖策略提交，取消时清理自有临时文件。进度写 stderr，stdout 保留一份 JSON。先探测是否有实际取消接口，无法确认取消时明确说明任务仍可能执行。禁止超时后重发导出或启动第二个同目标任务。

## 4. 主进程能力验证及外部边界

| 先验证的场景 | 建议路径 | 缺少能力时 |
| --- | --- | --- |
| 文件导出 | 复用 Hub 的 prepare-export、字段加载和原生 Worker。验证主进程写入结果与失败信号，检查内容，低带宽源提示数据可能不完整 | 仅支持能校验的流程。无法绕开保存框时说明 GUI 入口；不可改发未经说明的自制 CSV |
| 视频 | 先尝试现有本地选择与帧处理链，区分要求用户选文件、下载依赖和媒体准备完毕 | 无路径入口时仍支持已加载媒体的可验证控制。独立标记 open 为 manual，不宣称无人值守加载 |
| 多 Hub、弹出窗和菜单 | 优先验证上游已有消息、卫星 UUID、原生布局编排和窗口状态查询。新 Hub 必须属于同一实例 | 无法在既有接口完整创建、关闭、读回时保留检查及单窗能力。禁止用第二个独立会话冒充同实例新窗 |
| 实时连接与偏好 | 分别验证模式选择、回环目标、数据订阅、断开及偏好影响。区分纯临时切换和持久设置 | 当前模式不可用或需要改变全实例设置时返回下一步，不静默改偏好。不能仅设置前端指示灯当启动或断开 |
| 能力仍无法覆盖 | 汇总最小的上游接口需求、版本影响和验证证据，优先提交设计评审 | 需改应用、引入额外桥接、常驻服务或新增依赖时，先修订设计供用户决定，不在本次默认引入 |

D 阶段仍保留 `download`、`publish`、`tuning`、`xr` 和视频在线来源的命名空间，不在帮助中伪装已提供的命令。DS 专用连接和 X02–X05 分开评审。写入前必须能预览目标、字段和持续时间；必须能查询实际状态、显式停止并处理客户端退出。连接、调参、重发布、外部下载和推流各自授权，不共享“已允许”开关。不得自动接受许可、读出密钥或将其写入命令行。对无人值守不可安全停止的操作，仅提供诊断与 GUI 入口。

## 5. 获准的实车连接及发行版限制

- `source connect [--address HOST | --systemcore usb|wifi] [--mode MODE] [--dry-run]` 走原生 start-live 的 robot 分支。`source sim` 只走 sim 分支。地址取自应用的 getRobotAddress，显式地址清除本次静态地址覆盖。临时偏好只在原生入口的同步调用内生效，退出即恢复。`source reconnect` 限当前 Hub 的同一个实时源，`source disconnect` 调用原生 stop 并核对状态。断开后的缓存不能用作实时证据。
- 启用只读观察不启动发布或调参。CLI 不提供这类写入操作。命令超时需复查 `source status`，应用仍可能在搜索。实车连接的开发授权不代表可以直接连接某台设备。
- 该构建将历史来源、实时来源、机器人区段计算和导出器保存在 Hub 模块内。通过版本检查后由 CDP 获取固定名称的引用，用户参数始终按值传递。导出复用原生 Worker，CLI 分块接收，检查文件头与长度，再将私有临时文件提交到目标。没有通用脚本入口。
- 原生新建 Hub 仅在主进程菜单中提供。`app start --layout FILE --session NEW` 使用应用自身的首次启动恢复逻辑，要求全新会话。多 Hub 原位导入保持窗口几何并按窗口 ID 排序映射，先预检。卫星关联及几何的完整重建用新会话。视频打开只允许显式请求文件选择框，媒体就绪另查 `video status`。
