# Auto Multi-Agent · 分析清单与示例

## 快速分析清单（parent 自检）

- [ ] 目标是否跨 ≥2 模块/端/层？
- [ ] 是否能列出互不重叠的可写路径？
- [ ] 是否存在必须串行的产物依赖？
- [ ] 部署/密钥是否应留给 parent？
- [ ] 切片数是否在 2～4？

全部「可并行」勾选 → 立即 Task；否则串行或单代理。

## 示例：概况页 getUpgradeInfo Pending

| 切片 | 目标 | 可写 |
|------|------|------|
| A | PHP 外呼超时与缓存 | `**/AdminUser.php`、必要时 `common.php` |
| B | 前端单飞 + Abort | `**/layout.vue`、`**/routes.js`、`**/system.js` |
| C | 容器 curl / FPM 只读探活 | 无 |
| Parent | 合并、去掉鉴权热路径挂起、`npm build` + deploy | 全局 |

## 示例：不该拆

- 「把这段函数改名」
- 「这段报错是什么意思」
- 「只改 `Dockerfile` 一行端口」

## 与规则文件关系

`~/.cursor/rules/multi-agent-auto-split.mdc`（alwaysApply）要求默认拆分；  
本 Skill 提供**如何分析与如何执行**；  
`parallel-agent-orchestrate` 提供 prompt 模板与合并检查清单。
