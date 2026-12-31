# Skills de design de terceiros

Cópias das instruções e scripts, sem instaladores, hooks nem plugins. Não são parte do app.
As licenças originais estão em `_licenses/`.

| Skill | Origem | Commit | Licença |
|---|---|---|---|
| design-taste-frontend, taste-copywriting | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | `033b4aa63209158a6a8dd90c8a20bc2e782efbca` | MIT |
| ui-ux-pro-max | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | `c5bf3c9af7498dd38ffc0cf74b3c244208d42ea6` | MIT |
| diagram-design | [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) | `faa9d4fdd6a57736fa5061c33e97e0e6ce86b16f` | MIT |
| archify | [tt-a1i/archify](https://github.com/tt-a1i/archify) | `4e9bcf344738873b4ae4601aee8be5a47262ddfa` | Apache-2.0 |
| threejs-* | [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) | `9dd1234d3a3bbc23be6d0d46bce63c2962b940c6` | MIT |
| impeccable | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | `98b3a9d307d5e2477bac5fba66b557c8728bf3ad` | Apache-2.0 |
| Emil Kowalski (17 skills) | [emilkowalski/skills](https://github.com/emilkowalski/skills) | `3ee2f065beba5b627beba0217d79d17b9c2a8423` | MIT |
| figma-designer, landing-page-design | [elayadesign/ai-design-skills](https://github.com/elayadesign/ai-design-skills) | `456d9e0d3e2d84c748bb143c6ca3d90c45e16213` | MIT |

### Trazidas de outro projeto

Mesmas cópias usadas no outro projeto. A licença de cada uma está na própria pasta.

| Skill | Origem | Commit |
|---|---|---|
| interface-review, better-* (8) | [jakubkrehel/skills](https://github.com/jakubkrehel/skills) | `46f3c57bdbdf8667df2722cd2ae8a2ea6fde9df6` |
| web-design-engineer | [ConardLi/garden-skills](https://github.com/ConardLi/garden-skills) | `bd5d426380cf7cded41104f271a819be55c6068b` |
| build-awwwards-quality-sites | [MengTo/Skills](https://github.com/MengTo/Skills) | `e822e1e038c94172ed35ecf986c81249795bb7a8` |
| unslop (CC BY 4.0, Damir Sokolovsky) | [heydamir/unslop](https://github.com/heydamir/unslop) | `86c7e48a902b3ebab404a79489efdf16ae068773` |
| webapp-testing | [anthropics/skills](https://github.com/anthropics/skills) | `719bc4d770751e89b8937629f83a2f87bcdef070` |
| vercel-react-best-practices | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | `18e8440f8e9eebe072fe1617bf19af957e942a97` |
| find-skills | [vercel-labs/skills](https://github.com/vercel-labs/skills) | `d39719a60cc463f507bec94c362b15b2bdd08a4e` |
| agent-browser (precisa do programa de mesmo nome) | [vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser) | `e461e8e92fc8b90d1952259f52b0351045ee6594` |
| grill-me, grilling, tdd, improve-codebase-architecture, codebase-design, domain-modeling | [mattpocock/skills](https://github.com/mattpocock/skills) | `558baad362af1352fb24c7998d758ba15ed8d581` |
| threejs-camera, threejs-core, threejs-react, threejs-xr | [alton47/threejs-skills](https://github.com/alton47/threejs-skills) | `7b8e25638cff83a6be4926d8f05001022cc80ac3` |
| gsap-core, gsap-frameworks, gsap-performance, gsap-plugins, gsap-react, gsap-scrolltrigger, gsap-timeline, gsap-utils | [greensock/gsap-skills](https://github.com/greensock/gsap-skills) | `aed9cfd3277740755f6bfc1155c7aa645403b760` |
| animaxxing, animaxxing-webgl, style-animaxxing, gsap-astro, gsap-nextjs, gsap-nuxt, gsap-react-router, gsap-sveltekit, gsap-tanstack-router, gsap-vanilla | [johnpolacek/animaxxing-skills](https://github.com/johnpolacek/animaxxing-skills) | `a2f86c9be17fd076a516ffb285a50e8a31b65758` |
| speckit-* (9) e a pasta `.specify/` | Spec Kit 1.5.1 | gerado pelo instalador |

- Dez `threejs-*` e a `diagram-design` existem nos dois projetos com o mesmo nome e conteúdo diferente;
  ficou a versão que já estava aqui.
- `.specify/memory/constitution.md` está no modelo em branco: a do outro projeto é só dele.
- `prospectar-empresas-locais` não veio: não tem licença e não está no Git do outro projeto.
- Skill não troca a pilha do projeto: as de GSAP não autorizam instalar GSAP aqui.

### Pedidas à parte

| Skill | Origem | Commit | Licença |
|---|---|---|---|
| motion-design | [LottieFiles/motion-design-skill](https://github.com/LottieFiles/motion-design-skill) | `d77a9fc8cb371cab1ba5420df5bfd232cd14c9bb` | MIT |
| img2threejs | [img2threejs/img2threejs](https://github.com/img2threejs/img2threejs) | `6ea58e11068dcc4fd4bb57730e23b32e258f56d9` | Apache-2.0 |

- `img2threejs` veio sem testes, imagens e arquivos de CI. Serve para refazer em código um objeto a partir
  de uma foto. O modo com textura usa a Tripo, que é **paga**, e plugins que não estão aqui.
- As `gsap-*` oficiais já estão na lista acima.

## O que foi mudado ou ficou de fora

- `design-taste-frontend`: sem a pasta `assets/` (112 MB de efeitos, cenas e objetos prontos) e sem o
  hook `Stop` que rodava a checagem automática. Referências a `assets/` não vão funcionar.
- `ui-ux-pro-max` e `archify`: sem as pastas de testes.
- `impeccable`: sem hooks. Ao rodar pela primeira vez, ela baixa um programa executável da internet
  (versão fixada em `scripts/VERSION`). Também pode consultar atualizações e o catálogo dela;
  `IMPECCABLE_OFFLINE=1` desliga as consultas de rede.
- `archify` consulta a versão mais nova na internet (só leitura) ao gerar um diagrama.
  Para desligar: `ARCHIFY_UPDATE_CHECK_DISABLED=1`.
- `diagram-design` pode abrir uma issue pública no GitHub (`report_issue.py --submit`);
  a própria skill exige sua aprovação antes.
