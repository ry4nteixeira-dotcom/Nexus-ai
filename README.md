# NEXUS AI

*Knowledge, connected.* Perguntas em português sobre os seus PDFs, com a página de origem da resposta.

Projeto de portfólio. A especificação está em [`docs/`](docs/PRODUCT_REQUIREMENTS.md).

**Estado:** etapa 1 (esqueleto). Frontend, proxy, API e migrações funcionam juntos. Ainda não há autenticação, upload nem IA.

## Rodar localmente

Precisa de Python 3.13 com [uv](https://docs.astral.sh/uv/) e Node 22. Sem Docker.

Backend, na pasta `backend/`:

```bash
cp .env.example .env
```

```bash
uv sync
```

```bash
uv run uvicorn --factory app.main:create_app --reload --port 8000
```

Frontend, na pasta `frontend/`, em outro terminal:

```bash
npm ci
```

```bash
npm run dev
```

Abra o endereço que o Vite mostrar. Ele repassa `/api` para a porta 8000.

## Testes

Em `backend/`:

```bash
uv run pytest
```

Em `frontend/`:

```bash
npm test
```

## Publicar

Segredos vão **somente** nos painéis e no `wrangler secret`, nunca no Git nem em chats.

1. **Contas:** Neon, Cloudflare, Render e Google AI Studio (o Gemini só será usado na etapa 6).
2. **Neon:** crie o projeto na região **AWS US East (N. Virginia)**, a mesma do `render.yaml` (a do Render não muda depois de criada), e copie duas conexões, a com pool (`DATABASE_URL`) e a direta (`DATABASE_URL_DIRECT`).
3. **Segredo do proxy:** gere um valor e use o mesmo no Render e no Worker.

```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

4. **Render:** New, Blueprint, escolha este repositório (usa `render.yaml`) e preencha as variáveis. `APP_ORIGIN` é a URL do Worker; pode preencher depois do passo 5.
5. **Worker,** na pasta `frontend/`:

```bash
npx wrangler login
```

```bash
npm run build && npx wrangler deploy
```

```bash
npx wrangler secret put BACKEND_URL
```

```bash
npx wrangler secret put PROXY_SECRET
```

6. **Conferir o servidor:** `https://<seu-worker>/api/v1/health` deve responder `{"status":"ok"}`.
7. **Conferir o segredo:** `https://<seu-worker>/api/v1/nada` deve responder `NOT_FOUND`. Se responder `FORBIDDEN_ORIGIN`, o `PROXY_SECRET` do Worker é diferente do Render. O passo 6 não detecta isso, porque a saúde dispensa o segredo.

A etapa 1 só está concluída quando os passos 6 e 7 funcionarem. A configuração do Render (`uv` e `autoDeployTrigger`) ainda não foi testada num deploy real.
