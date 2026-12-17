# Validação: 23 first-run

Validado pelo dono: não

## Preparar

As partes 1 a 6 e 8 a 10 usam o jeito B de `docs/validation/README.md`. As partes 1, 4, 5, 8, 9 e 10 montam, cada uma, um exemplo novo fora do repositório com `node scripts/sandbox.ts {pasta}`. As partes 2 e 3 continuam no exemplo da parte 1. A parte 6 usa uma pasta simples, sem nenhum repo, criada com `mkdir`, sem o sandbox. O primeiro uso roda uma vez por workspace, e o VS Code lembra disso pela pasta: um exemplo já aberto antes não mostra mais nada. Por isso as partes 1, 4, 5, 6, 8, 9 e 10 usam, cada uma, uma pasta que nunca foi aberta. A parte 7 precisa de algo de fora do exemplo: um Codespace com o pacote de teste instalado e os repos de verdade do time.

- **Terminal:** os comandos partem da raiz do repositório `ticketree`, para montar o exemplo, e da raiz do workspace de exemplo (`~/ticketree-first-…/workspace`) para o resto. Abra por Terminal, New Terminal.
- **O que o exemplo tem:** no workspace root, os seis repos `admin-tools`, `billing-api`, `docs-site`, `legacy-reports`, `shared-types` e `web-app`, e a pasta das Stories `z-tickets`, com as Stories `ACME-100`, `ACME-200` e `ACME-300`. O `.vscode/settings.json` do workspace já traz os seis em `ticketree.referenceRepos`.
- **A configuração:** no Explorer, abra `.vscode/settings.json` do workspace de exemplo. Para tirar uma linha, apague-a e salve com `Ctrl+S`.
- **O CLI do Claude:** se ele não está instalado na máquina (nem no PATH, nem em `~/.local/bin/claude` ou `~/.claude/local/claude`), todo resumo deste roteiro termina com ` Claude CLI not found: sessions need it.`. Com ele instalado, o resumo termina no ponto depois de `Reference repos`. **Anote** qual dos dois você viu.
- **A barra do Ticketree:** o primeiro uso só começa quando uma das três views do Ticketree aparece. Ao abrir um exemplo, não clique no ícone do Ticketree antes do passo que pede.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Temas:** nada aqui tem cor própria; fique em `Dark Modern`.

## Passos

### Parte 1: o workspace já configurado (`~/ticketree-first-a`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Na raiz do repositório: `node scripts/sandbox.ts ~/ticketree-first-a`. Abra `~/ticketree-first-a/workspace` numa janela nova e confie na pasta. Não clique no ícone do Ticketree. Espere alguns segundos. | Nenhum aviso do Ticketree. |
| 2 | Clique no ícone do Ticketree na activity bar. | Um aviso azul `Ticketree is ready: 3 Stories, 6 Reference repos.`, com um só botão, `Open settings`. Nenhuma pergunta antes dele. |
| 3 | Clique em `Open settings`. | A tela de configurações do VS Code, já filtrada em `@ext:luanrem.ticketree`, com as configurações do Ticketree. Feche a aba. |
| 4 | Feche a barra do Ticketree (clique no ícone de novo) e abra de novo. | Nenhum aviso. |
| 5 | Recarregue a janela: paleta (`Ctrl+Shift+P`), `Developer: Reload Window`. Clique no ícone do Ticketree. | Nenhum aviso: o primeiro uso já foi feito neste workspace. |

### Parte 2: `Ticketree: Run setup again` (mesmo exemplo)

| # | Faça | Deve aparecer |
|---|---|---|
| 6 | Abra a paleta e digite `Ticketree:`. | Na lista, a entrada `Ticketree: Run setup again`. Nenhuma entrada `Ticketree: Choose repos…`. |
| 7 | Escolha `Ticketree: Run setup again`. | Nenhuma pergunta sobre a pasta das Stories. O seletor com o título `Choose Reference repos`, o texto de ajuda `Checked repos get a lock and follow their default branch` e seis itens, nesta ordem, cada um só com o nome e uma caixa de marcar: `admin-tools`, `billing-api`, `docs-site`, `legacy-reports`, `shared-types`, `web-app`. Os seis marcados. |
| 8 | Clique fora do seletor, no editor. | O seletor continua aberto, com as mesmas marcações. |
| 9 | Aperte Esc. | O seletor fecha. Nenhum aviso. O `.vscode/settings.json` continua com os seis. |
| 10 | Repita o passo 7, desmarque `legacy-reports` e clique em `OK`. | O aviso `Ticketree is ready: 3 Stories, 5 Reference repos.`. Em `.vscode/settings.json`, `ticketree.referenceRepos` com os cinco, em ordem alfabética. Na view `Reference`, `legacy-reports` some. |
| 11 | Abra um arquivo de `legacy-reports` pelo Explorer. | A aba sem cadeado e sem `REF/`: `legacy-reports` não é mais Reference. |
| 12 | Repita o passo 7. | Os cinco marcados e `legacy-reports` desmarcado. Aperte Esc. |
| 13 | Em `.vscode/settings.json`, acrescente `"payments-api"` à lista `ticketree.referenceRepos` e salve. Repita o passo 7 e clique em `OK` sem mexer nas marcações. | O seletor com os mesmos seis itens, sem `payments-api`. Depois do `OK`, a lista em `.vscode/settings.json` tem `payments-api` entre `docs-site` e `shared-types`, e o aviso diz `6 Reference repos`. |

### Parte 3: a view `Reference` vazia e `Choose repos…` (mesmo exemplo)

| # | Faça | Deve aparecer |
|---|---|---|
| 14 | Em `.vscode/settings.json`, apague a linha de `ticketree.referenceRepos` (e as linhas da lista) e salve. Olhe a view `Reference`. | A view sem linhas: o texto `No Reference repos configured.` e, embaixo, o botão `Choose repos…`. Não há mais o botão `Open settings`. |
| 15 | Clique em `Choose repos…`. | O mesmo seletor `Choose Reference repos`, com os seis itens, todos marcados. |
| 16 | Aperte Esc. | O seletor fecha. Nada muda: a view continua vazia, e nenhum aviso. |
| 17 | Clique em `Choose repos…` de novo. Com o seletor aberto, clique outra vez em `Choose repos…`, na view. | O seletor continua o mesmo, com as mesmas marcações: nada novo abre, um seletor por vez. |
| 18 | Desmarque `legacy-reports` e clique em `OK`. | Nenhum aviso de resumo. A view `Reference` mostra as cinco. Em `.vscode/settings.json`, a lista com as cinco. |

### Parte 4: sem a pasta das Stories e com a lista vazia (`~/ticketree-first-b`)

| # | Faça | Deve aparecer |
|---|---|---|
| 19 | Na raiz do repositório: `node scripts/sandbox.ts ~/ticketree-first-b` e `mv ~/ticketree-first-b/workspace/z-tickets ~/ticketree-first-b/z-tickets-aside`. Apague a linha de `ticketree.referenceRepos` de `~/ticketree-first-b/workspace/.vscode/settings.json`. Abra `~/ticketree-first-b/workspace` numa janela nova e confie. Clique no ícone do Ticketree. | O aviso azul `No Stories folder found in this workspace.`, com os botões `Create z-tickets` e `Choose folder…`, nessa ordem. |
| 20 | Feche o aviso pelo X. Feche e abra de novo a barra do Ticketree. | Nada mais aparece: nem seletor, nem resumo. |
| 21 | Recarregue a janela (`Developer: Reload Window`) e clique no ícone. | O mesmo aviso do passo 19. |
| 22 | Clique em `Choose folder…`. | A janela de escolher pasta do sistema, aberta no workspace root (`~/ticketree-first-b/workspace`), com o título `Choose the Stories folder` (o macOS pode não mostrar o título) e o botão `Use as Stories folder`. Só pastas, uma só. |
| 23 | Escolha o próprio workspace root e confirme. | O aviso `Choose a folder inside the workspace.`, sem botão, e a janela de pasta aberta de novo na hora. |
| 24 | Cancele a janela. | Nada mais aparece. `ticketree.storiesFolder` não está em `.vscode/settings.json`. |
| 25 | Recarregue a janela, clique no ícone e, no aviso, clique em `Create z-tickets`. | A view `Stories` mostra `No Stories found in z-tickets.`. Em seguida, o seletor `Choose Reference repos` com os seis, todos marcados. |
| 26 | Clique fora do seletor. | Ele continua aberto. |
| 27 | Desmarque `legacy-reports` e clique em `OK`. | O aviso `Ticketree is ready: 0 Stories, 5 Reference repos.`. Os cinco ganham cadeado; `legacy-reports` não. |
| 28 | No terminal: `ls -A z-tickets` e `ls -A z-tickets/.ticketree`. | `z-tickets` só com `.ticketree`, e `.ticketree` só com `vscode-settings.json`: o primeiro uso não criou mais nada. |
| 29 | Recarregue a janela e clique no ícone. | Nenhum aviso. |

### Parte 5: Restricted Mode (`~/ticketree-first-c`)

| # | Faça | Deve aparecer |
|---|---|---|
| 30 | Na raiz do repositório: `node scripts/sandbox.ts ~/ticketree-first-c`. Abra `~/ticketree-first-c/workspace` numa janela nova e, na pergunta de confiança, **não** confie. Clique no ícone do Ticketree. | As três views com `Ticketree is off in Restricted Mode.`. Nenhum aviso do primeiro uso. **Anote:** se a pergunta não saiu, a pasta está dentro de uma pasta confiável; refaça com outro caminho. |
| 31 | Abra a paleta e digite `setup`. | Nenhuma entrada `Ticketree: Run setup again`. Feche a paleta. |
| 32 | Confie na pasta (`Manage Workspace Trust`, `Trust`), sem recarregar, com a barra do Ticketree aberta. | O aviso `Ticketree is ready: 3 Stories, 6 Reference repos.`. Na paleta, `Ticketree: Run setup again` passa a aparecer. |

### Parte 6: um workspace sem nenhum repo (`~/ticketree-first-d`)

| # | Faça | Deve aparecer |
|---|---|---|
| 33 | No terminal: `mkdir -p ~/ticketree-first-d/z-tickets`. Abra `~/ticketree-first-d` numa janela nova e confie. Clique no ícone do Ticketree. | Nenhum seletor. O aviso `Ticketree is ready: 0 Stories, 0 Reference repos.`. |
| 34 | Na view `Reference`, clique em `Choose repos…`. | O aviso `No git repos in this workspace.`, sem botão. Nenhum seletor abre. |

### Parte 7: o primeiro uso no Codespace (jeito B, os repos de verdade)

| # | Faça | Deve aparecer |
|---|---|---|
| 35 | No Codespace, com o pacote de teste instalado e a lista `ticketree.referenceRepos` vazia nas configurações do workspace, abra a barra do Ticketree pela primeira vez. | Se a pasta das Stories existe, nenhuma pergunta sobre ela. O seletor `Choose Reference repos` com os clones do workspace root, todos marcados, em ordem alfabética, sem a pasta das Stories nem pastas comuns. **Anote** se falta um repo ou sobra uma pasta. |
| 36 | Desmarque o repo que não é do time e clique em `OK`. | O resumo com o número de Stories da view `Stories` e o de repos marcados. Só os marcados ganham cadeado; o desmarcado não. |
| 37 | Rode `Ticketree: Run setup again` pela paleta. | O seletor com os marcados como ficaram e o repo do passo 36 desmarcado. Aperte Esc. |

### Parte 8: sem a pasta das Stories e com a lista preenchida (`~/ticketree-first-e`)

| # | Faça | Deve aparecer |
|---|---|---|
| 38 | Na raiz do repositório: `node scripts/sandbox.ts ~/ticketree-first-e` e `mv ~/ticketree-first-e/workspace/z-tickets ~/ticketree-first-e/z-tickets-aside`. Deixe `ticketree.referenceRepos` como está, com os seis. Abra `~/ticketree-first-e/workspace` numa janela nova e confie. Não clique no ícone do Ticketree. Espere alguns segundos e, no terminal, rode `ls -A`. | Os seis repos e `.vscode`. Nenhum `z-tickets`. |
| 39 | Mostre o Explorer e abra (clique duplo) `billing-api/src/late-fee.ts`. | A aba `late-fee.ts`, sem cadeado e sem `REF/billing-api`: sem a pasta das Stories, a extensão não grava os cadeados nem os rótulos. |
| 40 | Clique no ícone do Ticketree. | O aviso azul `No Stories folder found in this workspace.`, com os botões `Create z-tickets` e `Choose folder…`, nessa ordem. |
| 41 | Sem responder o aviso, rode `ls -A` no terminal. | Ainda nenhum `z-tickets`. |
| 42 | Clique em `Create z-tickets`. | A view `Stories` mostra `No Stories found in z-tickets.` e o aviso `Ticketree is ready: 0 Stories, 6 Reference repos.`. |
| 43 | Feche a aba de `late-fee.ts` e abra o arquivo de novo. | A aba `late-fee.ts · REF/billing-api`, com o cadeado. |
| 44 | No terminal: `ls -A z-tickets` e `ls -A z-tickets/.ticketree`. | `z-tickets` só com `.ticketree`, e `.ticketree` só com `vscode-settings.json`. |

### Parte 9: trocar a pasta das Stories sem recarregar a janela (`~/ticketree-first-f`)

| # | Faça | Deve aparecer |
|---|---|---|
| 45 | Na raiz do repositório: `node scripts/sandbox.ts ~/ticketree-first-f` e `mkdir -p ~/ticketree-first-f/workspace/work-items/ACME-500`. Abra `~/ticketree-first-f/workspace` numa janela nova, confie e clique no ícone do Ticketree. | A view `Stories` com as Stories `ACME-100`, `ACME-200` e `ACME-300` de `z-tickets`, e o resumo `Ticketree is ready: 3 Stories, 6 Reference repos.`. Feche o resumo. |
| 46 | Em `.vscode/settings.json`, acrescente a linha `"ticketree.storiesFolder": "work-items",` e salve com `Ctrl+S`. Não clique fora da janela do VS Code até o fim da parte. | Logo depois de salvar, sem a janela perder o foco e sem recarregar, a view `Stories` mostra só a Story `ACME-500`. |
| 47 | No terminal do VS Code: `mkdir work-items/ACME-400`. | Em cerca de 1 segundo, a Story `ACME-400` aparece na view `Stories`, antes de `ACME-500`. **Anote** quanto tempo levou. |
| 48 | No terminal: `mkdir z-tickets/ACME-600`. Espere alguns segundos. | A view `Stories` continua com `ACME-400` e `ACME-500`: a pasta antiga não é mais a das Stories. |

### Parte 10: a anotação dos cadeados e rótulos vai junto com a pasta das Stories (`~/ticketree-first-g`)

| # | Faça | Deve aparecer |
|---|---|---|
| 49 | Na raiz do repositório: `node scripts/sandbox.ts ~/ticketree-first-g` e `mkdir ~/ticketree-first-g/workspace/work-items`. Abra `~/ticketree-first-g/workspace` numa janela nova, confie e clique no ícone do Ticketree. Feche o resumo. Pelo Explorer, abra `billing-api/src/late-fee.ts` e `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`. | As abas `late-fee.ts · REF/billing-api`, com o cadeado, e `late-fee.ts · 101`. Feche as duas. |
| 50 | Em `.vscode/settings.json`, acrescente a linha `"ticketree.storiesFolder": "work-items",` logo depois da `{` e salve com `Ctrl+S`. | A view `Stories` mostra `No Stories found in work-items.`. Nenhum aviso, e o canal `Ticketree` sem linha nova. Em `.vscode/settings.json`, `workbench.editor.customLabels.patterns` sem nenhuma entrada com `z-tickets/`, e `files.readonlyInclude` ainda com os seis repos. |
| 51 | No terminal: `cat work-items/.ticketree/vscode-settings.json`. | O arquivo existe, e o `readonlyInclude` dele tem `"billing-api/**": true`: a anotação foi levada para `work-items`. |
| 52 | Em `.vscode/settings.json`, tire `"billing-api"` da lista `ticketree.referenceRepos` e salve. Abra `billing-api/src/late-fee.ts`. | Em `files.readonlyInclude`, não há mais `billing-api/**`. A aba `late-fee.ts`, sem cadeado e sem `REF/`. Feche a aba. |
| 53 | No terminal: `cat z-tickets/.ticketree/vscode-settings.json`. | O arquivo continua lá, com `"billing-api/**": true` e as entradas dos worktrees de `z-tickets`, como antes da troca: a anotação da pasta anterior não é apagada nem reescrita. |
| 54 | Feche a janela do VS Code (File, Close Window). Num terminal de fora, na pasta `~/ticketree-first-g/workspace`: `perl -pi -e 's/"ticketree.storiesFolder": "work-items"/"ticketree.storiesFolder": "z-tickets"/' .vscode/settings.json`. Abra `~/ticketree-first-g/workspace` de novo e clique no ícone do Ticketree. | A view `Stories` com `ACME-100`, `ACME-200` e `ACME-300`. Nenhum aviso. |
| 55 | Abra `web-app/src/invoices/filters.tsx`. | A aba `filters.tsx · REF/web-app`, com o cadeado. Feche a aba. |
| 56 | Em `.vscode/settings.json`, tire `"web-app"` da lista `ticketree.referenceRepos` e salve. Abra `web-app/src/invoices/filters.tsx` de novo. | Em `files.readonlyInclude`, não há mais `web-app/**`. A aba `filters.tsx`, sem cadeado e sem `REF/`: a troca feita com a janela fechada também levou a anotação. |
| 57 | No terminal: `ls work-items/.ticketree`. | `vscode-settings.json` continua lá. |

**Um cadeado ou rótulo que ficou de uma troca anterior a esta correção.** A extensão não recupera o que ficou órfão numa troca da pasta das Stories feita antes desta correção: um cadeado de um repo que saiu da lista e não sai, ou um rótulo de um worktree de uma pasta que não é mais a das Stories. Para tirar à mão, abra `.vscode/settings.json`, apague a linha da entrada (`"{repo}/**": true` em `files.readonlyInclude`, ou o padrão `"workspace/{pasta antiga}/…/**"` em `workbench.editor.customLabels.patterns`) e salve. A extensão não a põe de volta: ela não está na anotação.

## Só dá para conferir aqui

O que o simulador e os testes não provam (a spec da feature 23, "Decisões de teste", e `docs/reference/manual-checks.md`):

- **O primeiro uso no Codespace** (parte 7): a sugestão contra os repos reais, e desmarcar o repo que não é do time.
- **O seletor de verdade** (passos 8 e 26): clicar fora não o fecha.
- **A janela de pasta do sistema** (passos 22 e 23): aberta no workspace root, com o título e o botão certos, e aberta de novo depois do aviso.
- **A visibilidade da barra** (passos 1, 2 e 4): o primeiro uso espera uma view do Ticketree aparecer.
- **A memória do workspace** (passos 5 e 29): a janela recarregada não pergunta de novo.
- **A paleta de verdade** (passos 6, 31 e 32): `Ticketree: Run setup again` só com o workspace confiável, e `Choose repos…` nunca.
- **O filtro do `Open settings`** (passo 3): `@ext:luanrem.ticketree`.
- **A pasta das Stories que não nasce sozinha** (parte 8): com a lista preenchida, `z-tickets` não existe antes da resposta ao aviso, e o arquivo da Reference abre sem cadeado até o `Create z-tickets`, e com ele depois.
- **A troca da pasta das Stories** (passos 46 e 47): a view relê a pasta nova sem a volta do foco, e o vigia de arquivos de verdade ouve a pasta nova sem recarregar a janela.
- **A pasta da anotação lembrada entre janelas** (passo 54): o `workspaceState` sobrevive a fechar e abrir a janela de verdade, e a troca feita com ela fechada é levada na abertura seguinte.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do esperado e uma captura da tela. Se o canal `Ticketree` tiver alguma linha, copie-a. Para o seletor, anote os itens e quais estavam marcados.
