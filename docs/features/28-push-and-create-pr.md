# 28: Push and create PR

## O que é

Com commits prontos, você clica em "Push" na Sub-task e a branch vai para o remoto, sempre para a branch de mesmo nome. Antes, a extensão mostra o que vai sair e avisa quando aquele push pode publicar um pacote. Depois, "Create PR" abre a criação do PR no navegador.

## Como deve ser

- A linha `subtask` tem o botão `repo-push` "Push" quando há commits não enviados (`↑{n}`) ou quando a branch ainda não existe no remoto (`local only`). Fora isso, o botão some (C4).
- O Push envia sempre para a branch de mesmo nome no remoto e passa a rastreá-la. Isso também corrige uma branch que rastreava a branch errada.
- Antes vem a confirmação (C13): quantos commits saem, para onde, e se a branch vai ser criada no remoto.
- Quando a versão do pacote, como está comitada na raiz do worktree, contém "alpha", a confirmação ganha uma linha de aviso: aquele push pode publicar o pacote.
- Não existe force-push, em nenhum botão, menu ou comando.
- Se o remoto recusa, por ter commits que o worktree não tem ou por falta de acesso, aparece o aviso de erro (C11) e nada muda no worktree.
- Enquanto envia, a linha fica no estado carregando de C3. Um repo com checagens antes do push pode demorar.
- Depois do Push, `↑{n}` e `local only` somem da linha.
- A linha `pr` sem PR tem o botão `git-pull-request-create` "Create PR" (C4). Ele abre a criação do PR no navegador, para a branch da Sub-task. A extensão não preenche nem envia nada: quem cria é o usuário.
- Com a branch ainda `local only`, "Create PR" avisa que falta o Push e não abre nada.
- Nenhuma sessão faz push. A cerca nega, e a extensão só envia por clique.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] A linha de `ACME-201`, com `↑2`, tem o botão `repo-push` "Push"; a de `ACME-101`, sem commits a enviar, não tem. (teste da camada fina)
- [x] Uma linha com `local only` tem o botão "Push". (teste do núcleo)
- [x] A confirmação de `ACME-201` tem o título `Push ACME-201-invoice-filters to origin?`, o botão `Push` e a linha de detalhe `2 commits not on the remote yet.` (teste da camada fina)
- [x] Para uma branch `local only`, o detalhe tem a linha `Creates the branch on the remote.` (teste do núcleo)
- [x] Com a versão comitada `1.4.0-alpha.2`, o detalhe tem a linha `Version 1.4.0-alpha.2 contains "alpha": this push may publish a package.`; com `1.4.0`, não tem. (teste do núcleo)
- [x] O aviso de alpha lê a versão comitada: com `1.4.0` comitado e `1.4.0-alpha.2` só no disco, a linha não aparece. (teste do adaptador, com o sandbox)
- [x] Num worktree sem manifesto de pacote na raiz, a confirmação não tem linha de alpha e não dá erro. (teste do núcleo)
- [x] Confirmado, a branch `ACME-201-invoice-filters` do remoto local aponta para o mesmo commit do worktree, e a linha deixa de ter `↑2`. (teste do adaptador, com o sandbox)
- [x] Uma branch local que rastreava a `main` do remoto passa, depois do Push, a rastrear a branch de mesmo nome, e a `main` do remoto não muda. (teste do adaptador, com o sandbox)
- [x] Com o remoto à frente do worktree, o Push falha, o worktree fica no mesmo commit, e aparece `Push rejected: the remote has commits you do not have.` com o botão `Show output`. (teste do adaptador, com o sandbox)
- [x] Nenhuma chamada de push feita pela extensão leva opção de forçar, e o manifesto não declara comando com "force" no nome. (teste do núcleo e teste da camada fina)
- [x] Cancelar a confirmação não envia nada. (teste da camada fina)
- [x] A linha `pr` com o rótulo `no PR` tem o botão `git-pull-request-create` "Create PR"; uma linha `pr` com PR não tem. (teste da camada fina)
- [x] "Create PR" numa branch `local only` mostra `Push the branch first.` e não chama o `gh` nem abre endereço. (teste da camada fina)
- [x] "Create PR" numa branch enviada pede a abertura da página de criação para aquela branch e não chama nenhuma operação de escrita do `gh`. (teste da camada fina, com o port do `gh` imitado)
- [x] O simulador tem o cenário `push-confirm-alpha`, com a confirmação e a linha de alpha. (captura do simulador)

## Decisões já tomadas

- O agente nunca dá push. Push é ação do usuário, com confirmação (ADR 0007).
- O Push vai sempre para a branch de mesmo nome. Isso corrige o rastreamento errado achado no inventário.
- Há aviso de alpha. Nos repos do autor, um push de versão com "alpha" publica um pacote a partir de qualquer branch.
- Não há force-push. Atualizar com a default é por merge, então nunca é preciso (ADR 0007).
- O PR é criado pelo usuário, no navegador. Nada vai para o ar sem ele.
- O git e o `gh` rodam por linha de comando, com o token do ambiente. Onde ele não alcança, vale `no access` (ADR 0008).

## Testing Decisions

- **Resumo da confirmação e regra do alpha (núcleo):** funções puras sobre contagem, nome da branch e versão. Testadas por tabela.
- **O push (adaptador):** testado contra os remotos locais do sandbox, sem rede: caso normal, branch nova, rastreamento errado e remoto à frente.
- **Botões e confirmação (camada fina):** testados com a imitação do `vscode`.
- **Create PR:** o `gh` é um port. O teste usa o port imitado e confere a chamada pedida, sem rede e sem credencial.
- **Não se testa:** checagens de antes do push de repos reais, nem a publicação de pacote.
- **Só o dono testa à mão:** um Push real para um repo que o token alcança e para um que não alcança, e o "Create PR" dentro do Codespace, no desktop e no navegador.

## Decisões do planejamento

O planejamento (SOF-632) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-17, em dois cartões do grill. A spec (SOF-599) tem o texto completo.

1. **Create PR abre a página pelo VS Code** (item 1 de "Em aberto"): pelo `env.openExternal`, e não pelo `gh --web`, o mesmo caminho do Open do Jira e do PR. A dúvida sobre o Codespace virou conferência do dono (`docs/reference/manual-checks.md`).
2. **O endereço do repo vem do `gh`** (`gh repo view --json url`, na pasta do worktree), e não do endereço do `origin` no clone. O `GhPort` ganhou a terceira leitura e continua só de leitura.
3. **Sessão `working`** (item 2 de "Em aberto"): a regra fica para `session-state.md`. O Push fica liberado, e a linha `1 session is working here.` fica no `DESIGN.md`, reservada e sem uso. A recomendação de pô-la no detalhe da confirmação não foi seguida: sem sessões na árvore, hoje não há como saber.
4. **A linha da contagem** é `{n} commits not on the remote yet.`, e o C13, que dizia `2 commits.`, foi corrigido.
5. **Branch nova sem commit:** só `Creates the branch on the remote.`. Com commits, a contagem vem antes.
6. **Nenhuma linha sobre a correção do rastreamento:** o `-u` do comando já o acerta.
7. **Merge em andamento:** o botão "Push" some, e o `↑` continua na linha.
8. **`no access`:** o botão "Push" continua, porque a rede pode ter voltado.
9. **Outras falhas:** `Push failed in {repo} ({shortKey}). {primeira linha do erro}`, com `Show output`, como o Pull.
10. **O Push não tem limite de tempo:** uma checagem longa antes do push não falha um envio que daria certo.
11. **Linha velha no clique:** o clique relê o worktree e, se o Push não vale mais, só atualiza a linha, sem confirmação nem aviso.
12. **Depois de um Push que deu certo:** nenhum aviso.
13. **O alpha vem só do `version` do `package.json` da raiz**, como está no último commit, e não do disco.
14. **"alpha" vale com qualquer combinação de maiúsculas**, e a versão vai para a linha como está escrita.
15. **Um `package.json` que não se lê** não dá linha de alpha, e o canal `Ticketree` recebe `{pasta do worktree}: package.json: {erro}`.
16. **`Push the branch first.`** é um aviso simples (`showInformationMessage`, sem modal e sem botão), da mesma peça de `Choose a folder inside the workspace.`.
17. **O botão "Create PR" volta ao C4** (item 3 de "Em aberto"), ligado ao tipo `pr.none`. Depois do clique, a primeira volta do foco à janela pergunta ao `gh` pelo PR daquele worktree, uma pergunta só, e a linha `no PR` passa a mostrar o PR criado no navegador, sem Sync.

Decisões técnicas, decorrentes das respostas:

- **Uma regra só para o botão:** `pushApplies`, a mesma dos pedaços `↑{n}` e `local only` dos indicadores, menos o merge. A marca `.push` é a última do tipo da linha, depois de `.install`, e o botão fica em `inline@10`.
- **A branch enviada é a que a confirmação mostrou**, escrita no comando; nenhuma chamada leva `--force`, `-f`, `--force-with-lease` nem refspec com `+`, e o manifesto não declara comando com "force" no nome.
- **O worktree é relido no fim do Push**, dando certo ou não, e a linha só sai de `pushing…` depois dessa releitura.
- **As marcas do "esperando o PR"** são uma regra do núcleo (`AwaitingPr`); a camada fina só liga o foco da janela a ela e ao `askPrs` do Sync. Recusa, erro e `Push the branch first.` não deixam marca.
- **O `env.openExternal` da imitação do `vscode`** passou a poder devolver `false` ou rejeitar, para os testes do Create PR.

## Correções da feature 28 (SOF-700)

Seis achados registrados durante a feature (SOF-688, SOF-697, SOF-687, SOF-690, SOF-691 e SOF-689) e aprovados na triagem viraram a feature de correções SOF-700, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-700, SOF-701 (planejamento), SOF-706, SOF-707, SOF-708 e SOF-709. O dono decidiu em 2026-12-18, num cartão do planejamento. Na tela não muda nada; no canal `Ticketree`, o Push deixa de escrever uma linha falsa do `package.json` com o git em outro idioma.

Antes, num repo sem `package.json` na raiz e com o git da máquina em outro idioma, cada Push escrevia `{pasta}: package.json: fatal: …` no canal, contra a história 14 da feature. A extensão reconhece "o último commit não tem esse arquivo" pela primeira linha do erro do git, e o git traduz essa linha (`object-name.c`, git 2.47.3, código-fonte). O código também não distingue o caso por código de saída, como a spec da feature 28 dizia: o git sai 128 para tudo, e o sinal é o texto.

Do dono:

1. **Só a leitura do `package.json` do último commit roda o git em inglês** (SOF-688, SOF-706, PR #293): o mesmo `git cat-file blob HEAD:{caminho}`, com `LC_ALL=C` e sem `LANGUAGE` no ambiente. Tirar o `LANGUAGE` vale porque o GNU gettext o ignora com a língua `C`, mas outra biblioteca de tradução pode não ignorar, e tirá-lo não muda nada num git sem tradução. `NOT_IN_COMMIT`, no núcleo do Push, continua reconhecendo as duas linhas em inglês.
2. **Nenhum outro git da extensão muda de ambiente.** As falhas de Pull, Update, Commit, Push e Start continuam mostrando a linha do git no idioma da máquina, e os hooks do repo rodam no idioma de sempre: a leitura do `package.json` não roda hook.
3. **O Push recusado pelo remoto à frente fica como está** (SOF-688). `REMOTE_AHEAD` lê a linha `[rejected]`, que o git não traduz (`transport.c`, git 2.47.3), então `Push rejected: the remote has commits you do not have.` já funcionava em qualquer idioma.
4. **O efeito num git traduzido não é conferido.** A máquina não tem git com tradução. O teste do adaptador usa um git falso no `PATH` que escreve o ambiente que recebeu, e confere que a leitura do arquivo do último commit recebe `LC_ALL=C` e não recebe `LANGUAGE`, mesmo com `LANG`, `LC_ALL` e `LANGUAGE` de outro idioma no ambiente dado. `docs/reference/git-commands.md` registra o que foi e o que não foi conferido.

Do planejamento, confirmadas pelo dono no mesmo cartão:

5. **O "está ocupado?" do Commit, do Push e do Update é montado num lugar só** (SOF-687, SOF-708, PR #295): um ajudante da camada fina (`src/vscode/click-guards.ts`) monta `claim`, `release`, `busy`, `start` e `finish` para um worktree, um repo e uma ação, e o núcleo tem um tipo só para esses membros (`src/core/click-ports.ts`), que `CommitPorts`, `PushPorts` e `UpdateClickPorts` estendem. A regra não muda: o repo sendo completado (`unshallowing`) ou o worktree com outra ação em andamento (`running`) barram, como antes.
6. **Um teste por situação na confirmação do Push** (SOF-689, SOF-708): o teste que conferia a branch nova sem commit e a branch nova com commits, com `host.reset()` no meio, virou dois. O que eles afirmam não mudou.
7. **Uma função só do adaptador do `gh` para a pasta que sumiu e a falha** (SOF-690, SOF-709, PR #292): `askInWorktree` pergunta ao `gh` na pasta do worktree e traduz a pasta que sumiu e a falha (`describeFailure`); `listBranchPrs` e `repoUrl` a usam. Nenhum texto mudou, nem na linha do PR nem no Create PR.
8. **A imitação só avisa o foco da janela quando ele muda** (SOF-697, SOF-707, PR #294): `setWindowFocused` com o valor atual não dispara `onDidChangeWindowState`, como o VS Code. Os testes da camada fina que chamavam `setWindowFocused(true)` com a janela já focada passam por `setWindowFocused(false)` antes, e o que cada um afirma não mudou.
9. **`docs/reference/vscode-api.md` diz o que o `openExternal` devolve** (SOF-691, SOF-709): `false` quando o pedido é recusado (pela documentação); a promessa que falha só vem da imitação (`host.failExternal`) e não foi confirmada no VS Code; e o Create PR o usa, tratando o `false` como recusa (nada acontece) e a falha com o aviso do C11. Nada entra no `manual-checks.md`: o dono não tem como forçar a recusa nem a falha.
10. **Sem cenário novo, sem teste no VS Code de verdade e sem roteiro de validação novo** (confirmado pelo dono): nada muda na tela, e o dono não tem git traduzido. `docs/validation/28-push-and-create-pr.md` não mudou, e `pnpm shot` não ganhou cenário.
11. **Quatro tickets**, e o do "ocupado" e do teste do Push esperou o do git em inglês, porque os dois mexem no núcleo do Push.

Fora do escopo: rodar em inglês qualquer outro git da extensão, ou o Push "por garantia"; conferir o efeito num git traduzido de verdade; mudar a regra de "ocupado" de qualquer botão; mudar qualquer texto da tela ou do canal além de não escrever a linha falsa do `package.json`. A spec da feature 28, já fechada, não foi editada: este registro corrige o que ela dizia do código de saída.

Mudou: `docs/reference/git-commands.md` (a leitura do arquivo do último commit e "Armadilhas", e a linha do Push com a linha `[rejected]` que o git não traduz) e `docs/reference/vscode-api.md` (o `openExternal`). Nenhum termo novo no glossário, e `DESIGN.md`, `fixtures/README.md`, `docs/reference/manual-checks.md`, `docs/validation/28-push-and-create-pr.md` e `docs/README.md` (a feature 28 continua `entregue`) ficaram como estavam.

## Correções da feature 28, segunda rodada (SOF-720)

Um achado, o SOF-710, registrado na revisão da SOF-707 (as correções da SOF-700) e aprovado na triagem SOF-719, virou a feature de correções SOF-720, que também não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-720, SOF-721 (planejamento) e SOF-724 (PR #299). O dono decidiu em 2026-12-30, num cartão do planejamento (SOF-721). Só `docs/reference/vscode-api.md` mudou; nada muda na tela nem no código.

Antes, a referência da API do VS Code não tinha linha para o estado da janela (`window.state`) nem para o aviso de mudança dele (`window.onDidChangeWindowState`); só dizia, de passagem, na linha do vigia de arquivos, que "a volta de foco da janela também relê". A extensão ouve esse aviso em três lugares (a view `Reference`, a identidade do git e a linha do PR depois do `Create PR`), e a imitação do `vscode` passou a avisar só quando o foco muda (SOF-707), mas o fato que justifica isso não estava registrado.

Do dono:

1. **A linha "Foco da janela" diz o fato inteiro, com a atividade** (SOF-710, SOF-724, PR #299): os dois campos do `WindowState` na versão mínima (1.90), `focused` e `active`; o aviso chega quando o foco ou a atividade mudam, e só quando um deles muda, então um aviso com `focused: true` não quer dizer que o foco acabou de voltar; o estado antes de qualquer aviso é focada e ativa, acertado com o estado real logo na abertura; os três leitores só reagem a `focused: true` e nenhum lê `window.state`; a imitação só tem o foco, começa focada e avisa só quando ele muda. Marcas: os dois campos e o aviso por foco ou atividade são **doc**; "só quando um deles muda" e o começo acertado na abertura são **código**; o aviso por atividade é **não confirmado** no VS Code de verdade.
2. **A linha do vigia de arquivos remete a ela**: a frase "mesmo assim a volta de foco da janela também relê" ganha a remissão à linha "Foco da janela". O resto da linha não mudou.
3. **`docs/reference/manual-checks.md` não ganha item** (dono): a linha só marca o aviso por atividade como não confirmado. Se a triagem aprovar o SOF-722, o conserto dele diz o que conferir.
4. **A correção é conferida só na revisão** (dono): contra o código dos três leitores, a imitação do `vscode` e a fonte (a documentação do `WindowState` e do `onDidChangeWindowState`, e o fonte do VS Code). Sem teste novo, sem captura de tela, sem teste no VS Code de verdade e sem passo novo no roteiro de validação.
5. **Um ticket só** (dono), o SOF-724, que esperou as correções da feature 26 (terceira rodada, SOF-711), antes na fila.

Achado novo do planejamento, que segue na triagem: o SOF-722. O aviso do foco da janela também chega quando só a atividade muda, e os três leitores o tratam como volta do foco: a view `Reference` e a identidade releem a mais, e o `Create PR` pode perguntar ao `gh` antes de o PR existir e tirar a marca do "esperando o PR". A imitação, sem `active`, não deixa nenhum teste pegar isso. Não é corrigido aqui, e a linha "Foco da janela" aponta para ele.

Fora do escopo: consertar os leitores ou dar `active` à imitação (SOF-722); acrescentar item em `docs/reference/manual-checks.md`; reescrever outras linhas da referência além da remissão no vigia de arquivos.

Mudou: só `docs/reference/vscode-api.md` (a linha "Foco da janela" e a remissão na linha do vigia de arquivos). Nenhum termo novo no glossário, e `DESIGN.md`, `GLOSSARY.md`, `fixtures/README.md`, `docs/reference/manual-checks.md`, `docs/validation/28-push-and-create-pr.md` e `docs/README.md` (a feature 28 continua `entregue`) ficaram como estavam.

## Correções da feature 28, terceira rodada (SOF-736)

Um achado, o SOF-722, registrado no planejamento da SOF-720 e aprovado na triagem SOF-730, virou a feature de correções SOF-736, que também não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-736, SOF-737 (planejamento) e SOF-745 (PR #306). O dono decidiu em 2026-12-30, num cartão do planejamento (SOF-737). Na tela não muda nada; o que muda é que parar de mexer na janela, ou voltar a mexer, com ela já focada, não relê mais a `Reference` nem a árvore e não gasta a pergunta do `Create PR` ao `gh`.

Antes, o aviso de mudança do estado da janela chegava também quando só a atividade mudava, e os três leitores (a view `Reference`, a identidade do git e a linha do PR depois do `Create PR`) liam todo aviso com `focused: true` como volta do foco. A `Reference` e a identidade relam o git à toa, e o `Create PR` podia perguntar ao `gh` antes de o PR existir e tirar a marca do "esperando o PR": quando o dono voltava de verdade, a linha continuava `no PR` até o próximo Sync. A imitação do `vscode`, sem `active`, não deixava nenhum teste pegar o caso.

Do dono:

1. **Só a volta de verdade conta** (SOF-722, SOF-745, PR #306): a janela passar de sem foco para com foco. Um aviso com a janela já focada (a atividade que mudou) não relê nada e não pergunta nada ao `gh`; um aviso com a janela sem foco nunca é volta.
2. **O ponto de partida é lido ao ligar**: cada leitor cria o seu vigia do foco com o `focused` de `window.state` naquele momento, em vez de supor a janela focada. Se a extensão ligou com a janela em segundo plano, a primeira vez que o usuário volta a ela conta como volta.
3. **O texto do `Create PR` no `DESIGN.md` diz a volta com mais precisão**: é a janela ganhar o foco depois de tê-lo perdido, e parar de mexer ou voltar a mexer, com ela já focada, não conta. Nenhum texto da extensão mudou.
4. **`docs/reference/manual-checks.md` não ganhou item e o roteiro de validação da feature 28 não ganhou passo** (dono): os passos do `Create PR` com a volta à janela continuam valendo do mesmo jeito, e os testes cobrem a regra. Sem captura de tela e sem teste no VS Code de verdade, que não consegue mudar a atividade.

Do planejamento, confirmadas pelo dono no mesmo cartão:

5. **A regra fica num lugar só do núcleo** (`src/core/focus-return.ts`): `FocusReturn`, criado por `createFocusReturn(focused)`, recebe o foco de cada estado avisado, guarda o último e diz se aquele estado é uma volta. A camada fina tem uma peça só, `onFocusReturn` (`src/vscode/focus-return.ts`), que lê `window.state.focused`, ouve o aviso e chama o leitor só na volta; os três leitores a usam, e o que cada um faz numa volta não mudou (o silêncio de 0,3 s da `Reference` e da identidade, a pergunta única do `Create PR`).
6. **A imitação tem a atividade**: `window.state` é `{ focused, active }`, o aviso entrega o estado inteiro, `host.setWindowActive(active)` muda a atividade e, como `host.setWindowFocused`, avisa só quando o campo muda. Os dois campos são independentes, e `host.reset` volta a focada e ativa.
7. **Um ticket só** (dono), o SOF-745, que esperou as correções da feature 27 (SOF-683), antes na fila.

Achado novo da revisão, que segue na triagem: o SOF-748. A identidade do git repete à mão o silêncio de `quietly` em `announceChanges`, sem a guarda "depois do descarte não faz nada": duas cópias da mesma regra e, num caso raro, uma releitura com a extensão já desligada. Não é corrigido aqui.

Fora do escopo: mudar o que cada leitor faz numa volta (o silêncio de 0,3 s, a pergunta única do `Create PR`, o ciclo de 5 minutos do PR); usar a atividade da janela para alguma coisa; item novo em `docs/reference/manual-checks.md` e passo novo em `docs/validation/28-push-and-create-pr.md`; cenário novo do simulador; teste no VS Code de verdade.

Mudou: `DESIGN.md` (o texto do `Create PR`), `GLOSSARY.md` (`FocusReturn` na linha `Create PR`) e `docs/reference/vscode-api.md` (a linha "Foco da janela"), no PR do ticket, e este registro. Nenhum termo novo no glossário, e `fixtures/README.md`, `docs/reference/manual-checks.md`, `docs/validation/28-push-and-create-pr.md` e `docs/README.md` (a feature 28 continua `entregue`) ficaram como estavam.

## Correções da feature 28, quarta rodada (SOF-754)

Um achado, o SOF-748, registrado na revisão da SOF-745 (as correções da terceira rodada) e aprovado na triagem SOF-753, virou a feature de correções SOF-754, que também não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-754, SOF-755 (planejamento) e SOF-756 (PR #314). O dono decidiu em 2026-12-30, num cartão do planejamento (SOF-755). Na tela não muda nada; o que muda é que a árvore `Stories` não lê mais a pasta das Stories nem chama o git depois de a extensão ser desligada.

Antes, a identidade do git escrevia à mão, em `announceChanges`, a espera de 0,3 s de silêncio que a view `Reference` faz com a peça `quietly` da camada fina, e a cópia não tinha a guarda de "depois do descarte não faz nada". Ao desligar, as peças são descartadas uma por vez, na ordem em que foram registradas, e o temporizador da identidade saía antes do vigia da pasta das Stories: um aviso do vigia nesse intervalo armava um temporizador novo, e a pasta era relida 0,3 s depois, com a extensão já desligada. Uma releitura que estava na fila quando a extensão foi desligada também começava mesmo assim, porque a guarda só barrava os avisos depois da leitura.

Do dono:

1. **A árvore `Stories` usa a mesma peça de silêncio da `Reference`** (SOF-748, SOF-756, PR #314): `announceChanges` troca o temporizador próprio pela `quietly(context, onChange)`. Saíram o temporizador escrito à mão, o descarte dele e o uso direto de `QUIET_TIME_MS` na identidade. O que dispara o silêncio não mudou: a volta do foco e os avisos do vigia da pasta das Stories que a regra do núcleo manda reler. Com a extensão ligada, a árvore se relê depois de 0,3 s de silêncio, uma vez por rajada, como antes.
2. **A releitura que estava na fila também deixa de rodar** (SOF-756): na fila de leituras, uma releitura que chega à sua vez com a extensão desligada não lê a pasta das Stories nem chama o git. A leitura que já estava em curso no desligamento termina, e a guarda que barra os avisos depois dela continua.
3. **Nenhum documento muda** (dono): `DESIGN.md` (os 300 ms) e `docs/reference/vscode-api.md` (os 0,3 s) continuam certos, e `docs/reference/manual-checks.md` e `docs/validation/28-push-and-create-pr.md` não ganharam item nem passo.
4. **A correção é conferida só pelos testes da camada fina**, no teste da árvore `Stories`, com a imitação do `vscode`, sem captura de tela e sem teste no VS Code de verdade (dono). A imitação não ganhou nada.
5. **Um ticket só** (dono), o SOF-756, que esperou a feature 33 (SOF-604), antes na fila.

Do planejamento, confirmada pelo dono no mesmo cartão:

6. **A releitura da fila devolve a leitura anterior**, sem chamar o disco nem o git e sem avisos; a que estava em curso termina sem avisar a árvore nem as decorações.

Dois testes novos: o do desligamento uma peça por vez, com um aviso do vigia depois de cada uma (falhava antes da mudança, porque sobrava um temporizador), e o da leitura na fila. Este desliga todas as assinaturas menos a primeira: em `start.ts` a primeira (`work.stop()`) corta as portas, e depois dela o disco e o git nunca respondem, então com tudo desligado o teste já passava sem a guarda e não a enxergava. O teste da fila, por isso, depende de a primeira assinatura ser a que corta as portas, e o comentário do teste diz isso.

Achado novo da revisão, que segue na triagem: o SOF-768. A fila de leituras da view `Reference` (`readAgain`, em `src/vscode/reference-view.ts`) é o mesmo desenho e ficou sem a guarda antes da leitura: uma releitura que estava na fila no desligamento começa mesmo assim, e só os avisos depois dela são barrados. Hoje a proteção vem da ordem das assinaturas em `start.ts`. Não é corrigido aqui, e as duas filas se comportam diferente no desligamento até lá.

Fora do escopo: mudar o tempo do silêncio ou o que dispara a releitura; a espera dos worktrees (`quietlyEach`, 1 s), que já tem a guarda; outras leituras da identidade depois do descarte (a dos worktrees, as perguntas ao `gh`); cenário novo do simulador; teste no VS Code de verdade.

Mudou: `src/vscode/identity.ts` e `src/vscode/stories-view.test.ts`, no PR do ticket, e este registro. Nenhum termo novo no glossário, e `DESIGN.md`, `GLOSSARY.md`, `fixtures/README.md`, `docs/reference/`, `docs/validation/28-push-and-create-pr.md` e `docs/README.md` (a feature 28 continua `entregue`) ficaram como estavam.

## Correções da feature 28, quinta rodada (SOF-772)

Um achado, o SOF-768, registrado na revisão da SOF-756 (as correções da quarta rodada) e aprovado na triagem SOF-770, virou a feature de correções SOF-772, que também não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-772, SOF-773 (planejamento) e SOF-778 (PR #318). O dono decidiu em 2026-12-30, num cartão do planejamento (SOF-773). Na tela não muda nada; o que muda é que as views `Reference` e `Where am I` não começam mais a releitura que estava na fila quando a extensão foi desligada.

Antes, a fila de leituras da view `Reference` (`readAgain`) não tinha a guarda que a SOF-756 pôs na fila da identidade: uma releitura que chegava à sua vez com a extensão desligada chamava o git mesmo assim, e só não chegava a ele por causa da ordem das assinaturas em `start.ts`. A view `Where am I` tinha o mesmo defeito, encontrado no planejamento: a releitura da fila lia o disco (as cópias do arquivo da aba ativa) e ajustava a chave de contexto dos botões do editor (`setContext`) depois do descarte.

Do dono:

1. **A releitura da fila da `Reference` deixa de rodar** (SOF-768, SOF-778, PR #318): uma leitura que chega à sua vez com a extensão desligada devolve a leitura anterior, sem chamar o git, sem avisos e sem escrever as entradas das configurações. É a mesma guarda da fila da identidade.
2. **A `Where am I`, com o mesmo defeito, entrou nesta rodada, no mesmo ticket**, em vez de virar achado: a releitura da fila devolve a leitura anterior, sem ler o disco e sem ajustar a chave de contexto. O agrupamento de uma rajada numa releitura só não mudou.
3. **Nenhum documento muda** (dono): `DESIGN.md`, `GLOSSARY.md`, `docs/reference/`, `docs/reference/manual-checks.md` (sem item novo) e `docs/validation/28-push-and-create-pr.md` (sem passo novo) ficam como estão.
4. **A correção é conferida só pelos testes da camada fina**, nos testes das duas views, com a imitação do `vscode`, sem captura de tela e sem teste no VS Code de verdade (dono). A imitação não ganhou nada.
5. **Um ticket só** (dono), o SOF-778, que esperou as correções da feature 27 (SOF-746), antes na fila.

Do planejamento, confirmada pelo dono no mesmo cartão:

6. **A leitura em curso termina:** nas duas views, a que já estava em curso no desligamento não é cortada, e só os avisos depois dela são barrados, como a fila da identidade faz. A da fila devolve a leitura anterior, sem chamar o git, ler o disco nem ajustar a chave de contexto.

Dois testes novos, um por view, no molde do teste da fila da árvore `Stories` (SOF-756): seguram uma leitura em curso, pedem outra depois dela, desligam todas as assinaturas menos a primeira (a que corta as portas) e soltam a primeira. Sem a correção, a `Reference` chama o git a mais e a `Where am I` lê o disco e chama `setContext` a mais. As três filas de leituras da camada fina passam a se comportar igual no desligamento, sem depender da ordem das assinaturas.

Fora do escopo: cortar a leitura que já estava em curso no desligamento; mudar a ordem das assinaturas em `start.ts`; mudar quando as views se releem ou o tempo do silêncio; outras leituras depois do descarte que não passam por estas duas filas; cenário novo do simulador; teste no VS Code de verdade.

Mudou: `src/vscode/reference-view.ts`, `src/vscode/where-am-i-view.ts` e os testes das duas, no PR do ticket, e este registro. Nenhum termo novo no glossário, e `DESIGN.md`, `GLOSSARY.md`, `fixtures/README.md`, `docs/reference/`, `docs/validation/28-push-and-create-pr.md` e `docs/README.md` (a feature 28 continua `entregue`) ficaram como estavam. Nenhum achado novo foi registrado nesta rodada.

## Notas

- **Entregue em quatro PRs:** o botão e a confirmação do Push (SOF-679, #285), o aviso de alpha (SOF-680, #286), o botão "Create PR" (SOF-681, #287) e a volta do foco que mostra o PR criado (SOF-682, #288, que também escreveu o roteiro de validação).
- **O que o dono confere:** `docs/validation/28-push-and-create-pr.md`. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono marcar.
- **Comando de git novo**, testado no sandbox e registrado em `docs/reference/git-commands.md`: `git push -u origin {branch}`. Comando novo do `gh`: `gh repo view --json url`, com a gravação `fixtures/gh/repo-view-shared-types.json`.
- **O sandbox não mudou:** o cenário `push-confirm-alpha` põe a versão `1.4.0-alpha.2` só no exemplo do simulador (`fixtures/README.md`).
- **Sem teste dentro de um VS Code de verdade** nesta feature. Só o dono confere, à mão (`docs/reference/manual-checks.md`): um Push real para um repo que o token alcança e para um que não alcança, o "Create PR" no Codespace (no desktop e no navegador, anotando se o VS Code perguntou antes de abrir o site) e o `gh repo view` num clone com mais de um remoto.

## Fora do escopo

- Force-push e qualquer reescrita de histórico.
- Branch que divergiu do próprio remoto: a extensão só mostra o erro do Push.
- Criar o PR sem passar pelo navegador, ou preencher título e descrição.
- Mesclar, fechar ou comentar o PR.
- Saber se o pacote alpha foi mesmo publicado.
- Mostrar o estado do PR e do CI (`16-pr-status`).

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `04-worktree-status`: `↑{n}` e `local only`.
- `16-pr-status`: a linha `pr` e o estado "sem PR".
- `27-commit` não é obrigatória, mas é de onde vêm os commits no fluxo normal.
