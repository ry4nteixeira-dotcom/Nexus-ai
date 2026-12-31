"""Limite de tentativas em memória. Basta para uma instância; reinicia com o processo."""

import ipaddress
import threading
import time

from app.core.errors import AppError


def client_network(ip: str) -> str:
    """Em IPv6 cada cliente recebe uma rede /64 inteira: o limite vale para ela."""
    if ":" not in ip:
        return ip
    try:
        return str(ipaddress.ip_network(f"{ip}/64", strict=False))
    except ValueError:
        return ip


class RateLimiter:
    def __init__(self, clock=time.monotonic):
        self._clock = clock
        self._lock = threading.Lock()
        self._hits: dict[tuple, tuple[float, list[float]]] = {}

    def hit(self, key: tuple, limit: int, window: int) -> None:
        now = self._clock()
        with self._lock:
            if len(self._hits) > 10_000:  # quem troca de chave sem parar não enche a memória
                self._hits = {k: v for k, v in self._hits.items() if v[1] and v[1][-1] > now - v[0]}
            recent = [t for t in self._hits.get(key, (window, []))[1] if t > now - window]
            if len(recent) >= limit:
                raise AppError(
                    429,
                    "RATE_LIMITED",
                    "Muitas tentativas. Aguarde alguns minutos.",
                    retry_after=int(recent[0] + window - now) + 1,
                )
            self._hits[key] = (window, [*recent, now])

    def reset(self, key: tuple) -> None:
        with self._lock:
            self._hits.pop(key, None)
