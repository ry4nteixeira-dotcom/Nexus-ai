import hmac

from fastapi import FastAPI, Request

from app.core.config import Settings
from app.core.errors import error_response

PUBLIC_PATHS = {"/api/v1/health"}


def install_proxy_guard(app: FastAPI, settings: Settings) -> None:
    expected = settings.proxy_secret.encode()

    @app.middleware("http")
    async def proxy_guard(request: Request, call_next):
        sent = request.headers.get("x-proxy-secret", "").encode("latin-1")
        trusted = bool(expected) and hmac.compare_digest(sent, expected)
        if not trusted and settings.env != "development" and request.url.path not in PUBLIC_PATHS:
            return error_response(request, 403, "FORBIDDEN_ORIGIN", "Origem não autorizada.")
        forwarded = request.headers.get("x-client-ip") if trusted else None
        peer = request.client.host if request.client else ""
        request.state.client_ip = forwarded or peer
        return await call_next(request)
