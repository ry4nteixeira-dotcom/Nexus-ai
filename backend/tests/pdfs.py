"""PDFs pequenos gerados na hora para os testes."""

import io

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas


def make_pdf(*pages: str, password: str | None = None) -> bytes:
    """Cada argumento é o texto de uma página; linhas separadas por \\n."""
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4, invariant=True, encrypt=password)
    for text in pages or ("Contrato de teste",):
        y = 800
        for line in text.split("\n"):
            pdf.drawString(50, y, line)
            y -= 16
        pdf.showPage()
    pdf.save()
    return buffer.getvalue()
