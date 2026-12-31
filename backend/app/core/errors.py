import logging
import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

logger = logging.getLogger("nexus")

HTTP_ERRORS = {
    404: ("NOT_FOUND", "Recurso não encontrado."),
    405: ("METHOD_NOT_ALLOWED", "Método não permitido."),
    413: ("FILE_TOO_LARGE", "O arquivo excede 10 MB."),
}


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str, retry_after: int | None = None):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message
        self.retry_after = retry_after


def not_found() -> AppError:
    """A mesma resposta para recurso ausente e alheio."""
    return AppError(404, "NOT_FOUND", "Recurso não encontrado.")


def error_response(request: Request, status: int, code: str, message: str) -> JSONResponse:
    body = {"code": code, "message": message, "request_id": request.state.request_id}
    return JSONResponse({"error": body}, status_code=status)


def install_error_handling(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error(request: Request, exc: AppError):
        response = error_response(request, exc.status, exc.code, exc.message)
        if exc.retry_after:
            response.headers["Retry-After"] = str(exc.retry_after)
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        return error_response(request, 422, "VALIDATION_ERROR", "Dados inválidos.")

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        code, message = HTTP_ERRORS.get(exc.status_code, ("HTTP_ERROR", "Requisição inválida."))
        return error_response(request, exc.status_code, code, message)


def install_request_id(app: FastAPI) -> None:
    """Deve ser o último middleware adicionado, para ficar por fora dos demais."""

    @app.middleware("http")
    async def request_id(request: Request, call_next):
        request.state.request_id = uuid.uuid4().hex[:12]
        try:
            response = await call_next(request)
        except Exception:
            logger.exception("erro não tratado request_id=%s", request.state.request_id)
            response = error_response(request, 500, "INTERNAL_ERROR", "Erro interno.")
        response.headers["X-Request-ID"] = request.state.request_id
        return response
