# Validação: 22 extra-repo

Validado pelo dono: não

## Preparar

As partes 1 a 5 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo, montado do zero (no jeito A, **Ticketree on a fresh sandbox**). A parte 6 precisa de algo de fora do exemplo: um Codespace com o pacote de teste instalado (jeito B), uma Sub-task de verdade com worktree num repo, e um segundo repo de verdade em `ticketree.referenceRepos`, clonado na raiz do workspace.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou a pasta `workspace` do exemplo fora do repositório). Abra por Terminal, New Terminal.
- **O que o exemplo tem:** `ACME-101` tem um worktree só, de `billing-api` (`101 billing-api`, com `↓3 ●2`). O plano de `ACME-101` só cita `billing-api`. O remoto de `web-app` não tem branch com `ACME-101` no nome. `web-app` tem `package-lock.json` e `.husky` no git.
- **A configuração:** no Explorer, abra `.vscode/settings.json` do workspace de exemplo. Para pôr um valor, acrescente a linha `"{nome}": {valor},` logo depois da `{` do começo e salve com `Ctrl+S`.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Ordem:** faça as partes 1 a 5 nesta ordem, no mesmo exemplo.
- **Temas:** a parte 3 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.

## Passos

### Parte 1: o menu e os passos (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Em `.vscode/settings.json`, ponha `"ticketree.issueUrlBase": "https://tracker.example/browse/",` e salve. Clique no ícone do Ticketree na activity bar. | Na Story 100, as linhas `101 billing-api` e `102 web-app`. |
| 2 | Clique com o botão direito em `101 billing-api`. | O menu com `Open in Jira` e, logo abaixo, `Add extra repo…`. Feche o menu com Esc. |
| 3 | Clique com o botão direito em `102 web-app`. | O menu só com `Open in Jira`: a Sub-task sem worktree não tem `Add extra repo…`. Feche com Esc. |
| 4 | Abra a paleta (`Ctrl+Shift+P`) e digite `extra`. | Nenhuma entrada `Ticketree: Add extra repo…`. Feche a paleta com Esc. |
| 5 | Clique com o botão direito em `101 billing-api` e em `Add extra repo…`. | Um seletor com o título `Add extra repo to 101`, o texto de ajuda `Pick the repo` e cinco repos, nesta ordem: `admin-tools`, `docs-site` (com `shallow`), `legacy-reports`, `shared-types`, `web-app`. `billing-api` não está. Nenhum vem marcado. |
| 6 | Aperte Esc. | O seletor fecha. A linha `101 billing-api` continua como estava, e a pasta `z-tickets/.ticketree` não tem `primary-repos.json` (no terminal: `ls z-tickets/.ticketree`). |
| 7 | No Explorer, abra `z-tickets/ACME-100/ACME-101/tickets/02-expose-late-fee-in-api.md`, troque `` **Repo:** `billing-api` `` por `` **Repo:** `web-app` `` e salve. Repita o passo 5. | O mesmo seletor, agora com `web-app` marcado. |
| 8 | Aperte Enter. | O passo da branch, com o mesmo título, ocupado por um instante com `Looking for branches of ACME-101 on the remote…`. Sem branch com a chave no remoto, ele fecha e abre a caixa com o título `Add extra repo to 101`, o texto `Name the new branch, made from origin/main` e o nome `ACME-101-calculate-late-fees`. |
| 9 | Aperte Esc. | A caixa fecha. Nada é criado: a pasta `z-tickets/ACME-100/ACME-101` não ganha `web-app` (no terminal: `ls z-tickets/ACME-100/ACME-101`), e `primary-repos.json` não existe. |

### Parte 2: o Add extra repo de `web-app` (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 10 | Repita os passos 5 e 8 e, na caixa, aperte Enter com o nome proposto. | A linha `101 billing-api` gira por um instante, com o ícone `loading~spin`, a descrição `adding web-app…` e nenhum botão. Depois, sem aviso nenhum, a Story 100 tem três linhas de Sub-task: `101 billing-api`, `101 web-app` e `102 web-app`. |
| 11 | Abra a linha `101 web-app`. | Embaixo dela, a linha `branch` com `ACME-101-calculate-late-fees`. A linha `101 web-app` diz `local only hooks missing` e, com o mouse em cima, tem o botão `Install`: o Add não instala. Não há linha `Plan` sob ela; a `Plan` continua só sob `101 billing-api`. |
| 12 | No terminal: `cat z-tickets/.ticketree/primary-repos.json`. | `{"version": 1, "subtasks": {"ACME-101": "billing-api"}}`, em várias linhas. |
| 13 | Clique com o botão direito em `101 web-app`. | O menu com `Open in Jira` e `Add extra repo…`. |
| 14 | Clique em `Add extra repo…`. | O seletor `Add extra repo to 101` com quatro repos: `admin-tools`, `docs-site`, `legacy-reports`, `shared-types`. Nem `billing-api` nem `web-app`. Aperte Esc. |
| 15 | Em `.vscode/settings.json`, ponha `"ticketree.referenceRepos": ["billing-api", "web-app"],` e salve. Clique com o botão direito em `101 billing-api` e em `Add extra repo…`. | O seletor com o título `Add extra repo to 101`, sem nenhum item, e o texto de ajuda `No other repo to add`. Aperte Esc: nada acontece. Tire a linha do `ticketree.referenceRepos` e salve. |

### Parte 3: as abas, a sigla e a view `Where am I` (temas `Dark Modern` e `Light Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 16 | No Explorer, abra `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`. | A aba `late-fee.ts · 101`, com a sigla `01` na cor da Story 100. |
| 17 | Abra `z-tickets/ACME-100/ACME-101/web-app/src/invoices/page.tsx`. | A aba `page.tsx · 101/web-app`, com a mesma sigla `01` e a mesma cor. Na status bar, o item Arquivo começa com `101 · web-app`. |
| 18 | Abra a view `Where am I` com `page.tsx` ativo. | A linha do arquivo diz `in web-app`, e as cópias são `101/web-app`, `201` e `REF`, nesta ordem. |
| 19 | Escreva uma linha em `page.tsx` e salve. Na view `Stories`, abra a linha `101 web-app` e clique no arquivo alterado `page.tsx`. | A aba de comparação com o título `page.tsx · 101/web-app (last commit ↔ disk)`. |
| 20 | Troque o tema para `Light Modern` e repita os passos 16 e 17. | As mesmas abas, a mesma sigla, com a cor da Story no tema claro. |
| 21 | Compare com as capturas `shots/extra-repo-tree.dark.png` e `shots/extra-repo-tree.light.png`, que o `pnpm shot` grava (ou o cenário `extra-repo-tree` na página do simulador). | As duas linhas de 101 na mesma ordem, e as abas `late-fee.ts · 101` e `invoice.tsx · 101/web-app`. As cores e as medidas do VS Code de verdade podem diferir um pouco. Volte ao tema `Dark Modern`. |

### Parte 4: os botões de cada linha (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 22 | Passe o mouse sobre `101 web-app` e clique no `sync` dela ("Sync this repo"). | Por um instante, a status bar diz `Syncing 1 of 1`: só `web-app` é buscado. A linha `101 billing-api` continua com `↓3 ●2` e os botões dela. |
| 23 | Passe o mouse sobre a linha da Story 100 e clique no `sync` dela ("Sync this Story"). | Por um instante, a status bar conta dois repos (`Syncing 1 of 2`, `Syncing 2 of 2`): `billing-api` e `web-app`. As três linhas de Sub-task continuam com os botões delas. |

### Parte 5: as falhas (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 24 | No terminal: `printf '{ not json' > z-tickets/.ticketree/primary-repos.json`. Recarregue a janela (paleta, `Developer: Reload Window`) e abra a view `Stories`. | O aviso de erro `Could not read the primary repos.`, com o botão `Show output`. O canal de saída recebe `{caminho do arquivo}: {primeira linha do erro}`. As linhas de 101 continuam `101 billing-api` e `101 web-app`, nesta ordem (o primeiro em ordem alfabética). |
| 25 | Clique com o botão direito em `101 billing-api` e em `Add extra repo…`. | O mesmo aviso, e nenhum seletor abre. `cat z-tickets/.ticketree/primary-repos.json` ainda mostra `{ not json`. |
| 26 | No terminal: `rm z-tickets/.ticketree/primary-repos.json`. Repita o passo 5 escolhendo `admin-tools` e, na caixa, troque o nome por `bad..name` e aperte Enter. | O aviso de erro `Start failed in admin-tools (101). fatal: 'bad..name' is not a valid branch name`, com o botão `Show output`. A pasta `z-tickets/ACME-100/ACME-101` não ganha `admin-tools`, e `cat z-tickets/.ticketree/primary-repos.json` mostra `"subtasks": {}`. |

### Parte 6: uma Sub-task de verdade com dois repos (Codespace)

| # | Faça | Deve aparecer |
|---|---|---|
| 27 | Na Sub-task de verdade, clique com o botão direito na linha dela e em `Add extra repo…`, escolha o segundo repo e uma branch. | A linha gira com `adding {repo}…`, e a linha `{shortKey} {repo}` aparece embaixo da principal, com a branch. Anote quanto tempo a linha girou. |
| 28 | Abra um arquivo do principal e um do extra. | A aba do principal `{arquivo} · {shortKey}`, e a do extra `{arquivo} · {shortKey}/{repo}`, com a mesma sigla e a mesma cor. |
| 29 | Num plan ticket da Sub-task, escreva o segundo repo na linha `**Repo:**`, abra uma sessão do Claude Code na Sub-task e peça a skill de implementação desse plan ticket. | A sessão trabalha no worktree do repo escrito no plan ticket, e não no principal. Anote o que ela fez. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Decisões de teste" da spec da feature 22 e de `docs/reference/manual-checks.md`:

- **O `Add extra repo…` no menu de verdade, logo depois do `Open in Jira`, nas duas linhas da Sub-task, fora da linha sem worktree e fora da paleta** (passos 2 a 4 e 13): os testes conferem o manifesto, que o VS Code desenha.
- **Os passos com o título `Add extra repo to 101` e o seletor vazio `No other repo to add`** (passos 5, 7, 8, 14 e 15): os testes imitam o seletor e a caixa.
- **A linha clicada girando com `adding web-app…`, e a linha nova aparecendo embaixo sem aviso** (passos 10 e 27): os testes imitam a árvore, e a captura congela o ícone.
- **As abas de verdade, com a mesma sigla e a mesma cor nos dois temas, e o título da comparação** (passos 16 a 21 e 28): o simulador desenha as abas, mas não com as medidas do VS Code.
- **Uma Sub-task real com dois repos, num remoto de verdade** (passos 27 e 28): os testes usam os remotos locais do sandbox.
- **A skill de implementação no worktree certo, pelo repo escrito no plan ticket** (passo 29): nenhum teste roda o Claude Code.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também as linhas do canal `Ticketree` (View, Output), o conteúdo de `z-tickets/.ticketree/primary-repos.json` (ou que ele não existe), e a saída de `ls z-tickets/ACME-100/ACME-101`. Na parte 6, troque o caminho pelo da pasta da Sub-task de verdade.
