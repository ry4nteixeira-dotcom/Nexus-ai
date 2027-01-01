# Hybrid Premium Implementation Plan

> **For agentic workers:** execução nesta sessão (superpowers:executing-plans). Passos com `- [ ]`.

**Goal:** corrigir os problemas da auditoria e aplicar a Hybrid Premium.
**Architecture:** só `frontend/`; tokens em `index.css`; sem dependências novas.
**Spec:** `../specs/2026-12-31-hybrid-premium-design.md`

## Global Constraints
- Sem mudança em `backend/` ou `worker/`.
- Amarelo só em citações.
- Sem commit, push ou deploy sem autorização.
- Testes e E2E existentes continuam valendo.

## Review Focus
- Sem `matchMedia` ou `scrollIntoView` (jsdom, navegador antigo): a tela funciona.
- `/dashboard` falha na biblioteca: o envio continua liberado (o servidor decide).
- Nome de arquivo muito longo na coluna de conversas e na biblioteca: quebra, sem rolagem lateral.
- Teclado virtual e barra inferior no celular: o campo não fica coberto.
- Conta de demonstração: avisos e somente leitura continuam.

## Tarefas
- [ ] **1. Perguntar (P1-1):** `ChatPage.test.tsx`: "abre a conversa com a última pergunta à vista"
  (`scrollIntoView` chamado no título da última pergunta). Campo `sticky` quando há `id`.
- [ ] **2. Painel da fonte (P1-2):** `Answer.test.tsx`: Esc fecha com foco fora; o foco volta ao marcador;
  Tab não sai; em tela larga não abre painel.
- [ ] **3. Recusa (P1-4):** `Answer.test.tsx`: `answerable:false` mostra "Sem evidência nos documentos".
- [ ] **4. Cota de envios (P1-5):** `library.test.tsx`: no limite, campo desabilitado e texto
  "Você usou os 5 envios de hoje. Reinicia às 00h UTC.". `dashboard.test.tsx`: barra diz "Esgotada".
- [ ] **5. Início (P2-6):** `dashboard.test.tsx`: documento com falha e cota esgotada aparecem em "Precisa de atenção".
- [ ] **6. Cores, tipografia, componentes:** `index.css`, `components/ui.tsx`.
- [ ] **7. Navegação (P1-3, P2-7):** `components/Shell.tsx`.
- [ ] **8. Acabamento (P2-8 a 10):** borda, marcador 24 px, detalhe do documento, título por rota
  (`App.test.tsx`: `document.title`), `public/favicon.svg`.
- [ ] **9. Telas:** Perguntar (coluna de conversas), Início, Biblioteca, Detalhe, Entrada, Configurações.
- [ ] **10. Validação:** testes, typecheck, build, E2E, capturas em 360, 768 e 1440, revisão crítica,
  PRD §7 e registro de decisões (D-36).
