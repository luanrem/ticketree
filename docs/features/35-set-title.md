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

- [ ] O comando "Set title…" está no menu de contexto das linhas `story` e `subtask`, fora da paleta, e escondido no Restricted Mode. (teste do manifesto e da camada fina)
- [ ] Numa Story `ACME-400` sem issue file, a caixa tem o título `Set title of 400` e vem vazia. Digitar ` Late fee rules ` e Enter muda o rótulo da linha para `400 Late fee rules` e o tooltip para `ACME-400 Late fee rules`, sem segunda linha. (teste da camada fina)
- [ ] Na Story `ACME-100`, com `Summary: Late fees on invoices`, digitar `Fees` muda o rótulo para `100 Fees`, e a segunda linha do tooltip continua `In Progress, as of 2026-11-20`. Abrir a caixa de novo traz `Fees` preenchido; apagar o texto e dar Enter volta o rótulo a `100 Late fees on invoices`. (teste da camada fina)
- [ ] Numa Sub-task `ACME-302` sem issue file, com o título digitado `Export totals`, o tooltip é `ACME-302 Export totals` e o rótulo continua `302`. (teste do núcleo)
- [ ] No Start dessa Sub-task, o nome proposto da branch nova é `ACME-302-export-totals`. (teste do núcleo, por tabela)
- [ ] O arquivo `titles.json` da state folder guarda `{ "version": 1, "titles": { "ACME-400": "Late fee rules" } }`. A pasta `.ticketree` e o arquivo só são criados quando há um título para gravar. (teste do adaptador)
- [ ] A gravação relê o arquivo antes e muda só a chave do clique: os títulos das outras chaves, inclusive os de pastas que sumiram, ficam como estavam. Apagar o último deixa `"titles": {}`. Apagar um título que o arquivo não tem não grava nada. (teste do adaptador)
- [ ] Arquivo ausente vale como sem títulos. Arquivo ilegível (JSON inválido, `version` desconhecida, `titles` que não é objeto, título que não é texto) dá o aviso `Could not read the titles.`, com `Show output`, as linhas ficam com o título do issue file, e a extensão não apaga nem reescreve o arquivo. (teste do adaptador e da camada fina)
- [ ] Gravação que falha dá o aviso `Could not save the title.`, com `Show output`, e a linha fica como estava. (teste da camada fina)
- [ ] Esc na caixa não grava nada. (teste da camada fina)
- [ ] O simulador tem um cenário com a caixa e outro com a Story de título digitado. (captura do simulador)
- [ ] `DESIGN.md` (C4, C11 e C12), `GLOSSARY.md`, `docs/reference/file-formats.md` (`titles.json`) e um roteiro `docs/validation/35-set-title.md` dizem o que mudou. (revisão do documento)
- [ ] `pnpm test`, `pnpm lint` e `pnpm shot` passam. (verificação do GitHub)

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

## Em aberto (para o grill)

1. **Qual título vale quando há os dois.** Recomendação: o digitado, enquanto existir, porque é o nome que o usuário escolheu. A outra saída é o `Summary` vencer assim que o issue file aparece, e o digitado valer só como provisório.
2. **Onde fica o comando.** Recomendação: o menu de contexto das duas linhas, que a `subtask` já tem. Na Story ele pode ir também para o menu "More…", quando esse menu nascer com a `26-update-picker` ou a `29-remove-worktree`.
3. **Pedir o título já ao criar.** O "Add a Story…" e o "Add existing Sub-task…" podiam abrir uma segunda caixa, opcional, com o título. Recomendação: não, para não acrescentar um passo a quem vai buscar a issue em seguida. A linha nova já fica selecionada, a um clique do "Set title…".
4. **O nome do arquivo e do campo:** `titles.json`, com `version` e `titles`, no molde de `doc-links.json`.
5. **Os textos:** `Set title…`, `Set title of 400`, o texto de ajuda `Title shown for ACME-400. Empty removes it.`, `Could not read the titles.` e `Could not save the title.`.
6. **Tamanho do título.** Recomendação: sem limite na caixa; a linha corta o que não cabe, como já faz com o `Summary`.
7. **A linha de "Other folders".** Recomendação: fora, porque ali a extensão só lista.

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
