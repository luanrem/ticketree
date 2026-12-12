# Validação: 16 pr status

Validado pelo dono: não

## Preparar

A parte 1 usa o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. As partes 2 e 3 precisam de algo de fora dele: um Codespace com o pacote de teste instalado (jeito B), os seus repos de verdade, o `gh` instalado e o token que o ambiente entrega.

- **O que o exemplo tem:** os remotos dos repos do exemplo são pastas locais, não o GitHub. Por isso, no exemplo, toda linha de PR diz `no access`: o simulador e os testes mostram os outros estados com as saídas gravadas de `fixtures/gh`, e só as partes 2 e 3 mostram um PR de verdade. A captura `shots/pr-status.{dark,light}.png` (gerada por `pnpm shot`) mostra os quatro estados como devem aparecer.
- **O workspace de verdade (partes 2 e 3):** a pasta das Stories (`z-tickets`) com uma Story e três Sub-tasks, cada uma com um worktree:
  - **A**, de um repo que o token alcança, numa branch com um PR aberto seu, no próprio repo (não de um fork), com CI;
  - **B**, do mesmo repo ou de outro que o token alcança, numa branch sem PR;
  - **C**, de um repo privado que o token não alcança (o mesmo que deu `no access` na parte 6 de `docs/validation/09-sync.md`, se houver).

  O worktree é criado da Reference do repo, com os três comandos de "Start, branch existente" de `docs/reference/git-commands.md`, rodados da raiz do workspace:

  ```
  git -C {repo} remote set-branches --add origin {branch}
  git -C {repo} fetch origin {branch}
  git -C {repo} worktree add ../z-tickets/{Story}/{Sub-task}/{repo} {branch}
  ```

  Com `-C {repo}`, o caminho do worktree é relativo ao clone: por isso o `../`.
- **Terminal:** Terminal, New Terminal. Nos comandos, `A`, `B` e `C` são as pastas dos três worktrees; defina-as uma vez no terminal, a partir da raiz do workspace: `A=z-tickets/{Story}/{Sub-task A}/{repo}`, e o mesmo para `B` e `C`.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Temas:** a linha de PR tem cor. Comece em `Dark Modern` e troque para `Light Modern` só nos passos que pedem (File, Preferences, Theme, Color Theme, ou `Ctrl+K Ctrl+T`).
- **Quanto esperar:** a extensão pergunta ao `gh` uma Sub-task por vez, logo depois de ler as Stories, e cada pergunta leva até 30 segundos. Ao abrir a janela, as linhas de PR aparecem uma a uma, sem nada dizendo "carregando". Se uma linha não apareceu em um minuto, anote.

## Passos

### Parte 1: no workspace de exemplo, sem GitHub

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Abra o workspace de exemplo, clique no ícone do Ticketree e abra as Stories `100` e `200` na view `Stories`, se estiverem fechadas. Espere as linhas de PR aparecerem. | Dentro de `101 billing-api`, nesta ordem: `ACME-101-late-fee`, `PR  no access`, `Plan  0 of 4 done · next 01`, depois os arquivos. O mesmo `PR  no access`, entre a branch e o `Plan`, em `201 web-app` e em `202 shared-types`. O ícone da linha `PR` (o de pull request) na cor de erro, a mesma do rótulo de um repo `no access` na view `Reference`. `102 web-app  no worktree` não tem linha `PR`. |
| 2 | Passe o mouse sobre a linha `PR` de `101`. Depois clique nela. | O tooltip é uma linha só, a primeira do erro do `gh` (ou `gh is not installed`, se a máquina não tem `gh`, ou `gh failed`, se o `gh` falhou sem escrever nada). **Anote** o texto. Nenhum botão aparece na linha, e o clique não abre nada: nem navegador, nem aba. |
| 3 | Olhe o canal `Ticketree`. | Uma linha por Sub-task com worktree, como `{caminho do worktree de 101}: {o texto do passo 2}`, com o caminho completo. Nenhum aviso no canto da tela. |
| 4 | Abra `src/late-fee.ts` de `101` e olhe o item Arquivo, à esquerda da status bar. | `101 · billing-api` e os indicadores de `101`, sem nenhum pedaço `PR` no fim. |
| 5 | Troque o tema para `Light Modern` e olhe as linhas `PR`. Volte a `Dark Modern`. | Nos dois temas, o ícone de pull request na cor de erro, e `no access` em cinza, como as outras descrições. |

### Parte 2: com os seus repos de verdade (Codespace)

| # | Faça | Deve aparecer |
|---|---|---|
| 6 | No terminal: `(cd $A && GH_PROMPT_DISABLED=1 gh pr list --head "$(git branch --show-current)" --state all --limit 100 --json number,title,state,isDraft,url,isCrossRepository,statusCheckRollup)`. Abra `fixtures/gh/pr-list-acme-101.json` do repositório do Ticketree (no GitHub, se não o tiver aqui) e compare. | Uma lista JSON com o seu PR. Cada PR tem os mesmos campos do arquivo gravado, com os mesmos nomes e os mesmos tipos: `number`, `title`, `state` (`OPEN`), `isDraft`, `url`, `isCrossRepository` (`false`) e `statusCheckRollup`, uma lista com `__typename`, e `status` e `conclusion` (`CheckRun`) ou `state` (`StatusContext`). **Anote** qualquer campo a mais, a menos ou com outro formato, e cole a saída no relato, sem o token. |
| 7 | Abra o workspace de verdade, clique no ícone do Ticketree e abra a Story. Espere as linhas de PR. | Dentro da Sub-task A, entre a branch e o que vier depois: `PR #{n}  open · CI passing` (ou `CI failing`, `CI running`, conforme o CI do PR agora; com rascunho, `draft · …`). O número e o estado são os do PR no GitHub. O ícone de pull request na cor Certo (verde) quando aberto; o de rascunho sem cor. Dentro de B: `no PR`, com o ícone apagado (cinza) e nenhuma descrição. |
| 8 | Passe o mouse sobre a linha do PR de A. Passe também sobre `no PR` de B. | Em A: o tooltip é o título do PR, e o botão `Open` (o ícone de link externo) aparece no fim da linha. Em B: nenhum tooltip e nenhum botão. |
| 9 | Clique no botão `Open` da linha de A. Volte ao VS Code e clique na própria linha. | Cada acionamento abre uma vez, no navegador, a página do PR no GitHub (o mesmo endereço do `url` do passo 6). No Codespace pelo navegador, abre numa aba nova; se o VS Code perguntar antes de abrir um site, **anote** a pergunta. |
| 10 | Clique em `no PR` de B. | Nada abre. |
| 11 | Abra um arquivo do worktree de A e olhe o item Arquivo da status bar. Depois abra um de B. | Em A: o texto termina com ` · PR #{n} open` (ou `draft`), depois dos indicadores, se houver, sem o CI. Em B: sem pedaço `PR`. |
| 12 | Olhe a linha de PR de C. Passe o mouse sobre ela. Olhe o canal `Ticketree`. | `PR  no access`, com o ícone na cor de erro e nenhum botão. O tooltip é a primeira linha do erro do `gh` (ou `gh failed`, se o `gh` falhou sem escrever nada). No canal: `{caminho do worktree de C}: {a mesma linha}`. Nenhum aviso na tela. **Anote** o erro inteiro do `gh` nesse caso: no terminal, `(cd $C && GH_PROMPT_DISABLED=1 gh pr list --head "$(git branch --show-current)" --state all --json number)`, e cole a saída no relato, sem o token. Ela ainda não está gravada em `fixtures/gh`. |
| 13 | Troque o tema para `Light Modern` e olhe as três linhas de PR. Volte a `Dark Modern`. | Nos dois temas: A com o ícone verde (ou sem cor, se rascunho), B apagado, C na cor de erro, e as descrições em cinza, legíveis. |

### Parte 3: a linha muda sozinha (Codespace)

| # | Faça | Deve aparecer |
|---|---|---|
| 14 | No GitHub, mude o PR de A: de aberto para rascunho ("Convert to draft"), ou de rascunho para aberto ("Ready for review"). No VS Code, passe o mouse sobre a linha da Sub-task A e clique no botão `Sync this repo` (o ícone de setas em círculo). | Depois da busca do repo (o item da status bar volta a `fetched just now`), a linha passa a `PR #{n}  draft · …` (ou `open · …`), e o ícone muda junto. A barra de progresso da view some com a busca, sem esperar a linha. |
| 15 | No terminal, faça um commit em A e envie, de modo que o CI do PR rode de novo: `(cd $A && git commit --allow-empty -m "Run the checks again" && git push)`. Não clique em nada no VS Code. | Em até 5 minutos, sem Sync: a linha passa a `… · CI running`. Em até 5 minutos depois de o CI terminar no GitHub: `… · CI passing` ou `… · CI failing`, como lá. **Anote** quanto tempo levou cada mudança. |
| 16 | No terminal: `(cd $A && git switch -c ticketree-check-no-pr)`. Não clique em nada. | Logo, a linha `PR #{n}` sai de A, e a linha da branch mostra `ticketree-check-no-pr`. Quando o `gh` responde: `no PR`. O item Arquivo de um arquivo de A perde o pedaço `PR`. Se a linha só mudou quando a janela voltou a ter foco, **anote**. |
| 17 | No terminal: `(cd $A && git switch - && git branch -D ticketree-check-no-pr)`. Reverta o passo 14 no GitHub, se quiser. | A linha volta a `PR #{n}` com o estado e o CI do PR. |
| 18 | Só se você tem um repo com mais de um remoto (`git -C {repo} remote` lista dois ou mais): crie um worktree dele numa branch com PR, como no "Preparar", e olhe a linha de PR. Depois rode, no worktree, `gh repo set-default` e escolha o repo do PR. Clique no botão `Sync this repo` dessa Sub-task. | Antes: a linha pode dizer `PR  no access`, com o erro do `gh` pedindo um repo padrão no tooltip. Depois do `set-default` e do Sync: `PR #{n}` com o estado certo. **Anote** o que apareceu antes, mesmo que já tenha sido o PR. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Decisões de teste" da spec da feature (na issue dela) e de `docs/reference/manual-checks.md`:

- **O comando do `gh` contra o GitHub de verdade** (passo 6): os testes usam as saídas gravadas e um `gh` de mentira; o formato da lista, o `--state all` e o `isCrossRepository` nunca foram conferidos contra o GitHub (`docs/reference/git-commands.md`, marcado como não conferido).
- **O PR de um repo que o token alcança, com o estado e o CI certos** (passos 7, 8, 11 e 13).
- **O `no access` num repo que o token não alcança, e a mensagem de erro do `gh` nesse caso** (passo 12): os testes usam um texto montado no teste; a mensagem de verdade passa a ser gravada com o que você anotar.
- **O clique e o "Open" abrindo o navegador** (passos 9 e 10): os testes conferem o pedido `env.openExternal` com o endereço do PR.
- **A linha mudando depois de um Sync, de um push que muda o CI e de trocar a branch no terminal** (passos 14 a 17): os testes imitam o `gh`, o relógio de 5 minutos e a troca de branch.
- **Um repo com mais de um remoto** (passo 18): o `gh` pode pedir `gh repo set-default`; sem prompt, isso é uma falha e a linha diz `no access`.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também as linhas do canal `Ticketree` (View, Output) e a saída do comando do `gh` do passo 6 ou do 12, sem o token. Nos passos 15 e 16, anote se a linha mudou sozinha, quanto tempo levou, ou se só mudou depois de um Sync ou da volta do foco.
