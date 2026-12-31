"""PDF pequeno que, sem limite, ocupa centenas de MB ao ser interpretado."""

import zlib


def _pdf(objects: list[bytes]) -> bytes:
    out, offsets = b"%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj" % number + body + b"endobj\n"
    start = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % offset for offset in offsets)
    return out + b"trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % (
        len(objects) + 1, start)


def flate_bomb(megabytes: int = 40) -> bytes:
    """Uma página cujo conteúdo descomprimido é enorme."""
    unit = b"BT /F1 9 Tf 1 0 0 1 9 9 Tm (abcdefgh ijkl) Tj ET\n" * 20_000
    compressor = zlib.compressobj(9)
    parts = [compressor.compress(unit) for _ in range(megabytes * 1_000_000 // len(unit))]
    stream = b"".join(parts) + compressor.flush()
    return _pdf([
        b"<</Type/Catalog/Pages 2 0 R>>",
        b"<</Type/Pages/Kids[3 0 R]/Count 1>>",
        b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R"
        b"/Resources<</Font<</F1 5 0 R>>>>>>",
        b"<</Length %d/Filter/FlateDecode>>stream\n" % len(stream) + stream + b"\nendstream",
        b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ])
