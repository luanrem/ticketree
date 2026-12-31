# Validação: 35 set-title

Validado pelo dono: não

## Preparar

Use o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo, montado do zero (no jeito A, **Ticketree on a fresh sandbox**). Nada aqui precisa de algo de fora do exemplo.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou a pasta `workspace` do exemplo fora do repositório). Abra por Terminal, New Terminal.
- **O que o exemplo tem:** as Stories `ACME-100`, `ACME-200` e `ACME-300`. A `ACME-100` tem `Summary: Late fees on invoices` e a Sub-task `101 billing-api`, com worktree, e a `102 web-app`, sem worktree. A `ACME-300` tem a `301`, sem worktree. Em "Other folders": `OPS-7`, `_retro` e `scratch`.
- **Ordem:** faça as partes 1 a 5 nesta ordem, no mesmo exemplo. A parte 5 deixa o exemplo como estava.
- **Largura da sidebar:** alargue a sidebar, arrastando a borda dela, até o rótulo das linhas aparecer inteiro.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Temas:** comece em `Dark Modern`. A parte 4 pede o `Light Modern`: troque em File, Preferences, Theme, Color Theme.

## Passos

### Parte 1: onde fica o `Set title…`

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar. Clique com o botão direito na linha `100 Late fees on invoices`. | O menu de contexto tem `Update…` e, **por último**, `Set title…` (com as reticências, `…`). |
| 2 | Feche o menu com Esc. Clique com o botão direito em `101 billing-api` e depois em `102 web-app` (a que não tem worktree). | Nas duas, `Set title…` é o **último** item do menu. |
| 3 | Clique com o botão direito em `Doc`, em `Notes`, no arquivo `src/late-fee.ts` da `101`, em `Other folders` e, aberto, em `OPS-7`. | Nenhum desses menus tem `Set title…`. |
| 4 | Abra a paleta de comandos (`Ctrl+Shift+P`) e digite `Set title`. | Nenhum comando `Ticketree: Set title…`: o comando precisa da linha. Feche a paleta. |
| 5 | Passe o mouse sobre a linha `100 Late fees on invoices` e clique no botão `…` ("More…"). | Um seletor de escolha única, com o título `100 Late fees on invoices` e dois itens, nesta ordem: `Update…` e `Set title…`. Escolha `Set title…`: o seletor fecha e abre a caixa `Set title of 100`, como a do passo 15. Aperte Esc. |

### Parte 2: a Story sem issue file (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 6 | No terminal: `mkdir z-tickets/ACME-400`. | Em alguns segundos, a linha `400`, sem título, entre `300 Export invoices to CSV` e `Other folders`. |
| 7 | Clique com o botão direito em `400` e escolha `Set title…`. | Uma caixa de texto no alto da janela, com o título `Set title of 400`, o texto `Title shown for ACME-400. Empty removes it.`, **vazia**, sem texto em cinza. |
| 8 | Digite ` Late fee rules ` (com um espaço antes e outro depois) e aperte Enter. | A caixa fecha. **Na hora**, sem recarregar a janela, a linha vira `400 Late fee rules`, com `400` destacado. |
| 9 | Passe o mouse sobre a linha `400 Late fee rules`. | O tooltip com uma linha só: `ACME-400 Late fee rules`. |
| 10 | No terminal: `cat z-tickets/.ticketree/titles.json`. | O arquivo é `{`, `  "version": 1,`, `  "titles": {`, `    "ACME-400": "Late fee rules"`, `  }`, `}`, sem espaços no começo nem no fim do título. |
| 11 | Compare com `shots/set-title-box.dark.png` e `shots/set-title-story.dark.png`, que o `pnpm shot` grava (ou os cenários `Set title: the box` e `Set title: the Story with a typed title` na página do simulador). | A caixa com o mesmo título, o mesmo texto de ajuda e o texto digitado; a linha `400 Late fee rules` em rosa. Diferença esperada: a captura da caixa foi tirada com o texto digitado e sem Enter. |
| 12 | Clique com o botão direito em `400 Late fee rules`, `Set title…`. | A caixa abre **preenchida** com `Late fee rules`. |
| 13 | Aperte Esc. Abra a caixa de novo, troque o texto por `Other` e clique fora dela (no editor). | Nos dois casos a caixa fecha, a linha continua `400 Late fee rules`, e o `cat` do passo 10 mostra o mesmo arquivo. |
| 14 | Abra a caixa, apague todo o texto e aperte Enter. | A linha volta, na hora, a `400`, sem título. O `cat` mostra `"titles": {}`, e o arquivo continua lá. |

### Parte 3: a Story com `Summary`, e o `Summary` que volta

| # | Faça | Deve aparecer |
|---|---|---|
| 15 | Clique com o botão direito em `100 Late fees on invoices`, `Set title…`. | A caixa `Set title of 100`, com o texto `Title shown for ACME-100. Empty removes it.` e **vazia**, mesmo com a Story já mostrando o título do issue file. |
| 16 | Digite `Fees` e aperte Enter. Passe o mouse sobre a linha. | A linha é `100 Fees`. O tooltip tem duas linhas: `ACME-100 Fees` e `In Progress, as of 2026-11-20`: o status e a data continuam vindo do issue file. |
| 17 | Abra a caixa de novo, troque o texto por `Late fees on invoices` (o mesmo do `Summary`) e aperte Enter. Rode `cat z-tickets/.ticketree/titles.json`. | A linha é `100 Late fees on invoices`, e o arquivo **guarda** `"ACME-100": "Late fees on invoices"`: um título igual ao `Summary` é gravado assim mesmo. |
| 18 | Abra a caixa, apague o texto e aperte Enter. | A linha continua `100 Late fees on invoices`, e o `cat` mostra `"titles": {}`. |

### Parte 4: a Sub-task, e onde o título vale (tema `Light Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 19 | Troque para `Light Modern`. Clique com o botão direito em `101 billing-api`, `Set title…`. | A caixa `Set title of 101`, com o texto `Title shown for ACME-101. Empty removes it.` e vazia. |
| 20 | Digite `Late fee calculation` e aperte Enter. Passe o mouse sobre a linha `101 billing-api`. | O rótulo **continua** `101 billing-api`. A primeira linha do tooltip é `ACME-101 Late fee calculation`, e as linhas do status e dos indicadores vêm depois, como antes. |
| 21 | No Explorer, abra o arquivo `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`. Passe o mouse sobre a sigla `01` da aba e sobre o item da status bar `101 · billing-api`. Olhe a view `Where am I`. | Os dois tooltips são `ACME-101 Late fee calculation`, e a linha `101` da cópia na `Where am I` tem o mesmo tooltip. Tudo mudou sem recarregar a janela. |
| 22 | Clique com o botão direito em `102 web-app`, `Set title…`, digite `Show fee` e aperte Enter. Depois clique no `play` da `102` e escolha `web-app`. | O rótulo `102 web-app` não muda. O passo da branch fecha sozinho, e a caixa do nome abre com o nome proposto `ACME-102-show-fee`. Aperte Esc: nada é criado. |
| 23 | Compare com `shots/set-title-box.light.png`. | A caixa no tema claro, com o mesmo título, o mesmo texto de ajuda e o texto digitado. |
| 24 | No terminal: `cat z-tickets/.ticketree/titles.json`. | As duas entradas: `"ACME-101": "Late fee calculation"` e `"ACME-102": "Show fee"`. |

### Parte 5: o arquivo à mão, o ilegível e a gravação que falha (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 25 | Troque para `Dark Modern`. No terminal: `printf '{"version":1,"titles":{"ACME-400":"  By hand  ","acme-100":"Lower"}}\n' > z-tickets/.ticketree/titles.json`. | Em alguns segundos, sem aviso, a linha `400 By hand` (sem os espaços das pontas) aparece, e a `100` continua `100 Late fees on invoices`: a chave `acme-100`, em minúsculas, não vale. |
| 26 | No terminal: `printf '{ nope' > z-tickets/.ticketree/titles.json`. | Em alguns segundos, o aviso `Could not read the titles.`, com o botão `Show output`. As linhas voltam ao título do issue file: `100 Late fees on invoices` e `400`. |
| 27 | Clique em `Show output`. | O canal `Ticketree` abre com uma linha `{caminho do workspace}/z-tickets/.ticketree/titles.json: not valid JSON: …`. |
| 28 | Clique com o botão direito em `100 Late fees on invoices`, `Set title…`. Depois rode `cat z-tickets/.ticketree/titles.json`. | O mesmo aviso `Could not read the titles.`, com `Show output`, e **nenhuma caixa**. O arquivo continua `{ nope`: a extensão não o reescreveu. |
| 29 | No terminal: `printf '{"version":1,"titles":{"ACME-400":"By hand"}}\n' > z-tickets/.ticketree/titles.json` e depois `chmod 444 z-tickets/.ticketree/titles.json`. Espere a linha `400 By hand`. Clique com o botão direito nela, `Set title…`, digite `Other` e aperte Enter. | O aviso `Could not save the title.`, com `Show output`. A linha **continua** `400 By hand`. No canal `Ticketree`, `{caminho}/z-tickets/.ticketree/titles.json: EACCES: permission denied, open '…'`. |
| 30 | No terminal: `chmod 644 z-tickets/.ticketree/titles.json`, `rm z-tickets/.ticketree/titles.json` e `rmdir z-tickets/ACME-400`. Feche a janela do exemplo e monte-o de novo, como em `docs/validation/README.md`. | O exemplo volta ao começo: nenhuma Story `400`, e as três Stories com os títulos do issue file. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Testing Decisions" da spec da feature 35 e de `docs/reference/manual-checks.md`:

- **O menu de contexto** (passos 1 a 3): `Set title…` por último na `story` e em toda linha de Sub-task, e fora das outras linhas. O simulador não desenha o menu de contexto, e os `when` com `viewItem` e o grupo `navigation@9` são avaliados pelo VS Code.
- **O seletor do "More…"** (passo 5): o item `Set title…` depois de `Update…`, como o VS Code o desenha.
- **A caixa de verdade** (passos 7, 12, 13, 15 e 19): o título, o texto de ajuda, a caixa vazia sem texto em cinza, a caixa preenchida, e o clique fora fechando-a sem gravar.
- **A linha que muda na hora** (passos 8, 14, 16, 20 e 21): o rótulo, o tooltip, a sigla da aba, o item da status bar e a `Where am I` mudando depois do Enter, sem recarregar a janela.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também o conteúdo de `z-tickets/.ticketree/titles.json` e as linhas do canal `Ticketree` (View, Output).
