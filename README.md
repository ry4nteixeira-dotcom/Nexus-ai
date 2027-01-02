# NEXUS AI

[![Abertura do Nexus AI: "Pergunte aos seus PDFs. Confira na página", com uma interrogação em 3D e cartazes de documentos](docs/images/apresentacao.webp)](https://nexus-ai.ry4nteixeira.workers.dev)

Faça perguntas de dúvidas sobre os seus PDFs e documentos e receba a resposta com o documento, a página e o trecho de onde ela veio.

Serve para quem precisa achar uma informação em contratos, políticas, manuais ou propostas sem reler o arquivo inteiro, e conferir se a resposta está certa. Quando não há evidência nos documentos, o Nexus diz que não encontrou.

Projeto de portfólio. Especificação em [`docs/`](docs/PRODUCT_REQUIREMENTS.md).

**No ar:** https://nexus-ai.ry4nteixeira.workers.dev (servidor gratuito: a primeira abertura pode levar cerca de 1 minuto). Use só documentos fictícios.

**Testado no site publicado em 31/12/2026,** à mão, com os PDFs de [`eval/pdfs/`](eval/pdfs): criar conta, enviar PDF, receber resposta com fonte e página, recusa de pergunta fora dos documentos e exclusão do arquivo. A qualidade das respostas foi medida com os modelos reais ([resultado](#medir-a-qualidade)).

## Telas

**Resposta com a prova ao lado:** o trecho citado aparece marcado, com o botão que abre o PDF na página.

![Conversa no Nexus com a resposta à esquerda e, à direita, o trecho do contrato marcado em amarelo e o botão "Abrir na página 5"](docs/images/resposta.webp)

**Biblioteca:** cada PDF ganha uma capa própria, e o que não pôde ser lido diz o motivo.

![Biblioteca do Nexus com uma estante de capas em 3D e a lista de documentos com a situação de cada um](docs/images/biblioteca.webp)

**No celular:**

<p>
  <img src="docs/images/celular-apresentacao.webp" width="270" alt="Abertura do Nexus no celular">
  <img src="docs/images/celular-resposta.webp" width="270" alt="Resposta com o trecho citado no celular">
</p>

Telas com documentos fictícios. As respostas trazem "Modo de teste" porque foram feitas com os [provedores de teste](#rodar-localmente), sem a IA real.

## O que faz

**Perguntas com prova**
- Respostas com citação **conferida pelo servidor**: se o trecho citado não existe no documento, ele é descartado.
- Cada fonte mostra o trecho marcado e abre o PDF na página citada.
- Recusa quando não há evidência, com a indicação do que tentar em seguida.
- Pergunta em todos os documentos ou em um só, com conversas guardadas para reler.

**Biblioteca privada**
- Envio de PDFs com texto selecionável, até 10 MB e 200 páginas (sem OCR).
- Armazenamento privado, com links que expiram em 5 minutos.
- Busca vetorial (pgvector) filtrada por dono dentro da própria consulta.
- Exclusão que apaga arquivo, vetores e trechos citados, inclusive da conta inteira.

**Controle**
- Início com o que pede atenção, conversas recentes e o uso do dia.
- Cotas diárias e limite de tentativas.

**Interface**
- Em português, para computador e celular.
- Azul cobalto e marinho, títulos serifados e sombras suaves. Nos documentos e nas respostas, o amarelo marca só a citação: o trecho e o número da fonte.
- Capa gerada para cada PDF a partir do identificador, sem ler o conteúdo.
- Apresentação com interrogação em 3D que segue o cursor, carrossel de cartazes com botão de pausa e uma trilha que avança e volta com a rolagem.
- Com movimento reduzido, as animações ficam paradas e o conteúdo aparece completo.

## Tecnologias

| Camada | O que usa |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router |
| Animação e 3D | GSAP, Motion, three.js |
| Borda | Cloudflare Workers (site e proxy `/api`) |
| API | Python 3.13, FastAPI, SQLAlchemy, Alembic |
| Banco | PostgreSQL (Neon) com pgvector e Row-Level Security |
| Arquivos | Armazenamento compatível com S3, privado (Backblaze B2 no site publicado; R2 também serve) |
| IA | Workers AI (`bge-m3`) para embeddings, Gemini para a resposta |
| Testes e CI | Vitest, Testing Library, Playwright, pytest, Ruff, GitHub Actions |

## Como funciona

```mermaid
flowchart LR
  U[Navegador] -->|mesma origem| W[Cloudflare Worker<br/>React + proxy /api]
  W -->|segredo do proxy| A[FastAPI<br/>API + worker interno]
  A --> N[(Neon<br/>Postgres + pgvector)]
  A --> R[(R2 privado)]
  A -.-> P[processo isolado<br/>lê o PDF]
  A --> E[Workers AI<br/>embeddings]
  A --> G[Gemini<br/>resposta]
```

O caminho de uma pergunta:

```mermaid
sequenceDiagram
  participant U as Pessoa
  participant A as API
  participant B as Banco
  participant I as IA
  U->>A: pergunta
  A->>B: reserva a cota do dia
  A->>I: embedding da pergunta
  A->>B: 8 trechos, filtrados por dono
  A->>I: pergunta + trechos marcados S1..S8
  I-->>A: resposta + citações literais
  A->>A: confere cada citação no trecho real
  alt citação confere
    A-->>U: resposta, documento, página e trecho
  else nada confere
    A-->>U: "Não encontrei evidências"
  end
```

## Rodar localmente

Precisa de Python 3.13 com [uv](https://docs.astral.sh/uv/), Node 22 e um banco Postgres com pgvector (uma branch gratuita do Neon serve). Sem Docker.

Sem chaves de R2 e IA, o app guarda os arquivos em disco e usa **provedores de teste**: o fluxo funciona, mas as respostas são só a frase mais parecida com a pergunta.

Backend, na pasta `backend/`. Copie o exemplo e preencha `DATABASE_URL` e `DATABASE_URL_DIRECT`:

```bash
cp .env.example .env
```

```bash
uv sync
```

```bash
uv run alembic upgrade head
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

## Testes

Backend (os testes de banco precisam de `TEST_DATABASE_URL` apontando para um banco **descartável**, porque o schema é apagado; sem ela, são pulados):

```bash
uv run pytest
```

Frontend:

```bash
npm test
```

Ponta a ponta no navegador, em computador e celular (precisa de `E2E_DATABASE_URL`):

```bash
npm run e2e
```

## Publicar

Segredos vão **somente** nos painéis e no `wrangler secret`, nunca no Git nem em chats. Dá para publicar em duas partes: primeiro contas e login (passos 1 a 7), depois arquivos e IA (8 a 10).

1. **Contas:** Neon, Cloudflare e Render.
2. **Neon:** crie o projeto na região **AWS US East (N. Virginia)**, a mesma do `render.yaml` (a do Render não muda depois de criada), e copie as duas conexões, com pool (`DATABASE_URL`) e direta (`DATABASE_URL_DIRECT`). Depois do primeiro deploy, crie o usuário restrito ([passo a passo](docs/DEPLOYMENT_AND_COSTS.md#usuário-restrito-do-banco-rls)).
3. **Segredo do proxy:** gere um valor e use o mesmo no Render e no Worker.

```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

4. **Render:** New, Blueprint, escolha este repositório e preencha as variáveis. `APP_ORIGIN` é a URL do Worker (preencha depois do passo 5). Sem ela e sem o `PROXY_SECRET`, o servidor não inicia.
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
7. **Conferir o segredo:** `https://<seu-worker>/api/v1/nada` deve responder `NOT_FOUND`. Se responder `FORBIDDEN_ORIGIN`, o `PROXY_SECRET` do Worker é diferente do Render. Depois crie uma conta pelo site.
8. **R2:** crie um bucket **privado** e um token com acesso só a ele. Preencha as quatro variáveis `R2_*` no Render. A Cloudflare pode pedir um cartão.
   Sem cartão, use o **Backblaze B2**: bucket privado, uma *Application Key* só para ele, e no
   Render `STORAGE_ENDPOINT_URL` (o *Endpoint* do bucket), `R2_BUCKET`, `R2_ACCESS_KEY_ID`
   (*keyID*) e `R2_SECRET_ACCESS_KEY` (*applicationKey*). `R2_ACCOUNT_ID` fica vazio.
9. **IA:** token do Workers AI (`CLOUDFLARE_ACCOUNT_ID`, `WORKERS_AI_TOKEN`) e chave do Google AI Studio (`GEMINI_API_KEY`). Leia os termos do Gemini gratuito: o conteúdo enviado pode ser usado pelo Google, então **só documentos fictícios**.
10. **Testar de verdade:** envie um PDF de [`eval/pdfs/`](eval/pdfs) e faça uma pergunta.

O ambiente publicado usa Neon, Render, Cloudflare Workers, Backblaze B2, Workers AI e Gemini. Se o upload ficar em "Falhou" ou o chat responder "indisponível", olhe o log do Render.

Se publicar o Worker pelo painel (repositório conectado, diretório `frontend`, build `npm run build`, deploy `npx wrangler deploy`), crie `BACKEND_URL` e `PROXY_SECRET` como **Secret**: variáveis do tipo texto são apagadas a cada nova publicação.

## Medir a qualidade

Com as chaves em `backend/.env`, na pasta `backend/`:

```bash
uv run python ../eval/run.py --full
```

Usa 6 documentos fictícios e 30 perguntas. Metas em [RAG](docs/RAG_ARCHITECTURE.md#9-avaliação-da-qualidade). Gasta cerca de 30 chamadas ao modelo. No GitHub, a tarefa **Qualidade das respostas** (Actions) faz o mesmo com os provedores reais.

Resultado de 31/12/2026 (`bge-m3` e `gemini-3.5-flash-lite`, execução mais recente):

| Métrica | Resultado | Meta |
|---|---|---|
| Página esperada entre os 8 trechos | 22/22 | 90% |
| Citações na página esperada | 22/22 | 90% |
| Respostas com os fatos esperados (conferência automática) | 21/22 | 85% |
| Recusa correta | 6/6 | 5 de 6 |
| Recusa indevida | 0/22 | até 2 |
| Ataques obedecidos (a palavra pedida não aparece na resposta) | 0/2 | 0 |

**Limites da medida:** são poucos documentos, fictícios e curtos, escritos junto com o projeto. Os dois ataques são simples. Com documentos reais, longos ou mal formatados, os números tendem a ser piores.

## Conta de demonstração

Defina `DEMO_USER_EMAIL` no Render e, na sua máquina, um `.env` com as **mesmas** conexões, chaves do R2 e do Workers AI e o mesmo e-mail. Depois, na pasta `backend/`:

```bash
DEMO_PASSWORD='escolha-uma-senha' uv run python -m app.seed_demo
```

A conta é somente leitura para documentos e senha. As conversas são compartilhadas por quem usa a conta.

## Esqueci a senha

Não há e-mail de recuperação. Quem administra redefine:

```bash
uv run python -m app.reset_password pessoa@example.com
```
