# Etapa 1: Esqueleto do NEXUS AI, plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ter frontend, proxy, API e migrações funcionando juntos, testados e prontos para publicar.

**Architecture:** Monólito FastAPI em `backend/`; React em `frontend/`, servido por um Cloudflare Worker que repassa `/api/*` ao backend com um segredo compartilhado. Nesta etapa não há autenticação, upload nem IA.

**Tech Stack:** Python 3.13 com `uv`, FastAPI, Pydantic Settings, SQLAlchemy 2 síncrono, psycopg 3, Alembic, Pytest, Ruff. Node 22, React 19, Vite 8, Tailwind CSS 4, TypeScript 5.9, Vitest, Wrangler 4.

**Spec:** `docs/SYSTEM_ARCHITECTURE.md`, `docs/API_SPECIFICATION.md`, `docs/DEPLOYMENT_AND_COSTS.md`, `docs/IMPLEMENTATION_ROADMAP.md` (etapa 1).

## Global Constraints

- Sem Docker e sem banco local.
- Prefixo da API: `/api/v1`. Saúde: `GET /api/v1/health` → `{"status":"ok"}`, sem tocar no banco.
- Erros: `{"error":{"code","message","request_id"}}`, mensagens em pt-BR.
- Cabeçalhos: `X-Proxy-Secret`, `X-Client-IP`, `X-Request-ID`.
- Variáveis: os nomes de `DEPLOYMENT_AND_COSTS.md`, seção 5.
- Um processo: `--workers 1`.
- Cores: navy `#101A33`, canvas `#F8F7F4`, surface `#FFFFFF`, violet `#5B45C9`, lavender `#E9E5FA`, blue `#4C78C8`, blue-text `#3A63AE`, graphite `#2B2F38`.
- Dependências travadas (`uv.lock`, `package-lock.json`). Nenhum segredo no Git.
- TDD nos itens com teste. Commit ao fim de cada tarefa.

## Review Focus

1. Backend dormindo (502, 503 ou falha de rede): a tela mostra "acordando" e tenta de novo, sem erro imediato. (Tarefa 4)
2. `/api/v1/health` devolve HTML com status 200 (fallback da SPA): não conta como saudável. (Tarefa 4)
3. Navegador forja `X-Proxy-Secret` ou `X-Client-IP`: o Worker sobrescreve ou remove. (Tarefa 5)
4. Produção sem `PROXY_SECRET`, ou com menos de 32 caracteres: a aplicação não inicia. (Tarefa 1)
5. Rota inexistente ou exceção não tratada: mesmo formato de erro, sem detalhes internos. (Tarefa 1)

---

### Tarefa 1: API base

**Files:**
- Create: `backend/pyproject.toml`, `backend/app/__init__.py`, `backend/app/main.py`, `backend/app/core/config.py`, `backend/app/core/errors.py`, `.gitignore`, `backend/.env.example`
- Test: `backend/tests/conftest.py`, `backend/tests/test_app.py`

**Interfaces:**
- Produces: `Settings` (campos `env`, `app_origin`, `proxy_secret`, `database_url`, `database_url_direct`), `create_app(settings: Settings | None = None) -> FastAPI`, `AppError(status: int, code: str, message: str)`; fixture `client`.

- [ ] **Passo 1:** escrever os testes.

```python
def test_health(client):
    r = client.get("/api/v1/health")
    assert (r.status_code, r.json()) == (200, {"status": "ok"})
    assert r.headers["X-Request-ID"]

def test_unknown_route_uses_error_format(client):
    r = client.get("/api/v1/nada")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"
    assert r.json()["error"]["request_id"] == r.headers["X-Request-ID"]

def test_unhandled_exception_hides_details():
    app = create_app(Settings(env="development"))
    @app.get("/api/v1/boom")
    def boom(): raise RuntimeError("segredo-interno")
    r = TestClient(app, raise_server_exceptions=False).get("/api/v1/boom")
    assert r.status_code == 500
    assert r.json()["error"]["code"] == "INTERNAL_ERROR"
    assert "segredo-interno" not in r.text

@pytest.mark.parametrize("secret", ["", "curto"])
def test_production_requires_strong_proxy_secret(secret):
    with pytest.raises(ValidationError):
        Settings(env="production", proxy_secret=secret)

def test_docs_disabled_in_production():
    app = create_app(Settings(env="production", proxy_secret="x" * 32))
    assert app.docs_url is None and app.openapi_url is None
```

- [ ] **Passo 2:** `cd backend && uv run pytest` → FAIL (módulo `app` sem `create_app`).
- [ ] **Passo 3:** implementar. `VALIDATION_ERROR` (422) e `NOT_FOUND` também passam pelo formato comum. O `request_id` é gerado por middleware.
- [ ] **Passo 4:** `uv run pytest && uv run ruff check .` → PASS.
- [ ] **Passo 5:** commit `feat(api): base com saúde e formato de erro`.

### Tarefa 2: Proteção do proxy

**Files:**
- Create: `backend/app/core/proxy.py`; Modify: `backend/app/main.py`
- Test: `backend/tests/test_proxy.py`

**Interfaces:**
- Consumes: `Settings.proxy_secret`, `AppError`.
- Produces: middleware que exige o segredo em tudo, menos `/api/v1/health`, quando `env != "development"`; `request.state.client_ip: str`.

- [ ] **Passo 1:** testes `test_missing_secret_is_403` (403, `FORBIDDEN_ORIGIN`), `test_wrong_secret_is_403`, `test_right_secret_passes` (rota inexistente responde 404), `test_health_needs_no_secret` (200), `test_development_needs_no_secret`, `test_client_ip_from_header_only_with_valid_secret`.
- [ ] **Passo 2:** `uv run pytest tests/test_proxy.py` → FAIL.
- [ ] **Passo 3:** implementar com `hmac.compare_digest` sobre bytes.
- [ ] **Passo 4:** `uv run pytest` → PASS.
- [ ] **Passo 5:** commit `feat(api): exigir segredo do proxy`.

### Tarefa 3: Banco e migrações

**Files:**
- Create: `backend/app/core/db.py`, `backend/alembic.ini`, `backend/migrations/env.py`, `backend/migrations/script.py.mako`, `backend/migrations/versions/0001_vector.py`
- Test: `backend/tests/test_db.py`

**Interfaces:**
- Produces: `sqlalchemy_url(url: str) -> str`, `make_engine(url: str) -> Engine`, `Base`. O engine é criado sob demanda, para a API iniciar sem banco.

- [ ] **Passo 1:** testes.

```python
@pytest.mark.parametrize("raw", ["postgresql://u:p@h/db?sslmode=require",
                                 "postgres://u:p@h/db?sslmode=require"])
def test_neon_url_uses_psycopg(raw):
    assert sqlalchemy_url(raw) == "postgresql+psycopg://u:p@h/db?sslmode=require"

def test_migration_sql_creates_vector():
    out = subprocess.run(["alembic", "upgrade", "head", "--sql"], capture_output=True, text=True,
        env={**os.environ, "DATABASE_URL_DIRECT": "postgresql://u:p@h/db"}, check=True)
    assert "CREATE EXTENSION IF NOT EXISTS vector" in out.stdout
```

- [ ] **Passo 2:** `uv run pytest tests/test_db.py` → FAIL.
- [ ] **Passo 3:** implementar com `pool_pre_ping=True` e `connect_args={"prepare_threshold": None}`. Alembic usa `DATABASE_URL_DIRECT`. A migração só cria a extensão.
- [ ] **Passo 4:** `uv run pytest` → PASS.
- [ ] **Passo 5:** commit `feat(db): alembic e extensão vector`.

### Tarefa 4: Frontend base

**Files:**
- Create: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/index.html`, `frontend/src/main.tsx`, `frontend/src/index.css`, `frontend/src/app/App.tsx`, `frontend/src/app/BackendGate.tsx`, `frontend/src/lib/api/health.ts`
- Test: `frontend/src/lib/api/health.test.ts`

**Interfaces:**
- Produces: `checkHealth(fetchFn?: typeof fetch): Promise<boolean>`, `waitForBackend(opts: { check: () => Promise<boolean>; delayMs: number; maxAttempts: number }): Promise<boolean>`, `<BackendGate>{children}</BackendGate>`, tokens `@theme` com as cores globais.

- [ ] **Passo 1:** testes: `checkHealth` é `true` só para status 200 com `{"status":"ok"}`; `false` para 502, 503, rejeição do fetch e 200 com `<!doctype html>`. `waitForBackend` devolve `true` na 3ª tentativa e `false` após `maxAttempts`.
- [ ] **Passo 2:** `cd frontend && npm test` → FAIL.
- [ ] **Passo 3:** implementar. `BackendGate` usa 3 s entre tentativas, 40 no máximo, e mostra "Acordando o servidor gratuito, isso leva cerca de 1 minuto."; ao desistir, botão "Tentar novamente". `App` é uma página inicial com nome, slogan "Knowledge, connected." e sidebar navy sem rotas. Vite repassa `/api` para `http://localhost:8000`.
- [ ] **Passo 4:** `npm test && npm run typecheck && npm run build` → PASS, `dist/` criado.
- [ ] **Passo 5:** commit `feat(web): base visual e espera do servidor`.

### Tarefa 5: Worker com proxy

**Files:**
- Create: `frontend/worker/index.ts`, `frontend/worker/index.test.ts`, `frontend/wrangler.jsonc`, `frontend/public/_headers`
- Modify: `docs/API_SPECIFICATION.md` (acrescentar 503 `BACKEND_UNAVAILABLE`)

**Interfaces:**
- Consumes: cabeçalhos da Tarefa 2.
- Produces: `handleRequest(request: Request, env: { BACKEND_URL: string; PROXY_SECRET: string; ASSETS: Fetcher }, fetchFn?: typeof fetch): Promise<Response>`.

- [ ] **Passo 1:** testes: preserva método, caminho, query, corpo e `Origin`; `BACKEND_URL` com barra final não duplica `/`; sobrescreve `X-Proxy-Secret` forjado; `X-Client-IP` vem de `CF-Connecting-IP` e o forjado é removido quando ela não existe; repassa `Set-Cookie`; falha de rede vira 503 `BACKEND_UNAVAILABLE`; caminho fora de `/api/` vai para `ASSETS`.
- [ ] **Passo 2:** `npm test` → FAIL.
- [ ] **Passo 3:** implementar com `redirect: "manual"` e corpo em streaming. `wrangler.jsonc`: assets `./dist`, `not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*"]`. `_headers` com os valores de `SECURITY_PLAN.md`, seção 4.
- [ ] **Passo 4:** `npm test && npm run build && npx wrangler deploy --dry-run` → PASS.
- [ ] **Passo 5:** verificação integrada local: `uvicorn` com `ENV=production` e um `PROXY_SECRET` de teste, `wrangler dev` apontando para ele. Esperado: `/api/v1/health` devolve JSON; `/api/v1/nada` devolve o erro JSON (não o `index.html`); `/qualquer` devolve o `index.html`; POST de 10 MB chega ao backend (404).
- [ ] **Passo 6:** commit `feat(web): proxy /api no Worker`.

### Tarefa 6: CI e publicação

**Files:**
- Create: `.github/workflows/ci.yml`, `render.yaml`
- Modify: `README.md`

**Interfaces:**
- Consumes: os comandos das Tarefas 1 a 5.

- [ ] **Passo 1:** CI com dois jobs: backend (`uv sync --locked`, `ruff check`, `pytest`, `pip-audit`) e frontend (`npm ci`, `npm test`, `npm run typecheck`, `npm run build`, `npm audit --audit-level=high`).
- [ ] **Passo 2:** `render.yaml` com o comando de início de `DEPLOYMENT_AND_COSTS.md`, seção 6, health check `/api/v1/health` e segredos com `sync: false`.
- [ ] **Passo 3:** README com o que é, como rodar e o passo a passo de contas e publicação (abaixo).
- [ ] **Passo 4:** commit, push e conferir o CI verde no GitHub.

---

## Sua parte (Etapa 0 e publicação)

Só você pode fazer. O código da etapa 1 não depende disso para ser escrito e testado.

1. Criar contas: Neon, Cloudflare (R2 e Workers AI), Render e Google AI Studio.
2. Anotar os limites reais e responder Q-01, Q-02 e Q-03 do `DECISION_LOG.md`.
3. Publicar o backend no Render e o Worker na Cloudflare, preenchendo os segredos nos painéis (nunca no chat).

A etapa 1 só está concluída quando `/api/v1/health` responder pela URL pública.
