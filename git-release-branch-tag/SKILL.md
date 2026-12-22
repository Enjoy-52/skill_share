---
name: git-release-branch-tag
description: >-
  Commit and push changes, detect the latest project version, create the next
  incremental release branch and same-named annotated tag, then checkout the
  repository default branch. Use when the user says git-release-branch-tag、
  提交并推送到远程git、创建分支与同名tag、按最近版本递增发布、添加新的版本、切回默认分支,
  or passes one or more [分支名称] such as releases/v0.3.2.
---

# 提交推送 + 递增发布分支/同名 Tag → 切回默认分支

将用户指令打包为固定流程：

> 提交并推送到远程 git，按当前项目最新版本做递增发布（或使用给定分支名），创建同名 tag，切回默认分支

`[分支名称]` 可省略。省略时必须先采集当前仓库最新版本并自动递增。

## 触发

- 用户点名本 Skill：`git-release-branch-tag`
- 或等价表述：提交并推送、创建发布分支与同名 tag、按最近版本递增、添加新的版本、切回默认分支 / `dev`

## 参数：`[分支名称]`

| 情况 | 行为 |
|------|------|
| **未传入分支名称**，或用户说「按最近一次版本 / 添加新的版本 / 递增发布」 | 采集最新版本，自动判断下一个版本名，再执行发布 |
| 传入 1 个 | 使用该名称创建分支 + 同名 annotated tag |
| 传入多个 | **按顺序**对每个名称执行「建分支 + 同名 tag + 推送」 |
| 自动递增失败（仓库无任何可识别版本） | 使用首个版本名 `releases/v0.1.0`，并在汇报中说明依据 |

解析规则：

- 从用户消息中提取形如 `releases/...`、`vX.Y.Z`、或明确写在「创建[…]」「tag:[…]」中的名称
- 多个名称可用空格、逗号、中文顿号分隔
- 同一名称的分支与 tag **必须同名**（不要自动改写用户给出的名称）
- 若分支名与 tag 同名，推送时必须用完整 ref，避免歧义：
  - `refs/heads/<名称>`
  - `refs/tags/<名称>`

## 默认分支

不要写死 `dev`。按以下顺序判定 **默认分支** `DEFAULT`：

1. `git symbolic-ref --short refs/remotes/origin/HEAD`（去掉 `origin/` 前缀）
2. 本地或 `origin` 上依次存在的 `main`、`master`、`dev`
3. 当前分支

后续「提交所在分支」和「发布完成后切回」都使用 `DEFAULT`。

## 采集最新版本并递增

在仓库根执行（只读，不创建分支/tag）：

```bash
python ~/.cursor/skills/git-release-branch-tag/scripts/resolve_next_release.py --fetch
```

Windows 可用：

```bash
python "$USERPROFILE/.cursor/skills/git-release-branch-tag/scripts/resolve_next_release.py" --fetch
```

脚本会输出：

```text
default_branch=dev
latest_name=releases/v0.1.1
latest_version=0.1.1
next_name=releases/v0.1.2
next_version=0.1.2
source=tag
```

采集范围（取最大语义化版本）：

1. 本地 tag、远程 tag
2. 本地/远程分支中的 `releases/vX.Y.Z`、`vX.Y.Z`
3. 最近 30 条提交说明里的版本号，例如 `release: v0.1.1 ...`

递增规则：

- 默认 **patch +1**：`0.1.1` → `0.1.2`
- 若最新名是 `releases/v0.1.1`，下一个保持前缀：`releases/v0.1.2`
- 若最新只有 `X.Y`，下一个补成 `X.Y.1`
- 若计算出的名称已存在，继续 patch +1，直到分支和 tag 都空闲
- 用户显式传入 `[分支名称]` 时，**不要**改写为自动递增结果

把 `latest_name`、`next_name`、`default_branch` 写进最终汇报。

## 执行流程（Agent 必做）

工作目录：当前仓库根（`git rev-parse --show-toplevel`）。

### 0. 判定默认分支与发布名

1. 运行 `resolve_next_release.py --fetch`，记录 `DEFAULT` 与最新版本
2. 若用户给了 `[分支名称]`：使用用户名称
3. 若未给名称：使用脚本给出的 `next_name`
4. 向后续步骤传递最终名称列表；不要在未完成采集前停止

### 1. 提交并推送（在默认分支上）

1. `git status` / `git diff` / `git log -5` 了解变更与提交风格
2. `git checkout "$DEFAULT"`（若不在默认分支）
3. 暂存全部相关变更：`git add -A`（遵守仓库 `.gitignore`）
4. **禁止**提交密钥：`.env`、`*.pem`、`*.key`、真实 `docker-compose.env`、SSL 目录等；若用户点名要提交密钥，警告并跳过
5. 若有可提交变更：按仓库风格写简洁 commit message（heredoc），`git commit`
6. 若工作区干净：跳过 commit，继续后续步骤
7. `git push -u origin HEAD`（或 `origin "$DEFAULT"`）

子模块仓库：先在各子模块默认分支提交并推送，再更新父仓 gitlink。

### 2. 为每个发布名创建分支与同名 tag

推荐直接跑脚本（已包含存在性检查、完整 ref 推送、切回默认分支）：

```bash
# 用户给了名称
bash ~/.cursor/skills/git-release-branch-tag/scripts/create-release-refs.sh NAME [NAME...]

# 未给名称：自动采集最新版本并递增
bash ~/.cursor/skills/git-release-branch-tag/scripts/create-release-refs.sh --auto
```

脚本假定：**当前 tip 已是要打发布的提交**（步骤 1 完成后）。

手工等价步骤（仅当脚本不可用）：

```bash
git branch "NAME" HEAD
git tag -a "NAME" -m "NAME"
git push -u origin "refs/heads/NAME:refs/heads/NAME"
git push origin "refs/tags/NAME"
git checkout "$DEFAULT"
```

### 3. 切回默认分支

```bash
git checkout "$DEFAULT"
git status -sb
```

汇报：默认分支、采集到的最新版本、本次发布名、提交 hash、每个分支/tag 的远程结果、当前分支为默认分支。

## 安全约束

- 不改 `git config`
- 不 `push --force`、不删远程分支/tag（除非用户明确要求）
- 不 `--no-verify`
- 用户显式给出的分支/tag 若已存在：停止并说明，不要覆盖
- 自动递增时若候选名已存在：继续 patch +1，不要 force

## 示例

```text
git-release-branch-tag
```

```text
git-release-branch-tag 按最近的一次版本提交信息，添加新的版本
```

```text
git-release-branch-tag releases/v0.3.3
```

```text
提交并推送到远程git，创建releases/v0.4.0，创建同名tag:releases/v0.4.0，切回默认分支
```

```text
git-release-branch-tag releases/v0.4.0 releases/hotfix-ocr
```
