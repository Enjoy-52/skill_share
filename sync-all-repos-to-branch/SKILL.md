---
name: sync-all-repos-to-branch
description: >-
  Detect all git repositories (monorepo, submodules, nested repos) in the workspace,
  ensure each is on a target branch and updated to the latest remote tip. Use when the
  user asks to sync/check/update all repos to a branch (e.g. dev/main), says
  「切换到某分支再更新到最新」, 「所有仓库是否最新」, or invokes sync-all-repos-to-branch.
---

# Sync All Repos To Branch

## 核心任务（按用户表述执行）

检测当前所有的仓库是否已经更新到[分支名称]的最新版本？不是[分支名称]的，请切换到[分支名称]再更新到最新版本。

- `[分支名称]` 由用户指定；未指定时默认 `dev`，并在开始前向用户确认一次。
- 范围：工作区内所有可识别的 git 仓库（根仓、submodule、嵌套独立仓），跳过 `node_modules`、`target`、`.m2` 等无关目录。

## 执行流程

### 1. 发现仓库

1. 读工作区 `.gitmodules` / 子目录 `.gitmodules`，列出 submodule 路径与 `branch`。
2. 扫描含 `.git`（目录或 `gitdir:` 文件）的工作树。
3. 去重后得到仓库清单；对每个仓记录：路径、当前分支/`HEAD`、upstream、是否 dirty、短 SHA。

### 2. 修复损坏的 submodule 指针（仅在需要时）

若出现 `fatal: not a git repository: .../.git/modules/...` 或 `cannot chdir to ... worktree`：

1. 将工作树 `.git` 文件中的 `gitdir:` 指到实际存在的 modules 目录（通常在 monorepo 的 `.git/modules/...`）。
2. 直接编辑对应 module 的 `config`，把 `core.worktree` 写成该工作树的**绝对路径**（相对路径在目录搬迁后易失效）。
3. 用 `git rev-parse --is-inside-work-tree` 验证后再继续；不要在未修复时强行 `submodule update`。

操作 git 时默认加：`-c submodule.recurse=false`，避免嵌套损坏仓阻断顶层命令。

### 3. 切换并更新到目标分支

对每个仓库依次：

```text
git fetch origin
# 确认 origin/<分支> 存在；不存在则在汇总中标记 NO_REMOTE_BRANCH 并跳过
git checkout -B <分支> origin/<分支>
git pull --ff-only origin <分支>
```

**本地未提交改动：**

- 优先尝试普通 `checkout` / `pull --ff-only`。
- 若因本地修改无法切换：向用户说明受影响文件；用户明确要求「强制对齐远程」时再用 `checkout -f -B <分支> origin/<分支>`，并在结果中标注「已丢弃本地未提交改动」。
- 禁止在未告知用户的情况下静默 `-f` 覆盖。

**已在目标分支且与 `origin/<分支>` 同 SHA：** 标记已是最新，不再无意义操作。

### 4. 嵌套仓

顶层更新后，对仍独立存在、且有 `origin/<分支>` 的嵌套仓（如 springboot 下 middleware/service/starter）重复第 3 步。不必强求扫尽所有深层 api/biz 小仓，除非用户要求「含全部嵌套」。

### 5. 输出汇总

用表格汇报，字段建议：

| 仓库路径 | 原分支/状态 | 现分支 | 本地 SHA | 远程 SHA | 结果 |
|----------|-------------|--------|----------|----------|------|
| ... | detached / other | `<分支>` | abc1234 | abc1234 | 已最新 / 已切换并更新 / 强制对齐 / 跳过(原因) |

开头用 1～2 句总结：是否全部对齐、强制覆盖了哪些仓。

## 触发示例

- 「所有仓库都更新到 dev 最新了吗？不是的切过去再拉」
- 「sync-all-repos-to-branch main」
- 「检测当前所有的仓库是否已经更新到 release 的最新版本…」

## 约束

- 不修改 git global config；不 `push`；不做 `rebase -i`。
- 不提交用户未要求的 commit。
- 网络/鉴权失败时记录失败仓并继续处理其余仓，最后一并列出。
