# Validação: 20 start-subtask

Validado pelo dono: não

## Preparar

As partes 1 a 6 e a 8 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo, montado do zero (no jeito A, **Ticketree on a fresh sandbox**). A parte 7 precisa de algo de fora do exemplo: um Codespace com o pacote de teste instalado (jeito B) e um workspace com:

- a pasta das Stories e a pasta de uma Story de verdade, com duas Sub-tasks sem worktree (duas pastas com o nome da chave, com ou sem issue file);
- em `ticketree.referenceRepos`, um repo de verdade que o token do Codespace alcança, clonado com `git clone --filter=blob:none` na raiz do workspace;
- no remoto desse repo, uma branch com a chave da segunda Sub-task no nome (por exemplo `{CHAVE2}-teste`), enviada antes;
- se tiver, em `ticketree.referenceRepos`, um segundo repo clonado cujo remoto o token não alcança.

Abaixo, na parte 7: `{repo}` é o repo de verdade; `{CHAVE1}` e `{CHAVE2}` são as chaves inteiras das duas Sub-tasks; `{CURTA1}` é a chave curta da primeira, o número depois do hífen (para `ACME-102`, `102`); `{BRANCH}` é a branch do remoto com a chave da segunda, enviada antes; `{STORY}` é a pasta da Story.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou a pasta `workspace` do exemplo fora do repositório). Abra por Terminal, New Terminal. Os remotos do exemplo ficam ao lado dela, em `../remotes`.
- **O que o exemplo tem:** a Story `ACME-100` com `101 billing-api` (com worktree) e `102 web-app` (sem worktree, com plano em `web-app`, título `[web-app] Show late fee`); a Story `ACME-300` com `301` (sem worktree, sem plano, título `[billing-api] CSV export endpoint`). A Story 300 começa fechada. Os seis repos da Reference são `admin-tools`, `billing-api`, `docs-site` (clone raso), `legacy-reports` (o remoto não existe), `shared-types` e `web-app`. A janela busca os seis repos assim que abre (`docs/validation/09-sync.md`, "O que o exemplo tem"), e é nessa busca que `legacy-reports` fica `no access`: por isso o passo do repo do Start o descreve com `no access`.
- **Se a busca da abertura não rodar:** se `legacy-reports` não aparecer com `no access` em até um minuto depois de abrir a janela, clique em `Sync all repos` na view `Stories`. Isso acontece quando outra janela já buscou o exemplo há menos de 15 minutos, por exemplo a que ficou aberta enquanto o exemplo era montado de novo: os outros cinco repos estão em dia, `legacy-reports` fica fora da conta porque a busca dele falhou, e o `no access` só existe na janela que fez a busca. Não é defeito: é a regra da feature 10, a mesma do passo 32 de `docs/validation/09-sync.md`.
- **A instalação depois do Start:** desde a feature 21, um Start que dá certo num repo com comando de instalação roda a instalação no worktree novo, e a linha passa de `starting…` a `installing…` antes de virar a do worktree (`docs/validation/21-install-and-hooks.md`). Para ver só o Start, como os passos abaixo dizem, desligue a instalação antes da parte 1: em `.vscode/settings.json` do exemplo, acrescente `"ticketree.installCommands": { "billing-api": "", "web-app": "" },` logo depois da `{` do começo e salve. O exemplo montado de novo na parte 6 não tem essa linha. Na parte 7, no workspace do Codespace, ponha do mesmo jeito `"ticketree.installCommands": { "{repo}": "" },`.
- **Ordem:** faça as partes 1 a 6 nesta ordem, no mesmo exemplo. A parte 6 volta o exemplo ao começo. A parte 8 (a branch, feature 34) começa nesse exemplo limpo; a parte 7 é do Codespace e pode ser feita antes ou depois dela.
- **Temas:** a parte 3 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.
- **Largura da sidebar:** na largura em que ela abre, a descrição de uma linha pode aparecer cortada no fim, com `…`. Antes do primeiro passo, alargue a sidebar, arrastando a borda dela, até a descrição de `201 web-app` aparecer inteira: `↓5 · conflict in 2 files ↑2`. Os passos esperam o texto inteiro.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **A procura no remoto:** no exemplo os remotos são pastas locais, e o passo ocupado do passo da branch pode passar rápido demais para ver. Ele só se vê com calma na parte 7.
- **Item marcado e item realçado:** quando a extensão não marca nenhum item, o seletor do VS Code pode realçar o primeiro da lista mesmo assim. É o jeito dele, e não uma falha. A captura não realça nenhum.

## Passos

### Parte 1: o botão e o passo do repo (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar. Passe o mouse sobre a linha `102 web-app`, na Story 100, e depois sobre `101 billing-api`. | Na `102`, com `no worktree`, um só botão, o triângulo `play`, com o tooltip `Start`. Na `101`, que tem worktree, nenhum `play`: só as setas do `sync`. |
| 2 | Abra a paleta (`Ctrl+Shift+P`) e digite `Start`. | Nenhuma entrada `Ticketree: Start`. Feche a paleta com Esc. |
| 3 | No terminal: `ls -A z-tickets/ACME-100/ACME-102` e `git -C web-app worktree list`. | O `ls` mostra `ticket.md` e `tickets`. O `git` mostra duas linhas: `web-app` na `[main]` e `z-tickets/ACME-200/ACME-201/web-app` na `[ACME-201-invoice-filters]`. |
| 4 | Clique no `play` da `102`. | Um seletor no alto da janela, com o título `Start 102` e, na caixa vazia, o texto `Pick the repo`. Embaixo, os seis repos em ordem alfabética: `admin-tools`, `billing-api`, `docs-site` com `shallow` ao lado, `legacy-reports` com `no access` ao lado, `shared-types` e `web-app`. `web-app` vem marcado: o Enter escolheria ele. |
| 5 | Compare com as capturas `shots/start-pick-repo.dark.png` e `shots/start-pick-repo.light.png`, que o `pnpm shot` grava (ou o cenário `Start: pick the repo` na página do simulador). | O mesmo título, o mesmo texto, a mesma lista e o mesmo item marcado, com uma diferença esperada: na captura, `legacy-reports` vem sem `no access`, porque o cenário não busca os repos. As cores e as medidas do VS Code de verdade podem diferir um pouco das da captura. **Anote** outra diferença, se houver. |
| 6 | Aperte Esc. Rode de novo os dois comandos do passo 3. | O seletor fecha, sem aviso. A linha continua `102 web-app`, `no worktree`. Os comandos mostram o mesmo do passo 3: nada foi criado. |

### Parte 2: a branch nova e as recusas (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 7 | Clique no `play` da `102` e aperte Enter em `web-app`. | O remoto de `web-app` não tem branch com a chave `ACME-102`, e por isso o passo da branch fecha sozinho e abre uma caixa de texto, com o título `Start 102`, o texto `Name the new branch, made from origin/main, or type a branch of the remote` e o nome `ACME-102-show-late-fee` já escrito. |
| 8 | Apague o nome todo. Olhe embaixo da caixa. Aperte Enter. Depois digite três espaços e aperte Enter. | Embaixo da caixa, `Enter a branch name.`, sem apertar Enter. Com o Enter, a caixa não fecha, nas duas vezes. |
| 9 | Troque o texto por `ACME-201-invoice-filters` e aperte Enter. | Embaixo da caixa, `Branch ACME-201-invoice-filters already exists.`, e a caixa não fecha. |
| 10 | Aperte Esc. Rode de novo os dois comandos do passo 3. | A caixa fecha, sem aviso. O mesmo do passo 3: nada foi criado. |
| 11 | No terminal: `git -C web-app tag ACME-201-invoice-filters`, uma tag com o mesmo nome da branch do worktree de `ACME-201`. Clique no `play` da `102`, aperte Enter em `web-app`, troque o nome por `ACME-201-invoice-filters` e aperte Enter. Depois aperte Esc e rode de novo os dois comandos do passo 3. | O comando não mostra nada. Embaixo da caixa, `Branch ACME-201-invoice-filters already exists.`, e a caixa não fecha: a tag de mesmo nome não esconde a branch. Com o Esc, a caixa fecha, sem aviso, e os comandos mostram o mesmo do passo 3. A tag fica até a parte 6. |
| 12 | Clique no `play` da `102`, aperte Enter em `web-app`, troque o nome por `bad..name` e aperte Enter. | A linha `102` gira (`starting…`) por um instante. Um aviso de erro: `Start failed in web-app (102). fatal: 'bad..name' is not a valid branch name`, com um só botão, `Show output`. A linha volta a `102 web-app`, `no worktree`. |
| 13 | Clique em `Show output`. Rode de novo os dois comandos do passo 3, e `git -C web-app branch --list 'bad*'`. | No canal `Ticketree`, a linha `{caminho do exemplo}/z-tickets/ACME-100/ACME-102/web-app: fatal: 'bad..name' is not a valid branch name` e, embaixo, o erro do git sem as linhas `hint:`. Os comandos mostram o mesmo do passo 3, e o terceiro não mostra nada: nada ficou pela metade. |
| 14 | Clique no `play` da `102`, aperte Enter em `web-app` e Enter na caixa, com o nome proposto. | A linha `102` gira, com o ícone `loading~spin`, a descrição `starting…` e nenhum botão, enquanto o worktree nasce. Depois, sem aviso nenhum, a linha vira `102 web-app`, com `local only hooks missing` (o worktree novo nasce sem os hooks do Husky instalados), e ganha embaixo a linha `ACME-102-show-late-fee`. Com o mouse em cima, nenhum `play`. |
| 15 | No terminal: `git -C z-tickets/ACME-100/ACME-102/web-app status -sb`, `git -C z-tickets/ACME-100/ACME-102/web-app rev-parse HEAD` e `git -C web-app rev-parse origin/main`. | O primeiro começa com `## ACME-102-show-late-fee`, sem `...origin/`: a branch nova não rastreia nada. O segundo e o terceiro mostram o mesmo commit. |

### Parte 3: a branch do remoto (tema `Light Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 16 | Troque para `Light Modern`. No terminal, envie ao remoto de `billing-api` uma branch com a chave de `ACME-301`, como um colega faria: `git clone -q ../remotes/billing-api.git /tmp/ticketree-start-billing` e depois `git -C /tmp/ticketree-start-billing push -q origin HEAD:refs/heads/ACME-301-export-csv`. | Nenhuma saída. A tela não muda. |
| 17 | Abra a Story 300. Clique no `play` da linha `301`. | O seletor `Start 301`, com `Pick the repo` e os seis repos, com `shallow` em `docs-site` e `no access` em `legacy-reports`, e nenhum marcado: a `301` não tem plano. O primeiro pode vir realçado (ver "Item marcado e item realçado", no "Preparar"). |
| 18 | Aperte Enter em `billing-api` (desça com as setas). | O passo da branch, com o título `Start 301`. Por um instante, o texto `Looking for branches of ACME-301 on the remote…` e a barra de ocupado embaixo da caixa (pode passar rápido demais para ver). Depois, o texto `Pick the branch` e duas opções, nesta ordem: `ACME-301-export-csv` com `on the remote` ao lado, e `Create a new branch` com `from origin/main`. Nenhuma vem marcada; a primeira pode vir realçada. |
| 19 | Compare com as capturas `shots/start-pick-branch.light.png` e `shots/start-pick-branch.dark.png` (ou o cenário `Start: pick the branch`). | O mesmo título, o mesmo texto e as mesmas duas opções, legíveis no tema claro. Na captura, nenhuma opção vem realçada. **Anote** a diferença, se houver. |
| 20 | Escolha `Create a new branch`. Troque o nome por `ACME-301-export-csv`, sem apertar Enter, e olhe embaixo da caixa. | A caixa abre com `ACME-301-csv-export-endpoint` já escrito. Com o nome trocado, embaixo da caixa, como informação (borda de informação, não o vermelho de erro), `Branch ACME-301-export-csv is on the remote. Press Enter to start on it.` O Enter dessa mensagem é conferido na parte 8. |
| 21 | Aperte Esc. Clique no `play` da `301`, escolha `billing-api` e depois `ACME-301-export-csv`. | Com o Esc, a caixa fecha, sem aviso, e nada é criado. Depois, sem caixa: a linha `301` gira com `starting…` e, sem aviso, vira `301 billing-api`, com `hooks missing` na descrição (o worktree novo nasce sem os hooks do Husky instalados), e a linha `ACME-301-export-csv` embaixo. |
| 22 | No terminal: `git -C z-tickets/ACME-300/ACME-301/billing-api status -sb`. | `## ACME-301-export-csv...origin/ACME-301-export-csv`, sem `[ahead` nem `[behind`: o worktree rastreia a branch do remoto, sem diferença. |

### Parte 4: o clone raso e o remoto que não responde (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 23 | Volte para `Dark Modern`. No terminal: `mkdir z-tickets/ACME-300/ACME-302`, `git clone -q ../remotes/docs-site.git /tmp/ticketree-start-docs` e `git -C /tmp/ticketree-start-docs push -q origin HEAD:refs/heads/ACME-302-new-page`. | Em alguns segundos, a linha `302`, com `no worktree`, aparece na Story 300, depois da `301`. |
| 24 | Clique no `play` da `302` e escolha `legacy-reports`. | O passo da branch fecha sozinho, e a caixa abre direto, com o texto `Name the new branch, made from origin/main · no access: cannot check the remote` e o nome `ACME-302-` já escrito: a `302` não tem issue file, e por isso não tem título. |
| 25 | Aperte Esc. Olhe o canal `Ticketree` e a view `Reference`. | Nada foi criado. No canal, a linha `{caminho do exemplo}/legacy-reports: fatal: '…/remotes/missing.git' does not appear to be a git repository`. A linha `legacy-reports` da Reference está como estava antes do passo 24: a procura do Start não muda o `no access` dela. |
| 26 | Clique no `play` da `302` e escolha `docs-site`. | O passo da branch, com `Pick the branch` e duas opções: `ACME-302-new-page` com `not available: shallow clone`, e `Create a new branch` com `from origin/main`. |
| 27 | Aperte Enter em `ACME-302-new-page`. | Nada acontece: o passo continua aberto, e a linha `302` não gira. |
| 28 | Escolha `Create a new branch`, troque o nome por `ACME-302-docs-note` e aperte Enter. | A linha gira com `starting…` e depois, sem aviso, vira `302 docs-site`, com `shallow` na descrição, e a linha `ACME-302-docs-note` embaixo: no clone raso, a branch nova funciona. |

### Parte 5: a branch do PR (tema `Dark Modern`)

O "Add existing Sub-task…" com o endereço de um PR precisa do `gh` de verdade, que o exemplo não tem. Aqui o repo e a branch do PR entram à mão em `pr-branches.json`, como o "Add existing Sub-task…" os gravaria (`docs/reference/file-formats.md`), numa branch sem a chave no nome.

| # | Faça | Deve aparecer |
|---|---|---|
| 29 | No terminal: `git -C /tmp/ticketree-start-billing push -q origin HEAD:refs/heads/fix-csv-totals`, `mkdir -p z-tickets/.ticketree`, `printf '{"version":1,"subtasks":{"ACME-303":{"repo":"billing-api","branch":"fix-csv-totals"}}}\n' > z-tickets/.ticketree/pr-branches.json` e, por último, `mkdir z-tickets/ACME-300/ACME-303`. | Em alguns segundos, a linha `303 billing-api`, com `no worktree`, aparece na Story 300, depois da `302`: o repo do rótulo é o guardado. |
| 30 | Clique no `play` da `303`. | O seletor `Start 303`, com `Pick the repo` e os seis repos, e `billing-api` marcado: o repo do PR. |
| 31 | Aperte Enter em `billing-api`. | O passo da branch, com `Pick the branch` e duas opções, nesta ordem: `fix-csv-totals` com `on the remote`, mesmo sem a chave no nome, e `Create a new branch` com `from origin/main`. |
| 32 | Aperte Esc. Clique no `play` da `303` e escolha `web-app`. | Com o Esc, o passo fecha, sem aviso. Com `web-app`, a branch do PR não aparece: o passo da branch fecha sozinho e a caixa abre direto, com `ACME-303-` já escrito. |
| 33 | Aperte Esc. Clique no `play` da `303`, escolha `billing-api` e depois `fix-csv-totals`. Rode `git -C z-tickets/ACME-300/ACME-303/billing-api status -sb`. | A caixa fecha, sem aviso. Depois, sem caixa, a linha `303` gira com `starting…` e vira `303 billing-api`, com `hooks missing` na descrição (o worktree novo nasce sem os hooks do Husky instalados), e a linha `fix-csv-totals` embaixo. O comando mostra `## fix-csv-totals...origin/fix-csv-totals`, sem `[ahead` nem `[behind`. |

### Parte 6: a limpeza

| # | Faça | Deve aparecer |
|---|---|---|
| 34 | No terminal: `rm -rf /tmp/ticketree-start-billing /tmp/ticketree-start-docs`. Feche a janela do exemplo. No jeito A, rode de novo **Ticketree on a fresh sandbox**; no B, rode `pnpm sandbox` e abra `.sandbox/workspace`. | O exemplo volta ao começo: `102 web-app` e `301` com `no worktree`, e nenhuma `302` nem `303`. O exemplo novo também não tem a tag `ACME-201-invoice-filters` do passo 11: `git -C web-app tag --list` não mostra nada. |

### Parte 7: o Start num repo de verdade, no Codespace

Esta parte precisa do que o "Preparar" diz. Os passos de terminal partem da raiz desse workspace.

| # | Faça | Deve aparecer |
|---|---|---|
| 35 | No terminal: `git -C {repo} config --get remote.origin.partialclonefilter`. | `blob:none`: o clone é parcial. |
| 36 | Clique no `play` da Sub-task `{CHAVE1}` e escolha `{repo}`. | O passo da branch, ocupado, com `Looking for branches of {CHAVE1} on the remote…` e a barra embaixo da caixa, enquanto o git pergunta ao remoto de verdade. Sem branch com a chave, a caixa do nome abre, com o nome proposto. **Anote** quanto tempo a procura levou, e se o VS Code ou o terminal pediu login (não deve pedir). |
| 37 | Aperte Enter na caixa. | A linha gira com `starting…` enquanto o git baixa os arquivos. Depois, sem aviso, a linha vira `{CURTA1} {repo}`, com `local only`, e a branch embaixo. Se `{repo}` usa Husky (guarda a pasta `.husky`), a descrição é `local only hooks missing`: o worktree novo nasce sem os hooks instalados. **Anote** quanto tempo a linha ficou em `starting…` e se pediu credencial. Se falhou, **anote** o aviso e a linha do canal `Ticketree`. |
| 38 | No terminal: `ls {STORY}/{CHAVE1}/{repo}` e `git -C {STORY}/{CHAVE1}/{repo} status -sb`. | Os arquivos do repo, e a branch nova, sem `...origin/`. |
| 39 | Clique no `play` da Sub-task `{CHAVE2}`, escolha `{repo}` e, no passo da branch, `{BRANCH}`. | `{BRANCH}` aparece em primeiro, com `on the remote`, antes de `Create a new branch`. Escolhida, a linha gira e vira a do worktree, sem aviso. **Anote** o tempo. |
| 40 | No terminal: `git -C {STORY}/{CHAVE2}/{repo} status -sb`. | `## {BRANCH}...origin/{BRANCH}`, sem `[ahead` nem `[behind`. |
| 41 | Se tiver o repo que o token não alcança: clique no `play` de uma Sub-task sem worktree e escolha esse repo. Se não tiver, pule este passo e o 42. | A caixa abre direto, com `· no access: cannot check the remote` no fim do texto. No canal `Ticketree`, a linha `{caminho do clone}: {primeira linha do erro}`. **Anote** a mensagem e quanto tempo levou até a caixa abrir (no máximo 30 segundos). |
| 42 | Aperte Esc. | A caixa fecha, sem aviso, e nada é criado. |
| 43 | Desfaça à mão o que os passos 37 e 39 criaram: `git -C {repo} worktree remove {STORY}/{CHAVE1}/{repo}`, o mesmo para `{CHAVE2}`, e `git -C {repo} branch -D` nas duas branches. | As duas linhas voltam a `no worktree`. |

### Parte 8: a branch que não tem a chave no nome (tema `Dark Modern`)

Vale o exemplo limpo, como depois da parte 6, e a feature 34. Esse exemplo não tem a linha que desliga a instalação (o "Preparar" diz): antes do passo 44, em `.vscode/settings.json`, acrescente `"ticketree.installCommands": { "billing-api": "", "web-app": "" },` logo depois da `{` do começo e salve, ou os Starts abaixo passam por `installing…` antes de virar a linha do worktree. Os passos de terminal preparam, no remoto de cada repo, o que um colega teria enviado.

| # | Faça | Deve aparecer |
|---|---|---|
| 44 | No terminal: `git clone -q ../remotes/billing-api.git /tmp/ticketree-start-totals`, `git -C /tmp/ticketree-start-totals push -q origin HEAD:refs/heads/export-totals`, `git clone -q ../remotes/web-app.git /tmp/ticketree-start-web`, `git -C /tmp/ticketree-start-web push -q origin HEAD:refs/heads/export-totals`, `git clone -q ../remotes/docs-site.git /tmp/ticketree-start-docs`, `git -C /tmp/ticketree-start-docs push -q origin HEAD:refs/heads/ACME-501-new-page` e `mkdir z-tickets/ACME-300/ACME-303 z-tickets/ACME-300/ACME-304`. | Em alguns segundos, as linhas `303` e `304`, com `no worktree`, aparecem na Story 300, depois da `301`. |
| 45 | Clique no `play` da `303` e escolha `billing-api`. | O passo da branch fecha sozinho (o remoto não tem branch com a chave `ACME-303`) e a caixa abre, com o título `Start 303`, o texto `Name the new branch, made from origin/main, or type a branch of the remote` e o nome `ACME-303-` já escrito. |
| 46 | Apague o nome e digite `export-totals`, sem apertar Enter. | Embaixo da caixa, como informação, com a borda de informação e não o vermelho de erro, `Branch export-totals is on the remote. Press Enter to start on it.` Compare com `shots/start-name-remote-branch.dark.png`. |
| 47 | Troque o texto, um de cada vez, por `Export-Totals`, por `main` e por ` export-totals ` (com um espaço de cada lado). | `Export-Totals`: nenhuma mensagem (é uma branch nova; maiúsculas contam). `main`: `Branch main already exists.`, em vermelho. ` export-totals `: a mesma informação do passo 46. |
| 48 | Deixe `export-totals` e aperte Enter. | **O Enter fecha a caixa** mesmo com a mensagem de informação embaixo. A linha `303` gira (`starting…`) e, sem aviso, vira `303 billing-api`, com `hooks missing` na descrição, e a linha `export-totals` embaixo. |
| 49 | No terminal: `git -C z-tickets/ACME-300/ACME-303/billing-api status -sb` e `git -C z-tickets/ACME-300/ACME-303/billing-api rev-list --left-right --count HEAD...@{u}`. | O primeiro dá `## export-totals...origin/export-totals`: o worktree rastreia a branch do remoto, e nenhuma branch nova saiu de `origin/main`. O segundo dá `0\t0`. |
| 50 | Clique no `play` da `304` e escolha `docs-site`, o clone raso. Digite `ACME-501-new-page`. | O passo da branch fecha sozinho. A caixa tem o texto `Name the new branch, made from origin/main`, sem o trecho `or type a branch of the remote`. Embaixo, em vermelho, `Branch ACME-501-new-page is on the remote, but not available: shallow clone.`, e o Enter não fecha a caixa. Aperte Esc. |
| 51 | Clique no `play` da `304` e escolha `legacy-reports`, o repo cujo remoto não responde. Digite `export-totals` e aperte Enter. | A caixa abre com ` · no access: cannot check the remote` no fim do texto de ajuda, e nenhuma mensagem aparece embaixo do nome: o remoto não foi consultado. O Enter fecha a caixa e cria uma branch **nova** com esse nome: a linha vira `304 legacy-reports`, com `export-totals` embaixo, e `git -C z-tickets/ACME-300/ACME-304/legacy-reports status -sb` dá `## export-totals`, sem `...origin/`. |
| 52 | Clique com o botão direito na linha `101 billing-api`, escolha `Add extra repo…`, depois `web-app`, e digite `export-totals`, sem apertar Enter. | A caixa tem o título `Add extra repo to 101`, o mesmo texto de ajuda do Start (`Name the new branch, made from origin/main, or type a branch of the remote`) e, embaixo, a mesma informação do passo 46. |
| 53 | Aperte Enter. | A caixa fecha, a linha `101 billing-api` gira com `adding web-app…` e a linha nova `101 web-app` aparece, com a branch `export-totals`. |
| 54 | No terminal: `printf '{"version":1,"subtasks":{"ACME-306":{"repo":"billing-api","branch":"main"},"ACME-307":{"repo":"admin-tools","branch":"ACME-104-audit-log"}}}\n' > z-tickets/.ticketree/pr-branches.json`, `git -C admin-tools push -q origin ACME-104-audit-log` e `mkdir z-tickets/ACME-300/ACME-306 z-tickets/ACME-300/ACME-307`. Clique no `play` da `306` e escolha `billing-api`; depois, no `play` da `307`, escolha `admin-tools`. | Na `306`, o passo da branch traz `main` com `not available: default branch`, e `Create a new branch` com `from origin/main`. Na `307`, `ACME-104-audit-log` com `not available: in use by the Reference`, e `Create a new branch` com `from origin/master`. Enter em `main`, ou em `ACME-104-audit-log`, deixa o passo aberto, sem aviso e sem criar nada. Aperte Esc nos dois. |
| 55 | No terminal: `rm -rf /tmp/ticketree-start-totals /tmp/ticketree-start-web /tmp/ticketree-start-docs`. Feche a janela do exemplo e monte-o de novo, como no passo 34. | O exemplo volta ao começo. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Decisões de teste" da spec da feature 20 e de `docs/reference/manual-checks.md`:

- **O botão `play` só na Sub-task sem worktree, e fora da paleta** (passos 1, 2 e 14): os testes conferem o manifesto, que o VS Code desenha.
- **Os passos de verdade** (passos 4, 7, 17, 18, 26, 27, 30 e 31): o seletor no alto da janela, o item marcado, o passo da branch ocupado com a barra do próprio seletor, e o Enter numa branch indisponível que não fecha o passo. Os testes usam a imitação de `createQuickPick`, e a captura congela a barra.
- **A caixa de verdade** (passos 7 a 9, 11, 20 e 24): o nome proposto já escrito, a mensagem embaixo da caixa enquanto se digita e o Enter recusado com ela. Os testes usam a imitação da `showInputBox`.
- **A mensagem de informação e o Enter** (passos 46 a 48, 52 e 53): a cor de informação embaixo da caixa e, com ela, o Enter fechando a caixa. A imitação fecha a caixa com `Info` e `Warning`, como a documentação do VS Code diz, mas o VS Code de verdade é a única prova (`docs/reference/manual-checks.md`).
- **O `starting…` girando e a linha virando a do worktree sem aviso** (passos 14, 21, 28, 33 e 37): a captura congela o ícone.
- **O Start num repo real com clone parcial** (passos 35 a 40): criar o worktree baixa arquivos pela rede e pede credencial. Os testes usam os remotos locais do sandbox, sem rede.
- **A procura num remoto real** (passos 36, 39 e 41): o tempo, o login que não deve ser pedido, e a mensagem de erro de um repo que o token não alcança.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também a saída de `git -C {repo} worktree list` e `git -C {repo} branch` do repo do Start, o `ls -A` da pasta da Sub-task e as linhas do canal `Ticketree` (View, Output).
