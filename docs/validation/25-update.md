# Validação: 25 update

Validado pelo dono: não

## Preparar

As partes 1 a 8 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 9 precisa de algo de fora dele: um repo de verdade, com os hooks de commit do time instalados.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Defina uma vez no terminal: `A=z-tickets/ACME-100/ACME-101/billing-api` e `B=z-tickets/ACME-200/ACME-201/web-app`.
- **Nome e e-mail do git:** o Update e o Finish criam um commit de merge, que pede nome e e-mail do autor. A extensão usa o git da sua máquina: se `git config user.name` não disser nada, configure antes (`git config --global user.name "Ana"` e `git config --global user.email ana@example.com`). Os comandos do terminal abaixo passam o nome no próprio comando.
- **O que o exemplo tem:** `ACME-201` (`web-app`) está 5 commits atrás da `main`, com conflito em 2 arquivos: `201 web-app ↓5 · conflict in 2 files ↑2`. `ACME-101` (`billing-api`) está 3 commits atrás, com dois arquivos no stage: `101 billing-api ↓3 ●2`. Os 3 commits da `main` de `billing-api` mexem só em `docs/CHANGELOG.md`.
- **Ordem:** faça as partes na ordem. A parte 8 envia a branch de `ACME-101` ao remoto do exemplo, o que não se desfaz. Para refazer, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).
- **Largura da sidebar:** antes do primeiro passo, alargue a sidebar até a descrição de `201 web-app` aparecer inteira: `↓5 · conflict in 2 files ↑2`.
- **Temas:** comece em `Dark Modern`. A parte 2 pede o `Light Modern` num passo. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`).
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.

## Passos

### Parte 1: o botão Update e quando ele não vale

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e abra as Stories `100` e `200` na view `Stories`. | `201 web-app` com `↓5 · conflict in 2 files ↑2`, em vermelho; `101 billing-api` com `↓3 ●2`; `202 shared-types` com `⇣4 from remote`. |
| 2 | Passe o mouse sobre `201 web-app`. | Dois botões, nesta ordem: `git-merge` (tooltip `Update`) e `sync` (tooltip `Sync this repo`). |
| 3 | Passe o mouse sobre `101 billing-api`, e depois sobre `202 shared-types`. | Nenhum botão `Update` em nenhuma das duas. O tooltip de `101` tem a linha `Update unavailable: local changes`. O de `202` não tem nenhuma linha `Update unavailable`: sem `↓`, não há o que atualizar. |
| 4 | Abra a paleta (`Ctrl+Shift+P`) e digite `Update`, depois `Undo update`, `Abort update` e `Finish update`. | Nenhuma entrada do Ticketree com esses nomes. Feche a paleta com `Esc`. |

### Parte 2: o Update que para em conflito, e o Abort

| # | Faça | Deve aparecer |
|---|---|---|
| 5 | No terminal: `git -C $B rev-parse HEAD` e **anote** o commit. | Um código de 40 letras e números. |
| 6 | Clique no botão `git-merge` ("Update") de `201 web-app`. | Uma janela de confirmação, no meio da tela: `Update 201 with main?`, com o detalhe `Merges 5 commits from origin/main into ACME-201-invoice-filters.`, `Conflicts expected in 2 files:`, `src/invoices/filters.tsx` e `src/invoices/list.tsx`, uma linha cada, e o botão `Update` ao lado do `Cancel`. |
| 7 | Clique em `Cancel`. | A janela fecha. Nada muda: `201 web-app` com `↓5 · conflict in 2 files ↑2` e os dois botões. Nenhum aviso. |
| 8 | Clique em `Update` de novo e, na janela, em `Update`. | A linha passa a `merging · conflict in 2 files ↑2`, com o rótulo em vermelho, e os botões `close` (tooltip `Abort update`) e `sync`. Embaixo da Sub-task, só os dois arquivos em conflito: `src/invoices/filters.tsx` e `src/invoices/list.tsx`, e nenhum dos que a `main` trouxe. Nenhum aviso no canto de baixo à direita. |
| 9 | Passe o mouse sobre `201 web-app`. | O tooltip tem `Update in progress: 2 files in conflict`, `src/invoices/filters.tsx` e `src/invoices/list.tsx`, e não tem `Update unavailable: local changes`. |
| 10 | Clique na linha `src/invoices/list.tsx`. | O arquivo abre no editor, com as marcas de conflito do git (`<<<<<<<`). A linha do arquivo não tem botão. |
| 11 | Troque para o tema `Light Modern` e olhe `201 web-app`. Volte ao `Dark Modern`. | O rótulo continua em vermelho, legível no tema claro. |
| 12 | Clique no botão `close` ("Abort update") de `201 web-app`. | Uma janela de confirmação: `Abort the update of 201?`, com o detalhe `Discards the merge in progress, including the files already resolved.` e o botão `Abort update`. |
| 13 | Clique em `Abort update`. | A linha volta a `↓5 · conflict in 2 files ↑2`, com os botões `Update` e `Sync this repo`. Os dois arquivos somem de baixo da Sub-task. Nenhum aviso. |
| 14 | No terminal: `git -C $B rev-parse HEAD` e `git -C $B status --short`. | O commit anotado no passo 5, e nenhum arquivo alterado. |

### Parte 3: resolver, o Finish e o Undo depois dele

| # | Faça | Deve aparecer |
|---|---|---|
| 15 | Clique em `Update` de `201 web-app` e confirme com `Update`. | `merging · conflict in 2 files ↑2`, como no passo 8. |
| 16 | No terminal: `git -C $B checkout --theirs -- src/invoices/filters.tsx && git -C $B add src/invoices/filters.tsx`. | Em cerca de 1 segundo: `merging · conflict in 1 file ↑2`, no singular, e só `src/invoices/list.tsx` embaixo. |
| 17 | No terminal: `git -C $B checkout --theirs -- src/invoices/list.tsx && git -C $B add src/invoices/list.tsx`. | `merging · ready to finish ↑2`, com o rótulo em amarelo (a cor de Atenção), nenhum arquivo embaixo, e os botões `close` ("Abort update"), `check` ("Finish update") e `sync`, nesta ordem. O tooltip tem `Update in progress: ready to finish`. |
| 18 | Clique no botão `check` ("Finish update"). | Nenhuma janela de confirmação. A linha passa a `↑3`, sem `merging` e sem `↓`, e os botões passam a ser `discard` (tooltip `Undo update`) e `sync`. Nenhum aviso. |
| 19 | No terminal: `git -C $B log -1 --format='%P%n%s'`. | Dois commits na primeira linha (o primeiro é o do passo 5) e `Merge remote-tracking branch 'origin/main' into ACME-201-invoice-filters`. |
| 20 | Clique no botão `discard` ("Undo update") de `201 web-app`. | Uma janela de confirmação: `Undo the update of 201?`, com o detalhe `Moves ACME-201-invoice-filters back to where it was before the update. Uncommitted changes stay.` e o botão `Undo update`. |
| 21 | Clique em `Cancel`. | Nada muda: `↑3`, com o `Undo update`. |
| 22 | Clique em `Undo update` e, na janela, em `Undo update`. | A linha volta a `↓5 · conflict in 2 files ↑2`, com `Update` e `Sync this repo`. Nenhum aviso. `git -C $B rev-parse HEAD` dá o commit do passo 5. |

### Parte 4: um merge começado no terminal

| # | Faça | Deve aparecer |
|---|---|---|
| 23 | No terminal: `git -C $B -c user.name=Ana -c user.email=ana@example.com merge --no-edit origin/main`. | O git diz que há conflito. Em cerca de 1 segundo, sem clicar em nada: `201 web-app` com `merging · conflict in 2 files ↑2` e o botão `Abort update`, como no passo 8. |
| 24 | Repita os comandos dos passos 16 e 17, e clique em `Finish update`. | Depois do Finish: `↑3`, e **nenhum** botão `Undo update`, só o `sync`: um merge começado fora do Update nunca tem Undo. |
| 25 | No terminal: `git -C $B reset -q --hard HEAD~1`. | Em cerca de 1 segundo: `↓5 · conflict in 2 files ↑2` de novo. |

### Parte 5: o Update sem conflito e o Undo que mantém o que não foi comitado

| # | Faça | Deve aparecer |
|---|---|---|
| 26 | No terminal: `git -C $A -c user.name=Ana -c user.email=ana@example.com commit -q -m "Note the late fee"` e depois `git -C $A rev-parse HEAD`. **Anote** o commit. | Em cerca de 1 segundo: `101 billing-api` com `↓3 · no conflicts ↑1` e os botões `Update` e `Sync this repo`. |
| 27 | Abra `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts` e olhe a status bar, do lado esquerdo. | `101 · billing-api · ↓3 · no conflicts ↑1`. |
| 28 | Clique em `Update` de `101 billing-api`. | A confirmação `Update 101 with main?`, com `Merges 3 commits from origin/main into ACME-101-late-fee.` e `No conflicts expected.`. |
| 29 | Clique em `Update`. | A linha passa a `↑2`, sem `↓`, com os botões `discard` ("Undo update") e `sync`. A status bar passa a `101 · billing-api · ↑2` junto com a linha. Nenhum aviso. |
| 30 | No terminal: `echo "// draft" >> $A/src/late-fee.ts`, depois `echo "// staged" >> $A/src/late-fee.test.ts && git -C $A add src/late-fee.test.ts`, e `echo mine > $A/notes-of-mine.md`. | `↑2 ●3`, e as três linhas de arquivo embaixo. O `Undo update` continua: nenhum desses arquivos foi tocado pelo merge. |
| 31 | Clique em `Undo update` e confirme com `Undo update`. | A linha volta a `↓3 ↑1 ●3`, com o `Update` fora e a linha `Update unavailable: local changes` no tooltip. Nenhum aviso. |
| 32 | No terminal: `git -C $A rev-parse HEAD` e `git -C $A status --short`. | O commit do passo 26, e as três alterações como estavam: ` M src/late-fee.ts`, `M  src/late-fee.test.ts` e `?? notes-of-mine.md`. |
| 33 | No terminal: `git -C $A reset -q --hard HEAD && rm $A/notes-of-mine.md`. | Em cerca de 1 segundo: `↓3 · no conflicts ↑1`, com o `Update`. |

### Parte 6: o Undo que recusa, e o Undo depois de reabrir a janela

| # | Faça | Deve aparecer |
|---|---|---|
| 34 | Clique em `Update` de `101 billing-api` e confirme. | `↑2`, com o `Undo update`. |
| 35 | No terminal: `echo mine >> $A/docs/CHANGELOG.md`. Clique em `Undo update` e confirme. | Um aviso de erro no canto de baixo à direita: `Undo failed in billing-api (101). error: Entry 'docs/CHANGELOG.md' not uptodate. Cannot merge.`, com um só botão, `Show output`. A linha continua `↑2 ●1`, com o `Undo update`. |
| 36 | Clique em `Show output`. | No fim do canal `Ticketree`: `{caminho do worktree}: error: Entry 'docs/CHANGELOG.md' not uptodate. Cannot merge.` e, embaixo, a mesma linha do git. |
| 37 | No terminal: `git -C $A checkout -- docs/CHANGELOG.md`. Depois, na paleta, rode `Developer: Reload Window`. | A janela recarrega. Abrindo a Story `100`: `101 billing-api` com `↑2` e o botão `Undo update` de novo: o ponto do Update ficou guardado. |
| 38 | Clique em `Undo update` e confirme. | `↓3 · no conflicts ↑1`, com o `Update`. |

### Parte 7: a linha ocupada, e o hook que barra o merge

Um hook `post-merge` que demora 15 segundos deixa o Update rodando tempo bastante para olhar. O passo 42 o tira.

| # | Faça | Deve aparecer |
|---|---|---|
| 39 | No terminal: `HOOK=$(git -C $A rev-parse --path-format=absolute --git-path hooks/post-merge) && printf '#!/bin/sh\nsleep 15\n' > $HOOK && chmod +x $HOOK`. Deixe `src/late-fee.ts` aberto no editor. | Nada muda na árvore. |
| 40 | Clique em `Update` de `101 billing-api` e confirme. Olhe a linha logo depois. | O ícone da linha vira um círculo girando e a descrição `updating…`. Nenhum botão na linha, nem `Sync this repo`. A status bar continua `101 · billing-api · ↓3 · no conflicts ↑1`. |
| 41 | Ainda durante os 15 segundos, passe o mouse sobre `201 web-app`. | `201 web-app` continua com os botões dela: só a linha de `101` está ocupada. |
| 42 | Espere acabar. Depois, no terminal: `rm $HOOK`. | A linha passa de uma vez de `updating…` a `↑2`, com o `Undo update`, e a status bar junto. Nenhum aviso. Clique em `Undo update` e confirme: `↓3 · no conflicts ↑1`. |
| 43 | No terminal: `HOOK=$(git -C $A rev-parse --path-format=absolute --git-path hooks/commit-msg) && printf '#!/bin/sh\necho "commit-msg: the message must start with a key" >&2\nexit 1\n' > $HOOK && chmod +x $HOOK`. | Nada muda na árvore. |
| 44 | Clique em `Update` de `101 billing-api` e confirme. | O aviso de erro `Update failed in billing-api (101). commit-msg: the message must start with a key`, com `Show output`. A linha continua `↓3 · no conflicts ↑1`, com o `Update`, sem `merging` e sem `Undo update`. |
| 45 | No terminal: `git -C $A rev-parse HEAD`, `git -C $A status --short` e `rm $HOOK`. | O commit do passo 26, e nenhum arquivo alterado: o merge que o hook barrou foi desfeito. |

### Parte 8: quando o Undo some

| # | Faça | Deve aparecer |
|---|---|---|
| 46 | Clique em `Update` de `101 billing-api` e confirme. Depois, no terminal: `echo mine > $A/notes-of-mine.md`. | `↑2 ●1`, com o `Undo update`: uma alteração fora do caminho do merge não o tira. |
| 47 | No terminal: `git -C $A add notes-of-mine.md && git -C $A -c user.name=Ana -c user.email=ana@example.com commit -q -m "Add my notes"`. | Em cerca de 1 segundo: `↑3`, e o `Undo update` some. |
| 48 | No terminal: `git -C $A reset -q --hard HEAD~1`. | `↑2`, com o `Undo update` de volta: o commit de merge é de novo o último. |
| 49 | No terminal: `git -C $A push -q origin HEAD:ACME-101-late-fee`. | Em cerca de 1 segundo: a descrição fica vazia (sem `↑`), e o `Undo update` some: o merge foi enviado. Esta parte não se desfaz. |

## Só dá para conferir aqui

O que o simulador e os testes não provam: as janelas de confirmação de verdade (o modal, o botão `Cancel` do VS Code), o vigia do `MERGE_HEAD` num VS Code de verdade (passos 16, 17 e 23), o `updating…` com o git de verdade (passos 40 a 42), o ponto guardado depois de `Developer: Reload Window` (passo 37), e os hooks de um repo de verdade.

### Parte 9: os hooks de commit de um repo de verdade

Vem de `docs/reference/manual-checks.md`, "Pendências conhecidas do git e do ambiente".

| # | Faça | Deve aparecer |
|---|---|---|
| 50 | Num repo de verdade, com os hooks do time instalados, numa Sub-task limpa e atrás da `main`, clique em `Update` e confirme. | Ou a linha perde o `↓` e ganha o `Undo update` (nenhum hook barrou), ou o aviso `Update failed in {repo} ({shortKey}). {primeira linha do hook}`, com a branch no commit de antes. **Anote** qual dos dois e, se barrou, o hook e a linha dele. |
| 51 | Se não barrou, clique em `Undo update` e confirme. | A branch volta ao commit de antes, sem enviar nada ao remoto. |

## Se algo estiver errado

Anote o passo, o que apareceu (o texto inteiro da linha, do tooltip ou do aviso) e uma captura da tela. Se for um aviso, clique em `Show output` e copie as últimas linhas do canal `Ticketree`. Para os passos de terminal, copie também a saída dos comandos.
