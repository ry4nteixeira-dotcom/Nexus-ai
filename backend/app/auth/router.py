from fastapi import APIRouter, Request, Response

from app.auth import service
from app.auth.schemas import (
    DeleteAccountIn,
    LoginIn,
    NameIn,
    PasswordIn,
    RegisterIn,
    UserOut,
)
from app.core.deps import Db, Me, Sessions, forbid_demo, session_cookie
from app.core.passwords import refuse_common
from app.core.ratelimit import client_network

router = APIRouter()


def _start_session(request: Request, response: Response, db, user) -> UserOut:
    settings = request.app.state.settings
    token = service.open_session(db, user.id)
    response.set_cookie(
        session_cookie(settings.env),
        token,
        max_age=int(service.SESSION_TTL.total_seconds()),
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.env != "development",
    )
    is_demo = user.email == settings.demo_user_email
    return UserOut(id=user.id, name=user.name, email=user.email, is_demo=is_demo)


@router.post("/auth/register", status_code=201)
def register(body: RegisterIn, request: Request, response: Response, db: Db) -> UserOut:
    settings = request.app.state.settings
    refuse_common(body.password)  # antes da contagem: senha recusada não gasta tentativa
    request.app.state.limiter.hit(("register", client_network(request.state.client_ip)), 3, 3600)
    # O e-mail da demonstração é reservado: só o script de carga o cria.
    if settings.env != "development" and body.email == settings.demo_user_email:
        raise service.email_taken()
    user = service.register(db, body.name, body.email, body.password, settings.max_users)
    return _start_session(request, response, db, user)


@router.post("/auth/login")
def login(body: LoginIn, request: Request, response: Response, db: Db) -> UserOut:
    limiter = request.app.state.limiter
    ip = client_network(request.state.client_ip)
    limiter.hit(("login-ip", ip), 20, 900)  # contra testar muitos e-mails
    limiter.hit(("login", ip, body.email), 5, 900)
    # contra tentar uma conta a partir de muitos endereços; a da demonstração é pública
    if body.email != request.app.state.settings.demo_user_email:
        limiter.hit(("login-email", body.email), 20, 900)
    user = service.authenticate(db, body.email, body.password)
    limiter.reset(("login", ip, body.email))
    limiter.reset(("login-email", body.email))
    return _start_session(request, response, db, user)


@router.post("/auth/logout", status_code=204)
def logout(request: Request, response: Response, user: Me, db: Db) -> None:
    service.close_session(db, user.session_id)
    _end_cookie(request, response)


def _end_cookie(request: Request, response: Response) -> None:
    env = request.app.state.settings.env
    response.delete_cookie(
        session_cookie(env), path="/", httponly=True, samesite="lax", secure=env != "development"
    )


@router.get("/auth/me")
def me(user: Me) -> UserOut:
    return UserOut(id=user.id, name=user.name, email=user.email, is_demo=user.is_demo)


@router.patch("/account")
def rename(body: NameIn, user: Me, db: Db) -> UserOut:
    forbid_demo(user)
    service.change_name(db, user.id, body.name)
    return UserOut(id=user.id, name=body.name, email=user.email, is_demo=user.is_demo)


@router.post("/account/password", status_code=204)
def password(body: PasswordIn, request: Request, user: Me, db: Db) -> None:
    forbid_demo(user)
    refuse_common(body.new_password)
    limiter = request.app.state.limiter
    limiter.hit(("password", user.id), 5, 900)  # sessão roubada não adivinha a senha atual
    service.change_password(
        db, user.id, user.session_id, body.current_password, body.new_password
    )


@router.post("/account/delete", status_code=204)
def delete_account(
    body: DeleteAccountIn, request: Request, response: Response, user: Me, sessions: Sessions
) -> None:
    forbid_demo(user)
    request.app.state.limiter.hit(("password", user.id), 5, 900)
    service.delete_account(sessions, request.app.state.storage, user.id, body.password)
    _end_cookie(request, response)
