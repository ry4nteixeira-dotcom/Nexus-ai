"""Recusa de senhas comuns. Sem regras de composição."""

from pathlib import Path

from app.core.errors import AppError

_LIST = Path(__file__).with_name("common_passwords.txt")
COMMON = frozenset(_LIST.read_text(encoding="utf-8").splitlines())
SEQUENCES = ("1234567890" * 13, "abcdefghijklmnopqrstuvwxyz" * 5)


def is_common(password: str) -> bool:
    value = password.casefold()
    repeated = any(
        len(value) % size == 0 and value == value[:size] * (len(value) // size)
        for size in range(1, 5)
    )
    sequence = any(value in text or value in text[::-1] for text in SEQUENCES)
    return repeated or sequence or value in COMMON


def refuse_common(password: str) -> None:
    """Só ao criar ou trocar a senha; quem já tem uma continua entrando."""
    if is_common(password):
        raise AppError(422, "WEAK_PASSWORD", "Essa senha é muito comum. Escolha outra.")
