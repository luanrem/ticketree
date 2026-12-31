# 19: Add existing Sub-task

## O que é

Depois de criar as Sub-tasks no rastreador à mão, você registra cada uma na Story dela, pelo botão `+` da linha da Story: digita a chave, ou cola o endereço de um PR que já existe. A Sub-task aparece na árvore com `no worktree`, selecionada, pronta para o Start. Vinda de um PR, o repo e a branch ficam guardados, e a linha já mostra o repo.

## Como deve ser

- A linha `story` tem o botão `add`, com o tooltip `Add existing Sub-task…`, depois do `sync` "Sync this Story" (C4). O comando fica fora da paleta (C3).
- O botão abre uma caixa de texto (C12) com o título `Add existing Sub-task to 300` e o texto de ajuda `Sub-task key or pull request URL`, vazia, sem placeholder e sem mensagem. Vazia, ou só espaços, o Enter fecha sem criar nada, como o Esc.
- A caixa aceita uma issue key ou o endereço de um PR. A chave é lida sem os espaços das pontas e em maiúsculas (` acme-302 ` é `ACME-302`), e vale a de outro projeto do Jira (`OPS-302` numa Story `ACME-300`). O endereço é `http://` ou `https://`, de qualquer site, `/{dono}/{repo}/pull/{número}`, e depois do número nada, ou `/`, `?` ou `#` com qualquer coisa (`/files`, `#issuecomment-12`, `?w=1`). O endereço guardado e mostrado tem o começo em minúsculas e não tem o pedaço depois do número: `HTTPS://github.example/acme/web-app/pull/58/files` vira `https://github.example/acme/web-app/pull/58`.
- O que não vale no texto digitado é recusado embaixo da caixa, enquanto se digita, e a caixa continua aberta: `Type an issue key or a pull request URL.` para o que não é chave nem endereço; e, na ordem, `ACME-100 is the Story itself.`, `ACME-101 is already in this Story.`, `ACME-201 is already in Story 200.`, `ACME-200 is a Story.`, `OPS-7 already exists in Other folders.` e `ACME-302 already has a folder in this Story.` (uma pasta na Story cujo issue file diz outro pai). A chave igual conta sem olhar maiúsculas.
- Com uma chave, a extensão cria a pasta vazia da Sub-task dentro da pasta da Story. A Story abre, e a linha nova (`302`, `no worktree`, ícone apagado) aparece selecionada e com o foco. Nenhum aviso de sucesso.
- Com o endereço de um PR, a barra de progresso da view `Stories` corre enquanto o `gh` lê o PR. A chave sai da primeira chave do nome da branch, ou, sem ela, da primeira do título, gravada em maiúsculas; sem nenhuma, uma segunda caixa, com o mesmo título, pede a chave: `No issue key in pull request #58. Type the Sub-task key.`
- O repo é o nome no endereço do PR, e a branch é a que o `gh` dá. Os dois ficam na state folder, em `pr-branches.json`, por chave inteira da Sub-task, e a extensão cria a pasta. A linha mostra o repo guardado: `201 web-app`, mesmo quando o plano diz outro repo.
- Um PR mesclado ou fechado, de fork, ou de um repo fora da lista de Reference é aceito do mesmo jeito.
- O que só se sabe depois de ler o PR (a chave dele já ocupada) é recusado num aviso de erro sem botão, com as mesmas frases da caixa. Nada é criado.
- Qualquer falha na leitura do PR (sem acesso, `gh` não instalado, mais de 30 segundos, PR que não existe, resposta que a extensão não entende) dá o aviso `Cannot read that pull request: no access.`, com `Show output`, e nada é criado.
- As falhas de gravação dão aviso de erro e nada fica pela metade: `Could not create the folder of ACME-302.`, `Could not save the repo and branch of ACME-201.` e `Could not read the saved repos and branches.`, todos com `Show output` (C11). Com o arquivo guardado estragado, só a entrada pelo PR para; a pela chave funciona, e a extensão nunca apaga nem reescreve o arquivo.
- O plano não nasce aqui. Ele aparece quando o usuário roda a skill de tickets numa sessão da Story.
- A extensão não escreve no rastreador nem no PR. Só lê.
- Cancelar a caixa não cria nada.

## Critérios de aceitação

Tudo aqui, menos o cenário, é peça nativa do VS Code e não se verifica por captura. Cada critério é verificado pelo teste que diz, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. Nada roda num VS Code de verdade (decisão do dono).

### O botão e a caixa

- [x] A linha da Story 300 tem o botão de ícone `add` com o tooltip `Add existing Sub-task…`, depois do `sync` "Sync this Story". O comando fica fora da paleta de comandos. (teste da camada fina)
- [x] O botão abre uma caixa com o título `Add existing Sub-task to 300` e o texto de ajuda `Sub-task key or pull request URL`, vazia e sem placeholder. (teste da camada fina)
- [x] A caixa abre sem mensagem de erro. Enter com ela vazia, ou só com espaços, fecha como Esc. (teste da camada fina)
- [x] Esc na caixa, e Enter com ela vazia, deixam a Stories folder e a state folder como estavam. (teste da camada fina)

### Pela chave

- [x] Com `ACME-302` digitado na Story 300, passa a existir a pasta `ACME-302` dentro da pasta de `ACME-300`, sem nenhum arquivo dentro. (teste do adaptador, com o sandbox)
- [x] Depois disso, a Story 300 tem duas linhas `subtask`, na ordem 301, 302. A nova tem o rótulo `302`, a descrição `no worktree` e o ícone `repo` na cor `disabledForeground`. A Story fica aberta e a linha 302 fica selecionada. Nenhum aviso aparece. (teste da camada fina)
- [x] ` acme-302 ` cria a pasta `ACME-302`. (teste do núcleo, por tabela; e da camada fina para a pasta)
- [x] `OPS-302` na Story 300 é aceito e cria a pasta `OPS-302`. (teste do núcleo)

### As recusas embaixo da caixa

Cada recusa aparece embaixo da caixa, enquanto se digita. A caixa continua aberta, o Enter não aceita e nada é criado.

- [x] Um texto que não é chave nem endereço de PR mostra `Type an issue key or a pull request URL.` (teste do núcleo, por tabela)
- [x] `ACME-101` na Story 100 mostra `ACME-101 is already in this Story.`; `ACME-201` na Story 100 mostra `ACME-201 is already in Story 200.`; `ACME-100` na Story 100 mostra `ACME-100 is the Story itself.` (teste da camada fina)
- [x] `ACME-200` na Story 100 mostra `ACME-200 is a Story.`; `OPS-7` na Story 100 mostra `OPS-7 already exists in Other folders.`; `ACME-302` na Story 300, com uma pasta `ACME-302` lá dentro cujo issue file diz outro pai, mostra `ACME-302 already has a folder in this Story.` (teste do núcleo e da camada fina)

### O repo da linha

- [x] Uma Sub-task sem worktree com o repo e a branch guardados mostra o repo guardado no rótulo: `201 web-app`. Mostra esse repo mesmo quando o primeiro plan ticket diz outro (`shared-types`). Com worktree, vale o nome da pasta do worktree, como antes. (teste do núcleo)
- [x] A entrada guardada continua no arquivo depois que a pasta da Sub-task some, e volta a valer se a pasta voltar, pela chave ou pelo PR. (teste do núcleo)
- [x] Arquivo guardado ilegível (JSON inválido, versão desconhecida, campo de tipo errado, repo ou branch em branco, vazio ou só com espaços): o aviso de erro `Could not read the saved repos and branches.`, com o botão `Show output`, uma vez por leitura da árvore enquanto a falha durar. O canal recebe `{caminho do arquivo}: {primeira linha do erro}`. As linhas mostram o repo como se o arquivo não existisse. A extensão nunca apaga nem reescreve o arquivo. Arquivo ausente não dá aviso. (teste do núcleo e da camada fina)

### Pelo PR

- [x] A caixa aceita `https://github.example/acme/web-app/pull/58` e o mesmo endereço com `/files`, `#issuecomment-12` ou `?w=1` depois do número. Aceita também com espaços em volta, com `http://` e com o começo em maiúsculas (`HTTPS://`). Recusa como o critério do texto inválido o endereço sem número de PR (`.../pull/`), o de outra página (`.../issues/58`) e o endereço sem `http://` nem `https://`. (teste do núcleo, por tabela)
- [x] Numa Story 200 sem a Sub-task 201, colar o endereço do PR #58 gravado em `fixtures/gh` cria a pasta `ACME-201`. A linha tem o rótulo `201 web-app` e a descrição `no worktree`, e fica selecionada dentro da Story aberta. (teste da camada fina, com a saída gravada do `gh`)
- [x] Depois do critério anterior, a state folder guarda para `ACME-201` o repo `web-app` e a branch `ACME-201-invoice-filters`. Os dois continuam lá depois de reler a state folder do zero. (teste do núcleo)
- [x] A leitura do PR usa só a saída gravada: o teste passa sem rede e sem credencial. (teste do núcleo, com o port do `gh` imitado)
- [x] Enquanto o PR é lido, a barra de progresso da view Stories está ligada. Ela desliga quando a leitura termina, dê certo ou não. (teste da camada fina)
- [x] A chave sai da primeira chave do nome da branch (`acme-201-invoice-filters` dá `ACME-201`). Sem chave na branch, sai da primeira chave do título. As duas são lidas sem contar maiúsculas e gravadas em maiúsculas. (teste do núcleo, por tabela, com os PRs gravados)
- [x] Sem chave na branch nem no título (branch `fix-totals`, título `Fix totals`), abre uma segunda caixa com o título `Add existing Sub-task to 200` e o texto de ajuda `No issue key in pull request #58. Type the Sub-task key.` Ela recusa embaixo, com `Enter an issue key, like ACME-123.`, o que não é chave, e com as frases das recusas da primeira caixa a chave que não vale. Esc nela não cria nada e não mexe na state folder. (teste da camada fina)
- [x] O que só se sabe depois de ler o PR é recusado num aviso de erro, sem botão: o PR #58 colado na Story 100 dá `ACME-201 is already in Story 200.`, e na Story 200 com a 201 dá `ACME-201 is already in this Story.` (valem também as frases de Story, Other folders e pasta escondida). Nada é criado e o arquivo guardado não muda. (teste da camada fina)
- [x] Um PR mesclado ou fechado, um PR de fork e um PR de um repo que não está na lista de Reference são aceitos. O de `payments-api` mostra `201 payments-api`. O de fork guarda a branch com o nome que o PR dá e a marca `"fork": true`, que o Start lê para não oferecer a branch em primeiro (correção SOF-456, ao fim deste documento). (teste do núcleo)
- [x] Quando a leitura do PR falha (sem acesso, `gh` não instalado, mais de 30 segundos, PR que não existe, resposta que a extensão não entende), aparece o aviso de erro `Cannot read that pull request: no access.`, com o botão `Show output`. O canal recebe `{endereço do PR}: {primeira linha do erro}`, limpa de segredo, como `https://github.example/acme/web-app/pull/999: HTTP 404: Not Found`. O `{endereço do PR}` é o colado com o começo em minúsculas e sem o pedaço depois do número. Nenhuma pasta é criada. (teste da camada fina, com o port do `gh` imitado)
- [x] Com o arquivo guardado ilegível, a entrada pelo PR mostra o aviso de leitura (`Could not read the saved repos and branches.`), não pergunta nada ao `gh` e não cria nada. A entrada pela chave funciona. (teste da camada fina)
- [x] Nenhum caminho desta feature chama uma operação de escrita do `gh`. (teste do núcleo, com o port imitado registrando as chamadas)

### As falhas de gravação

- [x] Quando a pasta não se cria (sem permissão, disco cheio, a pasta da Story que sumiu), aparece `Could not create the folder of ACME-302.`, com o botão `Show output`, e o canal recebe `{caminho da pasta}: {primeira linha do erro}`. A árvore fica como estava. (teste do núcleo, com o disco imitado que falha; e da camada fina para o aviso)
- [x] Quando o repo e a branch não se gravam, aparece `Could not save the repo and branch of ACME-201.`, com o botão `Show output`, e o canal recebe `{caminho do arquivo}: {primeira linha do erro}`. A pasta não é criada. (teste do núcleo)
- [x] Quando o repo e a branch se gravam e a pasta não se cria, sai o aviso `Could not create the folder of …`, e a entrada nova é tirada do arquivo, que volta a ter só o que tinha. Se tirar também falhar, o canal recebe mais uma linha `{caminho do arquivo}: {primeira linha do erro}`. (teste do núcleo)

### O adaptador e os documentos

- [x] O adaptador do `gh` lê um PR com `gh pr view {endereço} --json number,title,headRefName,isCrossRepository`, por `execFile`, sem shell, com `GH_PROMPT_DISABLED=1`, limite de 30 segundos e os mesmos textos de falha da leitura da lista. A saída boa vai para uma função de leitura do núcleo. (teste do adaptador, com o `gh` de mentira, `fakeGh`)
- [x] O simulador tem o cenário `add-subtask-from-pr`, e a captura mostra a linha `201 web-app` com `no worktree` dentro da Story 200. (captura do simulador e teste do cenário)
- [x] `DESIGN.md` (C2, C3, C4, C11 e C12), `GLOSSARY.md`, `docs/reference/file-formats.md`, `docs/reference/git-commands.md`, `docs/reference/manual-checks.md`, `fixtures/README.md`, `fixtures/gh/README.md`, o ADR 0009 e `docs/validation/` dizem o que o código faz. O roteiro do dono é `docs/validation/19-add-existing-subtask.md`, com a linha na tabela de `docs/validation/README.md`. (conferido na revisão e no fechamento)
- [x] `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm build` passam. (verificação do GitHub)

## Decisões já tomadas

- As Sub-tasks são criadas no rastreador à mão, pelo usuário. A extensão só registra o que já existe: por isso o nome é "Add existing Sub-task…".
- A entrada aceita o endereço de um PR que já existe. O usuário pediu para entrar num trabalho em andamento sem redigitar repo e branch.
- A extensão não escreve no rastreador (ADR 0006), nem no PR.
- A pasta da Sub-task fica dentro da pasta da Story (ADR 0001). Ela é o que o usuário pediu, não um quinto lugar de dados da extensão (emenda da feature 19 ao ADR 0009, citada na regra 20 do `CODING_STANDARDS.md`).
- O PR é lido pelo `gh`, com o token do ambiente. Onde ele não alcança, vale `no access` (ADR 0008).
- O repo e a branch vindos do PR ficam na state folder, em `pr-branches.json`, um dos lugares em que a extensão grava (ADR 0009).

## Testing Decisions

- Um bom teste olha só o comportamento de fora: a frase devolvida, a pasta no disco, o texto do arquivo, as linhas que a imitação mostra, o aviso, a barra. Nunca a forma de uma estrutura interna.
- **Núcleo, por tabela:** a entrada da caixa; a chave do PR; as recusas; o arquivo guardado (ler do zero, entrada que fica); o repo da linha; a ordem do registro, com o disco e o `gh` imitados, falhando onde cada critério pede. No molde de `doc-links.test.ts`, `gh-pr-list.test.ts` e `stories.test.ts`.
- **Adaptador:** a pasta vazia criada no sandbox, e a recusa quando ela já existe; o `gh pr view` com o `gh` de mentira (`fakeGh`), para a saída boa, a falha, o `gh` que não está instalado e o limite de tempo. No molde de `src/node/gh.test.ts` e dos testes de `disk.ts`.
- **Camada fina, com a imitação do `vscode`:** o botão e a caixa, as respostas roteirizadas das duas caixas, a barra, os avisos, a seleção da linha nova (`TreeView.reveal`, que pede `getParent`).
- **Simulador:** o cenário `add-subtask-from-pr`, com teste. O simulador não desenha caixa: a captura mostra a árvore depois do registro.
- **Não se testa:** se a chave digitada é mesmo filha daquela Story no rastreador.
- **Só o dono confere à mão (`docs/reference/manual-checks.md` e `docs/validation/19-add-existing-subtask.md`):** a caixa de verdade, com as mensagens embaixo enquanto digita; colar o endereço de um PR real de um repo que o token alcança, e o de um que ele não alcança; conferir que o `gh pr view {endereço} --json number,title,headRefName,isCrossRepository` dá os quatro campos como a saída gravada `fixtures/gh/pr-view-58.json`, com `isCrossRepository` `false` num PR do próprio repo e `true` num de fork. O comando está como "não conferido" em `docs/reference/git-commands.md`. Nada roda num VS Code de verdade; o dono decidiu não acrescentar um teste lá.

## Decisões do planejamento

O planejamento (SOF-388) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-12, num cartão só.

1. **A chave do PR:** a primeira chave do nome da branch; sem ela, a primeira do título; sem nenhuma, uma segunda caixa `No issue key in pull request #58. Type the Sub-task key.` Esc nela não cria nada.
2. **PR de um repo fora da lista de Reference:** aceito. A extensão guarda o repo assim mesmo, e a linha mostra `201 payments-api`. (O documento recomendava recusar; o dono escolheu aceitar.)
3. **Como reconhece o repo:** pelo nome. O repo é o nome no endereço do PR.
4. **PR mesclado ou fechado:** aceito, em qualquer estado.
5. **PR de fork:** aceito, com o repo do PR e o nome da branch, mesmo que ela não esteja no seu remoto.
6. **Endereços:** qualquer site, `https://{site}/{dono}/{repo}/pull/{número}`, ignorando o que vem depois do número. Quem decide se o site é GitHub é o `gh`.
7. **Minúsculas e espaços:** aceitos, gravados em maiúsculas. Vale para a chave da branch.
8. **Sub-task de outro projeto do Jira:** aceita.
9. **Chave que já é Story, que está em "Other folders" ou que tem pasta escondida na Story:** recusada, com `ACME-200 is a Story.`, `OPS-7 already exists in Other folders.` e `ACME-302 already has a folder in this Story.`
10. **PR de uma Sub-task que já está na Story:** recusado, como o documento dizia.
11. **Recusa do que se digita:** embaixo da caixa, enquanto se digita, com a caixa aberta.
12. **Recusa que só se sabe depois de ler o PR:** aviso de erro, sem botão.
13. **Falhas do `gh`:** todas dão o mesmo aviso, `Cannot read that pull request: no access.`, com o botão `Show output` e o detalhe no canal.
14. **Enquanto lê:** a barra de progresso no topo da view Stories.
15. **Depois de criar:** abre a Story e seleciona a linha nova, sem aviso.
16. **Repo do PR e repo do plano:** a linha mostra o do PR.
17. **Falhas de gravação:** aviso de erro e nada pela metade, com `Could not create the folder of ACME-302.`, `Could not save the repo and branch of ACME-201.` e `Could not read the saved repos and branches.`, e o botão `Show output`. Com o arquivo estragado, só a entrada pelo PR para. A extensão nunca apaga nem reescreve o arquivo estragado.
18. **Técnico:** `gh pr view {endereço}`, só leitura, marcado como não conferido; uma saída gravada nova do PR #58; o arquivo novo na state folder por chave inteira, com a entrada que fica quando a pasta some; criar pasta vazia é operação nova do disco, dividida com a feature 18.
19. **Onde testar:** como o documento diz. Os dois casos reais vão para a lista de verificações manuais. Nada dentro de um VS Code de verdade.

Decisões técnicas da spec, decorrentes das respostas:

- **Caixa vazia:** abre sem erro, e Enter vazio fecha como Esc. É a decisão do dono para a caixa da feature 18, aplicada aqui para as duas caixas de "+" se comportarem igual.
- **Segunda caixa:** o mesmo título da primeira. Ela recusa o que não é chave com a frase que o C12 já trazia, `Enter an issue key, like ACME-123.`, e a chave que não vale com as mesmas frases da primeira, embaixo da caixa, porque é texto digitado.
- **Título do PR:** lido pela mesma regra da branch (sem contar maiúsculas, primeira chave), para uma regra só.
- **Ordem da gravação:** a entrada primeiro, a pasta depois. Para cumprir "nada pela metade", a falha da pasta tira a entrada, e a entrada da mesma chave que ela trocou volta.
- **Nome do arquivo e formato:** `pr-branches.json`, com `version` e `subtasks`, no molde de `doc-links.json` (`docs/reference/file-formats.md`).
- **Aviso de leitura na árvore:** o arquivo ilegível dá o aviso a cada leitura da árvore, como as cores e os links do doc.
- **Onde o `gh` roda:** na Stories folder. Com o endereço inteiro o `gh` não depende do remoto da pasta.
- **Emenda ao ADR 0009:** criar a pasta vazia de uma Sub-task, a pedido do usuário, dentro da pasta da Story, não é um quinto lugar de dados da extensão. É o mesmo que o usuário faria no Explorer, e a pasta é dele. A emenda fica junto da emenda da feature 18, e a regra 20 do `CODING_STANDARDS.md` cita as duas.
- **O que veio da feature 18:** a leitura da chave digitada e a Story de uma Sub-task (`src/core/add-story.ts`), a operação do disco que cria uma pasta vazia e falha quando o nome já existe (aqui sem criar as pastas de cima: a pasta da Story que sumiu não é criada de novo), e a seleção da linha nova por `TreeView.reveal`, com o `getParent` do provedor da árvore.
- **A recusa da caixa:** a ordem é a própria Story, Sub-task desta Story, Sub-task de outra Story (a primeira na ordem da árvore), Story, "Other folders", pasta escondida na Story. O que está ocupado vem da última leitura da árvore e das pastas dentro da pasta da Story, listadas quando a caixa abre. A listagem que falha escreve uma linha no canal de saída, e a caixa abre assim mesmo.

### Correções do documento da feature

- O repo não é lido do PR: é o nome no endereço colado (decisão 3). Do PR, o `gh` dá o número, o título e a branch.
- A chave sai da branch, depois do título, e só então de uma segunda caixa (decisão 1); o documento só falava da branch.
- O PR de um repo fora da lista de Reference é aceito, e não recusado (decisão 2).
- Toda falha do `gh`, e não só a falta de acesso, dá o aviso `Cannot read that pull request: no access.` (decisão 13).
- As recusas cresceram: a chave de outra Story, a de "Other folders" e a de uma pasta escondida na Story também são recusadas (decisão 9).

## Notas

- **A branch (feature 34):** a caixa desta feature aceita hoje também uma branch, pelo endereço (`http(s)://{site}/{dono}/{repo}/tree/{branch}`) ou só pelo nome, com um seletor de repo e uma segunda caixa para a chave, e o texto de ajuda passou a `Sub-task key, pull request URL or branch`. O que esta feature diz da caixa vale com essa troca; a regra completa está em `docs/features/34-start-on-existing-branch.md` e no C12 do `DESIGN.md`, e o roteiro tem os passos na parte 8.
- **A chave na branch:** uma branch sem chave de verdade, mas com palavra, hífen e número (`fix-totals-2`), dá a chave `TOTALS-2`. Isso decorre das decisões 1, 7 e 8. A linha nova mostra a chave, e uma pasta errada se apaga à mão.
- **A entrada que fica:** um registro pela chave de uma Sub-task que já teve entrada guardada (registrada antes por PR, pasta apagada depois) volta a mostrar o repo guardado. A entrada fica de propósito (decisão 18).
- **O Start:** esta feature só guarda e mostra o repo e a branch. Propor os dois no Start é da feature 20 (`20-start-subtask`), que lê o repo e a branch do modelo da Sub-task.

## Correções da feature 19 (SOF-454)

Seis achados da entrega viraram a feature de correções SOF-454: SOF-441, SOF-443, SOF-440, SOF-442, SOF-445 e SOF-444. Spec e tickets estão nas issues SOF-454, SOF-455 (planejamento), SOF-462 (PR #199) e SOF-463 (PR #201). Sem cartão novo além das respostas do dono em SOF-455.

Do dono, em 2026-12-14:

1. **Repo em branco em `pr-branches.json` torna o arquivo inteiro ilegível** (SOF-441), com o aviso `Could not read the saved repos and branches.` e as linhas com o repo do plano, como qualquer outro campo de tipo errado. Um repo só com espaços conta como em branco, e a branch em branco segue a mesma regra. O detalhe no canal é `{caminho do arquivo}: the repo of ACME-102 is empty` (ou `the branch of ACME-102 is empty`). Ignorar só a entrada em branco e ler as outras ficou fora.
2. **O `{endereço do PR}` no canal continua com o começo em minúsculas** (SOF-443), como o código já fazia: `HTTPS://github.example/acme/web-app/pull/58/files` vira `https://github.example/acme/web-app/pull/58`. Os documentos passaram a dizer isso (a regra da caixa e o critério da leitura do PR que falha), e um teste do núcleo prende a linha do canal. Mostrar o endereço como foi colado ficou fora.
3. **As quatro cópias da checagem de objeto viram uma** (SOF-442), em `src/core/is-object.ts`. O `entries-plan.ts` ficou com uma quinta cópia, `isPlainObject`, que a segunda rodada trocou pelo `isObject` (SOF-487).
4. **Os testes novos ficam só no núcleo, por tabela.**

Do planejamento:

5. **"Em branco" é o vazio depois de tirar os espaços das pontas** (espaço, tab, quebra de linha). Um repo com espaços em volta de um nome (`" web-app "`) não está em branco e continua lido como está.
6. **A ordem das checagens de uma entrada:** repo que não é texto, repo em branco, branch que não é texto, branch em branco. A primeira que vale dá o detalhe.
7. **A checagem de objeto tem módulo próprio**, e não mora numa das quatro leituras, para a leitura de um arquivo do disco não importar a leitura do `gh`. Nenhum comportamento mudou.
8. **A linha "Caixa de texto" de `docs/reference/vscode-api.md` cita todas as caixas** (SOF-440): as duas do "Add existing Sub-task…" e a do nome da branch do Start, que faltava na mesma frase sem estar no achado.
9. **Disco vivo e constante do PR #58 nos testes** (SOF-445): a camada fina tem um disco vivo só, com a fábrica do disco como parâmetro, e o núcleo declara o PR #58 uma vez. Os dois comentários fora do lugar (SOF-444) voltaram para cima do que descrevem.
10. **Dois tickets:** SOF-462 (correções 1 a 4, mais os documentos) e SOF-463 (correções 5 e 6, só testes).

Mudou: o critério do arquivo guardado ilegível e a regra da caixa deste documento, o C11 do `DESIGN.md` ("Erro do repo e da branch guardados" e "Erro da leitura do PR do Add existing Sub-task"), `docs/reference/file-formats.md` (`pr-branches.json`) e `docs/reference/vscode-api.md`. Na tela muda só o caso raro do arquivo editado à mão com repo ou branch em branco: antes, a linha sem repo e nenhum aviso; agora, o aviso de leitura e a linha com o repo do plano. Sem cenário novo e sem `pnpm shot`: o simulador não desenha o arquivo editado à mão. O roteiro `docs/validation/19-add-existing-subtask.md` não muda: o passo 17 já cobre o arquivo ilegível, e o caso em branco é o mesmo aviso. Nenhum termo novo no glossário e nada novo em `docs/reference/manual-checks.md`.

## Correções vindas da feature 20 (SOF-461)

Um achado da entrega do Start, SOF-456, mexeu no que esta feature lê e guarda. Spec e tickets estão nas issues SOF-461, SOF-467 (planejamento) e SOF-473 (PR #205). A parte do Start está em `docs/features/20-start-subtask.md`.

1. **O PR de fork é guardado com a marca** (decisão do dono, SOF-467). O `gh pr view` passa a pedir também `isCrossRepository`, e a entrada de `pr-branches.json` de um PR de fork ganha `"fork": true`, também pela segunda caixa, a da chave. A entrada de um PR do próprio repo sai sem o campo, como antes, e a versão do arquivo continua `1`. A decisão 5 acima não muda: o PR de fork continua aceito, com o repo do endereço e a branch que o `gh` dá.
2. **O `fork` ausente ou de outro tipo na resposta do `gh` conta como PR do próprio repo,** sem falha (decisão do dono): o campo só muda o Start, e o registro funciona como antes com um `gh` que não o dê. Na leitura do arquivo, sem o campo ou com `false` a entrada não é de fork; um `fork` que não é `true` nem `false` torna o arquivo ilegível, com o aviso de sempre e o detalhe `the fork of {chave} is not true or false` no canal, checado depois do repo e da branch (decisão do planejamento). Um `"fork": false` escrito à mão sai sem o campo na próxima gravação.
3. **Os registros anteriores não mudam** (decisão do dono): sem a marca, continuam como PR do próprio repo. Quem quiser pode pôr `"fork": true` à mão.
4. **O `gh` de verdade** vai para a lista do que só o dono confere (decisão do dono): `manual-checks.md` e o passo 32 deste roteiro dizem para olhar `isCrossRepository`, `false` num PR do próprio repo e `true` num de fork, se houver um à mão. O comando segue como "não conferido".

Mudou: o critério do PR de fork e os dois do comando do `gh` deste documento, o C12 do `DESIGN.md` (a caixa do "Add existing Sub-task…") e o C11 ("Erro do repo e da branch guardados"), `GLOSSARY.md` ("PR branch" e "Gh port"), `docs/reference/file-formats.md` (`pr-branches.json`, campo `fork`), `docs/reference/git-commands.md` ("O PR de um endereço"), `docs/reference/manual-checks.md`, `fixtures/gh/` (`pr-view-58.json` com `"isCrossRepository": false`) e o passo 32 do roteiro `docs/validation/19-add-existing-subtask.md`. Sem texto novo na tela, sem cenário novo e sem `pnpm shot`.

## Correções da feature 19, segunda rodada (SOF-492)

Dois achados da primeira rodada, SOF-487 e SOF-489, viraram a feature de correções SOF-492. Spec e ticket estão nas issues SOF-492, SOF-493 (planejamento) e SOF-496 (PR #209). Sem cartão: os achados já diziam como corrigir, e nada muda para quem usa.

Do planejamento:

1. **A checagem de objeto do `entries-plan.ts` usa `isObject`** (SOF-487). A função local `isPlainObject` saiu, e `planEntries` chama o `isObject` de `src/core/is-object.ts`. A checagem é a mesma e nenhum comportamento mudou. Com isso, a checagem de objeto, que a correção 3 da primeira rodada juntou das quatro leituras, fica por inteiro num lugar só do núcleo.
2. **O `URL_58` sobe para o topo de `src/vscode/add-subtask.test.ts`** (SOF-489), com o mesmo nome, e os dois blocos que escreviam o endereço do PR #58 o usam. Os outros arquivos que o escrevem (o simulador, o cenário `add-subtask-from-pr`, os testes do `gh` e da lista de PRs) ficam como estão: cada um o escreve uma vez.
3. **Sem teste novo:** a tabela de `is-object.test.ts` já cobre a regra, e os testes do `entries-plan` e da camada fina passam com o mesmo número de casos.
4. **Um ticket só**, SOF-496, bloqueado pelas correções da feature 20 (SOF-461).

Mudou só o código e os testes. Sem tela nova, sem cenário e sem `pnpm shot`. `DESIGN.md`, `GLOSSARY.md`, `docs/reference/` e o roteiro `docs/validation/19-add-existing-subtask.md` não mudam.

## Fora do escopo

- Criar a Sub-task no rastreador, ou ler dele.
- Criar o worktree, e propor o repo e a branch guardados no Start (`20-start-subtask`).
- Gravar o issue file ou o plano da Sub-task.
- Mostrar o PR na árvore (`16-pr-status`).
- Entrar por um PR de outra pessoa só para revisar.
- Apagar ou editar a entrada guardada pela tela.
- Uma Sub-task registrada pela paleta de comandos, sem a linha da Story.
- Teste num VS Code de verdade.

## Depende de

- `01-stories-tree`: a árvore e as linhas `story` e `subtask`.
- `18-add-story`: a leitura da chave, a criação de pasta vazia no port do disco e a seleção da linha nova.
- `20-start-subtask` usa o repo e a branch que esta feature guarda, mas funciona sem ela.
