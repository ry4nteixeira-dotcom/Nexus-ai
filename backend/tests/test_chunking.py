from app.processing.chunking import chunk_page, clean_text


def test_clean_joins_hyphenated_words_and_keeps_paragraphs():
    raw = "O paga-\r\nmento  é\tmensal.\x00\r\ncontinua aqui.\r\n\r\n\r\nNovo ﬁm."
    assert clean_text(raw) == "O pagamento é mensal. continua aqui.\n\nNovo fim."


def test_pdfium_soft_hyphen_marker_is_removed():
    assert clean_text("respon\ufffe\r\nsabilidade") == "responsabilidade"


def test_short_page_is_one_chunk_and_empty_page_has_none():
    assert chunk_page("Uma frase.") == ["Uma frase."]
    assert chunk_page("") == []


def test_long_page_is_split_with_overlap_and_respects_the_size():
    sentences = [f"Cláusula número {n} trata de um assunto específico." for n in range(120)]
    chunks = chunk_page(" ".join(sentences), size=400, overlap=120)
    assert len(chunks) > 5
    assert all(len(c) <= 400 for c in chunks)
    for sentence in sentences:  # nada se perde
        assert any(sentence in c for c in chunks), sentence
    last_of_first = chunks[0].rsplit(". ", 1)[-1]
    assert last_of_first in chunks[1]  # sobreposição


def test_text_without_punctuation_or_spaces_is_still_cut():
    chunks = chunk_page("x" * 5000, size=400, overlap=60)
    assert all(len(c) <= 400 for c in chunks)
    assert sum(len(c) for c in chunks) >= 5000
