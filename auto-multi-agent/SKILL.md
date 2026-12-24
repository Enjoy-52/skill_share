---
name: auto-multi-agent
description: >-
  依据分析的任务情况全局自动使用多个智能体执行：先快速研判目标可否按路径/职责切开，
  再并行启动写隔离的 Task 子代理，最后由父代理合并验收。Use when the user says
  依据分析的任务情况全局自动使用多个智能体、自动多智能体、全局多智能体、
  auto-multi-agent、使用多智能体解决问题、多智能体并行，or when a composite
  coding/debug/deploy goal spans ≥2 independent write surfaces. Also apply by
  default on complex multi-module work even if the user does not say「并行」.
---

# Auto Multi-Agent（依据分析 → 自动并行 → 合并）

**Verbatim 能力声明（保持原样）：**

> 依据分析的任务情况全局自动使用多个智能体执行

读完本 Skill 后：**先分析、再决定是否拆分**；可拆则**立即**并行启动，不要只解释流程、不要等用户再说「请并行」。

配套执行细则见：`~/.cursor/skills/parallel-agent-orchestrate/SKILL.md`  
全局 alwaysApply 规则：`~/.cursor/rules/multi-agent-auto-split.mdc`

## 1. 任务分析（parent，≤30 秒思考预算）

对用户目标做一次结构化研判，输出内部「并行计划」（可写 TODO，勿冗长）：

| 维度 | 问题 | 信号 |
|------|------|------|
| 交付面 | 是否 ≥2 个可独立交付结果？ | 前端 + 后端、诊断 + 修复、多端 |
| 写路径 | 能否切开互不 overlapping 的可写目录？ | `admin/**` vs `deploy/**` vs `*.php` |
| 阻塞链 | 是否必须严格 A→B→C？ | 仅串行时不硬拆 |
| 风险 | 密钥/破坏性部署？ | 留给 parent 或独占切片 |
| 规模 | 预估大改/多文件/跨模块？ | 倾向拆 |

**判定：**

- **自动并行**：≥2 独立写面，且无强串行依赖 → 2～4 个 Task，`run_in_background: true`
- **不拆**：单文件热修、纯问答、必须串行依赖、用户明确要求串行
- **混合**：诊断只读切片 + 实现写切片可并行；部署/合并留给 parent

## 2. 推荐切片配方（本会话沉淀）

### 排障 / Pending / 白屏 / 超时

```text
A 后端根因 | 可写: 相关 PHP/API 或只读 | 验证: curl / docker logs
B 前端削峰 | 可写: 对应 Vue/JS | 验证: 不强制 build（parent 统一 build）
C 运行时探活 | 可写: 无（docker/redis/fpm 只读） | 验证: 并发探测数据
父代理: 合并 P0 修复、构建部署、向用户给验收 URL
```

### 功能 / 改版

```text
A API | B 页面/组件 | C 配置或文档（可选）
父代理: 路由接线、契约对齐、统一验证
```

### 部署

部署切片独占 `deploy/**` 或纯 Shell；禁止与业务大改并行争用同一 compose 文件，除非白名单切开。

## 3. 执行协议（必须）

1. **同一 parent 回合**内发出全部 `Task`（真正并行）。
2. 每个子代理 prompt 必须含：仓库绝对路径、一句目标、**可写白名单**、禁止列表、完成定义、验证、回报格式（见 `parallel-agent-orchestrate/reference.md`）。
3. **写路径两两不相交**；共享入口（路由注册、公共 util、compose）由 parent 或单一指定切片改。
4. Parent 可同时做探活/读代码，但勿与子代理写同一文件。
5. 子代理完成后：**路径审计 → 补洞 → 统一验证 → 简体中文汇报**。
6. 失败只重跑失败切片，勿整波重开。

## 4. 用户汇报模板

```markdown
## 多智能体结果
- 分析：为何拆 / 为何不拆
- 分解：A / B / C …
- 并行：均已结束 | 失败项：…
- 合并：冲突处理；验证结果
- 交付：…
```

若提及子代理，用 `[名称](agentId)` 链接，勿用「worker/subagent」泛称。

## 5. 与其它 Skill

| 场景 | 用谁 |
|------|------|
| 自动是否拆分 + 启动 | **本 Skill（auto-multi-agent）** |
| 分解/隔离/合并细则 | `parallel-agent-orchestrate` |
| 定时续跑同一目标 | `auto-rd-loop` |
| 单仓结构分析 | `project-analysis` |

## Anti-patterns

- 能拆却单线程硬扛跨前后端大改
- 两代理同改一个 `App.vue` / 同一控制器
- 把用户原话整包丢给一个子代理后只做转发
- 并行后不合并、不验证就宣称完成
- 在 Task prompt 中粘贴密钥明文
