# 27: Commit

## O que é

Quando uma sessão termina um plan ticket, ela deixa as alterações staged e uma mensagem sugerida no plano. Você clica em "Commit" na Sub-task, vê o que vai entrar e a mensagem, ajusta se quiser e confirma. Se preferir rodar você mesmo, "Copy command" põe o mesmo comando na área de transferência.

## Como deve ser

- A linha `subtask` tem os botões `git-commit` "Commit" e `copy` "Copy command" quando há pelo menos um arquivo staged no worktree (C4). Sem nada staged, os dois somem.
- A mensagem sugerida vem do plano: é o texto da linha de feito mais recente (a de data mais recente; em empate, a do plan ticket de número maior), depois da data, como está. Sem linha de feito, sem texto nela, ou com a mensagem já usada num commit da branch que a default ainda não tem, a sugestão é só a chave da Sub-task no padrão configurável, para o usuário completar.
- "Commit" abre uma caixa de texto (C12) com a mensagem sugerida, editável, e o cursor no fim do texto. Mensagem vazia não passa; a mensagem só com a chave passa.
- Depois vem a confirmação (C13), com o que vai entrar: a mensagem, os arquivos staged (até 20, e quantos mais) e, se houver, quantos arquivos com alteração fora do stage ficam de fora.
- A extensão confere os hooks de commit no clique, antes da caixa, e de novo depois da confirmação. Se o repo tem hooks e eles estão ausentes, o commit não acontece e o aviso oferece instalar; o `Install` não continua o commit sozinho. Se a lista de arquivos staged mudou entre a confirmação e o commit, nada é comitado e o aviso diz isso.
- O commit roda com os hooks do repo. A extensão nunca os pula. Se um hook recusa, aparece o aviso de erro (C11) e o que estava staged continua staged.
- "Copy command" não roda nada: confere os hooks como o Commit, copia o comando de commit daquele worktree, com a mensagem sugerida, e avisa que copiou.
- A extensão não faz stage e não altera o plano. Quem faz o stage é a sessão; quem comita é o usuário.
- Com um merge em andamento naquele worktree, os dois botões somem: quem conclui é o Update. Em HEAD solto também, e o tooltip diz `Commit unavailable: detached HEAD`.

## Critérios de aceitação

Tudo aqui, menos o cenário, é peça nativa do VS Code e não se verifica por captura. Cada critério é verificado pelo teste que diz, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. A lista é a da spec (SOF-598), que refinou a deste documento com as decisões do planejamento (o aviso dos hooks vem no clique, decisão 8). "Sandbox" é o exemplo de `pnpm sandbox`, montado pelo teste; o teste desfaz o que fez, e o sandbox não muda.

Os botões e quando eles valem:

- [x] A linha de `ACME-101`, com 2 arquivos staged, tem os botões `git-commit` "Commit" e `copy` "Copy command", nessa ordem, depois do `Update` e antes do `Sync this repo`; a de `ACME-202`, sem nada staged, não tem nenhum dos dois. (teste da camada fina)
- [x] O Commit vale com leitura do worktree que deu certo, na branch, sem merge em andamento e com pelo menos um arquivo staged (`M`, `A`, `D`, `R`, `C` ou `T` na primeira letra do código do `status`); `??`, ` M` e o arquivo em conflito não contam. Num worktree só com alterações fora do stage, nenhum dos dois botões aparece. Os hooks ausentes, o `no access` e o clone raso não tiram os botões. (teste do núcleo)
- [x] Em HEAD solto com arquivo staged e sem merge, os dois botões somem e o tooltip ganha `Commit unavailable: detached HEAD`, depois das linhas do Update e antes da do `no access`. Sem nada staged, ou com merge em andamento, a linha não aparece. (teste do núcleo)
- [x] Com um merge em andamento, mesmo com arquivo staged, os dois botões somem, sem linha no tooltip. (teste do núcleo)
- [x] Pelo manifesto: `Commit` e `Copy command` são botões de linha só onde o tipo tem a marca `.commit`, com a categoria `Ticketree`, fora da paleta, nos grupos `inline@8` e `inline@9`; os botões e itens de hoje continuam nas mesmas linhas, com a marca nova ou sem ela. (teste da camada fina)

A mensagem sugerida:

- [x] Com a linha de feito `**Done:** 2026-11-21, ACME-201: add status filter to the invoice list`, a mensagem sugerida é `ACME-201: add status filter to the invoice list`, como está, sem o formato configurado por cima. (teste do núcleo)
- [x] Para `ACME-101`, cujo plano não tem linha de feito, é `ACME-101: `, com o espaço no fim. Com `ticketree.commitMessageTemplate` em `[{subtaskKey}] {message}`, é `[ACME-101] `. Com a configuração vazia, só espaços ou de outro tipo, vale o formato de fábrica `{subtaskKey}: {message}`. (teste do núcleo)
- [x] Com várias tarefas feitas, vale a linha de feito de data mais recente; em empate, a do plan ticket de número maior. Linha sem data legível conta como a mais antiga. Se a escolhida não tem texto depois da data, a sugestão é a da chave, mesmo que outra linha mais antiga tenha texto. (teste do núcleo)
- [x] Numa Sub-task com dois repos, a sugestão de cada linha vem só dos plan tickets com `**Repo:**` daquele repo e dos que não dizem repo. (teste do núcleo)
- [x] Se algum commit da branch que a default ainda não tem (`origin/{default}..HEAD`) tem como primeira linha a mensagem da linha de feito, a sugestão é a da chave. Com a default desconhecida, só o último commit conta. A leitura dos commits que falha não muda a sugestão, e o canal recebe `{caminho do worktree}: {primeira linha do erro}`. (teste do núcleo e do adaptador, com o sandbox)

A caixa da mensagem:

- [x] A caixa tem o título `Commit 101 in billing-api` e o texto de ajuda `Commit message`, vem preenchida com a sugestão e com o cursor no fim, sem nada selecionado. Num worktree extra, `Commit 101 in web-app`. (teste da camada fina)
- [x] Mensagem vazia, ou só com espaços, mostra `Type a commit message.` embaixo e a caixa não fecha. A mensagem `ACME-101:` sem mais nada passa. (teste da camada fina)

A confirmação:

- [x] A confirmação é modal, com o título `Commit 2 files in billing-api?`, o botão `Commit` e, no detalhe, a mensagem na primeira linha e um arquivo staged por linha, na ordem em que o git os lista: `src/late-fee.test.ts` e `src/late-fee.ts`. Com um arquivo, `Commit 1 file in billing-api?`. O renomeado aparece pelo nome novo. (teste do núcleo para o texto, da camada fina para a confirmação)
- [x] Com arquivos com alteração fora do stage (o novo que o git não acompanha, o alterado sem stage, o staged mexido depois), o detalhe ganha, no fim, `1 file with unstaged changes is not included.` ou `2 files with unstaged changes are not included.`. (teste do núcleo)
- [x] Com mais de 20 arquivos staged, o detalhe lista os 20 primeiros e depois `and 130 more files.` (com 1 a mais, `and 1 more file.`); o título continua com o total. (teste do núcleo)
- [x] Cancelar a caixa ou a confirmação não cria commit e deixa o stage como estava. (teste do adaptador, com o sandbox, e da camada fina)

O commit:

- [x] Confirmado, o worktree de `ACME-101` ganha exatamente um commit, com exatamente os 2 arquivos staged e a mensagem digitada, e fica sem nada staged; o arquivo alterado fora do stage continua fora. (teste do adaptador, com o sandbox)
- [x] Nenhuma chamada de commit feita pela extensão leva `--no-verify`, `-n`, `-a` nem caminho de arquivo: o comando é `git commit -m {mensagem}`. (teste do núcleo, com o port imitado, e do adaptador)
- [x] Do clique em `Commit` da confirmação até a releitura do fim, a linha tem o ícone `loading~spin`, a descrição `committing…` e nenhum botão. Um segundo clique na mesma linha, da caixa aberta até o fim, não faz nada; um clique com o repo em `unshallowing…`, ou com o worktree ocupado ou na fila dos Updates, também não: nenhum aviso, nenhuma caixa, nenhum comando. Numa Sub-task com um worktree extra, só a linha do commit gira. (teste da camada fina)
- [x] Com um arquivo do worktree ativo, o item Arquivo da status bar fica como estava no clique durante o commit e muda junto com a linha no fim; o pedaço do PR segue a linha `pr`. (teste da camada fina)
- [x] Dando certo, nenhum aviso: a linha mostra a releitura, sem o `●` dos arquivos comitados e com o `↑` um a mais. (teste da camada fina)
- [x] Com um hook de commit que recusa, nenhum commit é criado, os 2 arquivos continuam staged, e aparece `Commit failed in billing-api (101). {primeira linha do erro}`, com o botão `Show output`; o canal recebe `{caminho do worktree}: {linha}` e, embaixo, o erro inteiro sem as linhas `hint:`. (teste do adaptador, com o sandbox, e do núcleo)

As releituras:

- [x] O clique relê o worktree. Se o Commit não vale mais (nada staged, merge em andamento, HEAD solto), nada abre, nenhum aviso aparece, e a linha mostra a releitura. (teste da camada fina)
- [x] Com os hooks ausentes na releitura do clique (`hooks missing` em `ACME-101`), a caixa não abre, nada é comitado e aparece `Commit hooks are missing in billing-api (101). Install them first.`, com o botão `Install`; sem comando de instalação, o mesmo texto, sem botão. O `Install` do aviso roda a mesma instalação do botão da linha, e o commit não continua sozinho. (teste da camada fina)
- [x] Depois da confirmação, a extensão relê o worktree de novo. Se os hooks ficaram ausentes, o aviso acima e nada é comitado. Se a lista de arquivos staged mudou, nada é comitado e aparece `The staged files in billing-api (101) changed. Nothing was committed.`, sem botão; o stage fica como estava. (teste da camada fina, e do adaptador, com o sandbox)

Copy command:

- [x] "Copy command" relê o worktree e, com o Commit valendo e os hooks em ordem, põe na área de transferência `git -C '/…/z-tickets/ACME-100/ACME-101/billing-api' commit -m 'ACME-101: '`, mostra `Commit command copied.` e não cria commit. A linha não muda de estado. (teste da camada fina)
- [x] Com os hooks ausentes, nada é copiado e aparece o aviso dos hooks, com ou sem `Install`. Com o Commit que não vale mais na releitura, nada é copiado e nenhum aviso aparece. (teste da camada fina)
- [x] A pasta e a mensagem vão entre aspas simples, e cada aspa simples vira `'\''`: uma mensagem com aspas duplas, `$`, crase, `!` ou aspa simples dá um comando válido no bash e no zsh, que comita a mensagem como está. (teste do núcleo, por tabela, e do adaptador: o texto copiado, rodado por `sh -c` no sandbox, cria o commit com a mensagem exata)
- [x] A área de transferência que falha não mostra `Commit command copied.`; o canal recebe `Could not copy the commit command: {primeira linha do erro}`. (teste da camada fina)

Simulador e documentos:

- [x] O simulador tem o cenário `commit-confirm`: a confirmação de `ACME-101` aberta, com a mensagem `ACME-101: calculate the late fee` e os 2 arquivos, e `pnpm shot` grava as imagens dele. (captura do simulador)
- [x] `DESIGN.md`, `GLOSSARY.md`, `docs/reference/`, `fixtures/README.md` e `docs/validation/` dizem o que o código faz. (revisão)

## Decisões já tomadas

- O agente nunca comita. Commit é ação do usuário, por botão ou por comando copiado (ADR 0007).
- A mensagem sugerida vem da linha de feito do plano, que a skill de implementação já grava. A extensão lê, não escreve (ADR 0006).
- O padrão da mensagem é configuração, porque é convenção do autor (ver `docs/reference/settings.md`).
- Commit pede confirmação com resumo. O desenho lista commit entre as ações que pedem.
- O botão confere os hooks antes. Sem a parte gerada, o commit passaria sem checagem e sem aviso.
- A extensão nunca pula os hooks do repo.
- "Copy command" existe porque o usuário aceita comitar à mão e quer o comando pronto.

## Testing Decisions

- **Mensagem sugerida (núcleo):** função pura sobre os plan tickets e o padrão configurado. Testada com os planos de `fixtures/` e com variações.
- **Resumo da confirmação e texto do comando copiado (núcleo):** funções puras, testadas por tabela, incluindo mensagem com aspas.
- **O commit (adaptador):** testado contra o sandbox, no worktree de `ACME-101`. O caso do hook que recusa usa um hook de mentira criado pelo teste.
- **Botões, caixa e confirmação (camada fina):** testados com a imitação do `vscode`, as respostas roteirizadas e a área de transferência imitada.
- **Não se testa:** os hooks reais de nenhum repo.
- **Só o dono testa à mão:** um commit num repo real com Husky, conferindo que os hooks rodaram, e colar o comando copiado num terminal.

## Decisões do planejamento

O planejamento (SOF-619) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-17, num cartão de 20 decisões. A spec (SOF-598) tem o texto completo.

1. **Qual linha de feito** (item 1 de "Em aberto"; a recomendação foi aceita): a de data mais recente; empate, a do plan ticket de número maior; sem data legível, a mais antiga; a escolhida sem texto dá a sugestão só com a chave.
2. **O formato configurado** só vale sem linha de feito. Com ela, a sugestão é o texto como está. Configuração vazia: o formato de fábrica.
3. **Repo extra:** a sugestão de cada repo vem só dos plan tickets daquele repo e dos que não dizem repo.
4. **Mensagem já usada** (item 3 de "Em aberto"; a recomendação foi aceita, e ampliada de "o último commit" para qualquer commit da branch que a default ainda não tem): a sugestão é só a chave.
5. **Sessão em `working`** (item 2 de "Em aberto"): a regra fica para `session-state.md`. O Commit fica liberado, e a linha `1 session is working here.` fica no `DESIGN.md`, reservada e sem uso. A recomendação de pô-la no detalhe da confirmação não foi seguida: sem sessões na árvore, hoje não há como saber.
6. **Cursor** no fim do texto, sem nada selecionado.
7. **Mensagem só com a chave** pode ser comitada; só a vazia é recusada.
8. **Hooks:** conferidos no clique, antes da caixa, e de novo depois da confirmação. O aviso vem no clique, não só ao confirmar.
9. **Hooks ausentes sem comando de instalação:** o mesmo texto, sem botão.
10. **Depois do `Install`:** nada continua sozinho; o usuário clica Commit de novo.
11. **Copy command com hooks ausentes:** barrado com o mesmo aviso.
12. **HEAD solto:** os dois botões somem, com `Commit unavailable: detached HEAD` no tooltip.
13. **Stage que muda:** relido no clique e depois da confirmação; se a lista mudou, nada é comitado e aparece `The staged files in billing-api (101) changed. Nothing was committed.`.
14. **Muitos arquivos:** até 20 na confirmação, e `and {n} more files.`; o título com o total.
15. **Arquivos fora do stage:** conta todo arquivo com algo fora do stage, inclusive o staged mexido depois.
16. **Rodando:** `committing…`, como o Pull e o Update, e sem aviso de sucesso.
17. **Erro:** `Commit failed in {repo} ({shortKey}). {primeira linha do erro}`, com `Show output`, como o Pull.
18. **Comando copiado:** `git -C` com aspas simples; aspa simples vira `'\''`; vale para bash e zsh, e o PowerShell fica de fora.
19. **Onde testar:** como o documento diz, mais os comandos de git testados no sandbox e registrados.
20. **Confirmação final:** criar os tickets já, bloqueados até a feature 26 terminar.

Decisões técnicas, decorrentes das respostas:

- **Arquivo staged** pela primeira letra do código do `status` (`M`, `A`, `D`, `R`, `C`, `T`), e "fora do stage" pela segunda que não é espaço (inclui `??`): é o que o `status --porcelain` já lido diz, sem comando novo.
- **A data da linha de feito** é `AAAA-MM-DD` no começo; sem ela, a mensagem é o texto inteiro depois do marcador, e a linha conta como a mais antiga.
- **"Já usada" compara a primeira linha** de cada commit, sem os espaços de fora, e a mensagem inteira da linha de feito. Com a default desconhecida, vale só o último commit.
- **A sugestão usa o plano da última leitura da árvore:** o clique não relê o plano.
- **Os avisos dos hooks e do stage que mudou são de erro** (`showErrorMessage`), sem ir ao canal: não há saída do git para mostrar.
- **A releitura de depois da confirmação roda já em `committing…`:** nenhum outro botão da linha roda entre a conferência e o commit.
- **O Copy command não toma o worktree e não passa por `committing…`:** só lê e copia.
- **A área de transferência que falha vai para o canal, sem aviso.**
- **Uma marca `.commit` só** no tipo da linha, para os dois botões.
- **Assinatura de commit** (`commit.gpgsign`) não é tratada: o commit roda como o git do usuário está configurado.

## Fora do escopo

- Fazer stage ou tirar arquivos do stage.
- Push e criação do PR (`28-push-and-create-pr`).
- Instalar os hooks: o botão do aviso chama `21-install-and-hooks`.
- Concluir um merge em andamento (`25-update`).
- Emendar ou desfazer um commit.
- Escrever ou alterar a linha de feito do plano.

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `04-worktree-status`: saber o que está staged.
- `15-plan-progress`: a leitura das linhas de feito do plano.
- `21-install-and-hooks`: a detecção de hooks ausentes e o botão `Install`.

## Notas

- **O que o dono confere:** `docs/validation/27-commit.md`, partes 1 a 10 e 12 no sandbox e parte 11 num repo de verdade com Husky. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono marcar.
- **O sandbox não mudou:** os testes montam o que precisam (o commit de `ACME-101`, o hook que recusa, o arquivo posto no stage no meio) e desfazem no fim (`fixtures/README.md`).
- **Comandos de git novos**, testados no sandbox e registrados em `docs/reference/git-commands.md`: `git commit -m`, `git log -z --format=%B` das mensagens da branch, e o comando que o Copy command copia.
- **A configuração `ticketree.commitMessageTemplate`** (`docs/reference/settings.md`) passou a ser pedida no manifesto.
- **Sem teste dentro de um VS Code de verdade** nesta feature: o dono escolheu ficar como o documento diz. O cursor da caixa e os hooks de um repo real só o dono confere (`docs/reference/manual-checks.md`).

## Correções da feature 27 (SOF-683)

Onze achados registrados durante a feature (SOF-666, SOF-665, SOF-664, SOF-662, SOF-669, SOF-668, SOF-671, SOF-667, SOF-670, SOF-672 e SOF-660) e aprovados na triagem SOF-674 viraram a feature de correções SOF-683, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-683, SOF-684 (planejamento), SOF-732 (PR #302), SOF-734 (PR #304), SOF-733 (PR #301) e SOF-735 (PR #303). O dono decidiu as três de tela no cartão de 2026-12-18 e confirmou no mesmo cartão as do planejamento. Na tela mudam a caixa do Commit, que não fecha ao clicar fora, e um aviso de erro novo, o da cópia que falha.

Antes, a caixa do Commit fechava ao clicar no editor e levava o texto junto; o `Copy command` com a área de transferência recusada só escrevia no canal `Ticketree`, sem nada na tela (a regra 22 do `CODING_STANDARDS.md` diz que erro nunca é engolido); e um formato próprio como `[{subtaskKey}] ` perdia o espaço do fim. A decisão técnica "A área de transferência que falha vai para o canal, sem aviso", das "Decisões do planejamento" acima, não vale mais: vale a 2 abaixo.

Do dono:

1. **A caixa do Commit fica aberta ao clicar fora** (SOF-666, SOF-732, PR #302): a `window.showInputBox` do Commit leva `ignoreFocusOut: true`; só Enter (que segue para a confirmação, se a mensagem vale) ou Esc (que cancela) a fecham. Título, texto de ajuda, valor, cursor e recusa não mudaram. As outras caixas (`Add a Story…`, `Add existing Sub-task…`, `Set doc link…`, o nome do Start) continuam fechando ao clicar fora. A imitação do `vscode` guarda o `ignoreFocusOut` da caixa (`host.inputBoxes`), com teste, e não imita o clique fora: o dono confere (`docs/reference/manual-checks.md`; `docs/validation/27-commit.md`, passos 66 a 68).
2. **A cópia recusada mostra o aviso `Could not copy the commit command.`** (SOF-665, SOF-732, PR #302): `window.showErrorMessage`, sem modal, com o botão `Show output`, que abre o canal `Ticketree`. A frase não leva o motivo; ele fica no canal, na linha de antes, `Could not copy the commit command: {primeira linha do erro}`. O resultado `copyFailed` de `copyCommitCommand` passou a trazer o aviso (`warning`) no lugar de só a linha. `Commit command copied.` não aparece, e com os hooks ausentes continua o aviso dos hooks. O cenário novo `commit-copy-failed` mostra o aviso na captura; o dono não tem como forçar a recusa, então a cópia que falha só fica nos testes.
3. **O formato próprio da mensagem vale como foi escrito** (SOF-664, SOF-732, PR #302): o texto com algo além de espaços é usado sem aparar nenhuma ponta (`[{subtaskKey}] ` dá `[ACME-101] `, ` {subtaskKey}: ` dá ` ACME-101: `); vazio, só com espaços ou que não é texto continua valendo o de fábrica. O nome da branch (`ticketree.branchNameTemplate`) continua aparado. O `git commit -m` continua gravando a mensagem sem os espaços do fim, como o `git-commands.md` já diz. Roteiro 27, passos 69 a 71.

Do planejamento, confirmadas pelo dono no mesmo cartão:

4. **Um `plural`, um construtor do aviso de recusa e uma função das linhas do canal** (SOF-668, SOF-671, SOF-734, PR #304): `plural(count, one, other)` em `src/core/plural.ts`, no lugar das cinco cópias; `refusalWarning(verb, {repo, shortKey, worktree}, output)` em `src/core/first-line.ts`, que devolve `{Verbo} failed in {repo} ({shortKey}). {linha}`, o `Show output`, a linha do canal e as linhas do erro inteiro, e que Pull, Abort, Finish, Update, Undo, Commit, Start e Push usam (o Push só troca o texto do remoto à frente; o Create PR, de texto outro, ficou fora); `pathFailureLine(caminho, primeiraLinha)` em `src/core/output-lines.ts`, no lugar de `worktreeFailureLine` e `updatePointStoringFailureLine`. As linhas de chave fixa e `updatePickerUnreadableLine` ficaram com a função própria. Nenhum texto da tela nem do canal mudou, e os testes de cada aviso e de cada linha ficaram como estavam, com testes novos do construtor, do `plural` e da função.
5. **Os testes espalham o git de exemplo** (SOF-667, SOF-733, PR #301): os testes `file-decorations`, `file-status-bar`, `git-open-requests`, `stories-view` e `tab-labels` da camada fina passaram a espalhar o git de exemplo e trocar só o método que mudam. A PR não tocou `reference-view` (que já espalhava o git), `update` nem `finish-update`. O que os testes afirmam não mudou.
6. **O teste do link do Jira espera a leitura** (SOF-662, SOF-733, PR #301): `issue-link.test.ts` espera a leitura dos worktrees terminar e o tipo que a linha tem depois dela (`subtask.commit` para `101 billing-api`); nenhum teste escreve dois valores para a mesma linha.
7. **Os documentos dizem o que o código e o roteiro fazem** (SOF-669, SOF-670, SOF-672, SOF-660, SOF-735, PR #303): `docs/reference/manual-checks.md` aceita o `(sleep 40 && git -C … add …) &` no terminal do próprio VS Code (um terminal de fora também serve); a linha Commit do `docs/reference/git-commands.md` ganha a segunda releitura em `committing…` e a conferência da lista staged e dos hooks; o cabeçalho cita o git 2.47.3, conferido com `git --version` em 2026-12-18, no lugar do 2.56.1 (as versões mínimas 2.27 e 2.31 ficaram); e o comentário do cenário `subtask-hooks-missing` diz os botões de `201 web-app`. A spec dizia `Update` e `Sync this repo`, "como o teste confere", mas o teste confere `Update`, `Push` e `Sync this repo` (o `Push` veio com a feature 28), e o comentário diz isso.
8. **Sem roteiro de validação novo**: a feature de correções não está no índice. O roteiro 27 ganhou a parte 12 (passos 66 a 71: a caixa que fica aberta e o formato como escrito), e o `manual-checks.md` ganhou a caixa que não fecha ao clicar fora.
9. **Quatro tickets**: o do núcleo (SOF-734) e o dos documentos (SOF-735) esperaram o da caixa, da cópia e do formato (SOF-732), porque mexem no mesmo módulo do Commit e no mesmo `manual-checks.md`.

Fora do escopo: `ignoreFocusOut` nas outras caixas e seletores; mudar o texto de qualquer outro aviso ou linha do canal; aparar ou não o formato do nome da branch; desenhar a caixa no simulador; conferir como a área de transferência falha num Codespace ou no VS Code do navegador (`vscode-api.md` continua dizendo que não foi conferido); uma fábrica de `GitPort` além de espalhar o git de exemplo.

Achados novos da entrega, que seguem na triagem: SOF-740 (sete módulos do núcleo ainda montam `{caminho}: {primeira linha}` à mão), SOF-742 (`first-line.ts` entrou nos ciclos de import com `output-lines.ts`), SOF-741 (o aviso do stage em `manual-checks.md` diz "só pode" e logo aceita um terminal de fora), SOF-739 (o título do teste de `subtask-hooks-missing` deixa o `Push` de fora) e SOF-738 (o teste do Open in Jira não confere o menu do tipo `subtask.commit`).

Mudou: `DESIGN.md` (C11, o erro da cópia e a linha do canal; C12, a caixa com `ignoreFocusOut`), `GLOSSARY.md` (o Copy command e a Suggested commit message), `docs/reference/settings.md`, `docs/reference/vscode-api.md`, `docs/reference/manual-checks.md`, `docs/reference/git-commands.md`, `docs/validation/27-commit.md` (a parte 12) e `fixtures/README.md` (o cenário `commit-copy-failed`). Nenhum termo novo no glossário, e `docs/README.md` (a feature 27 continua `entregue`) ficou como estava.
