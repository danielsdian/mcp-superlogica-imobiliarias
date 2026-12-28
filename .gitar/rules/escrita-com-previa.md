---
title: "Escrita só com prévia e confirmação"
description: "Confere que leitura e escrita continuam separadas e que nada é gravado sem prévia e confirmação."
when: "PRs que mudam connectors/*/src/, packages/core/src/http.ts ou packages/core/src/escrita.ts, ou que criam ou alteram ferramentas"
actions: "Comentar na linha que descumpre; não alterar código, rótulos, revisores, aprovação nem merge"
type: check
---

## O que conferir

- Leitura HTTP só por GET (`getJson()`, `get()`, `getFinanceiro()`). A única exceção é a chave pública (JWKS) do provedor OAuth.
- Escrita só em módulos `escrita/`, desligada por padrão, com variável de ambiente própria e pares de método e rota fixos. Sem `DELETE`.
- Toda ferramenta que cria, altera ou envia dados devolve uma prévia e só grava com `confirmar: true` e o `idPrevia` correspondente, após a aprovação do usuário.
- O `idPrevia` segue usando as classes de `packages/core/src/escrita.ts` (HMAC, validade, uso único, comparação em tempo constante), sem reimplementação.
- A ferramenta de escrita tem `annotations` corretas, audita cada etapa e tem teste em `test/escrita.test.ts`.
- Operação com dinheiro é `risco: "financeiro"`, exige `SUPERLOGICA_ESCRITA_FINANCEIRA=1` e respeita o teto de valor.
- Nenhuma ferramenta recebe URL, caminho ou método HTTP do modelo, e IDs que entram no caminho são validados.

Fonte: `AGENTS.md` (regras 1 e 2), `connectors/superlogica-erp/AGENTS.md` (Escrita) e `SECURITY.md`.
