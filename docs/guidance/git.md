# 隔离开发与 PR

一个可独立评审的目标对应一个分支和一个工作区。已有对应分支可在原工作区继续。独立任务从最新目标分支分出，确有依赖时才基于前一个功能分支，并在 PR 中说明依赖和合并顺序。

## 创建与核对

下面用普通 Git 命令示范。托管环境有指定 worktree 根目录时按环境替换示例路径。

```sh
git status --short --branch
git worktree list
git fetch origin
git worktree add --no-track -b codex/example-task ../ascope-example origin/main
cd ../ascope-example
git status --short --branch
git rev-parse HEAD
npm ci
```

记录基线 SHA。每个工作区单独安装依赖、构建和存放证据。临时目录和桌面会话也要隔离。遇到同名分支检查现有工作区，不强行重复检出。保留其他任务的改动。

## 验收和提交

1. 按 [验收矩阵](verification.md) 跑当前目录的构建。核对 `git status --short`、`git diff` 和新文件。只暂存本次文件，执行 `git diff --cached --check` 和 `git diff --cached`。
2. 在授权范围内提交。推送前核对 `git diff --stat origin/main...HEAD`、`git log --oneline origin/main..HEAD`。目标不同则替换基线。基线前进时检查 `git merge-tree --write-tree origin/main HEAD` 的退出状态，冲突先处理再验收。
3. 获准建 PR 后用 `git push -u origin HEAD` 推送任务分支。从 GitHub 插件或仓库界面检查是否已有相同 head，已有 PR 继续更新。新 PR 默认草稿，按模板说明范围、证据和未测项，核对 head、base 和 CI。
4. 合并前在目标与任务分支的候选合并结果上复验受影响路径。可用临时 detached worktree 检出目标，在其中运行 `git merge --no-commit --no-ff <任务分支>`，核对结果后仅在该临时目录取消测试合并。不要改动原工作区或推送测试合并。
5. 合并后按授权清理。先核对分支已合入、工作区干净、本地证据已保留，再从其他目录运行 `git worktree remove <路径>`。有未保存内容时保留现场，避免强制删除。
