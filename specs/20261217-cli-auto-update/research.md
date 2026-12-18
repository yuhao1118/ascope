# 现状与取舍

基线见 [spec](spec.md)。以下只验证了现有行为。

## 入口和约束

- [Skill](../../skills/ascope/SKILL.md) 已要求先查版本和 doctor。agent 会走非交互 JSON。用 doctor 作为检查点，能在查询能力和操作窗口前完成更新。直接跳过 doctor 的调用者只能使用本地版本。
- [CLI](../../src/cli.ts) 静态导入解析和执行逻辑。[参数解析](../../src/core/arguments.ts) 依赖当前命令表。[命令执行](../../src/commands/run.ts) 在运行时读取版本，页面操作也要读取打包文件。原地覆盖全局目录可能导致同一次操作混用文件。因此更新需要与业务命令互斥，不能在后台随意替换文件。
- [协议](../../src/advantagescope/protocol.ts) 当前指定 AdvantageScope 27.0.0-alpha-6。[目标校验](../../src/commands/target.ts) 严格比对版本。仅比较 npm 版本号可能把原本可用的桌面升级到不兼容的 CLI 组合。
- [Skill 安装](../../src/commands/skill.ts) 复制目录并拒绝覆盖不同内容。首装保留这项保护。后续同步需要区分未修改的官方旧版和用户改过的文件。

## 本地只读核对与隔离试装

macOS 上全局 ascope 为 0.1.1，包装脚本用 Node 22.23.2。终端默认 Node 20.19.4。分别用默认 npm 和运行 CLI 的 Node 配套 npm 查询全局前缀，得到两个不同目录。直接调用 PATH 里的 npm 可能升级错位置。

在已有 dist 的工作区用 Node 22 执行 npm pack --offline --ignore-scripts，将 0.2.0 tarball 用 npm install --global --offline --ignore-scripts --prefix 安装到含空格的临时目录。全局 bin 也链接到 lib/node_modules/ascope/dist/cli.js，package.json 和源码逐字节相同，--version 和 skill path --json 均正常。已清理临时目录。全局路径和包清单不足以证明安装者愿意联网追踪更新。未测试新功能或发布状态。

## r3 的选择

当前 skill install 无参数返回 USAGE，帮助示例、CI、测试和发布检查都依赖项目安装。取消该接口需要一起迁移。用户级完整副本让不同仓库共享同一套通用操作说明，代价是每位队员都要安装一次，仓库也不能通过 Git 固定该副本。

参考 [lark-cli 的更新命令](https://github.com/larksuite/cli/blob/main/cmd/update/update.go)和[全局 Skill 同步](https://github.com/larksuite/cli/blob/main/internal/selfupdate/updater.go)。借鉴统一入口和 CLI 已最新仍能同步的设计。ascope 已将完整 Skill 打入 npm 包，可直接取已安装版本的内容。自动安装兼容新版是 ascope 的额外选择。

相比 r2，npm 管理单一版本可以避免维护启动器及多个缓存版本，但原地安装不能承诺原子回滚。必须验证并发、安装中断和恢复路径。若无法保证自动写入时机安全，推迟更新并报告原因。
