# Persistent Process Pool — Reference

## MagicImage 对照

| 概念 | 文件 |
|------|------|
| 常驻池 | `src/tools/WatermarkHandler/src/lib/pool.py` |
| Loop 建池/关池 | `run_watermark_loop.py` |
| 调度传入 executor | `lib/scheduler.py` → `run_one_tick(..., executor=)` |

关键点：

1. 旧：`run_parallel_tasks` 内每批 `with ProcessPoolExecutor(...)` → 每 tick 重载 LaMa。
2. 新：主进程 `ensure_pool`；tick 只 `submit`；退出 `shutdown_pool`。
3. `initializer=_init_worker` 在子进程预热 `_ensure_engine()`。
4. `batch ≈ workers * 4`；workers 默认保守（LaMa 占内存）。
5. workers=10 曾 OOM（`Unable to allocate` / pool terminated）→ 建议回落到 6～8。

## 接入新项目的最小步骤

1. 复制 `scripts/persistent_pool.py`，改 `_init_worker` / `_worker_task`。
2. 长期运行入口启动时：`pool = ensure_pool(workers, method)`。
3. 每个 batch/tick：`run_parallel_tasks(batch, executor=pool)`。
4. `try/finally` + `atexit` 保证 `shutdown_pool()`。
5. 先小 workers 压测内存，再缓增。

## 线程池何时用

- I/O 等待（读盘/HTTP）→ `ThreadPoolExecutor` 即可。
- 重 CPU / 原生扩展 / 大模型推理 → 本 Skill 的 **进程池**。
