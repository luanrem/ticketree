# Validação: 27 commit

Validado pelo dono: não

## Preparar

As partes 1 a 10 e 12 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 11 precisa de algo de fora dele: um repo de verdade, com Husky.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Defina uma vez no terminal: `A=z-tickets/ACME-100/ACME-101/billing-api` e `B=z-tickets/ACME-200/ACME-201/web-app`. Cada parte começa no estado do exemplo (`101 billing-api` em `↓3 ●2`) e termina nele: se uma parte parar no meio, desfaça o que ela fez antes de seguir (os comandos de desfazer estão no fim de cada parte).
- **Nome e e-mail do git:** o Commit cria um commit, que pede nome e e-mail do autor. Se `git config user.name` não disser nada, configure antes (`git config --global user.name "Ana"` e `git config --global user.email ana@example.com`).
- **O que o exemplo tem:** na Story `100`, `101 billing-api` está 3 commits atrás da `main`, com dois arquivos no stage, `src/late-fee.ts` (modificado) e `src/late-fee.test.ts` (novo): `↓3 ●2`. O plano de `101` não tem nenhuma linha de feito. Na Story `200`, `201 web-app` está 5 commits atrás da `main`, com conflito em 2 arquivos, e nada no stage; `202 shared-types` não tem nada no stage. Os hooks do Husky estão instalados em `101` e `201`, sem nenhum hook de verdade dentro: o commit roda sem checagem nenhuma.
- **Largura da sidebar:** antes do primeiro passo, alargue a sidebar até a descrição de `101 billing-api` aparecer inteira.
- **Temas:** comece em `Dark Modern`. O passo 4 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`).
- **Relógio:** uma mudança que você faz no terminal chega à linha em cerca de 1 segundo. Espere esse tempo antes de olhar a linha.

## Passos

### Parte 1: os botões da linha

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e passe o mouse sobre a linha `101 billing-api`. | A descrição `↓3 ●2` e três botões, nesta ordem: `git-commit` (tooltip `Commit`), `copy` (tooltip `Copy command`) e `sync` (tooltip `Sync this repo`). |
| 2 | Passe o mouse sobre `201 web-app` e sobre `202 shared-types`. | Nenhum botão `Commit` nem `Copy command` em nenhuma das duas: não há nada no stage. Os botões de antes continuam. |
| 3 | Abra a paleta (`Ctrl+Shift+P`) e digite `Commit`, depois `Copy command`. Feche a paleta. | Nenhuma entrada do Ticketree chamada `Commit` nem `Copy command`: os dois comandos são só botões da linha. |
| 4 | Troque para o tema `Light Modern` e passe o mouse sobre `101 billing-api`. Volte ao `Dark Modern`. | Os dois ícones aparecem, legíveis no tema claro. |
| 5 | No terminal: `git -C $A reset -q HEAD -- src/late-fee.ts src/late-fee.test.ts`. | A linha de `101` passa a `↓3 ●2` sem `Commit` nem `Copy command`: os dois arquivos continuam alterados (`●2`), mas nenhum está no stage. |
| 6 | No terminal: `git -C $A add src/late-fee.ts src/late-fee.test.ts`. | Os dois botões voltam, `↓3 ●2`. |

### Parte 2: o Copy command

| # | Faça | Deve aparecer |
|---|---|---|
| 7 | Clique no botão `copy` ("Copy command") de `101 billing-api`. | Um aviso `Commit command copied.` no canto de baixo à direita, sem botão. A linha não muda: `↓3 ●2`, com os mesmos botões. |
| 8 | No terminal, cole (`Ctrl+Shift+V`, ou `Cmd+V` no macOS) e **não** aperte Enter. | `git -C '/…/z-tickets/ACME-100/ACME-101/billing-api' commit -m 'ACME-101: '`, com a pasta completa do worktree entre aspas simples e a mensagem `ACME-101: ` entre aspas simples. Nada foi comitado: `git -C $A log -1 --format=%s` mostra `ACME-101: add the daily rate`. |
| 9 | Apague a linha do terminal (`Ctrl+C`). | O terminal volta ao prompt. Nada foi executado. |

### Parte 3: a caixa e a confirmação

| # | Faça | Deve aparecer |
|---|---|---|
| 10 | Clique no botão `git-commit` ("Commit") de `101 billing-api`. | Uma caixa de texto no topo da janela, com o título `Commit 101 in billing-api`, o texto de ajuda `Commit message` e o valor `ACME-101: ` (com o espaço no fim). O cursor está depois do espaço, sem nada selecionado. |
| 11 | Digite `x`. | O `x` entra no fim: `ACME-101: x`. A chave não foi apagada. |
| 12 | Aperte `Esc`. | A caixa fecha. Nenhuma confirmação, nenhum aviso, e a linha continua `↓3 ●2`. |
| 13 | Clique em `Commit` de novo, apague todo o texto e aperte `Enter`. Depois digite só espaços e aperte `Enter`. | Embaixo da caixa, `Type a commit message.`, nas duas vezes, e a caixa não fecha. |
| 14 | Digite `ACME-101:` (a chave sozinha, sem o espaço) e aperte `Enter`. | A caixa fecha e abre a confirmação: o texto não foi recusado. |
| 15 | Olhe a janela da confirmação. | Uma janela modal com o título `Commit 2 files in billing-api?`, o detalhe em três linhas, `ACME-101:`, `src/late-fee.test.ts` e `src/late-fee.ts`, e os botões `Commit` e `Cancel`. |
| 16 | Clique em `Cancel`. | A janela fecha. Nenhum aviso. No terminal: `git -C $A status --short` mostra `A  src/late-fee.test.ts` e `M  src/late-fee.ts`, e `git -C $A log -1 --format=%s` continua `ACME-101: add the daily rate`. |
| 17 | No terminal: `echo '// note' >> $A/src/invoice.ts && echo a > $A/notes.txt`. | A linha de `101` passa a `↓3 ●4`: os dois arquivos do stage, mais um alterado e um novo, fora do stage. Os dois botões continuam. |
| 18 | Clique em `Commit`, digite `ACME-101: calculate the late fee`, aperte `Enter` e olhe a confirmação. | `Commit 2 files in billing-api?`, com o detalhe `ACME-101: calculate the late fee`, `src/late-fee.test.ts`, `src/late-fee.ts` e, por último, `2 files with unstaged changes are not included.`. Clique em `Cancel`. |

### Parte 4: o commit

| # | Faça | Deve aparecer |
|---|---|---|
| 19 | Clique em `Commit`, digite `ACME-101: calculate the late fee`, aperte `Enter`. Na confirmação, clique em `Commit`. | A confirmação fecha. Nenhum aviso de sucesso. A linha de `101` passa a `↓3 ↑1 ●2` (o `●2` agora são só os dois arquivos que estavam fora do stage), e some o `Commit` e o `Copy command`: não há mais nada no stage. |
| 20 | No terminal: `git -C $A log -1 --format=%B` e `git -C $A show --name-only --format= HEAD`. | A mensagem `ACME-101: calculate the late fee` e exatamente os dois arquivos, `src/late-fee.test.ts` e `src/late-fee.ts`. |
| 21 | No terminal: `git -C $A status --short`. | ` M src/invoice.ts` e `?? notes.txt`, e nada mais: o que estava fora do stage continua fora. |
| 22 | Desfaça: `git -C $A reset -q --soft HEAD~1 && git -C $A checkout -- src/invoice.ts && rm $A/notes.txt`. | A linha volta a `↓3 ●2`, com `Commit` e `Copy command`. `git -C $A log -1 --format=%s` é `ACME-101: add the daily rate` de novo. |

### Parte 5: a mensagem sugerida, e a mensagem já usada

O plano de `101` não tem linha de feito. Aqui você escreve uma, como a sessão faria. O plano fica fora do git do worktree, na Stories folder.

| # | Faça | Deve aparecer |
|---|---|---|
| 23 | No terminal: `P=z-tickets/ACME-100/ACME-101/tickets` e `printf '\n**Done:** 2026-11-25, ACME-101: calculate the late fee\n' >> $P/01-calculate-late-fee.md`. Espere 1 segundo. | Dentro de `101 billing-api` (abra a linha, se estiver fechada), a linha `Plan` passa de `Plan  0 of 4 done · next 01` a `Plan  1 of 4 done · next 02`. A descrição de `101` continua `↓3 ●2`. |
| 24 | Clique em `Commit` de `101 billing-api`. | A caixa abre com o valor `ACME-101: calculate the late fee`, a mensagem da linha de feito como está, e o cursor no fim. Aperte `Esc`. |
| 25 | Clique em `Copy command` e cole no terminal, sem apertar Enter. | `git -C '/…/billing-api' commit -m 'ACME-101: calculate the late fee'`. `Ctrl+C` para limpar. |
| 26 | Clique em `Commit`, aperte `Enter` na caixa e clique em `Commit` na confirmação. | O commit com a mensagem `ACME-101: calculate the late fee`, como no passo 19. A linha passa a `↓3 ↑1`, sem botões de commit. |
| 27 | Ponha outro arquivo no stage, sem escrever outra linha de feito: `echo '// next' >> $A/src/invoice.ts && git -C $A add src/invoice.ts`. | A linha de `101` passa a `↓3 ↑1 ●1`, com `Commit` e `Copy command` de volta. |
| 28 | Clique em `Commit`. | A caixa abre com o valor `ACME-101: `, só a chave: a mensagem da linha de feito já foi usada pelo commit do passo 26, e não é repetida. Aperte `Esc`. |
| 29 | Clique em `Copy command` e cole no terminal. | `… commit -m 'ACME-101: '`, também só a chave. `Ctrl+C` para limpar. |
| 30 | Desfaça: `git -C $A reset -q HEAD -- src/invoice.ts && git -C $A checkout -- src/invoice.ts && git -C $A reset -q --soft HEAD~1`. | A linha volta a `↓3 ●2`, com os dois arquivos no stage. |
| 31 | Clique em `Commit`. | A caixa abre de novo com `ACME-101: calculate the late fee`: o commit que usava a mensagem foi desfeito. Aperte `Esc`. |

### Parte 6: o comando colado com aspas

| # | Faça | Deve aparecer |
|---|---|---|
| 32 | No terminal, uma linha de feito de data mais nova, com aspas simples e duplas, `$` e `!`: `printf '\n**Done:** 2026-11-26, ACME-101: don'"'"'t round "late" $HOME fee!\n' >> $P/02-expose-late-fee-in-api.md`. Espere 1 segundo e clique em `Copy command`. | `Commit command copied.`. A linha de feito mais recente é a do `02`, de 2026-11-26. |
| 33 | No terminal, cole e olhe a linha antes de apertar Enter. | `git -C '/…/billing-api' commit -m 'ACME-101: don'\''t round "late" $HOME fee!'`: cada aspa simples da mensagem virou `'\''`. |
| 34 | Aperte Enter. Depois: `git -C $A log -1 --format=%s`. | O commit é criado, e a mensagem é exatamente `ACME-101: don't round "late" $HOME fee!`, sem expansão de `$HOME` nem de `!`. |
| 35 | Desfaça o commit: `git -C $A reset -q --soft HEAD~1`. Limpe o plano: `sed -i '/^\*\*Done:\*\*/d' $P/01-calculate-late-fee.md $P/02-expose-late-fee-in-api.md`. (No macOS, `sed -i ''` no lugar de `sed -i`.) | A linha volta a `↓3 ●2`, e a linha `Plan` volta a `Plan  0 of 4 done · next 01`. |

### Parte 7: os hooks ausentes, no clique

| # | Faça | Deve aparecer |
|---|---|---|
| 36 | No terminal: `mv $A/.husky/_ $A/.husky/_gone`. | A linha de `101` passa a `↓3 ●2 hooks missing`. Os botões `Commit` e `Copy command` continuam. |
| 37 | Clique em `Commit`. | Nenhuma caixa abre. Um aviso de erro `Commit hooks are missing in billing-api (101). Install them first.`, com o botão `Install`. Nada foi comitado. **Não clique em `Install`**: o exemplo não tem como instalar de verdade. Feche o aviso. |
| 38 | Clique em `Copy command`. | O mesmo aviso, com o botão `Install`, e nenhum `Commit command copied.`: o comando colado comitaria sem checagem. Feche o aviso. |
| 39 | Faça o repo ficar sem comando de instalação: nas configurações, em `ticketree.installCommands`, ponha `{ "billing-api": "" }`. Clique em `Commit`. | O mesmo texto, `Commit hooks are missing in billing-api (101). Install them first.`, sem botão. Tire a configuração depois. |
| 40 | Desfaça: `mv $A/.husky/_gone $A/.husky/_`. | O `hooks missing` some da linha em cerca de 1 segundo. |

### Parte 8: o que muda com a confirmação aberta

A confirmação é uma janela modal: trava o VS Code até você responder. Por isso a mudança vem de um comando que já ficou esperando no terminal, antes de abrir a confirmação.

| # | Faça | Deve aparecer |
|---|---|---|
| 41 | No terminal: `echo '// late' >> $A/src/invoice.ts` e, em seguida, `(sleep 40 && git -C $A add src/invoice.ts) &`. Em até 40 segundos, clique em `Commit`, digite `ACME-101: calculate the late fee` e aperte `Enter`. | A confirmação abre: `Commit 2 files in billing-api?`, com o detalhe `ACME-101: calculate the late fee`, os dois arquivos e `1 file with unstaged changes is not included.`. |
| 42 | Espere os 40 segundos passarem e clique em `Commit` na confirmação. | A janela fecha. Nada é comitado. Um aviso de erro `The staged files in billing-api (101) changed. Nothing was committed.`, sem botão. A linha de `101` mostra `↓3 ●3`, sem `committing…`. |
| 43 | No terminal: `git -C $A status --short` e `git -C $A log -1 --format=%s`. | `M  src/invoice.ts`, `A  src/late-fee.test.ts` e `M  src/late-fee.ts`: o stage está como o terminal o deixou, com o `src/invoice.ts` dentro. O último commit continua `ACME-101: add the daily rate`. |
| 44 | Clique em `Commit` de novo, digite a mesma mensagem e aperte `Enter`. | A confirmação agora lista `Commit 3 files in billing-api?` com os três arquivos, na ordem do git (`src/invoice.ts`, `src/late-fee.test.ts`, `src/late-fee.ts`). Clique em `Cancel`. |
| 45 | Desfaça: `git -C $A reset -q HEAD -- src/invoice.ts && git -C $A checkout -- src/invoice.ts`. | A linha volta a `↓3 ●2`. |
| 46 | Agora com os hooks: `(sleep 40 && mv $A/.husky/_ $A/.husky/_gone) &`. Em até 40 segundos, clique em `Commit`, digite a mesma mensagem, aperte `Enter` e deixe a confirmação aberta. Passados os 40 segundos, clique em `Commit` na confirmação. | Nada é comitado. Um aviso de erro `Commit hooks are missing in billing-api (101). Install them first.`, com o botão `Install` (não clique nele). A linha mostra `↓3 ●2 hooks missing`, sem `committing…`. |
| 47 | Desfaça: `mv $A/.husky/_gone $A/.husky/_`. | O `hooks missing` some. |
| 48 | Tire o stage com a confirmação aberta: `(sleep 40 && git -C $A reset -q) &`, clique em `Commit`, digite a mensagem, aperte `Enter`, espere os 40 segundos e clique em `Commit` na confirmação. | Nada é comitado e **nenhum aviso** aparece: o Commit já não vale. A linha mostra `↓3 ●2` sem `Commit` nem `Copy command`. |
| 49 | Desfaça: `git -C $A add src/late-fee.ts src/late-fee.test.ts`. | Os dois botões voltam. |

### Parte 9: o hook que recusa, e a linha em `committing…`

Um `pre-commit` que espera 5 segundos e sai com erro mostra a linha girando e depois o aviso.

| # | Faça | Deve aparecer |
|---|---|---|
| 50 | No terminal: `HOOK=$(git -C $A rev-parse --path-format=absolute --git-path hooks/pre-commit) && printf '#!/bin/sh\nsleep 5\necho "pre-commit: lint found 2 errors" >&2\necho "src/late-fee.ts: missing return type" >&2\nexit 1\n' > $HOOK && chmod +x $HOOK`. | Nada muda na árvore. |
| 51 | Clique em `Commit`, digite `ACME-101: calculate the late fee`, aperte `Enter` e, na confirmação, clique em `Commit`. | Durante os 5 segundos, a linha de `101 billing-api` mostra o ícone girando e `committing…`, sem nenhum botão. As outras linhas da árvore continuam como estavam. |
| 52 | Espere o hook acabar. | A linha volta a `↓3 ●2`, com os botões. Um aviso de erro `Commit failed in billing-api (101). pre-commit: lint found 2 errors`, com o botão `Show output`. |
| 53 | Clique em `Show output`. | O canal `Ticketree` abre, com a linha `/…/z-tickets/ACME-100/ACME-101/billing-api: pre-commit: lint found 2 errors` e, embaixo, as duas linhas do hook: `pre-commit: lint found 2 errors` e `src/late-fee.ts: missing return type`. |
| 54 | No terminal: `git -C $A log -1 --format=%s` e `git -C $A status --short`. | `ACME-101: add the daily rate`, e `A  src/late-fee.test.ts` e `M  src/late-fee.ts`: nenhum commit, os dois arquivos ainda no stage. |
| 55 | Tire o hook: `rm $HOOK`. Clique em `Commit`, digite a mesma mensagem, aperte `Enter` e confirme. | O commit passa, sem aviso: a linha vira `↓3 ↑1`. Era o hook que barrava. |
| 56 | Desfaça: `git -C $A reset -q --soft HEAD~1`. | A linha volta a `↓3 ●2`. |

### Parte 10: HEAD solto e merge em andamento

| # | Faça | Deve aparecer |
|---|---|---|
| 57 | No terminal: `git -C $A checkout -q --detach`. | A linha de `101` perde `Commit` e `Copy command`. O tooltip da linha (passe o mouse sobre o texto) tem a linha `Commit unavailable: detached HEAD`. |
| 58 | Desfaça: `git -C $A switch -q ACME-101-late-fee`. | Os dois botões voltam, e o tooltip sem a linha `Commit unavailable`. |
| 59 | No terminal: `git -C $B merge --no-edit origin/main`. | O git para em conflito. A linha de `201 web-app` passa a `merging · conflict in 2 files ↑2`, com o botão `Abort update`, e sem `Commit` nem `Copy command`, mesmo com um arquivo da `main` no stage. O tooltip não tem linha `Commit unavailable`. |
| 60 | Desfaça: `git -C $B merge --abort`. | A linha de `201` volta a `↓5 · conflict in 2 files ↑2`. |

### Parte 12: a caixa que fica aberta, e o formato como escrito

No exemplo, no estado de antes: `101 billing-api` em `↓3 ●2`, sem linha de feito no plano (se fez a parte 5, desfaça-a).

| # | Faça | Deve aparecer |
|---|---|---|
| 66 | Clique em `Commit` de `101 billing-api`, digite `x` e clique na área do editor, à direita da sidebar. | A caixa continua aberta, com `ACME-101: x` e o cursor no fim. |
| 67 | Troque para outra janela (`Alt+Tab`, ou `Cmd+Tab` no macOS) e volte ao VS Code. | A caixa continua aberta, com o mesmo texto. |
| 68 | Aperte `Esc`. | A caixa fecha, sem confirmação e sem aviso. |
| 69 | Nas configurações do workspace (`.vscode/settings.json`), ponha `"ticketree.commitMessageTemplate": "[{subtaskKey}] "`, com um espaço antes das aspas finais, e salve. Clique em `Commit` de `101 billing-api`. | A caixa abre com o valor `[ACME-101] `, com o espaço no fim, e o cursor depois dele. Aperte `Esc`. |
| 70 | Clique em `Copy command` e cole no terminal, sem apertar Enter. | `… commit -m '[ACME-101] '`, com o espaço antes da aspa final. `Ctrl+C` para limpar. |
| 71 | Tire a configuração do `.vscode/settings.json` e salve. Clique em `Commit`. | A caixa volta a abrir com `ACME-101: `. Aperte `Esc`. |

## Só dá para conferir aqui

O que o simulador e os testes não provam: os botões `git-commit` e `copy` na linha de verdade, nos dois temas (passos 1 a 6), a caixa de texto nativa, com o cursor no fim e sem nada selecionado (passos 10 e 11), a caixa que não fecha ao clicar fora (passos 66 e 67), a janela modal de confirmação e o aviso de erro (passos 15, 42 e 46), o aviso sem botão, e o colar no terminal (passos 8, 25, 29 e 33). Os testes do repositório provam o texto do comando só por `sh -c`; o bash e o zsh de verdade com a mensagem do passo 32 ficam aqui. O PowerShell do Windows não é coberto.

### Parte 11: um repo de verdade com Husky

Fora do exemplo. Precisa de uma Sub-task de verdade, com worktree de um repo com hooks do Husky instalados (`pre-commit`, e de preferência `commit-msg`), com o plano gravado por uma sessão do Claude Code que já terminou um plan ticket, com a linha de feito.

| # | Faça | Deve aparecer |
|---|---|---|
| 61 | No worktree de verdade, deixe um arquivo no stage (a sessão já deixa, no fim de um plan ticket). Clique em `Commit` na linha. | A caixa abre com a mensagem da linha de feito que a sessão gravou, `{chave}: {texto}`, sem o formato configurado por cima, e o cursor no fim. |
| 62 | Confirme o commit e olhe o terminal do repo: o que o `pre-commit` (e o `commit-msg`) escreve quando roda. | Os hooks do repo rodaram: a saída do lint ou o efeito que cada um tem. A linha mostra o resultado (`●` menor, `↑` maior), sem aviso. |
| 63 | Num worktree com o stage com um erro de lint de propósito, repita o commit. | O hook recusa: `Commit failed in {repo} ({shortKey}). {primeira linha do hook}`, com `Show output`, e os arquivos continuam no stage. |
| 64 | Com um arquivo no stage, clique em `Copy command`, cole o comando num terminal **bash** e, se tiver, num **zsh**, e rode. | O commit sai com a mensagem exata da linha de feito, nos dois, e os hooks do repo rodam. |
| 65 | Confira a mensagem já usada: depois do commit do passo 62, grave outra coisa no stage sem escrever linha de feito nova e clique em `Commit`. | A caixa abre só com a chave, `{chave}: `, e não com a mensagem do commit que você acabou de fazer. |

## Se algo estiver errado

Anote o passo, o que apareceu (o texto inteiro do título da caixa, do valor dela, da confirmação e do aviso) e uma captura da tela. Se for um aviso com `Show output`, clique nele e copie as últimas linhas do canal `Ticketree`. Para os passos de terminal, copie também a saída dos comandos, e `git -C $A status --short` e `git -C $A log -3 --format=%s` do estado em que ficou.
