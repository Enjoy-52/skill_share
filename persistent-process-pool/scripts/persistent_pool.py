"""
常驻 ProcessPoolExecutor 模板（Windows spawn 友好）。

用法：
  1. 复制本文件到项目，改写 `_init_worker` / `_worker_task`
  2. 主循环：pool = ensure_pool(n, method); run_parallel_tasks(tasks, executor=pool)
  3. 退出：shutdown_pool()（atexit 也会关）

注意：子进程函数必须定义在本模块顶层（可 pickle）；不要用闭包或运行时 configure。
"""

from __future__ import annotations

import atexit
import logging
import os
from concurrent.futures import ProcessPoolExecutor, as_completed

log = logging.getLogger(__name__)

_POOL: ProcessPoolExecutor | None = None
_POOL_KEY: tuple[int, str] | None = None


def _init_worker(method: str) -> None:
    """子进程启动时调用一次：在此加载模型 / 预热引擎。"""
    # 示例：
    # if method in {"lama", "auto"}:
    #     from myapp.engine import ensure_engine
    #     ensure_engine()
    return None


def _worker_task(payload: dict) -> dict:
    """单条任务；payload 必须可 pickle（路径用 str）。"""
    # 示例：
    # src, dst = payload["src"], payload["dst"]
    # ... process ...
    # return {"key": payload["key"], "ok": True}
    return {"key": payload.get("key"), "ok": True}


def default_workers(requested: int = 0) -> int:
    if requested > 0:
        return requested
    cpu = os.cpu_count() or 4
    # 重模型常驻内存时保守取值
    return max(1, min(6, max(2, cpu // 2)))


def ensure_pool(workers: int, method: str = "default") -> ProcessPoolExecutor:
    """获取或创建常驻进程池；workers/method 变化时重建。"""
    global _POOL, _POOL_KEY
    workers = max(1, int(workers))
    key = (workers, method)
    if _POOL is not None and _POOL_KEY == key:
        return _POOL
    shutdown_pool()
    log.info("创建常驻进程池 workers=%d method=%s", workers, method)
    _POOL = ProcessPoolExecutor(
        max_workers=workers,
        initializer=_init_worker,
        initargs=(method,),
    )
    _POOL_KEY = key
    return _POOL


def shutdown_pool() -> None:
    """关闭常驻进程池。"""
    global _POOL, _POOL_KEY
    if _POOL is None:
        return
    log.info("关闭常驻进程池 key=%s", _POOL_KEY)
    try:
        _POOL.shutdown(wait=True, cancel_futures=False)
    except TypeError:
        _POOL.shutdown(wait=True)
    except Exception as exc:
        log.warning("关闭进程池异常: %s", exc)
    _POOL = None
    _POOL_KEY = None


atexit.register(shutdown_pool)


def run_parallel_tasks(
    tasks: list[dict],
    *,
    executor: ProcessPoolExecutor | None = None,
    workers: int = 0,
    method: str = "default",
    timeout: float | None = None,
) -> list[dict]:
    """并行跑 tasks；热路径请传入常驻 executor。"""
    if not tasks:
        return []
    own = executor is None
    pool = executor or ensure_pool(default_workers(workers), method)
    results: list[dict] = []
    try:
        futures = {pool.submit(_worker_task, t): t for t in tasks}
        for fut in as_completed(futures, timeout=timeout):
            try:
                results.append(fut.result())
            except Exception as exc:
                payload = futures[fut]
                results.append(
                    {
                        "key": payload.get("key"),
                        "ok": False,
                        "error": str(exc),
                    }
                )
    finally:
        if own:
            shutdown_pool()
    return results
