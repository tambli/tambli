import asyncio
from typing import Callable, Any, Dict
from loguru import logger

class BackgroundTaskManager:
    """
    Gerenciador simples de tarefas assíncronas em segundo plano com retries e logs,
    compatível com BullMQ, Inngest ou asyncio.
    """

    @staticmethod
    async def dispatch_task(task_name: str, coro_fn: Callable[..., Any], *args, max_retries: int = 3, **kwargs):
        for attempt in range(1, max_retries + 1):
            try:
                logger.info(f"[Task Worker] Executando '{task_name}' (Tentativa {attempt}/{max_retries})")
                return await coro_fn(*args, **kwargs)
            except Exception as e:
                logger.error(f"[Task Worker] Erro em '{task_name}': {e}")
                if attempt == max_retries:
                    raise
                await asyncio.sleep(2 ** attempt)

task_manager = BackgroundTaskManager()
