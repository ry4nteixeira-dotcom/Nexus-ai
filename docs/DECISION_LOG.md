# Registro de Decisões

Status: **Aceita** (plano aprovado), **A confirmar** (depende de verificação), **A revisar** (detalhe acrescentado na documentação, após o plano).

## 1. Arquitetura

| ID | Decisão | Alternativas | Justificativa | Trade-off | Status |
|---|---|---|---|---|---|
| D-01 | Monólito modular FastAPI | Microserviços | Um desenvolvedor, baixo volume | Escala em bloco | Aceita |
| D-02 | Workers Static Assets | Pages | Recomendado para projetos novos ([guia](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/)) | Configurar SPA à mão | Aceita |
| D-03 | Proxy `/api` no Worker | CORS entre domínios | Cookie de primeira parte | Um salto a mais | Aceita, validar na etapa 1 |
| D-04 | Render Free | Vercel, pago | Processo persistente para o worker | Dorme e tem 512 MB | Aceita |
| D-05 | Tabela como fila + thread | `BackgroundTasks`, Celery, worker pago | Persistente e sem custo | Divide CPU com a API | Aceita |
| D-06 | Upload pelo backend | URL pré-assinada | Valida antes de armazenar | Bytes passam pela API | Aceita |
| D-07 | SQLAlchemy síncrono | Assíncrono | Mais simples de explicar | Menos concorrência | Aceita |
| D-08 | Sessão opaca no banco | JWT | Revogação real | Uma consulta por requisição | Aceita |
| D-09 | TanStack Query, sem React Hook Form e Zod no início | Todos | Só o necessário | Validação manual nos formulários | Aceita |

## 2. IA

| ID | Decisão | Alternativas | Justificativa | Trade-off | Status |
|---|---|---|---|---|---|
| D-10 | Pipeline próprio | LangChain, LlamaIndex | Aprendizado e controle | Mais código | Aceita |
| D-11 | Gemini 3.5 Flash-Lite | Groq, Haiku, GPT nano | Folga gratuita | Privacidade no plano gratuito | Aceita, limites a confirmar |
| D-12 | bge-m3 | Qwen3, Gemini, Voyage, OpenAI | Gratuito, multilíngue, sem treino | Qualidade em pt a medir | A confirmar (etapa 5) |
| D-13 | Busca exata | HNSW, IVFFlat | Recall perfeito no volume previsto | Não escala muito | Aceita |
| D-14 | Chunks de ~400 tokens por página | Cruzar páginas, por seção | Citação exata | Corte na virada | A confirmar (etapa 5) |
| D-15 | Citações literais validadas | Confiar no modelo | Sem fontes inexistentes | Pode recusar resposta boa | Aceita |
| D-16 | pypdfium2 | PyMuPDF, pypdf | Licença permissiva | Sem análise de layout | Aceita |

## 3. Produto (decisões aprovadas)

| ID | Decisão | Status |
|---|---|---|
| D-17 | Gemini gratuito com documentos fictícios e aviso de privacidade | Aceita |
| D-18 | R2, mesmo que peça cartão; senão, outro S3 compatível | A confirmar (etapa 0) |
| D-19 | Sem recuperação de senha por e-mail | Aceita |
| D-20 | Sem streaming | Aceita |
| D-21 | Conta de demonstração | Aceita |
| D-22 | Manter texto das respostas após excluir documento, removendo fontes | Aceita |

## 4. Detalhes acrescentados depois do plano

Surgiram ao detalhar a especificação. **Revise-os.**

| ID | Acréscimo | Motivo | Status |
|---|---|---|---|
| D-23 | `MAX_USERS = 50` e `MAX_TOTAL_CHUNKS = 80000` | Limites por usuário não protegem o 1 GB do Neon | A revisar |
| D-24 | Máximo de 1.000 chunks por documento | Protege memória e banco | A revisar |
| D-25 | Filtro opcional `document_ids` na pergunta | Permite perguntar sobre um contrato específico | A revisar |
| D-26 | Azul de texto `#3A63AE`; violeta fora da sidebar | `#4C78C8` dá 4,35:1 e violeta sobre marinho 2,58:1 | A revisar |
| D-27 | Conta de demonstração sem exclusão e troca de senha | Evitar vandalismo | A revisar |
| D-28 | A conta de demonstração também não envia documentos | Sem poder excluir, qualquer visitante lotaria a biblioteca compartilhada | A revisar |
| D-29 | Sem chaves de R2 ou IA a API sobe e responde 503 só nesses recursos; disco local e IA de teste só com `ENV=development` | Permite publicar em passos | A revisar |
| D-30 | CI com Postgres descartável (pgvector) em vez da branch `test` do Neon | Não exige segredo no CI | A revisar |
| D-31 | Tipos TypeScript escritos à mão, não gerados do OpenAPI | Poucos contratos; menos ferramenta | A revisar |
| D-32 | Tabelas num único `app/models.py` | Mais fácil de ler e explicar | A revisar |
| D-33 | Limite de 20 logins por IP, além de 5 por IP e e-mail | Impede testar muitos e-mails | A revisar |
| D-34 | Novo visual a partir de referência enviada: barra lateral escura, cartões tingidos, gráfico e anéis, só com dados reais. A serifada fica para marca, respostas e trechos. Substitui D-26 e a paleta anterior | Pedido do autor | Aceito |
| D-35 | Cena 3D (Three.js, sem React Three Fiber) só na tela de entrada em telas largas, carregada à parte (~133 KB comprimidos) | Identidade de portfólio sem pesar no celular nem nas telas de trabalho | A revisar |
| D-37 | Demonstração também não exclui conversas nem repete processamento; senha comum recusada; limite por e-mail | Revisão de segurança com outro projeto do autor como referência | A revisar |
| D-38 | Row-Level Security por usuário, com papel `nexus_app` e funções para o que é global | Uma consulta sem filtro deixa de vazar dados | Aceita |
| D-39 | Manter `bge-m3`, chunks e modelo atuais: a avaliação de 31/12/2026 passou em todas as metas | Sem ganho que justifique experimentos agora | Aceita |
| D-39 | Visual com foco na pergunta: caixa de pergunta abre o início, conversas em coluna lateral, fonte com aparência de página, uma busca só na biblioteca. Substitui D-34. Desenho em [specs](superpowers/specs/2026-12-31-visual-foco-na-pergunta-design.md) | Pedido do autor | Aceito |
| D-40 | Parallax na entrada (mouse) e na saudação do Início (rolagem), desligado com movimento reduzido. AgentGate, do React Bits, pede permissão antes de enviar um PDF: só desta vez ou na sessão, guardada em memória e por conta. Traz os ícones Hugeicons só para esse componente | Pedido do autor | Aceito |
| D-41 | Excluir a própria conta pede a senha. Apaga os arquivos primeiro e só então a conta: se o armazenamento falhar, a conta continua e a pessoa tenta de novo. Do uso apagado fica só o total de perguntas do dia (`closed_usage`), para o limite do site não zerar | Privacidade sem abrir um caminho para gastar a API sem limite | Aceito |
| D-42 | Redesenho completo pela referência do autor: menu lateral azul-noite, cartões sobre lavanda, violeta para ação, Plus Jakarta Sans; amarelo só no trecho citado. Substitui o visual de D-39. Página de apresentação em "/" para quem nunca entrou neste navegador, com parallax por GSAP ScrollTrigger e Three.js só em telas largas; sem movimento, tudo aparece no estado final. Exemplos da página são fixos e rotulados | Pedido do autor | Aceito |
| D-43 | Movimento da apresentação mais calmo: molas sem quique, cerca de um terço do deslocamento anterior nas peças 3D, balanço no lugar do giro contínuo e entrada gradual. Peças em lilás acetinado, sem o cubo azul | Pedido do autor | Aceito |
| D-44 | Cena da entrada refeita: folhas curvas com sombra sobem e abrem em leque, a leitura desce, o trecho é marcado linha a linha e a resposta sai dele; depois descansa e só segue o mouse. Ícone do Nexus na aba do navegador. Telas internas chegam em 280 ms e o gráfico se desenha | Pedido do autor | Aceito |
| D-45 | Entrar e criar conta aparecem sem esperar o servidor gratuito acordar; o envio feito antes disso espera e segue sozinho. As outras telas continuam esperando, porque dependem de saber quem é a pessoa | Pedido do autor | Aceito |
| D-46 | Telas de dentro refinadas. Em Perguntar, os documentos prontos são folhas atrás do campo e tocar em uma limita a pergunta a ela; o campo desce para o pé da tela ao enviar; a fonte abre em folha arrastável no celular. As folhas usam 3D de CSS, e não Three.js: texto nítido, teclado e nada a baixar no celular | Pedido do autor | Aceito |
| D-47 | Estados difíceis das telas de dentro: erro mostra o motivo e tenta novamente (Perguntar não diz mais que falta documento quando a lista não carregou), carregamento é o contorno do conteúdo, exclusão confirma em janela própria, nomes longos quebram em "_" e "-", fontes além de duas ficam recolhidas e a página do documento leva a perguntar só a ele | Crítica de design com dados difíceis | Aceito |
| D-48 | A Biblioteca abre com uma estante 3D feita dos próprios documentos: apontar a linha traz a folha para a frente, a que está em processamento fica suspensa e a fila abre um vão ao arrastar um PDF | Dá vida à tela mostrando algo verdadeiro; a lista continua fazendo tudo sozinha | O Three.js (136 KB comprimido) passa a ser baixado também nesta tela, depois da lista; mostra até 7 folhas |
| D-42 | Preparação para repositório público: a cópia do banco sai do GitHub e vai para um bucket próprio, com chave só de escrita; cabeçalhos das páginas reforçados; Dependabot mensal; política de segurança | Num repositório público, artefatos ficam à vista, e os minutos do Actions deixam de ser limitados | Aceito |
| D-49 | Foco na prova: fundo off-white, violeta só em ação e item ativo, Início sem cartões nem gráfico, página do documento com dados reais. Ajusta D-42. Na segunda passada, neutros frios, mesa de leitura em marinho e ajustes de celular. Desenho em [specs](superpowers/specs/2026-12-31-foco-na-prova-design.md) | Pedido do autor | Aceito |
| D-50 | Novo visual em todas as telas, a partir de um vídeo de referência do autor: cobalto, marinho e azul claro, títulos em DM Serif Display, botões em pílula e cartões separados por sombra em vez de contorno. O amarelo fica só no trecho citado. Cada PDF ganha uma capa gerada a partir do seu id, sem ler o conteúdo. A apresentação passa a ter cenas ligadas à rolagem; com movimento reduzido, elas viram grades paradas. Substitui as cores e a apresentação de D-49 e mantém o foco na prova | Pedido do autor | Aguardando aprovação |
| D-51 | Cinco elementos de um segundo vídeo, só na apresentação: a pergunta acompanha o cursor, a passagem ao escuro fecha em faixas, texto apagado dá profundidade ao mergulho, uma régua de páginas corre até a página citada e o convite final surge letra a letra. Os cartazes da abertura andam em carrossel contínuo, com botão de pausa, e a trilha acompanha a altura lida, indo e voltando com a rolagem. O símbolo virou um N feito de duas folhas ligadas por uma dobra, sem amarelo, que segue reservado ao trecho citado. Ruído piscante e néon ficaram de fora, pelo conforto de leitura e pela marca. Tudo some com movimento reduzido | Pedido do autor | Aguardando aprovação |

## 5. Questões pendentes

| ID | Questão | Quando resolver |
|---|---|---|
| Q-01 | Limites gratuitos reais do Gemini e do Workers AI | Etapa 0 |
| Q-02 | R2 exige cartão? | Etapa 0 |
| Q-03 | Termos do Gemini para usuários do EEE, Suíça e Reino Unido | Etapa 0 |
| Q-04 | `run_worker_first` e proxy funcionam como descrito | Etapa 1 |
| Q-05 | Memória suficiente para PDF de 200 páginas em 512 MB | Etapa 4 |
| Q-06 | Tamanho real de lote do bge-m3 | Etapa 4 |
| Q-07 | bge-m3 ou qwen3 | Etapa 5 |
| Q-08 | Limiar de similaridade e busca híbrida | Etapa 5 |
| Q-09 | Limiar de 50 caracteres por página para digitalizados | Etapa 4 |

## 6. Como registrar uma nova decisão

`ID, data, decisão, alternativas, justificativa, trade-off, status`. Não apagar decisões antigas: marcar como "Substituída por D-xx".

## D-36 Backblaze B2 como alternativa ao R2

O R2 exige cartão para ativar. O armazenamento já falava a API S3, então `STORAGE_ENDPOINT_URL`
troca o provedor sem outra mudança. No B2 a exclusão apaga todas as versões do arquivo, porque um
`delete` simples apenas o esconde. Os nomes `R2_*` foram mantidos para não quebrar configurações.
