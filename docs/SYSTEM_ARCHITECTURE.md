# Arquitetura do Sistema

## 1. Visão geral

Monólito modular em FastAPI, frontend React servido por um Cloudflare Worker e serviços gerenciados. Sem Docker, Redis, fila externa ou microserviços.

```mermaid
flowchart LR
  U[Navegador] -->|HTTPS| W[Cloudflare Worker<br/>assets React + proxy /api]
  W -->|X-Proxy-Secret| A[FastAPI no Render<br/>1 processo: API + thread worker]
  A --> N[(Neon PostgreSQL<br/>+ pgvector)]
  A -->|PUT e DELETE| R[(Cloudflare R2<br/>bucket privado)]
  A -->|embeddings| E[Workers AI bge-m3]
  A -->|geração| G[Gemini 3.5 Flash-Lite]
  U -.->|GET com URL assinada| R
```

## 2. Responsabilidades

| Camada | Faz | Não faz |
|---|---|---|
| React | Telas, navegação, estados, polling de status | Autorizar, guardar segredos, validar citações |
| Worker | Servir arquivos estáticos, repassar `/api/*`, cabeçalhos de segurança | Regra de negócio |
| FastAPI | Autenticação, autorização, validação, RAG, cotas | Servir o frontend |
| Thread worker | Extrair, dividir, gerar embeddings, indexar | Atender requisições |
| Neon | Dados, vetores, fila de processamento | Armazenar PDFs |
| R2 | PDFs | Acesso público |

## 3. Estrutura do repositório

```text
nexus-ai/
  backend/
    app/
      main.py            # cria a app, inicia o worker
      core/              # config, db, erros, segurança, limites
      auth/              # router, service, models, schemas
      documents/         # router, service, models, schemas, pdf
      processing/        # worker, chunking
      rag/               # retrieval, prompt, citations, service
      chat/              # router, service, models, schemas
      dashboard/         # router
      providers/         # llm, embeddings, storage (real e falso)
    migrations/          # Alembic
    tests/
  frontend/
    src/  app/ features/ components/ lib/api/
    worker/index.ts      # proxy /api
    wrangler.jsonc
  eval/                  # PDFs fictícios, perguntas, script
  docs/
```

Regra de dependência: `router → service → models`. Routers não montam SQL. Services recebem `user_id` como argumento obrigatório. Provedores externos ficam atrás de interfaces.

```python
class EmbeddingProvider(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...

class LLMProvider(Protocol):
    def generate_json(self, system: str, user: str, schema: dict) -> dict: ...

class Storage(Protocol):
    def put(self, key: str, data: bytes) -> None: ...
    def get(self, key: str) -> bytes: ...
    def delete(self, key: str) -> None: ...
    def signed_url(self, key: str, filename: str, seconds: int) -> str: ...
```

## 4. Fluxos

### 4.1 Upload e processamento

```mermaid
sequenceDiagram
  participant B as Navegador
  participant A as FastAPI
  participant R as R2
  participant D as Neon
  participant K as Thread worker
  participant E as Workers AI
  B->>A: POST /documents (multipart)
  A->>A: validar tamanho, assinatura, abertura, páginas, hash
  A->>R: put users/{user_id}/{document_id}.pdf
  A->>D: inserir documento (queued)
  A-->>B: 202 com o documento
  A->>K: sinal (threading.Event)
  K->>D: reservar com FOR UPDATE SKIP LOCKED (processing)
  K->>R: baixar o PDF
  K->>K: extrair por página e dividir
  K->>E: embeddings em lotes
  K->>D: gravar chunks e status ready (uma transação)
  B->>A: GET /documents (polling a cada 3 s enquanto houver pendente)
```

### 4.2 Pergunta

```mermaid
sequenceDiagram
  participant B as Navegador
  participant A as FastAPI
  participant D as Neon
  participant E as Workers AI
  participant G as Gemini
  B->>A: POST /conversations/{id}/messages
  A->>D: conferir sessão, dono e reservar cota
  opt há histórico
    A->>G: reescrever a pergunta
  end
  A->>E: embedding da pergunta
  A->>D: top 8 filtrando user_id e status ready
  A->>G: instruções + fontes S1..S8 + pergunta
  G-->>A: JSON com answer e citations
  A->>A: validar citações contra os trechos
  A->>D: salvar pergunta, resposta e fontes
  A-->>B: 201 com as duas mensagens
```

A conexão com o banco **não fica aberta** durante as chamadas de IA: a busca termina, a sessão é liberada e uma nova transação salva o resultado.

## 5. Processamento assíncrono

| Opção | Avaliação |
|---|---|
| Processar na requisição | Trava o upload e arrisca timeout |
| `BackgroundTasks` | Roda no mesmo processo e perde a tarefa num reinício ([docs](https://fastapi.tiangolo.com/tutorial/background-tasks/)) |
| **Tabela como fila + thread** (escolhida) | Persistente, sem serviço novo |
| Render Background Worker | Sem plano gratuito ([Render](https://render.com/docs/free)) |
| Celery + Redis | Duas peças a mais para um problema que não temos |

### Estados

```mermaid
stateDiagram-v2
  [*] --> queued: upload aceito
  queued --> processing: worker reserva
  processing --> ready: chunks gravados
  processing --> failed: erro definitivo ou 3 tentativas
  processing --> queued: lease expirou
  failed --> queued: retry
  queued --> deleting: excluir
  processing --> deleting: excluir
  ready --> deleting: excluir
  failed --> deleting: excluir
  deleting --> [*]: R2 e linha removidos
```

### Regras

1. **Reserva:** `SELECT ... FOR UPDATE SKIP LOCKED`, `attempts + 1`, `lease_until = agora + 5 min`, renovado a cada lote.
2. **Tentativas:** se `attempts > 3`, vira `failed` com `PROCESSING_FAILED`. Isso interrompe o ciclo de um PDF que derrube o processo por falta de memória.
3. **Sem polling no banco:** a thread dorme num `threading.Event`. Ao iniciar, processa pendências. Se existir um `lease_until` futuro (reinício no meio de um trabalho), dorme até esse instante. Assim o Neon pode suspender.
4. **Corrida com exclusão:** antes de gravar chunks, a transação bloqueia a linha e confirma `status = 'processing'`. Se virou `deleting`, descarta o trabalho.
5. **PDFium não é thread-safe** ([pypdfium2](https://github.com/pypdfium2-team/pypdfium2)): toda chamada, na validação do upload e no worker, passa por um único `PDFIUM_LOCK`.
6. **Um processo só:** `uvicorn --workers 1`.

**Limitações assumidas:** CPU e RAM compartilhadas com a API; reinício recomeça o documento; se o serviço dormir com fila pendente, o trabalho continua na próxima visita.

## 6. Upload, download e exclusão

**Upload pelo backend.** Com 10 MB, permite validar os bytes antes de armazenar. URL pré-assinada de upload exigiria CORS, confirmação e limpeza de órfãos (e o R2 não suporta POST assinado, [docs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)).

Ordem: validar, gravar no R2, inserir a linha. Se o insert falhar, apagar o objeto. Uma queda entre os dois passos pode deixar um órfão; um script de limpeza compara bucket e banco.

**Download.** O backend confere o dono e devolve URL GET assinada de 5 minutos. O frontend abre uma aba em branco no clique e depois define o endereço com `#page=N`, para não ser bloqueada como pop-up.

**Exclusão.** Marcar `deleting` (sai das buscas na hora), apagar no R2, anonimizar as fontes e apagar a linha (chunks em cascata). Se o R2 falhar, a API responde 202 e a remoção é repetida na inicialização ou na próxima exclusão.

## 7. Comunicação e erros

- Tudo sob `/api/v1`, mesma origem, sem CORS.
- Cada requisição recebe um `request_id` presente no log e na resposta de erro.
- Chamadas externas com timeout (embeddings 20 s, LLM 30 s) e uma repetição para 429 ou 5xx.
- O frontend chama `GET /api/v1/health` ao abrir, para detectar o servidor dormindo.

## 8. Como explicar numa entrevista

- **Por que monólito?** Um desenvolvedor, baixo volume. Os módulos dão a separação sem o custo de rede.
- **Por que proxy no Worker?** O navegador vê uma única origem, então o cookie é `HttpOnly` e de primeira parte.
- **Por que a tabela como fila?** O estado já precisa estar no banco. `SKIP LOCKED` evita que dois consumidores peguem o mesmo item se um dia houver mais de um.
- **O que mudaria com escala?** Worker em processo separado, fila dedicada, índice HNSW e rate limit compartilhado.
