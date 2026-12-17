# Validação: 11 conflict preview

Validado pelo dono: não

## Preparar

As partes 1 a 5 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 6 precisa de algo de fora dele: um Codespace com os seus repos de verdade, entre eles um clone feito com `--filter=blob:none`.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Os remotos ficam em `../remotes`, e os comandos abaixo valem sem mudar. O terminal das partes 2 a 4 é o **integrado do VS Code**.
- **O que o exemplo tem:** `ACME-101` (`billing-api`) está 3 commits atrás da `main`, com 2 arquivos staged, e não conflita com a `main` depois de comitada. `ACME-201` (`web-app`) está 5 commits atrás, com 2 commits que o remoto não tem, e conflita com a `main` em `src/invoices/filters.tsx` e `src/invoices/list.tsx`. `ACME-202` (`shared-types`) não está atrás da `main`.
- **Se a busca da abertura não rodar:** se `legacy-reports` não aparecer com `no access` em até um minuto depois de abrir a janela, clique em `Sync all repos` na view `Stories`. Isso acontece quando outra janela já buscou o exemplo há menos de 15 minutos, por exemplo a que ficou aberta enquanto o exemplo era montado de novo: os outros cinco repos estão em dia, `legacy-reports` fica fora da conta porque a busca dele falhou, e o `no access` só existe na janela que fez a busca. Não é defeito: é a regra da feature 10, a mesma do passo 32 de `docs/validation/09-sync.md`.
- **Temas:** a parte 5 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.
- **Largura da sidebar:** na largura em que ela abre, a descrição de uma linha pode aparecer cortada no fim, com `…`. Antes do primeiro passo, alargue a sidebar, arrastando a borda dela, até a descrição de `201 web-app` aparecer inteira: `↓5 · conflict in 2 files ↑2`. Os passos esperam o texto inteiro.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Para refazer:** as partes 2 a 4 mudam os repos do exemplo. Para voltar ao começo, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).

## Passos

### Parte 1: a prévia na linha (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e abra as Stories `100` e `200` na view `Stories`. | `101 billing-api` com `↓3 ●2`, sem prévia: o worktree tem alteração local. `201 web-app` com `↓5 · conflict in 2 files ↑2`. `202 shared-types` com `⇣4 from remote`. `102 web-app` com `no worktree`. O rótulo de `201` em vermelho (a cor de Erro); o de `101` e o de `202` em amarelo (a cor de Atenção). |
| 2 | Passe o mouse sobre `201 web-app`. | O tooltip tem, nesta ordem: `5 commits behind main, conflict in 2 files:`, `src/invoices/filters.tsx`, `src/invoices/list.tsx` (um caminho por linha) e `2 commits not pushed`. |
| 3 | Passe o mouse sobre `101 billing-api`. | O tooltip termina em `3 commits behind main` e `2 files with local changes`. Nenhuma linha com `no conflicts expected` nem `conflict in`. |
| 4 | Abra `z-tickets/ACME-200/ACME-201/web-app/src/invoices/filters.tsx`. Olhe a status bar, do lado esquerdo. | `201 · web-app · ↓5 · conflict in 2 files ↑2`, com o círculo cheio, em roxo (a cor da Story `200`). |
| 5 | Olhe o canto de baixo à direita da janela e o canal `Ticketree`. | Nenhum aviso no canto. Nenhuma linha no canal sobre a prévia. |
| 6 | No terminal: `git -C z-tickets/ACME-200/ACME-201/web-app merge-tree --write-tree --name-only --no-messages HEAD origin/main; echo "saída $?"`. | A primeira linha é o código de uma árvore (40 letras e números), depois `src/invoices/filters.tsx` e `src/invoices/list.tsx`, e por fim `saída 1`: os dois caminhos do tooltip. |

### Parte 2: o commit tira o `●` e traz a prévia (tema `Dark Modern`)

Os dois arquivos staged de `ACME-101` são o `late-fee.ts` e o `late-fee.test.ts`. Deixe a aba de `ACME-101` ativa (`z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`) e a view `Stories` visível.

| # | Faça | Deve aparecer |
|---|---|---|
| 7 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api -c user.name=Ana -c user.email=ana@example.com commit -q -m "Note the late fee"`. | Nenhuma saída. Em cerca de 1 segundo, sem clicar em nada: a descrição de `101` vira `↓3 · no conflicts ↑1`, e a status bar `101 · billing-api · ↓3 · no conflicts ↑1`. O rótulo de `101` continua em amarelo, não vermelho. **Anote** se a linha passou antes por `↓3 ↑1`: não devia, a linha muda uma vez só. |
| 8 | Passe o mouse sobre `101 billing-api`. | O tooltip tem `3 commits behind main, no conflicts expected` e `1 commit not pushed`. Nenhum caminho de arquivo. |
| 9 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api merge-tree --write-tree --name-only --no-messages HEAD origin/main; echo "saída $?"`. | Só o código de uma árvore e `saída 0`: nenhum arquivo em conflito. |
| 10 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api reset --soft HEAD~1`. | Em cerca de 1 segundo: `↓3 ●2` de novo, sem prévia, e a status bar `101 · billing-api · ↓3 ●2`. |
| 11 | No terminal, comite de novo: `git -C z-tickets/ACME-100/ACME-101/billing-api -c user.name=Ana -c user.email=ana@example.com commit -q -m "Note the late fee"`. | Em cerca de 1 segundo: `↓3 · no conflicts ↑1` outra vez. É o estado de partida da parte 3. |

### Parte 3: um commit novo na `main` e o Sync fazem surgir um conflito (tema `Dark Modern`)

Parte do estado do passo 11: `101` com `↓3 · no conflicts ↑1`.

| # | Faça | Deve aparecer |
|---|---|---|
| 12 | Na view `Stories`, passe o mouse sobre `201 web-app` e clique no botão `sync` ("Sync this repo"). Espere a linha voltar ao normal. | A linha continua `↓5 · conflict in 2 files ↑2`: o Sync não trouxe commit novo à `main`, então a linha mostra a prévia lembrada, sem calcular de novo. Que o git não rode outra vez, só os testes provam. |
| 13 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api rev-parse HEAD`, `git -C z-tickets/ACME-100/ACME-101/billing-api status -sb` e `ls z-tickets/ACME-100/ACME-101/billing-api`. | Um commit, `## ACME-101-late-fee...origin/ACME-101-late-fee [ahead 1]` sem nenhum arquivo alterado, e a lista de arquivos do worktree. **Anote** o commit e a lista: são os de antes do cálculo. |
| 14 | No terminal: `rm -rf /tmp/ticketree-owner-push && git clone -q ../remotes/billing-api.git /tmp/ticketree-owner-push` e depois `cd /tmp/ticketree-owner-push`. | Nenhuma saída. |
| 15 | No mesmo terminal: `printf 'export function lateFee(): number {\n  return 1;\n}\n' > src/late-fee.ts && git -c user.name=Owner -c user.email=owner@example.test commit -qam "Charge a flat fee" && git push -q origin HEAD:main`. Depois volte à raiz do workspace de exemplo (`cd -` ou abra um terminal novo). | Nenhuma saída. Na view `Stories`, `101 billing-api` continua `↓3 · no conflicts ↑1`: ninguém buscou ainda. |
| 16 | Passe o mouse sobre `101 billing-api` e clique no botão `sync` ("Sync this repo"). Espere a rodada acabar. | Em cerca de 1 segundo depois do fim: a descrição de `101` vira `↓4 · conflict in 1 file ↑1`, no singular. É um par novo de commits, então a prévia foi calculada de verdade. O rótulo passa de amarelo a vermelho. Nenhum aviso no canto de baixo à direita. |
| 17 | Passe o mouse sobre `101 billing-api`. | O tooltip tem, nesta ordem: `4 commits behind main, conflict in 1 file:`, `src/late-fee.ts` e `1 commit not pushed`. |
| 18 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api merge-tree --write-tree --name-only --no-messages HEAD origin/main; echo "saída $?"`. | O código de uma árvore, `src/late-fee.ts` e `saída 1`. |
| 19 | Repita os três comandos do passo 13 e, em seguida: `test ! -e "$(git -C z-tickets/ACME-100/ACME-101/billing-api rev-parse --absolute-git-dir)/MERGE_HEAD" && echo "no merge"`. | O mesmo commit, o mesmo `status -sb` e a mesma lista do passo 13, e a linha `no merge`: o cálculo que acabou de rodar não deixou merge em andamento nem arquivo alterado no worktree. |

### Parte 4: alteração local esconde a prévia (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 20 | No terminal: `echo "// draft" >> z-tickets/ACME-200/ACME-201/web-app/src/invoices/page.tsx`. | Em cerca de 1 segundo, sem clicar em nada: a descrição de `201` passa de `↓5 · conflict in 2 files ↑2` para `↓5 ↑2 ●1`. O rótulo passa de vermelho a amarelo. O tooltip não tem `conflict in` nem caminho de arquivo. |
| 21 | No terminal: `git -C z-tickets/ACME-200/ACME-201/web-app checkout -- src/invoices/page.tsx`. | Em cerca de 1 segundo: `↓5 · conflict in 2 files ↑2` de novo, em vermelho, com o tooltip do passo 2. |
| 22 | Olhe `202 shared-types` durante toda a parte. | Sempre `⇣4 from remote`, sem `no conflicts` nem `conflict in`: a Sub-task não está atrás da `main`. |

### Parte 5: tema claro

| # | Faça | Deve aparecer |
|---|---|---|
| 23 | Troque para `Light Modern` e olhe a view `Stories` e a status bar com a aba de `ACME-201` ativa. | O mesmo texto da parte 4: `201` com `↓5 · conflict in 2 files ↑2`, `101` com `↓4 · conflict in 1 file ↑1`. O rótulo de `201` e o de `101` no vermelho de Erro do tema claro, o de `202` no amarelo de Atenção; todos legíveis sobre o fundo claro, o vermelho distinto do amarelo. |
| 24 | Compare com as capturas do simulador: `shots/conflict-preview.dark.png` e `shots/conflict-preview.light.png`, que o `pnpm shot` grava (ou o cenário `Conflict preview` na página do simulador). | A linha de `101` vem antes da de `201`, como na captura, e a de `201` tem o mesmo texto: `201 web-app ↓5 · conflict in 2 files ↑2`. A de `101` difere da captura de propósito: a captura mostra `↓3 · no conflicts ↑1` em amarelo, e aqui, por causa da parte 3, ela mostra `↓4 · conflict in 1 file ↑1` em vermelho. As cores do VS Code de verdade podem diferir um pouco das da captura. **Anote** a diferença, se houver. |
| 25 | Volte para `Dark Modern`. | Tudo como na parte 4. |

### Parte 6: os seus repos de verdade, no Codespace

Esta parte precisa de algo de fora do exemplo: um Codespace com os repos de verdade clonados na pasta do workspace, o token que o ambiente entrega ao git e, entre os repos, um clone feito com `git clone --filter=blob:none`. Não use o exemplo aqui.

| # | Faça | Deve aparecer |
|---|---|---|
| 26 | No Codespace, instale o pacote de teste (jeito B). Crie um worktree de Sub-task num repo de verdade que esteja atrás da default, comite o trabalho e deixe-o limpo (`git status -sb`). Olhe a linha da Sub-task. | A descrição com `↓{n} · no conflicts` ou `↓{n} · conflict in {k} files`. **Anote** o repo, o `n` e o resultado, e confira com `git merge-tree --write-tree --name-only --no-messages HEAD origin/{default}; echo $?` no worktree. |
| 27 | Num clone feito com `--filter=blob:none`, repita o passo 26 e cronometre do commit (ou do Sync do repo) até a prévia aparecer na linha. | A prévia aparece. **Anote** o tempo em cada repo de verdade, e quais repos precisaram baixar arquivos do remoto para calcular. Passou de 30 segundos em algum? Então a linha deve ter ficado só com `↓{n}` e o canal `Ticketree` ter `{caminho do worktree}: timed out after 30 seconds`. |
| 28 | Ainda no clone com `--filter=blob:none`, tire o acesso ao remoto (sem rede no Codespace, ou `git remote set-url origin /tmp/does-not-exist.git` no clone) e faça o worktree de uma Sub-task limpa ser lido de novo (comite um arquivo novo nele). | A linha fica só com `↓{n} ↑{m}`, sem `no conflicts` nem `conflict in`. Nenhum aviso no canto de baixo à direita, nenhum pedido de senha ou de login em lugar nenhum. No canal `Ticketree`, uma linha `{caminho do worktree}: {primeira linha do erro}`. **Anote** a linha do canal. Se a prévia apareceu mesmo sem rede, os arquivos já estavam no clone: **anote** isso e repita num worktree de outro repo. Para desfazer, ponha o endereço de volta (`git remote set-url origin {o endereço anterior}`). |
| 29 | Crie um worktree num clone raso de verdade (passo 24 de `docs/validation/04-worktree-status.md`) atrás da default. | A descrição só com `shallow` (e `●{n}` se houver alteração), nunca `no conflicts` nem `conflict in`. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/11-conflict-preview.md` e de `docs/reference/manual-checks.md`:

- **A prévia em clone com `--filter=blob:none`** (passos 27 e 28): o cálculo precisa de rede e de credencial para baixar o que falta. Os testes usam o sandbox, que tem todos os arquivos.
- **O tempo do cálculo nos repos de verdade** (passo 27): o limite de 30 segundos foi escolhido sem medir. Anotar o tempo e o repo.
- **A prévia sem rede só some da linha** (passo 28): sem aviso, e com a linha no canal `Ticketree`. Os testes provam que a extensão não avisa e escreve a linha; que o git de um clone de verdade falhe assim, sem pedir senha, só aqui.
- **A linha e a status bar no VS Code de verdade, nos dois temas** (passos 1, 4, 23 e 24): a captura do simulador usa as cores do `DESIGN.md`, não as do VS Code; só aqui se vê se o `list.errorForeground` e o `list.warningForeground` do tema ficam legíveis e distintos.
- **A linha mudando uma vez só e em cerca de 1 segundo** (passos 7, 10, 11, 16, 20 e 21): o aviso do VS Code para mudanças dentro de `.git` e fora do workspace é o de `docs/validation/04-worktree-status.md`.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também a saída de `git status --short --branch` e do `git merge-tree` do worktree, e as linhas do canal `Ticketree` (View, Output). Nos passos 7, 10, 11, 16, 20 e 21, anote se a linha mudou sozinha ou só quando a janela voltou a ter foco.
