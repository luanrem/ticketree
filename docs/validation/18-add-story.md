# Validação: 18 add-story

Validado pelo dono: não

## Preparar

As partes 1 a 4 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 5 usa o jeito B, numa pasta fora do repositório, como o roteiro da feature 07. A parte 6 também, num exemplo sem a pasta das Stories. A parte 7 precisa de algo de fora do exemplo: um Codespace com o pacote de teste instalado, uma Story de verdade e a skill (ou o prompt de `docs/prompts/fetch-issue.md`) que grava o issue file.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou a pasta `workspace` do exemplo fora do repositório). Abra por Terminal, New Terminal.
- **O que o exemplo tem:** na pasta das Stories (`z-tickets`), as Stories `ACME-100`, `ACME-200` e `ACME-300`, com as cores azul, roxo e verde-azulado; `ACME-100` tem as Sub-tasks `ACME-101` e `ACME-102`, `ACME-200` tem `ACME-201` e `ACME-202`, e `ACME-300` tem `ACME-301`, sem worktree; em "Other folders", `OPS-7`, `_retro` e `scratch`. A pasta das Stories tem também o arquivo `GLOSSARY.md`, que não aparece na view.
- **Ordem:** faça as partes 1 a 4 nesta ordem, no mesmo exemplo. A parte 4 apaga a Story que a parte 2 criou.
- **Temas:** a parte 3 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.

## Passos

### Parte 1: o botão, a caixa e as recusas (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar. Olhe o título da view `Stories`. | Dois botões, nesta ordem: `+` e as setas do `sync`. Com o mouse sobre o `+`, o tooltip `Add a Story…`; sobre o outro, `Sync all repos`. |
| 2 | Clique no `+`. | Uma caixa de texto no alto da janela, com o título `Add a Story` e, embaixo, o texto `Story key, like ACME-400`. A caixa está vazia, sem texto em cinza dentro e sem mensagem de erro. |
| 3 | Aperte Enter com a caixa vazia. | A caixa fecha. Nada muda na view `Stories`. |
| 4 | Clique no `+`, digite três espaços e aperte Enter. | A caixa fecha sem mensagem. Nada muda na view. |
| 5 | Clique no `+` e digite `acme`, devagar, letra por letra. Olhe embaixo da caixa a cada letra. | Desde a primeira letra, embaixo da caixa, `Not an issue key. Example: ACME-400.`, sem apertar Enter. |
| 6 | Aperte Enter. | A caixa continua aberta, com a mesma mensagem. |
| 7 | Apague e digite, um de cada vez: `ACME-`, `400`, `OPS`, `ACME 400`. Aperte Enter depois de cada um. | Os quatro com `Not an issue key. Example: ACME-400.`; a caixa não fecha em nenhum. |
| 8 | Apague e digite `ACME-100`. Aperte Enter. Depois troque por `acme-100` e aperte Enter. | `ACME-100 already exists.` nos dois, e a caixa não fecha. |
| 9 | Troque por `OPS-7` e aperte Enter. | `OPS-7 already exists in Other folders.`, e a caixa não fecha. |
| 10 | Troque por `ACME-101`, depois por `acme-201`, apertando Enter em cada um. | `ACME-101 is already in Story 100.` e `ACME-201 is already in Story 200.`, e a caixa não fecha. |
| 11 | Aperte Esc. Olhe a view e, no terminal, rode `ls z-tickets`. | A caixa fecha. A view como no passo 1. O `ls` mostra `ACME-100  ACME-200  ACME-300  GLOSSARY.md  OPS-7  _retro  scratch` (e a pasta `.ticketree`, com `ls -a`): nenhuma pasta nova. |
| 12 | No terminal: `touch z-tickets/ACME-500` e `mkdir z-tickets/acme-600`. Clique no `+` e digite `ACME-500`; depois troque por `ACME-600`. | `ACME-500 already exists.` para o arquivo, e `acme-600 already exists in Other folders.` para a pasta, com o nome como está no disco. Aperte Esc. |
| 13 | No terminal: `rm z-tickets/ACME-500` e `rmdir z-tickets/acme-600`. | Nenhuma saída. |

### Parte 2: a Story nova e o título que chega depois (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 14 | Clique no `+`, digite ` acme-400 ` (com um espaço antes e outro depois) e aperte Enter. | A caixa fecha. Na hora, a linha `400` aparece entre `300 Export invoices to CSV` e `Other folders`, com o círculo rosa, sem título, sem descrição e fechada. Ela fica selecionada, e o foco está na view `Stories`: as setas do teclado andam a partir dela. Nenhum aviso. |
| 15 | Passe o mouse sobre a linha `400`. | O tooltip só com `ACME-400`, sem linha de status. |
| 16 | Abra a linha `400`. | Dentro, só a linha `Doc` com `not set`. |
| 17 | No terminal: `ls -A z-tickets/ACME-400` e `cat z-tickets/.ticketree/story-colors.json`. | O `ls` não mostra nada: a pasta está vazia. O arquivo de cores tem `"ACME-400": "pink"`. |
| 18 | Configure o endereço-base do Jira: nas configurações do workspace, `ticketree.issueUrlBase` igual a `https://tracker.example/browse/`. Olhe a linha `400` aberta. | Antes da `Doc`, a linha `Jira` com `ACME-400`. |
| 19 | No terminal, grave o issue file como a skill faria: `printf 'Fetched from Jira on 2026-12-01\n\n**Key:** ACME-400\n**Type:** Story\n**Status:** To Do\n**Summary:** Refund flow\n' > z-tickets/ACME-400/ticket.md`. Não clique em nada. | Em alguns segundos, sem a janela perder o foco, a linha passa a `400 Refund flow`, no mesmo lugar e com o mesmo círculo rosa. **Anote** quanto tempo levou. |
| 20 | Passe o mouse sobre `400 Refund flow`. | O tooltip em duas linhas: `ACME-400 Refund flow` e `To Do, as of 2026-12-01`. |
| 21 | Feche a janela e abra de novo o mesmo exemplo: no jeito A, **Ticketree on the sandbox as it is**; no jeito B, File, Open Recent, e a mesma pasta `.sandbox/workspace`. Não rode `pnpm sandbox` de novo: ele refaz o exemplo e apaga a `ACME-400`. | `400 Refund flow` com o mesmo círculo rosa. |

### Parte 3: tema claro, a paleta e a view fechada

| # | Faça | Deve aparecer |
|---|---|---|
| 22 | Troque para `Light Modern`. Olhe as linhas `300` e `400`. | O círculo rosa de `400` legível sobre o fundo claro, distinto do verde-azulado de `300`. |
| 23 | Compare com as capturas `shots/add-story-new.dark.png` e `shots/add-story-new.light.png`, que o `pnpm shot` grava (ou o cenário `Add a Story` na página do simulador). | A captura mostra a linha `400` sem título, rosa, entre a 300 e `Other folders`, e o `+` antes do `sync`. As cores do VS Code de verdade podem diferir um pouco das da captura. **Anote** a diferença, se houver. Volte para `Dark Modern`. |
| 24 | Abra a paleta (`Ctrl+Shift+P`) e digite `Add a Story`. | A entrada `Ticketree: Add a Story…`. Feche a paleta com Esc. |
| 25 | Vá para o Explorer (`Ctrl+Shift+E`), de modo que a view `Stories` não esteja visível. Abra a paleta, escolha `Ticketree: Add a Story…`, digite `ACME-450` e aperte Enter. | A barra lateral troca para o Ticketree e a view `Stories` aparece com a linha `450` selecionada e com o foco, entre `400 Refund flow` e `Other folders`. **Anote** se a view não abriu ou se a linha não ficou selecionada. |

### Parte 4: a Task por engano e a pasta que não se cria (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 26 | No terminal: `printf 'Fetched from Jira on 2026-12-01\n\n**Key:** ACME-450\n**Type:** Task\n**Status:** To Do\n**Summary:** Refund email\n' > z-tickets/ACME-450/ticket.md`. Não clique em nada. | Em alguns segundos, a linha `450` some das Stories, e `Other folders` passa a `(4)`. Nenhum aviso. Dentro de `Other folders`, `ACME-450`. |
| 27 | No terminal: `rm -r z-tickets/ACME-400 z-tickets/ACME-450`. | Em alguns segundos, a view volta às Stories 100, 200 e 300, e `Other folders` a `(3)`. |
| 28 | No terminal: `chmod a-w z-tickets`. Clique no `+`, digite `ACME-700` e aperte Enter. | Um aviso de erro: `Could not create the Story ACME-700.`, com um só botão, `Show output`. A view não muda. **Anote:** se a pasta foi criada assim mesmo, o terminal roda como `root`, que escreve sem permissão; repita fora do Codespace. |
| 29 | Clique em `Show output`. | O canal `Ticketree` abre, com a linha `{caminho do exemplo}/z-tickets/ACME-700: EACCES: permission denied, mkdir '{caminho do exemplo}/z-tickets/ACME-700'`. |
| 30 | No terminal: `chmod u+w z-tickets`. | Nenhuma saída. |

### Parte 5: Restricted Mode (jeito B, `~/ticketree-restricted`)

| # | Faça | Deve aparecer |
|---|---|---|
| 31 | Na raiz do repositório: `node scripts/sandbox.ts ~/ticketree-restricted`. Abra `~/ticketree-restricted/workspace` numa janela nova e, na pergunta de confiança, escolha **não** confiar. | A janela abre em Restricted Mode: `Restricted Mode` na status bar. **Anote:** se a pergunta não saiu, a pasta está dentro de uma pasta confiável; refaça com outro caminho. |
| 32 | Clique no ícone do Ticketree e olhe o título da view `Stories`. Depois clique no `sync`. | No título, só o `sync`, sem o `+`. O clique mostra o aviso azul `Ticketree is off in Restricted Mode.`, com o botão `Manage Workspace Trust`, e nenhum erro de comando não encontrado. Feche o aviso pelo X, sem clicar no botão. |
| 33 | Abra a paleta e digite `Ticketree`. Escolha `Ticketree: Sync all repos`. Desta vez, clique em `Manage Workspace Trust` no aviso. | Na paleta, nenhuma entrada `Ticketree: Add a Story…`, e `Ticketree: Sync all repos` aparece. Ao escolhê-la, o mesmo aviso azul. O botão do aviso abre a tela de confiança do VS Code (`Workspace Trust`). |
| 34 | Confie na pasta (`Trust`) e não recarregue a janela. Olhe o título da view `Stories` e clique no `sync`. | O `+` aparece antes do `sync`, sem recarregar. O clique faz o Sync de sempre: a barra de progresso nas views e o `Syncing {i} of {n}` no item Busca, e nenhum aviso de Restricted Mode. Na paleta, `Ticketree: Add a Story…` também aparece. |

### Parte 6: um workspace sem a pasta das Stories (jeito B)

| # | Faça | Deve aparecer |
|---|---|---|
| 35 | Na raiz do repositório: `node scripts/sandbox.ts ~/ticketree-nostories` e `mv ~/ticketree-nostories/workspace/z-tickets ~/ticketree-nostories/z-tickets-aside`. Abra `~/ticketree-nostories/workspace` e confie na pasta. | A view `Stories` só com o texto `No Stories found in z-tickets.`, sem botão no meio. O `+` está no título. |
| 36 | Clique no `+`, digite `ACME-400` e aperte Enter. | A view mostra só a linha `400`, selecionada, com o círculo azul: sem outras Stories, a primeira cor livre é a azul. No terminal, `ls -A z-tickets` mostra `ACME-400` (e a pasta `.ticketree`). |
| 37 | No terminal: `printf 'Fetched from Jira on 2026-12-01\n\n**Key:** ACME-400\n**Type:** Story\n**Status:** To Do\n**Summary:** Refund flow\n' > z-tickets/ACME-400/ticket.md`. Não clique em nada, e não troque de janela. | Em alguns segundos, a linha passa a `400 Refund flow`. **Anote** se ela não mudou: o vigia de arquivos foi armado quando a pasta das Stories não existia. Clique fora da janela e volte para ela, e anote se o título aparece aí. |

### Parte 7: uma Story de verdade, no Codespace

Esta parte precisa de algo de fora do exemplo: um Codespace com o pacote de teste instalado (jeito B), um workspace com a pasta das Stories, uma Story de verdade que ainda não tem pasta, e a skill que busca a issue e grava o issue file (ou o prompt de `docs/prompts/fetch-issue.md`).

| # | Faça | Deve aparecer |
|---|---|---|
| 38 | Clique no `+`, digite a chave da Story, em minúsculas, e aperte Enter. | A linha da Story aparece na hora, na ordem do número, só com a short key, com a próxima cor livre, selecionada. No terminal, `ls -A {pasta das Stories}/{CHAVE}` não mostra nada, e o nome da pasta está em maiúsculas. |
| 39 | No terminal do Codespace, abra o Claude Code na pasta da Story e rode a skill que grava o issue file. | Quando o `ticket.md` é gravado, a linha ganha o título e, no tooltip, o status com a data da busca, sem clicar em nada. **Anote** quanto tempo levou e se o tipo da issue a deixou nas Stories. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Decisões de teste" da spec da feature 18 e de `docs/reference/manual-checks.md`:

- **A caixa de verdade** (passos 2 a 13): a mensagem embaixo da caixa enquanto se digita, o Enter recusado com ela, e o Enter na caixa vazia fechando. Os testes usam a imitação da `showInputBox`.
- **O `+` antes do `sync`, e o comando na paleta** (passos 1 e 24): os testes conferem o manifesto, que o VS Code desenha.
- **O `+` escondido no Restricted Mode e aparecendo depois do `Trust`** (passos 31 a 34): o `when` com `isWorkspaceTrusted` é avaliado pelo VS Code.
- **O aviso no Restricted Mode** (passos 32 a 34): o desenho de verdade do aviso, pelo `sync` e pela paleta, e o botão `Manage Workspace Trust` abrindo a tela de confiança. Os testes usam a imitação da `showInformationMessage` e do comando `workbench.trust.manage`, que não abre tela nenhuma.
- **A linha nova selecionada, com o foco** (passos 14 e 25), também pela paleta com a view fechada: os testes só conferem o pedido `TreeView.reveal` com `select` e `focus`.
- **O título que chega depois** (passos 19, 26 e 39): os testes imitam o vigia de arquivos. Aqui é o vigia de verdade, e a skill de verdade no Codespace.
- **A pasta das Stories que nasce pelo botão** (passos 35 a 37): o vigia segue a pasta das Stories da configuração, e só o VS Code de verdade diz se ele vê a pasta criada depois.
- **A pasta criada no Codespace** (passo 38).

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também a saída de `ls -A z-tickets`, o conteúdo de `z-tickets/.ticketree/story-colors.json` e as linhas do canal `Ticketree` (View, Output). Nos passos 19, 26, 37 e 39, anote quanto tempo esperou.
