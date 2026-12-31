"""Limite do corpo aplicado durante a leitura, sem confiar no Content-Length."""

from starlette.exceptions import HTTPException
from starlette.requests import Request

from app.core.errors import HTTP_ERRORS, error_response

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_JSON_BYTES = 64 * 1024
UPLOAD_PATH = "/api/v1/documents"


class BodyLimit:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        upload = scope["method"] == "POST" and scope["path"] == UPLOAD_PATH
        # folga para o envelope multipart
        limit = MAX_FILE_BYTES + 64 * 1024 if upload else MAX_JSON_BYTES
        request = Request(scope)
        declared = request.headers.get("content-length", "")
        if declared.isdigit() and int(declared) > limit:
            return await error_response(request, 413, *HTTP_ERRORS[413])(scope, receive, send)

        received = 0

        async def limited_receive():
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > limit:
                raise HTTPException(413)
            return message

        return await self.app(scope, limited_receive, send)
