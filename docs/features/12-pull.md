# 12: Pull

## O que é

Quando você enviou commits daquela branch de outro lugar, a Sub-task aparece atrás do próprio remoto. O Pull avança a branch até lá, sem merge e sem chance de conflito. É o jeito seguro de alcançar o que você mesmo já enviou.

## Como deve ser

- O botão `repo-pull` "Pull" aparece na linha `subtask` só quando ela tem `⇣`: leitura que deu certo, na branch, fora de clone raso e atrás da própria branch no remoto. É a mesma regra do pedaço `⇣`, e os dois não discordam. Aparece também com `↑` junto (branch divergente) e com o repo em `no access`. Fica antes do "Sync this repo".
- O Pull só avança por fast-forward, até o `origin/<branch>` como a última busca o deixou, de quem quer que a tenha feito. Nunca cria commit de merge, nunca faz rebase e nunca busca no remoto.
- A branch é a que o worktree tem na hora do clique, lida pelo git. Em HEAD solto na hora do clique, o Pull falha com `detached HEAD`, sem mudar nada.
- Alteração local que não toca nos arquivos que vão mudar continua lá, intacta.
- Se uma alteração local está no caminho (arquivo novo e não adicionado, ou no stage), o Pull recusa: nada muda, e aparece o aviso de erro (C11) `Pull failed in {repo} ({shortKey}).` seguido da primeira linha do erro do git que não é `hint:`, com o botão `Show output`. Um erro feito só de dicas, ou vazio, mostra `git failed` no lugar da linha. O canal de saída `Ticketree` recebe `{caminho do worktree}: {primeira linha}` e, embaixo, o erro inteiro, sem as linhas `hint:` e sem segredo; no caso só de dicas, só a linha da pasta, `{caminho do worktree}: git failed`.
- Se a branch local tem commit que o remoto não tem, o fast-forward é impossível e o Pull recusa do mesmo jeito, sem oferecer merge nem rebase.
- O Pull não pede confirmação, e um Pull que deu certo não mostra aviso.
- Enquanto roda, a linha mostra o estado Carregando do C3: ícone `loading~spin`, descrição `pulling…` e nenhum botão. Uma releitura do worktree que chega no meio (a do vigia, a do Sync) não tira a linha desse estado: ela só sai depois da releitura do fim.
- Depois de um Pull que deu certo, o `⇣` some e os indicadores da linha são recalculados de uma vez.
- O Pull roda na hora, mesmo com um Sync em andamento: a busca não mexe nos arquivos do worktree.
- O Pull nunca pede senha (`GIT_TERMINAL_PROMPT=0`), não tem tempo limite e roda os hooks do repo, como `post-merge`.
- O item Arquivo da status bar fica inteiro como estava no clique durante o Pull, com o `⇣` e com ou sem o `no access` do repo que havia na hora, e muda de uma vez junto com a linha, no fim. O item de outra Sub-task, que não está em Pull, continua mudando na hora.
- O Pull só acontece com o seu clique. Nada em segundo plano faz Pull.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] A linha da Sub-task `ACME-202`, com `⇣4 from remote`, tem o botão `repo-pull` com o tooltip `Pull`. A linha da Sub-task `ACME-101`, sem `⇣`, não tem esse botão. (teste da camada fina)
- [x] Depois do Pull em `ACME-202`, a branch local está no mesmo commit da branch dela no remoto, e a descrição da linha fica vazia. (teste do adaptador, com o sandbox)
- [x] Depois desse Pull, o último commit da branch é o último commit do remoto: nenhum commit novo foi criado. (teste do adaptador, com o sandbox)
- [x] O Pull não abre nenhuma confirmação. (teste da camada fina)
- [x] Com uma alteração local num arquivo que os 4 commits não tocam, o Pull dá certo, a alteração continua igual e a descrição passa a ser `●1`. (teste do adaptador, com o sandbox)
- [x] Com uma alteração local num arquivo que os 4 commits tocam, o Pull recusa: a branch fica no mesmo commit, a alteração continua igual, e aparece um aviso de erro com o botão `Show output`. (teste do adaptador, com o sandbox)
- [x] Com um commit local que o remoto não tem, o Pull recusa: a branch fica no mesmo commit, sem merge e sem rebase, e aparece o aviso de erro. (teste do adaptador, com o sandbox)
- [x] Enquanto o Pull roda, a linha tem o ícone `loading~spin` e a descrição `pulling…`. Ao terminar, volta ao ícone `repo`. (teste da camada fina)
- [x] Um worktree de repo raso não tem o botão "Pull", porque não tem `⇣`. (teste do núcleo)
- [x] O simulador tem o cenário `pull-available`, e `pnpm shot` grava as duas imagens dele, com o botão visível na linha de `ACME-202`. (captura do simulador)
- [x] Quando o botão vale, por tabela: leitura que deu certo, na branch, fora de clone raso e com `behindRemote > 0` vale; com `↑` junto vale; com o repo em `no access` vale; com `behindRemote` 0, em clone raso, em HEAD solto, com a leitura que falhou ou ainda não chegou, e sem worktree, não vale. (teste do núcleo)
- [x] O Pull não busca: com o git imitado que conta as chamadas, um clique no Pull de `ACME-202` não chama a busca. (teste da camada fina)
- [x] Com o remoto andado depois da leitura: o teste envia mais 2 commits à branch de `ACME-202` no remoto e busca, sem reler a árvore; o Pull leva a branch ao commit mais novo do remoto, o sexto, e a linha relida não tem `⇣`. (teste do adaptador, com o sandbox)
- [x] O Pull vai até a branch em que o worktree está na hora do clique, lida pelo git antes do avanço; num worktree em HEAD solto na hora do clique, o Pull falha com `detached HEAD`, sem mudar nada. (teste do adaptador, com o sandbox)
- [x] A linha de `ACME-202` com o repo `shared-types` em `no access` (`⇣4 from remote no access`) tem o botão Pull. (teste da camada fina)
- [x] A linha de `ACME-202` com `⇣` tem também o botão "Sync this repo", depois do Pull. A linha de `ACME-101` tem só o "Sync this repo". A linha em `pulling…` não tem nenhum botão. Uma Sub-task sem worktree continua sem botão. (teste da camada fina, com o manifesto)
- [x] Com `docs/filters.md` criado em `ACME-202` e não adicionado, o Pull recusa: a branch fica no mesmo commit e o arquivo fica igual. (teste do adaptador, com o sandbox)
- [x] Com `docs/filters.md` criado em `ACME-202` e posto no stage, o Pull recusa: a branch fica no mesmo commit, e o arquivo, no disco e no stage, fica igual. (teste do adaptador, com o sandbox)
- [x] Na recusa, o texto do aviso é `Pull failed in {repo} ({shortKey}).`, um espaço, e a primeira linha do erro do git que não começa com `hint:`, limpa de segredo: com o commit local, `Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.`; num erro feito só de dicas, ou vazio, `Pull failed in shared-types (202). git failed`. O aviso é de erro e tem só o botão `Show output`, que abre o canal `Ticketree`. (teste do núcleo, para o texto; teste da camada fina, para o aviso e o botão)
- [x] Na recusa, o canal de saída `Ticketree` recebe `{caminho do worktree}: {primeira linha do erro}` e, nas linhas de baixo, o erro inteiro do git, uma linha do canal por linha do erro, sem as linhas `hint:` e limpo de segredo. Na recusa por `docs/filters.md`, o canal tem a linha com `docs/filters.md`. Num erro só de dicas, o canal tem só a linha `{caminho do worktree}: git failed`. (teste do núcleo, para as linhas; teste do adaptador, com o sandbox, para o erro inteiro)
- [x] Um endereço com usuário e senha no erro do git (`https://usuario:segredo@host/r.git`) aparece no aviso e no canal sem a parte antes do `@`. (teste do núcleo)
- [x] Depois de um Pull que deu certo, nenhum aviso aparece, nem de informação nem de erro. (teste da camada fina)
- [x] O Pull roda com `GIT_TERMINAL_PROMPT=0` e roda os hooks do repo: com um hook `post-merge` instalado pelo teste no clone de `shared-types`, que grava num arquivo o valor de `GIT_TERMINAL_PROMPT`, depois do Pull o arquivo existe e diz `0`. (teste do adaptador, com o sandbox)
- [x] O Pull não tem tempo limite: com o tempo limite da busca encurtado pelo teste e um hook `post-merge` que demora mais do que ele, o Pull termina e dá certo. (teste do adaptador, com o sandbox)
- [x] Com um Sync parado no meio da busca de `shared-types` (o git imitado não termina a busca), um clique no Pull de `ACME-202` chama o avanço na hora, e a linha fica em `pulling…`. Uma releitura do worktree que chega durante o Pull não tira a linha de `pulling…`. (teste da camada fina)
- [x] Com um arquivo de `ACME-202` aberto, o item Arquivo da status bar continua com `⇣4 from remote` durante o Pull, e fica sem ele depois que o Pull termina e o worktree é relido. (teste da camada fina)
- [x] A linha só sai de `pulling…` depois da releitura do worktree: nenhuma mudança da árvore mostra a linha com o ícone `repo` e ainda com `⇣4 from remote` depois de um Pull que deu certo. (teste da camada fina)
- [x] Os comandos dos botões Pull ficam fora da paleta de comandos (C3). (teste da camada fina, com o manifesto)
- [x] O simulador tem o cenário `pull-running`, e `pnpm shot` grava as duas imagens dele, com a linha de `ACME-202` em `pulling…` e o ícone `loading~spin`, sem botões. (captura do simulador, com teste do cenário)

## Decisões já tomadas

- O Pull é o terceiro verbo, separado do Sync e do Update. Ele entrou depois do grill, que achou uma branch 23 commits atrás do próprio remoto sendo mostrada como atraso da default.
- Só fast-forward. O Pull mexe nos seus arquivos, mas sem merge e sem conflito.
- Só aparece com `⇣`. Acontece quando você enviou commits de outro ambiente.
- Recusa quando há alteração local no caminho. O fluxo do autor deixa trabalho staged, e esse trabalho não pode ser atropelado.
- Não pede confirmação. A lista de ações que pedem (commit, push, Update, Adopt, Remove worktree) não inclui o Pull.
- Só com clique: em segundo plano a extensão só muda o que ninguém edita.
- Nunca rebase e nunca force-push (ADR 0007). O git é chamado por linha de comando (ADR 0008), e os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **Quando o botão vale (núcleo):** função pura sobre a leitura do worktree (`pullApplies`), testada por tabela, com a conferência de que vale exatamente quando o `indicatorsOf` mostra o `⇣`.
- **A linha, o tipo e o aviso (núcleo):** a linha de `ACME-202` tem o tipo `subtask.behindRemote` e leva o que o comando precisa (`PullTarget`); a de `ACME-101` tem `subtask`; a linha com o Pull rodando tem `loading~spin`, `pulling…` e o tipo `subtask.running`. O aviso da recusa (`pullRefused`) é testado por tabela: com dicas antes do `fatal:`, por alteração local, com usuário e senha num endereço, só com dicas e vazio.
- **O avanço e as recusas (adaptador):** testados contra o sandbox, com `ACME-202`, que nasce 4 commits atrás do próprio remoto. As alterações locais, o commit local, os 2 commits a mais no remoto, o HEAD solto e os hooks de cada caso são criados pelo teste, numa pasta temporária, e desfeitos no fim (`fixtures/README.md`, "O que o sandbox não traz").
- **Botão, estado Carregando, aviso e status bar (camada fina):** testados com a imitação do `vscode` e o git imitado, inclusive o Pull durante um Sync parado, a releitura no meio e a volta ao `repo` só depois da releitura.
- **Simulador:** os cenários `pull-available` e `pull-running`, cada um com teste do cenário e nas duas imagens de tema. É apoio a quem revisa.
- **Não se testa:** a rede (o remoto do sandbox é uma pasta local) e nada dentro de um VS Code de verdade: o dono confirmou que cada critério é verificado onde o documento diz.
- **Só o dono testa à mão:** enviar commits de um Codespace, abrir o outro, rodar o Sync, conferir que o `⇣` aparece e que o Pull alcança o remoto; e, num clone com `--filter=blob:none`, conferir que o Pull baixa o que precisa ou falha com o aviso, sem parar pedindo senha. O roteiro está em `docs/validation/12-pull.md` e a pendência em `docs/reference/manual-checks.md`.

## Decisões do planejamento

O planejamento (SOF-122) respondeu os quatro itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu num cartão de 17 perguntas em 2026-12-04. Todas seguiram a recomendação.

1. **Buscar antes:** o Pull não busca no remoto. Avança até o ponto da última busca, que é o que o `⇣{n}` mostra, e funciona também sem rede, num clone completo. Ressalva (feature 13): num clone `--filter=blob:none` o merge baixa o conteúdo dos arquivos que o avanço traz e precisa da rede; sem ela, o Pull falha e o clique mostra o aviso de erro do Pull (C11).
2. **O remoto andou entre a leitura e o clique:** o Pull vai até o `origin/<branch>` da hora do clique, e a linha se recalcula ao terminar.
3. **Sessão trabalhando:** o Pull segue a regra do Update. Com uma sessão em `working` naquela Sub-task, o botão some e o tooltip ganha `Pull unavailable: a session is working here`. Só vale quando as sessões existirem na árvore: a regra está em `docs/backlog/session-state.md` e o texto, no C4 do `DESIGN.md`. Esta feature não o implementa.
4. **Branch divergente (`⇣` e `↑`):** o botão aparece e o clique recusa com o aviso, sem oferecer merge nem rebase.
5. **Repo em `no access`:** o botão continua, porque o Pull não busca no remoto e o `no access` diz só que a busca falhou. Ressalva (feature 13): num clone `--filter=blob:none` o merge precisa da rede, então o clique sem rede mostra o aviso de erro do Pull; o botão continua aparecendo, para o usuário poder tentar.
6. **Texto da recusa:** `Pull failed in {repo} ({shortKey}).` seguido da primeira linha do erro do git que não é `hint:`; com um erro só de dicas, ou vazio, `git failed` (decidido nas correções, abaixo).
7. **Canal de saída:** recebe `{caminho do worktree}: {primeira linha}` e, embaixo, o erro inteiro do git sem as linhas de dica, com os arquivos que travaram, sem segredo.
8. **Sucesso:** um Pull que deu certo não mostra aviso.
9. **Senha e tempo:** o Pull nunca pede senha e não tem tempo limite.
10. **Hooks:** os hooks do repo (como o `post-merge`) rodam no Pull, como no terminal.
11. **Pull durante um Sync:** roda na hora, e uma releitura do Sync no meio não tira a linha de `pulling…`.
12. **Status bar:** o item Arquivo mantém os indicadores durante o Pull e se atualiza no fim. As correções (abaixo) incluíram nisso o `no access` do repo: ele também fica como estava no clique.
13. **Recusa por arquivo no caminho:** dois casos em `ACME-202`, `docs/filters.md` criado e não adicionado, e o mesmo arquivo no stage.
14. **Simulador:** dois cenários, `pull-available` (o botão) e `pull-running` (o Carregando).
15. **Tipos da linha:** a linha ganha tipos novos, para o Pull aparecer só com `⇣` e nenhum botão aparecer em `pulling…`; o "Sync this repo" continua onde aparece hoje. São `subtask.behindRemote` e `subtask.running`.
16. **Onde testar:** onde o documento diz, sem teste dentro de um VS Code de verdade.
17. **Quando escrever:** a spec saiu primeiro e os tickets só quando a feature 11 terminou.

Consequências diretas das respostas:

- Ir até o remoto da hora do clique faz o Pull ler a branch do worktree pelo git na hora, e não confiar na última leitura. Em HEAD solto na hora do clique ele falha com `detached HEAD`, o mesmo texto que o canal já usa para o erro da branch (C11), e mostra o aviso da recusa.
- O aviso com a linha do git e o canal com o erro inteiro fazem o `Warning` aceitar mais de uma linha de canal. Os avisos que já existiam continuam com uma.
- Sem tempo limite, o Pull não reaproveita o da busca; o teste confirma com o tempo da busca encurtado. Com os hooks rodando, a linha fica em `pulling…` também enquanto o hook roda.
- A linha só sai de `pulling…` depois da releitura do fim, para nunca mostrar o ícone `repo` com o `⇣` velho no meio. O conjunto das Sub-tasks com o Pull rodando (`PullingStates`) entra onde as linhas da árvore são montadas, do mesmo jeito que o `no access`.
- O arquivo novo e não adicionado no caminho dá uma primeira linha do git diferente da do arquivo no stage (`error: The following untracked working tree files would be overwritten by merge:` e `error: Your local changes to the following files would be overwritten by merge:`). As duas, e a do commit local, foram confirmadas no sandbox e estão em `docs/reference/git-commands.md`.
- Os textos de tela entraram no `DESIGN.md` (C3, C4 e C11), o comando e as armadilhas em `docs/reference/git-commands.md` e os termos no `GLOSSARY.md`: Pull, Row e Git port.

## Correções da rodada de 2026-12 (SOF-165)

A revisão deixou seis defeitos pequenos no Pull. O dono decidiu em 2026-12-04 ([SOF-167](/SOF/issues/SOF-167)) e a rodada foi entregue em cinco pull requests (#85 a #89). Esta rodada não tem roteiro de validação nem linha nova no índice: o roteiro de `docs/validation/12-pull.md` continua como está.

Decisões:

1. **Item Arquivo inteiro como no clique.** Durante o Pull, o item Arquivo de um arquivo da Sub-task em Pull usa a leitura do worktree e o `no access` do repo guardados no clique, inclusive a falta de `no access`, e os dois são soltos juntos no fim, quando o item é refeito com os de agora. Uma busca do repo que falha ou volta a dar certo no meio do Pull não muda o item. A regra do texto do item continua só no núcleo; a camada fina guarda e solta. (C4)
2. **A linha do erro num lugar só.** Uma regra do núcleo, `firstLineOfRefusal`, tira de um erro de `git merge --ff-only` a linha que o usuário lê: limpo de segredo, partido em linhas, cada uma aparada, sem as vazias e sem as `hint:`, a primeira que sobra, ou `git failed`. Vale para o aviso do Pull e para a linha do canal do avanço da Reference feito pelo Sync. A porta do git e o adaptador devolvem o erro inteiro, como o git o deu, e o adaptador não tem mais regra de `hint:`. (C11, `docs/reference/git-commands.md`)
3. **Só dicas, ou vazio, é `git failed`.** No aviso do Pull (`Pull failed in shared-types (202). git failed`), no canal, que fica só com a linha da pasta, e na linha do canal do avanço da Reference (`{caminho da Reference}: git failed`). O sandbox nunca deu um erro assim.
4. **A imitação do git recusa a branch divergente.** O Pull, na imitação dos testes e do simulador, de um worktree com `⇣` e `↑` falha com o erro completo do git de verdade (as nove linhas `hint:` e `fatal: Not possible to fast-forward, aborting.`) e não muda nada; só com `⇣`, avança como antes.
5. **Uma função só para achar uma linha da árvore pelo rótulo,** `treeRow(viewId, label)`, em `sim/host/snapshot.ts`, ao lado de `findRow`. Falha com `no row {rótulo}`. Os testes e o cenário `pull-running` usam ela; ela não entra na extensão.
6. **A regra da paleta vale para todo botão de linha.** O C3 não tem mais lista de nomes, e um teste do manifesto confere que todo comando de `view/item/context` tem a entrada com `when: false` em `menus.commandPalette`. Os botões do título do editor (C7) não são botões de linha e ficam na paleta.
7. **O comentário de `readDefaultBranch`** voltou para cima dela, no adaptador do git.

Critérios de aceitação da rodada:

- [x] Com um arquivo de `ACME-202`, leitura guardada `⇣4 from remote` sem `no access` e `no access` atual no `shared-types`, o texto do item termina em `⇣4 from remote`; com `no access` guardado e sem `no access` agora, mantém o `· no access`; um arquivo de `ACME-201`, fora de Pull, mostra o `no access` atual. (teste do núcleo)
- [x] Com um arquivo de `ACME-202` aberto e uma busca do `shared-types` que falha durante o Pull, o item Arquivo fica com o texto do clique, sem `· no access`, até o Pull terminar; depois da releitura do fim mostra a leitura nova e o `· no access`. (teste da camada fina)
- [x] A linha do erro é a primeira que não é vazia nem `hint:`, limpa de segredo, e `git failed` quando nenhuma sobra, por tabela: dicas antes do erro, erro sem dicas, só dicas, vazio, espaço antes do `hint:`, `\r\n`, endereço com usuário e senha. O aviso, a linha do canal e o erro inteiro do Pull, e a linha do canal do avanço da Reference seguem a regra. (teste do núcleo, e o da fila do Sync para a Reference)
- [x] O resultado de um Pull e o de um avanço da Reference que falharam trazem o erro inteiro da porta do git; o adaptador não tem regra de `hint:`, e as recusas do sandbox chegam inteiras. (teste do adaptador, com o sandbox)
- [x] O Pull da imitação num worktree com `⇣` e `↑` falha com o erro completo e não muda a leitura; com `⇣` e sem `↑`, avança. No VS Code de mentira, o clique em `Pull` em `ACME-202` com `⇣4 from remote` e um commit próprio dá `Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.`, o canal sem linha `hint:` e a linha como estava. (teste da imitação; teste da camada fina)
- [x] Todo comando de `view/item/context` do manifesto tem, em `menus.commandPalette`, a entrada com `when: false`. (teste do manifesto)
- [x] `DESIGN.md` (C3, C4, C11), `docs/reference/git-commands.md`, a função `treeRow` e o comentário de `readDefaultBranch` conferidos na revisão.

Ficaram de fora: [SOF-158](/SOF/issues/SOF-158) (no backlog da triagem), a função `rowOf` do teste da prévia de conflito, que não acha uma linha da árvore, e a primeira linha dos outros erros do adaptador (`describeFailure`), que não têm dicas.

## Correções da rodada de 2026-12 (SOF-196)

O achado que a rodada da SOF-165 deixou de fora (SOF-158, no backlog da triagem) virou uma parte da feature de correções SOF-196, que não tem documento próprio. O dono decidiu em 2026-12-08, no grill da SOF-204. Esta rodada não tem roteiro de validação: o de `docs/validation/12-pull.md` continua como está. Nada muda na tela.

1. **Os três estados dos worktrees viajam num só objeto** (SOF-158, SOF-230, PR #96). As funções do núcleo que carregam a view das Stories, a montam, fazem as linhas e fazem as linhas de Story e de Sub-task recebiam a leitura de cada worktree, os repos sem acesso (`no access`) e as Sub-tasks em Pull como argumentos soltos, um atrás do outro. Agora recebem `StoriesWorktrees`, um objeto com três campos opcionais, vazios quando faltam: `statuses`, `noAccess` e `pulling`. Um estado novo de worktree mexe numa forma só, e quem chama passa só o que usa (por exemplo, só `pulling`, com `ACME-202`). Nenhuma linha mudou: os testes de hoje do núcleo e da camada fina passam, reescritos na forma nova.

## Correções da rodada de 2026-12 (SOF-235)

Três pontos que as revisões das duas rodadas acima deixaram, todos nos testes (SOF-217, SOF-218, SOF-219; a SOF-220 ficou no backlog, por decisão do dono). Entregue em dois pull requests (#102 e #103). Esta rodada não tem roteiro de validação nem linha nova no índice: o de `docs/validation/12-pull.md` continua como está. Nada muda na tela, no canal de saída nem no que a extensão faz, e nenhum outro documento mudou.

Decisões:

1. **As imitações à mão dão ao Pull que falha só `output`.** As três das Stories (núcleo, view no núcleo e view na camada fina) davam também `detail`, que a porta não tem mais desde a SOF-213. O `fetch` ao lado continua com `detail` e `output`, que é a forma da busca na porta.
2. **O teste do Pull recusado pela imitação confere o canal.** Para `ACME-202` com um commit próprio, o canal `Ticketree` tem a linha da pasta com `fatal: Not possible to fast-forward, aborting.` e, dali até o fim, só o erro inteiro, sem nenhuma dica: o molde do teste vizinho. Antes, o teste só conferia que nenhuma linha começava com `hint:` e passava também com o canal vazio. A Sub-task é achada pela constante do caminho, e o teste da imitação do git perdeu do nome o que não varia.
3. **O teste lento da `Where am I` virou dois, sem tempo limite próprio.** Cada um abre a extensão uma vez (a cópia de `ACME-101` para `src/late-fee.test.ts`, só com `Open`; e para `src/late-fee.ts`, com `Open` e `Compare with Reference`, e a Reference só com `Open`). O tempo limite continua só na configuração do Vitest (SOF-196). O teste único levava 48 s numa máquina de 2 núcleos; os dois levam cerca de 20 s cada.

## Mudanças da segunda rodada de 2026-12 (SOF-245)

O git de mentira do teste do comando do Pull (`src/node/git-pull.test.ts`) passou a usar o ajudante `fakeGit` de `src/node/fake-git.ts`, que as quatro cópias de antes dividem agora (SOF-238, SOF-250, PR #107). Esse teste deixava o git de mentira sozinho no `PATH`; agora tem os programas da máquina atrás dele, continua entregando `GIT_TERMINAL_PROMPT=1` ao adaptador e confere o mesmo resultado. O Pull em si não muda: ele já rodava sem limite de saída. O dono decidiu em 2026-12-09, no grill da SOF-246, que esta rodada não tem roteiro de validação e que o de `docs/validation/12-pull.md` continua como está. A feature inteira está em `docs/features/09-sync.md`.

## Mudanças da terceira rodada de 2026-12 (SOF-253)

Um achado da revisão da SOF-235 (SOF-247, aprovado na triagem SOF-249) entrou na feature de correções SOF-253, que não tem documento próprio. Foi um ticket só (SOF-256, PR #109), todo em testes. Esta rodada não tem roteiro de validação, item na lista do dono nem linha nova no índice: o de `docs/validation/12-pull.md` continua como está. Nada muda na tela, no canal de saída nem no que a extensão faz, e não há cenário novo do simulador.

1. **A porta do git que falha em tudo mora num arquivo só** (SOF-247, SOF-256, PR #109). Os três testes das Stories (`src/core/stories.test.ts`, `src/core/stories-view.test.ts` e `src/vscode/stories-view.test.ts`) escreviam à mão, igual linha por linha, uma porta com os onze métodos falhando, como quando o `git` não está instalado. Agora `createFailingGit(detail)`, em `sim/ports/failing-git.ts`, ao lado das outras imitações do git, devolve essa porta, e as três cópias chamam `createFailingGit('spawn git ENOENT')`. Nenhuma asserção dos três testes mudou. Uma mudança na forma de um resultado da porta é feita num lugar só.
2. **A forma é a das três cópias.** Para qualquer pasta: `isWorktreeRoot` dá `{ root: false, problem: detail }`; `currentBranch`, `readWorktreeStatus`, `worktreeGitFolders`, `readCommittedFile` e `previewConflicts` dão `{ kind: 'failed', detail }`; `fetch` dá `{ kind: 'failed', detail, output: detail }`; `advanceReference` e `pull` dão `{ kind: 'failed', output: detail }`; `readLastFetch` dá `{ kind: 'unreadable', detail }`; e `readReference` dá `{ kind: 'notARepo' }`, e não `failed`, porque com `failed` a view `Reference` abriria um aviso e o teste de `src/vscode` mudaria. O texto do erro é sempre dado por quem chama, sem padrão. `sim/ports/failing-git.test.ts` confere a resposta inteira de cada um dos onze métodos.
3. **Cada resposta tem o tipo da porta escrito no próprio objeto** (`WorktreeRootReading`, `FetchResult`, `PullResult` e os demais), e não deduzido. Com o `Promise.resolve` genérico das cópias, uma propriedade que a porta não tem não era acusada, e foi assim que nasceu a SOF-217; agora o `pnpm typecheck` falha.
4. **O `sim/README.md` cita a porta**, no parágrafo dos ports de exemplo: um teste de quando o git não roda usa `createFailingGit(detalhe)`.
5. **O que ficou como estava:** as imitações parciais do git, que trocam um método só (o `failing` de `src/vscode/reference-view.test.ts`, o `gitWith` de `src/core/worktree-state.test.ts` e a porta que rejeita com `not asked` em `src/core/reference-view.test.ts`), e o git de mentira dos testes do adaptador em `src/node`, que é o `fakeGit` da rodada anterior.

## Em aberto

Os quatro itens do grill foram respondidos (ver "Decisões do planejamento"). Sobra só a conferência que depende do VS Code de verdade e do dono, em `docs/validation/12-pull.md` e `docs/reference/manual-checks.md`: o Pull depois de enviar commits de um Codespace e o Pull num clone com `--filter=blob:none`.

## Fora do escopo

- Trazer a default para a branch (`update.md`).
- Buscar no remoto (`09-sync`), inclusive antes do Pull.
- Resolver divergência entre a branch local e a do remoto: nada de merge, rebase ou oferta de um deles.
- Enviar commits (`push-and-create-pr.md`).
- O Pull de várias Sub-tasks de uma vez, ou da Story.
- Esconder o botão com uma sessão trabalhando: só a regra ficou escrita, para a feature das sessões (`session-state.md`).
- Aviso de sucesso.
- Tempo limite do Pull.
- Desligar os hooks do repo.
- Teste dentro do VS Code de verdade.

## Depende de

- `04-worktree-status`: o indicador `⇣` e o recálculo.
- `09-sync`: para o `⇣` refletir o remoto de agora, e também a gravidade Erro, o `no access`, a releitura dos worktrees e a limpeza de segredo.
- `10-background-refresh`: só a premissa de que a busca automática nunca faz Pull.
- `11-conflict-preview`: só a premissa de que a leitura de um worktree traz a prévia junto; o Pull relê pelo mesmo caminho.
