"""Entrega os arquivos do armazenamento local. Só existe em desenvolvimento."""

from fastapi import APIRouter, Request, Response

from app.core.errors import not_found

router = APIRouter()


@router.get("/dev-storage", include_in_schema=False)
def download(request: Request, key: str = "", exp: str = "", sig: str = "") -> Response:
    storage = request.app.state.storage
    if not storage.verify(key, exp, sig):
        raise not_found()
    try:
        data = storage.get(key)
    except (OSError, ValueError) as error:
        raise not_found() from error
    return Response(data, media_type="application/pdf")
