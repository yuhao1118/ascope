# 调研记录 · r1 · 2026-12-16

## 先调用，再定接口

以下是写 spec 前的临时调用。没有运行尚未实现的 ascope，也没有使用 Computer Use。

本机 macOS arm64，默认 Node 20.19.4，`fnm exec --using=22 node -v` 返回 v22.23.2。WPILib 目录 `~/wpilib/2027_alpha7/advantagescope/` 里的 .app 缺可执行文件及资源。从同目录 `advantagescope-wpilib-mac-arm64.tar.gz` 解压到独立临时目录，用 `codesign -v --deep --strict` 验证成功。未修复或替换原安装。

启动方式（变量表示各自的绝对路径）：

```sh
TMPDIR="$TEMP_DIR/scratch/" "$APP/Contents/MacOS/AdvantageScope" \
  --user-data-dir="$TEMP_DIR/profile" --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=0 "$LOG"
```

| 调用与证据 | 得到的设计约束 |
| --- | --- |
| DevToolsActivePort 出现在独立 profile，lsof 显示仅绑定 127.0.0.1。用 Node 原生 WebSocket 从 /json/list 找目标。返回同时含 Welcome、Hub、空目标。 | 不能选第一个 page。检查应用 URL、Hub 能力和版本，显式处理多 Hub。首次欢迎页与正常 Hub 可共存。 |
| `akit_26-12-02_00-49-41.wpilog` 初始 452 个键，原始时间为 2208219.943303 到 2208314.544336 秒。选择起点后 2 秒，播放约 0.4 秒后暂停，游标从 2208221.943303 到 2208222.347303，模式 2 → 1。 | 命令用相对秒更直观，保留原始时刻，模式和游标都需回读。 |
| 未激活的 `/RealOutputs/Auto/Result` 已有键名及 String 类型，但 getRange 全空且 getLoadingFields 为空。Table 加入键后得到 2208246.019627 SUCCESS 和 2208281.974441 CANCELLED。临时表关闭后原 UUID 顺序一致。 | 索引和解码分两阶段，不能用空加载集合证明有值。无需伪造拖拽或替换上游方法。 |
| 查询 2208221 秒返回未来的 SUCCESS，查询 2208250 秒返回 SUCCESS 和 CANCELLED。RobotPy 的 fields 和 values 独立验证了时间范围、452 字段和两条记录。 | 单点取最后一个不晚于指定时刻的样本，区间裁掉边界外的值。 |
| 激活历史 Pose2d 后新增 5 个衍生键，getFieldCount 仍为 452。通过 3D controller 绑定 `/RealOutputs/Localization/FusedPose`，选 FRC:Axes 和 KitBot，getCommand 返回一个 robot、一个 pose。Page.captureScreenshot 得到 2200×1300 PNG，肉眼看到机器人和 XYZ = (3,3,0) m。 | 分开报告原始与展开数量。截图与结构化回读互补。旧日志和现行代码的位姿键不同。 |
| 复用同一 Hub，open-files 切换到 `akit_26-12-05_18-28-03_replayed.wpilog`，log 引用更换，初见 571 个键，同时有 RealOutputs 和 ReplayOutputs。以 restore-state 回灌本机原生 sidebar/tabs，序列化状态相同。 | 同一窗口能换文件，替换后要等新索引。此试验只验证内存里的视图往返，文件导入导出仍需验收。 |
| 用本机 RobotPy ntcore 临时进程在 127.0.0.1:5810 提供唯一测试主题，start-live(sim) 后实时钟非空。表格读到 `NT:/AdvantageKit/RealOutputs/AscopeProbe` 的 63、64、65、66，切回 wpilog 后实时钟为空。 | 默认 NT4 模式有 NT: 前缀，不硬编码字段。该试验未启动 FRC SIM、REPLAY 或连接实车。测试服务与临时应用均已退出，调试端口已关闭。 |

复核命令，从 frc-2027 根目录运行：

```sh
PY="$HOME/.wpilib/2027_alpha7/observations/bin/python"
LOG=logs/akit_26-12-02_00-49-41.wpilog
"$PY" -I scripts/wpilog_query.py fields "$LOG" --match Auto/Result
"$PY" -I scripts/wpilog_query.py values "$LOG" --field /RealOutputs/Auto/Result
```

## 一手实现与取舍

- 已浅克隆 [Mechanical-Advantage/AdvantageScope v27.0.0-alpha-6](https://github.com/Mechanical-Advantage/AdvantageScope/tree/3f064a69ae5342fce0b34daffc4d665c9bcc5c47)，commit `3f064a69ae5342fce0b34daffc4d665c9bcc5c47`。下列路径相对于该版本。另取 [beta-1](https://github.com/Mechanical-Advantage/AdvantageScope/tree/3920f33e276081f9545869a6bffe69f095390daa) 做静态差异对比，已见本地化和 Hub 消息变化，未运行 beta-1。
- `src/main/electron/{main,ElectronConstants,StateTracker,assetLoader}.ts` 的 createHubWindow、STATE_FILENAME、AKIT_PATH_INPUT、getCurrentApplicationState、getUserAssetsPath。首次可传文件路径。上游临时文件投递会被轮询消费，不能精确指定 Hub，且和其他实例共享 temp，故采用独立 TMPDIR 和 CDP。仅托管 profile 使用自选资源目录。沿用原生布局外壳。
- `src/hub/hub.ts` 的 handleMainMessage、startHistorical、startLive、saveState。通过已安装的 messagePort.onmessage 分派预定义消息，调用方向区别于发给主进程的 sendMainMessage。SIM 的地址由上游设为回环。优先使用现有选择和控制器接口。
- `src/hub/dataSources/{HistoricalDataSource,nt4/NT4Source}.ts` 的 updateFieldRequest、periodic 和 getKeyFromTopic。历史解析与低带宽订阅都依赖活动字段。`src/shared/log/{Log,LogField}.ts` 的 getRange 包含相邻采样，不能直接作为单点语义。
- `src/hub/{SelectionImpl,Tabs,SourceList}.ts` 的 pause、setSelectedTime、addTab、close、saveState、setState，`src/hub/controllers/*Controller{,_Config}.ts` 定义字段角色和可选值。2D/3D 状态结构不同，子项通过顺序归属父项。独立适配层可集中消化版本差异。
- 本地 `frc-2027@2691d92cfc09527216a6723f39c1197c198af613` 的 `docs/reference/logging.md`、`dashboards/advantagescope/{README.md,auto.json}`、`scripts/wpilog_query.py`。保留现场字段发现、组件父子关系及 RobotPy 对照。旧布局 version 4.1.0 有 line 等历史配置，实测版本数值图采用 stepped、smooth、points。未断言所有旧文件都无法导入，首版主动拒绝跨版本加载。机器人队伍控制代码对本桌面工具无对应实现，三队控制算法横评不适用。
- [Electron 开关](https://www.electronjs.org/docs/latest/api/command-line-switches#--remote-debugging-portport) 和 [Node WebSocket](https://nodejs.org/api/globals.html#class-websocket) 支持此通讯方式。动态端口文件、目标和应用对象可用性以上述实测为准。
- [vercel-labs/agent-browser README](https://github.com/vercel-labs/agent-browser/blob/d0f06133e8e30f699c6ac7d435e4dd04c899beea/README.md) 的 snapshot、refs、session、配套 skill。采用短命令、状态回读和过期引用诊断。应用本身保留状态，不额外引入其 daemon、DOM 引用或浏览器依赖。
- [Agent Skills 规范](https://agentskills.io/specification) 与 [Codex skills](https://developers.openai.com/codex/skills/) 的 SKILL.md、渐进披露。[vercel-labs/skills README](https://github.com/vercel-labs/skills/blob/589a5553fa12fdb489a2b551c3a289f4db7ad4c4/README.md) 支持本地路径、选定 skill 和 agent。保留标准目录及可选安装方式，离线主路径使用同版包内文件。
- [npm package.json](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/) 的 bin、files 用于控制可执行入口和发布内容。本机 `npm view ascope` 返回 E404，仅是查询时的结果，不代表已取得发布权。
