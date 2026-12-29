# Banca de revisores de PR

Revisores automáticos que olham o código antes do merge. A banca está ativa: não há período de teste nem contagem de 10 PRs.

Em 29/12, CodeRabbit, Gitar, cubic e CodeFactor publicavam nos PRs dos repositórios MCP; Codacy e Sourcery integram a banca, mas ainda não publicavam.

## Banca

| Revisor | Onde se configura |
| :---- | :---- |
| CodeRabbit | [`.coderabbit.yaml`](../.coderabbit.yaml) |
| Gitar | [`.gitar/`](../.gitar/) |
| cubic | [`cubic.yaml`](../cubic.yaml) |
| Sourcery | Painel do Sourcery (não lê arquivo de configuração do repositório) e os arquivos de instruções para agentes (`AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `.github/instructions/`) |
| CodeFactor | Site do CodeFactor (análise estática, sem IA) |
| Codacy | Painel do Codacy (análise estática; o revisor por IA comenta só na primeira revisão) |

No painel do Sourcery, para este repositório:

- **Review draft pull requests:** ligado (vem desligado).
- **Path Filters:** `package-lock.json`, `**/CHANGELOG.md`, `docs/INTERFACES.md`.
- **Ignore title keywords:** `chore: release`.
- **Review profile:** `Verbose`.
- **Enable pull request summary:** desligado, para não alterar a descrição do PR.
- **Review language:** inglês (padrão).

## Regras

1. Todo apontamento recebe correção ou uma resposta que explica por que não.
2. Nenhum revisor faz commit: não use botões de correção automática.
3. O portão não muda: branch em dia com a `main`, verificações obrigatórias verdes, conversas resolvidas e commits assinados.

## Quem fica

Ficam todos. Só sai quem deixar de ser gratuito ou ficar sem cota a ponto de travar o merge.

Nenhum check de revisor é obrigatório no ruleset: nem todos rodam em PRs de release e do Dependabot, e um check ausente ou sem cota prenderia o merge. O que segura o merge é a conversa aberta ou o pedido de mudança deixado pelo revisor.

Assine e marque o PR como pronto só depois que responderem os revisores que publicam naquele PR, porque o auto-merge não espera por eles.
