---
applyTo: ".github/workflows/*.yml"
---

Fixe todo `uses:` de terceiros no SHA completo do commit, com a versão num comentário no fim da linha (o Dependabot mantém atualizado); os workflows do próprio repositório são chamados por `./`. Jobs que compilam artefatos de release não recebem `id-token: write` nem `attestations: write`: a proveniência é assinada por um job `atestado` separado, no mesmo workflow reutilizável, com `actions/attest-build-provenance`. Use `persist-credentials: false` nos checkouts e as `permissions` mínimas, declaradas por job quando diferirem. Instalações no CI seguem o lock (`npm ci`). Os checks exigidos pelo ruleset estão em `.github/rulesets/main.json`, cópia do ruleset ativo: ao renomear um job, atualize o ruleset. Nunca use `[skip ci]`.
