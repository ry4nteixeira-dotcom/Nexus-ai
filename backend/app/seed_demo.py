"""Cria ou atualiza a conta de demonstração com os documentos fictícios de eval/.

Uso, dentro de backend/:  DEMO_PASSWORD='...' uv run python -m app.seed_demo
Precisa de DEMO_USER_EMAIL, do banco e das chaves do R2 e do Workers AI no ambiente ou no .env.
"""

import argparse
import os
from pathlib import Path

from sqlalchemy import select

from app.core import security
from app.core.config import Settings
from app.core.db import for_user, make_engine, session_factory
from app.core.errors import AppError
from app.documents import service
from app.models import User
from app.processing.worker import Worker
from app.providers.embeddings import FakeEmbeddings, make_embeddings
from app.providers.storage import LocalStorage, make_storage

PDFS = Path(__file__).resolve().parents[2] / "eval" / "pdfs"
DOCUMENTS = [
    "contrato-servicos.pdf",
    "politica-rh.pdf",
    "manual-equipamento.pdf",
    "proposta-comercial.pdf",
]


def seed(settings: Settings, password: str, allow_local: bool = False) -> None:
    if not settings.demo_user_email or not 10 <= len(password) <= 128:
        raise SystemExit("Defina DEMO_USER_EMAIL e DEMO_PASSWORD (10 a 128 caracteres).")
    storage, embeddings = make_storage(settings), make_embeddings(settings)
    test_providers = isinstance(storage, LocalStorage) or isinstance(embeddings, FakeEmbeddings)
    if storage is None or embeddings is None or (test_providers and not allow_local):
        raise SystemExit("Faltam as chaves do R2 ou do Workers AI. Para teste local, use --local.")

    engine = make_engine(settings.database_url)
    sessions = session_factory(engine)
    with sessions.begin() as db:
        user = db.scalar(select(User).where(User.email == settings.demo_user_email))
        if user is None:
            user = User(name="Demonstração", email=settings.demo_user_email, password_hash="")
            db.add(user)
        user.name = "Demonstração"
        user.password_hash = security.hash_password(password)
        db.flush()
        user_id = user.id
    mine = for_user(sessions, user_id)

    for name in DOCUMENTS:
        try:
            service.create(
                mine, storage, user_id, name, (PDFS / name).read_bytes(),
                settings.max_total_chunks,
            )
            print(f"enviado: {name}")
        except AppError as error:
            if error.code != "DUPLICATE_DOCUMENT":
                raise SystemExit(f"{name}: {error.message}") from error
            print(f"já existe: {name}")

    worker = Worker(sessions, storage, embeddings)
    while worker.run_once():
        pass
    engine.dispose()
    print("Conta de demonstração pronta.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", action="store_true", help="aceita disco local e IA de teste")
    seed(Settings(), os.environ.get("DEMO_PASSWORD", ""), parser.parse_args().local)
