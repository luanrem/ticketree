# 11: Conflict preview

## O que é

Antes de clicar em Update, a linha da Sub-task já diz se a default entra sem conflito ou em quantos arquivos vai dar conflito. Você decide com a informação na frente, sem tentar para ver.

## Como deve ser

- Quando a Sub-task está atrás da default, o worktree está limpo e a prévia é conhecida, o pedaço `↓` da descrição vira `↓{n} · no conflicts` ou `↓{n} · conflict in {k} files`. Com um arquivo só, `conflict in 1 file`.
- Sem conflito, a gravidade do pedaço continua Atenção. Com conflito, passa a Erro, e o rótulo da linha fica na cor de Erro (C5).
- O tooltip da linha lista os arquivos em conflito, um por linha, todos, com o caminho inteiro dentro do repo e na ordem em que o git os dá. Sem conflito, diz `{n} commits behind main, no conflicts expected`.
- A prévia é calculada sem tocar em nada: nem arquivo, nem stage, nem branch.
- A prévia só enxerga o que está comitado. Por isso só aparece em worktree sem alteração local (nem staged, nem não staged, nem arquivo novo). Com alteração local, a linha mostra só `↓{n}`.
- Em clone raso não há prévia.
- Sem atraso da default não há prévia.
- Vale na branch e em HEAD solto. Com o repo em `no access`, a prévia continua, calculada com o que a última busca que deu certo deixou.
- A prévia chega na mesma leitura do worktree: a linha muda de uma vez só, sem passar por um estado sem prévia. O item Arquivo da status bar, que usa os mesmos pedaços, mostra a prévia também.
- A prévia é recalculada depois de cada Sync daquele repo (clicado ou busca automática), e quando o worktree fica limpo ou ganha um commit. Enquanto o commit do worktree e o de `origin/<default>` não mudam, a extensão lembra o resultado, na memória da janela, e não roda o git de novo.
- O cálculo nunca pede senha e desiste em 30 segundos.
- Se o cálculo falhar, a linha mostra só `↓{n}`, sem aviso na tela. O canal de saída `Ticketree` recebe `{caminho do worktree}: {primeira linha do erro}`. Uma falha não é lembrada: a leitura seguinte tenta de novo.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] A linha da Sub-task `ACME-201`, limpa, tem a descrição `↓5 · conflict in 2 files ↑2`, e o rótulo usa a cor `list.errorForeground`. (teste do adaptador, com o sandbox)
- [x] O tooltip dessa linha traz os dois caminhos em conflito do sandbox, um por linha. (teste da camada fina, com o sandbox)
- [x] A linha da Sub-task `ACME-101`, com os dois arquivos staged, tem a descrição `↓3 ●2`, sem prévia, e o rótulo usa `list.warningForeground`. (teste do adaptador, com o sandbox)
- [x] Depois que o teste comita os dois arquivos de `ACME-101`, a descrição passa a ser `↓3 · no conflicts ↑1`, e o rótulo continua em `list.warningForeground`. (teste do adaptador, com o sandbox)
- [x] Um conflito em um arquivo só dá o texto `conflict in 1 file`. (teste do núcleo)
- [x] A linha da Sub-task `ACME-202`, que não está atrás da default, não tem `no conflicts` nem `conflict in`. (teste do adaptador, com o sandbox)
- [x] Depois de calcular a prévia de `ACME-201`, o commit da branch, o stage e os arquivos do worktree são os mesmos de antes, e não há merge em andamento. (teste do adaptador, com o sandbox)
- [x] Um worktree criado no repo raso `docs-site` não tem `no conflicts` nem `conflict in` na descrição. (teste do adaptador, com o sandbox)
- [x] Com `ACME-101` limpa, depois que o teste acrescenta à `main` do remoto um commit que mexe nas mesmas linhas e roda o Sync, a descrição passa a ter `↓4 · conflict in 1 file`. (teste do adaptador, com o sandbox)
- [x] Quando o port de git imitado devolve erro no cálculo, a descrição é `↓5 ↑2`, e nenhum aviso é mostrado. (teste do núcleo)
- [x] O simulador tem o cenário `conflict-preview`, e `pnpm shot` grava as duas imagens dele, com uma linha sem conflito e uma com conflito. (captura do simulador)
- [x] O tooltip, por tabela: `5 commits behind main, conflict in 2 files:` seguido de um caminho por linha; `1 commit behind main, conflict in 1 file:` seguido do caminho; `3 commits behind main, no conflicts expected`. Com 40 arquivos em conflito, o tooltip tem as 40 linhas de caminho, na ordem em que o git os deu. (teste do núcleo)
- [x] O tooltip de `ACME-201` traz `5 commits behind main, conflict in 2 files:`, `src/invoices/filters.tsx` e `src/invoices/list.tsx`, nesta ordem, cada um na sua linha, com o caminho inteiro dentro do repo. Depois do commit dos dois arquivos de `ACME-101`, o tooltip dela traz `3 commits behind main, no conflicts expected`. (teste da camada fina, com o sandbox)
- [x] Um worktree limpo em HEAD solto, criado pelo teste no commit de `ACME-101` com `git worktree add --detach`, tem a descrição `↓3 · no conflicts`. (teste do adaptador, com o sandbox)
- [x] Com o git imitado, quando `ACME-101` passa de dois arquivos staged para limpa com um commit novo, a descrição da linha passa de `↓3 ●2` direto para `↓3 · no conflicts ↑1`: nenhuma mudança da árvore mostra `↓3 ↑1` no meio. (teste da camada fina)
- [x] Com o port de git imitado que conta as chamadas: duas leituras seguidas de `ACME-201` com o mesmo commit da branch e o mesmo da `main` calculam a prévia uma vez; um commit novo na branch, ou na `main`, calcula de novo; um cálculo que falhou não é lembrado, e a leitura seguinte tenta de novo. (teste do núcleo)
- [x] Um worktree com alteração local, um de clone raso, um sem atraso e um com default desconhecida não pedem a prévia ao git. (teste do núcleo)
- [x] O cálculo roda com `GIT_TERMINAL_PROMPT=0`. Com um tempo limite curto dado pelo teste e um cálculo que não termina, o processo é encerrado e o resultado é uma falha; com o limite padrão, de 30 segundos, o texto da falha é `timed out after 30 seconds`. (teste do adaptador)
- [x] Quando o cálculo falha, o canal de saída `Ticketree` recebe `{caminho do worktree}: {primeira linha do erro}`, limpa de segredo, uma linha por leitura que falhou, e nenhum aviso aparece na tela. (teste da camada fina, com o git imitado)
- [x] Com `web-app` em `no access`, a descrição de `ACME-201` é `↓5 · conflict in 2 files ↑2 no access`, na cor de Erro. (teste do núcleo)
- [x] No cenário `conflict-preview`, a view `Stories` mostra as Stories `ACME-100` e `ACME-200` abertas, com `101 billing-api ↓3 · no conflicts ↑1` na cor de Atenção e `201 web-app ↓5 · conflict in 2 files ↑2` na cor de Erro. (captura do simulador, com teste do cenário)

## Decisões já tomadas

- A linha diz antes do clique se a default entra com ou sem conflito. Foi um pedido do autor na segunda rodada do desenho.
- A prévia compara só o que está comitado. No fluxo do autor o trabalho fica staged, então o Update fica desabilitado com alteração local e a prévia espera o worktree ficar limpo.
- Em clone raso a prévia falha, e o merge também (confirmado em sandbox). Lá não se calcula.
- Calcular a prévia não muda nada no disco, então pode rodar junto com as leituras.
- O git é chamado por linha de comando (ADR 0008). Os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **Texto e gravidade (núcleo):** função pura que recebe a leitura do worktree, o `no access` e a prévia, e devolve os pedaços do C5 e o tooltip. Testada por tabela, incluindo singular, 40 arquivos, falha, ausência de prévia, `no access` e HEAD solto.
- **Quando pedir a prévia (núcleo):** a regra de em quais worktrees a prévia roda (limpo, atrás da default, repo não raso, default conhecida). Testada com estados imitados.
- **A leitura com prévia e a prévia lembrada (núcleo):** testadas com o port de git imitado que conta as chamadas: o par de commits igual calcula uma vez, o par novo calcula de novo, a falha não é lembrada.
- **O cálculo (adaptador):** testado contra o sandbox, que traz um conflito armado em `ACME-201`. Confere também que nada mudou no worktree, que o que o cálculo escreve na pasta do git não é ouvido pelo vigia, o HEAD solto, o clone raso, o commit novo na `main` do remoto mais o Sync, e o tempo limite com um limite curto dado pelo teste.
- **Linha, tooltip e canal de saída (camada fina):** testados com a imitação do `vscode`, com o sandbox ou o git imitado, inclusive a linha que muda uma vez só.
- **Simulador:** o cenário `conflict-preview`, nas duas imagens de tema, com teste do cenário. É apoio a quem revisa.
- **Não se testa:** o merge de verdade, que é do `25-update`, e nada dentro de um VS Code de verdade: o dono confirmou que cada critério é verificado onde o documento diz.
- **Só o dono testa à mão:** num clone feito com filtro de arquivos sob demanda (`--filter=blob:none`), o cálculo precisa de rede e de credencial. Medir o tempo nos repos de verdade e conferir que a falha de rede só tira a prévia da linha, sem aviso, com a linha no canal de saída. O roteiro está em `docs/validation/11-conflict-preview.md` e a pendência em `docs/reference/manual-checks.md`.

## Decisões do planejamento

O planejamento (SOF-108) respondeu os dois itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu num cartão de 14 perguntas em 2026-12-02. Todas seguiram a recomendação.

1. **Texto do tooltip:** o que o `DESIGN.md` já prevê: `5 commits behind main, conflict in 2 files:` e um caminho por linha; `3 commits behind main, no conflicts expected`; com um arquivo, `conflict in 1 file:`.
2. **O caminho de cada arquivo:** o caminho inteiro dentro do repo, na ordem que o git dá.
3. **Limite de arquivos no tooltip:** nenhum. Todos os arquivos em conflito aparecem.
4. **O seletor "Update…" de uma Story:** segue a regra da linha. Sub-task com alteração local fica sem prévia, e não aparece com `no conflicts`. A decisão está registrada em `docs/features/26-update-picker.md`.
5. **HEAD solto:** um worktree limpo, atrás da default, em HEAD solto também mostra a prévia.
6. **Quando a linha muda:** de uma vez só, com a prévia calculada na mesma leitura do worktree.
7. **Lembrar o resultado:** a extensão lembra a prévia, na memória da janela, enquanto o commit da branch e o da `main` não mudam. Um cálculo que falhou não é lembrado.
8. **Tempo limite:** 30 segundos, sem nunca pedir senha.
9. **Falha do cálculo:** o canal de saída `Ticketree` recebe `{caminho do worktree}: {primeira linha do erro}`, sem aviso na tela.
10. **Repo `no access`:** a linha continua mostrando a prévia calculada com o que já foi buscado.
11. **Cenário do simulador:** `conflict-preview`, com as Stories `ACME-100` e `ACME-200` abertas, a `101` sem conflito e a `201` com conflito.
12. **Cenários que já existem:** as imagens passam a mostrar a prévia na linha da `201`.
13. **Onde testar:** onde o documento diz, sem teste dentro de um VS Code de verdade.
14. **Quando escrever:** a spec saiu primeiro e os tickets só quando as features 09 e 10 terminaram.

Consequências diretas das respostas:

- Lembrar por par de commits exige ler o commit do worktree e o de `origin/<default>` em toda leitura, sem rede (`git rev-parse HEAD origin/<default>`). O comando foi testado no sandbox e está em `docs/reference/git-commands.md`.
- A regra de quando calcular e a prévia lembrada ficam no núcleo, na leitura de um worktree (`readWorktreeState`); a camada fina (`WorktreeStates`) só troca a chamada.
- O tempo limite estourado é uma falha como as outras, com o texto `timed out after 30 seconds`, no mesmo formato do `timed out after 2 minutes` da busca (feature 09). Ele só aparece no canal de saída.
- A linha no canal passa pela limpeza de segredo da feature 09 (`withoutSecret`), porque num clone com filtro o erro do git pode trazer o endereço do remoto.
- Como a prévia faz parte do pedaço `↓`, o item Arquivo da status bar a mostra também, pela regra do C8, sem decisão nova.
- Os textos de tela entraram no `DESIGN.md` (C5 e C11), o comando e as armadilhas em `docs/reference/git-commands.md` e os termos no `GLOSSARY.md`: Conflict preview e Git port.

## Mudanças da correção da feature 11

Os achados da revisão da feature 11 viraram a feature de correções SOF-164, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-164 e SOF-179 a SOF-182. O dono decidiu em 2026-12-04, num cartão (SOF-166), com 7 respostas, todas na recomendação. Nada muda na tela, no `DESIGN.md` nem no glossário.

1. **A prévia é calculada com os dois commits que a leitura do worktree leu**, os mesmos que nomeiam a prévia guardada, e não com `HEAD` e `origin/<default>` perguntados de novo. A porta do git da prévia recebe a pasta e o par de commits. Um commit ou uma busca no meio do cálculo não deixa mais a prévia de um par guardada com o nome de outro. A forma nova do comando, conferida no sandbox, está em `docs/reference/git-commands.md`. No teste do adaptador, a branch default que o clone não tem virou um commit que o clone não tem.
2. **A primeira linha de um erro é a primeira linha com texto, sem os espaços das pontas.** Quebra por `\n` ou `\r\n`; uma mensagem só de linhas em branco dá texto vazio.
3. **Uma peça só no núcleo para a primeira linha de um erro** (`src/core/first-line.ts`, SOF-104). Usam-na as configurações das abas e travas (o aviso de não salvo e o arquivo que não se lê), as cores das Stories, os pedidos de abrir no Git do VS Code e a leitura do estado do worktree, que perderam a cópia que cada um tinha. Consequência: os avisos das configurações e das cores passam a pular linha em branco e a aparar espaço, o que só os pedidos de abrir faziam. No máximo muda um espaço no fim ou uma linha em branco numa linha do canal de saída.
4. **O detalhe da leitura de worktree que falha, e o da prévia que lança, são só a primeira linha com texto.** A linha do canal de saída `Ticketree` da leitura que falhou passa a ter uma linha só, `{caminho do worktree}: {primeira linha do erro}`.
5. **A senha é tirada na camada fina**, com `withoutSecret`, na linha da leitura que falhou, ao lado de onde a da prévia já era tirada. A camada fina continua sem decidir nada.
6. **A referência de comandos ganhou a linha "Prévia de conflito, com tempo limite"**: `GIT_TERMINAL_PROMPT=0`, limite de 30 segundos, falha `timed out after 30 seconds`. O limite foi conferido com um `git` falso no `PATH`, não com um `merge-tree` lento de verdade; o encerramento é o mesmo da busca, conferido no sandbox.
7. **Sem roteiro de validação novo.** Os testes cobrem tudo, e o roteiro da feature 11 (`docs/validation/11-conflict-preview.md`) continua valendo como está. Como é a primeira feature de correções da fila, isso vale de modelo para as próximas, se o dono não disser outra coisa.

Também mudou, sem decisão nova: o comentário de `EXAMPLE_WORKTREES` (`sim/ports/example-worktrees.ts`) aponta para `src/node/conflict-preview.test.ts`, que confere a prévia com o git de verdade.

Ficaram de fora, como achados: a leitura das pastas do git de um worktree, que manda a falha ao canal de saída sem limpar segredo e com todas as linhas (SOF-168), e o adaptador do disco, que ainda tem a sua cópia da primeira linha de um erro (SOF-178). Os dois foram tratados na feature seguinte, abaixo.

## Mudanças das correções das correções da feature 11

Os dois achados que a correção acima deixou de fora viraram a feature de correções SOF-187, que também não tem documento próprio. Spec e tickets estão nas issues SOF-187, SOF-205 (PR #81) e SOF-206 (PR #82). O dono decidiu em 2026-12-04, no grill da SOF-188. Nada muda na tela, no `DESIGN.md` nem no glossário.

1. **A linha do canal de saída da falha das pastas do git de um worktree é limpa como a da leitura que falhou** (SOF-168). Quando a porta do git lança, a primeira linha do erro vem da peça do núcleo (`firstLineOf`), e não mais a mensagem inteira. Lance ou responda que falhou, usuário e senha de um endereço de remoto saem na camada fina, com `withoutSecret`, logo antes de escrever no canal. A linha fica `{caminho do worktree}: {primeira linha do erro}`, o formato de C5 ("Leitura que falhou") e de C11 no `DESIGN.md`. O worktree continua ouvido pelos seus arquivos, e as pastas do git são perguntadas de novo quando a lista muda, como antes. Nenhuma peça nova no núcleo.
2. **O adaptador do disco perdeu a sua cópia da primeira linha de um erro** (SOF-178). O detalhe de um arquivo que existe e não se lê, nas leituras de texto e de bytes, vem de `firstLineOf`, no mesmo molde do resto do Ticketree: a primeira linha com texto, sem os espaços das pontas. No máximo muda um espaço no fim numa linha do canal de saída (C4, "Cópia que não se lê").
3. **Só a linha do achado foi corrigida, e só a cópia do disco foi trocada.** As outras duas linhas de erro do mesmo arquivo dos vigias (`Could not read the worktree {caminho}: {erro}` e `Could not watch the worktrees: {erro}`) e as outras onze linhas da camada fina com o mesmo problema ficaram no achado SOF-189, para uma triagem futura. A cópia da primeira linha no adaptador do git também ficou: ela lê o que o git escreve e já dá o mesmo resultado da regra.
4. **A troca no disco é provada pelos testes de hoje do adaptador, com o disco de verdade, e pela revisão.** Não há teste que finja o disco: o disco de verdade só dá erros de uma linha, e a regra já é testada no núcleo. A falha das pastas do git tem dois testes da camada fina com o git imitado (a porta lança um erro de duas linhas com usuário e senha no endereço; a porta responde que falhou com o mesmo endereço), que conferem a linha exata do canal.
5. **Sem roteiro de validação novo**, como nas correções da 11. O roteiro da feature 11 continua valendo como está.

## Mudanças da rodada de 2026-12 (SOF-196)

O achado que as correções acima deixaram para a triagem (SOF-189) entrou na feature de correções SOF-196, que não tem documento próprio. O dono decidiu em 2026-12-08, no grill da SOF-204. Esta rodada não tem roteiro de validação. Spec e tickets nas issues SOF-196 e SOF-231 (PR #97), SOF-232 (PR #98), SOF-233 (PR #99).

1. **Toda linha de falha do canal de saída `Ticketree` leva só a primeira linha do erro, sem usuário e senha** (SOF-189). Eram dezessete linhas que escreviam a mensagem inteira do erro, com todas as linhas e sem tirar usuário e senha de um endereço como `https://user:token@example.test/web-app.git`: treze na camada fina e quatro no núcleo. As do núcleo são o erro que escapa da busca na fila do Sync, as duas da busca automática (a rodada que falha e a leitura dos repos que falha) e a leitura da hora da última busca que falha por inteiro.
2. **Uma peça só decide a linha de uma falha:** `firstLineOfFailure`, em `src/core/first-line.ts`, ao lado de `firstLineOf`. Dá a primeira linha com texto do erro, aparada, com `withoutSecret` aplicado; nada com texto dá texto vazio. As dezessete linhas a usam, e nenhuma escreve `error.message`. A camada fina não decide nada (ADR 0003). Os textos das linhas não mudam.
3. **Cada uma das dezessete linhas tem um teste que provoca a falha** com um erro de duas linhas e um token no endereço, e confere a linha exata do canal. Onde o VS Code de mentira não conseguia fazer a chamada falhar (a chave de contexto, o aviso, a barra de progresso, a gravação no estado do workspace), a imitação ganhou a peça do palco que a faz falhar, com teste próprio.
4. **O guia de tela traz a regra e a lista:** C11 do `DESIGN.md` tem o item "Linhas de falha do canal de saída", com a regra geral e o texto de cada linha que ainda não estava no guia. Duas delas (`ticketree.lastFetch: …` e `{id da view}: …`) estavam entre as quatro que o achado da leitura da feature 13 apontou.
5. **O que ficou como estava:** as linhas que já cortavam e limpavam (a leitura de um worktree e a prévia que falham, as pastas do git de um worktree, a busca e o avanço da Reference do Sync, o Pull) e as linhas `git reported a conflict without naming a file` e `git failed` sem lugar no guia, que são da feature 13.

## Mudanças da segunda rodada de 2026-12 (SOF-245)

Dois achados da revisão da SOF-196 entraram na feature de correções SOF-245, que não tem documento próprio. O dono decidiu em 2026-12-09, no grill da SOF-246. Esta rodada não tem roteiro de validação, e o de `docs/validation/11-conflict-preview.md` continua como está. Nenhuma tela muda. A feature inteira está em `docs/features/09-sync.md`.

1. **Uma leitura de worktree pedida durante outra que lança lê de verdade** (SOF-239, SOF-251, PR #106). Em `src/vscode/worktree-states.ts`, a fila de leituras de cada worktree encadeava a seguinte só no caminho de sucesso da anterior (a limpeza da fila é da SOF-233). Quando a porta do git lançava, a segunda leitura, pedida por uma mudança no disco enquanto a primeira rodava, rejeitava com o erro da primeira sem ler, ficava guardada como "pedida e não começada", e dali em diante todo pedido de leitura desse worktree devolvia a mesma rejeição até a janela ser recarregada: a linha parava no estado antigo e o canal `Ticketree` repetia `Could not read the worktree {caminho}: …` a cada mudança no disco. Agora a leitura seguinte é encadeada nos dois desfechos da anterior (`then(run, run)`). Continuam valendo o máximo de leituras ao mesmo tempo, a mais nova ser a última a chegar e pedir de novo antes de a leitura começar ser pedir a mesma leitura. Uma leitura que lança é contada a quem a pediu, e só a ele: a seguinte do mesmo worktree não herda o erro.
2. **Dois testes da camada fina, com o VS Code de mentira, provam isso** (SOF-239, SOF-251), no molde de "when git throws instead of answering": a porta do git é a de exemplo, com a leitura da ACME-101 em `billing-api` trocada por uma que lança uma vez e espera o teste soltar. O primeiro confere que a segunda leitura, pedida enquanto a primeira roda, lê, que a linha da ACME-101 passa ao estado que o git deu a ela e que o canal recebe uma linha só, a da leitura que lançou. O segundo confere que uma terceira leitura, pedida depois de a segunda terminar, também lê, e que o canal não ganha outra linha de falha. Com o encadeamento só no caminho de sucesso, os dois falham.
3. **O git de mentira do teste da prévia de conflito usa o ajudante `fakeGit`** (SOF-238, SOF-250, PR #107), como os da busca e do Pull. As asserções não mudam. Ver `docs/features/09-sync.md`.

## Em aberto

Os dois itens do grill foram respondidos (ver "Decisões do planejamento"). Sobra só a conferência que depende do VS Code de verdade e do dono, em `docs/validation/11-conflict-preview.md` e `docs/reference/manual-checks.md`: o cálculo num clone com `--filter=blob:none`, o tempo nos repos de verdade e a falha de rede que só tira a prévia da linha.

## Fora do escopo

- O Update, o Abort e o Finish (`25-update`), e o pedaço `merging · conflict in {k} files`.
- O seletor de vários worktrees (`26-update-picker`); só a regra dele ficou decidida aqui.
- Prever conflito do Pull, que só faz fast-forward.
- Prever conflito entre duas Sub-tasks.
- Prever conflito com alteração local (staged ou não).
- Gravar a prévia entre janelas.
- Limite de arquivos no tooltip, ou um texto como `and 30 more`.
- Aviso na tela quando o cálculo falha.
- Teste dentro do VS Code de verdade.

## Depende de

- `04-worktree-status`: o pedaço `↓` e a gravidade da linha.
- `09-sync`: o recálculo depois da busca, a gravidade Erro, o `no access`, o tempo limite e a limpeza de segredo.
