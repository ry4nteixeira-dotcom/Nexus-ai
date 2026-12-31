from fastapi import FastAPI

from app.core.config import Settings
from app.core.errors import install_error_handling, install_request_id
from app.core.proxy import install_proxy_guard


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    dev = settings.env == "development"
    app = FastAPI(
        title="NEXUS AI",
        docs_url="/api/v1/docs" if dev else None,
        redoc_url=None,
        # Um redirect exporia o host do backend e sairia da origem única.
        redirect_slashes=False,
        openapi_url="/api/v1/openapi.json" if dev else None,
    )
    app.state.settings = settings
    install_error_handling(app)
    install_proxy_guard(app, settings)
    install_request_id(app)

    @app.get("/api/v1/health")
    def health():
        return {"status": "ok"}

    return app
