# Piloto de revisores de PR

Objetivo: saber, com dados de 10 PRs, quais revisores automáticos acham erro real no código antes do merge e quais só repetem.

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

## Como contar

Entram os PRs com código, workflow ou Docker abertos depois que os seis revisores estiverem ativos. PRs de release e do Dependabot não entram.

Cada apontamento cai em uma só classe, testada nesta ordem:

1. **Repetido:** o mesmo ponto que outro revisor já tinha apontado; o crédito é de quem apontou primeiro.
2. **Real:** apontou um defeito confirmado, corrigido no PR ou registrado em issue. Sugestão de estilo aceita não conta.
3. **Descartado:** errado ou irrelevante, com o motivo na conversa.

A tabela é preenchida em lote, depois do 5º e do 10º PR, a partir das conversas de cada um. O CodeFactor pode publicar só o status, sem conversa: os apontamentos dele ficam no link **Details** do check e contam do mesmo jeito.

## Registro

Cada célula: `reais / repetidos / descartados`. Use `-` quando o revisor não revisou o PR (limite de uso, falha ou fora do ar).

| PR | CodeRabbit | Gitar | cubic | Sourcery | CodeFactor | Codacy | Achado real mais importante |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| | | | | | | | |

## Decisão após 10 PRs

Fica quem somou ao menos um achado **Real**, mesmo que tenha mais descartes que acertos. Sai quem não somou nenhum, como quem só repetiu. Só entram planos gratuitos: registre quem esgotou a cota ou deixou de ser gratuito no meio do piloto.
