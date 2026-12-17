# ascope 开发入口

ascope 同时交付 CLI 和 Agent Skill。先读 [README](README.md) 中相关用户路径。按下表继续，子目录规则只补充本地边界。

| 当前任务 | 下一步 |
| --- | --- |
| 接需求、修缺陷、调整契约 | [选 spec 深度](docs/guidance/spec.md) 和 [任务记录](specs/AGENTS.md) |
| 建分支、并行开发、提交 PR | [worktree 与评审](docs/guidance/git.md) |
| 修改命令、会话、页面适配 | [源码规则](src/AGENTS.md) |
| 修改 Agent 操作步骤 | [Skill 维护](docs/guidance/skill.md) |
| 选测试和准备证据 | [测试入口](test/AGENTS.md) 和 [验收矩阵](docs/guidance/verification.md) |
| 维护文档或准备发版 | [文档索引](docs/README.md) 和 [发布指南](docs/guidance/publishing.md) |

## 一次任务的顺序

1. 核对仓库、工作区、基线和用户范围，先分类。Full 和 Lite 在实施前给用户看当前 spec，已有明确批准直接继续。快速路径说明理由。
2. 每个可独立合并的任务使用独立分支和工作区。改动前读对应目录的规则。公共行为变更同步帮助、README、Skill 和测试。
3. 按影响面验证，记录实际环境、失败和未测项。用基线 diff 核对范围。交付时说明结果和仍需评审的风险。
4. 按用户授权提交、推送和建 PR。合并、发版、访问实车或更改外部系统分别确认范围。只读观察实车也需要明确目标和授权。

保留用户未提交文件和正在运行的会话。不要把日志、个人配置、令牌、截图或构建产物提交到仓库。不得为通过测试放宽受管实例、版本、窗口和数据源保护。
