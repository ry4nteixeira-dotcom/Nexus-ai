from typing import Literal

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", hide_input_in_errors=True)

    # O padrão é o mais restrito: esquecer ENV nunca abre a API.
    env: Literal["development", "production"] = "production"
    app_origin: str = ""
    proxy_secret: str = ""
    database_url: str = ""
    database_url_direct: str = ""

    max_users: int = 50
    max_total_chunks: int = 80_000
    demo_user_email: str = ""
    run_worker: bool = True

    # Sem estas chaves, upload e chat respondem 503. Em desenvolvimento usam versões locais.
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket: str = ""
    # outro S3 no lugar do R2 (ex.: s3.us-east-005.backblazeb2.com)
    storage_endpoint_url: str = ""
    cloudflare_account_id: str = ""
    workers_ai_token: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    local_storage_dir: str = ".local-storage"

    @field_validator("app_origin")
    @classmethod
    def strip_slash(cls, value: str) -> str:
        return value.rstrip("/")

    @field_validator("demo_user_email")
    @classmethod
    def lower_email(cls, value: str) -> str:
        return value.strip().lower()

    @model_validator(mode="after")
    def require_secrets(self):
        if self.env != "development":
            if len(self.proxy_secret) < 32:
                raise ValueError("PROXY_SECRET precisa ter pelo menos 32 caracteres")
            if not self.app_origin:
                raise ValueError("APP_ORIGIN é obrigatória em produção")
        return self
