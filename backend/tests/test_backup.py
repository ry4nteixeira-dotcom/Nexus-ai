"""A cópia sai cifrada e volta inteira em um banco vazio."""

import pytest
from sqlalchemy import make_url, text

from app import backup
from app.core.db import make_engine, sqlalchemy_url
from tests.conftest import upload

PASSPHRASE = "senha-so-de-teste-" + "z" * 20


@pytest.fixture
def owner(owner_url):
    return make_url(sqlalchemy_url(owner_url))


@pytest.fixture
def saved(owner, marina, tmp_path):
    assert upload(marina).status_code == 202
    target = tmp_path / "copia.dump.gpg"
    backup.make(owner, target, PASSPHRASE)
    return target


def test_the_copy_is_encrypted(saved):
    content = saved.read_bytes()
    assert not content.startswith(b"PGDMP") and b"marina@example.com" not in content


def test_the_copy_opens_with_the_data_and_the_policies(saved, owner):
    with backup.scratch_database(owner) as target:
        backup.restore(saved, target, PASSPHRASE)
        engine = make_engine(target.render_as_string(hide_password=False))
        with engine.connect() as conn:
            assert conn.execute(text("select email from users")).scalar() == "marina@example.com"
            assert conn.execute(text("select count(*) from documents")).scalar() == 1
            assert conn.execute(text("select count(*) from pg_policy")).scalar() == 6
        engine.dispose()


def test_check_recovers_it_in_a_throwaway_database(saved, owner):
    assert backup.check(saved, owner, PASSPHRASE) == 10


def test_wrong_passphrase_does_not_open(saved, owner):
    with pytest.raises(backup.BackupError):
        backup.check(saved, owner, "outra-senha-" + "y" * 20)


def test_short_passphrase_is_refused(owner, tmp_path):
    with pytest.raises(backup.BackupError, match="24"):
        backup.make(owner, tmp_path / "c.gpg", "curta")


def test_restore_refuses_a_database_that_is_not_empty(saved, owner):
    with pytest.raises(backup.BackupError, match="vazio"):
        backup.restore(saved, owner, PASSPHRASE)


def test_the_command_reads_the_addresses_as_the_providers_give_them(
    owner_url, marina, tmp_path, monkeypatch
):
    """O caminho que o GitHub executa: endereço em texto, com postgresql://."""
    target = str(tmp_path / "copia.dump.gpg")
    monkeypatch.setenv("BACKUP_PASSPHRASE", PASSPHRASE)
    monkeypatch.setenv("BACKUP_DATABASE_URL", owner_url)
    monkeypatch.setenv("CHECK_DATABASE_URL", owner_url)
    backup.main(["make", target])
    backup.main(["check", target])


def test_a_malformed_address_is_reported_without_showing_it(tmp_path, monkeypatch):
    monkeypatch.setenv("BACKUP_PASSPHRASE", PASSPHRASE)
    monkeypatch.setenv("BACKUP_DATABASE_URL", "isto-nao-e-um-endereco-segredo123")
    with pytest.raises(SystemExit) as error:
        backup.main(["make", str(tmp_path / "c.gpg")])
    assert "BACKUP_DATABASE_URL" in str(error.value)
    assert "segredo123" not in str(error.value)


STORE = {
    "BACKUP_STORAGE_KEY_ID": "id",
    "BACKUP_STORAGE_KEY": "chave-ficticia",
    "BACKUP_STORAGE_BUCKET": "copias",
    "BACKUP_STORAGE_ENDPOINT": "s3.us-east-005.backblazeb2.com",
}


class Bucket:
    sent: list = []

    def __init__(self, account_id, key_id, key, bucket, endpoint):
        self.where = (key_id, key, bucket, endpoint)

    def put(self, key, data):
        Bucket.sent.append((self.where, key, data))


@pytest.fixture
def bucket(monkeypatch):
    Bucket.sent = []
    monkeypatch.setattr(backup, "R2Storage", Bucket)
    for name, value in STORE.items():
        monkeypatch.setenv(name, f" {value}\n")  # colar costuma trazer a quebra de linha
    return Bucket


def test_the_encrypted_copy_goes_to_the_private_bucket(bucket, tmp_path, capsys):
    file = tmp_path / "nexus-2026-12-31.dump.gpg"
    file.write_bytes(b"cifrado")
    backup.main(["upload", str(file)])
    assert bucket.sent == [(tuple(STORE.values()), "backups/nexus-2026-12-31.dump.gpg", b"cifrado")]
    assert "chave-ficticia" not in capsys.readouterr().out


def test_only_an_encrypted_copy_is_uploaded(bucket, tmp_path):
    file = tmp_path / "copia.dump"
    file.write_bytes(b"PGDMP")
    with pytest.raises(SystemExit, match="cifrada"):
        backup.main(["upload", str(file)])
    assert bucket.sent == []


def test_upload_names_the_missing_setting(bucket, tmp_path, monkeypatch):
    monkeypatch.delenv("BACKUP_STORAGE_BUCKET")
    file = tmp_path / "c.dump.gpg"
    file.write_bytes(b"x")
    with pytest.raises(SystemExit, match="BACKUP_STORAGE_BUCKET"):
        backup.main(["upload", str(file)])
