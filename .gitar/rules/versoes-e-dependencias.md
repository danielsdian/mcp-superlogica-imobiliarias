---
title: "Referências fixas e versões pelo release-please"
description: "Confere Actions, imagens e dependências fixadas e versões geradas só pelo release-please."
when: "PRs que mudam .github/workflows/, Dockerfiles, package.json, package-lock.json, CHANGELOG ou .release-please-manifest.json"
actions: "Comentar na linha que descumpre; não alterar código, rótulos, revisores, aprovação nem merge"
type: check
---

## O que conferir

- Todo `uses:` de terceiros está no SHA completo do commit, com a versão em comentário. Workflows do próprio repositório usam `./`.
- Imagem base tem tag estável e digest; a imagem final não leva npm, npx, corepack nem yarn.
- Dependências vêm do lockfile (`npm ci`), sem `npm install -g`. Dependência nova tem justificativa no PR e licença compatível com a AGPL-3.0.
- Fora do PR de release, ninguém edita `connectors/*/CHANGELOG.md`, `.release-please-manifest.json` nem a versão em `package.json`.
- O título do PR segue Conventional Commits com o pacote no escopo (`feat(erp):`, `fix(core):`, `docs:`, `ci:`, `deps:`).

Fonte: `AGENTS.md` (regras 9 e 5 de validação), `docker/AGENTS.md`, `.github/instructions/workflows.instructions.md` e `CONTRIBUTING.md`.
