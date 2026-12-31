# Validação: 19 add-existing-subtask

Validado pelo dono: não

## Preparar

As partes 1 a 6 e a 8 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 7 precisa de algo de fora do exemplo: um Codespace com o pacote de teste instalado (jeito B), um workspace com a pasta das Stories e a pasta de uma Story de verdade, o `gh` logado, o endereço de um PR de um repo que o token alcança, cuja branch tem a chave de uma Sub-task dessa Story que ainda não tem pasta, e o endereço de um PR de um repo que o token não alcança.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou a pasta `workspace` do exemplo fora do repositório). Abra por Terminal, New Terminal.
- **O que o exemplo tem:** na pasta das Stories (`z-tickets`), as Stories `ACME-100`, `ACME-200` e `ACME-300`; `ACME-100` tem as Sub-tasks `ACME-101` e `ACME-102`, `ACME-200` tem `ACME-201` e `ACME-202`, `ACME-300` tem `ACME-301`; em "Other folders", `OPS-7`, `_retro` e `scratch`. A Story 300 começa fechada.
- **Ordem:** faça as partes 1 a 6 nesta ordem, no mesmo exemplo. A parte 6 apaga o que as outras criaram. A parte 8 (a branch, feature 34) começa nesse exemplo limpo; a parte 7 é do Codespace e pode ser feita antes ou depois dela.
- **Temas:** a parte 6 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Recarregar a janela:** abra a paleta (`Ctrl+Shift+P`) e escolha `Developer: Reload Window`. A árvore é lida de novo do zero.

## Passos

### Parte 1: o botão, a caixa e as recusas (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar. Passe o mouse sobre a linha `300 Export invoices to CSV`. | Dois botões na linha, nesta ordem: as setas do `sync` e o `+`. Com o mouse sobre o `+`, o tooltip `Add existing Sub-task…`; sobre o outro, `Sync this Story`. |
| 2 | Abra a paleta (`Ctrl+Shift+P`) e digite `Add existing`. | Nenhuma entrada `Ticketree: Add existing Sub-task…`. Feche a paleta com Esc. |
| 3 | Clique no `+` da linha `300`. | Uma caixa de texto no alto da janela, com o título `Add existing Sub-task to 300` e, embaixo, o texto `Sub-task key, pull request URL or branch`. A caixa está vazia, sem texto em cinza dentro e sem mensagem de erro. |
| 4 | Aperte Enter com a caixa vazia. | A caixa fecha. Nada muda na view `Stories`: a Story 300 continua fechada. |
| 5 | Clique no `+` da `300`, digite três espaços e aperte Enter. | A caixa fecha sem mensagem. Nada muda na view. |
| 6 | Clique no `+` da `300` e digite `ACME 302`, devagar. Olhe embaixo da caixa. Aperte Enter. | Embaixo da caixa, `Type an issue key, a pull request URL or a branch.`, sem apertar Enter. Com o Enter, a caixa continua aberta, com a mesma mensagem. |
| 7 | Apague e digite, um de cada vez, apertando Enter depois de cada um: `export totals`, `a..b`, `x.lock`, `https://github.example/acme/web-app/pull/`, `https://github.example/acme/web-app/issues/58`, `github.example/acme/web-app/pull/58`. | Os seis com `Type an issue key, a pull request URL or a branch.`; a caixa não fecha em nenhum. (`acme` e `ACME-302x`, que antes eram recusados, valem agora como nome de branch: ver a parte 8.) |
| 8 | Troque, um de cada vez, apertando Enter depois de cada um: `ACME-300`, `ACME-301`, `acme-201`, `ACME-200`, `OPS-7`. | Na ordem: `ACME-300 is the Story itself.`, `ACME-301 is already in this Story.`, `ACME-201 is already in Story 200.`, `ACME-200 is a Story.`, `OPS-7 already exists in Other folders.` A caixa não fecha em nenhum. |
| 9 | Aperte Esc. No terminal, rode `ls -A z-tickets/ACME-300` e `ls -A z-tickets/.ticketree`. | A caixa fecha. O primeiro `ls` mostra só `ACME-301` e `ticket.md`: nenhuma pasta nova. O segundo não mostra `pr-branches.json`. |
| 10 | No terminal, crie uma pasta escondida na Story 300 (o issue file diz outro pai): `mkdir z-tickets/ACME-300/ACME-304` e `printf '**Key:** ACME-304\n**Type:** Sub-task\n**Parent:** ACME-100\n**Summary:** Elsewhere\n' > z-tickets/ACME-300/ACME-304/ticket.md`. Clique no `+` da `300`, digite `ACME-304` e aperte Enter. | `ACME-304 already has a folder in this Story.` embaixo da caixa, e a caixa não fecha. Aperte Esc. |
| 11 | No terminal: `rm -r z-tickets/ACME-300/ACME-304`. | Nenhuma saída. |

### Parte 2: pela chave (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 12 | Com a Story 300 fechada, clique no `+` da `300`, digite ` acme-302 ` (com um espaço antes e outro depois) e aperte Enter. | A caixa fecha. Na hora, a Story 300 abre, e a linha `302` aparece depois de `301`, com a descrição `no worktree` e o ícone `repo` apagado, como a `301`. Ela fica selecionada, e o foco está na view `Stories`: as setas do teclado andam a partir dela. Nenhum aviso. |
| 13 | No terminal: `ls -A z-tickets/ACME-300/ACME-302` e `ls -A z-tickets/.ticketree`. | O primeiro não mostra nada: a pasta existe, com o nome em maiúsculas, e está vazia. O segundo ainda não mostra `pr-branches.json`: a entrada pela chave não grava o repo. |
| 14 | Clique no `+` da `300`, digite `OPS-303` e aperte Enter. | A linha `303` aparece depois de `302`, selecionada, com `no worktree`. No terminal, `ls z-tickets/ACME-300` mostra `ACME-301  ACME-302  OPS-303  ticket.md`. |

### Parte 3: o repo guardado e o arquivo estragado (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 15 | Olhe a linha da Sub-task 102, na Story 100. | `102 web-app`, com `no worktree`: o repo vem do primeiro plan ticket. |
| 16 | No terminal, grave à mão um repo para ela: `printf '{"version":1,"subtasks":{"ACME-102":{"repo":"payments-api","branch":"ACME-102-late-fee-row"}}}\n' > z-tickets/.ticketree/pr-branches.json`. Recarregue a janela. | A linha passa a `102 payments-api`, com `no worktree`: o repo guardado vale mais que o do plano. Nenhum aviso. |
| 17 | No terminal: `printf '{ nope' > z-tickets/.ticketree/pr-branches.json`. Recarregue a janela. | Um aviso de erro: `Could not read the saved repos and branches.`, com um só botão, `Show output`. A linha volta a `102 web-app`. |
| 18 | Clique em `Show output`. | O canal `Ticketree` abre, com a linha `{caminho do exemplo}/z-tickets/.ticketree/pr-branches.json: {primeira linha do erro}`. **Anote** o erro. |
| 19 | Clique no `+` da linha `200 Invoice list filters`, cole `https://github.example/acme/web-app/pull/77` e aperte Enter. | O mesmo aviso `Could not read the saved repos and branches.`, com `Show output`. A barra de progresso da view `Stories` não corre, e nada é criado: no terminal, `ls z-tickets/ACME-200` mostra `ACME-201  ACME-202  spec.md  ticket.md`. |
| 20 | Clique no `+` da `200`, digite `ACME-203` e aperte Enter. | A linha `203` aparece depois de `202`, selecionada, com `no worktree`: a entrada pela chave funciona com o arquivo estragado. O aviso `Could not read the saved repos and branches.` sai de novo, porque a árvore relê na hora e o arquivo continua estragado. |
| 21 | No terminal: `cat z-tickets/.ticketree/pr-branches.json`. | `{ nope`, como estava: a extensão não apaga nem reescreve o arquivo estragado. |
| 22 | No terminal: `rm z-tickets/.ticketree/pr-branches.json`. Recarregue a janela. | Nenhum aviso. A linha `102 web-app`, como no passo 15. |

### Parte 4: o PR que não se lê (tema `Dark Modern`)

O endereço `https://github.example/...` não é de um GitHub de verdade: o `gh` não consegue lê-lo, e é isso que esta parte confere.

| # | Faça | Deve aparecer |
|---|---|---|
| 23 | Clique no `+` da `300`, cole `https://github.example/acme/web-app/pull/58/files` e aperte Enter. | A caixa fecha. A barra de progresso corre no topo da view `Stories` enquanto o `gh` responde, e some. Um aviso de erro: `Cannot read that pull request: no access.`, com um só botão, `Show output`. Nenhuma linha nova. |
| 24 | Clique em `Show output`. | No canal `Ticketree`, a linha `https://github.example/acme/web-app/pull/58: {primeira linha do erro}`, sem o `/files`. **Anote** o erro que o `gh` deu. |
| 25 | No terminal: `ls z-tickets/ACME-300` e `ls -A z-tickets/.ticketree`. | O mesmo do passo 14, e nenhum `pr-branches.json`: nada foi criado nem gravado. |

### Parte 5: a pasta que não se cria (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 26 | No terminal: `chmod a-w z-tickets/ACME-300`. Clique no `+` da `300`, digite `ACME-305` e aperte Enter. | Um aviso de erro: `Could not create the folder of ACME-305.`, com um só botão, `Show output`. A view não muda. **Anote:** se a pasta foi criada assim mesmo, o terminal roda como `root`, que escreve sem permissão; repita fora do Codespace. |
| 27 | Clique em `Show output`. | O canal `Ticketree` abre, com a linha `{caminho do exemplo}/z-tickets/ACME-300/ACME-305: EACCES: permission denied, mkdir '{caminho do exemplo}/z-tickets/ACME-300/ACME-305'`. |
| 28 | No terminal: `chmod u+w z-tickets/ACME-300`. | Nenhuma saída. |

### Parte 6: tema claro, a captura e a limpeza

| # | Faça | Deve aparecer |
|---|---|---|
| 29 | Troque para `Light Modern`. Clique no `+` da `300`, digite `ACME-306` e aperte Enter. | A linha `306` selecionada, com `no worktree` legível e o ícone `repo` apagado, distinto do ícone das Sub-tasks com worktree. |
| 30 | Compare com as capturas `shots/add-subtask-from-pr.dark.png` e `shots/add-subtask-from-pr.light.png`, que o `pnpm shot` grava (ou o cenário `Add Sub-task from PR` na página do simulador). | A captura mostra, na Story 200 aberta, a linha `201 web-app` com `no worktree`, selecionada, antes de `202 shared-types`: é o que a parte 7 deve dar com um PR de verdade. As cores do VS Code de verdade podem diferir um pouco das da captura. **Anote** a diferença, se houver. Volte para `Dark Modern`. |
| 31 | No terminal: `rm -r z-tickets/ACME-300/ACME-302 z-tickets/ACME-300/OPS-303 z-tickets/ACME-300/ACME-306 z-tickets/ACME-200/ACME-203`. | Em alguns segundos, as linhas `302`, `303`, `306` e `203` somem. |

### Parte 7: PRs de verdade, no Codespace

Esta parte precisa do que o "Preparar" diz: o `gh` logado e dois endereços de PR, um de um repo que o token alcança, com a chave de uma Sub-task da Story no nome da branch, e um de um repo que ele não alcança. Abaixo, `{PR}` é o primeiro, `{CHAVE}` a chave da Sub-task, `{STORY}` a pasta da Story e `{repo}` o repo do PR.

| # | Faça | Deve aparecer |
|---|---|---|
| 32 | No terminal: `gh pr view {PR} --json number,title,headRefName,isCrossRepository`. | Um objeto JSON com `number`, `title`, `headRefName` e `isCrossRepository`, como `fixtures/gh/pr-view-58.json` no repositório do Ticketree, com `isCrossRepository` `false` num PR do próprio repo. Se houver um PR de fork à mão, o mesmo comando com ele dá `true`. **Anote** se faltar um campo ou se o formato for outro. |
| 33 | Clique no `+` da linha da Story, cole `{PR}` e aperte Enter. | A caixa fecha, a barra de progresso corre no topo da view `Stories` e some. A linha `{short key} {repo}`, com `no worktree`, aparece na Story aberta, selecionada. Nenhum aviso. |
| 34 | No terminal: `ls -A {STORY}/{CHAVE}` e `cat {pasta das Stories}/.ticketree/pr-branches.json`. | O `ls` não mostra nada: a pasta está vazia. O arquivo tem, para `{CHAVE}`, o `repo` igual ao do endereço e a `branch` igual à `headRefName` do passo 32. |
| 35 | Recarregue a janela. | A linha continua `{short key} {repo}`. |
| 36 | Clique no `+` da mesma Story e cole `{PR}` de novo. | A barra corre e some. Um aviso de erro sem botão: `{CHAVE} is already in this Story.` Nada muda no arquivo do passo 34. |
| 37 | Clique no `+` da Story e cole o endereço do PR do repo que o token não alcança. | `Cannot read that pull request: no access.`, com `Show output`. No canal, `{endereço}: {primeira linha do erro}`. **Anote** a mensagem do `gh`, que vai para `docs/reference/manual-checks.md`. |
| 38 | Se tiver um PR alcançável cuja branch e título não têm chave: clique no `+` da Story e cole o endereço dele. Se não tiver, pule. | Uma segunda caixa, com o título `Add existing Sub-task to {short key da Story}` e o texto `No issue key in pull request #{número}. Type the Sub-task key.` Aperte Esc: nada é criado e o arquivo do passo 34 não muda. |
| 39 | Apague à mão o que o passo 33 criou: a pasta `{STORY}/{CHAVE}` e a entrada de `{CHAVE}` em `pr-branches.json`. | A linha some da Story. |

### Parte 8: a branch, pelo endereço e pelo nome (tema `Dark Modern`)

Vale o exemplo limpo, como depois da parte 6. Nada é lido da rede neste caminho: o endereço `https://github.example/...` não precisa existir (feature 34).

| # | Faça | Deve aparecer |
|---|---|---|
| 40 | Clique no `+` da `300`, cole `https://github.example/acme/billing-api/tree/ACME-302-export-totals` e aperte Enter. | A caixa fecha na hora, sem a barra de progresso da view `Stories` (o `gh` não é chamado). A Story 300 abre, e a linha `302 billing-api`, com `no worktree`, aparece selecionada, depois de `301`. |
| 41 | No terminal: `ls -A z-tickets/ACME-300/ACME-302` e `cat z-tickets/.ticketree/pr-branches.json`. | O `ls` não mostra nada: a pasta existe e está vazia. O arquivo tem, para `ACME-302`, `{"repo":"billing-api","branch":"ACME-302-export-totals"}`, sem o campo `fork`. |
| 42 | Clique no `+` da `300` e cole o mesmo endereço, sem apertar Enter. | Embaixo da caixa, `ACME-302 is already in this Story.`, ainda sem Enter: a chave se lê do endereço enquanto se digita. Com o Enter, a caixa não fecha. Aperte Esc. |
| 43 | Clique no `+` da `300`, cole `https://github.example/acme/billing-api/tree/export-totals` e aperte Enter. | A primeira caixa fecha e abre uma segunda, com o título `Add existing Sub-task to 300` e o texto `No issue key in branch export-totals. Type the Sub-task key.`, vazia. |
| 44 | Na segunda caixa, digite `export`, e depois `ACME-302`. Olhe embaixo da caixa. | Para `export`, `Enter an issue key, like ACME-123.`; para `ACME-302`, `ACME-302 is already in this Story.`. O Enter não fecha a caixa em nenhum dos dois. |
| 45 | Troque o texto por `ACME-303` e aperte Enter. | A caixa fecha, e a linha `303 billing-api`, com `no worktree`, aparece selecionada. No arquivo `pr-branches.json`, `ACME-303` tem `billing-api` e `export-totals`. |
| 46 | Clique no `+` da `300`, digite `export-totals`, sem ser chave nem endereço, e aperte Enter. | Um seletor no alto da janela, com o título `Add existing Sub-task to 300` e o texto `Pick the repo of export-totals`, com os seis repos em ordem alfabética, sem descrição e nenhum marcado. Ele abre na hora. |
| 47 | Aperte Esc. Rode `ls z-tickets/ACME-300`. | O seletor fecha, sem aviso, e nenhuma pasta nova aparece. |
| 48 | Clique no `+` da `300`, digite `feature/acme-304-export`, aperte Enter e escolha `web-app` no seletor. | A caixa e o seletor fecham, e a linha `304 web-app`, com `no worktree`, aparece selecionada. O arquivo tem, para `ACME-304`, `web-app` e `feature/acme-304-export`. |
| 49 | Clique no `+` da `300`, digite `ACME-305` e aperte Enter. Depois digite `acme-305-export`, escolha `billing-api` e olhe a Story. | `ACME-305` é lida como chave, não como branch: nenhum seletor abre e a linha `305` aparece, sem repo. Com `acme-305-export`, a chave `ACME-305` já está na Story: embaixo da caixa, `ACME-305 is already in this Story.`, sem abrir o seletor. Aperte Esc. |
| 50 | Digite, um de cada vez: `export totals`, `a..b`, `.../tree/` (o endereço sem branch, `https://github.example/acme/billing-api/tree/`). | Os três com `Type an issue key, a pull request URL or a branch.`. |
| 51 | No terminal: `rm -r z-tickets/ACME-300/ACME-302 z-tickets/ACME-300/ACME-303 z-tickets/ACME-300/ACME-304 z-tickets/ACME-300/ACME-305` e `rm z-tickets/.ticketree/pr-branches.json`. | Em alguns segundos, as linhas `302`, `303`, `304` e `305` somem. |

O Start dessas Sub-tasks está em `docs/validation/20-start-subtask.md` (parte 8) e em `docs/validation/34-start-on-existing-branch.md`.

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Decisões de teste" da spec da feature 19 e de `docs/reference/manual-checks.md`:

- **A caixa de verdade** (passos 3 a 10 e 40 a 50): a mensagem embaixo da caixa enquanto se digita, o Enter recusado com ela, e o Enter na caixa vazia fechando. Os testes usam a imitação da `showInputBox`.
- **O seletor de repo de verdade** (passos 46 e 47): o seletor com o título e o texto de ajuda, sem item marcado, e o Esc que não cria nada. Os testes usam a imitação de `createQuickPick`, e a captura é `shots/add-subtask-pick-repo.dark.png`.
- **O `+` depois do `sync` na linha da Story, e fora da paleta** (passos 1 e 2): os testes conferem o manifesto, que o VS Code desenha.
- **A Story fechada que se abre, e a linha nova selecionada, com o foco** (passos 12, 14, 20 e 33): os testes só conferem o pedido `TreeView.reveal` com `select` e `focus`, e a captura desenha a seleção que a imitação guarda.
- **A barra de progresso da view enquanto o `gh` lê** (passos 23, 33 e 36): o simulador a congela.
- **O `gh` de verdade** (passos 23, 24 e 32 a 38): os testes usam a saída gravada `fixtures/gh/pr-view-58.json` e nunca a rede. Os campos `number`, `title`, `headRefName` e `isCrossRepository` do `gh pr view` (`false` num PR do próprio repo, `true` num de fork), e a mensagem de erro de um repo que o token não alcança, só se conferem aqui. O comando está como não conferido em `docs/reference/git-commands.md`.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também a saída de `ls -A` da pasta da Story, o conteúdo de `.ticketree/pr-branches.json` e as linhas do canal `Ticketree` (View, Output). Na parte 7, cole a saída do `gh pr view` do passo 32.
