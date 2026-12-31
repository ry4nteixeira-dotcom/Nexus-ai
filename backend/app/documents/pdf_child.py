"""Interpreta um PDF num processo à parte, com memória limitada.

Um arquivo pequeno pode exigir gigabytes do PDFium. Aqui isso derruba só este processo,
nunca o servidor. Entrada: modo (count ou text) no argumento e o PDF na entrada padrão.
Saída: um JSON na saída padrão.
"""

import json
import sys

MEMORY_BYTES = 256 * 1024 * 1024  # o servidor tem 512 MB no total
MAX_PAGES = 200
MAX_CHARS = 2_000_000  # acima disso passaria de 1.000 chunks
_PASSWORD_ERROR = 4  # FPDF_ERR_PASSWORD


def _limit_memory() -> None:
    try:
        import resource
    except ImportError:  # Windows, só em desenvolvimento
        return
    resource.setrlimit(resource.RLIMIT_DATA, (MEMORY_BYTES, MEMORY_BYTES))


def _run(mode: str, data: bytes) -> dict:
    import pypdfium2 as pdfium

    try:
        document = pdfium.PdfDocument(data)
        pages = len(document)
        if pages == 0:
            return {"error": "CORRUPTED"}
        if mode == "count":
            if pages <= MAX_PAGES:
                document[0].close()
            return {"pages": pages}
        texts, total = [], 0
        for index in range(min(pages, MAX_PAGES)):
            page = document[index]
            textpage = page.get_textpage()
            text = textpage.get_text_range()
            textpage.close()
            page.close()
            total += len(text)
            if total > MAX_CHARS:
                return {"error": "TOO_MUCH_TEXT"}
            texts.append(text)
        return {"texts": texts}
    except pdfium.PdfiumError as error:
        locked = getattr(error, "err_code", None) == _PASSWORD_ERROR
        if locked or "password" in str(error).lower():
            return {"error": "PASSWORD"}
        return {"error": "CORRUPTED"}


if __name__ == "__main__":
    _limit_memory()
    result = _run(sys.argv[1], sys.stdin.buffer.read())
    sys.stdout.write(json.dumps(result))
