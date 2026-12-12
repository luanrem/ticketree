# 15: Plan progress

## O que é

Sob cada Sub-task, uma linha diz quanto do plano já foi feito e qual é o próximo plan ticket liberado. Você bate o olho e sabe em que ponto a implementação está, e com um clique abre o arquivo que vem a seguir.

## Como deve ser

- A Sub-task que tem plano ganha uma linha `plan`, depois de `branch` e de `pr` e antes dos arquivos alterados (ordem do C4 do `DESIGN.md`). Vale também para a Sub-task sem worktree, que com plano ganha seta e começa fechada. A linha não tem filhos nem botões.
- O plano são os arquivos diretos na pasta de plano da Sub-task cujo nome são dois dígitos, um hífen e o resto, terminando em `.md` (sem contar maiúsculas na extensão). Outros arquivos e as subpastas são ignorados. A ordem é pelo número; com o mesmo número, pelo nome, na ordem do Explorer, e os dois contam.
- Um plan ticket está feito quando tem uma linha que, sem os espaços do começo, começa com o marcador de feito, em qualquer lugar do arquivo. "Feito" quer dizer que o trabalho ficou staged, não que foi comitado, enviado ou publicado.
- Os bloqueios de um plan ticket vêm da primeira linha que começa com o marcador de bloqueio, dividida nas vírgulas e nos pontos e vírgulas. Um pedaço que começa com dois dígitos aponta para os plan tickets desse número do mesmo plano. Um pedaço terminado em `.md` (sem contar maiúsculas na extensão), sem espaço, é um caminho que parte da pasta da Sub-task e aponta para um plan ticket de outra Sub-task. `none`, em qualquer caixa e com qualquer complemento que não seja letra, quer dizer sem bloqueio, e a falta da linha também. Uma linha sem nenhum bloqueio achado é texto livre, e trava. Um número que o plano não tem, um caminho absoluto, um que sai da pasta das Stories e um arquivo que não existe ou não se lê também travam (ver "Mudanças das correções de 2026-12").
- O próximo liberado é o primeiro, na ordem do plano, que não está feito e cujos bloqueios estão todos feitos.
- A descrição segue o C4: `{feitos} of {total} done · next {NN}`. Com tudo feito, `{total} of {total} done`. Quando falta fazer e nenhum está liberado, `{feitos} of {total} done · blocked`.
- O tooltip diz o título do próximo: a primeira linha com texto do arquivo, sem os `#`, com o número. Quando o próximo depende de outra Sub-task, uma segunda linha diz `done means staged, not published`. Com tudo feito, o título do último. No caso travado, o título do primeiro plan ticket não feito e, embaixo, a linha de bloqueio dele, como o arquivo diz.
- O clique abre, em prévia e na coluna ativa, o próximo liberado. No caso travado, abre o primeiro não feito. Com tudo feito, abre o último.
- A pasta de plano e os dois marcadores são configuração (ver `docs/reference/settings.md`). Mudar qualquer configuração `ticketree.plan.*` relê a árvore na hora.
- A linha se atualiza sozinha quando um arquivo do plano muda, inclusive o plan ticket de outra Sub-task que um bloqueio aponta.
- Sem pasta de plano, ou com ela sem nenhum plan ticket, a linha `plan` não existe. A pasta que não se lista também deixa a Sub-task sem a linha, e o plan ticket que não se lê conta como não feito e travado; os dois dão uma linha no canal de saída, sem aviso na tela.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. O plano de `ACME-101` tem `01` a `04`, nenhum feito (o `02` e o `03` esperam o `01`, o `04` espera o `02`); o de `ACME-102`, sem worktree, tem `01` (sem bloqueio) e `02`, que espera `` `../ACME-101/tickets/02-expose-late-fee-in-api.md` ``; o de `ACME-201` tem `01` feito, e `02` e `03` esperando o `01`; o de `ACME-202` tem só o `01`, sem bloqueio e não feito. `ACME-301` não tem plano. `OPS-7`, em "Other folders", tem plano e fica fora.

### A linha

- [x] A Sub-task `ACME-101` tem uma linha de tipo `plan`, ícone `checklist`, rótulo `Plan` e descrição `0 of 4 done · next 01`, logo depois da linha `branch` e antes de todo `changedFile`. A linha não tem filhos nem botões. (teste da camada fina)
- [x] A Sub-task `ACME-201` mostra `1 of 3 done · next 02`. (teste do núcleo)
- [x] A Sub-task `ACME-102`, sem worktree, tem a linha `plan` com `0 of 2 done · next 01`, e passa a ter seta: começa fechada. A `ACME-301`, sem plano, continua sem seta. (teste da camada fina)
- [x] Num plano de três com os três feitos, a descrição é `3 of 3 done`, sem `next`. (teste do núcleo)
- [x] O id da linha `plan` não muda entre leituras. (teste do núcleo)

### O que é plano

- [x] Plan ticket é o arquivo direto na pasta de plano cujo nome são dois dígitos, um hífen e o resto, terminando em `.md` (sem contar maiúsculas na extensão). Um `README.md`, um `01-notes.txt`, um `1-intro.md` e uma subpasta `05-old/` não entram no total. (teste do núcleo, com o disco em memória)
- [x] Uma Sub-task sem pasta de plano, ou com a pasta sem nenhum plan ticket (vazia, ou só com um `README.md`), não tem linha `plan`. (teste do núcleo)
- [x] A ordem do plano é pelo número; com o mesmo número, pelo nome do arquivo, na ordem do Explorer. Dois arquivos com o mesmo número (`02-a.md` e `02-b.md`) contam os dois no total. (teste do núcleo)

### Feito

- [x] Um plan ticket está feito quando tem uma linha que, sem os espaços do começo, começa com o marcador de feito, em qualquer lugar do arquivo. `   **Done:** 2026-11-21` (com recuo) conta, e `**Done:**` sozinho conta. (teste do núcleo, por tabela)
- [x] O marcador só vale no começo da linha: uma frase que cita `**Done:**` no meio do texto não torna o plan ticket feito. (teste do núcleo)
- [x] Com o marcador de feito configurado como `**Completed:**`, uma linha `**Done:**` não conta e uma linha `**Completed:**` conta. (teste do núcleo)

### Os bloqueios

- [x] A linha de bloqueio é a primeira linha que, sem os espaços do começo, começa com o marcador de bloqueio. O texto dela é o que vem depois do marcador, sem os espaços de fora. (teste do núcleo)
- [x] Sem linha de bloqueio, o plan ticket não tem bloqueio. `None (can start immediately)`, `none` e `NONE.` contam como sem bloqueio; `Nonetheless …` não. (teste do núcleo, por tabela)
- [x] `01: Rotate logs older than 30 days` trava só pelo `01`; `01: Calculate the late fee, 03: Round the late fee` trava pelo `01` e pelo `03`; `` `../ACME-101/tickets/02-expose-late-fee-in-api.md` `` trava pelo arquivo. (teste do núcleo, por tabela)
- [x] Texto livre (`waiting for the design review`) deixa o plan ticket travado. (teste do núcleo)
- [x] Um bloqueio por número fica liberado quando todos os plan tickets do plano com aquele número estão feitos. Um número que nenhum plan ticket do plano tem (`05` num plano de `01` a `04`) trava. (teste do núcleo)
- [x] Um bloqueio por caminho parte da pasta da Sub-task e fica liberado quando aquele arquivo existe e tem a linha de feito, mesmo que o trabalho de lá esteja só staged. Um caminho para um arquivo que não existe, um caminho absoluto e um caminho que sai da pasta das Stories travam, e o arquivo de fora não é lido. (teste do núcleo, com o disco em memória)

### O próximo

- [x] O próximo liberado é o primeiro, na ordem do plano, que não está feito e cujos bloqueios estão todos liberados. (teste do núcleo)
- [x] Num plano em que o `02` é travado pelo `01` e nenhum está feito, o próximo é o `01`; com o `01` feito, o próximo é o `02`. (teste do núcleo)
- [x] Num plano em que o `01` está travado por fora e o `02` não tem bloqueio, o próximo é o `02`. (teste do núcleo)
- [x] No plano de `ACME-102` com o `01` feito e o `02` travado por um plan ticket de `ACME-101` que não está feito, a descrição é `1 of 2 done · blocked`. Quando aquele arquivo ganha a linha de feito, passa a `1 of 2 done · next 02`. Um plano em que dois plan tickets se esperam, ou um espera a si mesmo, fica travado. (teste do núcleo)
- [x] Com dois plan tickets de número `02`, a descrição mostra `next 02` para o primeiro pelo nome e, depois que ele é feito, `next 02` para o segundo. (teste do núcleo)

### O tooltip e o clique

- [x] O título de um plan ticket é a primeira linha com texto do arquivo, sem os `#` e os espaços do começo. Um arquivo sem nenhuma linha com texto, ou que não se lê, tem como título o nome do arquivo. (teste do núcleo)
- [x] O tooltip de `ACME-101` traz o título do plan ticket `01`, `01: Calculate the late fee of an overdue invoice`. (teste da camada fina)
- [x] Quando o próximo tem pelo menos um bloqueio por caminho, o tooltip ganha a segunda linha `done means staged, not published`; sem bloqueio por caminho, ela não existe. (teste do núcleo)
- [x] Travado, o tooltip é o título do primeiro plan ticket não feito e, embaixo, a linha de bloqueio dele como está no arquivo, sem os espaços de fora. Se esse plan ticket não se lê, o tooltip é só o nome do arquivo. (teste do núcleo)
- [x] Com tudo feito, o tooltip é o título do último plan ticket: num `ACME-201` com os três feitos, `03: Show an empty state when no invoice matches`. (teste do núcleo)
- [x] Acionar a linha de `ACME-101` pede `vscode.open` com o plan ticket `01` e `{ viewColumn: ViewColumn.Active, preview: true }`. No caso travado, pede o primeiro não feito; com tudo feito, o último. A linha não tem `resourceUri`. (teste da camada fina)

### O que não se lê

- [x] Um plan ticket que existe e não se lê conta no total, não está feito e está travado, e o canal de saída `Ticketree` recebe `{caminho do arquivo}: {primeira linha do erro}` a cada leitura, sem aviso na tela. Vale também para o arquivo de outra Sub-task apontado por um bloqueio. (teste do núcleo, com o disco em memória, e teste da camada fina)
- [x] Uma pasta de plano que não se lista deixa a Sub-task sem linha `plan`, e o canal recebe `{caminho da pasta}: {primeira linha do erro}` a cada leitura. A árvore continua; a Sub-task sem worktree fica sem repo e o rótulo mostra só a short key. (teste do núcleo e teste da camada fina)

### Quando a linha muda

- [x] Depois que um plan ticket de `ACME-101` ganha a linha de feito e o vigia de arquivos avisa, a descrição muda de `0 of 4 done · next 01` para `1 of 4 done · next 02`, sem comando do usuário. O `02` de `ACME-101` que muda também muda a linha de `ACME-102`. (teste da camada fina, com o vigia imitado)
- [x] Mudar `ticketree.plan.folder`, `ticketree.plan.repoMarker`, `ticketree.plan.doneMarker` ou `ticketree.plan.blockedByMarker` relê a árvore na hora: trocar o marcador de feito para `**Completed:**` muda `ACME-201` de `1 of 3 done · next 02` para `0 of 3 done · next 01`. Depois de mudar a pasta de plano, um arquivo salvo na pasta nova relê a árvore, e um salvo na antiga, não. (teste da camada fina, com a mudança de configuração imitada, e teste do núcleo para a regra do vigia)

### O manifesto, a tela e os documentos

- [x] O manifesto declara `ticketree.plan.doneMarker` (padrão `**Done:**`) e `ticketree.plan.blockedByMarker` (padrão `**Blocked by:**`), com as descrições da spec. Um valor vazio ou só de espaços vale o padrão. (teste do manifesto e teste do núcleo)
- [x] O simulador tem o cenário `plan-progress`, e `pnpm shot` grava as duas imagens dele com um plano em andamento (`ACME-101`), um travado (`ACME-102`, `1 of 2 done · blocked`) e um completo (`ACME-201`, `3 of 3 done`). As capturas dos outros cenários mostram a linha `Plan` e a seta da `ACME-102`. (captura do simulador e teste do cenário)
- [x] O `DESIGN.md` (C4 e C11), o `docs/reference/file-formats.md`, o `docs/reference/settings.md` e o `docs/reference/manual-checks.md` dizem o que a feature decidiu. (conferido na revisão e no fechamento)
- [x] O roteiro do dono é `docs/validation/15-plan-progress.md`. (conferido na revisão)

## Decisões já tomadas

- O plano fica sob a Sub-task, porque é o que a sessão de implementação está seguindo.
- A extensão lê o que as skills já gravam: os arquivos do plano, o marcador de feito e o de bloqueio. Ela não escreve no plano (ADR 0006).
- "Feito" significa staged, não publicado. Saber se uma biblioteca foi publicada fica fora da primeira versão; a linha mostra o bloqueio como o arquivo diz.
- A pasta de plano e os marcadores são configuração, porque são convenção do autor e a extensão vai ser exportada.
- O progresso se atualiza na hora em que os arquivos mudam, sem botão.

## Testing Decisions

- Um bom teste aqui confere o que sai: a linha (tipo, rótulo, descrição, tooltip, posição entre as irmãs, abertura), o pedido de abertura (o caminho e as opções do `vscode.open`) e as linhas do canal. Não confere como o texto do plan ticket é cortado por dentro.
- **Núcleo:** a leitura do plan ticket, por tabela, com o texto dos arquivos de `fixtures/` e com as variações da linha de feito e da de bloqueio; o nome do plan ticket e o caminho do bloqueio, por tabela; o progresso, por tabela, um caso por critério; a leitura do plano no leitor das Stories, com o disco em memória; a configuração; as linhas; a regra do vigia com a pasta de plano trocada, por tabela.
- **Camada fina, com o VS Code de mentira:** a linha, o tooltip, o clique, a releitura pelo vigia e pela mudança de configuração, e as linhas do canal. Todo teste que liga a extensão num sandbox de pasta temporária a desliga e espera o trabalho dela antes de apagar a pasta (feature 13).
- **Manifesto:** as duas configurações novas.
- **Simulador:** o cenário `plan-progress`, com teste do cenário, e as duas imagens do `pnpm shot`.
- **Não se testa:** o conteúdo do plan ticket além das linhas usadas, e se o trabalho descrito foi mesmo feito.
- **Só o dono confere à mão (`docs/reference/manual-checks.md`):** rodar a skill de implementação num plano de verdade e ver a linha avançar quando ela grava a linha de feito; o tooltip de duas linhas (travado, e o lembrete do staged); o clique abrindo o arquivo em aba de prévia; a linha mudando na hora ao trocar um marcador nas configurações. Nada roda num VS Code de verdade além do teste que já existe; o dono decidiu não acrescentar um.

## Decisões do planejamento

O planejamento (SOF-258) respondeu os dois itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-09. A spec foi conferida contra a `main` de novo em 2026-12-11, na vez da feature, e nenhuma decisão deixou de valer.

1. Um plan ticket que espera um arquivo de outra Sub-task fica liberado quando aquele arquivo ganha a linha de feito, mesmo com o trabalho só staged.
2. O tooltip lembra `done means staged, not published` só quando o próximo depende de outra Sub-task.
3. Linha de bloqueio com texto livre trava.
4. O caminho na linha de bloqueio parte da pasta da Sub-task.
5. Bloqueio que aponta para um arquivo que não existe trava, inclusive o caminho que sai da pasta das Stories.
6. Sem linha de bloqueio, o plan ticket está liberado; `none` vale em qualquer caixa.
7. Contam como bloqueio o número do começo e os depois de vírgula ou ponto e vírgula.
8. O tooltip mostra o título sem o `#`, com o número.
9. Com o plano todo feito, o tooltip mostra o título do último.
10. Travado, o tooltip mostra o título do primeiro não feito e, embaixo, a linha de bloqueio.
11. A linha de feito conta com recuo e sem nada depois do marcador.
12. Só arquivos `.md` com dois dígitos e hífen contam como plan ticket.
13. Dois plan tickets com o mesmo número contam os dois.
14. Plan ticket que não se lê conta como não feito e travado, com linha no canal; pasta de plano que não se lista deixa a Sub-task sem linha `Plan`, com linha no canal.
15. O clique abre em prévia, na coluna ativa.
16. Mudar a pasta de plano ou qualquer um dos três marcadores relê a árvore na hora.
17. Cada parte é verificada onde "Testing Decisions" diz.

Decisões técnicas da spec, decorrentes das respostas:

- **Um pedaço que não traz bloqueio não é texto livre se outro pedaço traz.** Um título com vírgula (`01: Calculate the late fee, rounded per invoice`) dividiria a linha num pedaço sem número; tratá-lo como texto livre travaria o plano por causa da pontuação do título. Texto livre é a linha inteira sem nenhum bloqueio achado.
- **Caminho é o pedaço terminado em `.md`, sem espaço, depois de tirar as crases.** Os dados de exemplo e as skills escrevem o caminho entre crases, e um título que cita um arquivo (`01: Update README.md`) começa com número e fica como bloqueio pelo número. Nota: depois, o `.md` passou a valer em qualquer caixa (correção 2 de "Mudanças das correções de 2026-12").
- **`none` só vale seguido de algo que não é letra.** `Nonetheless …` é texto livre, não "sem bloqueio".
- **Caminho absoluto trava, como o que sai da pasta das Stories.** O caminho parte da pasta da Sub-task, e o que a extensão não deve ler trava.
- **Um plano em que os plan tickets se esperam em roda fica travado.** É o que a regra do próximo dá, e o tooltip mostra a linha de bloqueio do primeiro, que é por onde se acha o erro.
- **O título é a primeira linha com texto, e o nome do arquivo quando não há nenhuma ou o arquivo não se lê.** As skills gravam o título na primeira linha; o nome do arquivo identifica o plan ticket quando não há título.
- **O lembrete do staged vale quando o próximo tem algum bloqueio por caminho.** É o jeito de "depender de outra Sub-task" que o arquivo diz.
- **A pasta de plano que não se lista deixa também o repo do plano desconhecido.** Antes, a falha derrubava a leitura da árvore inteira; a pasta é listada uma vez só.
- **A linha `plan` não tem `resourceUri`.** O ícone é `checklist` (C4), e o endereço do arquivo daria à linha o ícone do tema e as decorações do arquivo. O caminho que o clique abre vai num campo próprio.
- **A regra do vigia lê a pasta de plano da configuração da hora do evento.** A pasta das Stories que ele vigia continua a da ativação.
- **A regra nova de plan ticket vale só para a linha `Plan`.** O repo da Sub-task sem worktree continua vindo do primeiro `.md` da pasta de plano, e o que decide se uma pasta sem issue file é Story (`hasOwnPlan`) continua sendo qualquer `.md` na pasta de plano. Nota: depois, a pasta de plano que não se lista passou a contar como plano próprio (correção 1 de "Mudanças das correções de 2026-12").

Um bloqueio por caminho que aponta para um arquivo fora de toda pasta de plano (uma nota da Story, por exemplo) é lido a cada leitura da árvore, mas a mudança dele só aparece na leitura seguinte (a volta do foco ou outra mudança), se a regra do vigia não cobrir aquele caminho. Os dados de exemplo e as skills apontam sempre para plan tickets.

## Mudanças das correções de 2026-12 (SOF-363)

Sete achados da revisão desta feature (SOF-341, SOF-338, SOF-342, SOF-343, SOF-345, SOF-340 e SOF-339) entraram na feature de correções SOF-363, que não tem documento próprio. Foram três tickets, em fila porque os dois primeiros mexem no `DESIGN.md`: SOF-365 (PR #164), SOF-366 (PR #165) e SOF-367 (PR #166). Nenhuma linha, texto, ícone ou cor nova, nenhum cenário novo do simulador e nenhum passo novo no roteiro 15, que continua "Validado pelo dono: não": no caso comum nada muda na tela.

1. **Uma pasta de plano que não se lista não derruba mais a view** (SOF-341, SOF-365, PR #164). Uma pasta do primeiro nível da pasta das Stories com nome de issue e sem `ticket.md`, como `z-tickets/ACME-400/`, cuja pasta de plano (`z-tickets/ACME-400/tickets/`) não se lista, vai para `Other folders`, e o resto da árvore aparece. Antes, a falha subia até a leitura da pasta das Stories, e a view mostrava só `Could not read z-tickets: …`. O canal de saída `Ticketree` recebe `{caminho da pasta de plano}: {primeira linha do erro}`, a mesma linha da Sub-task cuja pasta de plano não se lista, uma vez por leitura; nenhum aviso na tela. A pasta de plano que se lista, ou que não existe, decide como antes. O vigia das Stories não mudou: a pasta em `Other folders` segue a regra dessas pastas, e uma permissão devolvida não gera evento de arquivo, então a pasta volta a ser decidida na volta do foco ou na próxima leitura por outro motivo. O C11 do `DESIGN.md` e o verbete `Own plan` do `GLOSSARY.md` dizem a regra.
2. **O caminho do bloqueio aceita `.md` em qualquer caixa** (SOF-338, SOF-366, PR #165). Na linha de bloqueio, o pedaço sem espaço que termina em `.md`, `.MD`, `.Md` ou `.mD` é bloqueio pelo caminho, a mesma regra do nome do plan ticket. Antes, `../ACME-101/tickets/02-x.MD` virava texto livre e travava a Sub-task para sempre. O caminho fica como está escrito, e o arquivo é procurado com esse nome. A ordem das regras não mudou: o pedaço que começa com dois dígitos continua bloqueio pelo número (`01: Update README.MD` trava só pelo `01`), e o pedaço com espaço continua sem bloqueio. A regra 3 de "A linha de bloqueio" em `docs/reference/file-formats.md` e o item "Bloqueios" do C4 do `DESIGN.md` dizem "sem contar maiúsculas na extensão".
3. **Os documentos** (SOF-342, SOF-343, SOF-345, SOF-340, SOF-339, SOF-367, PR #166). O roteiro 15 e o `docs/reference/manual-checks.md` citam os passos 9, 12 e 19 para o tooltip de duas linhas, sem o 22, cujo tooltip tem uma linha só. O passo 23 do roteiro avisa que, num terminal como `root`, a pasta continua listável e nada muda. O `fixtures/README.md` diz que o plano de `ACME-202` tem um plan ticket, nenhum feito (`Plan  0 of 1 done · next 01`), e que `OPS-7` tem plano mas fica em `Other folders`, sem linha `Plan`. O documento da feature 14 (decisão 6 das correções e a decisão de planejamento do campo do clique) e o verbete `Row` do `GLOSSARY.md` chamam o campo do clique de `fileClick`, na `noteFile` e na `plan`. O exemplo do tooltip travado da `plan` no C4 do `DESIGN.md` passou a ser o `02` de `ACME-102`, que o cenário `plan-progress` mostra: `02: Read the late fee from the invoice resource` e ``**Blocked by:** `../ACME-101/tickets/02-expose-late-fee-in-api.md` ``.

Decisões do dono (SOF-364):

- Uma pasta com nome de issue, sem issue file, cuja pasta de plano não se lista, vai para `Other folders`, com uma linha no canal de saída e sem aviso na tela.
- Um bloqueio pelo caminho termina em `.md` em qualquer caixa, a mesma regra do nome do plan ticket.
- Os acertos de documento seguem o que cada achado propõe.
- Três tickets; os dois de comportamento podiam ir em paralelo.
- Só testes automáticos do núcleo, sem passo novo no roteiro 15, sem cenário novo e sem `pnpm shot`.

Decisões do planejamento:

- A linha do canal é a mesma da Sub-task, `{caminho da pasta de plano}: {primeira linha do erro}`: um texto só para a mesma falha.
- O arquivo do bloqueio é procurado com o nome como está escrito: o disco decide se o nome bate.
- O passo 22 sai da lista do tooltip de duas linhas, em vez de virar um item de uma linha: tirar é o que conserta a lista.
- Os três tickets ficaram em fila, e não os dois primeiros em paralelo, porque os dois mexem no `DESIGN.md`.

## Fora do escopo

- Saber se o que foi feito já foi comitado, enviado ou publicado.
- Marcar um plan ticket como feito, ou editar o plano, pela extensão.
- Ler a linha de status do plan ticket.
- Mostrar cada plan ticket como uma linha da árvore.
- O plano de pastas que estão em "Other folders".
- Reler a árvore na hora quando muda `ticketree.storiesFolder` ou `ticketree.storyIssueTypes`.
- Mudar de onde vem o repo da Sub-task sem worktree (o primeiro `.md` da pasta de plano).
- Mudar o que decide se uma pasta sem issue file é Story ou ticket sem pai (`hasOwnPlan`). As correções de 2026-12 mudaram só o caso da pasta de plano que não se lista.

## Depende de

- `01-stories-tree`.
