# Validação: 13 sync and pull corrections

Validado pelo dono: não

## Preparar

Esta feature não muda a tela: nenhuma captura do simulador mudou, e um tema basta. O que sobra para o dono são três conferências que os agentes não conseguem fazer, cada uma numa máquina.

- **Parte 1 (passos 1 e 2)** precisa do Mac do dono, com Node 24 e pnpm, e do repositório `ticketree` clonado nele. Roda depois de os pull requests da feature entrarem na `main`.
- **Parte 2 (passo 3)** precisa de um terminal do Codespace do dono, dentro de um dos repos de verdade.
- **Parte 3 (passos 4 a 13)** usa o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. Abra por Terminal, New Terminal, na raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Nos comandos, `W` é o worktree de `ACME-202`; defina-o uma vez no terminal: `W=z-tickets/ACME-200/ACME-202/shared-types`. O canal de saída fica em View, Output, e a escolha `Ticketree` na lista do canto. A parte 3 liga uma configuração no clone de exemplo e a desliga no fim (passo 13); para refazer, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).

## Passos

### Parte 1: `pnpm test` no Mac

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | No Mac, na raiz do repositório, na `main` atualizada: `git pull` e depois `pnpm install`. | Nenhum erro. |
| 2 | Rode a suíte 10 vezes seguidas, guardando a saída de cada uma: `for i in $(seq 10); do pnpm test > /tmp/ticketree-test-$i.log 2>&1; echo "execução $i: saída $?"; done` | Dez linhas, de `execução 1: saída 0` a `execução 10: saída 0`. Se alguma sair com outro número: `tail -40 /tmp/ticketree-test-{i}.log` e veja se o erro é `ENOTEMPTY` ao apagar a pasta do sandbox. |

### Parte 2: o `merge.autoStash` do Codespace

| # | Faça | Deve aparecer |
|---|---|---|
| 3 | No terminal do Codespace, dentro de um repo de verdade: `git config --get merge.autoStash` | `true`, `false`, ou nenhuma saída (a configuração não existe). **Anote** qual dos três. |

### Parte 3: o Pull recusa com o `merge.autoStash` ligado

Com a configuração ligada e sem a correção, o Pull de `ACME-202` avançava a branch, guardava a sua alteração e a reaplicava, e deixava `docs/filters.md` com `<<<<<<< Updated upstream` e um `stash@{0}: autostash` sobrando. Aqui o Pull deve recusar e não mudar nada.

| # | Faça | Deve aparecer |
|---|---|---|
| 4 | No terminal: `git -C $W config merge.autoStash true` e depois `git -C $W config --get merge.autoStash`. | `true`. A configuração fica no clone de `shared-types` do exemplo, e não na sua. |
| 5 | Clique no ícone do Ticketree na activity bar e abra as Stories `100` e `200` na view `Stories`. | `202 shared-types` com `⇣4 from remote`, o rótulo em amarelo (a cor de Atenção) e o botão `Pull` ao passar o mouse. |
| 6 | No terminal: `git -C $W rev-parse HEAD` e **anote** o commit. Depois: `mkdir -p $W/docs && printf 'mine\n' > $W/docs/filters.md && git -C $W add docs/filters.md`. | Em cerca de 1 segundo, sem clicar em nada: a descrição de `202` passa a `⇣4 from remote ●1`, e aparece a linha filha `docs/filters.md`. |
| 7 | Passe o mouse sobre `202 shared-types` e clique no botão `repo-pull` ("Pull"). | Nenhuma janela de confirmação. Um aviso de erro no canto de baixo à direita: `Pull failed in shared-types (202). error: Your local changes to the following files would be overwritten by merge:`, com um só botão, `Show output`. |
| 8 | Olhe a linha de `202`. | `⇣4 from remote ●1`, o ícone `repo` e os dois botões, como antes do clique. Nenhuma linha ficou em `pulling…`. |
| 9 | Clique em `Show output` no aviso. | O canal `Ticketree` abre. Perto do fim: a linha `{caminho do worktree}: error: Your local changes to the following files would be overwritten by merge:` e, embaixo, o erro inteiro, uma linha por linha: `error: Your local changes to the following files would be overwritten by merge:`, `	docs/filters.md`, `Please commit your changes or stash them before you merge.` e `Aborting`. |
| 10 | No terminal: `git -C $W rev-parse HEAD`. | O mesmo commit do passo 6: a branch não andou. |
| 11 | No terminal: `cat $W/docs/filters.md` e `grep -c '<<<<<<<' $W/docs/filters.md`. | `mine` e `0`: o arquivo está como você o deixou, sem marcas de conflito. |
| 12 | No terminal: `git -C $W stash list` e `git -C $W status -sb`. | O `stash list` não escreve nada. O `status` mostra `## ACME-202-filter-types...origin/ACME-202-filter-types [behind 4]` e `A  docs/filters.md`: o stage está como estava. |
| 13 | Para desfazer: `git -C $W reset -q docs/filters.md && rm -r $W/docs && git -C $W config --unset merge.autoStash`. Depois: `git -C $W config --get merge.autoStash; echo $?` | Em cerca de 1 segundo a descrição de `202` volta a `⇣4 from remote` e a linha `docs/filters.md` some. O comando do fim escreve só `1`: a configuração não existe mais. |

## Só dá para conferir aqui

O que os testes e o simulador não provam. Tirado de "Só o dono testa à mão" de `docs/features/13-sync-and-pull-corrections.md` e de `docs/reference/manual-checks.md`:

- **`pnpm test` no Mac** (passos 1 e 2): a falha era do Mac do dono, com `ENOTEMPTY` na limpeza de um teste, em duas de três execuções. Os agentes não têm Mac, e a verificação do GitHub não roda em macOS. Os testes que ligam a extensão num sandbox agora a desligam e esperam o trabalho dela antes de apagar a pasta; só as 10 execuções seguidas mostram que a falha acabou.
- **O `merge.autoStash` do Codespace** (passo 3): diz se a configuração que fazia o Pull deixar marcas de conflito está ligada onde o dono trabalha.
- **O aviso do Pull com o `merge.autoStash` ligado, no VS Code de verdade** (passos 4 a 13): os testes do adaptador provam a recusa contra o git de verdade, no sandbox; aqui se vê o aviso, o canal de saída e o worktree intacto num VS Code.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, e uma captura da tela. Nos passos 1 e 2, cole a saída de `node --version`, `pnpm --version` e `git --version` e as últimas 40 linhas do log da execução que falhou. Nos passos 6 a 12, cole também a saída de `git -C $W status --short --branch`, de `git -C $W stash list` e as linhas do canal `Ticketree` (View, Output).
