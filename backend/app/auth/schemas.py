import re
import uuid
from typing import Annotated

from pydantic import AfterValidator, BaseModel, StringConstraints

from app.core.validation import no_nul

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _email(value: str) -> str:
    if not EMAIL.match(value) or "\x00" in value:
        raise ValueError("e-mail inválido")
    return value


Email = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_lower=True, max_length=254),
    AfterValidator(_email),
]
Name = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=80),
    AfterValidator(no_nul),
]
Password = Annotated[str, StringConstraints(min_length=10, max_length=128)]
AnyPassword = Annotated[str, StringConstraints(min_length=1, max_length=128)]


class RegisterIn(BaseModel):
    name: Name
    email: Email
    password: Password


class LoginIn(BaseModel):
    email: Email
    password: AnyPassword


class NameIn(BaseModel):
    name: Name


class PasswordIn(BaseModel):
    current_password: AnyPassword
    new_password: Password


class DeleteAccountIn(BaseModel):
    password: AnyPassword


class UserOut(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    is_demo: bool
