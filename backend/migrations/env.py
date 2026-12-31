"""Migrações usam a conexão direta (sem pooler). Não carregam as demais configurações."""

from alembic import context
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.db import Base, make_engine, sqlalchemy_url


class MigrationSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", hide_input_in_errors=True)
    database_url_direct: str


url = MigrationSettings().database_url_direct

if context.is_offline_mode():
    context.configure(url=sqlalchemy_url(url), target_metadata=Base.metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    with make_engine(url).connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata)
        with context.begin_transaction():
            context.run_migrations()
