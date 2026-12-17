# 25: Update

## O que é

O Update traz a default para dentro da branch da Sub-task, com um merge, quando você decide. Antes do clique a linha já avisou se haverá conflito. Havendo, a extensão lista os arquivos e deixa abortar ou concluir. Não havendo, dá para desfazer até o próximo push.

## Como deve ser

- O botão `git-merge` "Update" aparece na linha `subtask` que está atrás da default (`↓`) e onde o Update vale. Quando não vale (alteração local, HEAD solto, clone raso), o botão some e o tooltip da linha diz o motivo, uma linha por motivo.
- O clique relê o worktree e a prévia, sem buscar, e abre a confirmação C13: a pergunta com a Sub-task e a default (e o repo, num worktree extra), quantos commits entram e o que a prévia espera.
- Sem conflito, o Update cria um commit de merge com a mensagem padrão do git. O `↓` some.
- Com conflito, o merge para no meio, sem aviso. A linha diz `merging · conflict in 2 files`, só os arquivos ainda em conflito aparecem sob a Sub-task, e a linha oferece "Abort update".
- "Abort update" pede confirmação e devolve o worktree exatamente ao ponto de antes.
- "Finish update" só existe quando nenhum arquivo está mais em conflito (`merging · ready to finish`), conclui o commit de merge num clique e não pede confirmação. Resolver os arquivos é com você ou com uma sessão, no editor: um arquivo sai do conflito quando vai para o stage.
- Um merge começado no terminal aparece igual, com Abort e Finish, e nunca com Undo.
- Um hook de commit que barra o merge não deixa nada pela metade: o Update se desfaz e mostra o erro.
- Depois de um Update concluído, também depois de um Finish, a linha oferece "Undo update" enquanto o commit de merge é o último da branch e não foi enviado. A extensão guarda o ponto de antes (o Update point) e volta para ele, também depois de reabrir a janela.
- O "Undo update" não apaga alteração não comitada feita depois do Update, nem a que está no stage. Se ela estiver num arquivo que o merge tocou, ele recusa e nada muda.
- Nunca rebase, e não existe botão de force-push.

## Critérios de aceitação

Tudo aqui, menos os cenários, é peça nativa do VS Code e não se verifica por captura. Cada critério é verificado pelo teste que diz, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. A lista é a da spec (SOF-596), que refinou a do documento original: o critério da sessão em `working` saiu (decisão 18), e o "Finish desabilitado" virou "Finish que não é oferecido". "Sandbox" é o exemplo de `pnpm sandbox`, montado pelo teste; o teste desfaz o que fez, e o sandbox não muda.

### O botão e quando ele vale

- [x] 1. A linha de `ACME-201`, limpa e com `↓5`, tem o botão `git-merge` "Update". A linha de `ACME-202`, sem `↓`, não tem. (teste da camada fina)
- [x] 2. O Update vale com: leitura que deu certo, na branch, sem merge em andamento, com `↓` maior que zero, sem alteração local e fora de clone raso. Na linha de `ACME-101` com dois arquivos staged, o botão não aparece e o tooltip ganha `Update unavailable: local changes`. Em HEAD solto, com `↓3`, `Update unavailable: detached HEAD`. Em todo worktree de clone raso (`docs-site`), mesmo sem `↓`, `Update unavailable: shallow clone`. Com dois motivos, uma linha por motivo, na ordem `detached HEAD`, `local changes`. Sem `↓`, e com a default desconhecida, nenhuma linha de Update. Com `no access`, o Update vale. (teste do núcleo)
- [x] 3. Pelo manifesto: o comando `Update` é botão de linha só onde o tipo tem a marca dele, tem a categoria `Ticketree` e fica fora da paleta; os botões e itens que já existiam continuam nas mesmas linhas, com qualquer marca nova. A ordem dos botões é `Install`, `Abort update`, `Finish update`, `Undo update`, `Pull`, `Update`, `Sync this repo`. (teste da camada fina)

### A confirmação

- [x] 4. Com `ACME-101` limpa (o teste comita os dois arquivos), a confirmação é modal, com o título `Update 101 with main?`, o detalhe com as linhas `Merges 3 commits from origin/main into ACME-101-late-fee.` e `No conflicts expected.`, e o botão principal `Update`. Com um commit só, `Merges 1 commit from…`. (teste do núcleo para o texto, da camada fina para a confirmação)
- [x] 5. A confirmação de `ACME-201` tem, no detalhe, `Merges 5 commits from origin/main into ACME-201-invoice-filters.`, `Conflicts expected in 2 files:` e um caminho por linha. Com um arquivo, `Conflicts expected in 1 file:`. (teste do núcleo e da camada fina)
- [x] 6. Com a prévia que falhou, a segunda linha do detalhe é `Conflicts could not be checked.`. (teste do núcleo)
- [x] 7. Num worktree extra, o título leva o repo: `Update 101 web-app with main?`. (teste do núcleo)
- [x] 8. O clique relê o worktree e a prévia, sem buscar. Se a releitura diz que o Update não vale mais, a confirmação não abre, nenhum comando de merge roda, nenhum aviso aparece, e a linha passa a ter o motivo no tooltip. (teste da camada fina)
- [x] 9. Cancelar a confirmação não muda nada: a branch fica no mesmo commit, sem merge em andamento. (teste do adaptador, com o sandbox, e da camada fina)

### O Update sem conflito

- [x] 10. Confirmar em `ACME-101` limpa cria exatamente um commit novo, com dois pais: o commit anterior da branch e o `origin/main`, com a mensagem padrão do git. A descrição da linha deixa de ter `↓`. (teste do adaptador, com o sandbox)
- [x] 11. Os commits que a branch tinha antes do Update continuam com os mesmos identificadores. (teste do adaptador, com o sandbox)
- [x] 12. Do clique em `Update` da confirmação até a releitura do fim, a linha tem o tipo `subtask.running`, o ícone `loading~spin`, a descrição `updating…` e nenhum botão. Um segundo clique não faz nada, e um clique com o repo em `unshallowing…` também não. O mesmo vale para Abort, Finish e Undo. (teste da camada fina)
- [x] 13. Com um arquivo do worktree ativo, o item Arquivo da status bar fica como estava no clique durante as quatro ações, e muda junto com a linha no fim. (teste do núcleo e da camada fina)
- [x] 14. Dando certo, nenhum aviso. (teste da camada fina)
- [x] 15. O git recusa o merge: o aviso `Update failed in billing-api (101). {primeira linha do erro}`, com o botão `Show output`; o canal recebe `{caminho do worktree}: {linha}` e, embaixo, o erro inteiro sem as linhas `hint:`; o worktree fica como estava. (teste do núcleo e do adaptador, com o sandbox)
- [x] 16. Um hook de commit que barra o merge: o Update desfaz o merge sozinho, e a branch fica no commit de antes, sem merge em andamento e sem alteração local. Aparece `Update failed in billing-api (101). {primeira linha do hook}`. Se desfazer também falhar, o canal recebe mais uma linha. (teste do adaptador, com o sandbox, e do núcleo)

### O merge em andamento

- [x] 17. Confirmar em `ACME-201` deixa o repo com um merge em andamento. A descrição da linha é `merging · conflict in 2 files ↑2`, com o rótulo na cor de Erro; sem `↓`, `⇣` nem `●`. O tooltip tem `Update in progress: 2 files in conflict` e um caminho por linha, e não tem `Update unavailable: local changes`. Com um arquivo, `merging · conflict in 1 file` e `Update in progress: 1 file in conflict`. (teste do adaptador, com o sandbox, e do núcleo)
- [x] 18. Durante o merge, sob a Sub-task aparecem só os arquivos ainda em conflito, e não os que a `main` trouxe. O clique num deles abre o arquivo no editor, como o clique simples do Explorer, sem botão na linha. (teste do núcleo e da camada fina)
- [x] 19. Com o merge em conflito, a linha oferece "Abort update" e não oferece "Finish update", "Update" nem "Pull". O `hooks missing` e o `no access` continuam valendo; em clone raso, o `shallow` também. (teste do núcleo e da camada fina)
- [x] 20. Um arquivo sai do conflito quando vai para o stage. Com os 2 arquivos resolvidos e no stage, a linha diz `merging · ready to finish ↑2`, com o rótulo na cor de Atenção, o tooltip tem `Update in progress: ready to finish`, nenhum arquivo aparece embaixo, e a linha oferece "Abort update" e "Finish update". Um arquivo salvo sem as marcas e fora do stage continua na lista. (teste do adaptador, com o sandbox, e do núcleo)
- [x] 21. Um merge que o Update não começou (o teste roda `git merge` no worktree de `ACME-201`) aparece igual, com Abort e Finish, e nunca tem Undo. (teste do núcleo e do adaptador, com o sandbox)
- [x] 22. O item Arquivo da status bar de um arquivo do worktree em merge mostra os mesmos pedaços da linha: `merging · conflict in 2 files ↑2`. (teste do núcleo)
- [x] 23. Quando um merge começa ou termina fora da extensão, a linha muda na releitura que o vigia pede, sem esperar a volta do foco. (teste do núcleo)
- [x] 24. Quando o Update para em conflito, nenhum aviso: só a linha muda. (teste da camada fina)

### Abort

- [x] 25. "Abort update" abre a confirmação modal `Abort the update of 201?`, com o detalhe `Discards the merge in progress, including the files already resolved.` e o botão `Abort update`. Num worktree extra, `Abort the update of 101 web-app?`. Cancelar não muda nada. (teste da camada fina)
- [x] 26. Confirmado, a branch de `ACME-201` volta ao commit de antes, sem merge em andamento e sem alteração local. (teste do adaptador, com o sandbox)
- [x] 27. O Abort que falha: `Abort failed in web-app (201). {linha}`, com `Show output`, e o canal como no Update. (teste do núcleo)

### Finish

- [x] 28. "Finish update" só existe com o merge em andamento e nenhum arquivo em conflito. Um clique, sem confirmação: cria o commit de merge com a mensagem padrão, com dois pais, e a descrição deixa de ter `↓` e `merging`. (teste do adaptador, com o sandbox, e da camada fina)
- [x] 29. O clique relê o worktree. Se o merge não está mais em andamento, ou voltou a ter arquivo em conflito, nada roda, nenhum aviso aparece, e a linha mostra a releitura. (teste da camada fina)
- [x] 30. Um hook que barra o commit do Finish: `Finish failed in web-app (201). {linha}`, com `Show output`, e o merge continua em andamento, com o que foi resolvido. (teste do adaptador, com o sandbox, e do núcleo)

### Undo

- [x] 31. Depois do Update de `ACME-101`, a linha oferece "Undo update". A confirmação modal é `Undo the update of 101?`, com o detalhe `Moves ACME-101-late-fee back to where it was before the update. Uncommitted changes stay.` e o botão `Undo update`; num worktree extra, `Undo the update of 101 web-app?`. Cancelar não muda nada. (teste da camada fina)
- [x] 32. Confirmado, a branch volta ao commit de antes do Update, e a descrição volta a ter `↓3`. (teste do adaptador, com o sandbox)
- [x] 33. O Undo mantém igual toda alteração não comitada feita depois do Update num arquivo que o merge não tocou: a que está fora do stage continua fora, a que está no stage continua no stage, e o arquivo novo continua. (teste do adaptador, com o sandbox)
- [x] 34. Com uma alteração não comitada num arquivo que o merge tocou, o Undo recusa: `Undo failed in billing-api (101). {linha}`, com `Show output`, e nada muda. (teste do adaptador, com o sandbox, e do núcleo)
- [x] 35. O Undo vale quando: há ponto guardado para o worktree, o commit do worktree é o commit de merge guardado, na mesma branch, sem merge em andamento, e o commit não foi enviado. Depois que o teste envia a branch ao remoto, ele não é mais oferecido; depois de um commit novo por cima do merge, também não. Com alteração local que não está no caminho, continua oferecido. (teste do núcleo)
- [x] 36. Um Update que terminou com Finish também tem Undo, que volta ao commit de antes do Update. Um Abort tira o ponto guardado. Um Finish de um merge que não começou no Update não guarda ponto. (teste do núcleo e da camada fina)
- [x] 37. O Undo continua depois de recarregar a janela: o ponto fica no estado do workspace. Quando a gravação do ponto falha, o Update continua valendo, o Undo não aparece, nenhum aviso aparece, e o canal recebe `{caminho do worktree}: {primeira linha do erro}`. (teste da camada fina)
- [x] 38. O Undo que deu certo tira o ponto guardado; o próximo Update do mesmo worktree troca o ponto. (teste do núcleo)

### Simulador

- [x] 39. O simulador tem os cenários `update-confirm` (a confirmação de `ACME-101` comitada, sem conflito, aberta) e `update-conflict` (a linha de `ACME-201` em `merging · conflict in 2 files ↑2`, com os 2 arquivos embaixo e o botão `Abort update` à vista), e `pnpm shot` grava as imagens deles. (captura do simulador)

## Decisões já tomadas

- Para atualizar com a default, merge e nunca rebase. Com PR em review, o merge não exige force-push (ADR 0007).
- O Update só acontece com o seu clique e pede confirmação com resumo. Ele cria commit e pode abrir conflito.
- Some com alteração local: a prévia só compara o que está comitado, e o merge de verdade recusaria. No fluxo do autor o staged é o estado normal.
- Some em clone raso: o merge falha por falta de histórico (confirmado em sandbox).
- A regra de esconder o Update com uma sessão em `working` fica para `session-state.md`, como no Pull (decisão 18 do planejamento); o texto dela está no `DESIGN.md`, sem uso.
- O Undo volta ao ponto guardado sem apagar alteração não comitada. Voltar do jeito comum do git apagaria o trabalho local.
- O commit de merge é criado por ação do usuário, nunca por uma sessão (ADR 0007). O git é chamado por linha de comando (ADR 0008), e os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **Núcleo, por tabela:** quando o Update, o Abort, o Finish e o Undo valem, e as linhas de motivo; os indicadores e o tooltip do merge; os arquivos durante o merge; os textos das confirmações; a ordem do que fazer, com o git e o estado do workspace imitados, falhando onde cada critério pede; o vigia.
- **Adaptador, com o sandbox:** `ACME-101` comitada para o caso limpo, e `ACME-201` para o conflito armado, o stage que resolve, o Abort, o Finish, o merge de fora, o hook que barra, o Undo (com alteração fora do stage, no stage e arquivo novo, a recusa e o push ao remoto local). Cada teste desfaz o que fez, e o sandbox não muda.
- **Camada fina, com a imitação do `vscode`:** os botões pelo manifesto e pela linha, as confirmações respondidas por `host.answer`, o estado Carregando, a ausência de aviso e o estado do workspace que persiste numa janela reaberta e que falha.
- **Captura:** `update-confirm` e `update-conflict`.
- **Não se testa:** o editor de conflitos do VS Code, e nada dentro de um VS Code de verdade nesta feature.
- **Só o dono testa à mão:** num repo de verdade, com os hooks de commit instalados, conferir se algum deles barra a mensagem padrão do merge (`docs/reference/manual-checks.md`, `docs/validation/25-update.md`, parte 9). O "Update com uma sessão do Claude aberta" saiu com a decisão 18.

## Decisões do planejamento

O planejamento (SOF-605) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-17, em dois cartões (20 e 3 decisões). A spec (SOF-596) tem o texto completo.

1. **Até quando o Undo vale:** só enquanto o commit do Update é o último da branch e não foi enviado. Comitou por cima ou enviou, o botão some. Vale também depois de um Finish. (Item 1 de "Em aberto".)
2. **O Undo depois de reabrir:** continua; o ponto fica no estado interno do workspace.
3. **Botões e textos:** os do `DESIGN.md`: `close` "Abort update", `check` "Finish update", `discard` "Undo update", `merging · conflict in 2 files` em vermelho, os tooltips e as linhas de motivo. O `merging · 2 files in conflict` sugerido neste documento não vale. (Itens 2 e 3 de "Em aberto".)
4. **Sem conflito sobrando:** `merging · ready to finish`, em âmbar, com o tooltip `Update in progress: ready to finish`.
5. **Arquivos durante o merge:** só os ainda em conflito; resolvido um, ele sai; depois do Finish a lista volta ao normal.
6. **Pedaços durante o merge:** só o merge, mais `↑` e os avisos; somem `↓`, `⇣` e `●`, e o tooltip não ganha `Update unavailable: local changes`.
7. **Resolvido:** quando o arquivo vai para o stage.
8. **Merge de fora:** aparece como o do Update, com Abort e Finish, e nunca com Undo.
9. **Conflito sem aviso:** só a linha muda.
10. **Hook que barra o merge:** o Update se desfaz sozinho e mostra o erro. (Item 4 de "Em aberto": o hook que barra é desfeito; se algum barra a mensagem padrão num repo de verdade, só o dono vê.)
11. **Confirmações:** Abort e Undo confirmam, com os textos dos critérios 25 e 31; o Finish conclui num clique.
12. **Erros:** um texto por ação, no padrão do Pull: `Update failed in…`, `Abort failed in…`, `Finish failed in…`, `Undo failed in…`, com a primeira linha do git e `Show output`.
13. **Linha ocupada:** `updating…` nas quatro ações, com as regras do Pull (sem botões, segundo clique e clique em `unshallowing…` não fazem nada, status bar guardada, sem senha e sem limite de tempo).
14. **No clique:** relê o worktree e a prévia, sem buscar; se o Update não vale mais, a confirmação não abre e a linha passa a mostrar o motivo, sem aviso.
15. **Prévia que falhou:** a confirmação diz `Conflicts could not be checked.`
16. **Repo extra:** o título leva o repo, `Update 101 web-app with main?`; o mesmo no Abort e no Undo.
17. **HEAD solto:** Update indisponível, com `Update unavailable: detached HEAD`.
18. **Sessão em `working`:** a regra fica para `session-state.md`, como no Pull; o texto fica no `DESIGN.md`, sem uso. O critério da sessão e o item do "Só o dono testa" saíram desta feature.
19. **Onde testar:** como o documento diz, mais os comandos novos de git testados no sandbox e registrados.
20. **Confirmação final:** sim, com os tickets nascendo bloqueados até as correções anteriores terminarem.
21. **Clone raso:** a linha `Update unavailable: shallow clone` aparece em todo worktree de clone raso, mesmo sem `↓`.
22. **Motivos juntos:** o tooltip mostra todos, uma linha por motivo, na ordem `detached HEAD`, `local changes`.
23. **Clique no arquivo em conflito:** abre o arquivo no editor, como o clique simples do Explorer, sem botão na linha.
24. **Confirmação final do segundo cartão:** sim, fechar a spec e criar os tickets.

Decisões técnicas, decorrentes das respostas:

- **O Undo pelo `read-tree` de duas árvores**, e não pelo `reset --merge`: é o único dos três testados que cumpre a decisão 1 e o critério original ("não apaga alteração não comitada"), inclusive a que está no stage. Num repo temporário, o `reset --merge` apagou a alteração no stage de um arquivo que o merge não tocou; o `reset --keep` a manteve, mas fora do stage; o `read-tree -m -u` manteve o stage e o resto e recusou quando o arquivo tocado tinha alteração. Os comandos estão em `docs/reference/git-commands.md`.
- **"Não enviado" pelo `↑`:** o commit de merge enviado zera o `↑` que a leitura já faz; sem comando novo.
- **Releitura no clique também no Abort, no Finish e no Undo:** no Finish ela é o que impede um `commit --no-edit` fora de merge, que criaria um commit comum com o que está no stage.
- **O ponto do Finish:** só guarda o commit de merge quando o ponto esperando tem, como commit de antes, o commit em que o merge começou. Assim um ponto velho nunca leva o Undo a um commit errado.
- **`--no-autostash` no merge:** o mesmo motivo do Pull na feature 13.
- **Hook que barra:** reconhecido pelo merge que falha e deixa `MERGE_HEAD` sem arquivo em conflito; o Update desfaz com o mesmo Abort.
- **O vigia ouve `MERGE_HEAD`:** para o merge de fora aparecer sem esperar o foco.
- **As marcas no tipo da linha** (`.merging`, `.finish`, `.undo`, `.update`, `.install`): é o molde do `.install`, e não muda onde os botões e itens de hoje aparecem.
- **O cenário `update-confirm` usa `ACME-101`:** é o exemplo desenhado em "A confirmação" do `DESIGN.md`.

## Correções da feature 25 (SOF-633)

Cinco achados da entrega (SOF-620, SOF-628, SOF-623, SOF-629 e SOF-622) viraram a feature de correções SOF-633, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-633, SOF-634 (planejamento), SOF-645 (PR #275), SOF-647 (PR #276) e SOF-646 (PR #274). Foi escrita e implementada com a feature 26 já entregue: o Update de um worktree é o da fila única, venha do botão da linha ou do seletor da Story. O dono decidiu em 2026-12-17, num cartão do planejamento (SOF-634). A única mudança na tela é uma linha de tooltip, num caso raro.

Do dono:

1. **A linha da default desconhecida fica durante o merge** (SOF-620, SOF-645). `Default branch unknown: behind count unavailable` continua no tooltip com um merge em andamento, depois da linha do merge e dos arquivos em conflito, antes das de sempre (`↑` ou `local only`, `hooks missing`, `no access`). Ela fala do repo, e não do merge: com a default desconhecida, o merge não é o da default, e foi um `git merge` de outra coisa. Em clone raso continua de fora, com ou sem merge, porque a linha `Shallow clone: …` já explica. A descrição e a cor da linha não mudam (`merging · conflict in 2 files ↑2`, vermelho), e nenhuma linha `Update unavailable: …` aparece. Antes, o merge tirava a linha junto com o `↓`, e os parágrafos "Merge em andamento" e "Default desconhecida" do `DESIGN.md` diziam coisas diferentes.

Do planejamento, por ser detalhe que não muda o que se vê ou não apaga dado:

2. **Uma linha só no canal por Update** (SOF-628, SOF-647). Num mesmo Update de um worktree, depois de uma gravação do Update point que falhou, nenhuma outra é tentada: o canal recebe `{caminho do worktree}: {primeira linha do erro}` uma vez, e não duas. Vale para as três gravações do Update (o ponto esperando, a que tira o ponto numa recusa ou num hook que barrou, e a que guarda o commit de merge), para o da linha e para cada worktree que o seletor da Story põe na fila. O critério 37 não muda: o Update vale, o `Undo update` não aparece e nenhum aviso aparece. Abort, Finish e Undo gravam o ponto uma vez só, como antes. Se a primeira falha deixa no estado do workspace o ponto de um Update anterior, ele fica como estava: o Finish só usa um ponto cujo commit de antes é o commit em que o merge começou, e o Undo só vale no commit de merge guardado.
3. **A gravação do ponto diz se gravou** (SOF-628, SOF-647), para o Update saber quando parar. Continua sem rejeitar e continua escrevendo a linha no canal.
4. **O teste do Abort faz o que o nome promete** (SOF-629, SOF-647), em vez de encurtar o nome: só assim o caso do critério 36 tem prova na camada fina. Na camada fina, com os dados de exemplo: o Update da `201 web-app` para em conflito e o ponto está guardado; o Abort confirmado tira o ponto; um merge começado fora da extensão no mesmo commit, já sem arquivo em conflito, aparece na releitura; o Finish; e a linha fica sem `Undo update`. O teste lê a chave pela constante do núcleo (`UPDATE_POINTS_KEY`), e não pelo texto `ticketree.updatePoints`. A imitação do git ganhou um jeito de começar um merge "do terminal" num worktree aberto, só para os testes (`sim/ports/memory-git.ts`, com teste). A PR diz que o teste foi conferido à mão: ele falha se o Abort deixar o ponto.
5. **Install e Unshallow numa linha em merge têm teste da camada fina** (SOF-622, SOF-645), como o critério 19 pede: uma linha com merge, `hooks missing` e `no access` tem na descrição `merging · …`, `hooks missing` e `no access`, e oferece `Install` além do `Abort update`; uma linha de clone raso com merge tem `merging · …` e `shallow`, e o menu oferece `Unshallow`. O código da extensão não mudou para isso.
6. **A exceção do Finish update entra como emenda no fim do ADR 0007** (SOF-623, SOF-646), no molde das emendas do ADR 0009. O item 4 do ADR pede confirmação ou comando copiado para commit e push; o "Finish update" comita num clique, sem confirmação, como o critério 28 decidiu, só com um merge em andamento e nenhum arquivo em conflito, e só o commit de merge, com a mensagem padrão do git e os hooks do repo. Conclui um merge que o usuário já decidiu, pela confirmação do Update ou pelo `git merge` que ele mesmo rodou. Todo outro commit e todo push continuam pedindo confirmação ou comando copiado, e uma sessão continua sem comitar, enviar nem mesclar. A regra 21 do `CODING_STANDARDS.md` cita a exceção, e a linha do 0007 em `docs/adr/README.md` diz que ele foi emendado na feature 25. O produto não mudou, e a emenda não é uma ADR nova: a decisão dele não muda.
7. **Sem cenário novo, sem teste no VS Code de verdade e sem roteiro de validação novo.** A única mudança na tela é uma linha de tooltip num caso raro, coberta no núcleo e na camada fina, e montá-la no sandbox pediria um repo sem default conhecida, que o exemplo não tem. `docs/validation/25-update.md` não mudou. `pnpm shot` rodou no ticket da linha em merge e as imagens dos cenários não mudaram (nenhum tem a default desconhecida; `update-conflict` ficou igual).
8. **Três tickets:** a linha em merge (SOF-620 e SOF-622, PR #275), o ponto do Undo (SOF-628 e SOF-629, PR #276, depois do primeiro porque os dois mexem no `DESIGN.md`) e a emenda do ADR 0007 (SOF-623, PR #274, em paralelo, porque não mexe nos mesmos arquivos).

Fora do escopo, por decisão do planejamento: mudar o que o merge tira da linha além da linha da default desconhecida (o `↓`, a prévia, o `⇣`, o `●`); outra forma para o aviso do canal da gravação do ponto, ou um aviso na tela; tentar de novo a gravação do ponto em outro momento, ou limpar pontos que deixaram de valer; pedir confirmação ao Finish update; um cenário, um roteiro ou um passo novo para o dono.

Mudou: o `DESIGN.md` (C5, "Merge em andamento" e "Default desconhecida"; C11, a linha do canal da gravação do ponto), o ADR 0007 (a emenda), `docs/adr/README.md` e a regra 21 do `CODING_STANDARDS.md`. Nenhum termo novo no glossário, e `GLOSSARY.md`, `fixtures/README.md`, `docs/reference/git-commands.md`, `docs/validation/25-update.md` e `docs/README.md` (a feature 25 continua `entregue`) ficaram como estavam. Na tela muda só a linha `Default branch unknown: …` no tooltip durante um merge em andamento num repo de default desconhecida.

## Notas

- **O que o dono confere:** `docs/validation/25-update.md`, partes 1 a 8 no sandbox e parte 9 num repo de verdade, com os hooks do time instalados. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono marcar.
- **O sandbox não mudou:** os testes montam o que precisam (o commit de `ACME-101`, o hook que recusa, o merge de fora) e desfazem no fim; os casos estão em `fixtures/README.md`.
- **O Update point** (o commit de antes e o de merge, por worktree) fica no `workspaceState`, o quarto lugar do ADR 0009, que aceita o que a extensão mesma calcula. O usuário não o edita, e `docs/reference/file-formats.md` não muda. Não pediu ADR nova: o ADR 0009 ganhou a emenda da feature 25, como as das features 21 e 23, porque a decisão dele não muda.
- **O que o git muda nos repos:** o Update, o Abort, o Finish e o Undo mudam arquivos, índice e branch do worktree a pedido do usuário; é o trabalho normal do git, como o Pull na emenda da feature 13, e está na emenda da feature 25 do ADR 0009.

## Fora do escopo

- Esconder o Update com uma sessão em `working`: é de `session-state.md`, como no Pull.
- Escolher vários worktrees de uma vez (`26-update-picker`).
- Resolver conflito automaticamente, ou abrir o editor de conflitos.
- Fazer Pull ou busca antes do Update, ou enviar depois dele.
- Atualizar em segundo plano.
- Undo de um merge que o Update não começou.
- Limpar pontos guardados que deixaram de valer (a remoção de worktree, feature 29, pode limpá-los).

## Depende de

- `04-worktree-status`: o `↓`, o `●` e o `shallow`.
- `11-conflict-preview`: o que a confirmação espera.
- `05-changed-files`: a lista dos arquivos em conflito sob a Sub-task.
- `session-state.md`: a regra de esconder o Update com uma sessão em `working`, que ficou de fora desta feature (decisão 18).
