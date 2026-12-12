# 14: Story links and notes

## O que é

Dentro de cada Story você tem, a um clique, os dois lugares para onde vai o dia todo: a issue no rastreador e o doc da Story. Logo abaixo ficam as notas da família (a spec, os ADRs, as anotações), sem precisar navegar por pastas.

## Como deve ser

- A Story ganha três linhas, nesta ordem e antes das Sub-tasks: `issueLink`, `docLink` e `notes` (ordem do C4 do `DESIGN.md`).
- `issueLink`: rótulo `Jira`, descrição com a chave inteira, e no tooltip o endereço que o clique abre. O clique abre no navegador o endereço-base da issue (`ticketree.issueUrlBase`), configurado uma vez, com uma barra só e a chave no fim. Sem endereço-base que vale, a linha não existe.
- O endereço vale quando, sem os espaços de fora, começa com `http://` ou `https://`, sem contar maiúsculas, e tem site depois. Um endereço-base preenchido que não vale é como não configurado, e o canal de saída `Ticketree` diz por quê, uma vez na ativação e uma vez a cada mudança da configuração. Mudar a configuração atualiza a árvore na hora.
- O menu de contexto de toda `subtask` (com e sem worktree, atrás do remoto e no meio de um Pull) tem `Open in Jira`, que abre o endereço da própria Sub-task. Sem endereço-base que vale, o item não aparece (chave de contexto `ticketree.issueUrlBaseValid`).
- `docLink`: rótulo `Doc`. Com link, a descrição é o nome do link (com o nome em branco, o site do endereço), o tooltip é o endereço e o clique o abre. Sem link, a descrição é `not set`, não há tooltip, e o clique faz o mesmo que o botão.
- O botão `edit` "Set doc link…" pede o endereço e depois o nome, em duas caixas de texto (C12), já preenchidas ao editar. A primeira recusa o que não é endereço que vale. Endereço vazio apaga o link. Esc em qualquer caixa não grava nada.
- Há um link de doc por Story. Ele fica na state folder, em `doc-links.json`, pela chave inteira da Story, com as regras do arquivo das cores das Stories: ilegível, a extensão avisa e nunca o apaga nem reescreve.
- `notes`: junta os arquivos da pasta da Story e das subpastas dela. Ficam fora o `ticket.md` direto na pasta da Story, toda pasta direto na pasta da Story com nome de issue (seja Sub-task dela ou não) e tudo o que é oculto, em qualquer profundidade. Os arquivos de uma pasta `tickets/` direto na pasta da Story entram. Um atalho que aponta para uma pasta fica de fora, com tudo dentro dele; um que aponta para um arquivo entra (ver "Mudanças das correções de 2026-12").
- A descrição de `notes` é `{primeiro} · {n} more`. O primeiro é o `spec.md` direto na pasta da Story, sem contar maiúsculas; senão, o primeiro na ordem do Explorer, pelo caminho relativo. Com um arquivo só, a descrição é só o caminho dele. Sem nenhum, a linha `notes` não existe. Ela começa fechada.
- Cada nota é uma linha `noteFile`. Arquivo solto mostra o nome; arquivo em subpasta mostra o caminho relativo à pasta da Story. A ordem é `spec.md` primeiro e depois a do Explorer. O clique abre o arquivo como o clique simples do Explorer: aba de prévia, no editor do tipo do arquivo.
- As três linhas se atualizam sozinhas, junto com a árvore (feature 01): uma nota criada, mudada ou apagada em qualquer profundidade relê a árvore; código salvo num worktree, não.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. Na pasta da Story `ACME-100` há `ticket.md`, `spec.md`, `notes-kickoff.md` e `docs/adr/0001-round-late-fees-per-invoice.md`; na `ACME-200`, `ticket.md` e `spec.md`; na `ACME-300`, só `ticket.md`.

### O endereço da issue

- [x] Com o endereço-base `https://tracker.example/browse/`, a Story `ACME-100` tem uma linha de tipo `issueLink`, ícone `link-external`, rótulo `Jira`, descrição `ACME-100` e tooltip `https://tracker.example/browse/ACME-100`, antes de `docLink`, de `notes` e de toda `subtask`. (teste da camada fina)
- [x] Acionar essa linha pede a abertura externa de `https://tracker.example/browse/ACME-100`, uma vez. (teste da camada fina, com a abertura externa imitada)
- [x] O endereço montado é o mesmo com ou sem barra no fim do endereço-base, e os espaços de fora são tirados. (teste do núcleo, por tabela)
- [x] Vazio vale como não configurado, sem linha no canal. `tracker.example/browse/`, `ftp://tracker.example/` e `https://` sozinho valem como não configurados, e o canal de saída recebe `ticketree.issueUrlBase is not an http or https address: {valor}`. (teste do núcleo, por tabela)
- [x] Essa linha do canal sai uma vez na ativação e uma vez a cada mudança da configuração para um valor que não vale, e não a cada leitura da árvore. (teste da camada fina)
- [x] Sem endereço-base, ou com um que não vale, nenhuma Story tem linha `issueLink` e o menu de nenhuma Sub-task oferece `Open in Jira`. (teste da camada fina)
- [x] Mudar `ticketree.issueUrlBase` relê a árvore na hora, sem recarregar a janela nem esperar a volta do foco. (teste da camada fina, com a mudança de configuração imitada)
- [x] `Open in Jira` aparece no menu de toda Sub-task (`subtask`, `subtask.noWorktree`, `subtask.behindRemote` e `subtask.running`) quando o endereço-base vale. Na `ACME-101`, pede a abertura de `https://tracker.example/browse/ACME-101`; na `ACME-102`, sem worktree, a de `https://tracker.example/browse/ACME-102`. (teste da camada fina e teste do manifesto)

### O link do doc

- [x] Uma Story sem link de doc tem a linha `docLink` com ícone `link-external`, rótulo `Doc`, descrição `not set`, sem tooltip, e o botão `edit` com o tooltip `Set doc link…`. Acionar a linha faz o mesmo que o botão. (teste da camada fina)
- [x] "Set doc link…" na `ACME-100` abre a primeira caixa com o título `Set doc link of 100`, o texto `Enter the address of the doc.` e o placeholder `https://docs.example/late-fees`, e depois a segunda, com `Enter a name for the link, or leave it blank to use the host.`. Com `https://docs.example/late-fees` e `Late fees design`, a descrição passa a `Late fees design`, o tooltip ao endereço, e o clique pede a abertura dele. (teste da camada fina, com as caixas imitadas)
- [x] Com o nome em branco, a descrição é o site do endereço (`docs.example`); o nome gravado fica em branco. (teste do núcleo e teste da camada fina)
- [x] A primeira caixa recusa, com `Enter an http or https address.` embaixo dela, o endereço que não vale pela mesma regra do endereço-base; a caixa não fecha e nada é gravado. `HTTPS://docs.example/late-fees` é aceito. (teste do núcleo por tabela e teste da camada fina)
- [x] Ao editar um link, as caixas vêm com o endereço e o nome atuais. (teste da camada fina)
- [x] Esc na primeira ou na segunda caixa não grava nada. (teste da camada fina)
- [x] "Set doc link…" com o endereço vazio apaga o link sem abrir a segunda caixa, e a descrição volta a `not set`. (teste da camada fina)
- [x] O link fica em `{pasta das Stories}/.ticketree/doc-links.json`, pela chave inteira da Story; a pasta e o arquivo só são criados quando há um link para gravar. O link sobrevive a uma nova ativação, e o da `ACME-100` não aparece na `ACME-200`. (teste do adaptador, com o sandbox, e teste do núcleo)
- [x] O link de uma Story cuja pasta sumiu continua no arquivo e volta com ela. Apagar o último link deixa o arquivo com a lista vazia. (teste do núcleo)
- [x] Arquivo ausente vale como sem links, sem aviso. Arquivo ilegível dá o aviso `Could not read the doc links.`, com `Show output`, e o canal recebe `{caminho do arquivo}: {primeira linha do erro}`; toda Story mostra `not set`, e "Set doc link…" repete o aviso sem abrir as caixas. A extensão nunca apaga nem reescreve o arquivo ilegível. (teste do núcleo e teste da camada fina)
- [x] Gravação que falha dá o aviso `Could not save the doc link.`, com `Show output`, e a linha `Doc` fica como estava. (teste da camada fina)
- [x] Depois de gravar, a árvore relê na hora; uma edição à mão no arquivo aparece na leitura seguinte. (teste da camada fina)

### As notas

- [x] Na `ACME-100`, a linha `notes` tem ícone `note`, rótulo `Notes`, descrição `spec.md · 2 more`, começa fechada e tem os filhos `spec.md`, `docs/adr/0001-round-late-fees-per-invoice.md`, `notes-kickoff.md`, nesta ordem. Numa Story com `spec.md`, `meeting.md` e `docs/adr/0001-late-fee-cap.md`, a ordem é `spec.md`, `docs/adr/0001-late-fee-cap.md`, `meeting.md`. (teste do núcleo)
- [x] Com uma nota só, a descrição é o caminho dela, sem `· 0 more` (`ACME-200`: `spec.md`). Sem nenhuma nota, a Story não tem linha `notes` (`ACME-300`). (teste do núcleo)
- [x] Só o `spec.md` direto na pasta da Story vai na frente, sem contar maiúsculas; sem ele, o primeiro na ordem do Explorer, com o caminho na descrição quando está em subpasta. (teste do núcleo)
- [x] Ficam fora o `ticket.md` direto na pasta da Story, toda pasta direto nela com nome de issue e tudo dentro, e todo arquivo e pasta oculto, em qualquer profundidade. Entram os arquivos de `tickets/` direto na pasta da Story. (teste do núcleo, com o disco em memória)
- [x] Uma pasta das notas que não se lista fica de fora, as outras notas aparecem, e o canal recebe `{caminho da pasta}: {primeira linha do erro}`, sem aviso na tela. (teste do núcleo e teste da camada fina)
- [x] Acionar um `noteFile` pede `vscode.open` com o arquivo e `{ viewColumn: ViewColumn.Active, preview: true }`. A linha tem `resourceUri` no arquivo, sem botão, descrição nem tooltip próprio. (teste da camada fina)
- [x] Uma nota criada, mudada ou apagada em qualquer profundidade relê a árvore depois do silêncio do vigia; salvar um arquivo dentro de um worktree, de uma pasta com nome de issue ou de uma pasta oculta da Story não relê. A regra é do núcleo. (teste do núcleo, por tabela, e teste da camada fina com o vigia imitado)

### O manifesto, a imitação e a tela

- [x] O manifesto declara `ticketree.issueUrlBase` (texto, padrão vazio) e os comandos `ticketree.openInJira` e `ticketree.setDocLink`, com a categoria `Ticketree` e fora da paleta, com o botão e o item de menu do C4 e do C14. (teste do manifesto)
- [x] A chave de contexto `ticketree.issueUrlBaseValid` é verdadeira quando o endereço-base vale, e muda junto com a configuração. (teste da camada fina)
- [x] A imitação do VS Code tem `window.showInputBox`, com `title`, `prompt`, `placeHolder`, `value` e `validateInput`. (teste da imitação)
- [x] O simulador tem o cenário `story-links`, e `pnpm shot` grava as duas imagens dele: a `ACME-100` com o link `Late fees design` e a `Notes` aberta, a `ACME-200` com `not set`. (captura do simulador e teste do cenário)
- [x] O `DESIGN.md`, o `docs/reference/file-formats.md`, o `docs/reference/settings.md`, o `docs/reference/vscode-api.md` e o `docs/reference/manual-checks.md` dizem o que a feature decidiu. (conferido na revisão e no fechamento)
- [x] O roteiro do dono é `docs/validation/14-story-links-and-notes.md`. (conferido na revisão)

## Decisões já tomadas

- Jira e Doc ficam dentro da Story porque são os dois lugares para onde se vai o dia todo.
- O link da issue é um endereço-base configurado uma vez, mais a chave. A extensão não consulta o rastreador (ADR 0006).
- Cada Sub-task tem o próprio link do Jira. O doc é um só, o da Story.
- O link do doc fica na state folder: é um dos lugares em que a extensão grava (ADR 0009).
- Notas ficam ao lado do worktree, nunca dentro. O que está dentro entra no stage e vai para o PR.
- O endereço-base é configuração, não fica fixo no código: a extensão vai ser exportada.

## Testing Decisions

- Um bom teste aqui confere o que sai: as linhas (tipo, rótulo, descrição, tooltip, ordem), o pedido de abertura (o endereço, as opções do `vscode.open`), o que cada caixa recebeu e o que ficou gravado no arquivo. Não confere como a lista de notas é montada por dentro.
- **Núcleo:** o endereço e a validade do endereço, por tabela; o nome mostrado do doc; a leitura, a conferência e a escrita do `doc-links.json`, no molde das cores das Stories; as notas, com o disco em memória; a regra do que relê a árvore, por tabela; as linhas das Stories.
- **Adaptador:** gravar e reler o `doc-links.json` numa pasta do sandbox.
- **Camada fina, com o VS Code de mentira:** as linhas, os comandos, as caixas, a abertura externa e a do arquivo, a chave de contexto, a mudança de configuração, os avisos e as linhas do canal. Todo teste que liga a extensão num sandbox de pasta temporária a desliga e espera o trabalho dela antes de apagar a pasta (feature 13).
- **Manifesto:** os comandos, a categoria, a paleta, o botão e o menu.
- **Imitação:** `window.showInputBox`, com teste próprio em `sim/vscode`.
- **Simulador:** o cenário `story-links`, com teste do cenário, e as duas imagens do `pnpm shot`.
- **Não se testa:** o navegador abrindo, se o endereço existe, e o conteúdo do doc.
- **Só o dono confere à mão (`docs/reference/manual-checks.md`):** abrir a issue e o doc de verdade a partir do Codespace; as duas caixas do "Set doc link…" (o texto em cinza, a mensagem de erro embaixo, o Esc); a nota abrindo em aba de prévia e a imagem no visualizador de imagem; o `Open in Jira` no botão direito; a nota nova numa subpasta funda aparecendo sem tirar o foco da janela.

## Decisões do planejamento

O planejamento (SOF-224) respondeu os três itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-08. A spec foi conferida contra a `main` de novo em 2026-12-10, na vez da feature, e nenhuma decisão deixou de valer.

1. O `ticket.md` da própria Story fica fora das notas.
2. Com o nome do doc em branco, a linha `Doc` mostra o site do endereço (`docs.example`).
3. O texto `Jira`, na linha e no `Open in Jira`, é fixo nesta versão.
4. Toda pasta com nome de issue direto na pasta da Story fica fora das notas, seja Sub-task dela ou não.
5. Arquivos e pastas ocultos (o nome começa com ponto) ficam fora das notas.
6. Os arquivos de uma pasta `tickets/` direto na pasta da Story entram nas notas.
7. Só o `spec.md` direto na pasta da Story vai na frente, sem contar maiúsculas.
8. Quando a primeira nota está numa subpasta, a descrição de `Notes` mostra o caminho.
9. Clicar numa nota abre como o clique simples do Explorer: aba de prévia, no editor do tipo do arquivo.
10. Uma nota nova numa subpasta funda aparece na hora; salvar código dentro de uma Sub-task continua sem reler a árvore.
11. Mudar o endereço-base nas configurações atualiza a árvore na hora.
12. Endereço-base sem `http://` ou `https://` vale como não configurado, e o canal de saída ganha uma linha, uma vez por mudança da configuração.
13. As linhas `Jira` e `Doc` (com link) mostram no tooltip o endereço que o clique abre; o `Doc` sem link fica sem tooltip.
14. Os textos das duas caixas são os do C12 do `DESIGN.md`, e elas vêm preenchidas ao editar.
15. Esc em qualquer caixa não grava nada.
16. A primeira caixa também recusa o endereço incompleto (`https://` sozinho), com a mesma mensagem.
17. O link do doc fica em `doc-links.json`, na state folder, com as regras do arquivo das cores das Stories.
18. `Open in Jira` aparece em toda Sub-task, inclusive a sem worktree e a que está no meio de um Pull, quando há endereço-base.
19. Cada parte é verificada onde "Testing Decisions" diz.

Decisões técnicas, confirmadas pelo dono:

- `Open in Jira` e `Set doc link…` ficam fora da paleta de comandos, como todo botão e item de linha, e levam a categoria `Ticketree`.
- O endereço leva uma barra só entre o endereço-base e a chave.
- As notas seguem a ordem do Explorer, a mesma do resto da árvore.
- A imitação do VS Code ganha a caixa de texto (`window.showInputBox`).
- A configuração `ticketree.issueUrlBase` entra com o nome e o padrão já registrados em `docs/reference/settings.md`.

Decisões técnicas da spec, decorrentes das respostas:

- **A regra do endereço que vale é uma só**, para o endereço-base e para o link do doc. Um endereço-base `https://` sozinho também não abriria nada, e a linha do canal ("is not an http or https address") serve aos dois casos.
- **"Pasta com nome de issue" é a do primeiro nível da pasta da Story**, onde ficam as Sub-tasks (ADR 0001). Uma pasta `docs/ACME-150/` mais funda não é lugar de worktree.
- **O nome em branco fica gravado em branco**, e o site é calculado na hora de mostrar: ao editar, a segunda caixa vem em branco, e trocar o endereço troca o site mostrado.
- **Com o `doc-links.json` ilegível, o "Set doc link…" avisa e não abre as caixas**, para o usuário não digitar para nada.
- **Gravação que falha deixa a linha `Doc` como estava.** Diferente das cores, o link não tem valor dado em memória; mostrar o que não se gravou faria o link sumir na próxima janela.
- **A pasta das notas que não se lista fica de fora, com uma linha no canal**, no molde da "Cópia que não se lê" do C4: uma pasta sem permissão não derruba a árvore inteira.
- **O vigia das Stories cobre a pasta em qualquer profundidade, e uma regra do núcleo (`readsStoriesAgain`) filtra o caminho.** O glob do VS Code não sabe excluir as pastas com nome de issue, e a regra fica testável sem VS Code (ADR 0003).
- **A visibilidade do `Open in Jira` vem de uma chave de contexto** (`ticketree.issueUrlBaseValid`), e não do tipo da linha: o item vale para os quatro tipos de `subtask`, e só o endereço-base decide.
- **O clique numa nota usa `vscode.open` com `preview: true` e a coluna ativa**, como o `Open` das linhas de cópia.
- **O clique nas linhas `Jira` e `Doc` com link usa um comando interno, `ticketree.openLink`**, que só pede `env.openExternal` do endereço da linha. Ele não é declarado no manifesto, e por isso não aparece na paleta.

## Mudanças das correções de 2026-12 (SOF-300)

Treze achados da revisão desta feature (SOF-288, SOF-284, SOF-290, SOF-291, SOF-283, SOF-280, SOF-286, SOF-287, SOF-289, SOF-282, SOF-285, SOF-292 e SOF-281, aprovados na triagem SOF-294) entraram na feature de correções SOF-300, que não tem documento próprio. Foram seis tickets: SOF-302 (PR #128), SOF-303 (PR #130), SOF-304 (PR #131), SOF-305 (PR #129), SOF-306 (PR #133) e SOF-307 (PR #132). Nenhuma linha, texto, ícone ou cor nova, nenhum cenário novo do simulador e nenhum roteiro novo: os dois casos que mudam a tela entraram como passos do roteiro 14 (53 e 40), que continua "Validado pelo dono: não".

1. **Atalho de pasta fica fora das notas** (SOF-288, SOF-303, PR #130). Um atalho (link simbólico) que aponta para uma pasta, em qualquer profundidade da pasta da Story, fica fora da `Notes`, com tudo dentro dele, seja qual for o destino: `docs/self`, que aponta para a própria Story, ou `billing-code`, que aponta para um repo inteiro. Antes, a leitura descia nele: um atalho em ciclo ia até o sistema dar erro (`ELOOP` ou `ENAMETOOLONG`), e um repo inteiro enchia a `Notes` de milhares de linhas. Deixar o atalho de fora não dá linha no canal nem aviso. Sem limite de profundidade, porque sem atalho a descida termina sempre. A entrada da listagem do disco ganhou a marca de link simbólico (`link`), e o tipo dela continua o do destino, para que a leitura das Stories, das Sub-tasks, dos plan tickets e de `Other folders` não mude: uma Story ou uma Sub-task que é atalho de pasta continua aparecendo. O C4 do `DESIGN.md`, regra da `notes`, diz a regra.
2. **Atalho de arquivo continua nota** (SOF-288, SOF-303). Ele entra na lista com o caminho do atalho, na ordem de sempre, e o clique entrega esse caminho ao VS Code, que abre o destino. O atalho quebrado fica como antes: o disco o lista como arquivo, e ele entra como nota.
3. **Só a nota funda de uma Story relê a árvore** (SOF-290, SOF-303, PR #130). Uma mudança dentro de uma subpasta de uma pasta da pasta das Stories que não é Story (as de `Other folders`, como `z-tickets/scratch/web-app/src/index.ts`, e a state folder, como `z-tickets/.ticketree/a/b`) não relê mais a árvore; o que está direto nela relê, como antes. A regra (`readsStoriesAgain`) olhava só o nome da pasta do primeiro nível; a segunda rodada a fez seguir a última leitura da árvore (ver "Mudanças da segunda rodada de correções"). O C4 do `DESIGN.md`, "Quando as linhas da Story se releem", diz a regra.
4. **O endereço do link do doc é lido sem os espaços de fora** (SOF-284, SOF-302, PR #128). Um `"url": " https://docs.example/late-fees "` editado à mão é lido como `https://docs.example/late-fees`, sem aviso: a linha mostra `Late fees design`, o tooltip e o clique ficam sem os espaços. A regra do endereço que vale não mudou. A leitura não reescreve o arquivo: os espaços ficam nele até a próxima gravação pelo "Set doc link…", que grava todos os links sem eles. O `docs/reference/file-formats.md` diz isso na linha do `url`.
5. **O C11 do `DESIGN.md` cita "link que não é objeto"** entre os casos que tornam o `doc-links.json` ilegível, como o `docs/reference/file-formats.md` (SOF-285, SOF-302).
6. **O clique da nota vem de um campo da linha** (SOF-289, SOF-304, PR #131). O núcleo põe na `noteFile`, e só nela, o campo `note`, com o arquivo e o jeito de abrir (coluna ativa, prévia). A camada fina monta o `vscode.open` a partir dele, sem olhar o tipo da linha. O clique continua o mesmo. Nota: depois, o campo `note` virou `fileClick` (SOF-332, PR #145), e vale também para a linha `plan`.
7. **As linhas de falha do canal saem do núcleo** (SOF-282, SOF-305, PR #129). Cada linha de falha do canal `Ticketree` que a camada fina montava com texto próprio vem de uma função do núcleo, uma por linha, em `src/core/output-lines.ts`, com teste do texto contra o C11. A camada fina só escreve a linha, e nenhum `appendLine` de `src/vscode` recebe texto montado ali. Nenhum texto mudou: todos já eram iguais aos do C11. A regra 10 do `CODING_STANDARDS.md` continua como estava.
8. **A imitação avisa a extensão quando um teste muda a configuração** (SOF-280, SOF-306, PR #133). `host.setConfiguration` dispara `workspace.onDidChangeConfiguration`, nos dois níveis, com `affectsConfiguration` como o VS Code: verdadeiro para cada chave gravada e para as seções acima dela, e falso para uma chave abaixo dela (o nome do teste, que dizia "only", foi corrigido na segunda rodada; o verdadeiro para a chave abaixo foi desfeito na terceira). `env.openExternal` da imitação ganhou teste próprio (SOF-281). Nenhum teste da suíte dependia da mudança em silêncio.
9. **Os testes do arquivo dos links não dependem da ordem** (SOF-286, SOF-287, SOF-302). Os dois testes do `doc-links.json` em `src/node/disk.test.ts` criam e apagam a pasta em cada teste. O teste da recusa e do aceite de `HTTPS://` em `src/vscode/doc-link.test.ts` virou dois, e cada um termina com as caixas fechadas.
10. **Os documentos** (SOF-292, SOF-291, SOF-283, SOF-307, PR #132). O `fixtures/README.md` registra o endereço-base das issues, o endereço e o nome do doc e o `doc-links.json` de exemplo. No roteiro 14, os passos 2 e 4 aceitam que nenhum menu apareça; o passo que mexe em `late-fee.ts` guarda uma cópia em `/tmp` e a devolve; uma frase diz que o `Open in Jira` durante um Pull é provado pelos testes; e há os dois passos novos, o do endereço com espaços e o do atalho de pasta. O roteiro 01 cita as linhas `Doc  not set` e `Notes` nos passos 4 a 6.

Decisões do dono (SOF-301, 2026-12-11):

- A lista de notas não entra em atalho de pasta, seja qual for o destino. Não há "entrar com limite".
- Um atalho que aponta para um arquivo continua aparecendo como nota.
- Deixar um atalho de pasta de fora não dá linha no canal de saída nem aviso.
- Um endereço com espaços antes ou depois, no arquivo dos links do doc, é lido sem os espaços, e não torna o arquivo ilegível.
- As linhas de falha do canal de saída passam a ser montadas no núcleo, com teste; a regra 10 fica como está.
- Dos roteiros antigos, só os passos 4 a 6 do roteiro 01 mudam, porque é o único que lista tudo o que há dentro de uma Story.
- As correções são conferidas pelos testes automáticos e por dois passos novos no roteiro 14, sem roteiro próprio.

Decisões do planejamento:

- A marca de link é um campo a mais da entrada do disco, e não um tipo novo: com um tipo novo, a leitura das Stories, das Sub-tasks e dos plan tickets, que filtra por pasta, deixaria de ver uma Story que é atalho.
- O atalho de arquivo leva o caminho do atalho, e não o do destino: o rótulo mostra onde ele está na Story, e o VS Code abre o destino a partir dele.
- O ciclo de verdade é provado com o adaptador do Node, numa pasta temporária; o disco em memória prova a regra.
- A leitura do arquivo dos links não o reescreve: a extensão nunca grava na leitura (C11).
- O campo do clique da nota leva também o jeito de abrir, porque as opções (coluna ativa, prévia) são regra do `DESIGN.md` e passam a ter teste de núcleo. Nota: depois, o campo `note` virou `fileClick` (SOF-332, PR #145), e vale também para a linha `plan`.
- Linhas do canal: uma função do núcleo por linha.

## Mudanças da segunda rodada de correções (SOF-316)

Três achados das correções acima (SOF-309, SOF-308 e SOF-310, aprovados na triagem SOF-312) entraram na feature de correções SOF-316, que não tem documento próprio. Foram dois tickets, em fila porque os dois mexem no `DESIGN.md`: SOF-319 (PR #137) e SOF-320 (PR #138). Nada muda na tela: nenhum cenário novo do simulador e nenhum passo novo no roteiro 14, que continua "Validado pelo dono: não".

1. **O vigia das Stories segue a regra de Story da leitura da árvore** (SOF-309, SOF-319, PR #137). Conta como Story a pasta do primeiro nível que a última leitura da árvore tomou como Story, pelo último trecho do caminho dela. Uma pasta com nome de issue que caiu em `Other folders`, como `OPS-7`, é tratada como as outras de `Other folders`: uma mudança dentro de uma subpasta dela não relê a árvore; o que está direto nela, e a pasta mesma, relê. Antes de a primeira leitura terminar, toda pasta com nome de issue conta como Story, como antes. Uma leitura que falha por inteiro (a que escreve `Could not read z-tickets: …`) não troca os nomes que o vigia usa; sem nenhuma leitura boa ainda, vale o nome. Uma consequência do C4: uma mudança dentro de `OPS-7/tickets/` não relê a árvore, e se o último plan ticket for apagado com a pasta `tickets/` ficando, `OPS-7` só passa a Story na volta do foco. O C4 do `DESIGN.md`, "Quando as linhas da Story se releem", e o comentário do vigia dizem a regra.
2. **O C11 lista as duas linhas `{caminho do worktree}: {primeira linha do erro}` que o canal já escrevia** (SOF-308, SOF-320, PR #138): a da leitura do status de um worktree que falha (C5, "Leitura que falhou"), a cada leitura enquanto a falha durar, e a do git que não dá as pastas do git de um worktree, pedidas de novo quando a lista de worktrees muda. O texto não mudou, e o teste das linhas de falha do núcleo confere os dois.
3. **O nome do teste do evento da configuração da imitação diz a regra que o código segue** (SOF-310, SOF-320). Perdeu o "only". Esta rodada também prendeu num teste o verdadeiro para uma chave abaixo da gravada, que a imitação dava e o VS Code não dá; a terceira rodada o desfez, e hoje a mudança afeta cada chave gravada e as seções acima dela, e não as chaves abaixo (ver "Mudanças da terceira rodada de correções").

Decisões do dono (SOF-317):

- O código segue o C4: o vigia usa a regra de Story da leitura da árvore, e não o nome da pasta.
- Antes de a primeira leitura da árvore terminar, toda pasta com nome de issue conta como Story no vigia.
- As duas linhas do status que falhou e das pastas do git mantêm o texto e passam a constar no C11.
- Dois tickets, em fila.
- Só testes automáticos, sem passo novo no roteiro de validação.

Decisão do planejamento:

- Uma leitura que falha por inteiro não troca os nomes de Story que o vigia usa: ela dá um modelo vazio, e usá-lo faria o vigia ignorar toda nota de toda Story até a próxima leitura boa.

## Mudanças da terceira rodada de correções (SOF-328)

Um achado da segunda rodada (SOF-323, aprovado na triagem SOF-325) entrou na feature de correções SOF-328, que não tem documento próprio. Foi um ticket: SOF-330 (PR #142). Nada muda na tela nem no que a extensão faz: nenhum cenário novo do simulador e nenhum passo novo no roteiro 14, que continua "Validado pelo dono: não".

1. **A imitação responde ao `affectsConfiguration` como o VS Code** (SOF-323, SOF-330, PR #142). Depois de `host.setConfiguration`, nos dois níveis, o evento dá verdadeiro para cada chave gravada e para as seções acima dela, comparando o nome inteiro até um ponto, e falso para tudo o mais. Com `demo.issueUrlBase` gravada: verdadeiro para `demo.issueUrlBase` e `demo`; falso para `demo.issueUrlBase.x` (chave abaixo), `demo.issue` (pedaço do nome sem ponto), `demo.size` (chave irmã) e `other`. Antes, a imitação dava verdadeiro para a chave abaixo, e a segunda rodada tinha prendido isso num teste; quem usa não via diferença, porque a extensão só pergunta por `ticketree.issueUrlBase` e pelas seções acima dela. O teste da imitação ganhou o caso `demo.issue`, e o nome e o comentário dizem "cada chave gravada e as seções acima dela".
2. **A regra está em `docs/reference/vscode-api.md`**, na linha "Evento de mudança da configuração", com a marca "código" (lida em `ConfigurationChangeEvent`, no fonte do VS Code), sem teste no VS Code de verdade.

Decisões do dono (SOF-329):

- A imitação dá falso para uma chave abaixo da gravada, como o VS Code; isso desfaz parte da correção 3 da segunda rodada.
- O teste ganha o caso de um pedaço do nome sem ponto, que dá falso.
- A regra fica escrita em `docs/reference/vscode-api.md`, no mesmo pedido de código.
- Basta o teste da imitação, sem prova no VS Code de verdade.
- O documento da feature 14 é corrigido no fechamento.
- Um ticket só.
- Só testes automáticos, sem passo novo no roteiro de validação.

## O que fica com o dono

O roteiro é `docs/validation/14-story-links-and-notes.md`, e as conferências à mão estão em `docs/reference/manual-checks.md`: abrir a issue e o doc de verdade a partir do Codespace, as duas caixas do "Set doc link…", a nota em aba de prévia e a imagem no visualizador, o `Open in Jira` no botão direito e a nota nova numa subpasta funda aparecendo sem tirar o foco da janela.

## Em aberto

Os três itens do grill foram respondidos (ver "Decisões do planejamento", 1 a 3). Sobram só as conferências do dono, acima.

## Fora do escopo

- Notas das Sub-tasks na árvore.
- Criar, renomear ou apagar notas pela extensão.
- Ler o título, o status ou qualquer dado ao vivo do rastreador ou do doc.
- Mais de um doc por Story.
- O link do PR (é do `16-pr-status`).
- O texto `Jira` como configuração: fica fixo nesta versão.
- Um aviso na tela para o endereço-base que não vale: só a linha no canal.

## Depende de

- `01-stories-tree`.
