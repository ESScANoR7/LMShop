import asyncio
from typing import Dict, Set, Any, Optional
from fastapi import WebSocket


class TicketWebSocketManager:
    """
    Менеджер WebSocket-з'єднань для миттєвого веб-чату тікетів (сайт ↔ адмінка ↔ Telegram).
    Підтримує потокобезпечну розсилку із синхронних ендпоінтів і фонових потоків Telegram webhook.
    """

    def __init__(self):
        self.active_connections: Dict[int, Set[WebSocket]] = {}
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    def set_event_loop(self, loop: asyncio.AbstractEventLoop):
        self._loop = loop

    async def connect(self, order_id: int, websocket: WebSocket):
        await websocket.accept()
        if order_id not in self.active_connections:
            self.active_connections[order_id] = set()
        self.active_connections[order_id].add(websocket)

    def disconnect(self, order_id: int, websocket: WebSocket):
        conns = self.active_connections.get(order_id)
        if not conns:
            return
        conns.discard(websocket)
        if not conns:
            self.active_connections.pop(order_id, None)

    async def broadcast(self, order_id: int, payload: Dict[str, Any]):
        conns = list(self.active_connections.get(order_id, ()))
        if not conns:
            return
        dead = []
        for ws in conns:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(order_id, ws)

    def broadcast_from_sync(self, order_id: int, payload: Dict[str, Any]):
        """Безпечний виклик розсилки із синхронного коду (FastAPI def / TG webhook thread)."""
        if order_id not in self.active_connections:
            return
        loop = self._loop
        if not loop or loop.is_closed():
            return
        try:
            asyncio.run_coroutine_threadsafe(self.broadcast(order_id, payload), loop)
        except Exception:
            pass


ticket_ws_manager = TicketWebSocketManager()
