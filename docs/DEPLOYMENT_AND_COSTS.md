# Deploy e Custos

Limites consultados em **31/12/2026** por busca em documentação oficial; a abertura direta das páginas estava bloqueada no ambiente de planejamento. **Conferir nos painéis na etapa 0.** Planos gratuitos podem mudar.

## 1. Serviços

| Componente | Serviço | Gratuito |
|---|---|---|
| Frontend e proxy | Cloudflare Workers Static Assets | 100 mil req/dia, 10 ms de CPU por requisição ([limites](https://developers.cloudflare.com/workers/platform/limits/)) |
| Backend | Render Web Service Free | 512 MB, 750 h/mês por workspace, dorme após 15 min, volta em ~1 min, disco efêmero, pode reiniciar ([free](https://render.com/docs/free)). 5 GB de saída/mês ([preços](https://render.com/pricing)) |
| Banco | Neon Free | 1 GB e 100 CU-h por projeto, suspende após 5 min ([planos](https://neon.com/docs/introduction/plans)) |
| Arquivos | Cloudflare R2 | 10 GB, 1M operações A e 10M B por mês, sem cobrança de saída ([preços](https://developers.cloudflare.com/r2/pricing/)) |
| Embeddings | Workers AI | 10.000 neurons/dia ([preços](https://developers.cloudflare.com/workers-ai/platform/pricing/)) |
| LLM | Gemini API | Cota gratuita, limites exatos só no AI Studio ([limites](https://ai.google.dev/gemini-api/docs/rate-limits)) |
| CI | GitHub Actions | Gratuito para repositório público (conferir na etapa 0) |

## 2. Custo

| Cenário | Mensal |
|---|---|
| Portfólio normal | **US$ 0** |
| Sem espera em época de entrevistas | A partir de US$ 7 (instância paga do Render) |
| Domínio próprio | Opcional, cobrança anual |

Os preços pagos de IA estão em [RAG](RAG_ARCHITECTURE.md#8-llm-custo-e-cotas).

**Contas de capacidade**
- Neon a 0,25 CU: 100 CU-h ≈ 400 h ativas/mês. Não usar monitor externo que acorde o banco.
- Render: um serviço ligado 24 h gasta ~720 das 750 h.
- R2: 50 usuários × 20 documentos × 10 MB = 10 GB, o teto gratuito no pior caso.

**Ponto a confirmar:** o R2 pode pedir forma de pagamento na ativação. Havendo cartão, o uso acima da cota é cobrado: acompanhar o painel. Sem querer cadastrar cartão, escolher outro armazenamento compatível com S3 na etapa 0 (a interface `Storage` não muda).

## 3. Alternativas

| Se | Alternativa | Custo de migrar |
|---|---|---|
| Render inviável | Vercel Hobby (2 GB, até 300 s, [limites](https://vercel.com/docs/functions/limitations)) | Alto: serverless exige redesenhar worker e upload. Conferir os termos de uso do Hobby |
| Cota do Gemini insuficiente | Groq ou provedor pago | Baixo: nova classe `LLMProvider` |
| Workers AI mudar | Outro embedding de 1024 dim. | Médio: reindexar |

## 4. Ambientes

| Item | Desenvolvimento | Testes/CI | Produção |
|---|---|---|---|
| Banco | branch `dev` do Neon | Postgres com pgvector no CI; branch `test` na sua máquina | branch `main` |
| Arquivos | disco local ou bucket `nexus-dev` | disco temporário | bucket `nexus-prod` |
| IA | real ou falsa | **falsa** | real |

Sem Docker e sem banco local:

```bash
uvicorn --factory app.main:create_app --reload --port 8000
```

```bash
npm run dev
```

O Vite repassa `/api` para `localhost:8000`. Python e Node precisam estar instalados na máquina.

## 5. Variáveis de ambiente

**Backend (Render)**

| Variável | Exemplo ou descrição | Secreta |
|---|---|---|
| `ENV` | `production` | não |
| `APP_ORIGIN` | URL pública do Worker (obrigatória em produção) | não |
| `DATABASE_URL` | conexão com pool, com o usuário `nexus_app` (RLS) | sim |
| `DATABASE_URL_DIRECT` | conexão direta, para migrações | sim |
| `PROXY_SECRET` | 32+ bytes aleatórios (obrigatória em produção) | sim |
| `R2_ACCOUNT_ID`, `R2_BUCKET` | | não |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | token restrito ao bucket | sim |
| `CLOUDFLARE_ACCOUNT_ID` | | não |
| `WORKERS_AI_TOKEN` | permissão só de Workers AI | sim |
| `GEMINI_API_KEY` | | sim |
| `GEMINI_MODEL` | padrão `gemini-3.5-flash-lite` | não |
| `DEMO_USER_EMAIL` | e-mail da conta somente leitura | não |
| `MAX_USERS`, `MAX_TOTAL_CHUNKS` | padrões `50`, `80000` | não |

Sem as chaves do R2 ou da IA, a API sobe normalmente: cadastro e login funcionam, o upload responde `STORAGE_UNAVAILABLE` e o chat `AI_UNAVAILABLE`.

**Worker:** `BACKEND_URL` e `PROXY_SECRET` (secreto). Em `ENV=development`, o backend dispensa o segredo.

## 6. Publicação

1. Neon: criar projeto e branches, na mesma região (ou próxima) do Render.
2. R2: criar buckets privados e tokens.
3. Gemini e Workers AI: criar chaves.
4. Render: conectar o GitHub, raiz `backend/`, health check `/api/v1/health`, início:

```bash
alembic upgrade head && uvicorn --factory app.main:create_app --host 0.0.0.0 --port $PORT --workers 1
```

5. Worker (`frontend/wrangler.jsonc`): assets em `./dist`, `not_found_handling: "single-page-application"` e `run_worker_first: ["/api/*"]`, para que `/api` nunca receba o `index.html` ([guia](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/)). Validar essa configuração na etapa 1.
6. CI: lint, tipos, testes e build a cada push; deploy apenas com a `main` verde.

Migrações devem ser compatíveis com a versão anterior do código, porque o deploy pode sobrepor instâncias.

## 7. Operação

- **Antes de uma entrevista:** abrir o app 2 minutos antes e testar uma pergunta.
- **Conta de demonstração:** documentos fictícios já indexados, com cota própria e exclusão e troca de senha desativadas para não ser vandalizada.
- **README:** vídeo curto, para o caso de cota esgotada ou servidor lento.
- **Recuperação:** Neon tem janela de restauração curta no plano gratuito; para o portfólio, os dados de demonstração são recriáveis por script.
- **Reversão:** redeploy do commit anterior no Render e no Worker.

## Usuário restrito do banco (RLS)

Depois do primeiro deploy (as tabelas precisam existir):

1. No Neon, abra o **SQL Editor**, cole [`create_app_role.sql`](../backend/scripts/create_app_role.sql), troque `TROQUE_ESTA_SENHA` por uma senha longa (só letras e números, para não precisar codificar na URL) e rode.
2. No Render, em **Environment**, troque em `DATABASE_URL` o usuário e a senha pelos de `nexus_app`, mantendo o endereço com pool. `DATABASE_URL_DIRECT` continua com o dono.
3. Nos logs do Render deve aparecer `banco: papel restrito, RLS em vigor`.

Em produção a API **não sobe** se a `DATABASE_URL` usar um papel que ignore o RLS (como o dono). Num projeto novo, o primeiro deploy cria as tabelas e falha na subida; faça os passos acima e publique de novo.
