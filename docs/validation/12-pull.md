# Validação: 12 pull

Validado pelo dono: não

## Preparar

As partes 1 a 5 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 6 precisa de algo de fora dele: dois Codespaces com o mesmo repo de verdade, entre outros um clone feito com `--filter=blob:none`.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Os remotos ficam em `../remotes`, e os comandos abaixo valem sem mudar. Nos comandos, `W` é o worktree de `ACME-202`; defina-o uma vez no terminal: `W=z-tickets/ACME-200/ACME-202/shared-types`.
- **O que o exemplo tem:** `ACME-202` (`shared-types`) está 4 commits atrás da própria branch no remoto, `ACME-202-filter-types`: `202 shared-types ⇣4 from remote`. Os 4 commits criam `docs/filters.md`. `ACME-101` (`billing-api`) e `ACME-201` (`web-app`) não têm `⇣`, e `ACME-102` não tem worktree.
- **Ordem:** as partes 2 a 4 mudam o worktree de `ACME-202`, e a parte 4 o leva ao remoto, o que não se desfaz. Faça-as nesta ordem. Para refazer, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).
- **Temas:** a parte 5 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.

## Passos

### Parte 1: o botão (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e abra as Stories `100` e `200` na view `Stories`. | `202 shared-types` com `⇣4 from remote`, o rótulo em amarelo (a cor de Atenção) e o ícone `repo`. |
| 2 | Passe o mouse sobre `202 shared-types`. | Dois botões, nesta ordem: `repo-pull` (tooltip `Pull`) e `sync` (tooltip `Sync this repo`). |
| 3 | Passe o mouse sobre `201 web-app` e `101 billing-api`, uma de cada vez. | Só o botão `sync` ("Sync this repo"). Nenhum `Pull`: não têm `⇣`. |
| 4 | Passe o mouse sobre `102 web-app`, que não tem worktree. | Nenhum botão. |
| 5 | Abra a paleta (`Ctrl+Shift+P`) e digite `Pull`. | Nenhuma entrada `Pull` do Ticketree. As do Git do VS Code, se houver, não contam. Feche a paleta com `Esc`. |
| 6 | Passe o mouse sobre `202 shared-types` e clique no botão `sync` ("Sync this repo"). Espere a linha voltar ao normal. | A linha continua `⇣4 from remote`, e os dois botões continuam: o Sync não faz o Pull. |

### Parte 2: o Pull recusa quando um arquivo seu está no caminho (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 7 | No terminal: `git -C $W rev-parse HEAD` e **anote** o commit. Depois: `mkdir -p $W/docs && printf 'mine\n' > $W/docs/filters.md`. | Em cerca de 1 segundo, sem clicar em nada: a descrição de `202` passa a `⇣4 from remote ●1`, e aparece a linha filha `docs/filters.md`, com o botão `Open diff`. |
| 8 | Passe o mouse sobre `202 shared-types` e clique no botão `repo-pull` ("Pull"). | Nenhuma janela de confirmação. Um aviso de erro no canto de baixo à direita: `Pull failed in shared-types (202). error: The following untracked working tree files would be overwritten by merge:`, com um só botão, `Show output`. |
| 9 | Olhe a linha de `202`. | `⇣4 from remote ●1`, o ícone `repo` e os dois botões, como antes do clique. Nenhuma linha ficou em `pulling…`. |
| 10 | Clique em `Show output` no aviso. | O canal `Ticketree` abre. Perto do fim: a linha `{caminho do worktree}: error: The following untracked working tree files would be overwritten by merge:` e, embaixo, o erro inteiro, uma linha por linha: `error: The following untracked working tree files would be overwritten by merge:`, `	docs/filters.md`, `Please move or remove them before you merge.` e `Aborting`. Nenhuma linha começa por `hint:`. |
| 11 | No terminal: `git -C $W rev-parse HEAD` e `cat $W/docs/filters.md`. | O mesmo commit do passo 7, e `mine`: nada mudou no worktree. |
| 12 | No terminal: `rm -r $W/docs`. | Em cerca de 1 segundo: a descrição de `202` volta a `⇣4 from remote`, e a linha `docs/filters.md` some. |

### Parte 3: o Pull recusa quando a branch tem um commit que o remoto não tem (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 13 | No terminal: `git -C $W -c user.name=Ana -c user.email=ana@example.com commit -q --allow-empty -m "Local work"`. | Em cerca de 1 segundo: `202 shared-types` com `⇣4 from remote ↑1`. Os dois botões continuam: o Pull aparece também com a branch divergente. |
| 14 | Clique no botão `repo-pull` ("Pull") de `202`. | Nenhuma confirmação. O aviso de erro `Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.`, só com `Show output`. Nenhuma oferta de merge nem de rebase. |
| 15 | Clique em `Show output`. | No fim do canal `Ticketree`: `{caminho do worktree}: fatal: Not possible to fast-forward, aborting.` e, embaixo, só `fatal: Not possible to fast-forward, aborting.`: as linhas `hint:` não aparecem. |
| 16 | No terminal: `git -C $W status -sb` e `git -C $W log --oneline -1`. | `## ACME-202-filter-types...origin/ACME-202-filter-types [ahead 1, behind 4]`, sem arquivo alterado, e o commit `Local work`: nenhum merge nem rebase em andamento. |
| 17 | No terminal: `git -C $W reset -q --hard HEAD~1`. | Em cerca de 1 segundo: `⇣4 from remote` de novo, sem `↑1`. É o estado de partida da parte 4. |

### Parte 4: o Pull que dá certo, devagar para dar para ver (tema `Dark Modern`)

Um hook `post-merge` que demora 15 segundos deixa o Pull rodando tempo bastante para olhar. O hook é do clone `shared-types`, que o worktree divide; o passo 26 o tira.

| # | Faça | Deve aparecer |
|---|---|---|
| 18 | No terminal: `HOOK=$(git -C $W rev-parse --git-path hooks/post-merge) && printf '#!/bin/sh\nsleep 15\n' > $HOOK && chmod +x $HOOK`. Depois: `echo "// draft" >> $W/src/filters.ts`. | Em cerca de 1 segundo: `202 shared-types` com `⇣4 from remote ●1`, e a linha filha `src/filters.ts`. O arquivo não está entre os que os 4 commits tocam. |
| 19 | Abra `z-tickets/ACME-200/ACME-202/shared-types/src/filters.ts` e olhe a status bar, do lado esquerdo. | `202 · shared-types · ⇣4 from remote ●1`, com o círculo cheio, na cor da Story `200` (roxo). |
| 20 | Passe o mouse sobre `202 shared-types` e clique no botão `repo-pull` ("Pull"). Olhe a linha logo depois. | Nenhuma confirmação. Em seguida: o ícone da linha vira um círculo girando (`loading~spin`) e a descrição vira `pulling…`. O rótulo continua `202 shared-types`, em amarelo. |
| 21 | Ainda durante os 15 segundos, passe o mouse sobre a linha de `202`. | Nenhum botão: nem `Pull`, nem `Sync this repo`. Na linha `201 web-app`, o `Sync this repo` continua. |
| 22 | Ainda durante os 15 segundos, olhe a status bar e clique no botão `sync` do título da view `Stories` ("Sync all repos"). | A status bar continua com `202 · shared-types · ⇣4 from remote ●1`. A linha de `202` continua em `pulling…`, com o ícone girando, mesmo depois de o Sync reler os worktrees. Se a linha voltou ao ícone `repo` antes do fim do hook, **anote** o instante. |
| 23 | Espere o Pull acabar (cerca de 15 segundos depois do clique). | A linha de `202` passa de uma vez de `pulling…` e `⇣4 from remote ●1` para o ícone `repo` e `●1`: nunca o ícone `repo` com o `⇣4` de antes. O rótulo deixa de ser amarelo. O botão `Pull` some, e fica só o `sync`. A status bar passa a `202 · shared-types · ●1`, junto com a linha. Nenhum aviso aparece, nem de informação. |
| 24 | No terminal: `git -C $W status -sb`, `git -C $W rev-parse HEAD origin/ACME-202-filter-types` e `git -C $W log --merges --oneline -1 | wc -l`. | `## ACME-202-filter-types...origin/ACME-202-filter-types` com ` M src/filters.ts`; os dois commits iguais; e `0`: nenhum commit de merge. |
| 25 | No terminal: `tail -3 $W/docs/filters.md` e `tail -1 $W/src/filters.ts`. | A lista `- filter` do arquivo que os 4 commits criaram, e `// draft` no fim de `src/filters.ts`: a alteração sua ficou intacta. |
| 26 | No terminal, tire o hook: `rm $HOOK`. | Nenhuma saída. |

### Parte 5: tema claro

| # | Faça | Deve aparecer |
|---|---|---|
| 27 | Para ver a linha em `pulling…` no tema claro, refaça o estado de partida num exemplo novo (**Ticketree on a fresh sandbox**), passos 18 e 20, e troque para `Light Modern` durante os 15 segundos. | A linha de `202` com o círculo girando e `pulling…`, legíveis sobre o fundo claro; o rótulo em amarelo escuro; nenhum botão. |
| 28 | Compare com as capturas do simulador: `shots/pull-available.dark.png`, `shots/pull-available.light.png`, `shots/pull-running.dark.png` e `shots/pull-running.light.png`, que o `pnpm shot` grava (ou os cenários `Pull available` e `Pull running` na página do simulador). | Nas de `pull-available`, o mouse sobre `202 shared-types ⇣4 from remote` mostra os botões `Pull` e `Sync this repo`. Nas de `pull-running`, a linha de `202` tem `pulling…`, o círculo girando (parado na captura) e nenhum botão. As cores do VS Code de verdade podem diferir um pouco das da captura. **Anote** a diferença, se houver. |
| 29 | Volte para `Dark Modern`. | Tudo como na parte 4. |

### Parte 6: os seus repos de verdade, nos Codespaces

Esta parte precisa de algo de fora do exemplo: dois Codespaces com os repos de verdade clonados, o token que o ambiente entrega ao git e, entre os repos, um clone feito com `git clone --filter=blob:none`. Não use o exemplo aqui.

| # | Faça | Deve aparecer |
|---|---|---|
| 30 | Nos dois Codespaces, instale o pacote de teste (jeito B). Em um deles (o **A**), crie ou abra o worktree de uma Sub-task num repo de verdade, comite o trabalho e envie a branch com `git push`. Se a branch já existir no remoto, envie um commit a mais. | O envio dá certo. |
| 31 | No outro Codespace (o **B**), que tem o worktree da mesma Sub-task, rode o Sync (botão `sync` da linha, "Sync this repo"). | A linha da Sub-task passa a mostrar `⇣{n} from remote`, com `n` igual ao número de commits que o A enviou, e o botão `repo-pull` ("Pull") aparece. **Anote** o repo e o `n`. |
| 32 | No B, clique no botão `repo-pull` ("Pull") da linha. | A linha passa por `pulling…` e volta ao ícone `repo`, sem `⇣`. Nenhum aviso. `git -C {worktree} rev-parse HEAD origin/{branch}` mostra o mesmo commit: o Pull alcançou o remoto. |
| 33 | Num worktree de um repo clonado com `--filter=blob:none`, repita os passos 30 a 32, com os commits do A mudando arquivos que o B ainda não tem. | O Pull baixa o que precisa e termina, ou falha com o aviso `Pull failed in {repo} ({shortKey}). {primeira linha}` e a linha no canal `Ticketree`. Em nenhum caso para pedindo senha ou login, nem em janela, nem no alto da tela, nem no terminal. **Anote** o tempo do Pull, se baixou arquivos, e a linha do canal quando falhou. |
| 34 | No B, com o worktree de uma Sub-task limpa e sem `⇣`, olhe a linha. | Nenhum botão `Pull`. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/12-pull.md` e de `docs/reference/manual-checks.md`:

- **Enviar commits de um Codespace, abrir o outro, rodar o Sync, e ver o `⇣` e o Pull alcançarem o remoto** (passos 30 a 32): os testes usam um remoto que é uma pasta local.
- **O Pull num clone com `--filter=blob:none`** (passo 33): baixar o que falta precisa de rede e de credencial. O Pull roda com `GIT_TERMINAL_PROMPT=0` e sem tempo limite; que o git de um clone de verdade falhe sem pedir senha, só aqui se vê.
- **A linha em `pulling…` no VS Code de verdade** (passos 20 a 23 e 27): o círculo girando, a linha sem botões e a volta ao ícone `repo` junto com o `⇣` que some; a captura do simulador o congela e usa as cores do `DESIGN.md`, não as do VS Code.
- **O item Arquivo da status bar mudando junto com a linha** (passos 19, 22 e 23).

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também a saída de `git status --short --branch` do worktree e as linhas do canal `Ticketree` (View, Output). Nos passos 7, 12, 13, 17 e 18, anote se a linha mudou sozinha ou só quando a janela voltou a ter foco. No passo 22, anote o instante em que a linha saiu de `pulling…`, se saiu antes do fim do hook.
