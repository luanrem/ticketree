# Validação: 10 background refresh

Validado pelo dono: não

## Preparar

As partes 1 a 6 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 7 precisa de algo de fora dele: um Codespace com os seus repos de verdade e o token que o ambiente entrega, aberto por uma hora.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Nos dois casos os remotos ficam em `../remotes`, e os comandos abaixo valem sem mudar.
- **O que o exemplo tem:** seis Reference, todas na lista `ticketree.referenceRepos`. `legacy-reports` tem o remoto apontando para uma pasta que não existe: é o `no access`. `admin-tools` está na branch `ACME-104-audit-log`. `admin-tools`, `docs-site` e `legacy-reports` nunca foram buscados, por isso a extensão faz uma busca assim que a janela abre.
- **Temas:** a parte 6 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Quanto esperar:** a parte 4 leva 15 minutos de relógio de verdade, sem nenhum clique. Faça as partes 1 a 3 e deixe a janela aberta. A parte 7 leva uma hora.
- **Para refazer:** a parte 4 muda o remoto de `billing-api`. Para voltar ao começo, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).

## Passos

### Parte 1: ao abrir a janela (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Abra o workspace de exemplo pelo jeito A (**Ticketree on a fresh sandbox**) e olhe o canto direito da status bar nos primeiros segundos. | Em poucos segundos, `Syncing {i} of 6` com o ícone girando, e depois `fetched just now`. **Anote** se viu o `Syncing`: com remotos locais a busca pode acabar antes de dar para ver. Nenhuma barra de progresso no alto das views `Stories` e `Reference`, mesmo durante o `Syncing`. |
| 2 | Passe o mouse sobre `fetched just now`. | O tooltip `Sync all repos`. O item não tem cor de fundo nem de texto diferente dos outros itens da status bar. |
| 3 | Olhe o canto de baixo à direita da janela e o canal `Ticketree`. | Nenhum aviso no canto. No canal, uma linha: `…/legacy-reports: fatal: '…/remotes/missing.git' does not appear to be a git repository`. Nenhuma linha dos outros cinco repos. |
| 4 | Olhe a view `Reference`. | O resumo `4 up to date, 2 need action`. No alto, `admin-tools` com `on a Sub-task branch` e `legacy-reports` com `no access`. |

### Parte 2: o texto anda sozinho

| # | Faça | Deve aparecer |
|---|---|---|
| 5 | Sem clicar em nada, olhe o item por dois minutos. | `fetched just now` passa a `fetched 1 min ago` cerca de um minuto depois da busca do passo 1, e a `fetched 2 min ago` um minuto depois disso. Nenhum clique nem outro evento. |
| 6 | No terminal: `for r in admin-tools billing-api docs-site shared-types web-app; do git -C $r fetch -q --prune origin; done`. Olhe o item por um minuto. | Nenhuma saída no terminal. Em até um minuto o item volta a `fetched just now`: uma busca feita no terminal conta. `legacy-reports`, que não alcança o remoto, não entra na hora. |

### Parte 3: o clique no item

| # | Faça | Deve aparecer |
|---|---|---|
| 7 | Clique no item da status bar. | Nenhuma confirmação. O item vira `Syncing 1 of 6` e sobe até `Syncing 6 of 6`, com o ícone girando e sem tooltip. A barra de progresso nativa aparece no alto das views `Stories` e `Reference` (e em nenhuma outra) e some quando a rodada acaba. O item volta a `fetched just now`. **Anote** se viu a barra e o `Syncing`: com remotos locais a rodada pode acabar antes de dar para ver. |

### Parte 4: o ciclo automático, 15 minutos depois (tema `Dark Modern`)

Conte os 15 minutos a partir do clique do passo 7. Não clique no item, nem em nenhum botão `sync`, até o passo 12.

| # | Faça | Deve aparecer |
|---|---|---|
| 8 | No terminal: `git clone -q ../remotes/billing-api.git /tmp/ticketree-owner-push` e depois `cd /tmp/ticketree-owner-push`. | Nenhuma saída. |
| 9 | No mesmo terminal: `echo "a new note" > NOTES.md && git add NOTES.md && git -c user.name=Owner -c user.email=owner@example.test commit -qm "Add a note" && git push -q origin HEAD:main`. Depois volte à raiz do workspace de exemplo (`cd -` ou abra um terminal novo). | Nenhuma saída. Na view `Stories`, `101 billing-api` continua `↓3 ●2`: ninguém buscou ainda. |
| 10 | No terminal: `git -C z-tickets/ACME-200/ACME-202/shared-types rev-parse HEAD`. | Um commit. **Anote** o número: é o de antes do ciclo. Na view `Stories`, a descrição de `202 shared-types` é `⇣4 from remote`. |
| 11 | Olhe o item de vez em quando, até 15 minutos depois do passo 7. | O texto sobe de minuto em minuto, sem clique, até `fetched 14 min ago`. Aos 15 minutos o item vira `Syncing 1 of 6`, sobe até `Syncing 6 of 6` e volta a `fetched just now`. Nenhuma barra de progresso nas views, nenhuma confirmação, nenhum aviso no canto de baixo à direita. |
| 12 | Olhe a view `Stories`. | `101 billing-api` passa de `↓3 ●2` para `↓4 ●2`. `202 shared-types` continua `⇣4 from remote`. |
| 13 | No terminal: `git -C billing-api log --oneline -1` e `git -C z-tickets/ACME-100/ACME-101/billing-api status -sb`. | O primeiro mostra `Add a note`: a Reference de `billing-api` avançou. O segundo mostra `## ACME-101-late-fee...origin/ACME-101-late-fee`, com `A  src/late-fee.test.ts` e `M  src/late-fee.ts`: os dois arquivos staged, intactos. |
| 14 | No terminal: `git -C z-tickets/ACME-200/ACME-202/shared-types rev-parse HEAD` e `git -C admin-tools branch --show-current`. | O primeiro é o mesmo commit anotado no passo 10: a busca automática não troca o commit de um worktree. O segundo é `ACME-104-audit-log`: a Reference em alerta não foi tocada. |

### Parte 5: reabrir a janela

| # | Faça | Deve aparecer |
|---|---|---|
| 15 | Recarregue a janela: `Ctrl+Shift+P`, `Developer: Reload Window`. | Depois de abrir, o item mostra `fetched {n} min ago` com o mesmo `n` de antes (a hora vem do próprio repo), e não `not fetched yet`. Se o `n` for de 15 ou mais, o item vai a `Syncing` logo ao abrir, e isso é esperado. |

### Parte 6: tema claro

| # | Faça | Deve aparecer |
|---|---|---|
| 16 | Troque para `Light Modern` e olhe o item. | O mesmo texto, legível sobre o fundo claro, sem cor própria. |

### Parte 7: uma hora no Codespace, com os seus repos de verdade

Esta parte precisa de algo de fora do exemplo: um Codespace com os repos de verdade clonados na pasta do workspace, listados em `ticketree.referenceRepos`, o token que o ambiente entrega ao git, e uma sessão do Claude Code trabalhando num worktree. Não use o exemplo aqui.

| # | Faça | Deve aparecer |
|---|---|---|
| 17 | No Codespace, instale o pacote de teste (jeito B) e abra o workspace com os seus repos. Deixe uma sessão do Claude Code editando arquivos num worktree de uma Sub-task. No terminal desse worktree: `git status -sb` e `git rev-parse HEAD`. | O item da status bar mostra `fetched {n} min ago` ou faz uma busca ao abrir. **Anote** o estado e o commit do worktree: são os de antes. |
| 18 | Ligue um cronômetro e deixe a janela aberta por uma hora, sem clicar no item nem em nenhum botão `sync`. Olhe o item a cada 15 minutos. | A cada 15 minutos o item vira `Syncing {i} of {n}` e volta a `fetched just now`. Nenhuma barra de progresso nas views, nenhum aviso no canto de baixo à direita e **nenhum** pedido de senha, de login ou de usuário em nenhum lugar. **Anote** quantos ciclos viu (cerca de quatro em uma hora) e quanto durou cada um. |
| 19 | Num dos ciclos do passo 18, olhe o item sem desviar o olhar quando ele chegar a `Syncing {n} of {n}` (o último repo), até o ciclo acabar. | O item vai de `Syncing {n} of {n}` direto para `fetched just now`, sem mostrar no meio o texto de antes do ciclo (`fetched 14 min ago`). **Anote** se viu o texto de antes, mesmo que por um instante: com repos de verdade a leitura do fim do ciclo leva um instante, e é nele que o texto de antes apareceria. Se perdeu o momento, olhe o ciclo seguinte; passada a hora do passo 18, um clique no item também serve, porque a rodada de um clique termina do mesmo jeito. |
| 20 | Olhe a view `Reference` e o canal `Ticketree`. | **Anote** quais repos viraram `no access` e a primeira linha do erro de cada um no canal. Os repos que o token alcança estão em dia. Nenhum aviso de erro para os que falharam, e o item continua sem mostrar erro. |
| 21 | Volte ao terminal do worktree da sessão: `git status -sb` e `git rev-parse HEAD`. Olhe a sessão do Claude Code. | O mesmo commit do passo 17, e as alterações do estado do passo 17 intactas (mais as que a sessão fez). Nenhum erro de `index.lock` na sessão, e nenhum comando de git dela recusado nem interrompido durante os ciclos. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/10-background-refresh.md` e de `docs/reference/manual-checks.md`:

- **Os ciclos rodando sozinhos por uma hora, com a janela aberta** (passos 11 e 18): os testes usam um relógio imitado e não esperam 15 minutos de verdade.
- **O token do ambiente aguentando** (passos 18 e 20): ciclo após ciclo, sem pedir senha nem login, e quais repos ele alcança.
- **Nenhuma sessão do Claude Code atrapalhada** (passos 14 e 21): nenhum arquivo, branch nem commit de worktree muda, e nenhum comando de git da sessão esbarra no `index.lock`. Os agentes não têm o CLI do Claude Code com conta.
- **O item Busca na status bar de verdade** (passos 1, 2, 5, 7 e 16): do lado direito, sem cor, o tooltip `Sync all repos`, o texto mudando de minuto em minuto, nos dois temas, contra a captura `status-bar-fetched`.
- **O fim do ciclo no item, com repos de verdade** (passo 19): o item vai de `Syncing {n} of {n}` direto para `fetched just now`, sem o texto de antes no meio. O teste prova a ordem com uma leitura que o teste segura; o instante que a leitura leva de verdade só se vê com repos de verdade.
- **A barra de progresso nativa** (passos 1, 7 e 11): só a rodada de um clique mostra a barra nas views. O teste só prova que a extensão a pede, ou não pede.
- **O item depois de recarregar a janela** (passo 15).

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar, e junte uma captura da tela. Para um erro de busca, junte também as linhas do canal `Ticketree` e a saída de `git -C {repo} fetch --prune origin` rodado no terminal. Cole tudo na issue da feature.
