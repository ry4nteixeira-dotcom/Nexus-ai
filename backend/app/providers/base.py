import time

import httpx


class ProviderError(Exception):
    """Falha de um provedor de IA. A mensagem nunca leva chave nem conteúdo."""


def post_json(
    client: httpx.Client, url: str, headers: dict, payload: dict, pause: float
) -> dict:
    """Uma repetição para 429, 5xx ou falha de rede."""
    problem = ""
    for attempt in range(2):
        if attempt:
            time.sleep(pause)
        try:
            response = client.post(url, headers=headers, json=payload)
        except httpx.HTTPError as error:
            problem = type(error).__name__
            continue
        if response.status_code == 429 or response.status_code >= 500:
            problem = f"HTTP {response.status_code}"
            continue
        if response.status_code != 200:
            raise ProviderError(f"HTTP {response.status_code}")
        try:
            return response.json()
        except ValueError as error:
            raise ProviderError("resposta não é JSON") from error
    raise ProviderError(problem)
