# Worktrees and pull requests

Use one branch and one worktree per independently reviewable change. Continue an existing task in its own worktree. Start independent work from the latest target branch. Base a branch on an earlier feature only when required, and document the dependency and merge order in the PR.

## Create and verify a worktree

Adjust the example path if your environment provides a worktree root.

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

Record the baseline SHA. Install dependencies, build, and keep evidence separately for each worktree. Isolate temporary directories and desktop sessions as well. If a branch name already exists, inspect its worktree and avoid forcing another checkout. Preserve unrelated changes.

## Verify and submit

1. Run the relevant [verification checks](verification.md) against the current worktree's build. Review `git status --short`, `git diff`, and new files. Stage only files for this task. Run `git diff --cached --check` and `git diff --cached`.
2. Commit within the authorized scope. Before pushing, review `git diff --stat origin/main...HEAD` and `git log --oneline origin/main..HEAD`. Substitute the correct target if needed. If the baseline advanced, check the exit status of `git merge-tree --write-tree origin/main HEAD`. Resolve conflicts before verifying again.
3. Once authorized to open a PR, push the task branch with `git push -u origin HEAD`. Check for a PR with the same head in the GitHub plugin or repository UI. Update an existing PR or open a draft by default. Use the [template](../../.github/pull_request_template.md) to describe scope, evidence, and gaps. Verify head, base, and CI.
4. Before merging, repeat the affected checks on the candidate merge result. One option is to check out the target in a temporary detached worktree and run `git merge --no-commit --no-ff <task-branch>` there. After checking the result, abort the test merge in that temporary worktree only. Leave the original worktree intact and never push the test merge.
5. Clean up after merging as authorized. Check that the branch was merged, the worktree is clean, and local evidence has been retained. Run `git worktree remove <path>` from another directory. Preserve any worktree with unsaved changes.
