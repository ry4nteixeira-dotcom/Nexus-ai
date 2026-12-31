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
