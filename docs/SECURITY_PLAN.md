# Plano de Segurança

Nível adequado a um portfólio público: proteger contas, documentos, cotas e segredos. Não há certificação nem auditoria externa.

## 1. Fronteiras de confiança

```mermaid
flowchart LR
  N[Navegador<br/>não confiável] --> W[Worker]
  W --> A[API<br/>decide tudo]
  A --> D[(Banco)]
  A --> S[(R2)]
  A --> IA[Provedores de IA<br/>saída não confiável]
  PDF[Conteúdo do PDF<br/>não confiável] --> A
```

## 2. Autenticação

- **Senhas:** Argon2id via `pwdlib` ([FastAPI](https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/)), no mínimo 19 MiB, 2 iterações, paralelismo 1 ([OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)). 10 a 128 caracteres, sem regras de composição, recusando senhas comuns, sequências e repetições ao criar ou trocar (`WEAK_PASSWORD`).
- **Sessão:** token de 256 bits (`secrets.token_urlsafe(32)`), no banco só o SHA-256, validade de 7 dias, apagado no logout. Sessões expiradas são removidas no login.
- **Troca de senha:** exige a atual e revoga as outras sessões. 5 tentativas por conta a cada 15 minutos.
- **Tentativas de login:** 5 por IP e e-mail, 20 por IP e 20 por e-mail (de qualquer IP) a cada 15 minutos. A conta de demonstração, cuja senha é pública, fica fora do limite por e-mail.
- **Login:** mesma mensagem e tempo semelhante para e-mail inexistente (verificar contra um hash fictício).
- **Cadastro:** informa `EMAIL_TAKEN`. Isso permite descobrir se um e-mail existe; aceito por usabilidade e mitigado pelo limite de tentativas.
- **Sem recuperação de senha:** não há serviço de e-mail. O dono do projeto redefine por script se necessário.

## 3. Autorização

- `user_id` vem **somente** da sessão. Nenhum endpoint o aceita como parâmetro.
- Toda consulta de recurso filtra por `id` **e** `user_id`; alheio responde 404.
- A busca vetorial filtra no SQL, e a FK composta impede chunk com dono errado.
- Chave do R2 é montada pelo servidor (`users/{user_id}/{document_id}.pdf`), sem usar o nome do arquivo.
- **Row-Level Security** como segunda camada: `documents`, `chunks`, `conversations`, `messages`, `message_sources` e `usage_daily` só mostram as linhas do usuário da transação (`app.user_id`, definido a partir da sessão). Sem usuário definido, nada aparece. O filtro nas consultas continua.
- `users` e `sessions` ficam fora: são consultadas antes de se saber quem pede.
- O que precisa olhar todas as contas (fila, limpeza de excluídos, tetos globais) passa por funções `SECURITY DEFINER` que devolvem só totais e identificadores.
- A proteção vale quando o site conecta como `nexus_app` ([script](../backend/scripts/create_app_role.sql)); o dono do banco a ignora. Em produção a API não sobe com um papel que a ignore.

## 4. Navegador e rede

| Controle | Valor |
|---|---|
| Cookie | `__Host-session`, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` |
| CSRF | `SameSite` mais verificação de `Origin` |
| Proxy | `X-Proxy-Secret` comparado em tempo constante. O Worker sobrescreve esse cabeçalho e o `X-Client-IP` (a partir de `CF-Connecting-IP`) |
| CSP | `default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; img-src 'self' data:` |
| Outros | `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, HSTS |

## 5. Upload

1. Limite de 10 MB aplicado durante a leitura, sem confiar no `Content-Length`.
2. Assinatura `%PDF-` nos primeiros bytes. Extensão e MIME do cliente não bastam.
3. Abertura real com pypdfium2, recusando senha e arquivo corrompido.
4. Máximo de 200 páginas e 1.000 chunks.
5. SHA-256 contra duplicados.
6. Nome do arquivo tratado como texto: sem caminho, sem caracteres de controle.
7. Nada do PDF é executado.

**Residual:** parsers de PDF podem ter falhas. Manter a biblioteca atualizada. Não há antivírus: o arquivo só volta para o próprio dono.

**Leitura do PDF em processo separado.** Um arquivo de poucos KB pode exigir gigabytes. Por isso o PDFium roda em outro processo, com 256 MB de memória e tempo limitado, um de cada vez, sem herdar as variáveis de ambiente do servidor (chaves e banco). Isso reduz o que um parser comprometido recebe, mas não é um isolamento completo: o processo roda com o mesmo usuário. O estouro derruba só esse processo. No servidor, no máximo 10 pedidos comuns e 6 perguntas são atendidos ao mesmo tempo; o restante espera sem ocupar conexão com o banco. Em IPv6, os limites por IP valem para a rede /64.

## 6. Proteção dos documentos

- Bucket privado, sem domínio público.
- URL GET assinada de 5 minutos, gerada após conferir o dono. **Quem tiver a URL acessa até expirar**, por isso é curta e não é registrada em log.
- Credenciais do R2 restritas ao bucket.
- **Exclusão:** remove objeto, chunks, embeddings e trechos citados. O texto das respostas permanece no histórico, e a confirmação de exclusão avisa isso. Backups e janela de restauração dos provedores podem reter dados por um período.

## 7. Segurança da IA

**Prompt injection:** um PDF pode conter ordens para o modelo.

| Mitigação | Efeito |
|---|---|
| Fontes delimitadas e escapadas, com instrução de tratá-las como dados | Reduz obediência |
| Modelo sem ferramentas, sem rede, sem acesso ao banco | Limita o dano ao texto da resposta |
| Só chunks do próprio usuário | Sem vazamento entre contas |
| Resposta renderizada como texto, sem HTML, imagens ou links clicáveis | Bloqueia exfiltração por URL |
| Validação de citações | Barra fontes inventadas |

Não há defesa completa. O `injecao.pdf` entra na [avaliação](RAG_ARCHITECTURE.md#9-avaliação-da-qualidade).

**Privacidade do provedor:** no Gemini gratuito, o conteúdo é usado para melhorar produtos e pode ser lido por revisores humanos, e os termos pedem que não se envie dado sensível, confidencial ou pessoal ([termos](https://ai.google.dev/gemini-api/terms), consultado em 31/12/2026). Portanto:
- Aviso no cadastro e no upload: "Demonstração. Não envie documentos confidenciais ou com dados pessoais."
- Demonstração só com documentos fictícios.
- ⏳ **Conferir nos termos:** há indicação de que aplicações oferecidas a usuários do EEE, Suíça ou Reino Unido exigem o serviço pago. Se confirmado e esse público for relevante, usar o plano pago ou trocar de provedor.

## 8. Limites de consumo

Cotas em [API](API_SPECIFICATION.md#4-cotas). Também `MAX_USERS = 50` e `MAX_TOTAL_CHUNKS = 80000`. O limite de login e cadastro fica em memória: reinicia junto com o processo, o que é aceitável com uma instância.

Não cadastrar meio de pagamento nos provedores de IA mantém o gasto em zero: estourar a cota gera erro, não cobrança.

## 9. Segredos e logs

- Segredos apenas no Render e no Worker (`wrangler secret`). Nada com prefixo `VITE_` é secreto.
- `.env` no `.gitignore`, `.env.example` sem valores, varredura de segredos no CI e no GitHub.
- Logs com `request_id`, rota, status e duração. Nunca senha, cookie, chave, URL assinada, conteúdo de documento ou pergunta.
- Erros 500 sem stack trace para o cliente. `/docs` do FastAPI desativado em produção.
- Dependências com versões travadas e `pip-audit` e `npm audit` no CI.

## 10. Riscos e testes

| Risco | Impacto | Mitigação | Teste |
|---|---|---|---|
| Acesso a documento alheio | Alto | Filtro por dono | Dois usuários em cada endpoint e na busca |
| Vazamento de chave | Alto | Variáveis de ambiente, varredura | Verificar o bundle do frontend |
| Força bruta | Médio | Argon2id e limite | 6ª tentativa recebe 429 |
| Esgotar cotas | Médio | Cotas e tetos globais | 21ª pergunta recebe 429 |
| Upload malicioso | Médio | Validações | Arquivos falso, enorme, com senha, corrompido |
| Prompt injection | Médio | Seção 7 | `injecao.pdf` |
| CSRF | Médio | `SameSite` e `Origin` | `POST` com origem estranha recebe 403 |
| Acesso direto ao backend | Baixo | Segredo do proxy | Sem cabeçalho recebe 403 |
| Dado sensível enviado à IA | Alto | Aviso e uso só de demonstração | Revisão visual |

## 11. Verificação

Conferido em 31/12/2026, usando os controles de outro projeto do autor como referência.

| Verificação | Onde |
|---|---|
| Toda rota exige login, exceto saúde, cadastro e login | `tests/test_security.py` |
| Nenhuma rota com id alcança dado de outra conta | `tests/test_security.py` (lê as rotas do OpenAPI: rota nova sem cobertura falha) |
| Sem usuário não há linhas; sem filtro, só as próprias; não se grava para outro | `tests/test_rls.py` |
| Tabela nova sem política | `tests/test_rls.py` |
| Senha comum, limites de tentativa, conta de demonstração, ambiente do leitor de PDF | `tests/test_security.py` |
| SQL montado com texto | ruff `S608` |
| Segredos no histórico e dependências vulneráveis | CI |

## 12. Lacunas conhecidas

| Lacuna | O que falta |
|---|---|
| Quem controlar o processo da API pode definir qualquer `app.user_id` | O RLS protege contra consulta esquecida, não contra a aplicação comprometida |
| Limites de tentativa em memória: zeram quando o servidor dorme | Tabela no banco |
| A cópia do banco está sem agendamento (projeto de portfólio): perdido o banco, contas e dados vão junto | Criar o bucket e religar (docs/BACKUP.md) |
| Os PDFs não têm cópia: só o banco | Cópia periódica do bucket para outro lugar |
| Sem checagem de tipos no backend | mypy (dependência nova) |
| Sem revisão de segurança por terceiros | |

