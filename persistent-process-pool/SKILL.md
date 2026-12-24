---
name: persistent-process-pool
description: >-
  Implements a long-lived ProcessPoolExecutor for CPU/GPU-heavy batch image or
  ML jobs so workers and models stay warm across ticks. Use when the user asks
  for process/thread pool reuse, persistent workers, avoid respawning per batch,
  LaMa/ONNX warm start, batch image pipelines, or concurrent.futures pool sizing
  on Windows.
---

# Persistent Process Pool（常驻进程池）

批量图片 / 重模型任务用 **跨 tick 常驻 `ProcessPoolExecutor`**，不要每批 `with ProcessPoolExecutor(...)` 新建再销毁。

> 这是 **进程池**（CPU/模型），不是线程池，也不是 Cursor 多 Agent。

## When to apply

- 每批任务都 spawn 子进程、反复加载 LaMa/ONNX/Torch → 变慢或 OOM 抖动
- Loop / tick / 看门狗 周期性拉一批任务
- 用户提到：进程池复用、常驻 worker、warm start、workers/batch 调参

## Core pattern

1. 主进程模块级 `_POOL` + `_POOL_KEY=(workers, method)`
2. `ensure_pool(workers, method)`：key 不变则复用；变则 `shutdown` 再建
3. `initializer` 在子进程预热模型（只做一次）
4. `run_parallel_tasks(..., executor=pool)` 提交本批任务
5. 进程退出：`atexit` + `finally` 调 `shutdown_pool()`

可复制实现：[`scripts/persistent_pool.py`](scripts/persistent_pool.py)

```python
pool = ensure_pool(workers=8, method="lama")
results = run_parallel_tasks(tasks, executor=pool)
# 程序结束
shutdown_pool()
```

## Sizing（经验默认）

| 资源 | 建议 |
|------|------|
| workers | 默认 `min(6, max(2, cpu//2))`；有常驻池可略高 |
| batch | ≈ `workers * 3`～`workers * 4` |
| LaMa/大图 | 8 核 + 大模型：先 **6～8**；出现 `Unable to allocate` / pool terminated → **立刻降** |
| Windows | 用 `ProcessPoolExecutor`；payload 用可 pickle 的 `dict`，路径用 `str` |

**禁止**：在内存吃紧时盲目加到 10+（易整池崩溃）。

## Anti-patterns

- ❌ 每个 tick：`with ProcessPoolExecutor(...) as ex:`（反复加载模型）
- ❌ 把重模型放进线程池抢 GIL（CPU/原生扩展任务用进程池）
- ❌ worker 内每次任务重新 `load_model()`（应在 `initializer`）
- ❌ `workers` 远大于物理核且模型常驻显存/内存

## Checklist（落地时勾）

- [ ] `ensure_pool` / `shutdown_pool` 模块级单例
- [ ] `initializer` 预热模型
- [ ] 调度层传入 `executor=`，不每批新建
- [ ] `atexit.register(shutdown_pool)` + 主入口 `finally`
- [ ] 默认 workers 保守；OOM 先降 workers/batch，再降 `max_side`

## Project reference（MagicImage）

水印 Loop 参考实现：

- `src/tools/WatermarkHandler/src/lib/pool.py` — `ensure_pool` / `shutdown_pool` / `run_parallel_tasks`
- `run_watermark_loop.py` — 启动建池、退出关池；`batch≈workers*4`
- 日志应出现：`创建常驻进程池 workers=...`（仅 key 变化时再打）

详细对照见 [reference.md](reference.md)。
