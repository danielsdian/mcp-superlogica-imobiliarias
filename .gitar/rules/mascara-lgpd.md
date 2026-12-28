---
title: "Máscara LGPD antes de logs e respostas"
description: "Confere que nenhum dado sensível chega ao modelo ou aos logs sem máscara."
when: "PRs que mudam arquivos em packages/core/src/ ou connectors/*/src/, em especial respostas de ferramentas, logs, auditoria ou máscara"
actions: "Comentar na linha que descumpre; não alterar código, rótulos, revisores, aprovação nem merge"
type: check
---

## O que conferir

- Toda resposta de ferramenta passa por `formatResult()`, que aplica `maskSensitive()`. Aponte qualquer caminho que devolva dados sem passar por ela ou que mude o padrão de mascarar.
- Campo sensível novo (documento, banco, segredo) é coberto em `packages/core/src/mask.ts`, com teste positivo e negativo em `packages/core/test/mask.test.ts`.
- Logs vão para stderr sem conteúdo de respostas. Não há cache, banco nem gravação dos dados das fontes em disco.
- A auditoria de escrita grava só IDs, códigos e hashes, e o que houver de texto passa pela máscara.

Fonte: `AGENTS.md` (regras 3 e 5) e `SECURITY.md` (LGPD).
