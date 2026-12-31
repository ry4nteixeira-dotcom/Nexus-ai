"""Uma citação só vale se o trecho existir de verdade na fonte que o modelo recebeu."""

import re
import unicodedata
from dataclasses import dataclass

MIN_QUOTE = 15
_MARKER = re.compile(r"\[\s*S\d+(?:\s*(?:[,;]|\be\b)\s*S\d+)*\s*\]")
_QUOTES = "\"'“”‘’«» \n\t"


@dataclass(frozen=True)
class Citation:
    source_id: str
    position: int
    excerpt: str


@dataclass(frozen=True)
class Cited:
    content: str
    citations: list[Citation]


def _normalize(text: str) -> tuple[str, list[int]]:
    """Ignora caixa e espaços; guarda de onde veio cada caractere."""
    out: list[str] = []
    origin: list[int] = []
    for index, char in enumerate(text):
        for piece in unicodedata.normalize("NFKC", char).casefold():
            if piece.isspace():
                if not out or out[-1] == " ":
                    continue
                piece = " "
            out.append(piece)
            origin.append(index)
    return "".join(out), origin


def _find(quote: str, content: str) -> str | None:
    """Devolve o trecho como está no documento, ou None."""
    wanted, _ = _normalize(unicodedata.normalize("NFKC", quote).strip(_QUOTES))
    wanted = wanted.strip()
    if len(wanted) < MIN_QUOTE:
        return None
    haystack, origin = _normalize(content)
    start = haystack.find(wanted)
    if start < 0:
        return None
    return content[origin[start] : origin[start + len(wanted) - 1] + 1]


def apply_citations(answer: str, citations: list, sources: dict[str, str]) -> Cited | None:
    """Sem nenhuma citação válida, devolve None: a resposta não pode ser mostrada."""
    valid: dict[str, str] = {}
    for item in citations:
        if not isinstance(item, dict):
            continue
        source_id, quote = item.get("source_id"), item.get("quote")
        if not isinstance(source_id, str) or not isinstance(quote, str):
            continue
        if source_id in sources and source_id not in valid:
            excerpt = _find(quote, sources[source_id])
            if excerpt:
                valid[source_id] = excerpt
    # números que o modelo digitou se confundiriam com os nossos
    answer = re.sub(r"\[\d+\]", "", answer)
    if not valid or not re.search(r"\w", _MARKER.sub("", answer)):
        return None  # sem citação ou sem texto além dos marcadores

    numbers: dict[str, int] = {}

    def number(source_id: str) -> int:
        return numbers.setdefault(source_id, len(numbers) + 1)

    def replace(match: re.Match) -> str:
        ids = re.findall(r"S\d+", match.group())
        return "".join(f"[{number(i)}]" for i in dict.fromkeys(ids) if i in valid)

    content = _MARKER.sub(replace, answer)
    content = re.sub(r"[ \t]+([.,;:!?])", r"\1", re.sub(r"[ \t]{2,}", " ", content)).strip()
    unmarked = [i for i in valid if i not in numbers]
    if unmarked:
        content = f"{content} " + "".join(f"[{number(i)}]" for i in unmarked)
    ordered = sorted(numbers, key=numbers.get)
    return Cited(content.strip(), [Citation(i, numbers[i], valid[i]) for i in ordered])
