# 减少 PR 等待 macOS 的时间

2026-12-17 · Lite · r1 · 本地验收完成

基线 origin/main（d9e3f616722936001fab7e0a809ca7507424d7b3）。用户已确认 r1 的分层方案和 Linux 最低版本覆盖。

## 调研和目标

[PR #3 的重跑](https://github.com/yuhao1118/ascope/actions/runs/50065826306/attempts/2) 因 macOS ARM64 容量不足，排队约 15 分钟后取消。即使允许测试失败，在同一工作流里仍须等调度结束。让主要检查独立完成，同时保留发布前的三平台验证。CLI、Skill、分支保护和 npm 发布权限保持原样。

## 方案与验收

- A1 纯文档 PR 在 Ubuntu 上跑 Node 22.15.0 和 24。按 PR 差异同时检查删除和新增的路径，Skill 文档、混合改动和未知路径都按代码处理。
- A2 代码 PR 还需 Windows Node 24。独立工作流复用 CI，仅为代码 PR 请求 macOS Node 22.15.0，结果供参考。主 CI 无需等它结束。
- A3 main 推送、手动 CI 和发版验证均要求四项通过。只有 Ubuntu Node 24 上传 ascope-package，发布依赖完整验证。

## 修订

- r1 采用上面的四种触发场景。验收步骤见 [test-plan](test-plan.md)，进度见 [tasks](tasks.md)。

## 验收结果

- A1 和 A2 在 macOS arm64 执行工作流中的 Bash 步骤。以 d9e3f61 为基线，PR #3（4e53182）选出两个 Linux 任务，参考矩阵为空。PR #4（1b8503b）选出两个 Linux 任务和 Windows，参考矩阵只有 macOS。无效提交使选择步骤失败。
- A3 actionlint 通过，push、手动及复用场景均选出四项。核对发布仍依赖 verify，产物名一致且只有一个上传者。Node 22.15.0 和 24.24.0 分别通过格式检查、npm pack、35 项测试和离线安装验证，版本、帮助、许可证与 Skill 比对通过。
- 真实托管环境结果见 PR 检查。未触发发布或桌面套件，改动只涉及 CI 和说明。
