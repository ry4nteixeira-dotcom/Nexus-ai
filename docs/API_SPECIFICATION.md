# Especificação da API

Base `/api/v1`. JSON em UTF-8, datas ISO 8601 em UTC, IDs UUID. O FastAPI publica o OpenAPI, de onde os tipos TypeScript são gerados.

## 1. Regras gerais

- **Autenticação:** cookie de sessão `HttpOnly`, `Secure`, `SameSite=Lax`, validade de 7 dias. Em produção o nome é `__Host-session`.
- **CSRF:** métodos que alteram estado exigem `Origin` igual a `APP_ORIGIN`.
- **Proxy:** o backend exige `X-Proxy-Secret`, exceto em `GET /health`.
- **Propriedade:** recurso inexistente ou de outro usuário responde o mesmo **404**.
- **Paginação:** `?limit=` (1 a 50, padrão 20) e `?offset=`. Resposta `{ "items": [], "total": 0 }`.

### Formato de erro

```json
{ "error": { "code": "FILE_TOO_LARGE", "message": "O arquivo excede 10 MB.", "request_id": "b3f1c2" } }
```

| HTTP | `code` | Quando |
|---|---|---|
| 401 | `UNAUTHENTICATED` | Sem sessão válida |
| 401 | `INVALID_CREDENTIALS` | Login ou senha atual incorretos |
| 403 | `FORBIDDEN_ORIGIN` | `Origin` ou segredo do proxy inválido |
| 403 | `REGISTRATION_CLOSED` | `MAX_USERS` atingido |
| 403 | `DEMO_READ_ONLY` | Conta de demonstração tentando enviar, excluir ou reprocessar documento, excluir conversa, trocar nome ou senha, ou excluir a conta |
| 422 | `WEAK_PASSWORD` | Senha comum, sequência ou repetição, no cadastro ou na troca |
| 422 | `PDF_TOO_COMPLEX` | Ler o PDF passaria da memória ou do tempo permitidos |
| 422 | `ANSWER_TOO_LONG` | A resposta do modelo passou do limite de saída |
| 503 | `SERVER_BUSY` | Muitos envios ao mesmo tempo; tentar de novo |
| 404 | `NOT_FOUND` | Recurso ausente ou alheio |
| 409 | `EMAIL_TAKEN` | E-mail já cadastrado |
| 409 | `DUPLICATE_DOCUMENT` | Mesmo arquivo já enviado |
| 409 | `DOCUMENT_LIMIT_REACHED` | 20 documentos |
| 409 | `STORAGE_LIMIT_REACHED` | `MAX_TOTAL_CHUNKS` atingido |
| 409 | `INVALID_STATE` | Ex.: retry de documento que não está `failed` |
| 409 | `NO_READY_DOCUMENTS` | Pergunta sem documento pronto |
| 413 | `FILE_TOO_LARGE` | Acima de 10 MB |
| 415 | `INVALID_FILE_TYPE` | Não é PDF |
| 422 | `VALIDATION_ERROR` | Campos inválidos |
| 422 | `PDF_CORRUPTED`, `PDF_ENCRYPTED`, `TOO_MANY_PAGES` | Validação do upload |
| 429 | `RATE_LIMITED` | Tentativas demais de login ou cadastro |
| 429 | `QUOTA_EXCEEDED` | Cota diária |
| 503 | `AI_UNAVAILABLE` | Provedor de IA indisponível ou limitando, com `Retry-After` |
| 503 | `STORAGE_UNAVAILABLE` | Falha no R2 |
| 503 | `BACKEND_UNAVAILABLE` | Gerado pelo Worker quando o backend não responde |
| 500 | `INTERNAL_ERROR` | Erro não previsto, sem detalhes internos |

`documents.error_code` (falhas assíncronas, não são erros HTTP): `NO_EXTRACTABLE_TEXT`, `TEXT_TOO_LARGE`, `EMBEDDING_FAILED`, `PROCESSING_FAILED`.

## 2. Endpoints

| Método | Caminho | Auth | Sucesso | Erros específicos |
|---|---|---|---|---|
| GET | `/health` | não | 200 | |
| POST | `/auth/register` | não | 201 | `EMAIL_TAKEN`, `REGISTRATION_CLOSED`, `RATE_LIMITED` |
| POST | `/auth/login` | não | 200 | `INVALID_CREDENTIALS`, `RATE_LIMITED` |
| POST | `/auth/logout` | sim | 204 | |
| POST | `/account/delete` | sim | 204 | `INVALID_CREDENTIALS`, `DEMO_READ_ONLY`, `RATE_LIMITED`, `STORAGE_UNAVAILABLE` |
| GET | `/auth/me` | sim | 200 | |
| PATCH | `/account` | sim | 200 | |
| POST | `/account/password` | sim | 204 | `INVALID_CREDENTIALS` |
| GET | `/dashboard` | sim | 200 | |
| GET | `/documents` | sim | 200 | |
| POST | `/documents` | sim | 202 | ver upload |
| GET | `/documents/{id}` | sim | 200 | |
| DELETE | `/documents/{id}` | sim | 204 ou 202 | |
| POST | `/documents/{id}/retry` | sim | 202 | `INVALID_STATE` |
| GET | `/documents/{id}/file-url` | sim | 200 | `STORAGE_UNAVAILABLE` |
| GET | `/conversations` | sim | 200 | |
| POST | `/conversations` | sim | 201 | |
| GET | `/conversations/{id}` | sim | 200 | |
| DELETE | `/conversations/{id}` | sim | 204 | |
| POST | `/conversations/{id}/messages` | sim | 201 | `NO_READY_DOCUMENTS`, `QUOTA_EXCEEDED`, `AI_UNAVAILABLE` |

## 3. Contratos

### Auth e conta

```json
POST /auth/register
{ "name": "Marina", "email": "marina@example.com", "password": "frase-longa-123" }

201
{ "id": "7a0e...", "name": "Marina", "email": "marina@example.com" }
```

`register` e `login` definem o cookie. `login` recebe `email` e `password`; `me` devolve o mesmo objeto de usuário. Todo objeto de usuário traz também `is_demo`. `PATCH /account` recebe `{ "name": "..." }`. `POST /account/password` recebe `{ "current_password": "...", "new_password": "..." }` e revoga as outras sessões.

### Saúde

```json
{ "status": "ok" }
```

Não consulta o banco, para não acordar o Neon.

### Documento

```json
{
  "id": "c41d...",
  "filename": "contrato-servicos.pdf",
  "size_bytes": 842113,
  "page_count": 12,
  "status": "ready",
  "error_code": null,
  "created_at": "2026-12-31T13:00:00Z",
  "processed_at": "2026-12-31T13:00:41Z"
}
```

- `POST /documents`: `multipart/form-data` com o campo `file`. Devolve o documento com `status: "queued"`. Erros: `FILE_TOO_LARGE`, `INVALID_FILE_TYPE`, `PDF_CORRUPTED`, `PDF_ENCRYPTED`, `TOO_MANY_PAGES`, `DUPLICATE_DOCUMENT`, `DOCUMENT_LIMIT_REACHED`, `STORAGE_LIMIT_REACHED`, `QUOTA_EXCEEDED`, `STORAGE_UNAVAILABLE`.
- `GET /documents/{id}` acrescenta `pages_without_text` (inteiro, `null` enquanto não estiver `ready`), calculado dos chunks.
- `GET /documents?q=contrato&status=ready`: busca por nome sem diferenciar maiúsculas, com `%` e `_` escapados. Não lista `deleting`.
- `GET /documents/{id}/file-url`:

```json
{ "url": "https://<conta>.r2.cloudflarestorage.com/...", "expires_at": "2026-12-31T13:05:00Z" }
```

### Conversas e mensagens

`GET /conversations` lista só conversas com pelo menos uma pergunta respondida. `POST /conversations` sem corpo reaproveita uma conversa ainda vazia, se houver, e devolve `{ id, title, created_at, updated_at }` com título "Nova conversa", trocado pelos primeiros 60 caracteres da primeira pergunta. `GET /conversations/{id}` acrescenta `messages`.

```json
POST /conversations/{id}/messages
{ "content": "Quais são as obrigações da contratada?", "document_ids": null }
```

`content`: 1 a 1.000 caracteres. `document_ids`: `null` para todos, ou até 20 IDs **do próprio usuário** (um ID alheio gera 404).

```json
201
{
  "user_message": { "id": "1f...", "role": "user", "content": "Quais são as obrigações da contratada?", "created_at": "..." },
  "assistant_message": {
    "id": "9b...",
    "role": "assistant",
    "content": "A contratada deve entregar relatórios mensais [1].",
    "answerable": true,
    "created_at": "...",
    "sources": [
      {
        "position": 1,
        "deleted": false,
        "document_id": "c41d...",
        "document_name": "contrato-servicos.pdf",
        "page_number": 4,
        "excerpt": "A CONTRATADA obriga-se a entregar relatórios mensais"
      }
    ]
  }
}
```

- Sem evidência: `answerable: false`, `sources: []` e o texto padrão.
- Fonte de documento excluído: `deleted: true` e os demais campos `null`, exceto `position`.
- Falha: nada é gravado, a cota é devolvida e o frontend mantém o texto digitado.

### Dashboard

```json
{
  "documents": { "total": 6, "ready": 5, "failed": 1, "pending": 0 },
  "pages": 42,
  "answers": { "with_source": 12, "refused": 3 },
  "usage": [ { "day": "2026-12-31", "questions": 4, "uploads": 1 } ],
  "quota": { "questions": { "used": 4, "limit": 20 }, "uploads": { "used": 1, "limit": 5 } },
  "recent_conversations": [ { "id": "...", "title": "...", "updated_at": "..." } ],
  "recent_activity": [ { "type": "document_ready", "label": "contrato-servicos.pdf", "target_id": "...", "at": "..." } ]
}
```

`pages` soma as páginas dos documentos prontos. `usage` traz sempre os últimos 14 dias (UTC), do mais antigo ao atual.

`type`: `document_uploaded`, `document_ready`, `document_failed`, `conversation_updated`. Derivado das tabelas, sem log de auditoria.

## 4. Cotas

| Limite | Valor | Janela |
|---|---|---|
| Perguntas por usuário | 20 | dia UTC |
| Uploads por usuário | 5 | dia UTC |
| Perguntas globais | 200 | dia UTC |
| Login | 5 tentativas por IP e e-mail, e 20 por IP | 15 min |
| Envio de arquivo (inclusive recusado) | 30 por usuário | 1 h |
| Nova tentativa de processamento | 5 por usuário | 1 h |
| Perguntas tentadas (teto sem estorno) | 40 por usuário e 300 no total | 24 h |
| Cadastro | 3 por IP | 1 h |

Reserva atômica da cota (sem linha retornada significa esgotada):

```sql
INSERT INTO usage_daily (user_id, day, questions) VALUES (:user_id, :day, 1)
ON CONFLICT (user_id, day) DO UPDATE SET questions = usage_daily.questions + 1
  WHERE usage_daily.questions < 20
RETURNING questions;
```

O teto global é a soma do dia; em concorrência pode passar por poucas unidades, o que é aceitável aqui.
