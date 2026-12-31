import hashlib
import secrets
import threading
from functools import lru_cache

from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

# Mínimo da OWASP. O padrão da biblioteca (64 MiB) pesa demais numa instância de 512 MB.
_hasher = PasswordHash((Argon2Hasher(memory_cost=19456, time_cost=2, parallelism=1),))
_slots = threading.BoundedSemaphore(2)


def hash_password(password: str) -> str:
    with _slots:
        return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    with _slots:
        return _hasher.verify(password, password_hash)


@lru_cache(maxsize=1)
def dummy_hash() -> str:
    """Para gastar o mesmo tempo quando o e-mail não existe."""
    return hash_password(secrets.token_urlsafe(16))


def new_token() -> str:
    return secrets.token_urlsafe(32)


def token_hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()
