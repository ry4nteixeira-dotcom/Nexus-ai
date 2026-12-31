def no_nul(value: str) -> str:
    """O Postgres não guarda o byte zero; sem isto a falha só apareceria ao gravar."""
    if "\x00" in value:
        raise ValueError("caractere inválido")
    return value
