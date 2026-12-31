"""Limpeza e divisão do texto. Um chunk nunca cruza páginas, para a citação ser exata."""

import re
import unicodedata

CHUNK_CHARS = 1600
OVERLAP_CHARS = 240
_SENTENCE_END = re.compile(r"(?<=[.!?;:])\s+")


def clean_text(raw: str) -> str:
    text = unicodedata.normalize("NFKC", raw).replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub("[\ufffe\x02\xad]\n?", "", text)  # marcas de hifenização do PDF
    text = "".join(c for c in text if c in "\n\t" or unicodedata.category(c)[0] != "C")
    text = re.sub(r"(?<=[a-zà-ÿ])-\n(?=[a-zà-ÿ])", "", text)
    paragraphs = (" ".join(p.split()) for p in re.split(r"\n[ \t]*\n", text))
    return "\n\n".join(p for p in paragraphs if p)


def _units(text: str, size: int) -> list[str]:
    """Parágrafos; os grandes viram frases; frases grandes são cortadas em palavras."""
    units: list[str] = []
    for paragraph in text.split("\n\n"):
        if len(paragraph) <= size:
            units.append(paragraph)
            continue
        for sentence in _SENTENCE_END.split(paragraph):
            while len(sentence) > size:
                cut = sentence.rfind(" ", 0, size)
                cut = cut if cut > 0 else size
                units.append(sentence[:cut])
                sentence = sentence[cut:].strip()
            units.append(sentence)
    return [u for u in units if u]


def _tail(chunk: str, overlap: int) -> str:
    """As últimas frases inteiras do chunk anterior que cabem na sobreposição."""
    tail = ""
    for sentence in reversed(_SENTENCE_END.split(chunk)):
        candidate = f"{sentence} {tail}".strip()
        if len(candidate) > overlap:
            break
        tail = candidate
    return tail


def chunk_page(text: str, size: int = CHUNK_CHARS, overlap: int = OVERLAP_CHARS) -> list[str]:
    chunks: list[str] = []
    current = ""
    for unit in _units(text, size):
        joined = f"{current} {unit}" if current else unit
        if len(joined) <= size:
            current = joined
            continue
        chunks.append(current)
        tail = _tail(current, overlap)
        current = f"{tail} {unit}" if tail and len(tail) + 1 + len(unit) <= size else unit
    if current:
        chunks.append(current)
    return chunks
