# 26: Update picker

## O que é

Numa Story com várias Sub-tasks atrasadas, "Update…" abre uma lista para você escolher quais atualizar agora. As que não têm conflito já vêm marcadas. Você atualiza um pedaço da família sem abrir Sub-task por Sub-task, e nunca tudo às cegas.

## Como deve ser

- O menu da linha `story` (o botão `ellipsis` "More…" e o menu de contexto) ganha a entrada `Update…`, a primeira do menu de contexto. O "More…" é criado por esta feature, com ela como único item.
- Ela abre um seletor (C12) de múltipla escolha, com o título `Update {shortKey da Story} with the default branch` e o texto de ajuda `Pick worktrees`. O seletor abre na hora, ocupado, e relê os worktrees da Story e a prévia, sem buscar na rede, antes de listar.
- A lista só traz worktrees de Sub-tasks daquela Story que estão atrás da default, em ordem de número e, dentro de cada Sub-task, o principal e depois os extras em ordem alfabética.
- Cada item tem o rótulo da linha da árvore (`101 billing-api`) e, na descrição, o pedaço `↓` com a prévia (`↓3 · no conflicts`).
- As sem conflito já vêm marcadas. As com conflito, e as sem prévia, vêm desmarcadas, e você pode marcar sabendo o que vem.
- O worktree atrasado que não pode ser atualizado agora (HEAD solto, alteração local, clone raso, merge em andamento, ocupado) fica fora da lista, e o texto de ajuda conta quantos e por quê: `Pick worktrees · 1 not available (local changes)`.
- Sem nenhum worktree para atualizar, o seletor mostra `Nothing to update.`, ou `Nothing to update · 1 not available (local changes)`.
- OK sem nada marcado, Esc e clicar fora não fazem nada. Com itens marcados, a confirmação: a do Update da linha para um só, e uma só, `Update {n} worktrees?` (C13), com uma linha por worktree, para vários.
- Confirmado, todos os escolhidos ficam em `updating…` e rodam um por vez, na ordem da lista, cada um como no `25-update`, por uma fila só para todo Update da janela. Se um parar em conflito, ele fica com "Abort update" e "Finish update", e os outros seguem. Um que falha por erro não para os outros. Um que ganhou um motivo de ficar fora antes da vez é pulado, com um aviso. Cada um tem o próprio "Undo update". Não há aviso de resumo.
- Não existe "update all" de um clique: o seletor sempre abre, mesmo com um item só.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura, a não ser os cenários. Cada critério é verificado pelo teste que diz, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. A lista é a da spec (SOF-597), que refinou a deste documento com as decisões do planejamento. "Sandbox" é o exemplo de `pnpm sandbox`, montado pelo teste; o teste desfaz o que fez, e o sandbox não muda.

- [x] O menu da linha `story` tem a entrada `Update…`, com as reticências em U+2026. (teste da camada fina)
- [x] Na Story 200 do sandbox, o seletor tem o título `Update 200 with the default branch`, o texto de ajuda `Pick worktrees` e aceita mais de uma escolha. (teste da camada fina)
- [x] Na Story 200, a lista tem um item só: rótulo `201 web-app`, descrição `↓5 · conflict in 2 files`, desmarcado. `ACME-202` não aparece. (teste da camada fina, com o sandbox)
- [x] Numa Story com duas Sub-tasks limpas e atrasadas, uma sem conflito e uma com, a sem conflito vem marcada, a com conflito desmarcada, em ordem crescente de número. (teste do núcleo)
- [x] Nenhum item do seletor de uma Story é Sub-task de outra Story. (teste do núcleo)
- [x] Numa Story sem Sub-task atrasada, o seletor mostra `Nothing to update.` e nenhuma confirmação aparece. (teste da camada fina)
- [x] Fechar o seletor sem dar OK não muda nada e não abre confirmação. (teste da camada fina)
- [x] Com dois itens escolhidos, exatamente uma confirmação antes de qualquer merge, com uma linha de detalhe por worktree. Cancelar não muda nada. (teste da camada fina)
- [x] Confirmando com dois itens, os dois worktrees são atualizados, e em nenhum momento há dois merges rodando. (teste do núcleo, port imitado)
- [x] Se o primeiro para em conflito, o segundo é atualizado mesmo assim, e o primeiro fica com o merge em andamento. (teste do adaptador, com o sandbox)
- [x] O manifesto não tem comando que atualize todas as Sub-tasks de uma Story sem abrir o seletor. (teste da camada fina)
- [x] O simulador desenha o seletor, tem os cenários `update-picker` e `update-picker-empty`, e `pnpm shot` grava as duas imagens de cada, como nos desenhos do `DESIGN.md`. (captura do simulador)

Os das decisões do planejamento:

- [x] Na Story 100, a 101 com arquivos no stage fica fora e o texto é `Nothing to update · 1 not available (local changes)`. (teste da camada fina, com o sandbox)
- [x] Os motivos `merging` e `busy`, e vários motivos juntos, saem contados e na ordem. (teste do núcleo)
- [x] Um worktree de clone raso conta como `shallow clone` mesmo sem `↓`; um com merge em andamento conta como `merging` mesmo sem `↓`; um HEAD solto atrasado fica fora e conta como `detached HEAD`, o primeiro na ordem. (teste do núcleo)
- [x] Item sem prévia: descrição `↓5`, desmarcado; na confirmação, `conflicts not checked`. (teste do núcleo)
- [x] Uma Sub-task com dois worktrees atrasados dá dois itens, o principal primeiro. (teste do núcleo)
- [x] OK sem marcados, Esc e clicar fora não abrem confirmação nem mudam nada. (teste da camada fina)
- [x] O seletor abre ocupado e só mostra os itens depois da releitura. (teste da camada fina)
- [x] Com um item escolhido, a confirmação é a do Update da linha. (teste da camada fina)
- [x] Desde a confirmação, todos os escolhidos mostram `updating…`, e cada um sai quando o seu termina. (teste da camada fina)
- [x] Um worktree que ganha alteração local antes da vez é pulado com `Update skipped in {repo} ({shortKey}): local changes.`, e os outros seguem. (teste do núcleo)
- [x] Um Update que falha por erro não para os outros. (teste do núcleo)
- [x] O Update da linha pedido durante uma sequência espera na mesma fila. (teste do núcleo)
- [x] Cada worktree atualizado pelo seletor tem o próprio "Undo update": a fila guarda o ponto de cada um, como o Update da linha. (teste do núcleo)
- [x] O "More…" da Story 200 abre o seletor com o título `200 Invoice list filters`, sem texto de ajuda, e o item `Update…`; escolhê-lo abre o seletor do Update. (teste da camada fina)

## Decisões já tomadas

- "Update…" deixa escolher o pedaço: um, alguns ou todos. Foi pedido do autor que a atualização fosse clara e granular.
- Não existe "update all" de um clique. O Update cria commit e pode abrir conflito, então a escolha é sempre explícita.
- A lista só traz as Sub-tasks daquela Story, e as sem conflito já vêm marcadas.
- A prévia aparece antes do clique, na própria lista.
- O seletor segue a regra da linha (feature 11): a Sub-task com alteração local não aparece com prévia, e nunca com `no conflicts`.
- O Update pede confirmação com resumo. Com vários worktrees, uma confirmação só, para não virar uma fila de perguntas.
- Merge e nunca rebase (ADR 0007). O seletor é o nativo do VS Code (ADR 0002).

## Testing Decisions

- **Itens do seletor (núcleo):** função pura (`updatePickerOf`) que recebe a Story, a leitura de cada worktree com a prévia e os worktrees ocupados, e devolve os itens em ordem, com o marcado de cada um e o texto de ajuda. Testada por tabela.
- **Textos da confirmação (núcleo):** `updatePickerConfirmation`, por tabela, com o singular e o plural.
- **A fila (núcleo):** `createUpdateQueue`, com port de git imitado: um por vez, a ordem, a continuação depois de conflito e de erro, o pulo com aviso, o pulo calado, o Update da linha na mesma fila.
- **Seletor, "More…", menu e confirmação (camada fina):** com a imitação do `vscode` e as respostas roteirizadas: OK, Esc, clicar fora, OK sem marcados, cancelar a confirmação, um escolhido e dois. O manifesto: o `Update…` no menu da `story`, o `ellipsis`, os dois fora da paleta, e nenhum comando de atualizar tudo.
- **Dois worktrees de verdade (adaptador, sandbox):** a fila com `ACME-201`, de conflito armado, e `ACME-101`, limpa depois de o teste comitar os dois arquivos, em `src/node/git-update.test.ts`.
- **O simulador:** ganhou o desenho do seletor e dois cenários, `update-picker` (a 202 posta 2 commits atrás da `main` só no simulador) e `update-picker-empty`.
- **Não se testa:** o seletor nativo do VS Code e o menu de contexto desenhado por ele.
- **Só o dono testa à mão:** abrir o `Update…` numa Story de verdade com três repos e conferir a lista contra o terminal (`docs/validation/26-update-picker.md`, parte 7).

## Decisões do planejamento

O planejamento (SOF-606) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-17, em dois cartões: as decisões 1 a 19 no primeiro, e as 20 a 22 no segundo, de retomada, depois da feature 25. A spec (SOF-597) tem o texto completo.

1. **O worktree atrasado que não pode ser atualizado** fica fora da lista, e o texto de ajuda conta quantos e por quê, com os motivos na ordem do tooltip da linha, separados por vírgula, e `merging` para o que está no meio de um Update. (Item 1 de "Em aberto"; a recomendação foi aceita.)
2. **Vazio:** `Nothing to update.`, com a contagem dos que ficaram fora quando há.
3. **OK sem nenhum marcado** é igual a cancelar.
4. **Clicar fora do seletor** fecha e cancela.
5. **Um item por worktree**, inclusive o repo extra: o principal e depois os extras em ordem alfabética.
6. **Sem prévia, desmarcado.**
7. **O seletor relê** os worktrees e a prévia ao abrir, sem buscar na rede, com o indicador de ocupado.
8. **Confirmação de vários:** o texto do guia visual, `Update 2 worktrees?` e uma linha curta por worktree: `101 billing-api: 3 commits, no conflicts`, e não o `3 commits from origin/main, no conflicts expected.` que a recomendação sugeria. (Item 2 de "Em aberto".)
9. **Com um escolhido,** a confirmação do botão Update da linha.
10. **O worktree que muda antes da vez** (ganha alteração local) é pulado com aviso, e os outros seguem.
11. **Todos os escolhidos em `updating…`** desde a confirmação, na ordem da lista, até cada um terminar.
12. **Um Update que falha por erro** não para os outros.
13. **Sem aviso de resumo** no fim.
14. **Uma fila só** para todo Update da janela; o que está na fila ou ocupado fica fora de um novo seletor, como `busy`.
15. **Um "Undo update" por worktree.**
16. **Esta feature cria o botão "More…" da Story,** com uma entrada. (Item 3 de "Em aberto"; a recomendação foi aceita: as próximas features só acrescentam itens.)
17. **O seletor do "More…"** tem o rótulo da Story como título, sem texto de ajuda.
18. **Duas imagens no simulador,** a lista com dois itens e a vazia; o desenho do guia visual passa para a ordem de número.
19. **Os testes ficam onde o documento da feature diz,** e as decisões nos mesmos meios.
20. **O worktree de um clone raso** conta sempre como `shallow clone` entre os que ficaram fora, mesmo sem se saber se está atrasado.
21. **O worktree com merge em andamento** conta sempre como `merging`, mesmo com a linha dele sem o `↓`.
22. **O worktree atrasado num HEAD solto** fica fora e conta como `detached HEAD`, o primeiro na ordem dos motivos, como no tooltip.

Decisões técnicas, decorrentes das respostas:

- **Os motivos** usam o texto da linha da feature 25 depois de `Update unavailable: `, e um worktree com mais de um motivo conta uma vez, pelo primeiro; `busy` vem por último, depois de `merging`.
- **O aviso do pulo** é um aviso comum de C11, sem botão: `Update skipped in {repo} ({shortKey}): {motivo}.`. O worktree que deixou de estar atrás da default antes da vez é pulado sem aviso.
- **A fila é do Update da linha também:** o `update` da feature 25 foi reorganizado para a fila confirmar antes e rodar depois (`runUpdate`); a linha fica em `updating…` desde a confirmação, também esperando a vez.
- **A releitura do seletor** é a mesma da árvore, então as linhas da Story também mudam com ela.
- **O título do "More…"** sem título no issue file é só o `shortKey`, como o rótulo da linha.

## Correções da feature 26 (SOF-653)

Sete achados da entrega (SOF-648, SOF-641, SOF-642, SOF-649, SOF-643, SOF-644 e SOF-650) viraram a feature de correções SOF-653, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-653, SOF-654 (planejamento), SOF-658 (PR #282) e SOF-659 (PR #283). O dono decidiu em 2026-12-17, num cartão do planejamento (SOF-654). Na tela mudam dois avisos novos, em dois casos raros de leitura que falha.

Do dono:

1. **O Update pulado por leitura que falhou tem aviso** (SOF-641, SOF-658). Na vez de um Update na fila, o worktree cuja leitura falhou ou não chegou (a pasta foi apagada, por exemplo) é pulado com `Update skipped in {repo} ({shortKey}): could not read the worktree.`, como `Update skipped in shared-types (202): could not read the worktree.`: aviso comum, sem botão, no formato dos outros pulos. O Update não roda, nada muda no worktree e a fila segue com o próximo. Vale para o Update da linha e para o do seletor. O aviso não escreve no canal de saída: o erro do git vai para lá pela leitura (C5, "Leitura que falhou"). Antes, a linha só saía de `updating…`, calada.
2. **O seletor do `Update…` fecha com aviso de erro quando a releitura falha por inteiro** (SOF-648, SOF-658). Com o seletor aberto, ele fecha e sai `Could not read the worktrees of Story {shortKey}.`, como `Could not read the worktrees of Story 200.`, com o botão `Show output`; o canal recebe `Could not read the worktrees: {primeira linha do erro}` uma vez, e o comando não sai com erro. Antes, o seletor ficava aberto, ocupado e vazio até o Esc, com o erro genérico do VS Code.

Do planejamento, por ser detalhe que não muda o que se vê ou não apaga dado:

3. **Seletor já fechado:** se a pessoa fechou o seletor (Esc, clique fora) antes de a releitura falhar, nenhum aviso aparece, só a linha no canal. É a regra de antes para a leitura que chega depois do Esc.
4. **De onde vem o motivo do aviso de pulo** (SOF-642, SOF-658). O motivo é o primeiro das linhas `Update unavailable: …` do tooltip da linha (feature 25): `detached HEAD` e `local changes` só contam numa linha com `↓`, `shallow clone` em todo clone raso, e, sem nenhuma dessas linhas, `merging`, que não tem linha no tooltip. Um clone raso com alteração local sai `shallow clone`. O código já fazia assim, como a spec da feature 26 manda; o C11 é que descrevia uma ordem fixa. O `DESIGN.md` passou a dizer o que o código faz, sem mudar o código.
5. **`could not read the worktree` não é motivo do `updateSkipReason`** (SOF-641, SOF-658). O motivo também é o do texto de ajuda do seletor, e o seletor continua sem contar o worktree cuja leitura falhou um a um. O pulo na fila vê esse caso depois do motivo de ficar fora e antes do pulo calado de quem deixou de estar atrás da default. O seletor com um worktree ilegível era o achado SOF-655, resolvido na rodada seguinte (seção abaixo).
6. **O motivo do pulo é um tipo fechado** (SOF-649, SOF-659). O núcleo do Update exporta a lista dos motivos (`detached HEAD`, `local changes`, `shallow clone`, `merging`) e o tipo feito dela; `updateSkipReason` devolve esse tipo. A lista do texto de ajuda do seletor é feita dessa lista mais `busy`: um motivo novo no pulo que não entre nela é erro de tipo. Nada muda na tela.
7. **Um `showNotice` só** (SOF-643, SOF-659): o do primeiro uso passou a usar o da camada fina, e a cópia local saiu. A linha `Could not show a notice: …` fica num lugar só.
8. **Os testes do Update** (SOF-644, SOF-659): os três do Update da linha que estavam no bloco do Abort update foram para o bloco do Update, e os do Update e os da fila esperam o fim por uma volta do laço de eventos (como o `settle` da fila do Sync), sem contar voltas de `Promise.resolve()`. Nenhum caso sumiu e nenhuma expectativa mudou.
9. **A vírgula sobrando da linha "Update queue" do `GLOSSARY.md`** saiu (SOF-650, SOF-658), e a linha diz também o pulo com aviso por leitura que falhou.
10. **Sem cenário novo, sem teste no VS Code de verdade e sem roteiro de validação novo** (dono): as duas leituras que falham não se provocam no workspace de exemplo. `docs/validation/26-update-picker.md` não mudou, e as imagens do `pnpm shot` não mudaram.
11. **Dois tickets em fila:** as leituras que falham e os documentos (SOF-658, PR #282), e depois a limpeza do código (SOF-659, PR #283), porque os dois mexem no núcleo do Update e nos testes da fila.

Fora do escopo, por decisão do planejamento: o seletor contar ou explicar o worktree cuja leitura falhou um a um (SOF-655, feito na rodada seguinte); a leitura que rejeita por inteiro na vez da fila; mudar o pulo calado de quem deixou de estar atrás da default; outras esperas com voltas fixas fora do Update (a fila do Install, por exemplo).

Mudou: o `DESIGN.md` (C11, "Aviso do Update pulado" e o aviso novo da releitura do seletor; C12, "O seletor do `Update…`") e o `GLOSSARY.md` ("Update queue"). Nenhum termo novo no glossário, e `fixtures/README.md`, `docs/reference/`, `docs/validation/26-update-picker.md` e `docs/README.md` (a feature 26 continua `entregue`) ficaram como estavam.

## Correções da feature 26, segunda rodada (SOF-685)

Um achado, o SOF-655, registrado nas correções da SOF-653 e aprovado na triagem SOF-677, virou a feature de correções SOF-685, que também não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-685, SOF-686 (planejamento) e SOF-702 (PR #290). O dono decidiu em 2026-12-20, em dois cartões do planejamento (SOF-686). Na tela mudam o texto de ajuda do seletor do `Update…` e o canal de saída `Ticketree`.

Antes, o worktree cuja leitura falhou ou não chegou quando o seletor terminou de reler a Story sumia calado: não virava item e não entrava na contagem. Com só ele, o seletor dizia `Nothing to update.`, como se a Story estivesse em dia.

Do dono:

1. **O seletor conta o worktree ilegível entre os indisponíveis** (SOF-655, SOF-702), com o motivo `could not read the worktree`, o mesmo do aviso de pulo da fila: `Pick worktrees · 1 not available (could not read the worktree)`; sem nenhum item, `Nothing to update · 1 not available (could not read the worktree)`.
2. **O motivo sai depois de `merging` e antes de `busy`.** A ordem é `detached HEAD`, `local changes`, `shallow clone`, `merging`, `could not read the worktree`, `busy`, como `Pick worktrees · 3 not available (local changes, could not read the worktree, busy)`. Cada motivo sai uma vez, e `{n}` conta worktrees.
3. **O worktree sem leitura nenhuma conta igual** ao que deu erro, como a fila já faz.
4. **O seletor escreve uma linha no canal de saída por esse worktree:** `{caminho do worktree}: left out of the Update of Story {shortKey}: could not read the worktree`, como `/workspace/z-tickets/ACME-200/ACME-202/shared-types: left out of the Update of Story 200: could not read the worktree`, sem ponto final.
5. **Uma linha por worktree, na ordem do seletor** (a da árvore), inclusive para o que não tem leitura nenhuma: nele, ela é a única pista no canal. Sai quando o seletor mostra a lista, depois da linha que a própria leitura escreveu, e a cada abertura enquanto a falha durar.
6. **Seletor fechado antes de a leitura terminar: a linha não sai.** Com Esc ou clique fora durante a releitura, o seletor descarta o que a leitura traz, como antes, e a leitura continua escrevendo o erro dela no canal.
7. **Sem cenário novo, sem teste no VS Code de verdade e sem roteiro de validação novo** (dono): a leitura que falha não se provoca no simulador nem no workspace de exemplo sem estragá-lo à mão. `docs/validation/26-update-picker.md` não mudou, e as imagens do `pnpm shot` (`update-picker` e `update-picker-empty`) não mudaram.
8. **Um ticket só**, com o código, o `DESIGN.md` e o glossário (SOF-702, PR #290).

Do planejamento, por ser detalhe que não muda o que se vê ou não apaga dado:

9. **`could not read the worktree` continua fora do `updateSkipReason`** e do tipo `UpdateSkipReason`: o motivo também é o do tooltip da linha (`Update unavailable: …`), que não muda. Os de fora do seletor têm o tipo `UpdateSkipReason | 'could not read the worktree' | 'busy'`, e a lista do texto de ajuda é feita de `UPDATE_SKIP_REASONS` mais os dois; um motivo do pulo que não esteja na lista continua sendo erro de tipo (SOF-649).
10. **O texto do motivo é uma constante só no código** (`UNREADABLE_REASON`), compartilhada entre a fila (`runUpdate`) e o seletor, para os dois não se separarem.
11. **O worktree ilegível não é olhado para `busy`:** sem leitura, não há resposta para "está atrás da default?", e o motivo dele é sempre `could not read the worktree`.
12. **As linhas do canal saem do núcleo**, no resultado do seletor (`UpdatePicker`), e a camada fina só as escreve quando mostra a lista (ADR 0003). A releitura que falha por inteiro (`Could not read the worktrees of Story {shortKey}.`) e a Story que saiu da árvore não mudam e não escrevem a linha.

Fora do escopo: dar ao worktree ilegível um item no seletor ou um botão para ler de novo; mudar o aviso de pulo da fila, o tooltip da linha ou o `updateSkipReason`; mudar a linha que a leitura escreve no canal ou evitar que ela se repita a cada leitura; cenário no simulador que faça uma leitura falhar, teste no VS Code de verdade e passo novo no roteiro de validação.

Mudou: o `DESIGN.md` (C11, "Linhas de falha do canal de saída"; C12, "O seletor do `Update…`" e "Vazio") e o `GLOSSARY.md` ("Update picker"). Nenhum termo novo no glossário, e `fixtures/README.md`, `docs/reference/`, `docs/validation/26-update-picker.md` e `docs/README.md` (a feature 26 continua `entregue`) ficaram como estavam.

## Correções da feature 26, terceira rodada (SOF-711)

Um achado, o SOF-703, registrado na revisão da PR #290 (as correções da SOF-685) e aprovado na triagem SOF-705, virou a feature de correções SOF-711, que também não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-711, SOF-712 (planejamento) e SOF-713 (PR #297). O dono decidiu em 2026-12-21, num cartão do planejamento (SOF-712). Só o `DESIGN.md` mudou; nada muda na tela nem no código.

Antes, o C12 ("O seletor do `Update…`") se contradizia sobre quem é contado no texto de ajuda: o parágrafo dizia que todo worktree de clone raso da Story conta, "atrasado ou não", e todo worktree com merge em andamento, "mesmo sem o `↓` na linha"; logo depois, a frase "A Sub-task sem worktree e o worktree em dia com a default não contam." dizia, sem exceção, que o worktree em dia não conta. O código já fazia o certo e tem testes para isso, e o glossário ("Update picker") e o passo 42 de `docs/validation/26-update-picker.md` já diziam o certo.

Do dono:

1. **A frase do C12 diz os casos** (SOF-703, SOF-713): "A Sub-task sem worktree não conta, nem o worktree em dia com a default que foi lido, fora de clone raso e sem merge em andamento, mesmo com HEAD solto, alteração local ou ocupado." Ou seja, o worktree em dia com a default conta quando é de clone raso, quando tem merge em andamento ou quando não foi lido; em dia, lido, fora de clone raso e sem merge, não conta, e HEAD solto, alteração local e ocupado só tiram da lista o worktree atrasado. O resto do parágrafo não mudou. A versão curta sugerida no achado e tirar a frase foram recusadas: a curta não diz o que acontece com o em dia com HEAD solto, alteração local ou ocupado, e tirar a frase deixa de citar a Sub-task sem worktree.
2. **A correção é conferida só na revisão** (dono): contra o código e os testes que já existem do seletor do `Update…` e dos motivos de indisponível. Sem teste novo, sem captura de tela, sem teste no VS Code de verdade e sem passo novo no roteiro de validação.
3. **Um ticket só** (dono), o SOF-713, que esperou as correções da feature 28 (SOF-700), antes na fila.

Fora do escopo: mudar quem é contado ou listado no seletor, ou o texto de ajuda; reescrever o resto do parágrafo do C12 ou outras partes do `DESIGN.md`.

Mudou: só o `DESIGN.md` (C12, "O seletor do `Update…`"). Nenhum termo novo no glossário, e `GLOSSARY.md`, `fixtures/README.md`, `docs/reference/`, `docs/validation/26-update-picker.md` e `docs/README.md` (a feature 26 continua `entregue`) ficaram como estavam.

## Notas

- **O que o dono confere:** `docs/validation/26-update-picker.md`, partes 1 a 6 no sandbox e parte 7 numa Story de verdade com três repos. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono marcar.
- **O sandbox não mudou:** o teste do adaptador monta o que precisa (o commit de `ACME-101`) e desfaz no fim; a 202 atrás da `main` existe só no simulador (`fixtures/README.md`).
- **Nenhum comando de git novo** entrou: a fila usa o `merge` e o `merge --abort` da feature 25, já em `docs/reference/git-commands.md`. A fila vive na memória da janela, então o ADR 0009 não ganha emenda.
- **A sessão trabalhando** continua fora dos motivos de ficar fora, como no Update da linha: é de `session-state.md`.

## Fora do escopo

- O Update de uma Sub-task só, com Abort, Finish e Undo (`25-update`).
- Escolher Sub-tasks de Stories diferentes numa lista só.
- As outras entradas do menu "More…": o filtro de busca e o Close Story.
- Atualizar em segundo plano.

## Depende de

- `25-update`: o Update de cada worktree.
- `11-conflict-preview`: a prévia que marca os itens.
- `01-stories-tree`: a linha `story`.
