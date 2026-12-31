"""Armazenamento privado dos PDFs: R2 ou outro S3 (ex.: Backblaze B2), ou disco local em dev."""

import hashlib
import hmac
import secrets
import time
from pathlib import Path
from typing import Protocol
from urllib.parse import quote, urlencode, urlsplit

import boto3
from botocore.config import Config


class Storage(Protocol):
    def put(self, key: str, data: bytes) -> None: ...
    def get(self, key: str) -> bytes: ...
    def delete(self, key: str) -> None: ...
    def signed_url(self, key: str, filename: str, seconds: int) -> str: ...


def _endpoint(value: str) -> tuple[str, str]:
    """Endereço e região de um S3 alternativo. O B2 informa o endereço sem "https://"."""
    url = value.strip()
    if "://" not in url:
        url = f"https://{url}"
    url = url.rstrip("/")  # depois do esquema, senão "https://" viraria o nome de um servidor
    parts = urlsplit(url)
    if parts.scheme != "https" or not parts.hostname:
        raise ValueError("STORAGE_ENDPOINT_URL precisa ser um endereço https")
    labels = parts.hostname.split(".")
    # s3.<região>.provedor.com: a região entra na assinatura
    return url, labels[1] if labels[0] == "s3" and len(labels) > 3 else "auto"


class R2Storage:
    def __init__(
        self, account_id: str, access_key: str, secret_key: str, bucket: str, endpoint: str = ""
    ):
        self.bucket = bucket
        # o B2 guarda versões antigas; apagar de verdade exige apagar cada uma
        self.versioned = bool(endpoint)
        url, region = (
            _endpoint(endpoint)
            if endpoint
            else (f"https://{account_id}.r2.cloudflarestorage.com", "auto")
        )
        self.client = boto3.client(
            "s3",
            endpoint_url=url,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name=region,
            config=Config(
                signature_version="s3v4",
                s3={"addressing_style": "path"},
                connect_timeout=10,
                read_timeout=30,
                retries={"max_attempts": 2},
                # o R2 não aceita os checksums que as versões novas do SDK enviam por padrão
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required",
            ),
        )

    def put(self, key: str, data: bytes) -> None:
        self.client.put_object(
            Bucket=self.bucket, Key=key, Body=data, ContentType="application/pdf"
        )

    def get(self, key: str) -> bytes:
        return self.client.get_object(Bucket=self.bucket, Key=key)["Body"].read()

    def delete(self, key: str) -> None:
        if not self.versioned:
            self.client.delete_object(Bucket=self.bucket, Key=key)
            return
        pages = self.client.get_paginator("list_object_versions").paginate(
            Bucket=self.bucket, Prefix=key
        )
        for page in pages:
            for item in page.get("Versions", []) + page.get("DeleteMarkers", []):
                if item["Key"] == key:
                    self.client.delete_object(
                        Bucket=self.bucket, Key=key, VersionId=item["VersionId"]
                    )

    def signed_url(self, key: str, filename: str, seconds: int) -> str:
        return self.client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": self.bucket,
                "Key": key,
                "ResponseContentType": "application/pdf",
                "ResponseContentDisposition": f"inline; filename*=UTF-8''{quote(filename)}",
            },
            ExpiresIn=seconds,
        )


class LocalStorage:
    """Só para desenvolvimento: imita a URL assinada com um HMAC."""

    def __init__(self, directory: str):
        self.root = Path(directory).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self._secret = secrets.token_bytes(32)

    def _path(self, key: str) -> Path:
        path = (self.root / key).resolve()
        if not path.is_relative_to(self.root):
            raise ValueError("chave inválida")
        return path

    def put(self, key: str, data: bytes) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def get(self, key: str) -> bytes:
        return self._path(key).read_bytes()

    def delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)

    def _sign(self, key: str, expires: str) -> str:
        return hmac.new(self._secret, f"{key}\n{expires}".encode(), hashlib.sha256).hexdigest()

    def signed_url(self, key: str, filename: str, seconds: int) -> str:
        expires = str(int(time.time()) + seconds)
        query = urlencode({"key": key, "exp": expires, "sig": self._sign(key, expires)})
        return f"/api/v1/dev-storage?{query}"

    def verify(self, key: str, expires: str, signature: str) -> bool:
        valid = hmac.compare_digest(self._sign(key, expires).encode(), signature.encode())
        return valid and expires.isdigit() and int(expires) > time.time()


def make_storage(settings) -> Storage | None:
    keys = (settings.r2_access_key_id, settings.r2_secret_access_key, settings.r2_bucket)
    endpoint = settings.storage_endpoint_url
    if all(keys) and (endpoint or settings.r2_account_id):
        return R2Storage(settings.r2_account_id, *keys, endpoint=endpoint)
    if settings.env == "development":
        return LocalStorage(settings.local_storage_dir)
    return None
