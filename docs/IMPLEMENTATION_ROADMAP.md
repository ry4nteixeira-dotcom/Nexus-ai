# Roadmap de Implementação

**Só começa depois da sua aprovação dos documentos.** Tamanhos relativos: P, M, G. Sem prazos em dias, porque dependem da sua disponibilidade.

```mermaid
flowchart LR
  E0[0 Contas] --> E1[1 Esqueleto] --> E2[2 Auth] --> E3[3 Upload] --> E4[4 Indexação]
  E4 --> E5[5 Recuperação] --> E6[6 Chat] --> E8[8 Publicação final]
  E3 --> E7[7 Dashboard e UX]
  E6 --> E7 --> E8
```

## Definition of Done comum

Vale para todas as etapas:
- Testes da etapa passando no CI.
- Publicado e verificado na URL pública (a partir da etapa 1).
- Sem segredo no repositório.
- Documentos atualizados se algo mudou.
- **Você escreve uma nota curta** explicando o que foi feito e por quê. Se não conseguir explicar, a etapa não terminou.

## Etapas

### 0. Contas e cotas (P, prioridade crítica)
**Tarefas:** criar GitHub, Neon, Cloudflare (R2 e Workers AI), Render e AI Studio; anotar os limites reais; testar Gemini e bge-m3 em português; decidir sobre o cartão no R2; ler os termos do Gemini quanto a usuários europeus.
**Entregável:** tabela de limites reais no `DEPLOYMENT_AND_COSTS.md`.
**Pronto quando:** os dois modelos respondem e os limites estão anotados.

### 1. Esqueleto publicado (M, crítica)
**Tarefas:** monorepo; FastAPI com `/health`, config e formato de erro; React com Vite e Tailwind; Worker com proxy; Alembic ligado ao Neon; CI.
**Testes:** saúde, segredo do proxy, `/api` não devolve `index.html`, upload de 10 MB atravessa o proxy, espera de servidor dormindo.
**Pronto quando:** `/api/v1/health` responde pela URL pública.

### 2. Autenticação e base visual (M)
**Tarefas:** `users`, `sessions`, endpoints de auth, proteção de rotas, limite de tentativas; tokens de cor, tipografia, layout com sidebar, telas de cadastro e login.
**Testes:** T-01, sessão expirada, CSRF, 429.
**Pronto quando:** cadastro, login e logout funcionam em produção.

### 3. Biblioteca e upload (M)
**Tarefas:** `documents`, `Storage` real e falso, validações, listagem, busca, detalhe, URL assinada, exclusão.
**Testes:** T-02, T-03, T-12 para documentos, matriz de arquivos inválidos.
**Pronto quando:** PDF fica privado, a URL expira e o usuário B recebe 404.

### 4. Indexação (G, maior risco técnico)
**Tarefas:** extração, limpeza, chunking, `EmbeddingProvider`, worker com lease, status na interface, retry.
**Testes:** T-04, T-05, T-06, T-13 para chunks; reinício no meio; exclusão durante o processamento; PDF de 200 páginas medindo memória.
**Pronto quando:** reinício é recuperado e digitalizado é identificado.

### 5. Recuperação e avaliação (M)
**Tarefas:** criar os 6 PDFs fictícios e as 30 perguntas; busca; script de recall; experimentos de embedding e chunk.
**Testes:** T-07, filtro por usuário na busca.
**Pronto quando:** Recall@8 ≥ 90% medido **antes** do chat, ou a causa documentada e corrigida.

### 6. Chat e citações (G)
**Tarefas:** `conversations`, `messages`, `message_sources`, `LLMProvider`, reescrita, prompt, validação, cotas, interface com notas de margem.
**Testes:** T-08 a T-11, T-12 para chat, T-13 para fontes, injeção.
**Pronto quando:** fontes validadas, recusa funcionando, isolamento testado.

### 7. Dashboard, configurações e UX (M)
**Tarefas:** dashboard, configurações, estados vazios e de erro, responsividade, acessibilidade, motion.
**Testes:** T-14, revisão de teclado e contraste.
**Pronto quando:** fluxos completos em desktop e celular.

### 8. Endurecimento e demonstração (M)
**Tarefas:** checklist de segurança, conta de demonstração, README, vídeo, avaliação final.
**Testes:** T-15, T-16.
**Pronto quando:** os 16 critérios estão verificados em produção.

## Testes de aceitação

| ID | Verificação | Tipo |
|---|---|---|
| T-01 | Cadastra, sai, entra e recarrega mantendo a sessão | pytest e Playwright |
| T-02 | Envia PDF real e vê o status | Playwright |
| T-03 | Objeto sem acesso público; URL assinada expira | manual em produção |
| T-04 | Texto de cada página bate com o PDF de teste | pytest |
| T-05 | Chunks com página correta, sem cruzar páginas | pytest |
| T-06 | Um vetor de 1024 dimensões por chunk e modelo registrado | pytest |
| T-07 | Recall@8 na base de teste | script em `eval/` |
| T-08 | Resposta usa fatos do documento | script e manual |
| T-09 | Página citada igual à esperada; citação falsa é descartada | pytest e script |
| T-10 | Perguntas sem resposta são recusadas | script |
| T-11 | Histórico presente após novo login | pytest |
| T-12 | Usuário B não lê, baixa, exclui nem pesquisa dados de A | pytest, todos os endpoints |
| T-13 | Após excluir: sem objeto, chunks ou trechos | pytest |
| T-14 | Fluxo principal em 360 px e 1440 px | Playwright |
| T-15 | CI verde com auth, isolamento, worker e citações | CI |
| T-16 | Fluxo completo na URL pública | manual |

pytest usa a branch `test` do Neon (SQLite não tem pgvector) e provedores falsos.

## Como trabalhar com assistência de IA

1. Uma tarefa pequena por vez, apontando o documento relevante.
2. Ler e entender o diff antes de aceitar; pedir explicação do que não estiver claro.
3. Teste antes da implementação nos fluxos críticos.
4. Escrever você mesmo pelo menos o chunking, a consulta de busca e a validação de citações: é o que mais perguntam em entrevista.
