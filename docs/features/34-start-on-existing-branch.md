# 34: Start on an existing branch

## O que é

Quem tem uma branch de trabalho chega nela pela extensão, tenha a branch um PR ou não, e tenha ela a chave da Sub-task no nome ou não. São duas mudanças:

1. **O `Add existing Sub-task…` aceita uma branch.** Você cola o endereço da branch (`…/{dono}/{repo}/tree/{branch}`) ou digita só o nome dela. A extensão guarda o repo e a branch, como já faz com um PR, e o Start propõe essa branch em primeiro. Com só o nome, ela pergunta o repo.
2. **O Start aceita uma branch do remoto na caixa do nome.** Para a Sub-task que já foi registrada pela chave, digitar o nome de uma branch que existe no remoto deixa de ser erro e começa nela.

Hoje a extensão só oferece uma branch existente quando o nome dela contém a chave, ou quando a Sub-task foi registrada pelo endereço de um PR (`19-add-existing-subtask`). Uma branch sem PR e sem a chave no nome fica sem caminho: a caixa do `Add existing Sub-task…` não a aceita, o passo da branch do Start não a lista, e a caixa do nome a recusa porque ela já existe no remoto.

### O que foi visto

Fatos de 2026-12-16, no primeiro uso do dono num Codespace de trabalho, com o pacote de teste da `main` no commit `3a784ad`. Cada fato diz de onde vem: da captura de tela que o dono mandou, do relato dele, ou da leitura dos documentos.

- **Relato do dono.** O `Add existing Sub-task…` com o endereço de um PR falhou. A linha do erro foi `GraphQL: Could not resolve to a Repository with the name '{dono}/{repo}'. (repository)`: o token do ambiente não enxerga o repo do PR. Isso é da `33-own-github-login`, e não desta feature.
- **Relato do dono.** Sem o PR, ele registrou a Sub-task pela chave e clicou em Start. A branch da Sub-task já existia no remoto, com um nome sem a chave.
- **Captura de tela.** A caixa com o título `Start {número}`, o nome da branch digitado e, embaixo, em vermelho, `Branch {nome} already exists on the remote.`. O Enter não fecha a caixa.
- **Leitura dos documentos.** É o que a `20-start-subtask` manda: sem branch com a chave no remoto, o passo da branch fecha e a caixa do nome abre direto (critério 12), e a caixa recusa um nome que já existe no remoto (critério 17). A branch sem a chave só vem no passo da branch quando há repo e branch guardados de um PR (critério 30).
- **Leitura dos documentos.** A caixa do `Add existing Sub-task…` aceita uma chave ou o endereço de um PR. Uma branch que ainda não tem PR só entra pela chave. A `19-add-existing-subtask` e a `20-start-subtask` não falam desse caso.
- **Relato do dono.** Ele perguntou se o caso da branch sem PR tinha sido pensado, e pediu que o `+` aceite a branch direto, de preferência pelo endereço dela, e peça o repo quando o texto não o disser.
- **Leitura dos documentos.** Registrar o PR depois também não resolve: o `Add existing Sub-task…` recusa uma chave que já está na Story (`ACME-101 is already in this Story.`).

A saída que sobra hoje é criar o worktree pelo git, dentro da pasta da Sub-task, fora da extensão. A árvore lê esse worktree, mas o Start promete que o usuário não digita caminho nem comando de git.

## Como deve ser

### A branch no `Add existing Sub-task…`

- A caixa passa a aceitar três coisas: uma issue key, o endereço de um PR e uma branch.
- A branch entra de dois jeitos. Pelo endereço: `http://` ou `https://`, de qualquer site, `/{dono}/{repo}/tree/{branch}`. Ou só pelo nome: o texto que não é chave nem endereço e que vale como nome de branch.
- Do endereço saem o repo (o nome em `/{dono}/{repo}/`) e a branch (o que vem depois de `/tree/`, com as barras que ela tiver). Nada é lido do site: a extensão não chama o `gh` nem a rede, e por isso a entrada vale também onde o token do ambiente não enxerga o repo.
- Só com o nome, um seletor pergunta o repo, com os repos da lista de Reference em ordem alfabética, como o primeiro passo do Start. Esc nele não cria nada.
- A chave da Sub-task sai da primeira chave do nome da branch, gravada em maiúsculas. Sem chave no nome, uma segunda caixa pede a chave, como já acontece com o PR sem chave.
- O repo e a branch ficam guardados no mesmo lugar em que ficam os de um PR, pela chave inteira da Sub-task, e a extensão cria a pasta da Sub-task. A linha aparece selecionada, com o repo guardado e `no worktree`: `302 billing-api`.
- No Start, a branch guardada vem em primeiro no passo da branch, com `on the remote`, mesmo sem a chave no nome, desde que o repo escolhido seja o guardado e o remoto a tenha. É a regra da branch do PR (critério 30 da `20-start-subtask`), sem mudança.
- As recusas da chave são as de hoje, com as mesmas frases: a própria Story, a chave que já está nesta Story ou em outra, a que é uma Story, a que está em "Other folders".
- A entrada pela chave e pelo endereço de um PR não mudam.

### A caixa do nome do Start

- No Start, o usuário chega a uma branch que existe no remoto do repo escolhido, tenha ela a chave no nome ou não.
- Nenhum texto do Start deixa o usuário sem saída: o que diz que a branch já existe no remoto diz também como começar nela.
- O worktree que nasce numa branch escolhida assim é igual ao de uma branch com a chave: dentro da pasta da Sub-task, numa pasta com o nome do repo, rastreando a própria branch no remoto, sem diferença de commits.
- Vale num clone de uma branch só, como já vale para a branch com a chave.
- Em clone raso, a branch existente continua sem poder ser escolhida, com o motivo `shallow clone`, como na feature 20.
- Quando a procura no remoto falhou, nada muda: a caixa segue criando uma branch nova, com o aviso `no access: cannot check the remote`.
- Criar uma branch nova continua com o mesmo número de passos de hoje.
- A forma (a própria caixa do nome, ou um item no passo da branch) é do planejamento. A recomendação está em "Em aberto".

## Critérios de aceitação

Os da caixa do nome do Start estão escritos com a forma recomendada no item 1 de "Em aberto". Cada critério diz onde é verificado.

### A branch no `Add existing Sub-task…`

- [ ] A caixa tem o texto de ajuda `Sub-task key, pull request URL or branch`. O texto que não é nenhum dos três é recusado embaixo com `Type an issue key, a pull request URL or a branch.`. (teste da camada fina)
- [ ] Na Story 300, colar `https://github.example/acme/billing-api/tree/ACME-302-export-totals` cria a pasta `ACME-302`, guarda `{ "repo": "billing-api", "branch": "ACME-302-export-totals" }` para `ACME-302`, e a linha `302 billing-api`, com `no worktree`, aparece selecionada. (teste da camada fina, com o sandbox)
- [ ] Nesse caminho a extensão não chama o `gh` nem o `git`: com um `gh` que falha sempre, o resultado é o mesmo. (teste do adaptador, com um `gh` falso)
- [ ] Por tabela, o que sai do endereço: `/acme/billing-api/tree/export-totals` dá o repo `billing-api` e a branch `export-totals`; `/acme/billing-api/tree/feature/acme-302-export` dá a branch `feature/acme-302-export` e a chave `ACME-302`; uma barra no fim, `?` ou `#` com qualquer coisa depois ficam de fora; `/acme/billing-api/tree/`, sem branch, não vale. (teste do núcleo, por tabela)
- [ ] Com `https://github.example/acme/billing-api/tree/export-totals`, sem chave no nome, abre a segunda caixa, com o mesmo título e o texto de ajuda `No issue key in branch export-totals. Type the Sub-task key.`. Ela recusa o que não é chave e a chave que não vale, com as frases de hoje. Esc não cria nada. (teste da camada fina)
- [ ] Digitar só `export-totals` abre um seletor com o título `Add existing Sub-task to 300`, o texto de ajuda `Pick the repo of export-totals` e os repos da lista de Reference em ordem alfabética, nenhum marcado. Escolhido `billing-api`, segue para a caixa da chave, e o que fica guardado é o mesmo do endereço. Esc no seletor não cria nada. (teste da camada fina)
- [ ] Um texto que é uma issue key (`ACME-302`) continua sendo lido como chave, e não como nome de branch. (teste do núcleo, por tabela)
- [ ] Um nome que o git não aceita como branch (com espaço, `..`, ou terminado em `.lock`) é recusado embaixo da caixa, com a frase do primeiro critério. (teste do núcleo, por tabela)
- [ ] A chave já ocupada é recusada com as frases de hoje: embaixo da caixa, quando a chave se lê do texto digitado ou da segunda caixa. (teste do núcleo, por tabela)
- [ ] No Start de `ACME-302`, escolhido `billing-api`, com `export-totals` criada antes no remoto, o passo da branch traz `export-totals`, com `on the remote`, em primeiro, e escolhê-la dá um worktree em que `git status -sb` diz `## export-totals...origin/export-totals`. (teste da camada fina e do adaptador, com o sandbox)
- [ ] A entrada guardada por uma branch não tem o campo `fork`. O arquivo e a versão dele são os de hoje. (teste do adaptador)

### A caixa do nome do Start

- [ ] Com uma branch `export-totals` criada antes no remoto de `billing-api`, e a Sub-task `ACME-303` registrada pela chave: na caixa do nome do Start, digitar `export-totals` mostra embaixo `Branch export-totals is on the remote. Press Enter to start on it.`, como informação e não como erro. (teste da camada fina)
- [ ] O Enter fecha a caixa, e o worktree nasce em `z-tickets/ACME-300/ACME-303/billing-api`, na branch `export-totals`: `git status -sb` ali dá `## export-totals...origin/export-totals`. Nenhuma branch nova é criada. (teste do adaptador, com o sandbox)
- [ ] O mesmo num clone de uma branch só. (teste do adaptador, com o sandbox)
- [ ] Em clone raso, o mesmo nome é recusado embaixo da caixa com o motivo `shallow clone`, e o Enter não fecha. (teste do núcleo, por tabela; e da camada fina)
- [ ] Um nome que não existe no remoto cria a branch nova, como hoje. Um nome vazio continua recusado com `Enter a branch name.`. (teste do núcleo, por tabela)
- [ ] Quando a procura no remoto falhou, a caixa não consulta o remoto e cria a branch nova com o nome digitado, como hoje. (teste da camada fina)
- [ ] Se o Start na branch existente falha, aparece `Start failed in billing-api (303). {primeira linha do erro}`, com `Show output`, e a pasta da Sub-task fica como estava. (teste do adaptador, com um `git` falso)

### O simulador e os documentos

- [ ] O simulador tem um cenário com o seletor de repo do `Add existing Sub-task…` e outro com a caixa do nome e a mensagem de informação. (captura do simulador)
- [ ] `docs/features/19-add-existing-subtask.md` e `docs/features/20-start-subtask.md` (com a nota desta feature), o C12 do `DESIGN.md`, o `GLOSSARY.md` ("PR branch"), `docs/reference/file-formats.md` (`pr-branches.json`) e os roteiros `docs/validation/19-add-existing-subtask.md` e `20-start-subtask.md` dizem os textos novos e ganham os passos da branch. (revisão do documento)
- [ ] `pnpm test`, `pnpm lint` e `pnpm shot` passam. (verificação do GitHub)

## Decisões já tomadas

- O achado entra numa feature própria, a pedido do dono em 2026-12-16, como foi com a 07, a 08, a 13 e a 24.
- **O `Add existing Sub-task…` aceita a branch** (decisão do dono, 2026-12-16): de preferência pelo endereço dela, que já diz o repo; só com o nome, a extensão pergunta o repo.
- O endereço da branch não é lido do site. O repo e a branch saem do texto colado, como o repo do PR já sai do endereço (`19-add-existing-subtask`).
- A branch existente é procurada no remoto, e não no que o clone conhece (feature 20).
- Em clone raso a branch existente não se escolhe (feature 20). Completar o clone é da `17-unshallow`.
- Start não pede confirmação modal: os passos já são a confirmação (feature 20).
- A extensão não escreve no remoto, nem ao registrar nem no Start.

## Testing Decisions

- **O que sai do texto colado (núcleo, por tabela):** chave, endereço de PR, endereço de branch com e sem barra no nome, só o nome, e o que não vale.
- **A regra da caixa do nome do Start (núcleo, por tabela):** nome vazio, nome novo, nome que existe no remoto, o mesmo em clone raso, e procura que falhou.
- **O worktree (adaptador, com o sandbox):** a branch sem a chave criada no remoto antes, num clone comum e num clone de uma branch só, pelos dois caminhos.
- **Não se testa:** o desenho do seletor e da mensagem de informação, que são do VS Code.
- **Só o dono testa à mão:** num Codespace, colar o endereço de uma branch de trabalho num repo que o token do ambiente não enxerga, e dar Start nela.

## Em aberto (para o grill)

1. **A forma da caixa do nome do Start.** Duas saídas:
   - **A caixa do nome aceita a branch do remoto.** O nome que existe no remoto deixa de ser erro: a mensagem vira informação e o Enter começa nela. É o que o dono tentou, não acrescenta passo a quem cria branch nova, e não muda o critério 12 da feature 20. **Recomendada.**
   - **Um item `Pick another branch…` no passo da branch**, que abre a lista de todas as branches do remoto, com filtro ao digitar. É mais visível, mas o passo da branch passa a aparecer sempre, e criar uma branch nova ganha um Enter.
2. **O texto de ajuda da caixa do nome.** Hoje é `Name the new branch, made from origin/main`. Com a caixa aceitando uma branch existente, o texto fica incompleto. Recomendação: `Name the new branch, made from origin/main, or type a branch of the remote`.
3. **O nome que já existe no clone.** Hoje é recusado com `Branch {nome} already exists.`. Uma branch local que não está aberta em nenhum worktree podia ser usada. Recomendação: fora desta feature, para não misturar com a branch em que a Reference está, que é do Adopt (`31-adopt-reference`).
4. **A default e a branch em que a Reference está.** O git recusa um segundo worktree na mesma branch. Recomendação: recusar embaixo da caixa, com o motivo, sem chamar o git, nos dois caminhos.
5. **Guardar a branch ou o PR de uma Sub-task que já existe.** O `Add existing Sub-task…` recusa a chave que já está na Story, então quem registrou pela chave não consegue guardar depois o repo e a branch. Recomendação: fora desta feature, porque a caixa do nome do Start já atende essa Sub-task.
6. **O endereço com um caminho depois da branch.** Um endereço como `/tree/export-totals/src/app` tem a branch e uma pasta, e pelo texto não dá para saber onde a branch acaba. Recomendação: tudo o que vem depois de `/tree/` é a branch; se ela não existir no remoto, o Start não a oferece, e o usuário vê pela linha qual branch ficou guardada.
7. **Conferir no remoto ao registrar.** A entrada pelo endereço não fala com o remoto, como a do PR não confere o repo com a lista de Reference. Recomendação: não conferir; quem confere é o Start.
8. **Marcar um repo no seletor.** Com só o nome, o seletor podia vir com o repo do plano marcado, ou procurar em qual remoto a branch existe. Recomendação: nenhum marcado, sem procura, para a caixa responder na hora.
9. **Os textos:** `Sub-task key, pull request URL or branch`, `Type an issue key, a pull request URL or a branch.`, `Pick the repo of export-totals` e `No issue key in branch export-totals. Type the Sub-task key.`.
10. **O nome "PR branch"** no `GLOSSARY.md` e o arquivo `pr-branches.json` passam a guardar também uma branch sem PR. Recomendação: manter o nome do arquivo, para não migrar o que já está gravado, e ajustar só a definição.

## Fora do escopo

- O acesso do token do ambiente aos outros repos (`33-own-github-login`).
- O Adopt (`31-adopt-reference`).
- Listar ou filtrar todas as branches do remoto, se a forma escolhida for a da caixa.
- Ler do site o que quer que seja a partir do endereço da branch.
- Trocar a branch de um worktree que já existe.
- Teste num VS Code de verdade.

## Depende de

- `19-add-existing-subtask`: a caixa, a segunda caixa da chave e o repo e a branch guardados.
- `20-start-subtask`: os passos do Start, a procura no remoto, a branch guardada em primeiro e a caixa do nome.
- `03-reference`: a lista de Reference, de onde sai o seletor de repo.
- `17-unshallow`: o que fazer com o clone raso.
