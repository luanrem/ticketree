# Glossário

Os termos do domínio do Ticketree. A coluna "Na interface" é o texto exato que aparece na tela, sempre em inglês. A coluna "No código" é o nome que o termo tem em tipos, funções, comandos e configurações. Não invente sinônimos: um conceito, um nome.

Os exemplos usam dados fictícios: a Story `ACME-100` com as Sub-tasks `ACME-101` (repo `billing-api`) e `ACME-102` (repo `web-app`).

## O trabalho

| Termo | Na interface | No código | O que é |
|---|---|---|---|
| Issue key | `ACME-101` | `IssueKey` | A chave de uma issue no rastreador: letras maiúsculas e dígitos, hífen, número. |
| Short key | `101` | `shortKey` | Só o número da chave. É o que a árvore, a aba e a status bar mostram; a chave inteira fica no tooltip e na linha do Jira. |
| Story | Story | `Story`, `storyKey` | A issue pai. Tem o doc, a spec e as notas da família. É a unidade da árvore. Quem diz que uma issue é Story é o rastreador, pelo tipo gravado no issue file. |
| Sub-task | Sub-task | `Subtask`, `subtaskKey` | A issue filha onde o código acontece: um repo, uma branch, um PR. |
| Family | (não aparece) | `family` | Uma Story e todas as Sub-tasks dela. |
| Plan | Plan | `Plan` | O conjunto dos arquivos de plano de uma Sub-task. |
| Plan ticket | (nome do arquivo) | `PlanTicket` | Um arquivo de plano, `NN-slug.md`, escrito por uma skill e seguido por outra. Não é issue do rastreador. Só conta como plan ticket o `.md` direto na pasta de plano com dois dígitos e hífen no começo do nome (`planTicketNumber`). |
| Plan progress | `Plan` | `plan` (tipo de linha), `planProgressOf` | A linha sob a Sub-task que diz quantos plan tickets estão feitos e qual é o próximo liberado. |
| Next plan ticket | `next {NN}` | `next` | O primeiro plan ticket, em ordem de número, que não está feito e tem todos os bloqueios liberados. |
| Blocked plan | `· blocked` | `blocked` | O plano em que falta fazer e nenhum plan ticket está liberado. |
| Plan folder | (não aparece) | `planFolder` | A pasta dos plan tickets dentro de uma Sub-task. Configuração `ticketree.plan.folder`. |
| Done marker | (não aparece) | `doneMarker` | O começo da linha que marca um plan ticket como feito, em qualquer lugar do arquivo. Configuração `ticketree.plan.doneMarker`. Feito quer dizer staged, não publicado. |
| Blocked-by marker | (não aparece) | `blockedByMarker` | O começo da linha que diz o que trava um plan ticket: números do mesmo plano, caminhos de outra Sub-task, `None` ou texto livre. Configuração `ticketree.plan.blockedByMarker`. |
| Own plan | (não aparece) | `hasOwnPlan` | Uma pasta tem plano próprio quando a pasta de plano está diretamente dentro dela, com pelo menos um `.md`. Decide se uma pasta sem issue file é Story. |
| Issue file | (não aparece) | `IssueFile` | O `ticket.md` de uma Story ou Sub-task: a issue como foi buscada do rastreador, com a data da busca. |
| Notes | Notes | `notes` | Os outros arquivos da pasta da Story (`spec.md`, ADRs, anotações), em qualquer subpasta. Ficam ao lado dos worktrees, nunca dentro. Ficam fora o issue file da Story, as pastas com nome de issue direto na pasta da Story e o que é oculto. |
| Note file | o caminho relativo à pasta da Story | `noteFile` | Uma nota, como linha dentro de `Notes`. |
| Issue link | `Jira` | `issueLink`; `OPEN_IN_JIRA` (`ticketree.openInJira`) | A linha da Story que abre a issue no navegador, e o `Open in Jira` do menu de toda Sub-task, que abre a issue da própria Sub-task. O endereço é o issue URL base, uma barra e a chave inteira (`issueAddress`). |
| Issue URL base | (não aparece) | `issueUrlBase` (`ticketree.issueUrlBase`), `resolveIssueUrlBase` | O endereço-base de uma issue, configurado uma vez. Vale só quando, sem os espaços de fora, começa com `http://` ou `https://`, sem contar maiúsculas, e tem site depois; senão, é como não configurado, e o canal de saída diz por quê. A chave de contexto `ticketree.issueUrlBaseValid` diz se vale. |
| Other folders | Other folders | `OtherFolder` | Tudo o que está na pasta das Stories e não é uma Story no layout aninhado. Só é listado. |

## As cópias do código

| Termo | Na interface | No código | O que é |
|---|---|---|---|
| Workspace root | (não aparece) | `workspaceRoot` | A pasta aberta no VS Code, onde os repos ficam lado a lado. |
| Stories folder | (não aparece) | `storiesRoot` | A pasta que guarda as Stories. Fica dentro do workspace root. Configuração `ticketree.storiesFolder`. |
| Reference | Reference, `REF` | `Reference` | O clone de um repo no workspace root. Fica sempre na default branch e é somente leitura no editor. Serve para ler e buscar. É também a linha `REF` da view `Where am I`. |
| Reference list | (não aparece) | `referenceRepos` | Os nomes de `ticketree.referenceRepos`, limpos: sem espaços nas pontas, sem vazios e sem repetidos. O que não está nela não é Reference. |
| Reference status | `up to date`, ou o motivo | `ReferenceStatus`: `upToDate`, `alert` | Se a Reference está em dia (é repo, está na default, sem alteração local e sem commit local) ou precisa de ação. |
| Alert reason | `not a git repo`, `default branch unknown`, `on a Sub-task branch`, `not on {defaultBranch}`, `local changes`, `local commits`, `no access` | `ReferenceReason`: `notAGitRepo`, `defaultBranchUnknown`, `onSubtaskBranch`, `notOnDefault`, `localChanges`, `localCommits`, `noAccess` | Por que uma Reference precisa de ação. A linha mostra o primeiro, na ordem do `DESIGN.md`; o tooltip, todos. |
| Needs action | `1 needs action`, `{n} need action` | `needsAction` | Uma Reference em alerta. É o que o contador do ícone conta. |
| Worktree | worktree | `Worktree` | A cópia editável de um repo (um `git worktree`), dentro da pasta da Sub-task, na branch dela. A extensão reconhece um worktree pela pasta que o `git` confirma ser a raiz de um worktree; o nome da pasta é o repo. |
| Default branch | (o nome dela, como `main`) | `defaultBranch` | A branch padrão de cada repo, lida do próprio repo. Nunca é fixa no código. |
| Extra repo | `101/web-app` | `extraRepo` | Um segundo worktree na mesma Sub-task. É exceção: a regra é um repo por Sub-task. |
| File owner | (os três sinais) | `FileOwner` | De quem é um arquivo aberto: de uma Sub-task (`subtask`), da Reference (`reference`) ou de ninguém (`none`). Um arquivo é de uma Sub-task quando está dentro do worktree dela, e é da Reference quando está dentro de uma pasta da lista que o git confirmou como repo; só a Sub-task tem sigla e cor. |
| State folder | (não aparece) | `stateDir` | A pasta `.ticketree/` dentro da Stories folder. É um dos lugares em que a extensão grava. Guarda `story-colors.json`, `doc-links.json` e `vscode-settings.json`. |
| Doc link | `Doc` | `docLink` | O link do doc da Story, um por Story, com endereço e nome. Fica na state folder, em `doc-links.json`. |

## Os três verbos e os estados do git

| Termo | Na interface | No código | O que é |
|---|---|---|---|
| Sync | Sync | `sync` | Busca as novidades do remoto, leva a Reference para o ponto mais novo da default e recalcula os estados. Não mexe em arquivo que alguém edita. |
| Sync scope | `Sync this repo`, `Sync this Story` e `Sync all repos` | `SyncScope`: `subtask`, `story` e `all` | O alcance de um pedido de Sync. `reposToSync` diz, a partir dele, os repos a buscar, cada um uma vez, e a pasta onde cada busca roda: a Reference, quando o git a confirmou como clone, senão o primeiro worktree do repo, senão o repo não é buscado. `all` é cada clone confirmado mais cada repo de Sub-task com worktree; `story` e `subtask` são o repo de cada Sub-task da Story ou da Sub-task, com worktree ou não. |
| Sync queue | `Syncing {i} of {n}` | `SyncQueue` | A fila única das buscas da janela: uma por vez, sem repo repetido na rodada, cada pedido no fim com os repos em ordem alfabética. O passo de um repo busca, avança a Reference e relê a Reference e os worktrees dele; a próxima busca só começa quando o passo termina. Uma busca que falha deixa o repo em `no access` e vai para o canal de saída, sem aviso na tela; uma que esbarra na trava de outra busca é tentada de novo uma vez, depois de 5 segundos (`Fetch lock`). Uma rodada vai de a fila sair de vazia até ela voltar a ficar vazia: `{i}` é a posição do repo que está no passo e `{n}` é quantos repos entraram nela, cada um uma vez, mesmo o que já terminou. A rodada seguinte recomeça em `1`. A fila diz se está ocupada (`busy`), para a busca automática não pedir nada no meio de uma rodada. |
| Última busca | `fetched {n} min ago` | `lastFetch`, `LastFetchReading` | A hora da busca mais antiga entre os repos que contam, lida do `FETCH_HEAD` de cada repo (a pasta compartilhada do clone e a de cada worktree dele; vale o mais recente). Uma busca feita no terminal, no clone ou num worktree, também conta. Repo `no access`, ou cuja última tentativa falhou (`FETCH_HEAD` vazio), ou cuja leitura falhou, fica fora. Se algum repo que conta nunca foi buscado, vale "nunca buscou" (`not fetched yet`), e a hora guardada é apagada, para que não volte quando todos os repos passarem a falhar. Se nenhum repo conta, vale a última hora guardada, a última que o item mostrou antes de todos passarem a falhar; sem ela, "nunca buscou". A hora guardada fica no `workspaceState` da extensão. |
| Item Busca | `fetched 4 min ago`, `not fetched yet`, `$(sync~spin) Syncing 2 of 6` | `FetchItem`, `fetchItemOf` | O item do lado direito da status bar que diz há quanto tempo foi a última busca; durante uma rodada diz onde ela está, inclusive antes da primeira leitura da hora, e continua no último `Syncing {n} of {n}` até a primeira leitura da hora feita depois do fim da rodada; se essa leitura falha, sai do `Syncing` com o texto de antes. O clique roda o Sync de todos os repos. Some sem nenhum repo para buscar e sem rodada. |
| Busca automática | o item Busca mostra `$(sync~spin) Syncing {i} of {n}` | `backgroundRefresh` | O Sync de todos os repos que a extensão pede sozinha, quando a última busca faz 15 minutos. Busca o mesmo que "Sync all repos". Não pede confirmação e, sem clique na mesma rodada, não mostra a barra de progresso nas views. Depois de uma busca automática que deixa um repo que conta nunca buscado, a seguinte espera 15 minutos depois do fim dela, para a extensão não buscar sem parar; depois de uma rodada que um clique começou, e ao ligar a extensão, um repo nunca buscado começa o ciclo na hora. |
| Relógio | (não aparece) | `Clock` | O port de hora atual e temporizador do núcleo: o temporizador dispara uma vez e pode ser cancelado. Nos testes, imitado: anda quando o teste manda. |
| Advance the Reference | (não aparece) | `advanceReference` | Levar a Reference até `origin/<default>` por fast-forward, depois de uma busca que deu certo, só quando ela está em dia (na default, sem alteração e sem commit local). Roda sem pedir senha (`GIT_TERMINAL_PROMPT=0`), com limite de 2 minutos (`timed out after 2 minutes`), sem os hooks do repo e com `--no-autostash`: com uma alteração no caminho, recusa sem mudar nada. Encerrado pelo limite, é uma falha como as outras. Se falha, só o canal de saída recebe a linha. |
| Pull | Pull | `pull`, `PULL`, `pullApplies`, `pullRefused` | Avança a branch da Sub-task até o próprio remoto, só por fast-forward, sem buscar e sem confirmação. O botão `repo-pull` está na linha `subtask.behindRemote`, a `subtask` em que `pullApplies` vale: leitura que deu certo, na branch, fora de clone raso e com `behindRemote > 0`, a mesma condição do pedaço `⇣`. O que ele leva no clique é o `PullTarget` da linha. Enquanto roda, a linha é a `subtask.running`, com `loading~spin` e `pulling…` e sem botões, e só sai desse estado depois da releitura do worktree no fim, mesmo que outra releitura chegue no meio; o conjunto das Sub-tasks com o Pull rodando é o `PullingStates`. Quando o git recusa, `pullRefused` monta o aviso de erro (C11) com o erro inteiro nas linhas do canal de saída. |
| Update | Update, Update… | `update` | Traz a default branch para dentro da branch da Sub-task, com merge. |
| Behind default | `↓3` | `behindDefault` | Commits da default que a branch da Sub-task ainda não tem. |
| Behind remote | `⇣23 from remote` | `behindRemote` | Commits da própria branch no remoto que o worktree ainda não tem. |
| Unpushed | `↑2` | `unpushed` | Commits locais que não estão em nenhuma branch do remoto. Vale também em HEAD solto. |
| Local only | `local only` | `localOnly` | A branch não existe no remoto, pelo que o clone guardou na última busca. Aparece mesmo sem commit novo, no lugar do `↑`. |
| Local changes | `●4` | `localChanges` | A lista dos changed files de um worktree: arquivos com alteração não comitada (staged ou não), inclusive arquivo novo que o git não acompanha. Cada arquivo conta, mesmo dentro de uma pasta nova; arquivo ignorado não conta. O número do `●` é o tamanho da lista, lida uma vez só. |
| Local commits | `local commits` | `localCommits` | Motivo de alerta da Reference: ela está na default, conhecida, e tem commit que o `origin/<default>` guardado pela última busca não tem. Lido em toda leitura, sem rede, e sem botão. É o segundo número de `rev-list --left-right --count origin/<default>...HEAD`. |
| Changed file | a linha com o caminho, como `src/late-fee.ts` | `ChangedFile`; linha `changedFile` | Um arquivo com alteração não comitada num worktree, como o `status` lista: o caminho relativo ao repo (o novo, no renomeado), o caminho antigo no renomeado e o código de duas letras do `status`, que diz se ele existe no último commit e no disco. Renomeado e posto no stage é uma linha, com o nome novo; renomeado sem stage são duas, um apagado e um novo. Apagado fica com o caminho que tinha. A linha vem depois de `branch`, em ordem alfabética do caminho, sem tooltip próprio, e a letra do Git nela é do VS Code, que só a põe porque o Ticketree pediu ao VS Code Git que abrisse o repositório do worktree. |
| Worktree status | (os indicadores) | `WorktreeStatus`: `read`, `failed` | O que a leitura de um worktree diz: atrás da default, atrás do próprio remoto, não enviados ou `local only`, alterações locais e raso, mais o commit em que o worktree está (`commit`) e o de `origin/<default>` (`defaultCommit`, só com a default conhecida); ou a falha da leitura. É de onde saem os indicadores. |
| Conflict preview | `no conflicts`, `conflict in 2 files` | `ConflictPreview`, `RememberedPreviews` | O que aconteceria num Update, calculado sem tocar nos arquivos. Só enxerga o que está comitado, e por isso só existe em worktree limpo, atrás da default e fora de clone raso, na branch ou em HEAD solto. Chega na mesma leitura do worktree, e com conflito a linha fica na cor de Erro. A extensão a lembra, na memória da janela, enquanto o commit do worktree e o de `origin/<default>` não mudam; uma falha não é lembrada. |
| Shallow | `shallow` | `shallow` | Clone raso. As contagens saem erradas e o merge falha; Update e Start em branch existente ficam desabilitados. Num worktree de repo raso, a linha só mostra `●` e `shallow`. |
| No access | `no access` | `noAccess` (`NoAccess`, `ReferenceReason`, o pedaço do `indicatorsOf`) | O token do ambiente não alcança aquele repo: a última busca dele, nesta janela, falhou (inclusive por passar de 2 minutos: `timed out after 2 minutes`). Vale por repo, só na memória: some com uma busca que dá certo e ao recarregar a janela. Mostra-se na linha `referenceAlert` do repo (com o `contextValue` `referenceAlert.noAccess`) e nas Sub-tasks dele, na cor de Erro. |
| Diagnose | `Diagnose` | `DIAGNOSE` (`ticketree.diagnose`), `diagnoseBlock` | O botão `question` da linha `referenceAlert` que tem `no access` entre os motivos, mesmo que não seja o primeiro. Escreve no fim do canal de saída `Ticketree` o bloco do repo (o repo, a pasta onde a busca rodou, o comando `git fetch --prune origin` e o erro inteiro do git, limpo de segredo) e abre o canal. Nunca mostra conta nem token. Fora da paleta de comandos. |
| Fetch lock | A linha do canal de saída; nenhum texto na tela | `locked` (`FetchResult`) | A busca esbarrou no `.lock` de outra busca no mesmo repo, como a do autofetch do Git do VS Code. Não é falta de acesso: a fila tenta de novo uma vez, depois de 5 segundos, e se esbarrar de novo só escreve a linha no canal de saída e deixa o repo como estava. |
| No worktree | `no worktree` | `noWorktree` | A Sub-task existe, mas ainda não tem cópia do código. |
| Hooks missing | `hooks missing` | `hooksMissing` | Os hooks de commit do repo não estão instalados naquele worktree. |
| Detached HEAD | `Detached HEAD in {repo} ({shortKey}).` | `detachedHead` | O worktree não está em nenhuma branch. A linha `branch` não aparece e sai um aviso de erro. A linha da Sub-task continua com `↓`, `↑` e `●`. |

## As ações sobre uma Sub-task

| Termo | Na interface | No código | O que é |
|---|---|---|---|
| Start | Start | `startSubtask` | Cria o worktree da Sub-task, numa branch nova ou numa que já existe no remoto. |
| Add existing Sub-task | Add existing Sub-task… | `addExistingSubtask` | Registra uma Sub-task que já existe no rastreador, pela chave ou pela URL de um PR. |
| Remove worktree | Remove worktree | `removeWorktree` | Apaga a cópia do código de uma Sub-task, depois de mostrar o que seria perdido. |
| Close Story | Close Story | `closeStory` | Remove os worktrees de todas as Sub-tasks de uma Story. |
| Adopt | Adopt | `adoptReference` | Transforma uma Reference que está fora da default em worktree de uma Sub-task. |
| Unshallow | Unshallow | `unshallow` | Completa o histórico de um clone raso e libera as outras branches. |
| Move under a Story | Move under a Story… | `moveUnderStory` | Leva uma pasta de "Other folders" para dentro de uma Story. |

## As sessões

| Termo | Na interface | No código | O que é |
|---|---|---|---|
| Session | session, Sessions | `Session` | Um Claude Code rodando no CLI, num terminal, nascido na pasta de uma Story ou de uma Sub-task. |
| Session state | `working`, `needs permission`, `your turn`, `idle`, `ended` | `SessionState`: `working`, `needsPermission`, `yourTurn`, `idle`, `ended` | O que os hooks do Claude Code permitem saber sobre uma sessão. |
| Session context | (não aparece) | `SessionContext` | O texto que a extensão entrega a cada sessão: a qual Sub-task pertence, onde está o código e o que é somente leitura. |
| Claude column | (não aparece) | `claudeColumn` | A coluna à direita do editor onde os terminais das sessões abrem como abas. |
| Session hook | (não aparece) | `sessionHook` | O hook único, no nível do usuário, que grava o estado de cada sessão e aplica a cerca. |
| Fence | (mensagem do hook) | `Fence` | As regras do que uma sessão pode editar, decididas pela pasta em que ela nasceu. Não é um sandbox. |

## A identidade na tela

| Termo | Na interface | No código | O que é |
|---|---|---|---|
| Story color | (a cor) | `StoryColor`: `blue`, `purple`, `teal`, `pink` | A cor de uma Story. A família inteira usa a mesma. |
| Badge | `01` | `badge` | A sigla de dois caracteres na aba e no Explorer: os dois últimos dígitos da short key da Sub-task. Aparece também nas linhas `changedFile` e na linha `activeFile`, porque elas apontam para o arquivo do worktree; ali o VS Code a junta à letra do Git (`M, 01`), que é do VS Code Git. |
| VS Code Git | `the Git of VS Code` (no canal de saída) | a extensão `vscode.git`; a API dela por `getAPI(1)` | A extensão de Git que vem com o VS Code: põe a letra do Git (`M`, `A`, `D`) nos arquivos e mostra o Source Control. Ela só abre sozinha os repositórios que a varredura dela alcança, e um worktree fica fora. O Ticketree só pede a ela que abra o repositório de cada worktree (`openRepository`), uma vez por janela, e lê dela apenas se está pronta para o pedido. Se ela não abre, o canal de saída `Ticketree` ganha uma linha (`Could not open {caminho} in the Git of VS Code: {motivo}`) e as views seguem sem a letra. `git`, sozinho, continua sendo o de linha de comando, pelo qual o Ticketree lê tudo. |
| Tab label | `late-fee.ts · 101` | `tabLabel` | O texto da aba: nome do arquivo, ponto médio, short key da Sub-task. Na Reference: `late-fee.ts · REF/billing-api`. |
| Label entry | (não aparece) | uma entrada de `LABEL_PATTERNS_SETTING` | Uma entrada de `workbench.editor.customLabels.patterns`: um padrão de caminho e o rótulo de aba que ele dá. A extensão grava uma por worktree e uma por Reference, no nível do workspace. Se o workspace settings file está aberto com alteração não salva, a gravação espera ele ser salvo. |
| Lock entry | (não aparece) | uma entrada de `READONLY_INCLUDE_SETTING` | Uma entrada de `files.readonlyInclude`: um padrão de caminho relativo à pasta do workspace e `true`, que trava os arquivos dele. A extensão grava uma por Reference (`billing-api/**`), no nível do workspace. Se o workspace settings file está aberto com alteração não salva, a gravação espera ele ser salvo. |
| Workspace settings file | `.vscode/settings.json` (no aviso) | `settingsFilePath`, `unsavedSettingsFile` | O arquivo de configurações do workspace: `.vscode/settings.json`, na primeira pasta do workspace. É onde o VS Code guarda o que a extensão grava nas label entries e nas lock entries. Quando ele está aberto com alteração não salva, o VS Code recusa a gravação; a extensão reconhece o caso por esse documento aberto e não pelo texto do erro, avisa uma vez (`Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.`), espera o salvamento (`shouldWriteSettings`) e grava de novo ao salvar. Nunca salva nem reverte o arquivo. |
| Owned entry | (não aparece) | `registry` (de `EntriesPlan`) | Uma label entry ou uma lock entry que a extensão gravou e cujo valor ainda é o que ela gravou. Fica registrada na state folder, em `vscode-settings.json` (`customLabels` e `readonlyInclude`). Qualquer outra entrada é do usuário e fica intocada. |
| File item | o item Arquivo da status bar (`$(circle-filled) 101 · billing-api`; na Reference, `$(lock) REF · billing-api · main · read-only`) | `FileItem`, `fileItemOf` | O item da status bar que diz de quem é o arquivo da aba ativa. Some quando o arquivo não é de nenhuma Sub-task nem de uma Reference. |
| Indicators | `↓3 ●2` | `indicators` | A sequência de marcas de estado de um worktree, na ordem fixa do `DESIGN.md`, a mesma na linha da Sub-task e no item Arquivo. Worktree em dia não tem nenhuma. A gravidade mais alta entre elas pinta o rótulo da linha. |
| Open diff | `Open diff` | `OPEN_DIFF`, `FileDiff` | O botão da linha `changedFile`, e o clique nela: abre o editor de diff do arquivo, com o último commit à esquerda e o arquivo do worktree à direita. Título da aba: `late-fee.ts · 101 (last commit ↔ disk)`. Arquivo novo abre com o lado esquerdo vazio, apagado com o direito vazio, e renomeado com o caminho antigo à esquerda. Se o último commit não pode ser lido, sai o aviso `Could not open the diff of {caminho} in {repo} ({shortKey}).` e nada abre. |
| Last commit | `last commit` (no título do diff) | `lastCommit`, `readCommittedFile` | O commit em que a branch do worktree está (`HEAD`), sem o que ainda não foi comitado nem o que está no stage. É o lado esquerdo do diff. |
| Left side | (o lado esquerdo do diff) | `DiffLeft`, `LEFT_SCHEME` | O que o diff mostra à esquerda: o arquivo como o último commit o guarda, ou nada (`empty`) para um arquivo novo. Chega ao VS Code por um sistema de arquivos somente leitura da extensão, no esquema `ticketree-commit`. O mesmo esquema dá o lado direito vazio (`DiffRight`, endereço de `rightAddress`) de um arquivo apagado. |
| Where am I | `Where am I` | a view `ticketree.whereAmI` | A view do topo da sidebar que lista as cópias do arquivo ativo. Ao lado do nome, o número de cópias: `2 copies`, `1 copy`. Sem arquivo de um repo, fica sem linhas e diz `Open a file from a repo to see its copies.` |
| Active file | `src/late-fee.ts  in billing-api` | linha `activeFile` | O arquivo da aba ativa; numa aba de comparação, o do lado direito. A linha tem o caminho relativo ao repo e `in {repo}`, aponta para o arquivo de verdade (ícone do tema, sigla, cor da Story e letra do Git, que é do VS Code Git) e fica sempre aberta: o id dela muda a cada troca de arquivo ativo, para reabrir mesmo depois de fechada (`nextStretch`). O clique não faz nada. |
| Copy | `101`, `REF` | linhas `copySubtask` e `copyReference`; `SubtaskCopy`, `ReferenceCopy`, `FileCopies` (`readFileCopies`) | Um arquivo de mesmo caminho relativo ao repo, no mesmo repo, num worktree ou na Reference. A cópia em que o arquivo não existe não conta. Vêm em ordem do número da short key, depois da chave inteira, e a `REF` por último. A `copySubtask` da aba ativa começa com `this tab`. |
| Same as REF, Differs from REF, Not in REF | `same as REF`, `differs from REF`, `not in REF` | `Comparison`: `same`, `differs`, `notInReference` | O que uma cópia de Sub-task é em relação à da Reference, byte a byte, pelo que está salvo no disco. Sem Reference no repo, ou com uma das duas cópias ilegível, a cópia não diz nada. Uma Reference fora da default é comparada como está no disco. |
| Compare with Reference | `Compare with Reference` | `COMPARE_COPY` (`ticketree.compareCopy`, nas linhas), `COMPARE_WITH_REFERENCE` (`ticketree.compareWithReference`, no topo do editor) | Abre um diff com a cópia da Reference à esquerda e a do worktree à direita, numa aba de prévia, na linha do cursor: `late-fee.ts (REF ↔ 101)`. |
| Open in Reference | `Open in Reference` | `OPEN_IN_REFERENCE` (`ticketree.openInReference`) | O botão do topo do editor que abre a cópia da Reference do arquivo ativo, na linha do cursor. Junto com "Compare with Reference" do topo, só vale quando o arquivo ativo é de uma Sub-task e existe na Reference (a chave de contexto `REFERENCE_COPY_KEY`, `ticketree.activeFileHasReferenceCopy`). |
| Open | `Open` | `OPEN_COPY` (`ticketree.openCopy`) | O botão e o clique da linha de cópia: abre aquela cópia na coluna ativa, como prévia, na linha do cursor do editor ativo; se a cópia tem menos linhas, na última (`targetLine`). |

## A confiança no workspace

| Termo | Na interface | No código | O que é |
|---|---|---|---|
| Restricted Mode | `Ticketree is off in Restricted Mode.` | `workspace.isTrusted` falso; chave de contexto `isWorkspaceTrusted` | O modo em que o VS Code abre uma pasta ainda não confiável. Nele, o Ticketree mostra o ícone e o texto nas três views e não faz mais nada: não lê, não roda `git`, não grava e não avisa. A extensão declara `supported: 'limited'` em `capabilities.untrustedWorkspaces`. |
| Workspace trust | `Manage Workspace Trust` | `workspace.onDidGrantWorkspaceTrust`; o comando `workbench.trust.manage` | A confiança que o usuário dá à pasta, na tela do VS Code. O botão das views abre essa tela. Ao ser concedida, o Ticketree liga inteiro na mesma janela, uma vez, sem recarregar (`start`). |

## O projeto

| Termo | No código | O que é |
|---|---|---|
| Núcleo | `src/core` | Regras e modelos, sem `vscode` e sem Node. |
| Adaptador | `src/node` | Quem fala com o disco, o `git` e o `gh`. |
| Camada fina | `src/vscode` | O único lugar que importa `vscode`. |
| Port | um `interface` no núcleo | O que o núcleo pede ao mundo de fora. Os adaptadores implementam; os testes imitam. |
| Disk port | `DiskPort` | O port pelo qual o núcleo lista pastas, lê e grava arquivos de texto, lê um arquivo em bytes (`tryReadBytes`, que separa o arquivo que não existe do que existe e não se lê) e pergunta se um caminho é pasta. |
| Git port | `GitPort` | O port pelo qual o núcleo pergunta ao `git`: se uma pasta é a raiz de um worktree, qual é a branch atual de um worktree, o estado de um worktree (`readWorktreeStatus`, que traz também o commit do worktree e o de `origin/<default>`) e o estado de uma Reference (se é a raiz de um clone, a branch, a default, se há alteração local, quantos commits locais ela tem na default e se é raso), onde ficam as pastas do git de um worktree (a própria e a que o clone compartilha), para o vigia saber o que ouvir, o conteúdo de um arquivo no último commit de um worktree, em bytes (`readCommittedFile`), a busca de uma pasta (`fetch`), o avanço de uma Reference (`advanceReference`), a prévia de conflito de um worktree contra `origin/<default>` (`previewConflicts`) e o Pull de um worktree (`pull`), que lê a branch dele na hora e roda `git merge --ff-only --no-autostash origin/<branch>`. |
| Row | `Row` | Uma linha da árvore como dado puro, devolvida pelo núcleo com os campos do C4: rótulo, destaque, descrição, ícone, cor, tooltip, tipo, abertura, filhos e, na linha `changedFile`, o diff que ela abre e, nas linhas de cópia, o que "Open" e "Compare with Reference" abrem (`copy`), e, na linha `subtask` com worktree, o que "Sync this repo" busca (`sync`) e, na `subtask.behindRemote`, o que "Pull" leva (`pull`), e, nas linhas `issueLink` e `docLink` com link, o endereço que o clique abre (`link`), e, em toda `subtask` com issue URL base que vale, o que `Open in Jira` abre (`jira`), e, na `docLink`, a Story do link (`docLinkStory`). A camada fina só a converte em `TreeItem`. |
| Simulador | `sim/` | Uma página web que imita o VS Code e desenha o que a camada fina registrou. É o que a captura de tela fotografa. Não é o produto. |
| Sandbox | `scripts/sandbox.ts` | Um workspace de mentira, com repos, remotos locais e Stories, criado por script para os testes. |
