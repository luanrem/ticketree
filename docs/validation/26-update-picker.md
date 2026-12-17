# Validação: 26 update picker

Validado pelo dono: não

## Preparar

As partes 1 a 6 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 7 precisa de algo de fora dele: uma Story de verdade, com worktrees de três repos.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Defina uma vez no terminal: `B=z-tickets/ACME-200/ACME-201/web-app` e `C=z-tickets/ACME-200/ACME-202/shared-types`.
- **Nome e e-mail do git:** o Update cria commit de merge, que pede nome e e-mail do autor. Se `git config user.name` não disser nada, configure antes (`git config --global user.name "Ana"` e `git config --global user.email ana@example.com`). Os comandos do terminal abaixo passam o nome no próprio comando.
- **O que o exemplo tem:** na Story `200`, `201 web-app` está 5 commits atrás da `main`, com conflito em 2 arquivos (`↓5 · conflict in 2 files ↑2`), e `202 shared-types` está em dia com a `main` (`⇣4 from remote`). Na Story `100`, `101 billing-api` está 3 commits atrás, com dois arquivos no stage (`↓3 ●2`), e `102` não tem worktree. A Story `300` não tem worktree.
- **Ordem:** faça as partes na ordem. A parte 4 põe um commit novo no remoto de `shared-types` do exemplo, o que não se desfaz. Para refazer, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).
- **Largura da sidebar:** antes do primeiro passo, alargue a sidebar até a descrição de `201 web-app` aparecer inteira.
- **Temas:** comece em `Dark Modern`. O passo 3 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`).

## Passos

### Parte 1: o botão More… da Story

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e passe o mouse sobre a linha `200 Invoice list filters`. | Três botões na linha, nesta ordem: `sync` (tooltip `Sync this Story`), `add` (tooltip `Add existing Sub-task…`) e `ellipsis` (tooltip `More…`). A mesma coisa nas Stories `100` e `300`. |
| 2 | Passe o mouse sobre `201 web-app` e sobre `101 billing-api`. | Nenhum botão `ellipsis` em nenhuma das duas: o `More…` é só da linha da Story. Os botões de hoje continuam: `Update` e `Sync this repo` na `201`; só `Sync this repo` na `101`. |
| 3 | Troque para o tema `Light Modern` e passe o mouse sobre `200 Invoice list filters`. Volte ao `Dark Modern`. | Os três botões aparecem, legíveis no tema claro. |
| 4 | Clique no botão `ellipsis` ("More…") de `200 Invoice list filters`. | Um seletor de escolha única com o título `200 Invoice list filters`, a caixa de busca vazia, sem texto de ajuda, e um item só: `Update…`, sem descrição. |
| 5 | Aperte `Esc`. | O seletor fecha. Nada se abre, nenhum aviso. |
| 6 | Clique em `More…` de novo e, com o seletor aberto, clique em qualquer lugar fora dele. | O seletor fecha. Nada se abre, nenhum aviso. |
| 7 | Clique com o botão direito em `200 Invoice list filters`. | O menu de contexto tem `Update…` como primeiro item. |
| 8 | Feche o menu com `Esc`. Abra a paleta (`Ctrl+Shift+P`) e digite `More`, depois `Update…`, e `Update 200`. Feche a paleta. | Nenhuma entrada do Ticketree chamada `More…` ou `Update…`, e nenhuma que atualize todas as Sub-tasks de uma Story. |

### Parte 2: o seletor do Update… e a lista vazia

| # | Faça | Deve aparecer |
|---|---|---|
| 9 | Clique em `More…` de `200 Invoice list filters` e escolha `Update…`. | O seletor de `More…` fecha e abre outro: título `Update 200 with the default branch`, texto `Pick worktrees`, com caixa de marcar nos itens. O indicador de ocupado (a barra que corre embaixo da caixa) pode aparecer por um instante. Depois, um item só: `201 web-app`, descrição `↓5 · conflict in 2 files`, **desmarcado**. `202 shared-types` não aparece, e `Pick worktrees` continua sem contagem. |
| 10 | Aperte `Enter` (ou clique em `OK`) sem marcar nada. | O seletor fecha. Nenhuma confirmação, nenhum aviso, nada muda. |
| 11 | Abra o seletor de novo, pelo menu de contexto: botão direito em `200 Invoice list filters`, `Update…`. Aperte `Esc`. | O mesmo seletor do passo 9. O `Esc` fecha sem confirmação e sem aviso. |
| 12 | Abra de novo e clique fora do seletor. | O seletor fecha. Nenhuma confirmação, nenhum aviso. |
| 13 | Na Story `100`, abra `Update…` (pelo `More…` ou pelo menu). | Título `Update 100 with the default branch`, texto `Nothing to update · 1 not available (local changes)`, nenhum item: a `101`, com arquivos no stage, fica fora e é contada. `Esc` fecha sem nada. |
| 14 | Na Story `300`, abra `Update…`. | Título `Update 300 with the default branch`, texto `Nothing to update.`, nenhum item. `Esc` fecha sem nada. |

### Parte 3: um escolhido

| # | Faça | Deve aparecer |
|---|---|---|
| 15 | No terminal: `git -C $B rev-parse HEAD` e **anote** o commit. | Um código de 40 letras e números. |
| 16 | Na Story `200`, abra `Update…`, marque `201 web-app` e dê `OK`. | A janela de confirmação do botão `Update` da linha, a mesma da feature 25: `Update 201 with main?`, com o detalhe `Merges 5 commits from origin/main into ACME-201-invoice-filters.`, `Conflicts expected in 2 files:`, `src/invoices/filters.tsx` e `src/invoices/list.tsx`, e o botão `Update` ao lado do `Cancel`. |
| 17 | Clique em `Cancel`. | A janela fecha. Nada muda: `201 web-app` com `↓5 · conflict in 2 files ↑2` e os dois botões. Nenhum aviso. |
| 18 | Repita o passo 16 e, na janela, clique em `Update`. | A linha da `201` passa a `merging · conflict in 2 files ↑2`, com o rótulo em vermelho, e os botões `close` (tooltip `Abort update`) e `sync`. Nenhum aviso no canto de baixo à direita. |
| 19 | Clique no botão `close` ("Abort update") de `201 web-app` e confirme com `Abort update`. | A linha volta a `↓5 · conflict in 2 files ↑2`. |
| 20 | No terminal: `git -C $B rev-parse HEAD` e `git -C $B status --short`. | O commit anotado no passo 15, e nenhum arquivo alterado. |

### Parte 4: vários escolhidos, uma confirmação, e a fila

Aqui `202 shared-types` fica atrás da `main`, para a Story `200` ter dois itens. O Update traz a `origin/main` como a última busca a deixou, por isso o passo 22 manda buscar.

| # | Faça | Deve aparecer |
|---|---|---|
| 21 | No terminal, apague a cópia que uma passagem anterior deixou e ponha um commit novo na `main` do remoto de `shared-types`: `rm -rf ../late-types && git clone -q ../remotes/shared-types.git ../late-types && printf -- '- new filter types\n' > ../late-types/changelog.md && git -C ../late-types add changelog.md && git -C ../late-types -c user.name=Ana -c user.email=ana@example.com commit -q -m "Note the new filter types" && git -C ../late-types push -q origin main`. | Os comandos terminam sem erro. Nada muda na árvore ainda. |
| 22 | Clique no botão `sync` ("Sync this Story") de `200 Invoice list filters` e espere a barra de progresso acabar. | `202 shared-types` com `↓1 · no conflicts ⇣4 from remote`. `201 web-app` continua `↓5 · conflict in 2 files ↑2`. |
| 23 | No terminal: `git -C $C rev-parse HEAD` e **anote** o commit. | Um código de 40 letras e números. |
| 24 | Abra `Update…` da Story `200`. | Dois itens, nesta ordem: `201 web-app` (`↓5 · conflict in 2 files`), **desmarcado**, e `202 shared-types` (`↓1 · no conflicts`), **marcado**. O texto é `Pick worktrees`, sem contagem. |
| 25 | Marque também `201 web-app` e dê `OK`. | Uma janela de confirmação só: `Update 2 worktrees?`, com o detalhe em duas linhas, `201 web-app: 5 commits, conflict in 2 files` e `202 shared-types: 1 commit, no conflicts`, e o botão `Update`. |
| 26 | Clique em `Cancel`. | Nada muda: as duas linhas como no passo 22. Nenhum aviso. |
| 27 | Repita os passos 24 e 25 e, na janela, clique em `Update`. | As duas linhas ficam `updating…` na hora, sem botões, e saem de lá cada uma quando o seu Update acaba. No fim: `201 web-app` com `merging · conflict in 2 files ↑2` e os botões `Abort update` e `sync`; `202 shared-types` sem `↓`, com `⇣4 from remote ↑1`, e os botões `discard` (tooltip `Undo update`), `repo-pull` (tooltip `Pull`) e `sync`. Nenhum aviso, nem de resumo: a `202` foi atualizada mesmo com a `201` parada em conflito. |
| 28 | No terminal: `git -C $C log -1 --format='%P%n%s'`. | Dois commits na primeira linha (o primeiro é o do passo 23) e `Merge remote-tracking branch 'origin/main' into ACME-202-filter-types`. |
| 29 | Abra `Update…` da Story `200`. | Título `Update 200 with the default branch`, texto `Nothing to update · 1 not available (merging)`, nenhum item: a `201`, no meio do merge, fica fora e é contada, e a `202` já não está atrás. `Esc` fecha. |
| 30 | Clique em `Abort update` de `201 web-app` e confirme. Clique em `Undo update` de `202 shared-types` e confirme com `Undo update`. | `201 web-app` volta a `↓5 · conflict in 2 files ↑2`: o merge foi abortado. `202 shared-types` volta a `↓1 · no conflicts ⇣4 from remote`: o Undo update leva a branch ao commit de antes, como se ela tivesse sido atualizada sozinha. |
| 31 | No terminal: `git -C $C rev-parse HEAD`. | O commit anotado no passo 23. |

### Parte 5: o worktree ocupado

Um hook `post-merge` que demora 30 segundos deixa o Update da `202` rodando tempo bastante para pedir o da `201`, que espera na fila ainda atrás da default, e abrir o seletor. O git roda o hook depois do commit de merge, com a `202` já sem `↓`: ela não aparece nem é contada, e o que o seletor conta como ocupado é a `201`. O passo 37 tira o hook.

| # | Faça | Deve aparecer |
|---|---|---|
| 32 | No terminal: `HOOK=$(git -C $C rev-parse --path-format=absolute --git-path hooks/post-merge) && printf '#!/bin/sh\nsleep 30\n' > $HOOK && chmod +x $HOOK`. | Nada muda na árvore. |
| 33 | Abra `Update…` da Story `200`, deixe só `202 shared-types` marcado e dê `OK`. Na janela, clique em `Update`. | Só um item marcado: a confirmação é a de uma linha, `Update 202 with main?`. Confirmada, a linha da `202` fica `updating…`, sem botões. |
| 34 | Logo em seguida, durante os 30 segundos, clique no botão `git-merge` ("Update") de `201 web-app` e, na janela `Update 201 with main?`, em `Update`. | A linha da `201` fica `updating…`, sem botões: o Update dela espera na fila o da `202` acabar. |
| 35 | Ainda durante os 30 segundos, abra `Update…` da Story `200` pelo `More…`. | Título `Update 200 with the default branch`, texto `Nothing to update · 1 not available (busy)`, nenhum item. A `201`, que está `updating…` e ainda atrás da `main`, fica fora e é contada; a `202`, que o merge já deixou em dia, não aparece nem é contada. `Esc` fecha. |
| 36 | Espere os dois acabarem. | A linha da `202` passa de uma vez de `updating…` a `⇣4 from remote ↑1`, com `Undo update`. Depois, a da `201` passa de `updating…` a `merging · conflict in 2 files ↑2`, com `Abort update`. |
| 37 | No terminal: `rm $HOOK`. Depois, clique em `Abort update` de `201 web-app` e confirme, e em `Undo update` de `202 shared-types` e confirme. | `201 web-app` volta a `↓5 · conflict in 2 files ↑2`. `202 shared-types` volta a `↓1 · no conflicts ⇣4 from remote`. |

### Parte 6: o roteiro do terminal contra a lista

| # | Faça | Deve aparecer |
|---|---|---|
| 38 | No terminal: `git -C $B rev-list --count HEAD..origin/main` e `git -C $C rev-list --count HEAD..origin/main`. | `5` e `1`: os mesmos números do `↓` dos dois itens do passo 24. |
| 39 | No terminal: `git -C $C -c user.name=Ana -c user.email=ana@example.com merge --no-edit origin/main`, e olhe `Update…` da Story `200`. | A `202` tem `⇣4 from remote ↑1`, sem `↓`, e sai da lista: o seletor mostra só `201 web-app`. |
| 40 | No terminal: `git -C $C reset -q --hard HEAD~1`. | Em cerca de 1 segundo, a `202` volta a `↓1 · no conflicts ⇣4 from remote`, e o `Update…` volta a listar as duas. |

## Só dá para conferir aqui

O que o simulador e os testes não provam: o seletor nativo do VS Code (o título, a caixa de marcar, o `Esc`, o clique fora e o indicador de ocupado), o botão `ellipsis` na linha da Story nos dois temas (passos 1 a 6), a janela de confirmação de verdade (o modal, o botão `Cancel`), e a lista contra o git de verdade.

### Parte 7: uma Story de verdade, com três repos

Fora do exemplo. Precisa de uma Story com três Sub-tasks, em três repos, com worktrees atrasados em relação à default, de preferência um com conflito, um limpo e um com alteração local.

| # | Faça | Deve aparecer |
|---|---|---|
| 41 | Na sua Story de verdade, clique em `Sync this Story`, espere acabar, e abra `Update…` pelo `More…`. | O título `Update {shortKey} with the default branch` e um item por worktree atrás da default, na ordem dos números das Sub-tasks, com o rótulo da linha da árvore (`{shortKey} {repo}`). |
| 42 | No terminal, para cada worktree da Story, rode `git -C {worktree} rev-list --count HEAD..origin/{default}` e `git -C {worktree} status --short`. | Cada número bate com o `↓` do item. Quem está atrás da default e tem arquivo alterado, no stage ou fora dele, não está na lista, e o texto de ajuda conta quantos ficaram fora e por quê (`local changes`). O worktree em dia com a default e com arquivo alterado não aparece e não é contado. |
| 43 | Compare a descrição de cada item com a prévia do git: `git -C {worktree} merge-tree --write-tree HEAD origin/{default}` (saída 0, sem conflito; saída 1, com conflito; precisa do git 2.38 ou mais novo). | `no conflicts` e marcado onde o git deu saída 0, `conflict in {n} files` e desmarcado onde deu saída 1. |
| 44 | Opcional: dê `OK` com os itens sem conflito marcados e confirme. Anote o que cada linha mostrou, e confira no terminal o `git log -1 --format=%P` de cada worktree atualizado. | Cada marcado ganha o commit de merge e o `Undo update`; nenhum item desmarcado mudou. Anote qualquer diferença entre o que a lista disse e o que o git fez. |
| 45 | Opcional, só se fez o passo 44: clique em `Undo update` em cada linha que atualizou, e confirme. | Cada branch volta ao commit de antes, sem enviar nada ao remoto. |

## Se algo estiver errado

Anote o passo, o que apareceu (o texto inteiro do título, do texto de ajuda, de cada item e do aviso) e uma captura da tela. Se for um aviso, clique em `Show output` e copie as últimas linhas do canal `Ticketree`. Para os passos de terminal, copie também a saída dos comandos.
