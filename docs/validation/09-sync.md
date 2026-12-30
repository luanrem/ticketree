# Validação: 09 sync

Validado pelo dono: não

## Preparar

As partes 1 a 5 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 6 precisa de algo de fora dele: um Codespace com os seus repos de verdade e o token que o ambiente entrega.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Nos dois casos os remotos ficam em `../remotes`, e os comandos abaixo valem sem mudar.
- **O que o exemplo tem:** seis Reference, todas na lista `ticketree.referenceRepos`. `legacy-reports` tem o remoto apontando para uma pasta que não existe: é o `no access`. `admin-tools` está na branch `ACME-104-audit-log`. `admin-tools`, `docs-site` e `legacy-reports` nunca foram buscados, por isso a janela busca os seis repos assim que abre (feature 10), antes de você clicar em qualquer coisa. É nessa busca que o `no access` de `legacy-reports` aparece.
- **Temas:** a parte 4 pede os dois. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`): `Dark Modern` e `Light Modern`. Comece em `Dark Modern`.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Quanto esperar:** o Sync com os remotos locais do exemplo leva um instante. Se um resultado não apareceu em dez segundos, anote. Ao abrir a janela, espere o item da status bar (lado direito) sair de `Syncing {i} of 6` e mostrar `fetched just now`: é a busca da abertura terminando, e só depois dela a parte 1 vale.
- **Se a busca da abertura não rodar:** se `legacy-reports` não aparecer com `no access` em até um minuto depois de abrir a janela, clique em `Sync all repos` na view `Stories`. Isso acontece quando outra janela já buscou o exemplo há menos de 15 minutos, por exemplo a que ficou aberta enquanto o exemplo era montado de novo: os outros cinco repos estão em dia, `legacy-reports` fica fora da conta porque a busca dele falhou, e o `no access` só existe na janela que fez a busca. Não é defeito: é a regra da feature 10, a mesma do passo 32.
- **O relógio dos 15 minutos:** a janela busca de novo 15 minutos depois da busca mais antiga, e um "Sync all repos" recomeça a contagem. O item da status bar diz quanto tempo passou (`fetched {n} min ago`). Os passos 8 a 10 e 32 dependem disso e dizem o que fazer. Fora deles, se o item girar, deixe-o terminar e siga: a busca automática só acrescenta ao canal `Ticketree` uma linha por repo que falha, e não muda o que os outros passos esperam.
- **Para refazer:** as partes 2 a 5 mudam o remoto de `billing-api` e o endereço dele. Para voltar ao começo, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).

## Passos

### Parte 1: depois da busca da abertura, antes do seu primeiro Sync (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar. Olhe a view `Stories`, no alto. | O botão `sync` no título da view, à direita do nome. |
| 2 | Passe o mouse sobre o botão. | O tooltip `Sync all repos`. |
| 3 | Passe o mouse sobre a linha da Story `100`, e depois sobre a da Story `200`. | O botão `sync` é o primeiro da linha, com o tooltip `Sync this Story`. |
| 4 | Abra a Story `100` e passe o mouse sobre `101 billing-api`, e depois sobre `102 web-app`. | Em `101`, o botão `sync` é o último da linha, com o tooltip `Sync this repo`. Em `102`, que não tem worktree, nenhum botão `sync`. |
| 5 | Com o item da status bar já em `fetched just now`, olhe a view `Reference`. | O resumo `4 up to date, 2 need action`. No alto, em ordem alfabética: `admin-tools` com `on a Sub-task branch` e `legacy-reports` com `no access`, as duas em vermelho. Embaixo, o grupo `up to date (4)`, fechado. |
| 6 | Olhe o ícone do Ticketree na activity bar. | O contador `2`, com o tooltip `2 need action`. |
| 7 | Olhe a descrição de `101 billing-api` na view `Stories`. | `↓3 ●2`. |

### Parte 2: um commit novo no remoto, e o Sync de tudo (tema `Dark Modern`)

Faça os passos 8 a 10 em menos de 15 minutos desde a busca da abertura: o item da status bar tem de mostrar `fetched 10 min ago` ou menos quando você clicar no passo 10. Se ele já mostra mais que isso antes do passo 8, espere o item girar e voltar a `fetched just now`, e comece no passo 8.

Se o item girar depois do passo 9 e antes do clique, uma busca automática já trouxe o commit `Add a note`: não repita o passo 9 nem o 8 (a pasta `/tmp/ticketree-owner-push` já existe, e uma segunda nota igual não gera commit). Siga com o passo 10 do mesmo jeito, e leia assim: no passo 9, `101 billing-api` já está em `↓4 ●2`; no passo 11, ele continua em `↓4 ●2`, sem mudança; no passo 15, o canal tem uma linha a mais de `legacy-reports` para cada busca automática que girou. O passo 16 vale sem mudar.

| # | Faça | Deve aparecer |
|---|---|---|
| 8 | No terminal: `git clone -q ../remotes/billing-api.git /tmp/ticketree-owner-push` e depois `cd /tmp/ticketree-owner-push`. | Nenhuma saída. |
| 9 | No mesmo terminal: `echo "a new note" > NOTES.md && git add NOTES.md && git -c user.name=Owner -c user.email=owner@example.test commit -qm "Add a note" && git push -q origin HEAD:main`. Depois volte à raiz do workspace de exemplo (`cd -` ou abra um terminal novo). | Nenhuma saída. Na view `Stories`, `101 billing-api` continua `↓3 ●2`: ninguém buscou depois da abertura (se já mostra `↓4 ●2`, veja a nota acima). |
| 10 | Clique no botão `sync` do título da view `Stories` ("Sync all repos"). | Nenhuma confirmação e nenhum aviso no canto de baixo à direita. **Anote** se viu, mesmo que por um instante, a barra de progresso no alto das views `Stories` e `Reference` e o item `Syncing {i} of 6` na status bar: com remotos locais o Sync pode acabar antes de dar para ver. |
| 11 | Olhe a view `Stories`. | `101 billing-api` passa de `↓3 ●2` para `↓4 ●2` (ou continua em `↓4 ●2`, se a nota acima se aplicou). As outras Sub-tasks sem mudança no remoto ficam como estavam. |
| 12 | Olhe a view `Reference`. | O mesmo resumo do passo 5, `4 up to date, 2 need action`, e as mesmas linhas: `admin-tools` com `on a Sub-task branch` e `legacy-reports` com `no access`, as duas em vermelho, em ordem alfabética. Embaixo, o grupo `up to date (4)`, fechado; ao abri-lo: `billing-api`, `docs-site`, `shared-types` e `web-app`. |
| 13 | Olhe o ícone do Ticketree na activity bar. | O contador `2`, com o tooltip `2 need action`. |
| 14 | Passe o mouse sobre a linha `legacy-reports`. | O tooltip com duas linhas: `no access` e `fatal: '…/remotes/missing.git' does not appear to be a git repository`. E o botão `question`, à direita da linha. Na linha `admin-tools`, nenhum botão `question`. |
| 15 | Veja o canal `Ticketree`. | Duas linhas iguais: `…/legacy-reports: fatal: '…/remotes/missing.git' does not appear to be a git repository`, uma da busca da abertura e outra do clique do passo 10 (mais uma para cada busca automática que girou no meio, se a nota acima se aplicou). Nenhuma linha dos outros cinco repos. |
| 16 | No terminal, na raiz do workspace de exemplo: `git -C billing-api log --oneline -1` e `git -C billing-api status -sb`. | O primeiro mostra `Add a note`: a Reference de `billing-api` avançou até o commit novo. O segundo mostra `## main...origin/main`, sem `behind`. |
| 17 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api status -sb`. | Continua `## ACME-101-late-fee...origin/ACME-101-late-fee`, com `A  src/late-fee.test.ts` e `M  src/late-fee.ts`: os dois arquivos staged, intactos. |
| 18 | No terminal: `git -C admin-tools branch --show-current`. | `ACME-104-audit-log`: a Reference em alerta não foi tocada. |

### Parte 3: o "Diagnose" (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 19 | Na view `Reference`, passe o mouse sobre `legacy-reports` e passe o mouse sobre o botão `question`. | O tooltip `Diagnose`. |
| 20 | Feche o painel de baixo (`Ctrl+J`) e clique no botão `Diagnose`. | O painel de saída abre, no canal `Ticketree`, sem aviso no canto de baixo. |
| 21 | Olhe o fim do canal. | Nove linhas, a primeira `Diagnose legacy-reports`, e depois `Folder: …/workspace/legacy-reports`, `Command: git fetch --prune origin`, `Credentials: environment token`, `fatal: '…/remotes/missing.git' does not appear to be a git repository`, `fatal: Could not read from remote repository.`, uma linha vazia, `Please make sure you have the correct access rights` e `and the repository exists.` As linhas do passo 15 continuam acima. Nenhuma conta nem token. |
| 22 | Clique no botão `Diagnose` outra vez. | O mesmo bloco, escrito de novo no fim do canal. O canal só cresce. |
| 23 | Abra a paleta de comandos (`Ctrl+Shift+P`) e digite `Diagnose`. | Nenhum comando `Diagnose` do Ticketree na lista. |
| 24 | Na paleta, digite `Sync`. | Entre os comandos do Ticketree, só `Ticketree: Sync all repos`. Nenhum `Sync this Story` e nenhum `Sync this repo`. Outros comandos com `Sync` na lista são do próprio VS Code. |

### Parte 4: o `no access` na Sub-task, nos dois temas

Aqui `billing-api` perde o acesso de propósito, para a linha de uma Sub-task mostrar o `no access`.

| # | Faça | Deve aparecer |
|---|---|---|
| 25 | No terminal, na raiz do workspace de exemplo: `git -C billing-api remote set-url origin "$(pwd)/../remotes/gone.git"`. | Nenhuma saída. A tela não muda. |
| 26 | Na view `Stories`, passe o mouse sobre `101 billing-api` e clique no botão `sync` dela ("Sync this repo"). | Só `billing-api` é buscado. Nenhuma confirmação e nenhum aviso. |
| 27 | Olhe a linha `101 billing-api`, em `Dark Modern`. | A descrição `↓4 ●2 no access`, com o rótulo e o `no access` em vermelho de erro. No tooltip, a última linha é `fatal: '…/remotes/gone.git' does not appear to be a git repository`. |
| 28 | Olhe a view `Reference`. | `billing-api` saiu do grupo e é uma linha de alerta com `no access`, com o botão `question`. O resumo é `3 up to date, 3 need action`. |
| 29 | Troque para `Light Modern` e olhe as mesmas duas linhas. | O mesmo texto e a mesma ordem, legíveis sobre o fundo claro, com o vermelho de erro. |
| 30 | Olhe o item Arquivo da status bar com um arquivo de `ACME-101` aberto (`z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`, com clique duplo no Explorer). | `101 · billing-api · ↓4 ●2 no access`, com o `no access` por último. |
| 31 | Volte o endereço: `git -C billing-api remote set-url origin "$(cd ../remotes && pwd)/billing-api.git"`. Na view `Stories`, clique de novo em "Sync this repo" de `101 billing-api`. | `no access` some da linha `101` e de `billing-api` na view `Reference`: a linha volta ao grupo `up to date`, e o resumo volta a `4 up to date, 2 need action`. |

### Parte 5: recarregar a janela

Faça o passo 32 em menos de 15 minutos desde o clique do passo 10: o item da status bar tem de mostrar `fetched 12 min ago` ou menos. Dentro desse prazo a janela não busca ao abrir, porque `legacy-reports` fica de fora da conta (a busca que falhou deixa o registro dela vazio) e os outros cinco estão em dia. Se o item mostra mais que isso, ou girar logo ao abrir, a janela buscou e `legacy-reports` já voltou a `no access`: espere o item parar em `fetched just now` e recarregue de novo.

| # | Faça | Deve aparecer |
|---|---|---|
| 32 | Com `legacy-reports` ainda em `no access` (parte 2), recarregue a janela: `Ctrl+Shift+P`, `Developer: Reload Window`. | Depois de abrir, o item da status bar em `fetched {n} min ago`, sem girar, e a view `Reference` com o resumo `5 up to date, 1 needs action`, e `legacy-reports` de volta dentro do grupo `up to date`, sem alerta. |
| 33 | Clique em "Sync all repos" outra vez. | `legacy-reports` volta a `no access`, e o resumo, a `4 up to date, 2 need action`. |

### Parte 6: o Sync com os seus repos de verdade (Codespace)

Esta parte precisa de algo de fora do exemplo: um Codespace com os repos de verdade clonados na pasta do workspace, listados em `ticketree.referenceRepos`, e o token que o ambiente entrega ao git. Não use o exemplo aqui.

| # | Faça | Deve aparecer |
|---|---|---|
| 34 | No Codespace, instale o pacote de teste (jeito B) e abra o workspace com os seus repos. Nas configurações do workspace, ponha em `ticketree.referenceRepos` o nome de cada repo. Espere o item da status bar mostrar `fetched just now`, depois da busca que a janela faz ao abrir, e olhe a view `Reference`. | Uma linha para cada repo, com o resumo no cabeçalho. **Anote** o resumo antes do Sync: ele já vem depois da busca da abertura, e os repos que o token não alcança já aparecem como `no access`. |
| 35 | Ligue um cronômetro e clique em "Sync all repos". Enquanto roda, olhe o alto das views `Stories` e `Reference`, a status bar e a janela inteira. | A barra de progresso nativa no alto das duas views, e na status bar, do lado direito, `Syncing 1 of {n}`, subindo até `Syncing {n} of {n}`. **Nenhum** pedido de senha, de login ou de usuário em nenhum lugar: nem janela, nem campo no alto da tela, nem pedido no terminal. |
| 36 | Pare o cronômetro quando o item da status bar mostrar `fetched just now`. | **Anote** quanto levou com todos os repos, e quantos repos são. |
| 37 | Olhe a view `Reference` e as views `Stories` e `Where am I`. | **Anote** quais repos terminaram bem e quais viraram `no access`. Nenhum aviso de erro no canto de baixo à direita para os que falharam. Os repos que o token alcança avançaram: `git log --oneline -1` nele mostra o commit mais novo da default. |
| 38 | Clique no botão `Diagnose` de um repo com `no access`, se algum aparecer. | O canal `Ticketree` abre com o bloco do repo: `Diagnose {repo}`, `Folder: …`, `Command: git fetch --prune origin`, `Credentials: environment token` e o erro inteiro do git. **Anote** o erro. Nenhum endereço no bloco traz usuário, senha ou token antes do `@`. |
| 39 | Recarregue a janela, espere o item da status bar parar de girar (se passaram 15 minutos desde a última busca, a janela busca ao abrir) e clique em "Sync all repos" de novo. | O mesmo resultado do passo 37. **Anote** a duração desta segunda vez. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/09-sync.md` e de `docs/reference/manual-checks.md`:

- **O Sync no Codespace, com o token que ele entrega** (passos 34 a 37 e 39): quais repos o token alcança, e quanto demora com todos os repos. Os agentes não têm credencial de serviço nenhum.
- **Nenhum pedido de senha ou de login** (passo 35). O git roda com `GIT_TERMINAL_PROMPT=0`, e o que o VS Code e o ambiente do Codespace fazem por cima disso não se testa sem eles.
- **A barra de progresso nas duas views** (passo 10 e passo 35): a barra nativa do VS Code, no alto de `Stories` e de `Reference`, e nenhuma na `Where am I`. O teste só prova que a extensão a pede.
- **O item `Syncing {i} of {n}` da status bar** (passos 10 e 35): do lado direito, sem cor e sem tooltip.
- **O Diagnose abrindo o canal** (passos 20 a 22 e 38): o painel de saída abrindo no canal `Ticketree`. O teste só prova que a extensão pede para mostrá-lo.
- **O `no access` sumindo ao recarregar a janela** (passo 32): nada dele é gravado. A janela só não busca ao abrir se a última busca tem menos de 15 minutos.
- **O botão `question` e a cor de erro** nas duas views, nos dois temas (passos 14, 19, 27 e 29), contra as capturas `sync-no-access`.
- **Os botões `sync` e o botão do título** (passos 1 a 4), e o comando fora da paleta (passos 23 e 24).

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar, e junte uma captura da tela. Para um erro de busca, junte também as linhas do canal `Ticketree` e a saída de `git -C {repo} fetch --prune origin` rodado no terminal. Cole tudo na issue da feature.
