"""Limita pedidos simultâneos para o conjunto de conexões do banco não se esgotar.

Quem passa do limite espera sem ocupar thread nem conexão. Sem isto, algumas dezenas de
pedidos ao mesmo tempo travavam a API inteira.
"""

import asyncio

from app.core.body_limit import MAX_JSON_BYTES

CHAT_SLOTS = 6  # seguram a vaga durante a chamada à IA, mas quase nunca uma conexão
OTHER_SLOTS = 10


class Gate:
    def __init__(self, app):
        self.app = app
        self._loop = None

    def _slot(self, chat: bool) -> asyncio.Semaphore:
        loop = asyncio.get_running_loop()
        if loop is not self._loop:  # um semáforo pertence a um laço de eventos
            self._loop = loop
            self._chat = asyncio.Semaphore(CHAT_SLOTS)
            self._other = asyncio.Semaphore(OTHER_SLOTS)
        return self._chat if chat else self._other

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        upload = path == "/api/v1/documents" and scope.get("method") == "POST"
        if scope["type"] != "http" or upload or path == "/api/v1/health":
            return await self.app(scope, receive, send)

        # lê o corpo (pequeno) antes de ocupar a vaga: um cliente lento não a segura
        buffered, size, more = [], 0, True
        while more and size <= MAX_JSON_BYTES:
            message = await receive()
            buffered.append(message)
            size += len(message.get("body", b""))
            more = message["type"] == "http.request" and message.get("more_body", False)

        async def replay():
            return buffered.pop(0) if buffered else await receive()

        chat = path.endswith("/messages") and scope["method"] == "POST"
        async with self._slot(chat):
            await self.app(scope, replay, send)
