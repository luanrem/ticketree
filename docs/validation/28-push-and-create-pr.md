# Validação: 28 push and create pr

Validado pelo dono: não

## Preparar

As partes 1 a 4 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 5 precisa de algo de fora dele: um repo de verdade no GitHub, o `gh` instalado e o token que o ambiente entrega, de preferência num Codespace com o pacote de teste instalado (jeito B).

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Os remotos ficam em `../remotes`, uma pasta `{repo}.git` para cada repo. Nos comandos, `E` é o worktree de `ACME-201` e `S` o de `ACME-202`; defina-os uma vez no terminal: `E=z-tickets/ACME-200/ACME-201/web-app` e `S=z-tickets/ACME-200/ACME-202/shared-types`.
- **O que o exemplo tem:** `201 web-app` está com `↑2`: dois commits que o remoto não tem, e o `package.json` dele diz a versão `0.9.1`. `202 shared-types` está 4 commits atrás da própria branch no remoto (`⇣4 from remote`), sem commit para enviar, e o `package.json` dele, já comitado, diz a versão `1.4.0-alpha.2`. `101 billing-api` não tem nada a enviar. Os remotos do exemplo são pastas locais, não o GitHub: por isso toda linha de PR do exemplo diz `PR  no access`, e o "Create PR" só aparece na parte 5.
- **Ordem:** as partes 1 a 3 mudam os remotos do exemplo, o que não se desfaz. Faça-as nesta ordem. Para refazer, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Nome e e-mail do git:** a parte 2 cria um commit. Se `git config user.name` não disser nada, configure antes (`git config --global user.name "Ana"` e `git config --global user.email ana@example.com`).
- **Largura da sidebar:** antes do primeiro passo, alargue a sidebar até a descrição de `201 web-app` aparecer inteira.

## Passos

### Parte 1: o botão e a confirmação

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e passe o mouse sobre `201 web-app`, depois sobre `101 billing-api`. | Na `201`, a descrição com `↑2` e o botão `repo-push` (tooltip `Push`), depois do botão `Update`, e antes do `sync` (`Sync this repo`). Na `101`, nenhum botão `Push`: não há nada a enviar. |
| 2 | Abra a paleta (`Ctrl+Shift+P`) e digite `Push`. Feche a paleta. | Nenhuma entrada do Ticketree chamada `Push` nem `Create PR`: os dois comandos são só botões da linha. |
| 3 | Clique no botão `Push` de `201 web-app`. | Uma janela modal com o título `Push ACME-201-invoice-filters to origin?`, o detalhe `2 commits not on the remote yet.` e os botões `Push` e `Cancel`. Nenhuma linha sobre a versão: o pacote da `201` é `0.9.1`. |
| 4 | Clique em `Cancel`. | A janela fecha, nenhum aviso, e a linha continua com `↑2` e o botão `Push`. No terminal, `git -C ../remotes/web-app.git rev-parse ACME-201-invoice-filters` não é o mesmo commit de `git -C $E rev-parse HEAD`: nada foi enviado. |
| 5 | Clique em `Push` de novo e, na confirmação, em `Push`. | A linha passa a `pushing…` com o círculo girando e sem botões, e logo volta ao normal. Nenhum aviso. O `↑2` e o botão `Push` somem da linha. |
| 6 | No terminal: `git -C ../remotes/web-app.git rev-parse ACME-201-invoice-filters main` e `git -C $E rev-parse HEAD`, e `git -C $E status -sb \| head -1`. | O primeiro commit é igual ao do `HEAD` do worktree. A `main` do remoto é outro commit, e não mudou. A primeira linha do status diz `ACME-201-invoice-filters...origin/ACME-201-invoice-filters`. |

### Parte 2: o remoto à frente e o aviso de alpha

Este é o estado de `202 shared-types`: 4 commits atrás da própria branch no remoto, e a versão `1.4.0-alpha.2` comitada.

| # | Faça | Deve aparecer |
|---|---|---|
| 7 | No terminal: `git -C $S commit --allow-empty -q -m 'ACME-202: local commit'`. | A linha de `202` passa a mostrar `↑1` junto do `⇣4 from remote`, e ganha o botão `Push`, ao lado do `Pull`. |
| 8 | Clique em `Push` de `202 shared-types` e, na confirmação, em `Push`. | A linha passa a `pushing…` e volta. Um aviso de erro no canto de baixo à direita: `Push rejected: the remote has commits you do not have.`, com o botão `Show output`. A frase não diz o repo. |
| 9 | No terminal: `git -C $S rev-parse HEAD`. Depois clique em `Show output`. | O commit é o do passo 7, o mesmo de antes do clique: nada foi reescrito. O canal `Ticketree` abre com a linha `…/ACME-202/shared-types: ` e a primeira linha do erro do git, e o erro inteiro embaixo. Nenhum token. |
| 10 | No terminal: `git -C ../remotes/shared-types.git log --oneline -1 ACME-202-filter-types`. | O último commit é `ACME-202: document the filters (4)`: o remoto não mudou. |
| 11 | No terminal, junte o que o remoto tem: `git -C $S pull --no-rebase --no-edit`. | A linha de `202` passa a `↑2`, sem `⇣`: o seu commit do passo 7 e o commit do merge. O botão `Push` continua. |
| 12 | Clique em `Push` de `202`. | A confirmação com o título `Push ACME-202-filter-types to origin?` e, nesta ordem, as duas linhas do detalhe: `2 commits not on the remote yet.` e `Version 1.4.0-alpha.2 contains "alpha": this push may publish a package.` |
| 13 | Clique em `Cancel`. No terminal, mude só o disco: `sed -i.bak 's/1.4.0-alpha.2/1.4.0/' $S/package.json && rm $S/package.json.bak`. Clique em `Push` de novo. | A mesma confirmação, ainda com a linha da versão `1.4.0-alpha.2`: a linha lê a versão comitada, não a do disco. Clique em `Cancel`. |
| 14 | Desfaça o disco: `git -C $S checkout -- package.json`. Clique em `Push` e, na confirmação, em `Push`. | A linha passa a `pushing…` e volta, sem `↑`, sem botão `Push` e sem aviso. Nenhum pacote é publicado: o remoto é uma pasta local. |

### Parte 3: a branch nova

| # | Faça | Deve aparecer |
|---|---|---|
| 15 | No terminal, tire `101 billing-api` da branch de sempre e crie uma nova: `git -C z-tickets/ACME-100/ACME-101/billing-api switch -q -c ACME-101-extra`. | A linha de `101` passa a mostrar `local only` e ganha o botão `Push`, sem nenhum commit novo. |
| 16 | Clique em `Push` de `101 billing-api`. | A confirmação `Push ACME-101-extra to origin?` com uma só linha de detalhe, `Creates the branch on the remote.`: sem contagem de commits, porque não há commit novo. O pacote de `billing-api` não é alpha, então não há linha de versão. |
| 17 | Clique em `Push`. | A linha passa a `pushing…` e volta, sem `local only` e sem o botão `Push`. No terminal: `git -C ../remotes/billing-api.git branch --list ACME-101-extra` mostra a branch, e `git -C z-tickets/ACME-100/ACME-101/billing-api status -sb \| head -1` mostra `...origin/ACME-101-extra`. |
| 18 | Volte `101` à branch de antes: `git -C z-tickets/ACME-100/ACME-101/billing-api switch -q ACME-101-late-fee`. | A linha de `101` volta ao que era no começo. |

### Parte 4: o Create PR no exemplo

| # | Faça | Deve aparecer |
|---|---|---|
| 19 | Abra `202 shared-types` e olhe a linha do PR, `PR`, com a descrição `no access`. Passe o mouse sobre ela. | Nenhum botão e nenhum clique: o `Create PR` só vale na linha `no PR`, e o exemplo não tem uma. |

### Parte 5: o Create PR e a volta do foco, num repo de verdade

Esta parte precisa de algo de fora do exemplo: um repo do GitHub que o token alcança, com o `gh` instalado e dois worktrees de Sub-tasks diferentes, `A` e `B`, em branches **sem PR**. A branch de `B` já está no remoto; a de `A` você cria no passo 20. Monte o workspace como na parte 2 de `docs/validation/16-pr-status.md`. Nos comandos, `A` e `B` são as pastas dos dois worktrees; defina-os uma vez no terminal: `A={pasta do worktree de A}` e `B={pasta do worktree de B}`.

| # | Faça | Deve aparecer |
|---|---|---|
| 20 | No terminal, crie uma branch nova em `A`, que o remoto não tem: `git -C $A switch -c {nova-branch}`. Olhe as linhas da Sub-task de `A` e passe o mouse sobre a linha `no PR`. | A linha do worktree com `local only`, e a linha `no PR` com o botão `git-pull-request-create` (tooltip `Create PR`). |
| 21 | Clique em `Create PR`. | Um aviso simples `Push the branch first.`, sem botão. Nada abre no navegador e o canal `Ticketree` não ganha linha. |
| 22 | Clique em `Push` de `A` e confirme. Depois clique em `Create PR`. | O VS Code pode perguntar se abre o site externo: **anote** se perguntou. Aceite. O navegador abre a página `{endereço do repo}/compare/{nova-branch}?expand=1`, com a default como base e nada preenchido. Nenhum aviso. A linha continua `no PR`. |
| 23 | Na página aberta, crie o PR (`Create pull request`). Volte à janela do VS Code. **Não clique em Sync.** | A linha `no PR` de `A` passa a `PR #{n}`, com o estado e as checagens, ao voltar. **Anote** quanto demorou depois da volta. Se continuou `no PR` (o `gh` ainda não conhecia o PR), anote e rode o `Sync this repo` para ver a linha mudar. |
| 24 | Em `B`, clique em `Create PR` e aceite o site, se o VS Code perguntar. **Não crie o PR.** Volte à janela do VS Code. | A linha `no PR` de `B` continua `no PR`, sem aviso. A volta perguntou ao `gh` uma vez, e o `gh` não tem PR para dar. |
| 25 | Na página aberta (ou no site do repo), crie o PR de `B`. Troque de janela e volte de novo. **Não clique em Sync.** | A linha de `B` continua `no PR`, embora o PR já exista: a marca foi gasta na volta do passo 24, e a segunda volta não pergunta nada. |
| 26 | Clique em `Sync this repo` do repo de `B`. | A linha de `B` passa a `PR #{n}`: só o Sync, ou outro clique em `Create PR`, pergunta de novo. |
| 27 | No canal `Ticketree`, olhe tudo o que apareceu desde o passo 20. | Nenhuma linha sobre o `Create PR`, a não ser a de uma falha real. |

## Só dá para conferir aqui

O que o simulador e os testes não provam, de "Só o dono testa à mão" de `docs/features/28-push-and-create-pr.md` e de `docs/reference/manual-checks.md`:

- **O Push de verdade** (parte 1, num repo do GitHub): um repo que o token alcança, com um commit que o remoto não tem, e um que o token não alcança, com o aviso `Push failed in {repo} ({shortKey}). {linha}`, e nenhum pedido de senha no terminal. O exemplo usa um remoto local.
- **O Create PR no Codespace** (passos 20 a 27), pelo VS Code desktop e pelo navegador: a página abre no navegador da máquina, o VS Code pergunta antes de abrir o site, e a volta da janela mostra o PR criado.
- **O que só os testes provam** (`src/core/awaiting-pr.test.ts` e `src/vscode/create-pr.test.ts`): a recusa da pergunta do VS Code, o erro e o `Push the branch first.` não deixam nada para perguntar na volta (nesses casos nenhum PR existe para a linha mostrar, então a tela não distingue); e duas Sub-tasks clicadas antes da volta são perguntadas as duas. No navegador da máquina o clique em `Create PR` tira o foco do VS Code, então a segunda marca só chega antes da volta se o navegador abrir sem tomar o foco.
- **O `gh repo view` num clone com mais de um remoto** (`origin` e `upstream`): se devolve o repo do `origin`, ou se o clique dá o aviso de erro do Create PR.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia, o que o canal de saída `Ticketree` mostra (View, Output) e uma captura da tela. Nos passos da parte 5, anote também o repo, se estava num Codespace, e o que a linha do PR mostrava antes e depois de voltar à janela.
