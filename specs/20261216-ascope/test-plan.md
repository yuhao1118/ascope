# 验收计划 · r1

本表是待执行计划。调研中的直接 CDP 调用不能代替 CLI 验收。基线为 macOS arm64、Node 22.23.2 和 WPILib AdvantageScope 27.0.0-alpha-6。使用独立会话和临时输出目录，真实日志原地只读，缺少样例时在报告标明。

## 按需求验收

| ID | 操作 | 判定 |
| --- | --- | --- |
| FR-01 | doctor 分别传有效、缺二进制和不存在路径。连续 start 两次，另开命名会话，分别 stop。用替身模拟 PID 复用、损坏记录和端口被替换。 | 路径诊断可执行。默认会话复用，其他会话不受影响。监听只在回环，进程和端口按归属释放。外接及过期身份拒绝结束。 |
| FR-02 | 在 Welcome 与 Hub 共存时 list、snapshot。多 Hub、无 Hub、非应用页面、断开的 WS、未知版本用协议夹具复现。 | 只选匹配 Hub，多 Hub 无 ID 报歧义。未知版本给兼容性诊断，写入前失败。 |
| FR-03 | 打开同一日志两次，切到调研中的 _replayed 文件再切回。试损坏文件和带空格、中文、引号的路径。再用回环 NT4 临时服务运行 source sim、停止服务。 | 确认换源及新时间范围，旧数据不算成功。实时钟与字段实际变化，断线、搜索超时可识别，未向服务写入。 |
| FR-04 | 对调研中的 12 月 2 日日志执行 spec 示例。原始键应为 452。查询 Auto/Result 的相对 2、30、70 秒和绝对 2208250 秒。区间 0–90、0–10 和 30–40 秒。 | 依次为 NO_SAMPLE、SUCCESS、CANCELLED、SUCCESS。区间各 2、0、0 条。核对两条原始时间，误差 ≤1 微秒。首次未激活字段也可读，结构展开不改变原始数量。 |
| FR-04 | 测字段不存在、空值、false、0、空数组、未解码、截断、异常大值，加载中途换源或断开。外接模式读未激活键。 | 不误用未来样本，不把空值当缺失。正常及可恢复失败都清理临时标签，原选中项、原 UUID 顺序一致。无法确认清理时报告。外接无自动新增页。 |
| FR-05 | seek 30，play --speed 2，轮询 time status，pause 后间隔读取，设 range 10 40，试越界、末尾播放、负速度和离线 follow。 | 游标按倍率增长，暂停值稳定，范围可回读。实时 follow 生效，非法操作不改变状态。 |
| FR-06 | 依次添加四类标签，在中间插入同名页，按 ID 选中、改名及关闭。试旧 ID 和文档页。 | 目标与回读一致，位置变化不误选，非法操作显式失败。 |
| FR-07 | 表格列、曲线左右轴、离散项、2D robot、3D Axes + KitBot 用实际应用验证，重复绑定、隐藏、恢复、移除。用包含相应字段的日志和自定义模型验证 component、vision、game-piece。 | 视图状态及截图符合源字段，组件与视觉项紧跟正确父项。缺少模型、错误类型、无效 variant、过期 ID 先拒绝。缺资产场景用合成夹具测逻辑，报告注明未验证的画面。 |
| FR-08 | 保存布局，变更选中页及绑定后加载，比较语义状态。试旧 4.1.0、多 Hub、坏 JSON、已有输出和无权限目录。捕获 3D PNG。 | 只恢复指定 Hub，不改变源文件。错误前后对比原布局，回滚失败显式报告。截图可打开、尺寸非零、画面可见正确模型。 |
| FR-09 | 对成功、参数错误、无连接、能力不足、数据错误、超时及文件失败断言退出码。测试并发写、含换行及引号的键、页面抛错、断线。 | JSON 可一次解析，stdout 无杂讯，stderr 不打印原始连接信息。无重复写入或执行输入内容。 |
| FR-10 | 检查 tarball 清单及下方离线安装流程。在临时 HOME 下分别测试 --user 和 --project，重装、同名冲突和符号链接路径。 | CLI、skill、帮助和必要参考均能从包中读取，无日志、上游源码、运行记录或私有配置。安装 CLI 无隐式副作用，skill 安装不覆盖用户内容。 |

## 计划命令

Node 22 环境，在 ascope 根目录执行。桌面测试使用 `ASCOPE_APP` 和 `ASCOPE_LOG` 指定已确认的独立程序与本地样例。默认测试不启动 GUI。

```sh
npm ci
npm run build
npm test
npm run test:desktop
npm pack --dry-run
DEST="$(mktemp -d)"
npm pack --pack-destination "$DEST"
npm install --offline --prefix "$DEST/client" "$DEST/ascope-0.1.0.tgz"
BIN="$DEST/client/node_modules/.bin/ascope"
"$BIN" --version
"$BIN" --help
"$BIN" skill path
"$BIN" skill install --project "$DEST/client"
"$BIN" doctor --app "$ASCOPE_APP" --json
```

另在临时全局 prefix 验证 bin 入口。用 skill-creator 的 quick_validate.py 校验清单，再以安装产物走完[示例](spec.md)和一次连接失败恢复。确认 skill 引用的每条命令与当前帮助一致，明确区分受管和外接实例。验收结束检查临时应用、端口及测试服务已结束，检查原机器人仓库无改动。

不要求运行实车、部署、刷写或启用机器人。Windows/Linux、其他 AdvantageScope 版本、真实 FRC SIM/REPLAY 运行及公开 npm 安装均需单独记录，不用桌面夹具结果代替。
