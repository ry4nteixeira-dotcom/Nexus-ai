"""Toda chamada ao PDFium passa por aqui: a biblioteca não é thread-safe."""

import threading
from collections.abc import Iterator
from contextlib import contextmanager

import pypdfium2 as pdfium

from app.core.errors import AppError

PDFIUM_LOCK = threading.Lock()
MAX_PAGES = 200
_PASSWORD_ERROR = 4  # FPDF_ERR_PASSWORD


def _corrupted() -> AppError:
    return AppError(422, "PDF_CORRUPTED", "Não foi possível abrir este PDF.")


@contextmanager
def _open(data: bytes):
    with PDFIUM_LOCK:
        document = pdfium.PdfDocument(data)
    try:
        yield document
    finally:
        with PDFIUM_LOCK:
            document.close()


def count_pages(data: bytes) -> int:
    """Abre o arquivo de verdade; extensão e MIME do cliente não bastam."""
    try:
        with _open(data) as document:
            with PDFIUM_LOCK:
                pages = len(document)
                if pages:
                    document[0].close()
    except pdfium.PdfiumError as error:
        if getattr(error, "err_code", None) == _PASSWORD_ERROR or "password" in str(error).lower():
            raise AppError(
                422, "PDF_ENCRYPTED", "PDFs protegidos por senha não são aceitos."
            ) from error
        raise _corrupted() from error
    if pages == 0:
        raise _corrupted()
    if pages > MAX_PAGES:
        raise AppError(422, "TOO_MANY_PAGES", f"O PDF passa de {MAX_PAGES} páginas.")
    return pages


def iter_page_texts(data: bytes) -> Iterator[str]:
    """Uma página por vez, para limitar a memória."""
    with _open(data) as document:
        for index in range(len(document)):
            with PDFIUM_LOCK:
                page = document[index]
                textpage = page.get_textpage()
                text = textpage.get_text_range()
                textpage.close()
                page.close()
            yield text
