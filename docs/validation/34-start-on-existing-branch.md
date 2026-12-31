# Validação: 34 start-on-existing-branch

Validado pelo dono: não

## Preparar

As partes 1 a 5 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo, montado do zero (no jeito A, **Ticketree on a fresh sandbox**). A parte 6 precisa de algo de fora do exemplo: um Codespace com o pacote de teste instalado (jeito B), um workspace com a pasta das Stories e a pasta de uma Story de verdade, em `ticketree.referenceRepos` um repo de verdade, clonado na raiz do workspace, e uma branch de trabalho desse repo enviada ao remoto, sem PR e sem a chave da Sub-task no nome; se tiver, o endereço de uma branch de um repo que o token do Codespace não enxerga.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou a pasta `workspace` do exemplo fora do repositório). Os remotos do exemplo ficam ao lado dela, em `../remotes`.
- **O que o exemplo tem:** a Story `ACME-300`, que começa fechada, com a Sub-task `301` (sem worktree). Os seis repos da Reference: `admin-tools` (default `master`, a Reference está na branch `ACME-104-audit-log`), `billing-api`, `docs-site` (clone raso), `legacy-reports` (o remoto não existe, `no access`), `shared-types` e `web-app` (a Reference está na branch `ACME-201-invoice-filters`).
- **Ordem:** faça as partes 1 a 5 nesta ordem, no mesmo exemplo. A parte 5 volta o exemplo ao começo.
- **A instalação depois do Start:** desde a feature 21, um Start que dá certo num repo com comando de instalação roda a instalação no worktree novo, e a linha passa de `starting…` a `installing…` antes de virar a do worktree (`docs/validation/21-install-and-hooks.md`). Para ver só o Start, como os passos abaixo dizem, desligue a instalação antes da parte 1: em `.vscode/settings.json` do exemplo, acrescente `"ticketree.installCommands": { "billing-api": "", "web-app": "" },` logo depois da `{` do começo e salve. Na parte 6, no workspace do Codespace, ponha do mesmo jeito `"ticketree.installCommands": { "{repo}": "" },`.
- **Largura da sidebar:** alargue a sidebar, arrastando a borda dela, até a descrição das linhas aparecer inteira.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Temas:** comece em `Dark Modern`. A parte 4 pede o `Light Modern`: troque em File, Preferences, Theme, Color Theme.
- **Item marcado e item realçado:** quando a extensão não marca nenhum item, o seletor do VS Code pode realçar o primeiro da lista mesmo assim. É o jeito dele, e não uma falha.

## Passos

### Parte 1: o `+` com o endereço de uma branch

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | No terminal: `git clone -q ../remotes/billing-api.git /tmp/ticketree-branch-totals` e `git -C /tmp/ticketree-branch-totals push -q origin HEAD:refs/heads/export-totals`. Clique no ícone do Ticketree na activity bar e no `+` da linha `300 Export invoices to CSV`. | Uma caixa de texto no alto da janela, com o título `Add existing Sub-task to 300` e o texto `Sub-task key, pull request URL or branch`, vazia, sem mensagem. |
| 2 | Cole `https://github.example/acme/billing-api/tree/export-totals` e aperte Enter. | A caixa fecha e abre uma segunda, com o mesmo título e o texto `No issue key in branch export-totals. Type the Sub-task key.`. Nada foi lido da rede: o endereço não precisa existir. |
| 3 | Digite `export`, e depois `ACME-301`. Olhe embaixo da caixa. | Para `export`, `Enter an issue key, like ACME-123.`; para `ACME-301`, `ACME-301 is already in this Story.`. O Enter não fecha a caixa nos dois casos. |
| 4 | Troque o texto por `ACME-303` e aperte Enter. | A caixa fecha, sem barra de progresso. A Story 300 abre, e a linha `303 billing-api`, com `no worktree`, aparece selecionada. |
| 5 | No terminal: `ls -A z-tickets/ACME-300/ACME-303` e `cat z-tickets/.ticketree/pr-branches.json`. | A pasta está vazia. O arquivo tem, para `ACME-303`, `{"repo":"billing-api","branch":"export-totals"}`, sem o campo `fork`. |
| 6 | Clique no `+` da `300`, digite `acme-304-report` e aperte Enter; no seletor que abre, `Add existing Sub-task to 300` com `Pick the repo of acme-304-report`, escolha `web-app`. | O seletor traz os seis repos em ordem alfabética, sem descrição e nenhum marcado, e abre na hora. Escolhido o repo, a linha `304 web-app`, com `no worktree`, aparece. `ACME-304` saiu do nome da branch. Se apertar Esc no seletor, nada é criado. |
| 7 | Clique no `+` da `300`, cole `github.example/acme/web-app/issues/58` (sem `https://`) e olhe embaixo da caixa. Aperte Enter. Troque o texto por `feature/export-totals` e olhe de novo. Aperte Esc. | Embaixo da caixa, `Type an issue key, a pull request URL or a branch.`, e o Enter não fecha a caixa. Com `feature/export-totals`, a mensagem some. Com Esc, a caixa fecha e nada é criado: nenhuma linha nova na Story 300. |

### Parte 2: o Start na branch que não tem a chave no nome

| # | Faça | Deve aparecer |
|---|---|---|
| 8 | Clique no `play` da `303`. | O seletor `Start 303`, com `Pick the repo` e os seis repos, e `billing-api` marcado: o repo guardado. |
| 9 | Aperte Enter em `billing-api`. | O passo da branch, com `Pick the branch` e duas opções, nesta ordem: `export-totals` com `on the remote`, mesmo sem a chave no nome, e `Create a new branch` com `from origin/main`. |
| 10 | Escolha `export-totals`. | Sem caixa: a linha `303` gira com `starting…` e, sem aviso, vira `303 billing-api`, com `hooks missing` na descrição, e a linha `export-totals` embaixo. |
| 11 | No terminal: `git -C z-tickets/ACME-300/ACME-303/billing-api status -sb`. | `## export-totals...origin/export-totals`, sem `[ahead` nem `[behind`. |

### Parte 3: a caixa do nome aceita a branch do remoto (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 12 | No terminal: `git clone -q ../remotes/web-app.git /tmp/ticketree-branch-web`, `git -C /tmp/ticketree-branch-web push -q origin HEAD:refs/heads/export-totals`, `git clone -q ../remotes/shared-types.git /tmp/ticketree-branch-types`, `git -C /tmp/ticketree-branch-types push -q origin HEAD:refs/heads/export-totals`, `git clone -q ../remotes/docs-site.git /tmp/ticketree-branch-docs`, `git -C /tmp/ticketree-branch-docs push -q origin HEAD:refs/heads/ACME-501-new-page` e `mkdir z-tickets/ACME-300/ACME-305`. | Em alguns segundos, a linha `305`, com `no worktree`, aparece na Story 300. |
| 13 | Clique no `play` da `305` e escolha `web-app`. | O passo da branch fecha sozinho (o remoto não tem branch com a chave `ACME-305`), e a caixa abre, com o título `Start 305`, o texto `Name the new branch, made from origin/main, or type a branch of the remote` e o nome `ACME-305-` já escrito. |
| 14 | Apague o nome e digite `export-totals`, sem apertar Enter. | Embaixo da caixa, como informação, com a borda de informação e não o vermelho de erro, `Branch export-totals is on the remote. Press Enter to start on it.` |
| 15 | Compare com `shots/start-name-remote-branch.dark.png` e `shots/start-name-remote-branch.light.png`, que o `pnpm shot` grava (ou o cenário `Start: name of a branch of the remote` na página do simulador). | O mesmo título, a mesma mensagem de informação e o mesmo texto de ajuda. Diferença esperada: a captura é do `Start 303`, em `billing-api`. |
| 16 | Troque o texto, um de cada vez, por `Export-Totals`, por `main` e por ` export-totals ` (com um espaço de cada lado). | `Export-Totals`: nenhuma mensagem (é uma branch nova, as maiúsculas contam). `main`: `Branch main already exists.`, em vermelho. ` export-totals `: a mesma informação do passo 14. |
| 17 | Deixe `export-totals` e aperte Enter. | **O Enter fecha a caixa**, mesmo com a mensagem de informação embaixo. A linha `305` gira com `starting…` e, sem aviso, vira `305 web-app`, com a linha `export-totals` embaixo. |
| 18 | No terminal: `git -C z-tickets/ACME-300/ACME-305/web-app status -sb`. | `## export-totals...origin/export-totals`: nenhuma branch nova, o worktree rastreia a do remoto. |
| 19 | Clique no `play` da `301`, escolha `billing-api`, digite uma branch nova, como `ACME-301-csv`, e olhe embaixo da caixa. Depois, Esc. | O passo da branch fecha sozinho e a caixa abre. Nenhuma mensagem embaixo do nome: criar uma branch nova tem os mesmos passos de antes, o do repo e a caixa. Com Esc, nada é criado. |

### Parte 4: o clone raso e o remoto que não responde (tema `Light Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 20 | Troque para `Light Modern`. Clique no `play` da `301` e escolha `docs-site`, o clone raso. Digite `ACME-501-new-page`. | A caixa tem o texto `Name the new branch, made from origin/main`, sem o trecho `or type a branch of the remote`. Embaixo, em vermelho, `Branch ACME-501-new-page is on the remote, but not available: shallow clone.`, e o Enter não fecha a caixa. Aperte Esc. |
| 21 | Clique no `play` da `301` e escolha `legacy-reports`. Digite `export-totals` e aperte Enter. | A caixa abre com ` · no access: cannot check the remote` no fim do texto de ajuda e nenhuma mensagem embaixo do nome: o remoto não foi consultado. O Enter cria a branch **nova** `export-totals`: a linha vira `301 legacy-reports`, e `git -C z-tickets/ACME-300/ACME-301/legacy-reports status -sb` dá `## export-totals`, sem `...origin/`. |
| 22 | Na Story 100, clique com o botão direito em `101 billing-api`, escolha `Add extra repo…` e depois `shared-types`. Digite `export-totals`. | A caixa tem o título `Add extra repo to 101` e o mesmo texto de ajuda do Start, e a informação `Branch export-totals is on the remote. Press Enter to start on it.` embaixo. Com o Enter, a linha `101 billing-api` gira com `adding shared-types…` e aparece `101 shared-types`, com `export-totals` embaixo. |

### Parte 5: a default e a branch da Reference no passo da branch, e a limpeza

| # | Faça | Deve aparecer |
|---|---|---|
| 23 | No terminal: `mkdir -p z-tickets/.ticketree`, `printf '{"version":1,"subtasks":{"ACME-306":{"repo":"billing-api","branch":"main"},"ACME-307":{"repo":"admin-tools","branch":"ACME-104-audit-log"}}}\n' > z-tickets/.ticketree/pr-branches.json`, `git -C admin-tools push -q origin ACME-104-audit-log` e `mkdir z-tickets/ACME-300/ACME-306 z-tickets/ACME-300/ACME-307`. Clique no `play` da `306` e escolha `billing-api`. | O passo da branch traz `main` com `not available: default branch` e `Create a new branch` com `from origin/main`. |
| 24 | Aperte Enter em `main`. | Nada acontece: o passo continua aberto, sem aviso e sem criar nada. Aperte Esc. |
| 25 | Clique no `play` da `307` e escolha `admin-tools`. | O passo da branch traz `ACME-104-audit-log` com `not available: in use by the Reference` e `Create a new branch` com `from origin/master`. Enter na primeira deixa o passo aberto. Aperte Esc. |
| 26 | No terminal: `rm -rf /tmp/ticketree-branch-totals /tmp/ticketree-branch-web /tmp/ticketree-branch-types /tmp/ticketree-branch-docs`. Feche a janela do exemplo e monte-o de novo, como em `docs/validation/README.md`. | O exemplo volta ao começo: nenhuma `303`, `305`, `306` nem `307`. |

### Parte 6: o Codespace, uma branch de um repo que o token não enxerga

Esta parte precisa do que o "Preparar" diz. Abaixo, `{repo}` é o repo de verdade, `{BRANCH}` a branch de trabalho enviada ao remoto, `{CHAVE}` a chave inteira de uma Sub-task sem pasta e `{STORY}` a pasta da Story.

| # | Faça | Deve aparecer |
|---|---|---|
| 27 | Clique no `+` da Story e cole o endereço de `{BRANCH}` de um repo que o token do ambiente **não** enxerga (`https://{site}/{dono}/{repo}/tree/{BRANCH}`). Se a branch não tem a chave no nome, digite `{CHAVE}` na segunda caixa. | A caixa fecha na hora, sem pedir login e sem barra de progresso, e a linha `{CURTA} {repo}`, com `no worktree`, aparece: nada é lido da rede. |
| 28 | Clique no `play` da Sub-task e escolha `{repo}`. | O passo da branch traz `{BRANCH}` em primeiro, com `on the remote`, se o repo é alcançado pelo `git`; se a procura no remoto falhar, a caixa do nome abre direto, com ` · no access: cannot check the remote`. **Anote** qual dos dois aconteceu e a mensagem do canal `Ticketree`. |
| 29 | Com o repo alcançado, no passo da branch escolha `{BRANCH}`; ou, na caixa do nome, com a Sub-task registrada pela chave, digite `{BRANCH}`. | Na caixa, embaixo, `Branch {BRANCH} is on the remote. Press Enter to start on it.`, e **o Enter fecha a caixa**. A linha vira a do worktree. **Anote** o tempo. |
| 30 | No terminal: `git -C {STORY}/{CHAVE}/{repo} status -sb`. | `## {BRANCH}...origin/{BRANCH}`, sem `[ahead` nem `[behind`. |
| 31 | Desfaça à mão: `git -C {repo} worktree remove {STORY}/{CHAVE}/{repo}`, `git -C {repo} branch -D {BRANCH}`, a pasta `{STORY}/{CHAVE}` e a entrada de `{CHAVE}` em `pr-branches.json`. | A linha some da Story. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Testing Decisions" da spec da feature 34 e de `docs/reference/manual-checks.md`:

- **A mensagem de informação e o Enter** (passos 14, 17, 22 e 29): a cor de informação embaixo da caixa e, com ela, o Enter fechando a caixa. A imitação fecha a caixa com `Info` e `Warning`, como a documentação do VS Code diz, mas só o VS Code de verdade prova.
- **O seletor de repo e o passo da branch de verdade** (passos 6, 9, 23 e 25): o desenho do seletor, o item `not available`, e o Enter nele que não fecha o passo. Os testes usam a imitação de `createQuickPick`.
- **O Codespace** (passos 27 a 31): colar o endereço de uma branch de um repo que o token do ambiente não enxerga e dar Start nela. Os testes usam remotos locais, sem rede.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também a saída de `git -C {repo} worktree list` e `git -C {repo} branch` do repo do Start, o conteúdo de `z-tickets/.ticketree/pr-branches.json` e as linhas do canal `Ticketree` (View, Output).
