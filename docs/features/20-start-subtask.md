# 20: Start Sub-task

## O que é

Você clica em "Start" numa Sub-task que ainda não tem código. A extensão propõe o repo e a branch, você confirma ou troca, e a cópia editável do repo nasce dentro da pasta da Sub-task, já na branch certa. Você não digita caminho nem comando de git.

## Como deve ser

- A linha `subtask` sem worktree tem o botão `play`, com o tooltip `Start`, o primeiro da tabela (C4). Com worktree, ou com uma ação rodando, o botão não aparece. O comando fica fora da paleta (C3).
- Primeiro passo, o repo: um seletor (C12) com o título `Start 102` e o texto de ajuda `Pick the repo`, com os repos da lista de Reference em ordem alfabética. Vem marcado o repo da linha: o guardado de um PR, senão o repo escrito no primeiro plan ticket. Sem nenhum dos dois, ou com um repo que não está na lista, nada vem marcado.
- Ao lado do nome do repo, só o que muda o Start: `shallow` e `no access`. A Reference cuja pasta não é repo git, e o clone que não diz a default, ficam fora do passo, e o texto de ajuda conta: `Pick the repo · 1 not available (not a git repo)`.
- Segundo passo, a branch. Ele aparece na hora, ocupado, com `Looking for branches of ACME-301 on the remote…`, enquanto a extensão procura no remoto as branches que contêm a chave da Sub-task. A procura consulta o remoto, não o que o clone já conhece, e desiste em 30 segundos.
- Respondida a procura, o passo diz `Pick the branch`: primeiro a branch do PR guardada para a Sub-task, quando o PR não vem de fork, o repo escolhido é o dela e o remoto ainda a tem; depois as branches com a chave, em ordem alfabética, com `on the remote`; por último `Create a new branch`, com `from origin/main`. Sem nenhuma branch, o passo vai direto para o nome da branch nova. Com o remoto sem resposta também, e o texto de ajuda da caixa ganha ` · no access: cannot check the remote`.
- O nome da branch nova vem preenchido no padrão configurável (`ticketree.branchNameTemplate`, padrão `{key}-{slug}`), com a chave e um slug do título, como `ACME-102-show-late-fee`, e é editável. A caixa recusa embaixo o nome vazio, o que já existe no clone e o que já existe no remoto.
- Branch nova nasce do `origin/<default>` como o clone o conhece, sem buscar antes, e não rastreia a default. Até o primeiro push, a linha mostra `local only`.
- Branch existente é trazida do remoto e passa a rastrear a própria branch no remoto, sem diferença de commits, também num clone de uma branch só.
- O worktree nasce dentro da pasta da Sub-task, numa pasta com o nome do repo.
- Em clone raso, a branch existente aparece com `not available: shallow clone`, e escolhê-la não faz nada. Criar branch nova continua valendo.
- Enquanto cria, a linha fica no estado carregando de C3, com `starting…`. Dando certo, nenhum aviso: a linha vira a do worktree.
- Se algo falha, aparece o aviso de erro `Start failed in web-app (102). {primeira linha do erro}`, com `Show output` (C11), e a pasta da Sub-task fica como estava, sem worktree pela metade nem branch órfã.
- Não há confirmação modal: os passos já são a confirmação. Esc em qualquer passo não cria nada.

## Critérios de aceitação

Tudo aqui, menos os cenários, é peça nativa do VS Code e não se verifica por captura. Cada critério é verificado pelo teste que diz, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. Nada roda num VS Code de verdade (decisão do dono). Os números são os da spec.

### O botão

- [x] 1. A linha de `ACME-102` tem um botão de ícone `play` com o tooltip `Start`; a de `ACME-101`, que tem worktree, não tem. O comando fica fora da paleta de comandos. (teste da camada fina)

### O passo do repo

- [x] 2. O primeiro passo tem o título `Start 102`, o texto de ajuda `Pick the repo`, lista os seis repos do sandbox em ordem alfabética e traz `web-app` marcado. (teste da camada fina)
- [x] 3. Para `ACME-301`, que não tem plano nem PR guardado, nenhum repo vem marcado. (teste do núcleo)
- [x] 4. O repo marcado é o repo da linha da Sub-task sem worktree. Um repo da linha que não está na lista do passo não marca nada. (teste do núcleo, por tabela)
- [x] 5. Um repo da lista de Reference cuja pasta não é repo git, ou cujo clone não diz qual é a default, fica fora do passo, e o texto de ajuda conta: `Pick the repo · 1 not available (not a git repo)`. Com motivos diferentes, eles vêm em ordem, separados por vírgula: `Pick the repo · 2 not available (not a git repo, default branch unknown)`. (teste do núcleo, por tabela; e da camada fina para o texto)
- [x] 6. Ao lado do nome, a descrição traz só `shallow` (clone raso) e `no access` (o repo está em `no access` nesta janela, depois de uma busca que falhou), nessa ordem, separados por espaço. `docs-site` mostra `shallow`; os repos sem nenhum dos dois, nada. (teste do núcleo)
- [x] 7. Esc no passo do repo, no passo da branch ou na caixa do nome não cria pasta, worktree nem branch, não mostra aviso e deixa a linha como estava. (teste da camada fina)

### O passo da branch

- [x] 8. Escolhido o repo, o passo da branch aparece na hora, com o título `Start 301`, o indicador de ocupado do próprio seletor e o texto de ajuda `Looking for branches of ACME-301 on the remote…`, sem opções, até a procura responder. (teste da camada fina)
- [x] 9. Uma branch do remoto contém a chave quando tem a chave inteira no nome, sem contar maiúsculas, e o caractere logo depois dela não é dígito. Para `ACME-10`: `ACME-10-fix`, `feature/acme-10-fix` e `ACME-10` contam; `ACME-101-late-fee` não. (teste do núcleo, por tabela)
- [x] 10. Com uma branch `ACME-301-export-csv` criada antes no remoto de `billing-api`, o segundo passo de `ACME-301` tem o texto de ajuda `Pick the branch` e oferece `ACME-301-export-csv`, com a descrição `on the remote`, como primeira opção, e `Create a new branch`, com a descrição `from origin/main`, como segunda. (teste da camada fina)
- [x] 11. Com `ACME-301-export-csv` e `ACME-301-export-csv-v2` no remoto, as duas vêm em ordem alfabética, antes de `Create a new branch`. (teste do núcleo)
- [x] 12. Sem nenhuma branch com a chave no remoto, o passo da branch fecha e a caixa do nome abre direto. (teste da camada fina)
- [x] 13. Quando a procura falha (o remoto de `legacy-reports` não existe) ou passa de 30 segundos, a caixa do nome abre direto, com o texto de ajuda `Name the new branch, made from origin/main · no access: cannot check the remote`. O canal de saída `Ticketree` recebe `{caminho da Reference}: {primeira linha do erro}`, e a procura que passa do tempo falha com `timed out after 30 seconds`. O estado `no access` do repo não muda: quem muda é só o Sync. (teste do adaptador, com o sandbox e com um `git` falso para o tempo; e da camada fina para a caixa)
- [x] 14. A procura roda sem nunca parar para pedir senha. (teste do adaptador, com um `git` falso que escreve o ambiente que recebeu)

### A caixa do nome

- [x] 15. A caixa tem o título `Start 102`, o texto de ajuda `Name the new branch, made from origin/main` e vem preenchida com `ACME-102-show-late-fee`. `{default}` em `origin/{default}` é a default do clone escolhido. (teste da camada fina)
- [x] 16. O nome proposto, por tabela, com o padrão `{key}-{slug}`: `Show late fee` dá `ACME-102-show-late-fee`; `[web-app] Show late fee` dá `ACME-102-show-late-fee`; `[billing-api] CSV export endpoint` dá `ACME-301-csv-export-endpoint`; `Calculate the late fee of an overdue invoice` dá `ACME-102-calculate-the-late-fee`; `Cobrança em atraso` dá `ACME-102-cobranca-em-atraso`; sem título, `ACME-102-`. Com o padrão `feature/{key}-{slug}`, `feature/ACME-102-show-late-fee`. (teste do núcleo, por tabela)
- [x] 17. A caixa recusa embaixo, sem fechar e sem criar nada: o nome vazio, ou só com espaços, com `Enter a branch name.`; um nome que já existe no clone com `Branch {nome} already exists.`; e, só quando a procura no remoto deu certo, um nome que já existe no remoto com `Branch {nome} already exists on the remote.`. O nome é usado sem os espaços de fora. (teste do núcleo, por tabela; e da camada fina para um nome que já existe no clone)
- [x] 18. A configuração `ticketree.branchNameTemplate` está declarada no manifesto, texto, com o padrão `{key}-{slug}`. Vazia, ou só com espaços, vale o padrão. `{key}` é a chave inteira e `{slug}` o pedaço do título; outro texto entre chaves fica como está. (teste do núcleo; e o teste do manifesto, que confere as configurações contra `docs/reference/settings.md`)

### A criação

- [x] 19. Depois do Start de `ACME-102` com branch nova, existe um worktree de `web-app` dentro da pasta de `ACME-102`, numa pasta `web-app`, na branch escolhida, no mesmo commit da `main` do remoto como o clone a conhece. (teste do adaptador, com o sandbox)
- [x] 20. Essa branch nova não tem remoto rastreado, e a linha passa a `102 web-app`, com a descrição `local only` e uma linha filha `branch`. Nenhum aviso aparece. (teste do adaptador, com o sandbox; e da camada fina para a linha e o aviso)
- [x] 21. Escolhida a branch existente, o worktree fica nela, rastreando a branch de mesmo nome no remoto, com zero commits de diferença. (teste do adaptador, com o sandbox)
- [x] 22. Num clone que só conhece a default, a branch existente no remoto é achada e o worktree é criado nela. (teste do adaptador, com um clone de uma branch só criado pelo teste)
- [x] 23. Durante a criação, a linha tem o ícone `loading~spin`, a descrição `starting…` e nenhum botão, e só sai desse estado depois da releitura que o fim do Start pede. (teste da camada fina)
- [x] 24. Quando a busca da branch existente esbarra na trava de outra busca no mesmo repo, ela é tentada de novo uma vez, depois de 5 segundos. Se esbarrar de novo, o Start falha como no critério 27 e nada é criado. (teste do núcleo, com o port de git e o relógio imitados; e do adaptador para reconhecer a trava)

### O clone raso

- [x] 25. Para uma Sub-task cujo repo é `docs-site`, com uma branch `ACME-501-new-page` no remoto, a branch aparece com a descrição `not available: shallow clone`, e escolhê-la deixa o passo aberto, sem criar worktree nem branch. `Create a new branch` continua lá. (teste da camada fina)
- [x] 26. No mesmo repo raso, criar branch nova funciona. (teste do adaptador, com o sandbox)

### As falhas

- [x] 27. Quando a criação falha, aparece o aviso de erro `Start failed in {repo} ({shortKey}). {primeira linha do erro}`, como `Start failed in web-app (102). fatal: '…' is not a valid branch name`, com o botão `Show output`. A primeira linha é a primeira que não começa com `hint:`, limpa de segredo; um erro vazio, ou só de dicas, dá `git failed`. O canal de saída recebe `{caminho da pasta do worktree}: {primeira linha do erro}` e, embaixo, o erro inteiro, sem as linhas `hint:`, como no Pull. (teste do núcleo; e da camada fina para o aviso)
- [x] 28. Quando a criação falha, a pasta da Sub-task tem os mesmos arquivos de antes, a lista de worktrees do repo não ganha entrada, e a branch que aquele clique criou não existe mais. O que existia antes do clique (a pasta da Sub-task, uma pasta com o nome do repo, uma branch) não é tocado. O teste força o erro de dois jeitos: um nome de branch inválido, e uma falha depois que o git já criou a branch. (teste do adaptador, com o sandbox)
- [x] 29. (Desde a feature 34, o passo da branch não deixa escolher essa branch: ela aparece com `not available: in use by the Reference`. O que segue vale para o adaptador, que ainda mostra o erro do git se a branch for pedida.) Escolhida uma branch existente que já está aberta em outra pasta (a Reference de `admin-tools` está em `ACME-104-audit-log`; o teste monta a Sub-task `ACME-104`), o git recusa e aparece o aviso do critério 27, com a linha do git: `Start failed in admin-tools (104). fatal: 'ACME-104-audit-log' is already used by worktree at '…'`. Nada é criado. (teste do adaptador, com o sandbox; e da camada fina para o aviso)

### A branch do PR

- [x] 30. Numa Sub-task com o repo e a branch guardados de um PR, escolhido o repo guardado, a branch do PR vem em primeiro no passo da branch, com a descrição `on the remote`, mesmo que o nome dela não tenha a chave, desde que ela exista no remoto. Ela não se repete entre as branches com a chave. Escolhido outro repo, ou com a branch que não está mais no remoto, ela não aparece. Em clone raso, ela vem com `not available: shallow clone`, como as outras. Num PR de fork (`"fork": true` em `pr-branches.json`), ela não vem em primeiro: o passo é o de uma Sub-task registrada pela chave (correção SOF-456, ao fim deste documento). (teste do núcleo; e da camada fina com `fix-invoice-filters`, sem chave no nome)

### O simulador e os documentos

- [x] 31. O simulador tem os cenários `start-pick-repo` (Start 102, com `web-app` marcado) e `start-pick-branch` (Start 301, com `ACME-301-export-csv` e `Create a new branch`), um por passo, e `pnpm shot` grava as duas imagens de cada um. (captura do simulador)
- [x] 32. `DESIGN.md`, `GLOSSARY.md`, `docs/reference/git-commands.md`, `docs/reference/settings.md`, `docs/reference/manual-checks.md`, a emenda do ADR 0009 e `docs/validation/` dizem o que o código faz. O roteiro do dono é `docs/validation/20-start-subtask.md`, com a linha na tabela de `docs/validation/README.md`. (conferido na revisão e no fechamento)

## Decisões já tomadas

- Um worktree por Sub-task, dentro da pasta dela. O plano e o código ficam sob a pasta em que a sessão nasce (ADR 0001).
- O repo proposto é o repo da linha: o guardado de um PR (feature 19), senão o do plano. A skill de tickets já escreve o repo em cada plan ticket (ADR 0006).
- A branch existente é procurada no remoto. Em clone de uma branch só, o clone não enxerga as outras.
- Branch nova não rastreia a default. No inventário, uma branch que rastreava a default mandaria o push para o lugar errado.
- Em clone raso, a branch existente não se escolhe: aparece com `not available: shallow clone`. O teste em sandbox mostrou que o Start nela falha.
- O padrão do nome de branch é configuração, porque é convenção do autor (ver `docs/reference/settings.md`).
- Start não pede confirmação modal. O desenho lista quem pede: commit, push, Update, Adopt e Remove worktree.
- O git é chamado por linha de comando. Os comandos confirmados estão em `docs/reference/git-commands.md` (ADR 0008).
- O que o git cria no Start (o worktree, a pasta dele, a branch e a linha de busca da branch existente) não é um quinto lugar de dados da extensão, e na falha o Start tira o que aquele clique criou (emenda da feature 20 ao ADR 0009).

## Testing Decisions

- **Proposta de repo e de branch (núcleo):** funções puras: o repo da linha para o repo; chave, título e padrão para o nome de branch; a chave na branch; os passos do repo e da branch; a recusa do nome. Testadas por tabela.
- **O Start (núcleo):** com o port de git e o relógio imitados: a ordem das chamadas, a trava e o que se desfaz em cada ponto de falha.
- **Procura no remoto e criação do worktree (adaptador):** testadas contra o sandbox, que tem remotos locais. Os casos de branch existente, de clone de uma branch só, de branch aberta em outra pasta e de falha depois de o git criar a branch são montados pelo próprio teste. O limite de 30 segundos e o ambiente sem senha, com um `git` falso.
- **Os passos (camada fina):** testados com a imitação do `vscode` e as respostas roteirizadas: títulos, opções, ordem, item marcado, a caixa, Esc, o estado carregando, a linha depois e os avisos.
- **Falha no meio:** o teste força o erro com um nome de branch inválido e com uma falha depois que o git já criou a branch, e confere que nada ficou pela metade.
- **Captura:** os cenários `start-pick-repo` e `start-pick-branch`.
- **Sem teste dentro de um VS Code de verdade** nesta feature: o dono escolheu ficar como o documento diz.
- **Não se testa:** a instalação das dependências, que é de `21-install-and-hooks`.
- **Só o dono testa à mão** (`docs/reference/manual-checks.md` e o roteiro): o Start num repo real com clone parcial, onde criar o worktree baixa arquivos pela rede e pede credencial; e a procura num remoto real.

## Decisões do planejamento

O planejamento (SOF-389) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-12, num cartão de 19 perguntas, todas com a opção recomendada.

1. **Nome da branch nova:** do título da Sub-task, sem a etiqueta do repo do começo, em minúsculas, até quatro palavras. Sem título, a caixa vem com `ACME-102-`. (Item 1 de "Em aberto".)
2. **Acentos:** a letra perde o acento: `ACME-102-cobranca-em-atraso`.
3. **Várias branches com a chave:** todas, em ordem alfabética, antes de `Create a new branch`. (Item 2 de "Em aberto".)
4. **Quando uma branch tem a chave:** a chave inteira, sem contar maiúsculas, sem dígito logo depois.
5. **Remoto sem resposta:** direto para a caixa do nome, com `no access: cannot check the remote` no texto de ajuda. (Item 3 de "Em aberto".)
6. **Tempo da procura:** 30 segundos; depois disso vale o remoto sem resposta.
7. **Durante a procura:** o passo da branch já aparece, ocupado, com `Looking for branches of ACME-102 on the remote…`.
8. **Clone raso:** a branch existente aparece com `not available: shallow clone`, e escolhê-la deixa o passo aberto. O `DESIGN.md` ganha essa exceção à regra do item indisponível.
9. **Repo onde não dá para criar:** fica fora do primeiro passo, com a contagem no texto de ajuda.
10. **Descrição do repo:** só `shallow` e `no access`.
11. **Nomes recusados:** vazio, o que já existe no clone e o que já existe no remoto.
12. **Branch aberta em outra pasta:** o git recusa e aparece o aviso de erro.
13. **Sucesso:** sem aviso, só a linha muda.
14. **Branch do PR:** em primeiro, mesmo sem a chave no nome, quando o repo escolhido é o do PR e a branch ainda existe no remoto.
15. **Ligação com a feature 19:** quem chega por último liga. Se a 19 está na `main` quando o ticket 5 começa, ele lê o que ela guarda; senão a 20 propõe só pelo plano, e a ligação passa para a 19.
16. **Textos:** `Pick the branch`, `on the remote`, `Create a new branch` com `from origin/main`, `Name the new branch, made from origin/main` e `Start failed in web-app (102). {primeira linha do erro do git}` com `Show output`. Todos entram no `DESIGN.md`.
17. **Falha no meio:** desfaz a pasta e a branch nova que o clique criou; nada de antes é tocado.
18. **Trava de outra busca:** tenta de novo uma vez, 5 segundos depois, como o Sync.
19. **Onde testar:** como o documento diz, e o simulador ganha o desenho do seletor para os dois cenários.

Decisões técnicas da spec, decorrentes das respostas:

- **Texto da caixa sem acesso ao remoto:** `Name the new branch, made from origin/main · no access: cannot check the remote`. Junta o texto aceito na decisão 16 ao aviso da decisão 5, com o ` · ` que o C12 já usa para acrescentar um motivo ao texto de ajuda.
- **Contagem com motivos diferentes:** os motivos em ordem, separados por vírgula, no molde de `Pick worktrees · 1 not available (local changes)`.
- **Repo proposto fora da lista:** nada vem marcado. É a regra do documento: o PR, senão o plano; um repo que não está entre as opções não pode ser marcado. Acontece com o PR de um repo fora da lista de Reference, que a 19 aceita.
- **Procura que falha:** escreve uma linha no canal, como as outras falhas, e não muda o `no access` do repo, que é do Sync. Assim a procura do Start não muda o que as outras linhas mostram.
- **`createQuickPick`:** o `showQuickPick` não tem indicador de ocupado nem item marcado numa lista de escolha única. O C12 passa a citar as duas peças.
- **Branches do clone lidas uma vez:** antes de abrir a caixa, para a validação não chamar o git a cada tecla.
- **Estado carregando generalizado:** um conjunto de ações rodando por Sub-task, no lugar do conjunto só do Pull, porque a 17 e a 21 também vão usar o estado.
- **ADR 0009:** a emenda da feature 13 ganha o Start: o git cria o worktree, a pasta dele dentro da pasta da Sub-task, a branch e a linha de busca da branch existente no clone, e na falha tira o que criou. Não é um quinto lugar de dados da extensão.

Decisões da implementação, conferidas no sandbox e registradas em `docs/reference/git-commands.md`:

- **`--quiet` no `git worktree add`:** sem ele, o git escreve `Preparing worktree (…)` antes do `fatal:`, e essa seria a primeira linha do aviso. Com ele, o aviso mostra o `fatal:`.
- **A linha de busca, uma vez só:** o `git remote set-branches --add` repete a linha a cada vez que roda. O adaptador lê as linhas antes (`git config --get-all remote.origin.fetch`) e só acrescenta a que falta.
- **A linha de busca também se desfaz:** na falha da busca da branch existente (inclusive a trava encontrada duas vezes) ou da criação, o Start tira a linha que aquele clique acrescentou (`git config --fixed-value --unset`). Uma linha que já estava lá fica, e o `origin/<branch>` de uma busca que deu certo também.
- **A pasta vazia que o git leva:** quando a criação falha depois de o git criar a branch, o git tira sozinho a pasta do worktree, e leva junto uma pasta vazia com o nome do repo que já existia. O Start a cria de novo, vazia como era.

### Correções do documento da feature

- O repo marcado é o repo da linha: o guardado de um PR, senão o do plano. Um repo da linha que não está na lista do passo não marca nada.
- Com mais de uma branch com a chave, todas aparecem, em ordem alfabética (decisão 3); a branch do PR, quando vale, vem antes delas (decisão 14).
- Com o remoto sem resposta, o passo da branch também vai direto para a caixa do nome, e não oferece só a branch nova num passo (decisão 5).
- Em clone raso a branch existente não some: aparece com o motivo e não se escolhe (decisão 8).
- O passo do repo deixa de fora a pasta que não é repo git e o clone que não diz a default, e conta no texto de ajuda (decisão 9).

## Notas

- **A branch do remoto na caixa do nome (feature 34):** o critério 17, que recusava na caixa um nome que já existe no remoto, mudou: o nome de uma branch do remoto, digitado na caixa, deixa de ser erro e vira a informação `Branch {nome} is on the remote. Press Enter to start on it.`, e o Enter cria o worktree nela, rastreando a branch do remoto; num clone raso a caixa recusa com `Branch {nome} is on the remote, but not available: shallow clone.`, e com a procura que falhou o nome vale como branch nova. O texto de ajuda da caixa passou a `Name the new branch, made from origin/{default}, or type a branch of the remote`. Também no passo da branch, a default do clone e a branch em que a Reference está aparecem com `not available: default branch` e `not available: in use by the Reference`. A regra completa está em `docs/features/34-start-on-existing-branch.md` e no C12 do `DESIGN.md`, e o roteiro tem os passos na parte 8.
- **A branch local que já existe:** uma branch local com o nome de uma branch do remoto (de um worktree removido antes, por exemplo) é usada como está pelo `git worktree add <pasta> <branch>`, que não a reposiciona. O critério 21 vale para a branch que só existe no remoto.
- **A ligação com a feature 19:** a 19 já estava na `main` quando o ticket 5 (SOF-417) começou. Ele leu o repo e a branch que ela guarda e entregou o critério 30 (decisão 15).
- **O raso lido:** o raso e o `no access` do passo do repo vêm da leitura mais recente da Reference em memória, a que o passo do repo usa no clique, e não de uma leitura nova do git. Nada é guardado.
- **Os dados de teste:** o sandbox não tem Sub-task de `docs-site` nem a `ACME-104`: os testes que precisam as montam. A `ACME-501` dos critérios é um dado de teste, montado pelo próprio teste.
- **O fim do Start:** o fim que dá certo é um ponto só no núcleo, que a feature 21 vai usar para instalar. Os passos recebem o título e a lista de repos de fora, para a feature 22 reaproveitar.

## Correções da feature 20 (SOF-461)

Três achados da entrega viraram a feature de correções SOF-461: SOF-456, SOF-449 e SOF-448. Spec e tickets estão nas issues SOF-461, SOF-467 (planejamento), SOF-473 (PR #205), SOF-474 (PR #204) e SOF-475 (PR #203). O dono respondeu num cartão em 2026-12-14 (SOF-467). A correção do fork depende das correções da feature 19 (SOF-454), e a parte dela que mexe em `pr-branches.json` e no `gh pr view` está em `docs/features/19-add-existing-subtask.md`.

Do dono, em 2026-12-14:

1. **A branch de um PR de fork não vem em primeiro** (SOF-456): numa Sub-task registrada por PR de fork, a branch de mesmo nome do `origin` é outra branch, de outro repo, e criar o worktree nela dá um worktree sem o código do PR. O passo da branch é o de uma Sub-task registrada pela chave: as branches do remoto com a chave, em ordem alfabética, e `Create a new branch`; sem nenhuma com a chave, a caixa do nome abre direto.
2. **A tela não diz por que** a branch não aparece, como já acontece com a branch do PR que sumiu do remoto. Nenhum texto novo.
3. **O resto da linha não muda:** o repo guardado continua marcado no passo do repo, a linha continua `201 web-app` e o nome proposto continua o do padrão (`ACME-201-filter-the-invoice-list`).
4. **Uma branch do remoto com a chave e o mesmo nome da do fork aparece** entre as outras com a chave, em ordem alfabética.
5. **A marca é `"fork": true`** em `pr-branches.json`, só nas entradas de fork. Os registros anteriores, sem a marca, continuam como hoje; um `fork` que não é `true` nem `false` torna o arquivo ilegível; um `gh` que não diz se o PR vem de fork conta como PR do próprio repo.
6. **A caixa do nome recusa só nomes de branch** (SOF-449), e não de tag: `v1.0`, que é só uma tag, continua aceito.
7. **Os testes da tag cobrem os dois casos:** a leitura das branches de um clone com uma branch e uma tag de mesmo nome, e o desfazer de um Start que falhou depois de o git criar a branch com o nome de uma tag, com repos de verdade no workspace de exemplo.
8. **O texto da configuração é o da tela** (SOF-448), o que explica `{key}` e `{slug}`; `docs/reference/settings.md` ganha esse texto e o manifesto não muda.
9. **Onde testar:** o fork no núcleo, por tabela; a tag com repos de verdade; o texto no teste do manifesto. Nada num VS Code de verdade, nenhum teste novo da camada fina, nenhum cenário novo e nenhum `pnpm shot` (o simulador não desenha o PR de fork nem a tag).
10. **O roteiro de validação ganha o passo da tag** (passo 11 de `docs/validation/20-start-subtask.md`), e a lista do que só o dono confere ganha olhar se o `gh` diz que o PR vem de fork.

Do planejamento:

11. **O detalhe do `fork` errado** é `the fork of {chave} is not true or false`, checado depois do repo e da branch.
12. **O modelo guarda só se a entrada é de fork;** um `"fork": false` escrito à mão sai sem o campo na próxima gravação.
13. **A leitura das branches do clone** é `git for-each-ref --format=%(refname:lstrip=2) refs/heads/`, no lugar do `%(refname:short)`, que dá `heads/{nome}` com uma tag de mesmo nome. Conferido no sandbox, git 2.47.3, e registrado em `docs/reference/git-commands.md` ("As branches do clone"). O ajudante dos testes do desfazer lê no mesmo formato, para o teste não esconder o defeito.
14. **A conferência do `gh` mora no roteiro da feature 19** (passo 32), onde o dono já roda o `gh pr view` de verdade; o roteiro desta feature recebe só o passo da tag. Os três tickets andaram ao mesmo tempo, sem documento em comum.

Mudou: o passo da branch e o critério 30 deste documento; o C12 do `DESIGN.md` (os passos do repo e da branch e a caixa do nome do Start) e o C4 ("Botão `play` da `subtask`"); `GLOSSARY.md` ("PR branch"); `docs/reference/git-commands.md` ("As branches do clone" e "O PR de um endereço"); `docs/reference/settings.md` (`ticketree.branchNameTemplate`); e o roteiro `docs/validation/20-start-subtask.md`. Na tela muda só o que o passo da branch lista numa Sub-task de PR de fork, e a recusa da caixa do nome num clone com uma tag de mesmo nome que uma branch, que é a recusa que já existia.

## Fora do escopo

- Instalar as dependências e conferir os hooks de commit (`21-install-and-hooks`).
- Um segundo repo na mesma Sub-task (`22-extra-repo`).
- Completar o clone raso (`17-unshallow`).
- Abrir uma sessão depois do Start.
- Criar a branch no remoto ou o PR.
- Voltar do passo da branch para o do repo: Esc cancela tudo.
- O Adopt, que leva para um worktree a branch em que a Reference está (backlog).
- Teste num VS Code de verdade.

## Depende de

- `01-stories-tree`: a linha `subtask` e a leitura do plano.
- `03-reference`: a lista de Reference, de onde saem os repos.
- `04-worktree-status`: o `local only` depois de uma branch nova.
- `19-add-existing-subtask`: o repo e a branch guardados de um PR, que o Start propõe. Sem eles, o Start propõe pelo plano.
