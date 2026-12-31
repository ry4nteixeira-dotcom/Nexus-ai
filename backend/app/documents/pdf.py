"""Toda leitura de PDF passa por aqui e acontece em outro processo (ver pdf_child)."""

import json
import os
import subprocess
import sys
import threading

from app.core.errors import AppError
from app.documents import pdf_child
from app.documents.pdf_child import MAX_PAGES

# Um de cada vez: dois processos de leitura somados ao servidor passariam de 512 MB.
_ONE_AT_A_TIME = threading.Lock()
COUNT_SECONDS = 30
TEXT_SECONDS = 120


def _child_env() -> dict[str, str]:
    """O processo que abre arquivos de estranhos não herda as chaves do servidor."""
    return {name: os.environ[name] for name in ("SYSTEMROOT",) if name in os.environ}


class TooComplex(Exception):
    """O processo de leitura estourou a memória ou o tempo."""


class TooMuchText(Exception):
    pass


def _read(mode: str, data: bytes, seconds: int) -> dict:
    if not _ONE_AT_A_TIME.acquire(timeout=seconds):
        raise AppError(503, "SERVER_BUSY", "Servidor ocupado. Tente de novo em instantes.", 30)
    try:
        done = subprocess.run(
            [sys.executable, "-I", pdf_child.__file__, mode],  # caminho: não depende do cwd
            input=data,
            capture_output=True,
            timeout=seconds,
            env=_child_env(),
        )
    except subprocess.TimeoutExpired as error:
        raise TooComplex from error
    finally:
        _ONE_AT_A_TIME.release()
    if done.returncode != 0:
        raise TooComplex
    result = json.loads(done.stdout)
    if result.get("error") == "TOO_MUCH_TEXT":
        raise TooMuchText
    return result


def _corrupted() -> AppError:
    return AppError(422, "PDF_CORRUPTED", "Não foi possível abrir este PDF.")


def count_pages(data: bytes) -> int:
    """Abre o arquivo de verdade; extensão e MIME do cliente não bastam."""
    try:
        result = _read("count", data, COUNT_SECONDS)
    except TooComplex as error:
        raise AppError(
            422, "PDF_TOO_COMPLEX", "Este PDF é complexo demais para ser processado."
        ) from error
    if result.get("error") == "PASSWORD":
        raise AppError(422, "PDF_ENCRYPTED", "PDFs protegidos por senha não são aceitos.")
    if "error" in result:
        raise _corrupted()
    if result["pages"] > MAX_PAGES:
        raise AppError(422, "TOO_MANY_PAGES", f"O PDF passa de {MAX_PAGES} páginas.")
    return result["pages"]


def page_texts(data: bytes) -> list[str]:
    result = _read("text", data, TEXT_SECONDS)
    if "error" in result:
        raise _corrupted()
    return result["texts"]
