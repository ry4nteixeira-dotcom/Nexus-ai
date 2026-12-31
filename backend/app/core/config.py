from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", hide_input_in_errors=True)

    # O padrão é o mais restrito: esquecer ENV nunca abre a API.
    env: Literal["development", "production"] = "production"
    app_origin: str = ""
    proxy_secret: str = ""
    database_url: str = ""
    database_url_direct: str = ""

    @model_validator(mode="after")
    def require_proxy_secret(self):
        if self.env != "development" and len(self.proxy_secret) < 32:
            raise ValueError("PROXY_SECRET precisa ter pelo menos 32 caracteres")
        return self
