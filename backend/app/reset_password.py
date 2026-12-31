"""Redefine a senha de uma conta (não há e-mail de recuperação no MVP).

Uso, dentro de backend/:  uv run python -m app.reset_password pessoa@example.com
"""

import sys
from getpass import getpass

from sqlalchemy import delete, select
from sqlalchemy.orm import sessionmaker

from app.core import security
from app.core.config import Settings
from app.core.db import make_engine
from app.core.passwords import is_common
from app.models import Session as LoginSession
from app.models import User


def reset(settings: Settings, email: str, password: str) -> None:
    if not 10 <= len(password) <= 128:
        raise SystemExit("A senha precisa ter de 10 a 128 caracteres.")
    if is_common(password):
        raise SystemExit("Essa senha é muito comum. Escolha outra.")
    engine = make_engine(settings.database_url)
    try:
        with sessionmaker(engine).begin() as db:
            user = db.scalar(select(User).where(User.email == email.strip().lower()))
            if user is None:
                raise SystemExit("Conta não encontrada.")
            user.password_hash = security.hash_password(password)
            db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    finally:
        engine.dispose()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    reset(Settings(), sys.argv[1], getpass("Nova senha: "))
    print("Senha alterada. As sessões abertas foram encerradas.")
