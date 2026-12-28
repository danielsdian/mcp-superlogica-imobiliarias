---
title: "Descrições de ferramentas no padrão TDQS"
description: "Confere as descrições, os parâmetros e a documentação gerada das ferramentas MCP."
when: "PRs que criam ou alteram ferramentas, descrições ou esquemas em connectors/*/src/"
actions: "Comentar na linha que descumpre; não alterar código, rótulos, revisores, aprovação nem merge"
type: check
---

## O que conferir

- Nome em português no formato `verbo_objeto`.
- Descrição em português, com uma ou duas frases: o que devolve e quando usar, sem repetir o que as instruções do servidor já dizem (máscara, formato de data).
- Todo parâmetro tem `describe()` curto e esquema zod com limites.
- Um parâmetro (`papel`, `tipo`, `detalhado`) é preferível a ferramentas quase iguais, e a resposta é enxuta por padrão.
- Mudança de descrição ou de esquema atualiza `docs/INTERFACES.md` (`npm run interfaces`).
- Ferramenta nova tem teste com `mockFetch` (rota, parâmetros, autenticação, máscara e entrada inválida).

Fonte: `AGENTS.md` (regras 8 e 5 de validação) e `connectors/superlogica-erp/AGENTS.md` (Ferramentas).
