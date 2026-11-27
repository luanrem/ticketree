# Saídas gravadas do `gh`

O formato dos arquivos `.json` é o de `gh pr view --json number,title,state,isDraft,url,headRefName,statusCheckRollup`, conferido contra um PR público em 2026-11-27. Os valores são fictícios.

- `pr-view-acme-101.json`: PR aberto, duas checagens passando.
- `pr-view-acme-201.json`: PR em rascunho, uma checagem falhando.
- `pr-view-acme-202.stderr.txt`: o que o `gh` escreve na saída de erro, com código de saída 1, quando a branch não tem PR.

Valores de `state`: `OPEN`, `CLOSED`, `MERGED`. Valores de `conclusion` vistos: `SUCCESS`, `FAILURE`, `SKIPPED`; enquanto roda, `status` é `IN_PROGRESS` ou `QUEUED` e `conclusion` vem vazio. A mensagem de erro de repo sem acesso não foi gravada: só o dono consegue reproduzi-la.
