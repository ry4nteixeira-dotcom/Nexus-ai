import unicodedata

from app.rag.citations import apply_citations

SOURCES = {
    "S1": "A CONTRATADA obriga-se a entregar  relatórios mensais de atividades.",
    "S2": "O pagamento será efetuado em até 30 dias após a emissão da nota fiscal.",
}


def cite(source_id, quote):
    return {"source_id": source_id, "quote": quote}


def test_valid_citations_are_numbered_in_order_of_appearance():
    result = apply_citations(
        "Paga-se em 30 dias [S2]. Há relatórios [S1][S2].",
        [cite("S1", "entregar relatórios mensais"), cite("S2", "em até 30 dias após")],
        SOURCES,
    )
    assert result.content == "Paga-se em 30 dias [1]. Há relatórios [2][1]."
    assert [(c.source_id, c.position) for c in result.citations] == [("S2", 1), ("S1", 2)]


def test_excerpt_is_copied_from_the_document_not_from_the_model():
    result = apply_citations(
        "x [S1]", [cite("S1", "  “a contratada OBRIGA-SE a entregar relatórios” ")], SOURCES
    )
    assert result.citations[0].excerpt == "A CONTRATADA obriga-se a entregar  relatórios"


def test_decomposed_accents_still_match():
    quote = unicodedata.normalize("NFD", "relatórios mensais de atividades")
    assert apply_citations("x [S1]", [cite("S1", quote)], SOURCES) is not None


def test_invented_quote_unknown_source_and_short_quote_are_dropped():
    result = apply_citations(
        "Verdade [S2]. Invenção [S1]. Outra [S9].",
        [
            cite("S2", "em até 30 dias após a emissão"),
            cite("S1", "multa de cinquenta por cento"),
            cite("S9", "em até 30 dias após a emissão"),
        ],
        SOURCES,
    )
    assert result.content == "Verdade [1]. Invenção. Outra."
    assert len(result.citations) == 1
    assert apply_citations("x [S1]", [cite("S1", "mensais")], SOURCES) is None


def test_quote_from_another_source_does_not_count():
    assert apply_citations("x [S1]", [cite("S1", "em até 30 dias após")], SOURCES) is None


def test_grouped_markers_and_numbers_typed_by_the_model():
    result = apply_citations(
        "Item [7] confirmado [S1, S2].",
        [cite("S1", "relatórios mensais de atividades"), cite("S2", "em até 30 dias após")],
        SOURCES,
    )
    assert result.content == "Item confirmado [1][2]."


def test_valid_citation_without_marker_is_appended():
    result = apply_citations("Há relatórios.", [cite("S1", "relatórios mensais de")], SOURCES)
    assert result.content == "Há relatórios. [1]"


def test_garbage_shapes_are_ignored():
    assert apply_citations("x", [None, "y", {"source_id": 1}, {}], SOURCES) is None


def test_markers_grouped_with_e_are_renumbered():
    result = apply_citations(
        "Vale o prazo [S1 e S2].",
        [cite("S1", "entregar relatórios mensais"), cite("S2", "em até 30 dias após")],
        SOURCES,
    )
    assert result.content == "Vale o prazo [1][2]."


def test_answer_made_only_of_markers_is_refused():
    assert apply_citations(" [S2] ", [cite("S2", "em até 30 dias após")], SOURCES) is None
