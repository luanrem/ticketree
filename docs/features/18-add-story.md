# 18: Add Story

## O que é

Você clica em "Add a Story…" no título da view `Stories`, digita a chave e a Story aparece na árvore na hora, ainda sem título, já com a cor dela. Quando uma skill gravar o issue file, a linha ganha título e status sem você fazer nada.

## Como deve ser

- O título da view `Stories` tem o botão `add`, com o tooltip `Add a Story…`, antes do `sync` "Sync all repos" (C2). O mesmo comando está na paleta, como `Ticketree: Add a Story…` (C3). No Restricted Mode, nem o botão nem o comando aparecem.
- O botão abre uma caixa de texto (C12) com o título `Add a Story` e o texto de ajuda `Story key, like ACME-400`, vazia e sem placeholder.
- O texto é lido sem os espaços das pontas e em maiúsculas: ` acme-400 ` vira `ACME-400`. Vazio, ou só espaços, não tem mensagem, e o Enter fecha sem criar nada, como o Esc.
- A caixa só aceita uma issue key. Texto que não é chave mostra `Not an issue key. Example: ACME-400.` embaixo da caixa, a cada mudança do texto, e o Enter não fecha a caixa.
- A chave já ocupada é recusada com o motivo, na ordem: a Story que já existe (`ACME-100 already exists.`); um arquivo com o nome da chave na pasta das Stories (`ACME-400 already exists.`); outra pasta com o nome da chave, em "Other folders" ou ainda não lida (`OPS-7 already exists in Other folders.`); a chave de uma Sub-task (`ACME-101 is already in Story 100.`). O nome igual conta sem olhar maiúsculas, e a mensagem usa o nome do disco no arquivo e na outra pasta.
- O que está ocupado vem da listagem do primeiro nível da pasta das Stories, feita quando a caixa abre, e da última leitura da árvore. A listagem que falha vai para o canal de saída, e a caixa abre assim mesmo.
- Aceita a chave, a extensão cria a pasta da Story, vazia, e a pasta das Stories também, se ainda não existe. Não cria issue file, spec nem nota: isso é das skills.
- A Story nova recebe a próxima cor livre, na ordem do `DESIGN.md`, e a cor fica gravada na state folder.
- A linha aparece na posição do número dela, com a short key como rótulo, sem descrição, fechada, com a linha `Doc  not set` dentro (e a `Jira`, com o endereço configurado), como toda Story. A árvore seleciona a linha nova e põe o foco na view `Stories`.
- Quando a pasta não se cria, aparece o aviso de erro `Could not create the Story ACME-400.` com o botão `Show output` (C11), e a árvore fica como estava.
- Quando o issue file aparece na pasta, a linha ganha título e tooltip de status sozinha. É a atualização automática da feature 01. Se o issue file é de um tipo que não é Story, a pasta passa para "Other folders", sem aviso.
- Cancelar a caixa não cria nada.
- Abrir a sessão na pasta da Story ficou fora desta feature: depende de `sessions-open`, que continua no backlog. Esta feature entrega até a linha na árvore.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. Nada roda num VS Code de verdade (decisão do dono).

### O botão e a caixa

- [x] O título da view `Stories` tem o botão de ícone `add` com o tooltip `Add a Story…`, antes do botão `sync` "Sync all repos". (teste da camada fina, pelo manifesto)
- [x] O comando é `ticketree.addStory`, com o título `Add a Story…`, o ícone `add` e a categoria `Ticketree`, e está na paleta de comandos: `Ticketree: Add a Story…`. (teste da camada fina, pelo manifesto)
- [x] Com o workspace não confiável, o botão e o comando da paleta não aparecem: o `when` dos dois pede `isWorkspaceTrusted`. Com o workspace confiável, os dois aparecem. (teste da camada fina, pelo manifesto)
- [x] O botão abre uma caixa de texto com o título `Add a Story`, o texto de ajuda `Story key, like ACME-400`, vazia e sem texto em cinza. (teste da camada fina)

### A chave

- [x] Os textos `acme`, `ACME-`, `400`, `OPS` e `ACME 400` são recusados com a mensagem `Not an issue key. Example: ACME-400.`, e nenhuma pasta é criada. (teste do núcleo, por tabela; teste da camada fina para um deles)
- [x] O texto vazio, e o texto só de espaços, não têm mensagem; confirmar a caixa assim fecha sem criar nada, como o Esc. (teste do núcleo, por tabela; teste da camada fina)
- [x] `acme-400`, ` ACME-400 ` e `Acme-400` são lidos como `ACME-400`, e é essa a pasta criada. (teste do núcleo, por tabela; teste da camada fina para `acme-400`)
- [x] A mensagem vem do `validateInput` da caixa, que o VS Code chama a cada mudança do texto: uma resposta recusada fica na caixa com a mensagem, e a caixa não fecha. (teste da camada fina, com a imitação)

### A criação

- [x] Com `ACME-400` confirmado, passa a existir na pasta das Stories uma pasta `ACME-400` sem nenhum arquivo dentro. (teste do adaptador, com o sandbox)
- [x] Sem a pasta das Stories, a extensão cria as duas: `z-tickets` e `z-tickets/ACME-400`, vazia. (teste do adaptador, numa pasta temporária; teste da camada fina)
- [x] Depois disso a view tem cinco linhas no primeiro nível, nesta ordem: Story 100, Story 200, Story 300, Story 400, `Other folders`. (teste da camada fina)
- [x] A linha nova tem o rótulo `400`, a descrição vazia, o tipo `story`, começa fechada e tem, dentro, a linha `Doc` com a descrição `not set`; com `ticketree.issueUrlBase` valendo, também a linha `Jira` com a descrição `ACME-400`, antes da `Doc`. (teste da camada fina)
- [x] Com os dados de exemplo, em que 100, 200 e 300 já têm cor, a Story 400 recebe `ticketree.storyPink`, e uma quinta Story receberia `ticketree.storyBlue`. (teste do núcleo)
- [x] A cor da Story 400 continua a mesma depois de reler a state folder do zero. (teste do núcleo)
- [x] Depois da criação, a árvore revela a linha `400` com seleção e foco (`TreeView.reveal` com `select` e `focus`). (teste da camada fina, com a imitação registrando as opções)
- [x] Quando a pasta não pode ser criada, aparece o aviso de erro `Could not create the Story ACME-400.` com o botão `Show output`, o canal de saída `Ticketree` recebe a linha `{caminho da pasta da Story}: {primeira linha do erro}`, e a árvore fica como estava. (teste do núcleo para o aviso; teste da camada fina, com o disco imitado falhando)
- [x] Cancelar a caixa (Esc) deixa a pasta das Stories e a state folder como estavam. (teste da camada fina)

### As recusas

- [x] `ACME-100` mostra `ACME-100 already exists.`; `acme-100` também. (teste da camada fina)
- [x] `OPS-7` mostra `OPS-7 already exists in Other folders.` (teste da camada fina)
- [x] Com uma pasta `acme-400` na pasta das Stories, `ACME-400` mostra `acme-400 already exists in Other folders.`; com um arquivo `ACME-400`, mostra `ACME-400 already exists.` O nome na mensagem é o do disco. (teste do núcleo, por tabela; teste da camada fina para o arquivo)
- [x] `ACME-101` mostra `ACME-101 is already in Story 100.`, e `ACME-201` mostra `ACME-201 is already in Story 200.` (teste da camada fina)
- [x] Em toda recusa, nenhuma pasta é criada nem alterada, e a state folder fica como estava. (teste da camada fina)
- [x] Quando a listagem da pasta das Stories falha ao abrir a caixa, o canal de saída recebe a linha `Could not read {pasta das Stories}: {primeira linha do erro}`, e a caixa abre e recusa pelo que a última leitura da árvore tem. (teste da camada fina, com o disco imitado falhando)

### Depois da criação

- [x] Quando um issue file com a linha `Fetched from Jira on …`, o tipo `Story`, o resumo `Refund flow` e o status `To Do` aparece na pasta `ACME-400` e o vigia de arquivos avisa, o rótulo passa a `400 Refund flow` e o tooltip ganha a linha `To Do, as of {data da busca}` (C4), sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [x] Quando o issue file que aparece tem o tipo `Task`, a linha `400` sai das Stories e `ACME-400` aparece em "Other folders", sem aviso. (teste da camada fina, com o vigia imitado)

### Simulador e documentos

- [x] O simulador tem o cenário `add-story-new`, e a captura mostra a linha `400`, sem título, com o ícone na cor rosa, entre a Story 300 e `Other folders`. (captura do simulador e teste do cenário)
- [x] O `DESIGN.md` diz o que a spec diz em C2, C3, C11 e C12, e o `fixtures/README.md` descreve o cenário `add-story-new`. (conferido na revisão e no fechamento)
- [x] `docs/reference/vscode-api.md` registra o `TreeView.reveal` como usado; o ADR 0009 tem a emenda da pasta da Story; `docs/reference/manual-checks.md` tem os itens do dono; o roteiro do dono é `docs/validation/18-add-story.md`, com a linha na tabela de `docs/validation/README.md`. (conferido na revisão e no fechamento)
- [x] `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm build` passam. (verificação do GitHub)

Os dois critérios do terminal (a sessão aberta na pasta `ACME-400`, e nenhum terminal sem o CLI do Claude) saíram desta feature com o passo de abrir a sessão, e foram para o "Em aberto" de `docs/backlog/sessions-open.md`.

## Decisões já tomadas

- A Story entra pela chave, e a extensão cria só a pasta. Quem busca a issue e grava o issue file é a skill (ADR 0006).
- A Story aparece na hora, sem título. Esperar a skill deixaria a tela sem resposta ao clique.
- A cor é da Story e é atribuída na ordem do `DESIGN.md`. A família inteira usa a mesma.
- O único dado gravado pela extensão é a cor, na state folder, um dos lugares em que a extensão grava (ADR 0009). A pasta da Story e a pasta das Stories criada junto são o que o usuário pediu, não um quinto lugar (emenda da feature 18 ao ADR 0009).
- Abrir a sessão ficou fora desta feature, por pedido do planejamento (SOF-371): depende de `sessions-open`, no backlog. Quando ela vier, a sessão é o CLI num terminal, nascida na pasta da Story, sem comando inicial (ADR 0004).

## Testing Decisions

- Um bom teste aqui confere o que quem usa vê (a mensagem, a linha, a pasta no disco), e não a ordem das chamadas por dentro.
- **Núcleo, por tabela:** o texto lido, as recusas, o aviso da falha e as cores com os dados de exemplo, no molde de `src/core/story-colors.test.ts` e `src/core/doc-links.test.ts`.
- **Adaptador, com o sandbox:** a pasta criada vazia no lugar certo, a criação com a pasta das Stories ausente, numa pasta temporária, e a falha quando o caminho já existe, no molde de `src/node/disk.test.ts`.
- **Camada fina, com a imitação:** o botão, a paleta e o Restricted Mode pelo manifesto; a caixa, a criação, as linhas, a seleção, a falha, o cancelamento e as recusas, com a resposta da caixa roteirizada; o título que chega depois e o tipo `Task`, com o vigia imitado, no molde dos testes da feature 01.
- **Simulador:** o cenário `add-story-new` com teste. Ele acrescenta a pasta `ACME-400` vazia no disco de exemplo do simulador; o sandbox não muda.
- **Não se testa:** o que a skill grava no issue file; abrir a sessão (fora da feature).
- **Só o dono confere à mão (`docs/reference/manual-checks.md`):** a caixa de verdade, com a mensagem embaixo enquanto digita e o Enter recusado; o Enter na caixa vazia fechando; o `+` antes do `sync` no título; o comando na paleta; o `+` escondido no Restricted Mode e aparecendo depois do `Trust`; a linha nova selecionada com o foco na view, inclusive rodando pela paleta com a view fechada; a pasta criada no Codespace; a linha ganhando título depois de rodar a skill no terminal, inclusive quando a pasta das Stories nasceu pelo botão. Nada roda num VS Code de verdade; o dono decidiu não acrescentar um teste lá.

## Decisões do planejamento

O planejamento (SOF-387) respondeu os dois itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-12, num cartão de 19 perguntas.

1. **Chave em minúsculas:** aceita e corrigida: `acme-400` cria `ACME-400`.
2. **Espaços:** os das pontas são ignorados.
3. **Chave com pasta em "Other folders":** recusada dizendo onde: `OPS-7 already exists in Other folders.`
4. **Chave que já é Sub-task:** recusada: `ACME-101 is already in Story 100.`
5. **O que conta como "já existe":** qualquer nome igual na pasta das Stories, sem contar maiúsculas, mesmo um arquivo.
6. **Mensagem do que não é chave:** `Not an issue key. Example: ACME-400.`; o exemplo do C12 passou a ser esse.
7. **Quando as mensagens aparecem:** enquanto se digita, e não só no Enter.
8. **A caixa vazia:** abre limpa; o Enter com ela vazia fecha sem criar nada.
9. **Placeholder:** nenhum; só o texto de ajuda `Story key, like ACME-400`.
10. **Pasta que não se cria:** o aviso `Could not create the Story ACME-400.` com `Show output`.
11. **Sem a pasta das Stories:** o botão cria as duas.
12. **A Story nova:** como qualquer Story, com a `Doc  not set` (e a `Jira`, com o endereço configurado), com a seta, fechada.
13. **Depois de criar:** a árvore seleciona a linha nova e põe o foco na view `Stories`.
14. **Paleta:** o comando também fica lá, como `Ticketree: Add a Story…`.
15. **Restricted Mode:** o botão e o comando da paleta ficam escondidos.
16. **View `Stories` vazia:** continua só com o texto; não ganha botão no meio.
17. **Issue file de tipo que não é Story:** leva a pasta para "Other folders", sem aviso.
18. **Onde testar:** como o documento diz, sem teste num VS Code de verdade.
19. **Spec e tickets:** o dono confirmou a escrita.

Decisões técnicas da spec, decorrentes das respostas:

- **A pasta é criada por um método novo do port do disco, que falha quando o caminho já existe.** O port só sabia escrever arquivo; e um nome criado por outro programa entre a caixa e o Enter cai no aviso da decisão 10, em vez de passar calado por cima.
- **O que está ocupado vem da listagem da pasta das Stories, feita ao abrir a caixa, e da última leitura da árvore.** A decisão 5 pede arquivos e nomes com outras maiúsculas, que a leitura da árvore não guarda; a decisão 4 pede as Sub-tasks, que a listagem do primeiro nível não vê. Listar a cada letra leria o disco a cada tecla sem mudar nada na tela.
- **A listagem que falha vai para o canal de saída, com a linha de sempre, e a caixa abre assim mesmo.** A criação ainda recusa o caminho que já existe; um aviso na tela antes da caixa seria um texto novo que o dono não escolheu.
- **A ordem das recusas: não é chave, Story, arquivo, outra pasta, Sub-task.** A primeira que vale diz o que está no caminho da pasta; a Sub-task não está na pasta das Stories, então só conta quando o primeiro nível está livre.
- **Na Story, a mensagem usa a chave; no arquivo e na outra pasta, o nome do disco** (`acme-400 already exists in Other folders.`, `ACME-400 already exists.`).
- **A Sub-task em mais de uma Story dá a primeira na ordem da árvore.** O documento não dizia, e a mensagem precisa de uma.
- **Texto só de espaços é vazio** (decisões 2 e 8 juntas).
- **`+` antes do `sync`, pelos grupos `navigation@1` e `navigation@2`.** Mudar só o grupo do `sync` não toca o `when` dele, que é do achado SOF-394.
- **Emenda ao ADR 0009.** A pasta da Story que o usuário pede, e a pasta das Stories criada junto, não são um quinto lugar: são o que o usuário pediu, como as mudanças do git da emenda da feature 13. A extensão não grava nada dentro dela.
- **O `getParent` do provedor da árvore.** O `TreeView.reveal` do VS Code o exige; para a linha do primeiro nível, devolve `undefined`.
- **A leitura da árvore passa a trazer as Sub-tasks de cada Story**, para a recusa de Sub-task sem ler o disco de novo.
- **A cor, a posição e os filhos não pedem regra nova.** Uma pasta com nome de issue, sem issue file e sem plano próprio já é Story na leitura de sempre, e a leitura que segue a criação dá a cor pela regra de sempre.

### Correções do documento da feature

- A sessão aberta depois da criação, e os dois critérios do terminal, saíram da feature: dependem de `sessions-open`, no backlog.
- O critério "nenhum filho" virou "com a linha `Doc  not set` dentro" (decisão 12): toda Story tem a `docLink` desde a feature 14.
- O texto vazio não mostra mais `Not an issue key. Example: ACME-400.`: fica sem mensagem, e o Enter fecha sem criar nada (decisão 8).
- A recusa de chave ocupada passou a contar também o arquivo, o nome com outras maiúsculas e a Sub-task (decisões 4 e 5).

## Correções da feature 18 (SOF-452)

Os achados da entrega do Add a Story (SOF-394, SOF-437 e SOF-436) viraram a feature de correções SOF-452, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-452, SOF-453 (planejamento), SOF-469 (PR #194) e SOF-470 (PR #193). O dono decidiu em 2026-12-14, em dois cartões do planejamento.

Do dono:

1. **As setas "Sync all repos" continuam no título da view `Stories` no Restricted Mode** (SOF-394), e o clique mostra um aviso no lugar do erro do VS Code, `command 'ticketree.syncAll' not found`.
2. **`Ticketree: Sync all repos` continua na paleta no Restricted Mode**, com o mesmo aviso.
3. **O passo 21 do roteiro ensina a reabrir pelos dois jeitos** (SOF-437): no jeito A, **Ticketree on the sandbox as it is**; no jeito B, File, Open Recent, sem rodar `pnpm sandbox` de novo, que apagaria a `ACME-400`.
4. **"O que o exemplo tem" cita a `ACME-301`**, da `ACME-300`, sem worktree, **e o `GLOSSARY.md`** da pasta das Stories, que não aparece na view.
5. **O conserto é conferido nos passos 32 a 34 do roteiro 18** e numa frase do passo 3 do roteiro da feature 07.
6. **Teste pelo manifesto, com uma guarda:** todo comando do Ticketree que aparece sem confiança na paleta, no título de uma view ou no topo do editor tem de estar na lista dos que respondem com o aviso, e responder com ele. Um comando novo que apareça sem confiança e não responda faz o teste falhar.
7. **A frase do aviso é a mesma das views:** `Ticketree is off in Restricted Mode.`
8. **O aviso tem o botão `Manage Workspace Trust`**, que abre a tela de confiança do VS Code (`workbench.trust.manage`), como o botão das views.
9. **O aviso é de informação**, com o ícone azul, sem modal. Um aviso por clique; fechar pelo X não faz nada.
10. **O `+` continua sumindo no Restricted Mode**, como a decisão 15 do planejamento.

Do planejamento, por ser detalhe que não muda a tela:

11. **O manifesto não muda.** Quem responde é um comando registrado só para o aviso, enquanto o workspace não é confiável, que não chama nenhuma porta, não cria canal de saída e não grava nada. Na confiança, ele sai antes de o resto ligar, e o Sync registra o comando de verdade com o mesmo id, na mesma janela, sem recarregar. Emenda à decisão 7 da feature 07, que dizia que nenhum comando é registrado antes da confiança.
12. **A frase, o botão e a lista dos comandos do aviso ficam no núcleo** (`RESTRICTED_MODE_NOTICE` e `RESTRICTED_MODE_COMMANDS`, em `src/core/restricted-mode.ts`); a camada fina só mostra (`src/vscode/restricted-mode.ts`). Um teste confere que a frase é a mesma do `viewsWelcome` das três views.
13. **O aviso que o VS Code não mostra termina em silêncio**, sem linha no canal de saída, porque no Restricted Mode nada é criado.
14. **O comentário de `storyKeys`**, no modelo da view `Stories`, passou a dizer que a caixa do Add a Story o lê para recusar a Story que já existe (SOF-436). Só comentário.
15. **Um cenário novo no simulador**, `restricted-mode-sync`, com o aviso aberto; o `restricted-mode` ficou como estava.

Também mudou: o C2, o C10 e o C11 do `DESIGN.md` (a entrada nova "Aviso do Restricted Mode"), o verbete "Restricted Mode" do `GLOSSARY.md`, as listas das features 07 e 18 em `docs/reference/manual-checks.md` e os roteiros `docs/validation/18-add-story.md` e `docs/validation/07-restricted-mode-and-settings-save.md`. A linha "Confiança no workspace" de `docs/reference/vscode-api.md` não dizia nada sobre comandos registrados antes da confiança, e não mudou. Nenhum termo novo no glossário.

## Correções da feature 18, segunda rodada (SOF-481)

O achado SOF-472 apontou que os comentários de `storyKeys` e `subtaskKeys`, no modelo da view `Stories` (`src/core/stories-view.ts`), não diziam que a caixa do "Add existing Sub-task…" também os lê: pela `subtaskKeys`, ela recusa `{chave} is already in this Story.` e `{chave} is already in Story {shortKey}.`; pela `storyKeys`, `{chave} is a Story.`. Virou a feature de correções SOF-481, que mudou só esses dois comentários. Spec e ticket estão nas issues SOF-481, SOF-482 (planejamento) e SOF-483 (PR #198). Sem cartão: é uma feature de correções e a mudança é só de comentário.

Do planejamento:

1. **O comando é citado pelo nome da tela, `Add existing Sub-task…`**, como no C12 do `DESIGN.md` e na linha da árvore, e não "Add an existing Sub-task…", como o achado escrevia.
2. **Os dois comentários citam a caixa do `Add existing Sub-task…`** e o que ela recusa com cada campo: a `storyKeys`, a chave que é uma Story; a `subtaskKeys`, a Sub-task que já está numa Story. Não citam nome de função: "a caixa" cobre as duas caixas do comando e a recusa depois de ler o PR colado, que usam a mesma regra. Isso completa a correção 14 da primeira rodada.
3. **O resto dos comentários ficou**: a ordem das linhas, a Story do primeiro nível, o teste dentro do VS Code.
4. **A verificação é só a revisão do texto** contra o código: sem teste novo e sem captura.
5. **Um ticket só** (SOF-483).

Nada muda na tela. O roteiro `docs/validation/18-add-story.md` não muda e nenhum termo novo entrou no glossário.

## Fora do escopo

- Abrir a sessão na pasta da Story, com ou sem o CLI do Claude (`sessions-open.md`, no backlog).
- Buscar a issue no rastreador ou gravar o issue file.
- Aceitar a URL da issue no lugar da chave.
- Escolher a cor à mão ou trocar a cor de uma Story.
- Registrar Sub-tasks (`19-add-existing-subtask`).
- Levar uma pasta de "Other folders" para dentro de uma Story (`30-move-under-story`, no backlog).
- Apagar uma Story.
- O que a view vazia oferece no primeiro uso (`23-first-run`).
- Esconder o `sync` "Sync all repos" no Restricted Mode: o dono escolheu o aviso (correções SOF-452).
- Teste num VS Code de verdade.

## Depende de

- `01-stories-tree`: a árvore e a atualização automática.
- `02-file-identity`: a atribuição e a gravação da cor da Story.
- `14-story-links-and-notes`: a linha `Doc` (e a `Jira`) dentro de toda Story.
- `sessions-open.md` (backlog): o passo de abrir a sessão, que ficou fora. Sem ela, esta feature entrega até a linha na árvore.
