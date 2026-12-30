# Validação: 33 own github login

Validado pelo dono: não

## Preparar

As partes 1 e 2 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 3 precisa de algo de fora dele: um Codespace com o pacote de teste instalado (jeito B), o login feito no `gh` (`gh auth status` diz que está logado) e um token no ambiente que alcança só um repo, de modo que o outro repo apareça com `no access`.

- **O que o exemplo tem:** `legacy-reports` tem o remoto apontando para uma pasta que não existe, por isso a busca dele falha com qualquer credencial. É o que as partes 1 e 2 usam: elas não provam que o login do `gh` alcança um repo, só dizem com qual credencial a busca que falhou rodou. Quem prova o acesso é a parte 3.
- **A configuração:** abra as configurações (`Ctrl+,`) e pesquise `ticketree.useOwnGitHubLogin`. Ela vem desligada. Vale só nas configurações do usuário e nas do Codespace; a do workspace é ignorada.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **O Diagnose:** na view `Reference`, o botão `question` (tooltip `Diagnose`) da linha `legacy-reports` escreve o bloco do repo no fim do canal. Cada clique escreve o bloco de novo, e o canal só cresce: olhe sempre o último bloco.
- **Ordem:** a parte 2 liga e desliga a configuração. Termine com ela desligada, como estava.
- **Para refazer:** use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo.

## Passos

### Parte 1: a configuração desligada

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Abra o workspace de exemplo, clique no ícone do Ticketree na activity bar e espere a busca da abertura terminar (o item da status bar sai de `Syncing {i} of 6`). Nas configurações, confira `ticketree.useOwnGitHubLogin`. | A configuração desligada, com a descrição `Use your own gh login for Ticketree's git and gh calls instead of the environment token. Sessions keep the environment token.` Na view `Reference`, `legacy-reports` com `no access`. |
| 2 | Clique no botão `Diagnose` de `legacy-reports` e olhe o fim do canal `Ticketree`. | Nove linhas: `Diagnose legacy-reports`, `Folder: …/workspace/legacy-reports`, `Command: git fetch --prune origin`, `Credentials: environment token`, e depois o erro inteiro do git, como no passo 21 de `docs/validation/09-sync.md`. A linha `Credentials` vem logo depois de `Command`. Nenhum usuário, senha, token nem nome de conta. |

### Parte 2: ligar a configuração e o Diagnose

| # | Faça | Deve aparecer |
|---|---|---|
| 3 | Ligue `ticketree.useOwnGitHubLogin` nas configurações do usuário. **Não** clique em Sync. Clique em `Diagnose` de `legacy-reports` de novo. | Nenhum aviso. O bloco novo no fim do canal ainda diz `Credentials: environment token`: o Diagnose conta a credencial da busca que falhou, e nenhuma busca rodou desde que a configuração mudou. |
| 4 | Clique no botão `sync` do título da view `Stories` ("Sync all repos"). Espere a busca terminar e clique em `Diagnose` de `legacy-reports`. | O bloco novo diz `Credentials: your gh login`, e o resto é igual ao do passo 2: a mesma pasta, o mesmo comando e o mesmo erro. `legacy-reports` continua com `no access`: o login do `gh` não conserta um remoto que não existe. Nenhuma caixa de senha ou de token se abriu, e nenhum aviso apareceu. |
| 5 | Desligue a configuração. **Não** clique em Sync. Clique em `Diagnose` de novo. | O bloco ainda diz `Credentials: your gh login`: a busca que falhou rodou com o login, e a configuração desligada depois não muda isso. |
| 6 | Clique em `Sync all repos`, espere a busca terminar e clique em `Diagnose`. | O bloco volta a dizer `Credentials: environment token`. |
| 7 | Procure no canal `Ticketree` inteiro, e nas configurações do workspace (`.vscode/settings.json`), qualquer texto parecido com um token (`ghp_`, `ghs_`, `github_pat_`) e o seu nome de usuário do GitHub. | Nada: as linhas do canal têm só caminhos e erros do git, e a configuração `ticketree.useOwnGitHubLogin` não aparece no `.vscode/settings.json`. |

### Parte 3: o login do `gh` num repo que o token não alcança

Esta parte precisa de algo de fora do exemplo: um Codespace com os seus repos de verdade, o login feito no `gh` e um token do ambiente que alcança só um deles. Monte o workspace com os dois repos como Reference e com uma Sub-task de cada (e mais uma Sub-task de `Y` sem worktree, para o Start), como na parte 2 de `docs/validation/16-pr-status.md`. Chame de `X` o repo que o token alcança e de `Y` o que ele não alcança. A configuração começa desligada.

| # | Faça | Deve aparecer |
|---|---|---|
| 8 | Clique em `Sync all repos` e olhe a view `Reference`. Clique em `Diagnose` de `Y`. | `Y` com `no access`, e `X` em dia. O bloco de `Y` diz `Credentials: environment token`, com o erro do GitHub para um repo que o token não alcança. **Anote** a primeira linha do erro. |
| 9 | Ligue `ticketree.useOwnGitHubLogin` na aba User das configurações. Confira se ela vale na janela do Codespace: clique em `Sync all repos`. | `Y` ganha dados: sai de `no access`, e as Sub-tasks dele voltam a mostrar os indicadores e a linha `PR`. Se `Y` continuou com `no access`, ligue a configuração na aba do Codespace e **anote** qual das duas abas bastou. |
| 10 | Olhe a linha `PR` de uma Sub-task de `Y`, e no terminal: `git -C {Reference de Y} log --oneline -1 origin/HEAD`. | A linha mostra o estado do PR (ou `no PR`), e não `no access`. O `git` buscou de verdade com o login: o commit de `origin/HEAD` é o do remoto. Nenhuma caixa de senha, no VS Code ou no terminal. |
| 11 | Ainda ligada, clique no `play` de uma Sub-task de `Y` sem worktree e escolha `Y`. | O passo da branch, ocupado, com `Looking for branches of {chave} on the remote…`, e depois a caixa do nome, ou a lista das branches do remoto que têm a chave. **Sem** `· no access: cannot check the remote` no fim do texto: a procura no remoto alcançou `Y` com o login. Nenhuma caixa de senha, no VS Code ou no terminal. |
| 12 | Aperte Enter na caixa (ou escolha a branch do remoto), espere a linha girar e olhe a linha da Sub-task. Depois: `git -C {pasta do worktree novo} status -sb`. | A linha vira a do worktree, sem aviso, e o `git status -sb` mostra a branch. **Anote** se pediu credencial (não deve pedir). Desfaça à mão como no passo 43 de `docs/validation/20-start-subtask.md`, para a Sub-task voltar a `no worktree`. |
| 13 | Ainda ligada, clique em `Push` de uma Sub-task de `Y` que tem commit para enviar. | A mesma confirmação de sempre, `Push {branch} to origin?`, sem texto novo, e depois do `Push` a branch chega ao GitHub, com o login do usuário. |
| 14 | Ainda ligada, clique em `Create PR` de uma Sub-task de `Y` cuja branch já foi enviada (a do passo 13) e que está em `no PR`. Aceite o site, se o VS Code perguntar, crie o PR na página e volte à janela do VS Code. **Não clique em Sync.** | O navegador abre `{endereço do repo}/compare/{branch}?expand=1`. Ao voltar, a linha `PR` passa de `no PR` a `PR #{n}`, o que só acontece se o `gh` perguntou com o login: com o token, `Y` estaria em `no access`. Nenhuma caixa de senha ou de token. |
| 15 | Desligue a configuração e clique em `Sync all repos`. | `Y` volta a `no access`, e o `Diagnose` dele diz `Credentials: environment token`. |
| 16 | No `.vscode/settings.json` do workspace, ponha `"ticketree.useOwnGitHubLogin": true`, com a configuração desligada nas configurações do usuário. Clique em `Sync all repos`. | Nada liga: `Y` continua `no access`, e o `Diagnose` dele diz `Credentials: environment token`. Desfaça a mudança no arquivo. |
| 17 | Abra um terminal de uma sessão do Claude, ou, se a extensão ainda não abre sessão, um terminal aberto à mão, com a configuração ligada. Rode `[ -n "$GH_TOKEN$GITHUB_TOKEN" ] && echo set || echo empty`, que não mostra o valor. | `set`: o terminal mantém o token do ambiente, intacto. De dentro dele, `gh repo view {Y}` continua sem alcançar `Y`. |
| 18 | Saia do `gh` (`gh auth logout`), ligue a configuração e clique em `Sync all repos`. Passe o mouse sobre a linha `PR` de uma Sub-task de `Y` e clique em `Diagnose` de `Y`. | `no access` na linha. O tooltip da linha `PR` é a primeira linha do erro do `gh` (algo como `You are not logged into any GitHub hosts`), e o `Diagnose` diz `Credentials: your gh login`. Nenhuma caixa de senha ou de token se abre. Faça `gh auth login` de novo depois. |

## Só dá para conferir aqui

O que o simulador e os testes não provam, de "Só o dono testa à mão" de `docs/features/33-own-github-login.md` e de `docs/reference/manual-checks.md`:

- **O login de verdade e o que o GitHub devolve** (passos 8 a 14 e 18): os testes usam um `gh` e um `git` de mentira. Só aqui se vê um repo que o token não alcança passar a ter dados com o login do `gh`, e o `git fetch` trocar de credencial, e não só o `gh`.
- **A aba onde a configuração vale** (passo 9): a configuração tem o escopo `machine`. Se a aba User não valer no Codespace, **anote** qual aba valeu.
- **O Start, o Push e o Create PR com o login** (passos 11 a 14): a procura no remoto e o worktree novo sem pedir credencial, a branch chegando ao GitHub com o login do usuário, e a linha `PR` achando o PR criado.
- **A sessão com o token limitado** (passo 17): o terminal da sessão mantém o token do ambiente.
- **O Diagnose** (passos 2 a 6, 8, 15, 16 e 18) em tela de verdade: o canal abrindo no `Ticketree`. A linha `Credentials` é provada por teste do núcleo e da camada fina.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia, o que o canal de saída `Ticketree` mostra (View, Output, sem o token, se aparecer algum) e uma captura da tela. Nos passos da parte 3, anote também se estava num Codespace, em qual aba a configuração valeu, e a primeira linha do erro que o tooltip da linha `PR` mostrou.
