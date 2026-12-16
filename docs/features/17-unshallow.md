# 17: Unshallow

## O que é

Um clone raso mostra contagens erradas e não deixa atualizar. O Unshallow completa o histórico daquele repo e libera as outras branches do remoto. Depois dele, o que estava desabilitado volta a funcionar.

## Como deve ser

- A linha `referenceRepo` de um repo raso e em dia mostra `{defaultBranch} · shallow`, tem o tipo `referenceRepo.shallow` e o botão `cloud-download` "Unshallow". Repo completo não tem o botão. A Reference rasa em alerta (`local changes`, por exemplo) também não: a linha `referenceAlert` continua só com o motivo.
- O mesmo comando está no menu de clique direito da Sub-task cujo worktree foi lido num clone raso, sem ação rodando (tipo `subtask.shallow`), logo depois do `Open in Jira`, inclusive num repo que não está na lista de Reference. O comando fica fora da paleta.
- O Unshallow roda na mesma pasta em que o Sync busca o repo: a Reference, quando o git a confirmou como clone, mesmo em alerta; senão, o primeiro worktree do repo, na ordem das Stories.
- O clique completa o histórico do clone e passa a enxergar todas as branches do remoto, não só a default. Ele não avança a Reference: o próximo Sync a avança.
- O Unshallow não pede confirmação: ele só muda o que ninguém edita.
- Do clique até o fim, inclusive esperando na fila, a linha da Reference em dia mostra o estado Carregando do C3 (tipo `referenceRepo.running`, ícone `loading~spin`, descrição `unshallowing…`, nenhum botão), e toda Sub-task com worktree do repo também (`subtask.running`). Um segundo pedido no mesmo repo, enquanto o primeiro roda ou espera, não faz nada.
- Ele entra no fim da fila do Sync, para nunca rodar junto com outra busca no mesmo repo; um Sync pedido depois dele espera. Não conta no `Syncing i of n`, não mostra a barra de progresso e, sozinho na fila, não abre rodada.
- Esbarrando na trava de outra busca, tenta de novo uma vez, 5 segundos depois. O Unshallow inteiro é encerrado depois de 30 minutos.
- No fim, a Reference e os worktrees do repo são relidos, e só então as linhas saem de `unshallowing…`. Depois dele, o `shallow` some da linha da Reference e de todos os worktrees daquele repo, os atrasos voltam a ser contados, e o `↑` e o `local only` voltam a aparecer. Um Unshallow que dá certo tira o repo de `no access`. Dando certo, nenhum aviso.
- A Reference continua no mesmo commit, e nenhum arquivo de worktree muda.
- Se falhar, aparece o aviso de erro `Unshallow failed in {repo}. {primeira linha do erro}` (C11), com o botão `Show output`, e a linha mostra o que o git diz: continua como estava quando nada mudou no repo, e perde o `shallow` quando o histórico já tinha sido completado antes da falha. A falha não põe o repo em `no access`.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo; as capturas do simulador servem de apoio a quem revisa. Nada roda num VS Code de verdade (decisão do dono).

### A linha da Reference

- [x] A linha de `docs-site` tem o tipo `referenceRepo.shallow`, a descrição `main · shallow` e um botão só, de ícone `cloud-download` e tooltip `Unshallow`. (teste da camada fina, com o sandbox)
- [x] A linha de `billing-api` tem o tipo `referenceRepo`, a descrição `main` e nenhum botão. (teste da camada fina, com o sandbox)
- [x] O botão vale, por tabela: Reference em dia e rasa, sim; em dia e completa, não; em alerta, rasa ou não (`docs-site` com `local changes`, por exemplo), não, e a linha `referenceAlert` continua como antes. (teste do núcleo)
- [x] O comando `ticketree.unshallow` tem a categoria `Ticketree`, o título `Unshallow`, o ícone `$(cloud-download)` e fica fora da paleta de comandos. (teste da camada fina, pelo manifesto)

### O git

- [x] Depois do Unshallow em `docs-site`, o git diz que o repo não é mais raso, e o número de commits alcançáveis a partir da `main` é igual ao do remoto (3 no sandbox). (teste do adaptador, com o sandbox)
- [x] Uma branch que o teste criou no remoto de `docs-site` não é enxergada pelo clone antes do Unshallow (`refs/remotes/origin/{branch}` não existe) e é enxergada depois. (teste do adaptador, com o sandbox)
- [x] Um worktree criado em `docs-site` antes do Unshallow lê `shallow` verdadeiro. Depois, lê falso; e, depois de um commit novo na `main` do remoto e de uma busca, lê `behindDefault` igual a 1: as contagens voltam. (teste do adaptador, com o sandbox)
- [x] Antes e depois do Unshallow, a Reference de `docs-site` está no mesmo commit e sem alteração local, e o worktree do critério anterior tem os mesmos arquivos alterados. (teste do adaptador, com o sandbox)
- [x] Com o remoto de `docs-site` apagado do disco, o Unshallow falha com a primeira linha do erro do git (`fatal: '…' does not appear to be a git repository`) e o erro inteiro, e o repo continua raso. (teste do adaptador, com o sandbox)
- [x] Num clone que já não é raso, mas ainda enxerga uma branch só (o histórico foi completado e a busca das branches falhou antes), o Unshallow não pede de novo o histórico: libera e busca as outras branches, e dá certo. (teste do adaptador, com o sandbox)
- [x] Com a trava de outra busca no clone (`refs/remotes/origin/main.lock`), o Unshallow responde `locked`, e não falha comum. (teste do adaptador, com o sandbox)
- [x] Todo comando do Unshallow roda com `GIT_TERMINAL_PROMPT=0` e sem limite de tamanho de saída, e o Unshallow inteiro é encerrado depois de 30 minutos: a falha é `timed out after 30 minutes`, na primeira linha e no texto inteiro, qualquer que seja o tempo que o teste dê. (teste do adaptador, com um `git` falso no `PATH`)

### A fila

- [x] Um Unshallow pedido durante uma busca do Sync no mesmo repo só começa quando a busca termina. (teste do núcleo, com o port de git imitado)
- [x] Um Unshallow pedido no meio de uma rodada entra depois de todos os repos que esperavam naquele momento, e um Sync pedido depois dele espera o fim dele, inclusive a releitura que o fim pede. (teste do núcleo, com o port imitado)
- [x] O Unshallow não conta no `{i}` nem no `{n}` do `Syncing i of n`. Sozinho na fila, ele não abre rodada: o progresso não é dito, e a rodada não tem clique. No meio de uma rodada, o `{i}` e o `{n}` são os mesmos que seriam sem ele, e a rodada termina quando a última busca dela termina, mesmo com um Unshallow ainda esperando. (teste do núcleo, com o port imitado)
- [x] Um Unshallow que esbarra na trava de outra busca é tentado de novo uma vez, depois de 5 segundos (`LOCK_RETRY_MS`); se esbarrar de novo, o resultado é falha, com a primeira linha da trava. (teste do núcleo, com o port imitado e a espera imitada)
- [x] O erro que a fila entrega de um Unshallow vem limpo de usuário e senha (`https://x:segredo@host/r.git` vira `https://host/r.git`). (teste do núcleo)
- [x] Um Unshallow que dá certo tira o repo de `no access`, como uma busca que dá certo; um que falha, ou que esbarra na trava, não muda o `no access`. (teste do núcleo)

### O clique e a linha da Reference

- [x] O Unshallow não abre nenhuma confirmação. (teste da camada fina)
- [x] Do clique até o fim, inclusive enquanto espera na fila, a linha de `docs-site` tem o tipo `referenceRepo.running`, o ícone `loading~spin`, a descrição `unshallowing…` e nenhum botão; o rótulo continua `docs-site`. (teste da camada fina)
- [x] A linha só sai de `unshallowing…` depois da releitura da Reference e dos worktrees do repo que o fim do Unshallow pede. (teste da camada fina, com o port imitado)
- [x] Um segundo pedido de Unshallow no mesmo repo, enquanto o primeiro roda ou espera, não faz nada: o git é chamado uma vez. (teste da camada fina, com o port imitado)
- [x] O Unshallow não abre a barra de progresso nas views e não muda o item Busca da status bar. (teste da camada fina, com o port imitado)
- [x] Depois do Unshallow, a linha de `docs-site` tem o tipo `referenceRepo`, a descrição `main` e nenhum botão, e nenhum aviso aparece. (teste da camada fina, com o sandbox)
- [x] Com o remoto de `docs-site` apagado do disco, o Unshallow mostra o aviso de erro `Unshallow failed in docs-site. fatal: '{caminho}' does not appear to be a git repository`, com o botão `Show output`. O canal de saída recebe `{caminho da Reference}: {primeira linha}` e, embaixo, o erro inteiro, sem as linhas `hint:`. A linha continua `main · shallow`, com o botão, e o repo não vira `no access`. (teste da camada fina, com o sandbox)
- [x] Quando o port diz que falhou e a releitura diz que o repo já não é raso, aparece o aviso de erro e a linha fica `main`, sem o botão. (teste da camada fina, com o port imitado)
- [x] O Unshallow encerrado pelo limite mostra `Unshallow failed in docs-site. timed out after 30 minutes`; o que esbarra duas vezes na trava mostra a primeira linha da trava. (teste da camada fina, com o port imitado)
- [x] Um Unshallow que dá certo num repo `no access` tira o `no access` da Reference e das Sub-tasks daquele repo. (teste da camada fina, com o port imitado)

### A Sub-task

- [x] A linha de uma Sub-task com worktree lido num clone raso tem o tipo `subtask.shallow`. O menu de clique direito dela tem `Unshallow`, depois de `Open in Jira` (`when` `view == ticketree.stories && viewItem == subtask.shallow`, grupo `navigation@5`), e o botão `Sync this repo` continua nela. (teste do núcleo e da camada fina, pelo manifesto)
- [x] Não têm o tipo `subtask.shallow`, e por isso não têm `Unshallow` no menu: a Sub-task num clone completo, a sem worktree, a de leitura que falhou ou que ainda não chegou, e a que está rodando uma ação. (teste do núcleo, por tabela)
- [x] O Unshallow pelo menu da Sub-task roda na mesma pasta em que o Sync busca o repo: na Reference, quando o git a confirmou como clone, mesmo em alerta; senão, no primeiro worktree do repo, na ordem das Stories. (teste do núcleo e da camada fina, com o port imitado)
- [x] Enquanto o Unshallow de um repo roda ou espera, pedido pela Reference ou pelo menu, toda Sub-task com worktree daquele repo tem o tipo `subtask.running`, o ícone `loading~spin`, a descrição `unshallowing…` e nenhum botão; o `Open in Jira` continua no menu. (teste da camada fina, com o port imitado)
- [x] Depois do Unshallow, a linha de cada Sub-task daquele repo perde o `shallow` e volta a mostrar os indicadores que a leitura der. Num repo sem Reference, buscado pelo worktree, também. (teste da camada fina, com o port imitado)

### Simulador e documentos

- [x] O simulador tem o cenário `reference-shallow`, com a view Reference, o grupo `up to date` aberto e o mouse sobre a linha de `docs-site`, e `pnpm shot` grava as duas imagens dele, com a linha e o botão visíveis. (captura do simulador)
- [x] O simulador tem o cenário `unshallow-running`, com a linha de `docs-site` em `unshallowing…` e o ícone parado, e `pnpm shot` grava as duas imagens dele. (captura do simulador)
- [x] `DESIGN.md`, `docs/reference/git-commands.md`, `docs/reference/manual-checks.md`, `fixtures/README.md` e `docs/validation/` dizem o que o código faz; o estado da feature em `docs/README.md` está certo. (conferido na revisão e no fechamento)
- [x] O roteiro do dono é `docs/validation/17-unshallow.md`, com a linha na tabela de `docs/validation/README.md`. (conferido na revisão)

## Decisões já tomadas

- Clone raso é marcado com `shallow`, e Update e Start em branch existente ficam desabilitados nele. A contagem sai errada sem erro e o merge falha (confirmado em sandbox).
- Um clone raso também traz uma branch só. O Unshallow completa o histórico e libera as outras branches, senão o Start em branch existente continuaria falhando.
- A marca fica na linha da Reference, porque o clone é um só para todos os worktrees daquele repo (ADR 0001).
- Não pede confirmação: só muda o que ninguém edita.
- Usa o token do ambiente. Sem acesso, falha e avisa (ADR 0008). Os comandos confirmados estão em `docs/reference/git-commands.md`, na linha "Completar um clone raso".

## Testing Decisions

- Um bom teste aqui confere o que se vê de fora: a linha (tipo, ícone, descrição, botão), o aviso e as linhas do canal, e o que o git diz do repo. Não confere o jeito de fazer.
- **Núcleo:** a regra de quando o Unshallow vale e de onde roda, por tabela; a fila, com o port de git imitado e a espera imitada, no molde dos testes da fila do Sync; o aviso e o `no access`, puros.
- **Adaptador:** contra o sandbox, numa pasta temporária, com `docs-site`, que nasce raso, com 3 commits no remoto e uma branch só. O teste cria a branch nova no remoto e o worktree antes de rodar; apaga o remoto para a falha; cria o `.lock` para a trava; e usa um `git` falso no `PATH` para o limite de tempo e o `GIT_TERMINAL_PROMPT=0`.
- **Camada fina, com o VS Code de mentira:** com o sandbox para as linhas de `docs-site` e `billing-api`, o Unshallow que dá certo e o que falha com o remoto apagado; com o port imitado no resto, inclusive o Unshallow que nunca termina, para o estado Carregando.
- **Manifesto:** o comando `ticketree.unshallow`, o botão da `referenceRepo.shallow`, o item do menu da `subtask.shallow`, fora da paleta, e o `Sync this repo` aceitando `subtask.shallow`.
- **Simulador:** os cenários `reference-shallow` e `unshallow-running`, e as duas imagens de cada um no `pnpm shot`. O menu de clique direito não é desenhado pelo simulador: fica testado pelo manifesto.
- **Não se testa:** o tempo e o tamanho de um histórico de verdade; o aviso de espaço em disco (fora desta versão).
- **Só o dono confere à mão (`docs/reference/manual-checks.md`):** rodar o Unshallow num repo grande de verdade, com o token do Codespace, e anotar o tempo e o quanto o disco cresce; o ícone girando na Reference e nas Sub-tasks; o `Unshallow` no menu de clique direito da Sub-task. Nada roda num VS Code de verdade além do teste que já existe; o dono decidiu não acrescentar um.

## Decisões do planejamento

O planejamento (SOF-386) respondeu os dois itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-12, num cartão só.

1. **Menu da Sub-task:** o Unshallow também aparece no menu de clique direito da Sub-task que mostra `shallow`, levando à mesma ação.
2. **Espaço em disco:** não avisar nesta versão.
3. **Reference rasa em alerta:** sem o botão; só a linha em dia o tem. O menu da Sub-task continua valendo para esse repo.
4. **Repo raso sem Reference, com worktree:** o Unshallow roda pela pasta do worktree, como o Sync.
5. **Fila:** o Unshallow entra no fim da fila do Sync; um Sync pedido depois dele espera.
6. **Contador e barra:** o Unshallow não aparece no `Syncing i of n` nem na barra de progresso; só a linha mostra.
7. **Sub-tasks do repo:** todas mostram `unshallowing…` enquanto ele roda, sem botões, como no Pull.
8. **Texto do erro:** `Unshallow failed in {repo}. {primeira linha do erro}`, sem a Sub-task.
9. **`no access`:** um Unshallow que dá certo apaga o `no access` daquele repo; um que falha não o cria.
10. **Tempo:** 30 minutos; depois disso, a falha `timed out after 30 minutes`.
11. **Falha no meio:** aviso de erro, e a linha como o git diz (sem `shallow` se o histórico já foi completado).
12. **Trava de outra busca:** tenta de novo uma vez, depois de 5 segundos; se travar de novo, aviso de erro.
13. **Sucesso:** sem aviso.
14. **O critério do Update:** passa a testar a leitura do worktree (o `shallow` some e as contagens voltam). O Update e o Start herdam isso quando chegarem.
15. **Capturas:** duas, `reference-shallow` e a da linha em `unshallowing…`.
16. **Onde testar:** regras no núcleo, git contra o sandbox, tela pela imitação do VS Code; o repo grande de verdade fica com o dono.

Decisões técnicas da spec, decorrentes das respostas:

- **Tipos de linha:** `referenceRepo.shallow`, `referenceRepo.running` e `subtask.shallow`. A API só deixa pôr ou tirar botão e item de menu pelo `contextValue`, então o raso e o rodando precisam de tipo próprio.
- **Onde roda pelo menu:** a mesma pasta do Sync (Reference confirmada, mesmo em alerta; senão o primeiro worktree). Completar o histórico não mexe em arquivo, então a Reference em alerta não impede; é a regra que a decisão 4 cita.
- **Quando começa o `unshallowing…`:** no clique, e não quando a fila chega nele, para o clique ter resposta na hora e o segundo clique não ter botão.
- **A linha da Reference em alerta durante o Unshallow:** não muda. O estado Carregando vale para a linha que tem a ação (decisão 3).
- **O limite de 30 minutos vale para o Unshallow inteiro**, não por comando: cada comando recebe o que sobra.
- **Pergunta de antes (`--is-shallow-repository`):** o `fetch --unshallow` falha num clone completo, então um Unshallow depois de uma falha no meio só termina o que faltou. Isso faz a nova tentativa da trava (decisão 12) funcionar mesmo quando a trava vem na última busca.
- **A rodada termina antes de um Unshallow que sobra na fila:** o `Syncing i of n` e a barra descrevem só as buscas (decisão 6).
- **Item Arquivo da status bar:** não guarda a leitura durante o Unshallow, porque o worktree não muda no meio; muda junto com a linha, na releitura do fim.
- **Sem avanço da Reference:** o critério da Reference no mesmo commit exige isso; o próximo Sync a avança.
- **A hora da última busca** pode mudar depois de um Unshallow, porque ele grava o `FETCH_HEAD`. Isso não pede código: a hora é relida como antes.

### Correções do documento da feature

- O documento dizia que o `DESIGN.md` só punha o Unshallow na `referenceRepo`. O C14 já o listava no menu da `subtask` ("só em clone raso"). A decisão 1 confirma o C14.
- O critério "o Update dele não está desabilitado por clone raso" virou "a leitura do worktree diz `shallow` falso e as contagens voltam" (decisão 14): o Update ainda não existe.
- "Se falhar, … a linha continua como estava" vale quando nada mudou no repo; numa falha no meio, a linha mostra o que o git diz (decisão 11).

## Correções da feature 17 (SOF-450)

Os achados da entrega do Unshallow (SOF-427, SOF-433 e SOF-432) viraram a feature de correções SOF-450, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-450, SOF-451 (planejamento), SOF-459 (PR #190) e SOF-460 (PR #191). O dono decidiu em 2026-12-14, num cartão do planejamento.

Do dono:

1. **A rodada do Sync segue quando um aviso à tela falha** (SOF-427, SOF-459). A fila do Sync avisa a tela da posição da rodada (`Syncing {i} of {n}` no item Busca, C8), do fim da rodada e do primeiro clique dela (a barra de progresso das views, C2). Antes, um desses avisos que lançava parava a fila: repos sem buscar, a rodada sem fim, o item Busca girando, a barra aberta, e um Unshallow que esperava parado em `unshallowing…`. Agora a rodada segue até o fim como se o aviso tivesse dado certo: todos os repos são buscados, a rodada termina, a barra some, o pedido do Sync termina e o Unshallow que esperava roda.
2. **A linha do canal:** cada aviso que falha escreve no canal `Ticketree` a linha `Could not show the progress of the Sync: {primeira linha do erro}`, sem usuário e senha (C11). Nenhum aviso na tela.
3. **A abertura da barra de progresso no clique** tem a mesma proteção e a mesma linha. A falha assíncrona da barra de uma view continua com a linha que já tinha, `{id da view}: {primeira linha do erro}`.
4. **A frase do Unshallow no C3** diz que as linhas, "enquanto estão no estado", nunca mostram o `{defaultBranch} · shallow` nem o `shallow` de antes do clique, e lembra que, numa falha que não mudou nada, elas voltam ao `{defaultBranch} · shallow` e ao `shallow` depois da releitura (C4). Antes, lida sozinha, parecia proibir o que a extensão faz nessa falha (SOF-432).
5. **A frase geral das ações no C3** (Pull, Start, Unshallow) também diz "enquanto está no estado": um Pull que falha sem mudar nada pode voltar ao mesmo `↓2`.
6. **Dois tickets independentes:** a fila com as frases do `DESIGN.md` (SOF-459), e os dois testes do Unshallow (SOF-460).

Do planejamento, por ser detalhe que não muda a tela:

7. **O fim da rodada também é protegido**, além da posição que o achado citava: é o mesmo aviso, e a falha dele travava o Unshallow que esperava.
8. **Uma linha por aviso que falha**, mesmo que falhe toda vez, no molde das linhas da view `Where am I`. A posição que falhou conta como avisada: a fila não tenta de novo o mesmo `{i} of {n}`, e a rodada seguinte começa do `1 of {n}`.
9. **A camada fina não muda:** o fim das barras das views não depende de o aviso ao item Busca dar certo. A regra mora na fila do Sync, no núcleo (`src/core/sync-queue.ts`), e a linha, com as outras linhas de falha do canal (`syncProgressFailureLine`, em `src/core/output-lines.ts`).

Também mudou, sem decisão nova: os critérios 21 e 22 de "O clique e a linha da Reference" ganharam a metade que faltava nos testes da camada fina (SOF-433, SOF-460). Um segura a releitura de um worktree de `docs-site` no fim do Unshallow e vê a linha da Reference e a da Sub-task ainda em `unshallowing…`; o outro pede o Unshallow de `docs-site` duas vezes enquanto ele espera atrás de uma busca do Sync e vê o git do Unshallow chamado uma vez só. O código já cumpria as duas metades; nada mudou nele.

Nada muda na tela no caso comum, e não há cenário novo no simulador. O roteiro `docs/validation/17-unshallow.md` não muda: o gatilho da correção 1 (o VS Code recusar trocar o texto do item ou abrir a barra) não se reproduz à mão, e nada entrou em `docs/reference/manual-checks.md`. Nenhum termo novo no glossário.

## Correções da feature 17, segunda rodada (SOF-468)

O achado SOF-464 apontou que o C11 do `DESIGN.md` tinha duas entradas para a barra de progresso das views que não abre, `{id da view}: …` e `Could not show the progress of the Sync: …`, sem dizer qual valia. Virou a feature de correções SOF-468, que mudou só texto do `DESIGN.md`. Spec e ticket estão nas issues SOF-468, SOF-471 (planejamento) e SOF-478 (PR #196). O dono decidiu em 2026-12-14, num cartão do planejamento.

Do dono:

1. **As duas entradas da lista "Linhas de falha do canal de saída" (C11) dizem o caso de cada uma**, e ficam onde estavam na lista. `{id da view}: {primeira linha do erro}` é a barra que o VS Code aceita e que falha depois. `Could not show the progress of the Sync: {primeira linha do erro}` é a recusa na hora do pedido, que a fila do Sync pega; a entrada lembra que a barra que falha depois dá a outra linha. Isso detalha a correção 3 da primeira rodada.
2. **A entrada `{id da view}` cita os dois lugares da barra:** as views `Stories` e `Reference` num Sync (C2), e a view `Stories` enquanto o `gh` lê o PR colado na caixa do "Add existing Sub-task…" (C12).
3. **O parágrafo do estado Carregando (C2) não muda.** "A barra que não abre dá a linha de canal de C11" remete à lista corrigida.
4. **Os dois efeitos da recusa na hora do pedido ficam fora**, como achado SOF-476, e o `DESIGN.md` não os descreve: no Sync, a recusa da barra da view `Stories` faz a da view `Reference` nem ser pedida; no "Add existing Sub-task…", a recusa para o comando sem linha no canal. Por isso a entrada `{id da view}` não fala de recusa no "Add existing Sub-task…".
5. **A verificação é só a revisão do texto** contra o código: sem teste novo e sem captura. As duas linhas já tinham testes.
6. **Um ticket só** (SOF-478).

Do planejamento:

7. **Os comentários do código das duas linhas** têm a mesma ambiguidade e ficaram fora, como achado SOF-477.

Nada muda na tela nem no código. O roteiro `docs/validation/17-unshallow.md` não muda e nenhum termo novo entrou no glossário.

## Correções da feature 17, terceira rodada (SOF-494)

Os dois efeitos da recusa na hora do pedido que a segunda rodada deixou fora (achados SOF-476 e SOF-477) viraram a feature de correções SOF-494, que não tem documento próprio. Spec e ticket estão nas issues SOF-494, SOF-495 (planejamento) e SOF-498 (PR #207). O dono decidiu em 2026-12-14, num cartão do planejamento, além da escolha feita no cartão da SOF-471.

Do dono:

1. **No Sync, cada view pede a sua barra sozinha** (SOF-476). Antes, a recusa da barra da view `Stories` no pedido saía do meio do laço, e a barra da `Reference` nem era pedida: a `Reference` ficava sem barra durante o Sync. Agora a recusa de uma view não impede a outra de pedir e ter a sua; a rodada segue até o fim, com as buscas, o item Busca e a releitura das views como sem a recusa.
2. **A linha da recusa no Sync é `Could not show the progress of the Sync: {primeira linha do erro}`**, uma linha por view recusada: com as duas views recusadas no mesmo clique, saem duas linhas iguais. A barra que o VS Code aceita e que falha depois continua dando `{id da view}: …`.
3. **No "Add existing Sub-task…", a recusa no pedido dá `ticketree.stories: {primeira linha do erro}`**, a mesma linha da barra que falha depois (SOF-476). Antes, a recusa saía antes de a leitura do PR ser devolvida: o comando parava, o PR colado não virava Sub-task e nada ia ao canal. Agora a leitura segue como se a barra tivesse aberto: a Sub-task é adicionada, ou a segunda caixa da chave abre, como sem a falha. Nenhum aviso na tela.
4. **O `DESIGN.md` muda só na lista "Linhas de falha do canal de saída" (C11).** A entrada `{id da view}: …` diz que, no "Add existing Sub-task…", a recusa na hora do pedido dá a mesma linha e que a leitura segue em qualquer caso. A entrada `Could not show the progress of the Sync: …` diz que é uma linha por view recusada e que a outra view ainda tem a sua barra. O parágrafo do estado Carregando (C2) não muda: "A barra que não abre dá a linha de canal de C11 e não para a leitura" já remete à lista.
5. **A imitação do VS Code ganha a recusa no pedido, por view** (`refuseProgress`, em `sim/vscode`): o pedido da barra de uma view escolhida lança o erro na hora da chamada, sem promessa; nenhuma barra abre para ela, nenhum pedido fica registrado e a tarefa não roda. As outras views não mudam. O jeito de antes, a barra de todas as views que falha depois do pedido, fica como estava, com os testes que o usam.
6. **Um ticket só** (SOF-498): as duas correções são pequenas e os comentários descrevem o código que a primeira muda.

Do planejamento, por ser detalhe que não muda a tela:

7. **A camada fina escreve a linha da recusa no Sync**, no tratamento de cada view, com a função de linha que já existia no núcleo (`syncProgressFailureLine`). A fila do Sync continua pegando o que escapa do aviso do clique e de mostrar a posição e o fim da rodada, sem mudança.
8. **Os comentários das duas funções de linha da barra** (`progressFailureLine` e `syncProgressFailureLine`, em `src/core/output-lines.ts`), e os da camada fina que falam da barra, dizem o caso de cada uma, como as entradas de C11 (SOF-477). Antes, as duas falavam da barra que não abre, sem dizer qual caso era de cada uma.
9. **Só testes na imitação:** não há como provocar à mão a recusa do VS Code. Sem captura de tela (nada muda no desenho), sem roteiro novo e sem item em `docs/reference/manual-checks.md`.

Nada muda na tela no caso comum, nem quando a barra falha depois. O roteiro `docs/validation/17-unshallow.md` não muda e nenhum termo novo entrou no glossário.

## Fora do escopo

- Avisar do espaço em disco antes de começar.
- O botão na Reference rasa em alerta.
- Trocar o jeito de clonar. Clonar com filtro de arquivos sob demanda é recomendação para o ambiente novo, não função da extensão.
- Fazer Unshallow em segundo plano, automático ou em todos os repos de uma vez.
- Avançar a Reference depois do Unshallow (o próximo Sync faz).
- O Start em branch existente (`20-start-subtask`) e o Update (`25-update`), que só herdam o `shallow` falso da leitura.
- Mensagem de sucesso.
- Teste num VS Code de verdade.

## Depende de

- `03-reference`: a view `Reference` e a linha `referenceRepo`.
- `04-worktree-status`: o indicador `shallow` nos worktrees.
- `09-sync`: a fila de buscas.
