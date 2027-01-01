# Nexus: volta à Hybrid Premium e correções de uso

## Intenção
Interface de produto empresarial, confiável e organizada. Substitui a versão A.

## Objetivos
- Corrigir os cinco problemas de uso (P1) e a hierarquia e o acabamento (P2) da auditoria.
- Aplicar a Hybrid Premium, mantendo o marca-texto amarelo **só em citações** (marcador, trecho e cena da entrada, que ilustra uma citação).

## Fora do escopo
Backend, banco, autenticação, isolamento e armazenamento. Organizações. Dependências novas.
Exclusão de conversas na conta de demonstração (decisão de produto, em aberto).

## Caminhos considerados
1. Hybrid Premium (escolhido): segue o pedido e as cores já calculadas no PRD; refaz navegação e cores.
2. Manter a versão A: menos trabalho, sem a sidebar marinho pedida.

## Desenho
- **Cores:** sidebar `#101A33`, fundo `#F8F7F4`, superfície `#FFFFFF`, texto `#2B2F38`, ação `#5B45C9`,
  item ativo `#E9E5FA`, links `#3A63AE`, borda de campo com 3:1 ou mais.
- **Tipografia:** Schibsted Grotesk; 13, 15, 18, 24 e 32 px.
- **Espaçamento:** 8 px, 4 px para ajuste; alvo de toque 44 px (24 px no marcador dentro do texto).
- **Navegação:** 240 px a partir de 1024; ícones (72 px) de 768 a 1023; barra inferior abaixo de 768.
  Sem a barra superior de busca e "Nova pergunta".
- **Início:** ação principal, depois o que pede atenção, números em uma faixa discreta, atividade, gráfico e cotas.
- **Perguntar:** campo fixo embaixo numa conversa; a última pergunta fica à vista; lista de conversas em
  coluna a partir de 1280; recusa com aparência própria.
- **Movimento:** 150 a 250 ms; respeita `prefers-reduced-motion`.
