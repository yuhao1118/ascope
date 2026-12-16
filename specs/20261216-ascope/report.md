# ascope 0.1.0 验收记录

2026-12-16 · Full r1 已批准 · 独立仓库 `feature/ascope`，空仓库起步。实现及本机验收已完成，待用户验收。未提交、推送或发布。

## 交付

- [README](../../README.md) 包含运行环境、安装、35 条命令的使用入口、隔离和排错说明。TypeScript 源码位于 src，编译入口为 dist/cli.js。标准 [ascope skill](../../skills/ascope/SKILL.md) 配有两个按需参考文件。
- 工作区 `artifacts/ascope-0.1.0.tgz` 为本次实测的离线安装包，共 16 个文件，26106 字节。仅包含编译后的 CLI、skill、README 与包清单。无运行时 npm 依赖、应用、模型、测试数据或会话状态。
- 本地证据目录 artifacts 还包含 auto-30s.png、auto-review.json 和 field-5.1s.png。安装包、截图、示例布局和编译产物均被 Git 忽略。重新构建使用 `npm ci && npm run build && npm pack`。

## 环境与结果

macOS arm64，Node 22.23.2，AdvantageScope (WPILib) 27.0.0-alpha-6。系统默认 Node 为 20.19.4，测试显式选择 Node 22。原 WPILib 目录中的应用缺二进制，使用同目录官方压缩包在临时目录独立解压并核对签名，不覆盖现有安装。日志与本机模型只读。调研版本、源码和调用入口见[调研](research.md)。

| 需求 | 实际检查 | 结果 |
| --- | --- | --- |
| FR-01/02 | 真实桌面重复 start、外接端口、窗口 ID、两个独立会话 qa 与 aux，分别关闭。协议夹具测试多 Hub、非 Hub、错误 ID、身份冲突。 | 同会话复用。qa 有 452 个原始字段，aux 为空。关闭 aux 后 qa 正常运行。外接 stop 被拒绝，测试完成后进程与端口均已关闭。 |
| FR-03 | `source open` 测中文、引号、重复和换源。切换至 `akit_26-12-05_18-28-03_replayed.wpilog`。回环 NT4 发布合成主题，用 `source sim`、`time follow`、`data get`，然后停止发布服务并重试。 | 回放文件识别到 RealOutputs 和 ReplayOutputs 两个独立位姿键。回环读到 7 和 11，断线后状态 disconnected，查询报 SOURCE_NOT_READY，不返回旧值。再次连接超时报 TIMEOUT，切换日志后恢复。 |
| FR-04/05 | 以 `akit_26-12-02_00-49-41.wpilog` 为基准，桌面测试执行相对与绝对时间查询、区间、2 倍速、暂停、可视区间和越界。 | 2 秒无样本，30 秒 SUCCESS，70 秒 CANCELLED。两次变化 2208246.019627 和 2208281.974441 秒均与 RobotPy 一致。无额外临时页。按需解码会替换字段对象，已在等待期间重新读取。成功切换日志后清空旧游标。 |
| FR-06/07 | 同名和中间插入标签、选择、改名、关闭、表格列、数值双轴与离散图、2D 和 3D 机器人、组件、vision、Fuel、隐藏与恢复、父子移除保护。 | 状态回读通过。vision 用已知 Pose2d 验证绑定。另用历史 sim.wpilog、1778-2025-demo 和本机 2026 Field 资源做 3D 验证，5.1 秒的图中含机器人、组件及三个 Fuel，length 查询为 3。 |
| FR-08 | 同版本原生单 Hub 布局保存、加载，错误版本、文件冲突、PNG 尺寸检查。 | 加载恢复选中页和绑定，旧版本文件拒绝导入。两份留证 PNG 均为 2200×1300。 |
| FR-09/10 | `npm ci --offline`、`npm run build`、`npm test`、`npm pack --dry-run`、`npm pack --pack-destination artifacts`、`npm install --offline`。分别用临时项目和全局 prefix 安装，再把 ASCOPE_BIN 指向已安装入口跑 `npm run test:desktop`。 | 11 项普通测试、1 套桌面端到端测试通过。项目级和临时 HOME 用户级 skill 与包内内容逐文件一致。skill-creator 的 quick_validate.py 用临时 Python 3.12 + PyYAML 校验通过。未修改用户全局安装。 |

## 覆盖边界

- 本次实际运行了桌面应用、现有历史日志和独立回环 NT4 测试服务。未启动机器人项目的完整 SIM 或 REPLAY，未接触实车或 DS。仿真样例为历史测试夹具，不代表当前赛季硬件。
- 多 Hub 歧义和 PID 冲突使用测试替身或模拟记录。未在真实用户操作与 CLI 同时修改标签的情况下穷尽竞态，未强制制造 GPU 故障或系统写权限故障。实际跨版本桌面兼容性、Windows、Linux、公开 npm 分发和新 agent 会话自动触发均未验证。
- 仅支持 r1 指定的应用版本、标签和同版单 Hub 布局。依赖上游内部接口。外接只按显式操作改变窗口，未启用调试的普通实例无法接入。桌面欢迎提示由应用自行管理。因系统强杀遗留锁时需核对锁内 PID。
- 本次只改独立项目。原 frc-2027 仓库工作树保持干净。未改变批准范围。
