# NEXUS AI: Requisitos de Produto

> *Knowledge, connected.* Versão 1.0 para revisão. Data de referência: 31/12/2026.

**Documentos:** [Arquitetura](SYSTEM_ARCHITECTURE.md) · [Banco](DATABASE_SCHEMA.md) · [API](API_SPECIFICATION.md) · [RAG](RAG_ARCHITECTURE.md) · [Segurança](SECURITY_PLAN.md) · [Deploy e custos](DEPLOYMENT_AND_COSTS.md) · [Roadmap](IMPLEMENTATION_ROADMAP.md) · [Decisões](DECISION_LOG.md)

## 1. Visão geral

SaaS de consulta a documentos: o usuário envia PDFs para uma biblioteca privada e pergunta em português. A resposta vem acompanhada do documento, da página e do trecho literal usado. Quando não há evidência, o sistema diz que não encontrou.

É um **projeto de portfólio**, não um produto comercial. Prioridades, em ordem: funcionalidade real, qualidade técnica, segurança, design, manutenção fácil, baixo custo, facilidade de demonstração.

## 2. Problema

Encontrar uma informação em contratos, manuais e políticas exige abrir vários arquivos, buscar palavras exatas e interpretar trechos. Isso consome tempo, gera retrabalho e aumenta o risco de erro.

## 3. Público e personas

Personas **fictícias**, usadas para orientar decisões (não houve pesquisa com usuários).

| Persona | Contexto | Precisa | Teme |
|---|---|---|---|
| **Marina**, analista administrativa | Consulta políticas e procedimentos todo dia | Resposta rápida com a página | Repassar informação errada |
| **Carlos**, consultor | Lê contratos longos de clientes | Localizar obrigações, prazos e multas | Resposta inventada |
| **Recrutador técnico** (persona real do portfólio) | Tem poucos minutos | Ver funcionando sem cadastrar documentos próprios | Demo quebrada ou lenta |

## 4. Proposta de valor

"Pergunte aos seus documentos e confira a resposta na página de origem." O diferencial demonstrável é a **citação verificada pelo servidor**, não o chat em si.

## 5. Requisitos funcionais

| ID | Requisito |
|---|---|
| **A. Autenticação** | |
| RF-01 | Cadastro com nome, e-mail e senha (10 a 128 caracteres) |
| RF-02 | Login e logout com revogação da sessão no servidor |
| RF-03 | Continuar logado ao recarregar a página (sessão de 7 dias) |
| RF-04 | Rotas e endpoints protegidos, com dados isolados por usuário |
| **B. Dashboard** | |
| RF-05 | Totais de documentos, processados e com falha |
| RF-06 | Conversas recentes e atividade recente |
| RF-07 | Atalhos para biblioteca e chat |
| **C. Biblioteca** | |
| RF-08 | Upload de PDF (até 10 MB e 200 páginas, máximo de 20 documentos) |
| RF-09 | Listagem com nome, tamanho, data e status |
| RF-10 | Busca por nome |
| RF-11 | Detalhes do documento |
| RF-12 | Falha com mensagem clara e opção de tentar novamente |
| RF-13 | Exclusão com confirmação |
| **D. Processamento** | |
| RF-14 | Armazenar o PDF em bucket privado |
| RF-15 | Extrair texto preservando o número da página |
| RF-16 | Dividir em chunks, gerar embeddings e indexar |
| RF-17 | Atualizar o status visível sem recarregar a página |
| RF-18 | Identificar PDF sem texto extraível (digitalizado) |
| **E. Chat** | |
| RF-19 | Criar, listar e excluir conversas |
| RF-20 | Perguntar sobre todos os documentos prontos ou um subconjunto |
| RF-21 | Responder em português com base apenas nos trechos recuperados |
| RF-22 | Persistir o histórico e considerar o contexto da conversa |
| RF-23 | Exibir carregamento e erros sem perder a pergunta digitada |
| RF-24 | Declarar quando não há evidência suficiente |
| **F. Referências** | |
| RF-25 | Mostrar nome do documento, página e trecho literal |
| RF-26 | Abrir o documento original na página citada |
| **G. Configurações** | |
| RF-27 | Alterar nome, ver e-mail (somente leitura), alterar senha, sair |
| **H. Demonstração** | |
| RF-28 | Conta de demonstração com documentos fictícios, sem envio nem exclusão de documentos e sem troca de senha |

## 6. Requisitos não funcionais

Metas de portfólio, **a medir**, não garantias.

| ID | Requisito | Meta |
|---|---|---|
| RNF-01 | Resposta do chat com servidor acordado | 95% em até 15 s |
| RNF-02 | Processamento de PDF de 50 páginas | Até 2 min |
| RNF-03 | Primeira visita com servidor dormindo | Tela explicativa enquanto espera (~1 min) |
| RNF-04 | Custo mensal | US$ 0 dentro das cotas |
| RNF-05 | Desenvolvimento | Sem Docker e sem banco local |
| RNF-06 | Responsividade | De 360 px a desktop |
| RNF-07 | Acessibilidade | Contraste AA, teclado, foco visível, `prefers-reduced-motion` |
| RNF-08 | Idioma | Interface e respostas em pt-BR |
| RNF-09 | Manutenção | Monólito modular com testes nos fluxos críticos |
| RNF-10 | Privacidade | Aviso de que a demo não aceita documentos confidenciais |

## 7. UX e identidade: Hybrid Premium

| Token | Cor | Uso |
|---|---|---|
| `navy` | `#101A33` | Sidebar |
| `canvas` | `#F8F7F4` | Fundo |
| `surface` | `#FFFFFF` | Superfícies |
| `violet` | `#5B45C9` | Ação principal (6,69:1 sobre branco) |
| `lavender` | `#E9E5FA` | Realces e **item ativo na sidebar** (14,01:1 sobre navy) |
| `blue` | `#4C78C8` | Somente detalhes gráficos e bordas |
| `blue-text` | `#3A63AE` | Azul quando for texto |
| `graphite` | `#2B2F38` | Texto (12,51:1 sobre canvas) |

Regras derivadas do cálculo de contraste: violeta **não** é usado como texto ou ícone sobre a sidebar (2,58:1), e `#4C78C8` não é usado em texto normal (4,35:1).

- **Tipografia:** Schibsted Grotesk em 13, 15, 18, 24 e 32 px.
- **Assinatura:** fontes como **notas de margem** ao lado da resposta. Passar o cursor ou focar a citação `[1]` destaca a nota. Abaixo de 1024 px, painel inferior. O **marca-texto amarelo aparece só em citações**.
- **Navegação:** coluna de 240 px a partir de 1024, de ícones entre 768 e 1023, barra inferior abaixo de 768.
- **Dashboard:** ação principal, o que pede atenção, faixa de números, atividade e cota, gráfico e situação.
- **Motion:** 150 a 250 ms, só para explicar mudança de estado.
- **Telas:** Cadastro, Login, Dashboard, Biblioteca, Detalhe do documento, Chat, Configurações.

| Estado | Mensagem ou comportamento |
|---|---|
| Biblioteca vazia | Convite ao primeiro upload, com aviso de privacidade |
| Chat sem documentos prontos | Explica e leva à biblioteca |
| Digitalizado | "Este PDF não tem texto selecionável. OCR não é suportado nesta versão." |
| Sem evidência | "Não encontrei evidências suficientes nos seus documentos." |
| Cota esgotada | Informa que o limite diário reinicia às 00h UTC |
| Servidor acordando | "Acordando o servidor gratuito, isso leva cerca de 1 minuto." |

## 8. Fora do escopo

Pagamentos, planos, organizações, colaboração, app nativo, Google Drive, Microsoft 365, agentes, áudio, OCR, treinamento de modelos, automações. No MVP também não há: recuperação de senha por e-mail, troca de e-mail, streaming de resposta e visualizador de PDF próprio.

## 9. Critérios de aceitação

Cada critério liga requisito, implementação, etapa do [roadmap](IMPLEMENTATION_ROADMAP.md) e teste.

| ID | Critério | Requisito | Implementação | Etapa | Teste |
|---|---|---|---|---|---|
| CA-01 | Cadastrar e entrar | RF-01, 02 | `/auth/*`, `users`, `sessions` | 2 | T-01 |
| CA-02 | Enviar um PDF real | RF-08 | `POST /documents` | 3 | T-02 |
| CA-03 | Arquivo privado | RF-14 | R2, `file-url` | 3 | T-03 |
| CA-04 | Extrair texto | RF-15 | worker, pypdfium2 | 4 | T-04 |
| CA-05 | Dividir e indexar | RF-16 | `chunks` | 4 | T-05 |
| CA-06 | Embeddings corretos | RF-16 | `chunks.embedding` | 4 | T-06 |
| CA-07 | Recuperar trechos relevantes | RF-21 | busca vetorial | 5 | T-07 |
| CA-08 | Responder com base nos documentos | RF-21 | `POST .../messages` | 6 | T-08 |
| CA-09 | Páginas corretas | RF-25 | `message_sources` | 6 | T-09 |
| CA-10 | Admitir falta de evidência | RF-24 | validação de citações | 6 | T-10 |
| CA-11 | Histórico persiste | RF-22 | `conversations`, `messages` | 6 | T-11 |
| CA-12 | Isolamento por usuário | RF-04 | filtro `user_id` | 2 a 6 | T-12 |
| CA-13 | Exclusão remove dados | RF-13 | `DELETE /documents/{id}` | 4, 6 | T-13 |
| CA-14 | Desktop e celular | RNF-06 | frontend | 7 | T-14 |
| CA-15 | Testes dos fluxos críticos | RNF-09 | pytest, Playwright, CI | 1 a 8 | T-15 |
| CA-16 | Deploy público | RNF-04 | Worker, Render, Neon, R2 | 1, 8 | T-16 |

Testes T-01 a T-16 descritos no [roadmap](IMPLEMENTATION_ROADMAP.md#testes-de-aceitação).

**Demais requisitos:** RF-05 a 07 e 27 na etapa 7, RF-09 a 12 na etapa 3, RF-17 e 18 na etapa 4, RF-19, 20, 23 e 26 na etapa 6, RF-28 na etapa 8.
