# Saídas gravadas do `gh`

Cada arquivo é o que `gh pr list --head {branch} --state all --limit 100 --json number,title,state,isDraft,url,isCrossRepository,statusCheckRollup` escreve para a branch de uma Sub-task: uma lista JSON com os PRs da branch, vazia quando ela não tem PR. Os valores são fictícios.

Os campos de cada PR são os de `gh pr view --json`, conferidos contra um PR público em 2026-11-27, mais `isCrossRepository`, que diz se o PR vem de outro repo (um fork). A lista, o `--state all` e o `isCrossRepository` não foram conferidos contra o GitHub de verdade: o comando está marcado como não conferido em `docs/reference/git-commands.md`, e a validação do dono confere.

- `pr-list-acme-101.json`: a branch `ACME-101-late-fee`, com o PR #220, aberto, duas checagens passando.
- `pr-list-acme-201.json`: a branch `ACME-201-invoice-filters`, com o PR #58, em rascunho, uma checagem passando e uma falhando.
- `pr-list-acme-202.json`: a branch `ACME-202-filter-types`, sem PR: a lista vazia.

Valores de `state`: `OPEN`, `CLOSED`, `MERGED`; o rascunho é `OPEN` com `isDraft`. Cada item de `statusCheckRollup` é uma checagem (`__typename` `CheckRun`) ou um status de commit (`StatusContext`). Valores de `conclusion` vistos: `SUCCESS`, `FAILURE`, `SKIPPED`; enquanto roda, `status` é `IN_PROGRESS` ou `QUEUED` e `conclusion` vem vazio. O status de commit diz o resultado em `state`. A mensagem de erro de repo sem acesso não foi gravada: só o dono consegue reproduzi-la, e os testes usam um texto montado no teste.
