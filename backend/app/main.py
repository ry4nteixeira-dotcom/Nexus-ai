import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.auth.router import router as auth_router
from app.chat.router import router as chat_router
from app.core.body_limit import BodyLimit
from app.core.config import Settings
from app.core.db import check_role, make_engine, session_factory
from app.core.errors import install_error_handling, install_request_id
from app.core.gate import Gate
from app.core.proxy import install_origin_check, install_proxy_guard
from app.core.ratelimit import RateLimiter
from app.dashboard.router import router as dashboard_router
from app.documents.dev_storage import router as dev_storage_router
from app.documents.router import router as documents_router
from app.processing.worker import Worker
from app.providers.embeddings import make_embeddings
from app.providers.llm import make_llm
from app.providers.storage import LocalStorage, make_storage


def _require_restricted_role(engine, env: str) -> None:
    """Em produção, não sobe com um papel que ignore o RLS."""
    logger = logging.getLogger("nexus")
    try:
        restricted = check_role(engine)
    except Exception as error:
        logger.warning("não foi possível conferir o papel do banco: %s", type(error).__name__)
        return
    if restricted:
        logger.warning("banco: papel restrito, RLS em vigor")
        return
    problem = "banco: o papel conectado IGNORA o RLS (ver scripts/create_app_role.sql)"
    if env != "development":
        raise RuntimeError(problem)
    logger.warning(problem)


@asynccontextmanager
async def lifespan(app: FastAPI):
    state = app.state
    if state.engine:
        _require_restricted_role(state.engine, state.settings.env)
    ready = state.sessions and state.storage and state.embeddings
    if not (state.settings.run_worker and ready):
        yield
        return
    stop = threading.Event()
    worker = Worker(state.sessions, state.storage, state.embeddings)
    thread = threading.Thread(target=worker.run, args=(state.wake, stop), daemon=True)
    thread.start()
    yield
    stop.set()
    state.wake.set()
    thread.join(timeout=5)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    dev = settings.env == "development"
    app = FastAPI(
        title="NEXUS AI",
        lifespan=lifespan,
        docs_url="/api/v1/docs" if dev else None,
        redoc_url=None,
        # Um redirect exporia o host do backend e sairia da origem única.
        redirect_slashes=False,
        openapi_url="/api/v1/openapi.json" if dev else None,
    )
    app.state.settings = settings
    app.state.engine = make_engine(settings.database_url) if settings.database_url else None
    app.state.sessions = session_factory(app.state.engine) if app.state.engine else None
    app.state.limiter = RateLimiter()
    app.state.storage = make_storage(settings)
    app.state.embeddings = make_embeddings(settings)
    app.state.llm = make_llm(settings)
    app.state.wake = threading.Event()  # acorda o worker sem consultar o banco

    install_error_handling(app)
    # O último middleware adicionado é o primeiro a ver o pedido.
    app.add_middleware(BodyLimit)
    app.add_middleware(Gate)
    install_origin_check(app, settings)
    install_proxy_guard(app, settings)
    install_request_id(app)

    @app.get("/api/v1/health")
    async def health():  # responde mesmo com todas as threads ocupadas
        return {"status": "ok"}

    app.include_router(auth_router, prefix="/api/v1")
    app.include_router(documents_router, prefix="/api/v1")
    app.include_router(chat_router, prefix="/api/v1")
    app.include_router(dashboard_router, prefix="/api/v1")
    if isinstance(app.state.storage, LocalStorage):
        app.include_router(dev_storage_router, prefix="/api/v1")
    return app
