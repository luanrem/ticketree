# 23: First run

## O que é

Na primeira vez que o Ticketree abre num workspace, ele se arruma com duas perguntas: onde ficam as Stories, se não achar sozinho, e quais repos são Reference. No fim diz o que encontrou e se o CLI do Claude está instalado. Depois disso não pergunta mais.

## Como deve ser

- O primeiro uso roda uma vez por workspace. A extensão lembra que já rodou.
- Stories folder: se a pasta com o nome configurado existe no workspace root, a extensão usa e não pergunta. Se não existe, um aviso (C11) oferece escolher a pasta.
- Lista de Reference: se a lista está vazia, a extensão sugere os repos que estão no primeiro nível do workspace root, num seletor de várias escolhas (C12).
- A sugestão traz só pastas que são clones de git. A Stories folder e as pastas comuns ficam de fora.
- A lista é explícita: só o que o usuário confirmar vira Reference. Repo fora da lista não ganha cadeado, não é avançado e não aparece na view `Reference`.
- Nada é travado nem alterado antes de o usuário confirmar a lista. Cancelar deixa a lista vazia, e a view `Reference` mostra o texto de view vazia (C10).
- O CLI do Claude: a extensão confere se ele está disponível. O resultado entra no aviso final.
- No fim, um aviso (C11) resume: quantas Stories, quantos repos de Reference e, se for o caso, que o CLI não foi achado.
- Tudo o que o primeiro uso grava vai para as configurações do workspace.
- Um comando na paleta roda o primeiro uso de novo, a qualquer momento.
- O primeiro uso não instala o hook de sessão. O consentimento do hook é de `session-state.md`.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] No sandbox, onde a pasta `z-tickets` existe, o primeiro uso não pergunta pela Stories folder e não altera `ticketree.storiesFolder`. (teste da camada fina)
- [x] Num workspace sem a pasta configurada, aparece o aviso `No Stories folder found in this workspace.` com o botão `Choose folder…`. (teste da camada fina)
- [x] Escolhida uma pasta `work-items` dentro do workspace root, `ticketree.storiesFolder` passa a valer `work-items` nas configurações do workspace, e a view `Stories` lê dela. (teste da camada fina)
- [x] Com a lista de Reference vazia, o seletor tem o título `Choose Reference repos`, o texto de ajuda `Checked repos get a lock and follow their default branch`, e exatamente seis itens em ordem alfabética: `admin-tools`, `billing-api`, `docs-site`, `legacy-reports`, `shared-types`, `web-app`. (teste da camada fina, com o sandbox)
- [x] `z-tickets` não está na sugestão, nem uma pasta comum criada pelo teste no workspace root, nem um worktree que está dentro da Stories folder. (teste do núcleo)
- [x] Confirmado com `legacy-reports` desmarcado, a lista de Reference nas configurações do workspace tem os outros cinco, em ordem alfabética. (teste da camada fina)
- [x] Antes da confirmação, nenhuma configuração de somente leitura e nenhum padrão de rótulo de aba de Reference foi gravado. (teste da camada fina)
- [x] Cancelado o seletor, a lista continua vazia e a view `Reference` mostra `No Reference repos configured.` (teste da camada fina)
- [x] Com a lista de Reference já preenchida, o seletor não aparece. (teste da camada fina)
- [x] Com o CLI disponível, o aviso final é `Ticketree is ready: 3 Stories, 5 Reference repos.` (teste da camada fina, com o port de procura do CLI imitado)
- [x] Sem o CLI, o aviso final é `Ticketree is ready: 3 Stories, 5 Reference repos. Claude CLI not found: sessions need it.` (teste da camada fina, com o port imitado)
- [x] Numa segunda ativação no mesmo workspace, nenhuma pergunta e nenhum aviso do primeiro uso aparecem. (teste da camada fina)
- [x] O comando `Ticketree: Run setup again` refaz as perguntas mesmo depois de o primeiro uso ter rodado. (teste da camada fina)
- [x] O primeiro uso não grava nada fora das configurações do workspace e da memória do workspace: nenhum arquivo novo na Stories folder, na pasta do usuário ou nos repos. (teste do adaptador, com o sandbox)
- [x] O simulador tem o cenário `first-run-reference-pick`, com o seletor de repos aberto. (captura do simulador)

## Decisões já tomadas

- A lista de Reference é explícita. No ambiente do autor há um repo no workspace root que não é do time, e travá-lo quebraria uma skill.
- A Stories folder e a lista de Reference são configuração, porque são convenção de quem usa (ver `docs/reference/settings.md`).
- A extensão diz se o CLI existe. No ambiente do autor ele não estava instalado, e sem ele não há sessão.
- As sessões são o CLI em terminais; a extensão não instala o CLI (ADR 0004).
- O que o primeiro uso grava vai para as configurações do workspace, um dos lugares permitidos (ADR 0009).
- O hook de sessão só é instalado com consentimento, e esse pedido não é daqui (ADR 0005).
- O workspace root é a pasta aberta no VS Code, onde os repos ficam lado a lado (ADR 0001).

## Testing Decisions

- **Sugestão de repos (núcleo):** função que recebe um port de sistema de arquivos e devolve os clones do primeiro nível. Testada em memória e contra o sandbox.
- **Texto do aviso final (núcleo):** função pura sobre as contagens e a presença do CLI, testada por tabela.
- **Procura do CLI:** é um port. Os testes usam o port imitado, nos dois resultados; o adaptador de verdade é exercitado só com um nome de comando que o teste sabe que existe e outro que não existe.
- **Perguntas, gravação e "só uma vez" (camada fina):** testadas com a imitação do `vscode`, respostas roteirizadas e configurações em memória.
- **Não se testa:** o seletor de pasta do sistema operacional.
- **Só o dono testa à mão:** abrir a extensão pela primeira vez no Codespace dele, conferir a sugestão contra os repos reais e desmarcar o repo que não é do time.

## Decisões do planejamento

O planejamento (SOF-392) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-12, em dois cartões: o primeiro com 20 perguntas, o segundo com 10 (uma contradição entre duas respostas do primeiro e os casos que ele não cobria). A spec (SOF-378) tem o texto completo, com 37 critérios; os critérios deste documento são os mesmos, em resumo.

1. **Quando começa:** na primeira vez que uma das três views do Ticketree fica visível na janela, num workspace confiável com pasta aberta. Uma view já visível quando a extensão liga conta.
2. **A sugestão vem toda marcada.** (Item 1 de "Em aberto".) Lista vazia: todos os sugeridos marcados; lista preenchida: os da lista. A regra vale para o primeiro uso, o Run setup again e o `Choose repos…`.
3. **Sem a Stories folder, dois botões:** `Create z-tickets` e `Choose folder…`, nessa ordem. (Item 2 de "Em aberto".) O nome do primeiro é o valor de `ticketree.storiesFolder`. A view `Stories` vazia continua sem botão, como o dono decidiu na 18. (Item 5 de "Em aberto".)
4. **O padrão de `ticketree.storiesFolder`** é `z-tickets`, decidido na feature 01. (Item 3 de "Em aberto".)
5. **O botão da view `Reference` vazia:** `Choose repos…` no lugar de `Open settings`, abrindo o mesmo seletor. (Item 4 de "Em aberto".) Confirmado, só grava a lista: sem resumo, e o primeiro uso não passa a contar como feito.
6. **A pasta escolhida:** qualquer pasta dentro do workspace root, em qualquer nível (`work/items`, com `/` em qualquer sistema). O root ou uma pasta fora dele dão o aviso `Choose a folder inside the workspace.`, sem botão, e a janela abre de novo na hora, sem esperar o aviso fechar.
7. **A janela de pasta:** título `Choose the Stories folder`, botão `Use as Stories folder`, só pastas, uma só, aberta no workspace root.
8. **Parou, parou:** aviso da pasta fechado sem botão, janela cancelada, Esc no seletor, falha ao criar a pasta ou ao gravar: o fluxo para ali, sem resumo. Fechar e reabrir a barra na mesma janela não pergunta de novo; uma nova ativação do workspace pergunta de novo, desde o começo. O texto `no Stories folder` do resumo saiu do plano (segundo cartão).
9. **Quando conta como feito:** quando o resumo aparece, antes de ele ser fechado, e só então se grava `ticketree.firstRunDone` no `workspaceState`. O resumo aparece com a pasta das Stories existindo (achada, criada ou escolhida) e a lista respondida (já preenchida, confirmada, mesmo vazia, ou sem clone para sugerir).
10. **O resumo:** `Ticketree is ready: {n} {Story|Stories}, {n} {Reference repo|Reference repos}.`, no singular quando é 1 e `0 Stories`, `0 Reference repos` no zero, com ` Claude CLI not found: sessions need it.` quando falta o CLI e o botão `Open settings`, que abre as configurações filtradas em `@ext:luanrem.ticketree`. As Stories são as que a view `Stories` mostra depois das respostas, sem `Other folders`; os repos são os nomes da lista depois das respostas, e um nome ausente do disco conta.
11. **Workspace já configurado:** mostra o resumo uma vez, sem perguntas.
12. **A procura do CLI:** o PATH do processo e, depois, os lugares comuns do instalador: `~/.local/bin/claude` e `~/.claude/local/claude` (no Windows, `%USERPROFILE%\.local\bin\claude.exe`, e o PATH com as extensões de `PATHEXT`). Só confere que há um arquivo ali; não roda o CLI. Um port de procura do CLI no núcleo, o adaptador em `src/node`.
13. **O que conta como repo:** a regra da view `Reference` (o `isWorktreeRoot` do git diz que a pasta é a raiz de um repositório; um worktree solto no primeiro nível entra). Ficam fora a pasta das Stories e a do primeiro nível que a contém, uma pasta comum e um arquivo. Sem nenhum clone, o seletor não abre e o resumo diz `0 Reference repos`.
14. **O item do seletor** é só o nome do repo, e clicar fora dele não o fecha (`ignoreFocusOut`). Confirmado vazio, a lista fica vazia e conta como resposta.
15. **Um repo da lista ausente do disco** não aparece no seletor e continua na lista quando o seletor é confirmado. A lista gravada é alfabética, sem repetidos.
16. **Run setup again:** `Ticketree: Run setup again` na paleta, escondido no Restricted Mode (`when: isWorkspaceTrusted`). Pergunta a pasta só se faltar, abre o seletor sempre que há clones, com a lista como está, e termina com o resumo. Não apaga o `ticketree.firstRunDone`. O `Choose repos…` fica fora da paleta (`when: false`).
17. **Um fluxo por vez:** enquanto o primeiro uso, o Run setup again ou o `Choose repos…` está com uma pergunta aberta, chamar qualquer um dos três de novo não faz nada.
18. **Restricted Mode:** espera a confiança; quando o workspace passa a ser confiável, começa pela regra do item 1.
19. **Falhas:** `Could not create z-tickets.` (com `Show output`; o canal recebe `{caminho da pasta}: {primeira linha do erro}`) e `Could not save the workspace settings.` (com `Show output`; o canal recebe `Could not update the settings of the workspace: {primeira linha do erro}`). Este último texto é derivado do padrão de C11, não foi perguntado ao dono.
20. **O que grava:** só as configurações do workspace (`ticketree.storiesFolder`, `ticketree.referenceRepos`) e o `ticketree.firstRunDone` no `workspaceState`, mais a pasta que o `Create z-tickets` cria. O registro `z-tickets/.ticketree/vscode-settings.json`, que a extensão já grava com qualquer lista de Reference preenchida, pode aparecer; não é do primeiro uso. Nada de cadeado ou rótulo de aba é gravado antes de o seletor ser confirmado.
21. **Onde testar:** sem teste no VS Code de verdade, decisão do dono. O que só ele confere está em `docs/reference/manual-checks.md` e em `docs/validation/23-first-run.md`.

Decisões técnicas, decorrentes das respostas:

- **Onde guarda o "já rodou":** `ticketree.firstRunDone` no `workspaceState`, por workspace, como a hora da última busca. O ADR 0009 ganhou uma emenda: o quarto lugar guarda também essa chave, e o `Create {pasta}` cria a Stories folder vazia a pedido do usuário, sem ser um quinto lugar de dados.
- **O núcleo decide, a camada fina converte:** o fluxo é uma função do núcleo que recebe os ports (disco, git, procura do CLI) e um "perguntador" que a camada fina implementa com o VS Code; a sugestão, as marcações, a lista nova, a pasta escolhida e o texto do resumo são funções puras.
- **A imitação do `vscode` e o simulador** ganharam só o que a feature usa: a visibilidade da view (`TreeView.visible` e `onDidChangeVisibility`), a escolha múltipla do `createQuickPick` (`canSelectMany`, `selectedItems`, `ignoreFocusOut`) e `window.showOpenDialog` roteirizado; o simulador desenha o seletor de escolha múltipla e tem o cenário `first-run-reference-pick`.
- **O hook de sessão** nunca é instalado pelo primeiro uso (ADR 0005).
- **Nenhum comando de git novo:** a sugestão usa o `isWorktreeRoot` que já existe; `docs/reference/git-commands.md` não mudou.
- **Quatro tickets**, nesta ordem: o resumo com a procura do CLI (SOF-428, PR #237), o seletor de Reference (SOF-429, PR #238), a pergunta da pasta das Stories (SOF-430, PR #239) e o Run setup again com o `Choose repos…` e o roteiro de validação (SOF-431, PR #240).

## Correções da feature 23 (SOF-570)

Sete achados da entrega (SOF-563, SOF-562, SOF-565, SOF-560, SOF-564, SOF-566 e SOF-567) viraram a feature de correções SOF-570, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-570, SOF-571 (planejamento), SOF-574 (PR #244), SOF-575 (PR #246), SOF-576 (PR #248) e SOF-577 (PR #245); o fechamento é a SOF-578. O dono decidiu em 2026-12-16, num cartão do planejamento (SOF-571). O SOF-572, o que acontece com as entradas do registro quando a pasta das Stories muda, ficou de fora e virou a segunda rodada de correções, abaixo.

Do dono:

1. **Sem a pasta das Stories, a extensão não grava nada** (SOF-563, SOF-574). A sincronização das duas configurações não grava a state folder, o registro `vscode-settings.json`, os rótulos de aba nem os cadeados dos repos de Reference enquanto a pasta das Stories não existe, nem na leitura das Stories nem na da Reference, e sem aviso e sem linha no canal. Um arquivo com o nome da pasta conta como pasta ausente. O primeiro uso sempre pergunta antes de existir `z-tickets`, e quem escolhe `work-items` no `Choose folder…` não fica com um `z-tickets/.ticketree/` que não pediu. O custo, aceito pelo dono: sem a pasta das Stories, os repos de Reference ficam sem cadeado e sem rótulo `REF/{repo}` até ela existir (pelo `Create z-tickets`, pelo `Choose folder…` ou pelo terminal); as entradas que já estão nas configurações ficam como estão. Isso muda o critério 34 da spec (o registro como exceção do que o primeiro uso grava): o registro deixa de criar a pasta das Stories, e a decisão 20 do planejamento, que dizia que ele "pode aparecer", vale só com a pasta das Stories já existindo. O `Create z-tickets` continua aceitando a pasta que já está lá na hora do clique.
2. **Trocar a pasta das Stories vale na hora** (SOF-562, SOF-575). O leitor das Stories ouve `ticketree.storiesFolder`, como já ouve `ticketree.issueUrlBase` e `ticketree.plan`: relê a árvore na hora, sem o silêncio do vigia e sem esperar a volta do foco. O vigia da pasta antiga é desligado e um novo, com o padrão da pasta nova, passa a decidir as releituras, e vai para as `context.subscriptions`. Até a leitura da pasta nova terminar, toda pasta com nome de issue conta como Story para o vigia novo. Vale nas configurações e no `Choose folder…` do primeiro uso. Mudou a decisão 13 da feature 01 (`docs/features/01-stories-tree.md`).
3. **Cada linha de falha do primeiro uso diz o que falhou** (SOF-565, SOF-576). `Could not read {pasta}: {primeira linha do erro}` sai só quando o primeiro uso, ou o Run setup again, não consegue ver se a pasta das Stories existe, e `{pasta}` é a que ele olhou, o valor de `ticketree.storiesFolder` no começo do fluxo. Qualquer outra falha inesperada, nos três fluxos (o primeiro uso, o Run setup again e o `Choose repos…`), vira `Could not finish the setup: {primeira linha do erro}`, texto novo no canal `Ticketree`, escrito pela camada fina e sem aviso na tela. O fluxo para ali, sem resumo e sem contar como feito, e a próxima ativação tenta de novo. Antes, toda falha escrevia `Could not read z-tickets: …`, com a pasta da ativação.
4. **Os testes passam a pegar o que prometem** (SOF-560, SOF-576). A imitação do VS Code anota, em cada gravação de configuração, a chave inteira, o valor e o destino que o código pediu, ou nenhum quando não pediu; o que ela grava não mudou (sem destino, grava no workspace, como o VS Code). O teste da gravação da lista confirmada confere pela anotação que o destino foi o workspace, e os dois testes do Esc no seletor (o do primeiro uso e o do `Choose repos…`) conferem que nenhuma gravação de `ticketree.referenceRepos` aconteceu. A gravação de `ticketree.storiesFolder` não entrou.
5. **O teste da instalação confere a ordem só dentro de cada canal** (SOF-564, SOF-577). As três linhas chegam, cada uma uma vez, `one` vem antes de `three` (as duas da saída) e `three` chega mesmo sem fim de linha; a ordem entre a saída e o erro não é conferida, porque os dois chegam por caminhos diferentes e o `two` podia chegar depois do `three`, deixando a verificação do GitHub vermelha sem defeito. O comando do teste e o código da instalação não mudaram.
6. **Dois documentos corrigidos no fechamento, sem ticket** (SOF-566, SOF-567, SOF-578). O guia `docs/validation/README.md` não diz mais que só o roteiro 08 monta o exemplo fora do repositório: cada roteiro diz, no começo, se usa esse jeito de preparar. O documento da feature 03 guarda o critério e a decisão do botão `Open settings` como decisão da época, com a nota de que a feature 23 o trocou por `Choose repos…`, que chama `ticketree.chooseReferenceRepos`.
7. **Quatro tickets, um depois do outro, menos o último:** a pasta que não nasce sozinha, a troca da pasta, as linhas de falha com os dois testes do primeiro uso, e o teste da instalação. Os três primeiros mexem no `DESIGN.md`, no roteiro `docs/validation/23-first-run.md` e em `docs/reference/manual-checks.md`, e por isso andaram em fila; o quarto mexe só em outro arquivo de teste.
8. **As correções são testadas sem VS Code de verdade** (o núcleo com a imitação do disco, a camada fina com a imitação do VS Code, o adaptador da instalação com o shell de verdade). O que só o VS Code de verdade mostra foi para o roteiro da feature 23 e para `docs/reference/manual-checks.md`: a pasta que não nasce sozinha (parte 8 do roteiro) e a Story ouvida na pasta nova (passos 46 e 47). O roteiro continua com "Validado pelo dono: não".
9. **A prova das correções de teste foi estragar o defeito uma vez, sem commitar**, como nas rodadas da feature 21; o resultado de cada uma está na PR do ticket (SOF-576 e SOF-577).

Do planejamento, por ser fato ou consequência das respostas:

10. **Sem a pasta das Stories, a extensão só sabe se a pasta existe quando o registro falta:** com o registro ausente, a sincronização pergunta ao disco se a pasta das Stories é uma pasta, e uma falha ao perguntar segue o caminho de hoje do que o núcleo não espera, sem texto novo.
11. **O texto de `Could not read {pasta}: …` mora numa função do núcleo**, com as outras linhas do canal, e o comentário da camada fina deixou de dizer que o fluxo só falha no disco.
12. **O resto segue a configuração do momento** e não mudou: o Add a Story, o Add existing Sub-task, o Add extra repo, o link da Story e a sincronização das duas configurações.

Fora do escopo, por decisão do dono: as entradas do registro quando a pasta das Stories muda (SOF-572); conferir o destino da gravação de `ticketree.storiesFolder`; mudar o que a imitação grava sem destino; gravar os cadeados em outro lugar sem a pasta das Stories; um aviso na tela para a falha inesperada; testes extras só para provar as correções; qualquer teste num VS Code de verdade.

Mudou: o `DESIGN.md` (C7, "Arquivo da Reference"; C11, "Aviso da pasta das Stories do primeiro uso" e as linhas de falha do canal de saída; "Quando as linhas da Story se releem"), `docs/reference/file-formats.md` (`vscode-settings.json`), o roteiro `docs/validation/23-first-run.md` (partes 8 e 9 novas) e `docs/reference/manual-checks.md`, mais `docs/validation/README.md` e os documentos das features 01 e 03. Nenhuma tela de aviso, botão, ícone, cor ou medida mudou, e nenhum cenário novo entrou no simulador. `GLOSSARY.md`, `sim/README.md` e `fixtures/` ficaram como estavam, e nenhum termo novo entrou no glossário.

## Correções da feature 23, segunda rodada (SOF-582)

Um achado da primeira rodada de correções, o SOF-572, virou a feature de correções SOF-582, que não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-582, SOF-583 (planejamento) e SOF-589 (PR #259); o fechamento é a SOF-610. O dono decidiu tudo em 2026-12-16, num cartão do planejamento (SOF-583).

O problema: a extensão anota as owned entries em `{pasta das Stories}/.ticketree/vscode-settings.json`. Quando `ticketree.storiesFolder` mudava (pelas configurações, pelo `Choose folder…` do primeiro uso, ou com o VS Code fechado, por outro editor ou por um `git pull`), a leitura seguinte procurava a anotação na pasta nova, não achava e começava do zero. O que a extensão gravou com a pasta antiga passava a contar como do usuário e nunca mais saía: o cadeado de um repo tirado da lista de Reference, e o rótulo de aba de um worktree da pasta antiga.

Do dono:

1. **A anotação vai junto com a pasta das Stories** (SOF-589). Na troca, a extensão lê a anotação da pasta anterior e a leva para a pasta nova; tudo o que ela gravou continua sendo dela. Não se limpa o que a pasta antiga gravou, a anotação não vai para o armazenamento interno e ela não fica como estava.
2. **Vale com a janela aberta e com ela fechada.** A extensão lembra entre janelas, no `workspaceState`, de qual pasta é a anotação em uso; uma troca feita com o VS Code fechado é levada na abertura seguinte. Uma troca para uma pasta que ainda não existe é levada quando ela passar a existir.
3. **O arquivo da pasta anterior fica**, sem ser apagado nem reescrito.
4. **Se a pasta nova já tem anotação, as duas se juntam**, rótulos com rótulos e cadeados com cadeados; onde discordam sobre o mesmo item, vale a da pasta anterior, que era a que estava em uso.
5. **A anotação anterior ilegível dá os mesmos dois avisos de hoje** (`Could not read the tab labels.` e `Could not read the Reference locks.`), com o caminho dela no canal `Ticketree`, e nada é gravado até ela ser consertada ou apagada. Apagada, a extensão segue do zero.
6. **O que ficou órfão antes desta correção não é recuperado.** O roteiro de validação diz como tirar à mão.
7. **Levar a anotação é calado:** sem aviso e sem linha no canal.
8. **Testes com as imitações do disco e do VS Code, e passos no roteiro de validação; sem teste no VS Code de verdade.**

Do planejamento, por ser fato ou consequência das respostas:

9. **A chave `ticketree.ownedEntriesFolder`, no `workspaceState`**, guarda o valor de `ticketree.storiesFolder` (relativo ao workspace root, com `/`) da pasta cuja anotação está em uso. Cabe no quarto lugar do ADR 0009, que ganhou uma emenda. O núcleo recebe a pasta lembrada a cada sincronização das duas configurações e devolve a pasta a lembrar; a camada fina só lê e grava a chave, e não decide nada sobre a troca. A gravação da chave que falha escreve `ticketree.ownedEntriesFolder: {primeira linha do erro}` no canal, sem aviso na tela, e só a abertura seguinte tenta de novo.
10. **Sem pasta lembrada** (o primeiro uso, ou a primeira abertura depois de atualizar a extensão), a extensão só começa a lembrar, sem procurar anotação em outra pasta. Sem a pasta das Stories atual, nada é gravado e a pasta lembrada não muda.
11. **A anotação juntada é gravada na pasta atual mesmo quando o plano não muda nada**, porque a que está em disco difere da juntada e a leitura seguinte perderia o que foi levado.
12. **A pasta lembrada só passa a ser a atual quando a anotação da pasta atual ficou certa**, gravada ou sem nada a gravar. Se a gravação da anotação falha, os avisos de gravação de hoje saem e a leitura seguinte leva de novo. Uma gravação das configurações recusada (o `settings.json` aberto com alteração não salva) não muda a regra: a anotação já está na pasta atual.

Uma consequência aceita pelo dono: ao voltar para a pasta antiga, a anotação da pasta nova vem junto e vale sobre a velha nos itens que as duas têm, mas um item que só a velha tem volta a contar como da extensão. Se a pessoa pôs à mão, entre as duas trocas, a mesma entrada com o mesmo valor, a extensão a tira quando o repo não está na lista. É raro, e não pede outra regra.

Fora do escopo, por decisão do dono: recuperar o que ficou órfão antes; apagar ou reescrever a anotação da pasta anterior; guardar a anotação fora da state folder; aviso ou linha no canal quando a anotação é levada; levar os outros arquivos da state folder (cores das Stories, links de doc, PR branches, primary repos); qualquer teste num VS Code de verdade.

Mudou: o `DESIGN.md` (a linha nova do canal de saída), `docs/reference/file-formats.md` (`vscode-settings.json` e o quarto lugar), `docs/reference/vscode-api.md` (o `workspaceState`), o ADR 0009 (a emenda), `GLOSSARY.md` (a definição de Owned entry), `docs/reference/manual-checks.md` e o roteiro `docs/validation/23-first-run.md` (a parte 10 nova, o que fazer com o órfão de antes e o item em "Só dá para conferir aqui"). O roteiro continua com "Validado pelo dono: não". Nenhuma tela mudou: `fixtures/` e `sim/` ficaram como estavam, sem cenário novo, e nenhum termo novo entrou no glossário. A prova de estragar sem commitar (a pasta lembrada ignorada pelo núcleo faz o teste da troca falhar) é contada na PR #259, como a spec pediu.

## Notas

- **O que o dono confere:** `docs/validation/23-first-run.md`, partes 1 a 6 e 8 a 10 em exemplos novos fora do repositório e parte 7 num Codespace, com os repos de verdade do time. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono marcar.
- **O sandbox não mudou:** ele começa com os seis repos em `ticketree.referenceRepos`; os testes do seletor esvaziam a lista, e o cenário `first-run-reference-pick` também (`fixtures/README.md`).
- **O que só o dono confere** (`docs/reference/manual-checks.md`): o aviso e a janela de pasta de verdade, o seletor de verdade (clicar fora não o fecha), a visibilidade da barra, a paleta e o primeiro uso no Codespace.
- **O caminho do instalador do CLI:** `~/.local/bin/claude` e `~/.claude/local/claude` são a decisão do dono; que o instalador de hoje use exatamente esses caminhos não foi conferido (`docs/reference/claude-code.md`).

## Fora do escopo

- Instalar o CLI do Claude ou dizer como.
- Pedir o consentimento do hook de sessão.
- Conferir se o token do ambiente alcança cada repo: isso aparece como `no access` depois do primeiro Sync.
- Clonar repos ou criar Stories.
- Workspace com mais de uma pasta raiz.

## Depende de

- `01-stories-tree`: a Stories folder e a contagem de Stories.
- `03-reference`: a lista de Reference e a view `Reference`.
