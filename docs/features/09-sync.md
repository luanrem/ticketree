# 09: Sync

## O que é

Um clique busca as novidades do remoto, leva cada Reference para o ponto mais novo da default e refaz as contas de todos os worktrees. Você escolhe o alcance: todos os repos, os de uma Story ou o de uma Sub-task. Nada do que você ou uma sessão está editando muda.

## Como deve ser

Vale o que o dono decidiu no planejamento (ver "Decisões do planejamento").

- O Sync aparece em três lugares, com o mesmo ícone `sync` e um tooltip por alcance. No título da view `Stories`, "Sync all repos" busca todos os repos. Na linha `story`, "Sync this Story" busca os repos de todas as Sub-tasks dela, com worktree ou sem, e é o primeiro botão. Na linha `subtask` com worktree, "Sync this repo" busca o repo dela e é o último botão. Só "Sync all repos" está na paleta de comandos.
- Um repo é um nome da lista de Reference ou o nome da pasta de um worktree. A busca roda na Reference, quando o git a confirma como clone; senão, no primeiro worktree do repo, na ordem das Stories e das Sub-tasks; senão o repo não é buscado e não conta no total.
- Buscar um repo recalcula todos os worktrees daquele repo, mesmo os de outras Stories.
- As buscas vão para uma fila única, com cada pedido no fim e os repos dele em ordem alfabética. Nunca há duas buscas ao mesmo tempo, e um repo que já está na fila não entra de novo.
- Depois de buscar um repo, a Reference dele avança até a default do remoto, só por fast-forward, e só se estiver na default, sem alteração local e sem commit local. Reference em alerta não é tocada. Se o avanço falha, só o canal de saída recebe a linha, e o próximo Sync tenta de novo.
- Depois disso, a Reference e os worktrees daquele repo são relidos. A próxima busca só começa quando isso termina, e a tela muda a cada repo.
- Enquanto roda, as views `Stories` e `Reference` mostram a barra de progresso nativa (C2) e o item Busca da status bar (C8) mostra `$(sync~spin) Syncing {i} of {n}`, sem tooltip. Um Sync pedido no meio de outro só aumenta `{n}`. Quando a fila esvazia, o item não some: passa a `fetched just now`, com o tooltip `Sync all repos`, se todos os repos que contam foram buscados (um `Sync all repos`); depois de um `Sync this repo` ou `Sync this Story`, ele mostra a hora mais antiga entre eles (nota da feature 10: a rodada termina em `Syncing {n} of {n}` e o item só troca de texto na primeira leitura da hora feita depois dela; o item só some sem repo para buscar e sem rodada, C8).
- Ao terminar, o resumo no cabeçalho da view `Reference` reflete o estado novo.
- Quando a busca de um repo falha, ele vira `no access`: uma linha `referenceAlert` com esse motivo, o erro do git no tooltip e o botão "Diagnose", que abre o canal de saída com o repo, o comando e o erro inteiro. As Sub-tasks daquele repo ganham o indicador `no access`, na cor de Erro. Os outros repos seguem normalmente, e o Sync não mostra aviso de erro por causa disso.
- Uma busca que passa de 2 minutos é interrompida e vira `no access` com `timed out after 2 minutes`. O git nunca para para pedir senha.
- Uma busca que dá certo depois limpa o `no access`, e recarregar a janela também o esquece: nada dele é gravado.
- Uma Reference na default com um commit que o remoto não tem fica em alerta com `local commits`, sem botão, em toda leitura, mesmo sem Sync.
- Nenhum token aparece na tela nem no canal de saída: usuário e senha de endereço saem do erro do git.
- O Sync não pede confirmação, porque só muda o que ninguém edita. Ele nunca toca em arquivo, índice ou branch de um worktree.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] O título da view `Stories` tem o botão `sync` com o tooltip `Sync all repos`. A linha `story` tem `sync` "Sync this Story" como primeiro botão. A linha `subtask` com worktree tem `sync` "Sync this repo" como último botão. (teste da camada fina)
- [x] "Sync all repos", com o sandbox padrão, busca cada um dos 6 repos exatamente uma vez, e em nenhum momento há duas buscas rodando. (teste do núcleo, com o port de git imitado)
- [x] Dois pedidos de "Sync all repos" seguidos, sem esperar o primeiro acabar, resultam em 6 buscas, não em 12. (teste do núcleo)
- [x] "Sync this Story" na Story 200 busca só `web-app` e `shared-types`. (teste do núcleo)
- [x] "Sync this repo" na Sub-task `ACME-201` busca só `web-app` e recalcula todos os worktrees de `web-app`, inclusive um criado pelo teste para `ACME-102`. (teste do adaptador, com o sandbox)
- [x] Depois que o teste acrescenta um commit à `main` do remoto de `billing-api` e roda o Sync, a Reference de `billing-api` está nesse commit e a descrição de `ACME-101` passa de `↓3 ●2` para `↓4 ●2`. (teste do adaptador, com o sandbox)
- [x] Depois do Sync, os dois arquivos staged de `ACME-101` continuam staged, com o mesmo conteúdo, e a branch dela está no mesmo commit. (teste do adaptador, com o sandbox)
- [x] Uma Reference em que o teste alterou um arquivo não avança: fica no mesmo commit e a alteração continua lá. (teste do adaptador, com o sandbox)
- [x] A Reference de `admin-tools` continua na branch `ACME-104-audit-log`, no mesmo commit. (teste do adaptador, com o sandbox)
- [x] A busca de `legacy-reports` falha, e os outros 5 repos terminam. Surge uma linha `referenceAlert` de rótulo `legacy-reports`, descrição `no access`, tooltip com `no access` e, por último, a primeira linha do erro do git e o botão `question` "Diagnose". Nenhum aviso de erro é mostrado. (teste da camada fina, com o sandbox)
- [x] Antes do primeiro Sync, o resumo da view `Reference` é `5 up to date, 1 needs action`. Depois, é `4 up to date, 2 need action`. (teste da camada fina, com o sandbox)
- [x] Durante um Sync de 6 repos, o item Busca mostra, em ordem, de `$(sync~spin) Syncing 1 of 6` a `$(sync~spin) Syncing 6 of 6`. (teste da camada fina)
- [x] O Sync não abre nenhuma confirmação. (teste da camada fina)
- [x] O simulador tem os cenários `sync-progress` e `sync-no-access`, e `pnpm shot` grava as imagens deles. (captura do simulador)

## Decisões já tomadas

- Sync, Pull e Update são três verbos, com nomes e ícones diferentes, porque o risco é diferente. O Sync é o único que não mexe em arquivo de ninguém.
- Uma busca por repo, em fila. No sandbox, seis buscas paralelas no mesmo repo falharam em cinco.
- O Sync na Sub-task busca o repo dela e recalcula todos os worktrees daquele repo, porque os worktrees dividem o mesmo clone (ADR 0001).
- A Reference só avança limpa e na default. Fora disso ela é um alerta, e alerta não se conserta sozinho.
- A extensão usa o token que o ambiente entrega. Onde ele não alcança, a linha mostra `no access` e o resto segue (ADR 0008).
- Não existe "update all": o Sync nunca faz merge em worktree (ADR 0007).
- Os comandos confirmados estão em `docs/reference/git-commands.md`.
- O Sync não pede confirmação.
- O resumo de antes é `5 up to date, 1 needs action`, no singular, como o C2 manda; o documento dizia `1 need action`.
- O `DESIGN.md` já listava `local commits` e `no access` entre os motivos de alerta; o documento dizia que ele só tinha três.

## Testing Decisions

- **O que buscar (núcleo):** `reposToSync`, por tabela: o sandbox dá os 6 repos; a Story `ACME-200` dá `web-app` e `shared-types`; a `ACME-100` dá `billing-api` e `web-app`, este sem worktree; a `ACME-201` dá `web-app`; um repo de fora da lista com worktree é buscado pelo primeiro worktree; um nome da lista que não é repo, sem worktree, fica fora.
- **A fila (núcleo):** `SyncQueue`, com um port imitado que registra o começo e o fim de cada busca: 6 repos, cada um uma vez, nunca duas buscas abertas; dois "Sync all repos" seguidos dão 6 buscas; o total cresce com um pedido no meio; a rodada seguinte recomeça em `1`; a falha de um repo não para os outros; o passo de um repo termina depois das releituras; a trava tem uma nova tentativa e depois só a linha.
- **Motivos, indicadores e segredo (núcleo):** `local commits` e `no access` na ordem do C4, o tooltip com o erro por último, `referenceAlert.noAccess` também quando não é o primeiro motivo, o pedaço `no access` com gravidade Erro (inclusive com clone raso), e a limpeza do usuário e da senha dos endereços.
- **Busca, avanço e falha (adaptador e camada fina, contra o sandbox):** cada caso aponta o arquivo que o confere. `src/node/git-sync.test.ts` (o adaptador, com o sandbox): a busca na Reference e na pasta de um worktree, com as refs novas vistas pelo clone e pelos outros worktrees; a Reference de `admin-tools` levada ao commit novo, com os arquivos dele; `docs-site`, raso, avançando por fast-forward; uma Reference com commit local, ou com arquivo alterado, que não avança (sem mudar o commit, o arquivo nem a lista de stash); `legacy-reports` falhando com a primeira linha do erro e depois o erro inteiro; o tempo limite e a trava de outra busca. `src/vscode/sync.test.ts` (a camada fina, com os adaptadores de verdade e o sandbox): "Sync this repo" na `ACME-201` busca só `web-app` e recalcula os worktrees dele, inclusive um criado para `ACME-102`; um commit novo na `main` do remoto de `billing-api` leva a Reference até ele e `ACME-101` de `↓3 ●2` a `↓4 ●2`, com os dois arquivos staged e a branch dela como estavam; a Reference com arquivo alterado, ou com commit local, não é tocada; `admin-tools` continua na branch dela, e o "Sync all repos" segue depois de `legacy-reports`. `scripts/sandbox.test.ts` confere só o sandbox: os estados de `ACME-101`, `ACME-201` e `ACME-202`, e que a busca de `legacy-reports` falha. Os casos que o sandbox não traz estão em `fixtures/README.md`, "O que o sandbox não traz".
- **Botões, progresso e alerta (camada fina):** com a imitação do `vscode` (`window.withProgress` com local de view foi acrescentado a ela, com teste). Confere os botões e a paleta, a linha `legacy-reports` e o "Diagnose", os resumos antes e depois, a sequência do item Busca, a barra pedida nas duas views, a ausência de confirmação e de aviso, e que a falha do avanço só vai para o canal de saída.
- **Simulador:** os cenários `sync-progress` e `sync-no-access`; `pnpm shot` grava as imagens deles. As imagens de `stories-basic` e de `reference-basic` mudaram por causa dos botões novos. É apoio a quem revisa.
- **Não se testa:** a barra de progresso nativa desenhada pelo VS Code, e o GitHub de verdade. Não há teste dentro do VS Code de verdade para esta feature: o dono confirmou que cada critério é verificado onde o documento diz.
- **Só o dono testa à mão:** o roteiro está em `docs/validation/09-sync.md` e as pendências em `docs/reference/manual-checks.md`: rodar o Sync no Codespace, com o token que ele entrega, e anotar quais repos ele alcança e quanto demora com todos os repos; que nenhum pedido de senha ou de login aparece; a barra de progresso nas duas views; o Diagnose abrindo o canal; o `no access` sumindo ao recarregar a janela.

## Decisões do planejamento

O planejamento (SOF-97) respondeu os três itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu num cartão de 18 perguntas em 2026-12-02 e, ao ler o código, outras cinco escolhas apareceram e ele as decidiu num segundo cartão, na mesma issue. Ele seguiu a recomendação em todas as respostas. Nada da feature tinha sido implementado antes dos cartões, então nenhuma resposta gerou ticket de correção.

1. **O "Diagnose"** abre o canal de saída `Ticketree` com o repo, o comando (`git fetch --prune origin`) e o erro inteiro do git. Nunca mostra conta nem token. A conta que o ambiente usa ficou fora (ver "Fora do escopo").
2. **`local commits`:** a Reference na default com commit que o remoto não tem fica em alerta, sem botão.
3. **`local commits` em toda leitura**, mesmo sem Sync.
4. **O item Busca** da status bar some quando o Sync termina, até a feature 10. Registro da decisão da época: desde a feature 10 ele não some, e a fila que esvazia o leva a `fetched just now` (a feature 13 acertou o "Como deve ser" e o `DESIGN.md`).
5. **O `no access` é esquecido** quando a janela recarrega.
6. **"Sync this Story"** busca o repo de todas as Sub-tasks da Story, com ou sem worktree.
7. **Repo com worktree fora da lista** de Reference entra no Sync, buscado pelo worktree.
8. **Nome da lista que não é repo** fica fora do Sync e fora do total.
9. **Um Sync no meio de outro** faz o total crescer: uma fila, um contador.
10. **As linhas e o resumo** da view `Reference` mudam a cada repo buscado.
11. **A barra de progresso** aparece nas views `Stories` e `Reference`.
12. **O avanço que falha** por outro motivo vai só para o canal de saída e é tentado no próximo Sync.
13. **O tooltip da linha `no access`** traz os motivos, um por linha, e a primeira linha do erro por último.
14. **O "Diagnose" aparece** sempre que há `no access`, mesmo quando não é o primeiro motivo.
15. **Uma busca que trava** é interrompida em 2 minutos e vira `no access` com `timed out after 2 minutes`. O git roda sem poder pedir senha (`GIT_TERMINAL_PROMPT=0`).
16. **O item `Syncing…` não tem tooltip.**
17. **Onde testar:** núcleo, adaptador contra o sandbox, camada fina com a imitação do VS Code e os dois cenários do simulador. Sem teste dentro do VS Code de verdade.
18. **Quando escrever:** a spec saiu primeiro e os tickets só quando a feature 08 terminou.
19. **Clone raso:** num worktree de clone raso o `no access` aparece depois de `shallow` (`●1 shallow no access`), porque não é uma contagem.
20. **O canal de saída** recebe uma linha curta a cada busca que falha (`{caminho onde a busca rodou}: {primeira linha do erro}`), e o bloco inteiro do repo é escrito no fim do canal na hora do clique em "Diagnose".
21. **A paleta:** "Sync all repos" também fica na paleta de comandos, com o mesmo título. Os outros três comandos ficam fora dela.
22. **A ordem:** cada pedido entra no fim da fila, com os repos dele em ordem alfabética, sem contar maiúsculas e minúsculas, a da view `Reference`.
23. **A trava:** uma busca que esbarra na trava de outra busca do mesmo repo (o autofetch do Git do VS Code, por exemplo) é tentada de novo uma vez, depois de 5 segundos. Se esbarrar de novo, só uma linha vai para o canal de saída, sem `no access`, e o repo é tentado no próximo Sync. A origem é a feature 08, que pede ao VS Code Git que abra o repositório de cada worktree.
24. **Os testes** dessas respostas ficam nos mesmos lugares do resto do Sync.
25. **A spec** foi atualizada com as respostas do segundo cartão, e os tickets saíram quando a feature 08 terminou.

Consequências diretas das respostas:

- De onde cada repo é buscado: da Reference quando o git a confirmou como clone, senão do primeiro worktree, senão não é buscado. Isso junta as respostas 6, 7 e 8.
- O passo de um repo inclui as releituras, e a próxima busca espera por elas: é o que faz a tela mudar a cada repo (resposta 10).
- `local commits` só conta na default conhecida, contra o `origin/<default>` guardado. É o mesmo caso em que o fast-forward falharia, e por isso essa Reference, já em alerta, nunca chega a tentar.
- "Nunca mostra token" vira a limpeza de usuário e senha dos endereços em todo erro do git que vai para a tela ou para o canal.
- O `no access` de um repo de fora da lista só aparece nas Sub-tasks, porque ele não tem linha de Reference.
- O clique no item `Syncing…` roda "Sync all repos", como o C8 já dizia, e só aumenta a rodada.
- Clone raso não é alerta, e por isso a Reference rasa também avança.
- Os textos de tela entraram no `DESIGN.md` (C2, C4, C5, C8 e C11), os comandos de git em `docs/reference/git-commands.md` e os termos no `GLOSSARY.md`: Sync scope, Sync queue, Advance the Reference, Local commits, No access, Diagnose e Fetch lock.

## Correções da rodada de 2026-12 (SOF-196)

Os achados da revisão da feature 09 (SOF-92) viraram uma parte da feature de correções SOF-196, que não tem documento próprio: o que ela mudou fica aqui. O dono decidiu em 2026-12-08, no grill da SOF-204. Esta rodada não tem roteiro de validação nem linha nova no índice; os roteiros `docs/validation/06-where-am-i.md` (passo 25) e `docs/validation/09-sync.md` (passo 24) só acertaram o texto da paleta.

1. **Todo comando do Ticketree aparece na paleta como `Ticketree: {título}`** (SOF-117, SOF-228, PR #95). Corrige a resposta 21: o comando é `Ticketree: Sync all repos` na paleta, e o título continua `Sync all repos` no botão do título da view `Stories` e no tooltip. Todo comando do manifesto declara `category: "Ticketree"`, inclusive os que ficam fora da paleta, e um teste do manifesto confere cada um; um comando novo que vá para a paleta já sai com o prefixo. A página do simulador mostra a categoria na paleta, como o VS Code, e continua só com o título nos botões. O mesmo vale para `Ticketree: Open in Reference` e `Ticketree: Compare with Reference` da feature 06. A regra está em C3 do `DESIGN.md`, e o fato em `docs/reference/settings.md` e `docs/reference/vscode-api.md`. O que só um VS Code de verdade mostra, o prefixo na paleta e a falta dele nos botões e nos tooltips, entrou em `docs/reference/manual-checks.md`.
2. **O botão Diagnose em `admin-tools` saiu da lista do que o dono confere à mão** (SOF-119, SOF-228, PR #95). O exemplo tem a busca de `admin-tools` funcionando, como o roteiro do Sync (passo 14) diz. O caso, se a busca falhasse, continua provado pelo teste da camada fina.
3. **A busca aceita saída de qualquer tamanho** (SOF-118, SOF-227, PR #93). Antes, uma busca que escrevia mais de 1 MB (um remoto com milhares de tags novas) era encerrada pelo limite de saída do Node e aparecia como `timed out after 2 minutes` sem ter passado do tempo. O adaptador roda a busca com `maxBuffer` infinito, como o Pull, a prévia e a leitura de arquivo. Só o tempo limite de 2 minutos encerra uma busca, e o Diagnose de uma busca encerrada pelo tempo continua só com `timed out after 2 minutes`. Uma busca com muita saída que falha mostra a primeira linha do que o git escreveu, no tooltip e no canal, e o erro inteiro no Diagnose, como qualquer busca que falha. A trava de outra busca continua reconhecida. Está em `docs/reference/git-commands.md`, linha "Buscar".
4. **A linha do canal do erro que escapa da busca na fila é uma linha só e sem segredo** (SOF-189, SOF-231, PR #97). Ver "Mudanças das correções das correções da feature 11".
5. **O glossário e o vocabulário** (SOF-115, SOF-120, SOF-234, PR #100). A linha "Reference status" do `GLOSSARY.md` diz que a Reference em dia é a que é repo, está na default, sem alteração local e **sem commit local**, o que bate com o alerta `local commits`. Os nomes de teste e os comentários do código (`src/`, `sim/`, `scripts/`, `test-in-vscode/`) usam `fetch item` e `file item`, os nomes do código, e não "item Busca" e "item Arquivo"; o teste do cenário `sync-no-access` passou a se chamar `shows no message, no bar of progress and no fetch item after the Sync`, nome que a rodada de 2026-12 (SOF-245, abaixo) trocou, porque o teste confere que o item aparece parado. Os documentos em português continuam com os termos em português.

## Correções da segunda rodada de 2026-12 (SOF-245)

Quatro achados da revisão da SOF-196 viraram a feature de correções SOF-245, que não tem documento próprio: o que ela mudou fica aqui. O dono decidiu em 2026-12-09, no grill da SOF-246, na triagem SOF-242. Esta rodada não tem roteiro de validação nem linha nova no índice: o roteiro de `docs/validation/09-sync.md` continua como está, e as features de origem continuam "entregue". Nenhuma tela muda, e não há cenário novo do simulador. Tickets: SOF-250 (PR #107), SOF-251 (PR #106) e SOF-252 (PR #105). As partes da SOF-239 e da SOF-238 que tocam as features 11 e 12 estão nos documentos delas.

1. **Nenhum pedido do adaptador ao git tem o limite de 1 MB de saída** (SOF-237, SOF-250, PR #107). Depois de a SOF-227 tirar o limite da busca (correção 3 acima), o avanço da Reference e a leitura do worktree ainda rodavam com o padrão do Node. Um `merge --ff-only` que escreve mais de 1 MB (o resumo das mudanças de uma atualização enorme) era encerrado no meio, o Sync relatava uma falha que o git não teve e a pasta podia ficar no meio do checkout; o `status` de um worktree com dezenas de milhares de arquivos novos virava erro de leitura na linha da view `Stories`; e a leitura da Reference, que o achado não citava, falhava do mesmo jeito. Agora o pedido comum de `src/node/git.ts` roda com `maxBuffer` infinito, num lugar só e com o comentário do motivo, e nenhuma chamada a `git` no adaptador fica sem ele. Só o código de saída do git, ou o tempo limite onde há (a busca, a prévia), decide se deu certo. O avanço da Reference fica sem o limite já aqui, e a feature 13 só o mantém quando mexer no avanço. Está em `docs/reference/git-commands.md`, na linha "Qualquer comando do adaptador com o limite padrão de saída do `execFile`".
2. **Três testes do adaptador provam o limite, com um git de mentira que escreve mais de 1 MB** (SOF-237, SOF-250). O avanço da Reference dá `advanced` quando o `merge` escreve mais de 1 MB e sai 0, e `failed`, com o que o git escreveu, quando sai com falha (`src/node/git-sync.test.ts`); a leitura do worktree dá `read` com todas as entradas quando o `status` escreve 30 000 entradas (`src/node/worktree-status.test.ts`); e a leitura da Reference dá `repo`, com alterações locais, quando o `status --porcelain` escreve mais de 1 MB (`src/node/git.test.ts`). O dono decidiu testar com o git de mentira, no molde dos da SOF-227, e não com um worktree de verdade cheio de arquivos. Com o pedido comum de volta ao limite padrão, os três falham.
3. **O git de mentira dos testes do adaptador mora num ajudante só** (SOF-238, SOF-250, PR #107). Estava copiado em quatro lugares (a prévia de conflito, a busca, o git que conta o `GIT_TERMINAL_PROMPT` da busca e o do Pull), com dois nomes. Agora `fakeGit(folder, body, base)`, em `src/node/fake-git.ts`, só de teste e nunca importado pela extensão, grava o script como um `git` executável numa pasta nova dentro da pasta do teste e devolve o ambiente de base com essa pasta na frente do `PATH` da máquina. Devolve o ambiente, e não o adaptador, porque cada teste cria o adaptador com as próprias opções. Os dois testes que deixavam o git de mentira sozinho no `PATH` (o do `GIT_TERMINAL_PROMPT` da busca e o do Pull) passaram a ter os programas da máquina atrás dele, sem mudar nenhuma asserção. A feature 13 usa o ajudante quando reescrever o avanço.
4. **O teste do Sync sem acesso diz o que confere** (SOF-240, SOF-252, PR #105). O dono decidiu na triagem que vale o comportamento: o item da busca fica parado em `fetched just now` depois do Sync. O teste do cenário `sync-no-access` se chama `shows no message and no bar of progress after the Sync, and the fetch item at fetched just now`, e o comentário do cenário antes do Sync diz que o Sync de tudo roda até o fim, a fila esvazia, as barras de progresso somem e o item da busca mostra `fetched just now`. As asserções, o cenário e a captura não mudam.
5. **O que ficou para a feature 13:** o "Como deve ser" deste documento (item 4, que diz que o item Busca some quando o Sync termina, até a feature 10) e o que o `DESIGN.md` ainda disser sobre isso não foram mexidos aqui. A feature 13 acertou: o "Como deve ser" e a decisão 4 dizem agora que o item passa a `fetched just now`, com a nota da feature 10, e o C8 do `DESIGN.md` descreve o item desde a feature 10.

## Em aberto

Os três itens do grill foram respondidos (ver "Decisões do planejamento"). Sobram só as conferências que dependem do VS Code de verdade e do dono, em `docs/validation/09-sync.md` e `docs/reference/manual-checks.md`: o Sync no Codespace, a barra de progresso nas duas views, o Diagnose abrindo o canal, o `no access` sumindo ao recarregar a janela e o vermelho de erro nos dois temas.

## Fora do escopo

- A busca automática e o texto `fetched {n} min ago` (`10-background-refresh`).
- A prévia de conflito e o estado do PR, que se penduram neste recálculo (`11-conflict-preview`, `16-pr-status`).
- Pull e Update, que mexem em worktree.
- Trocar as chamadas da extensão para o login do usuário (`own-github-login.md`).
- Completar clone raso (`unshallow.md`).
- Mostrar no Diagnose a conta que o ambiente usa.
- Um botão "View diff" em `local commits`, ou qualquer conserto da Reference.
- Gravar o `no access` entre janelas.
- Tooltip no item `Syncing…`.
- Aviso de erro na tela para busca ou avanço que falhou.
- Teste dentro do VS Code de verdade.

## Depende de

- `01-stories-tree`: as linhas `story` e `subtask`.
- `03-reference`: a view `Reference`, o resumo dela e a linha `referenceAlert`.
- `04-worktree-status`: o recálculo dos indicadores.
