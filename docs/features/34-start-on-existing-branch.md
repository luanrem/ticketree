# 34: Start on an existing branch

## O que é

O Start passa a alcançar qualquer branch que já existe no remoto, e não só as que têm a chave da Sub-task no nome.

Hoje o Start oferece uma branch existente em dois casos: quando o nome dela contém a chave, ou quando a Sub-task foi registrada pelo endereço de um PR (`19-add-existing-subtask`). Uma Sub-task registrada pela chave, cuja branch tem outro nome, fica sem caminho: o passo da branch não a lista, e a caixa do nome recusa o nome dela porque ele já existe no remoto.

Depois desta feature, quem sabe o nome da branch chega nela pelo Start, sem sair do editor e sem comando de git.

### O que foi visto

Fatos de 2026-12-16, no primeiro uso do dono num Codespace de trabalho, com o pacote de teste da `main` no commit `3a784ad`. Cada fato diz de onde vem: da captura de tela que o dono mandou, do relato dele, ou da leitura dos documentos.

- **Relato do dono.** O `Add existing Sub-task…` com o endereço de um PR falhou. A linha do erro foi `GraphQL: Could not resolve to a Repository with the name '{dono}/{repo}'. (repository)`: o token do ambiente não enxerga o repo do PR. Isso é da `33-own-github-login`, e não desta feature.
- **Relato do dono.** Sem o PR, ele registrou a Sub-task pela chave e clicou em Start. A branch da Sub-task já existia no remoto, com um nome sem a chave.
- **Captura de tela.** A caixa com o título `Start {número}`, o nome da branch digitado e, embaixo, em vermelho, `Branch {nome} already exists on the remote.`. O Enter não fecha a caixa.
- **Leitura dos documentos.** É o que a `20-start-subtask` manda: sem branch com a chave no remoto, o passo da branch fecha e a caixa do nome abre direto (critério 12), e a caixa recusa um nome que já existe no remoto (critério 17). A branch sem a chave só vem no passo da branch quando há repo e branch guardados de um PR (critério 30).
- **Leitura dos documentos.** A caixa do `Add existing Sub-task…` aceita uma chave ou o endereço de um PR. Uma branch que ainda não tem PR só entra pela chave, e o Start só a acha se o nome dela tiver a chave. O dono perguntou, no mesmo dia, se esse caso tinha sido pensado: a `19-add-existing-subtask` e a `20-start-subtask` não falam dele.
- **Leitura dos documentos.** Registrar o PR depois também não resolve: o `Add existing Sub-task…` recusa uma chave que já está na Story (`ACME-101 is already in this Story.`).

A saída que sobra é criar o worktree pelo git, dentro da pasta da Sub-task, fora da extensão. A árvore lê esse worktree, mas o Start promete que o usuário não digita caminho nem comando de git.

## Como deve ser

- No Start, o usuário chega a uma branch que existe no remoto do repo escolhido, tenha ela a chave no nome ou não.
- Nenhum texto do Start deixa o usuário sem saída: o que diz que a branch já existe no remoto diz também como começar nela.
- O worktree que nasce numa branch escolhida assim é igual ao de uma branch com a chave: dentro da pasta da Sub-task, numa pasta com o nome do repo, rastreando a própria branch no remoto, sem diferença de commits.
- Vale num clone de uma branch só, como já vale para a branch com a chave.
- Em clone raso, a branch existente continua sem poder ser escolhida, com o motivo `shallow clone`, como na feature 20.
- Quando a procura no remoto falhou, nada muda: a caixa segue criando uma branch nova, com o aviso `no access: cannot check the remote`.
- Criar uma branch nova continua com o mesmo número de passos de hoje.
- A forma (um item no passo da branch, ou a própria caixa do nome) é do planejamento. A recomendação está em "Em aberto".

## Critérios de aceitação

Escritos com a forma recomendada no item 1 de "Em aberto". Cada critério diz onde é verificado.

- [ ] Com uma branch `export-totals` criada antes no remoto de `billing-api`, e a Sub-task `ACME-302` registrada pela chave: na caixa do nome do Start, digitar `export-totals` mostra embaixo `Branch export-totals is on the remote. Press Enter to start on it.`, como informação e não como erro. (teste da camada fina)
- [ ] O Enter fecha a caixa, e o worktree nasce em `z-tickets/ACME-300/ACME-302/billing-api`, na branch `export-totals`: `git status -sb` ali dá `## export-totals...origin/export-totals`. Nenhuma branch nova é criada. (teste do adaptador, com o sandbox)
- [ ] O mesmo num clone de uma branch só. (teste do adaptador, com o sandbox)
- [ ] Em clone raso, o mesmo nome é recusado embaixo da caixa com o motivo `shallow clone`, e o Enter não fecha. (teste do núcleo, por tabela; e da camada fina)
- [ ] Um nome que não existe no remoto cria a branch nova, como hoje. Um nome vazio continua recusado com `Enter a branch name.`. (teste do núcleo, por tabela)
- [ ] Quando a procura no remoto falhou, a caixa não consulta o remoto e cria a branch nova com o nome digitado, como hoje. (teste da camada fina)
- [ ] Se o Start na branch existente falha, aparece `Start failed in billing-api (302). {primeira linha do erro}`, com `Show output`, e a pasta da Sub-task fica como estava. (teste do adaptador, com um `git` falso)
- [ ] O simulador tem um cenário com a caixa do nome e a mensagem de informação. (captura do simulador)
- [ ] `docs/features/20-start-subtask.md` (critério 17 e a nota desta feature), o C12 do `DESIGN.md` e `docs/validation/20-start-subtask.md` dizem o texto novo e ganham os passos da branch sem a chave. (revisão do documento)
- [ ] `pnpm test`, `pnpm lint` e `pnpm shot` passam. (verificação do GitHub)

## Decisões já tomadas

- O achado entra numa feature própria, a pedido do dono em 2026-12-16, como foi com a 07, a 08, a 13 e a 24.
- A branch existente é procurada no remoto, e não no que o clone conhece (feature 20).
- Em clone raso a branch existente não se escolhe (feature 20). Completar o clone é da `17-unshallow`.
- Start não pede confirmação modal: os passos já são a confirmação (feature 20).
- A extensão não escreve no remoto no Start.

## Testing Decisions

- **A regra da caixa (núcleo, por tabela):** nome vazio, nome novo, nome que existe no remoto, o mesmo em clone raso, e procura que falhou.
- **O worktree (adaptador, com o sandbox):** a branch sem a chave criada no remoto antes, num clone comum e num clone de uma branch só.
- **Não se testa:** o desenho da mensagem de informação, que é do VS Code.
- **Só o dono testa à mão:** num Codespace, o Start numa branch de trabalho que não tem a chave no nome.

## Em aberto (para o grill)

1. **A forma.** Duas saídas:
   - **A caixa do nome aceita a branch do remoto.** O nome que existe no remoto deixa de ser erro: a mensagem vira informação e o Enter começa nela. É o que o dono tentou, não acrescenta passo a quem cria branch nova, e não muda o critério 12 da feature 20. **Recomendada.**
   - **Um item `Pick another branch…` no passo da branch**, que abre a lista de todas as branches do remoto, com filtro ao digitar. É mais visível, mas o passo da branch passa a aparecer sempre, e criar uma branch nova ganha um Enter.
2. **O texto de ajuda da caixa.** Hoje é `Name the new branch, made from origin/main`. Com a caixa aceitando uma branch existente, o texto fica incompleto. Recomendação: `Name the new branch, made from origin/main, or type a branch of the remote`.
3. **O nome que já existe no clone.** Hoje é recusado com `Branch {nome} already exists.`. Uma branch local que não está aberta em nenhum worktree podia ser usada. Recomendação: fora desta feature, para não misturar com a branch em que a Reference está, que é do Adopt (`31-adopt-reference`).
4. **A default e a branch em que a Reference está.** O git recusa um segundo worktree na mesma branch. Recomendação: recusar embaixo da caixa, com o motivo, sem chamar o git.
5. **Guardar o PR de uma Sub-task que já existe.** O `Add existing Sub-task…` recusa a chave que já está na Story, então quem registrou pela chave não consegue guardar depois o repo e a branch do PR. Recomendação: outra feature, depois da `33-own-github-login`, porque sem acesso a leitura do PR falha do mesmo jeito.
6. **Nome de branch na caixa do `Add existing Sub-task…`.** Para quem tem a branch e ainda não tem o PR, a caixa podia aceitar também o nome da branch. Mas o nome não diz o repo, que o endereço do PR diz: a caixa teria de abrir o seletor de repo, que já é o primeiro passo do Start. Recomendação: não aceitar a branch ali. Com esta feature o caminho fica registrar pela chave e, no Start, escolher o repo e digitar a branch. O texto de ajuda da caixa pode apontar esse caminho.

## Fora do escopo

- O acesso do token do ambiente aos outros repos (`33-own-github-login`).
- O Adopt (`31-adopt-reference`).
- Listar ou filtrar todas as branches do remoto, se a forma escolhida for a da caixa.
- Trocar a branch de um worktree que já existe.
- Teste num VS Code de verdade.

## Depende de

- `20-start-subtask`: os passos do Start, a procura no remoto e a caixa do nome.
- `19-add-existing-subtask`: a branch do PR, que continua vindo em primeiro.
- `17-unshallow`: o que fazer com o clone raso.
