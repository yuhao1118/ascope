# 全局 ascope 与用户级 Skill 一起更新

2026-12-17 · Full · r3 · 已完成

基线 main d9e3f616722936001fab7e0a809ca7507424d7b3。用户在 r3 展示后明确要求开始实施、推送并创建 PR。

## 安装与迁移

推荐每位队员在自己的电脑上设置一次。

```sh
npm install -g ascope
ascope skill install
ascope update --enable
```

- A1 只向当前用户的 `~/.agents/skills/ascope/` 安装完整的 SKILL.md 和 references。保留 `--user` 兼容旧脚本。`skill path` 仍指向包内源目录。显式安装前不写入用户的 agent 配置。
- A2 移除 `skill install --project DIR`。旧命令返回 USAGE（退出 2），提示改用 `ascope skill install`，不重定向写入用户目录。现有项目副本不扫描、不更新、不删除。迁移时由项目维护者检查自定义内容和同名副本，单独决定是否移除。团队专用的资产路径、观察流程等仍由项目自己的 Skill 或 AGENTS.md 管理。
- CLI 继续支持 npx、项目依赖和离线使用。这些入口不参与自动更新。项目内已有的固定版本继续由项目管理。每位队员需要自己安装用户级 Skill，仅克隆仓库不会获得它。

## 更新契约

- A3 `ascope update --check` 只检查。无参数 `ascope update` 主动更新全局 npm 包，并同步已受管的用户 Skill。即使 CLI 已是最新，也检查是否需要补同步。未安装或已删除的 Skill 不自动创建。手动修改、来源不明或属于另一套安装的副本保留，提示冲突。包升级和 Skill 同步分别报告结果。
- A4 `ascope update --enable` 为当前全局安装开启并立即尝试一次更新。`--disable` 关闭后续自动检查，不降级、不卸载。开启后，agent 既有的 `doctor --json` 路径自动检查兼容稳定版，成功缓存 6 小时，失败退避 15 分钟。已运行受管会话或其他命令占用时推迟安装。CI、离线、外接端口及 `ASCOPE_AUTO_UPDATE=0` 跳过自动更新。其他业务命令不主动检查，不重放操作。
- 保持单条 JSON。doctor 的更新状态附加在成功结果的 data 中，自动检查失败不替代诊断结果。显式更新失败返回结构化错误和恢复建议。当前 agent 可能已加载旧版说明，更新后按需读取同版说明，必要时刷新 Skill 或重启会话。

## 验收

按[测试计划](test-plan.md)验证 A1 至 A4。全程隔离用户目录和 npm 前缀，不改真实项目、全局安装或正在运行的桌面会话。结果和未覆盖的场景见[验收报告](report.md)。

## 修订

- r1 交互提示和手动更新，覆盖不到非交互 agent。
- r2 多版本启动器，使用包内 Skill 指引，已安装副本不更新。
- r3 取消项目级安装，保留一份完整用户副本。建议由 npm 管理全局 CLI，配套同步 Skill，取消多版本启动器。参见[调研](research.md)、[计划](plan.md)和[任务](tasks.md)。
