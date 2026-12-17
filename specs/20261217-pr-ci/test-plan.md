# 验收计划

- A1 运行 `node --test test/ci-matrix.test.mjs`，检查文档、Skill、混合改动及未知路径。对照 PR #3 的真实差异，确认没有 Windows 和 macOS 任务。
- A2 用 PR #4 的代码差异核对主 CI 和参考工作流，前者仅 Linux 和 Windows，后者仅 macOS。用 actionlint 验证工作流引用及表达式。在草稿 PR 中确认两个工作流独立结束。
- A3 核对 push、workflow_dispatch、发版调用的任务集合与上传条件，检查 publish 依赖 verify。分别用 Node 22.15.0 和 24 执行 CI 中的依赖安装、格式、打包、测试与临时目录离线安装检查，清理临时安装目录。无需向 npm 发布。
