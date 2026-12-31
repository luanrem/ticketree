# 35: Set title

## O que é

Você dá um título a uma Story ou a uma Sub-task pela própria árvore, sem depender do issue file. Clica em "Set title…", digita, e a linha passa a mostrar o nome que você escolheu.

Hoje o título vem só do `Summary` do issue file, que uma skill grava a partir do rastreador. Uma Story ou Sub-task recém-registrada, ou de um trabalho que não tem issue, fica só com o número até alguém buscar a issue.

### O que foi visto

Fatos de 2026-12-16, no primeiro uso do dono num Codespace de trabalho. Cada fato diz de onde vem: do relato dele ou da leitura dos documentos.

- **Relato do dono.** Ele registrou a primeira Story e as Sub-tasks pela chave, num workspace sem nenhum issue file. As linhas mostram só o número.
- **Relato do dono.** Ele pediu um jeito de, quando a extensão não acha o nome sozinha, já adicionar "com o nome que eu quero".
- **Leitura dos documentos.** O rótulo da Story é `{shortKey} {título}`, e sem título é só `{shortKey}` (C4 do `DESIGN.md`). O título é a linha `Summary` do issue file (`01-stories-tree`). A extensão nunca busca a issue nem grava o issue file (ADR 0006).
- **Leitura dos documentos.** O lugar em que o usuário escolhe onde a Sub-task entra já existe: é a Story em cuja linha ele clica no `add` (`19-add-existing-subtask`). E o PR sem chave já abre uma segunda caixa que pede a chave. O que falta é só o título.

Hoje a saída é escrever um `ticket.md` à mão na pasta, com a linha `Summary`.

## Como deve ser

- A linha `story` e a linha `subtask` têm o comando "Set title…". Ele vale com e sem issue file, e com e sem worktree. No Restricted Mode ele não aparece.
- O comando abre uma caixa de texto (C12) com o título `Set title of 400`, vazia, ou já preenchida com o título digitado antes.
- O texto é gravado sem os espaços das pontas. Vazio, ou só espaços, apaga o título digitado. Esc não grava nada.
- O título digitado vale em todo lugar em que hoje vale o título lido do issue file: o rótulo da Story, o tooltip da Story e o da Sub-task, e o slug do nome de branch proposto no Start (`20-start-subtask`).
- Enquanto existe, o título digitado vale no lugar do `Summary`. Apagado, volta a valer o `Summary`; sem os dois, a linha fica só com a short key.
- O status e a data do tooltip continuam vindo só do issue file.
- Os títulos ficam na state folder, num arquivo próprio, pela chave inteira, com as regras de `doc-links.json`: ilegível, a extensão avisa e nunca o apaga nem reescreve; a gravação relê o arquivo antes e muda só a entrada do clique.
- A linha se atualiza na hora, sem recarregar a janela. Um arquivo editado à mão aparece na leitura seguinte da árvore.
- A extensão não grava o issue file, não renomeia a pasta e não escreve no rastreador.

## Critérios de aceitação

Escritos com as recomendações de "Em aberto". Cada critério diz onde é verificado.

- [x] O comando "Set title…" está no menu de contexto das linhas `story` e `subtask`, fora da paleta, e escondido no Restricted Mode. (teste do manifesto e da camada fina)
- [x] Numa Story `ACME-400` sem issue file, a caixa tem o título `Set title of 400` e vem vazia. Digitar ` Late fee rules ` e Enter muda o rótulo da linha para `400 Late fee rules` e o tooltip para `ACME-400 Late fee rules`, sem segunda linha. (teste da camada fina)
- [x] Na Story `ACME-100`, com `Summary: Late fees on invoices`, digitar `Fees` muda o rótulo para `100 Fees`, e a segunda linha do tooltip continua `In Progress, as of 2026-11-20`. Abrir a caixa de novo traz `Fees` preenchido; apagar o texto e dar Enter volta o rótulo a `100 Late fees on invoices`. (teste da camada fina)
- [x] Numa Sub-task `ACME-302` sem issue file, com o título digitado `Export totals`, o tooltip é `ACME-302 Export totals` e o rótulo continua `302`. (teste do núcleo)
- [x] No Start dessa Sub-task, o nome proposto da branch nova é `ACME-302-export-totals`. (teste do núcleo, por tabela)
- [x] O arquivo `titles.json` da state folder guarda `{ "version": 1, "titles": { "ACME-400": "Late fee rules" } }`. A pasta `.ticketree` e o arquivo só são criados quando há um título para gravar. (teste do adaptador)
- [x] A gravação relê o arquivo antes e muda só a chave do clique: os títulos das outras chaves, inclusive os de pastas que sumiram, ficam como estavam. Apagar o último deixa `"titles": {}`. Apagar um título que o arquivo não tem não grava nada. (teste do adaptador)
- [x] Arquivo ausente vale como sem títulos. Arquivo ilegível (JSON inválido, `version` desconhecida, `titles` que não é objeto, título que não é texto) dá o aviso `Could not read the titles.`, com `Show output`, as linhas ficam com o título do issue file, e a extensão não apaga nem reescreve o arquivo. (teste do adaptador e da camada fina)
- [x] Gravação que falha dá o aviso `Could not save the title.`, com `Show output`, e a linha fica como estava. (teste da camada fina)
- [x] Esc na caixa não grava nada. (teste da camada fina)
- [x] O simulador tem um cenário com a caixa e outro com a Story de título digitado. (captura do simulador)
- [x] `DESIGN.md` (C4, C11 e C12), `GLOSSARY.md`, `docs/reference/file-formats.md` (`titles.json`) e um roteiro `docs/validation/35-set-title.md` dizem o que mudou. (revisão do documento)
- [x] `pnpm test`, `pnpm lint` e `pnpm shot` passam. (verificação do GitHub)

## Decisões já tomadas

- A feature nasce de um pedido do dono em 2026-12-16, no primeiro uso num Codespace.
- A extensão não busca issue e não grava o issue file (ADR 0006). O título digitado fica em outro lugar.
- O que a extensão grava fica nos lugares do ADR 0009. A state folder é um deles.
- O nome da pasta continua sendo uma issue key (`01-stories-tree`): é o que dá a ordem, a short key e a chave do nome de branch. Para um trabalho sem issue, uma chave inventada, como `TMP-1`, já serve.

## Testing Decisions

- **Qual título vale (núcleo, por tabela):** com e sem issue file, com e sem título digitado, para Story e para Sub-task.
- **O arquivo (adaptador):** os mesmos casos de `doc-links.json`: ausente, ilegível, gravação que muda só uma chave, apagar o último.
- **Não se testa:** o desenho da caixa de texto e do menu de contexto, que são do VS Code.
- **Só o dono testa à mão:** o menu de contexto e a caixa num VS Code de verdade.

## Em aberto (para o grill, resolvido)

Todos os itens abaixo foram respondidos no planejamento (SOF-782); as respostas estão em "Decisões do planejamento".

1. **Qual título vale quando há os dois.** Recomendação: o digitado, enquanto existir, porque é o nome que o usuário escolheu. A outra saída é o `Summary` vencer assim que o issue file aparece, e o digitado valer só como provisório.
2. **Onde fica o comando.** Recomendação: o menu de contexto das duas linhas, que a `subtask` já tem. Na Story ele pode ir também para o menu "More…", quando esse menu nascer com a `26-update-picker` ou a `29-remove-worktree`.
3. **Pedir o título já ao criar.** O "Add a Story…" e o "Add existing Sub-task…" podiam abrir uma segunda caixa, opcional, com o título. Recomendação: não, para não acrescentar um passo a quem vai buscar a issue em seguida. A linha nova já fica selecionada, a um clique do "Set title…".
4. **O nome do arquivo e do campo:** `titles.json`, com `version` e `titles`, no molde de `doc-links.json`.
5. **Os textos:** `Set title…`, `Set title of 400`, o texto de ajuda `Title shown for ACME-400. Empty removes it.`, `Could not read the titles.` e `Could not save the title.`.
6. **Tamanho do título.** Recomendação: sem limite na caixa; a linha corta o que não cabe, como já faz com o `Summary`.
7. **A linha de "Other folders".** Recomendação: fora, porque ali a extensão só lista.

## Decisões do planejamento

O planejamento (SOF-782) respondeu os itens de "Em aberto" e as escolhas que o documento não fazia. O dono decidiu num cartão de 2026-12-30, com 20 perguntas, e **todas as recomendações do documento foram seguidas**. A spec (SOF-716, documento `spec`) tem o texto completo.

Os sete itens de "Em aberto":

1. **Qual título vale quando há os dois:** o digitado, enquanto existir. Apagado, volta o `Summary`; sem os dois, a linha fica só com a short key. O status e a data do tooltip continuam vindo só do issue file.
2. **Onde fica o comando:** o menu de contexto da `story` e o da `subtask`, por último (grupo `navigation@9`), fora da paleta. Na Story ele também é item do "More…", depois de `Update…`, porque o seletor repete o menu da Story. Em toda linha de Sub-task, ação rodando e as duas linhas de uma Sub-task com dois repos inclusive: dar título não mexe no worktree, e a chave é a mesma.
3. **Pedir o título ao criar:** não. O `Add a Story…` e o `Add existing Sub-task…` continuam pedindo só a chave.
4. **O arquivo:** `titles.json`, com `version` e `titles`, no molde de `doc-links.json`, pela chave inteira.
5. **Os textos:** `Set title…`, `Set title of {shortKey}`, `Title shown for {chave inteira}. Empty removes it.`, `Could not read the titles.` e `Could not save the title.`, sem mudança.
6. **Tamanho do título:** sem limite na caixa; a linha corta o que não cabe com `…`, como com o `Summary`.
7. **"Other folders":** fora. Ali a extensão só lista, e não lê `titles.json`.

Escolhas que o documento não fazia, decididas pelo dono no mesmo cartão:

- **O título digitado vale também** na sigla da aba, no item Arquivo da status bar e na linha da cópia da Sub-task na `Where am I`, e na proposta de branch do `Add extra repo…`, além do rótulo, dos tooltips e do slug do Start que o documento já listava. Uma regra só, no modelo das Stories.
- **A caixa abre vazia, sem dica**, quando não há título digitado, mesmo que o issue file tenha `Summary`. O título igual ao `Summary` é gravado assim mesmo, para não mudar se o rastreador mudar depois.
- **Nada na tela mostra de onde veio o título**: nem marca, nem linha a mais no tooltip.
- **No arquivo editado à mão**, os espaços das pontas saem e o título vazio vale como sem título, sem aviso. Só a chave exata vale: `acme-400` não acha a Story `ACME-400` e fica no arquivo, sem aviso.
- **Com o arquivo ilegível**, o clique repete o aviso `Could not read the titles.` e não abre a caixa, como o `Set doc link…`.
- **A caixa não tem `validateInput` nem `ignoreFocusOut`**, como as outras caixas da extensão: tudo é aceito, e clicar fora a fecha.
- **Cenários do simulador** com a Story `400` e `Late fee rules`, os dados do documento.
- **Caso raro, decidido no planejamento, sem pergunta:** a caixa não aceita quebra de linha. Um título editado à mão com quebra de linha vale como está escrito, sem regra própria, como qualquer outro texto do arquivo. Fica registrado para o dono rever, se quiser.

## Notas

- **Entregue em dois PRs, em fila** (os dois mexem no `DESIGN.md`): o título digitado aparece, com a leitura de `titles.json`, o aviso de leitura e o cenário `set-title-story` (SOF-793, #329); e o `Set title…`, com a gravação, a caixa, o manifesto, o "More…", o aviso de gravação e o cenário `set-title-box` (SOF-794, #330).
- **Cenários novos do simulador:** `set-title-story` (a árvore com a linha `400 Late fee rules`) e `set-title-box` (a caixa `Set title of 400` com `Late fee rules` digitado). Os dados estão em `fixtures/README.md`.
- **O roteiro do dono:** `docs/validation/35-set-title.md`, com a linha na tabela de `docs/validation/README.md`. A feature só passa a "validada" quando o dono marcar.
- **O que só o dono vê** (`docs/reference/manual-checks.md`): o `Set title…` como último item do menu de clique direito da Story e da Sub-task, o item no seletor do "More…" e a caixa num VS Code de verdade.
- **Termos novos:** "Typed title" no `GLOSSARY.md`, e a "State folder" passa a guardar `titles.json` (`docs/reference/file-formats.md` tem a seção própria).
- **Sem teste dentro de um VS Code de verdade** nesta feature.
- **Achados da feature:** SOF-797 (o disco vivo copiado em cinco testes da camada fina) e SOF-798 (o teste do `Set title…` lia o `when` à mão). Os dois foram corrigidos pela feature de correções SOF-803 (seção "Correções da feature 35", abaixo).

## Correções da feature 35 (SOF-803)

Dois achados da entrega, SOF-797 e SOF-798, aprovados na triagem com o dono (SOF-800), viraram a feature de correções SOF-803, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-803, SOF-804 (planejamento), SOF-805 (PR #334) e SOF-806 (PR #335); o fechamento é a SOF-809. As duas correções só mexem em testes, e nada muda para quem usa a extensão.

Os achados:

- **SOF-798.** O teste do manifesto (`src/vscode/manifest.test.ts`) conferia em quais linhas da view Stories o menu do clique direito mostra o `Set title…` interpretando o `when` à mão, com o mesmo lambda escrito duas vezes. O lambda ignorava o `view == ticketree.stories`, e por isso o teste podia passar ou falhar pelo motivo errado se o `when` mudasse de forma.
- **SOF-797.** O disco vivo das tabelas da camada fina, que relê o registro de arquivos a cada chamada e grava nele o que a extensão escreve, estava copiado em cinco testes (`add-story`, `add-subtask`, `doc-link`, `stories-view` e `titles`), e as cópias já diferiam entre si.

Decisões do planejamento (SOF-804), sem cartão ao dono, porque as duas correções só mexem em testes e não mudam o que ele vê ou faz nem apagam dado:

1. **O teste do `Set title…` pergunta ao simulador.** Os dois `it.each` usam uma função local, `menuShowsSetTitle(viewItem)`, que chama `rowMenuActions(manifest, 'ticketree.stories', viewItem, {})` (`sim/host/manifest.ts`) e confere se o `Set title…` está nos títulos do menu. Os nomes dos testes e as duas listas de `contextValue` não mudaram. O `when` do `Set title…` só usa `view` e `viewItem`, por isso as chaves de contexto vão vazias.
2. **Um disco vivo só, em `sim/ports/live-disk.ts`.** `createLiveDisk(files, { base, failures })`, com o teste `sim/ports/live-disk.test.ts`, ao lado de `fetched-at.ts` e `failing-git.ts`. O disco de base padrão é o do workspace de exemplo; `createMemoryDisk` entra por `base`. As falhas são criar pasta, listar um caminho e gravar um caminho, lidas do objeto `failures` a cada chamada, para o teste poder ligar a falha depois de abrir a extensão. O produto não o importa.
3. **O disco comum repassa sempre as opções do `createFolder`**, como o `DiskPort` de verdade. Antes só a cópia do `add-subtask` repassava; nenhum dos cinco testes precisou de correção no registro de arquivos por causa disso.
4. **Os dois testes do `stories-view` que fazem toda gravação falhar** continuam com o espalhamento (`{ ...disco, writeText: … }`), agora sobre o disco comum: não são cópia do disco vivo.
5. **Dois tickets em paralelo**, porque não mexem nos mesmos arquivos. **Nenhuma tela, nenhum cenário novo, nenhum roteiro de validação novo** e nenhuma linha nova no índice: o roteiro `docs/validation/35-set-title.md` segue como está.

Mudou: `src/vscode/manifest.test.ts` (SOF-805, PR #334); `sim/ports/live-disk.ts`, `sim/ports/live-disk.test.ts`, a frase do disco vivo no item 2 do `sim/README.md` e os cinco testes da camada fina que usavam a cópia (SOF-806, PR #335). A PR #335 também resolveu o achado antigo SOF-488, sobre o disco vivo repetido em `add-story` e `add-subtask`.

`DESIGN.md`, `GLOSSARY.md`, `docs/reference/` e `fixtures/README.md` não precisaram de mudança, e nenhum termo novo entrou no glossário: o disco vivo é peça de teste, e não termo do domínio.

Achados novos, para a triagem com o dono:

- **SOF-807.** O teste que confere o `Set title…` em último lugar só olha que a maior ordem do grupo `navigation` na view Stories é 9; um empate em `navigation@9` com outro item que viesse depois no `package.json` passaria. Sugestão: conferir que `rowMenuActions(...).at(-1)?.title` é o do `Set title…`.
- **SOF-808.** `src/vscode/set-title.test.ts` ainda tem a sua própria cópia do disco vivo (`liveDisk`, entrou no #330), que não estava na lista da spec. Sugestão: trocar por `createLiveDisk` com a falha de gravação, como foi feito no `doc-link`.

## Fora do escopo

- Pasta de Story ou de Sub-task com nome que não é issue key.
- Gravar, criar ou corrigir o issue file.
- Renomear ou mover a pasta.
- Digitar o status, o tipo ou o pai.
- Escrever no rastreador.
- Guardar depois o PR de uma Sub-task que já existe (item 5 de "Em aberto" da `34-start-on-existing-branch`).
- Teste num VS Code de verdade.

## Depende de

- `01-stories-tree`: as linhas `story` e `subtask`, e o título lido do issue file.
- `14-story-links-and-notes`: o molde do "Set doc link…" e de `doc-links.json`.
- `20-start-subtask`: o slug do nome de branch proposto.
