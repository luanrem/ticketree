# Story links and notes

## O que é

Dentro de cada Story você tem, a um clique, os dois lugares para onde vai o dia todo: a issue no rastreador e o doc da Story. Logo abaixo ficam as notas da família (a spec, os ADRs, as anotações), sem precisar navegar por pastas.

## Como deve ser

- A Story ganha três linhas, nesta ordem e antes das Sub-tasks: `issueLink`, `docLink` e `notes` (ordem do C4 do `DESIGN.md`).
- `issueLink`: rótulo `Jira`, descrição com a chave inteira. O clique abre no navegador o endereço-base da issue, configurado uma vez, com a chave no fim. Sem endereço-base configurado, a linha não existe.
- O menu de contexto de uma `subtask` tem `Open in Jira`, que abre o endereço da própria Sub-task. Sem endereço-base, o item não aparece.
- `docLink`: rótulo `Doc`. Com link, a descrição é o nome do link e o clique abre o endereço. Sem link, a descrição é `not set` e o clique faz o mesmo que o botão.
- O botão `edit` "Set doc link…" pede o endereço e depois o nome, em dois passos do seletor C12. Endereço vazio apaga o link.
- Há um link de doc por Story. Ele fica guardado na state folder, não na pasta da Story.
- `notes`: junta os arquivos da pasta da Story e das subpastas dela que não são Sub-task. O issue file da Story não entra.
- A descrição de `notes` é `{primeiro} · {n} more`. O primeiro é `spec.md`, se existir; senão, o primeiro em ordem alfabética. Com um arquivo só, a descrição é só o nome dele. Sem nenhum, a linha `notes` não existe.
- Cada nota é uma linha `noteFile`. Arquivo solto mostra o nome; arquivo em subpasta mostra o caminho relativo à pasta da Story. A ordem é `spec.md` primeiro e depois alfabética. O clique abre o arquivo no editor.
- As três linhas se atualizam sozinhas, junto com a árvore (feature 01).

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Com o endereço-base `https://tracker.example/browse/`, a Story `ACME-100` tem uma linha de tipo `issueLink`, ícone `link-external`, rótulo `Jira` e descrição `ACME-100`, antes de `docLink`, de `notes` e de toda `subtask`. (teste da camada fina)
- [ ] Acionar essa linha pede a abertura externa de `https://tracker.example/browse/ACME-100`, uma vez. (teste da camada fina, com a abertura externa imitada)
- [ ] `Open in Jira` na Sub-task `ACME-101` pede a abertura de `https://tracker.example/browse/ACME-101`. (teste da camada fina)
- [ ] Sem endereço-base, nenhuma Story tem linha `issueLink` e o menu da Sub-task não oferece `Open in Jira`. (teste da camada fina)
- [ ] O endereço montado é o mesmo com ou sem barra no fim do endereço-base. (teste do núcleo)
- [ ] Uma Story sem link de doc tem a linha `docLink` com rótulo `Doc`, descrição `not set` e o botão `edit` com o tooltip `Set doc link…`. (teste da camada fina)
- [ ] Depois de "Set doc link…" com o endereço `https://docs.example/late-fees` e o nome `Late fees design`, a descrição passa a `Late fees design` e o clique pede a abertura desse endereço. (teste da camada fina, com o seletor imitado)
- [ ] O link sobrevive a uma nova ativação, lido da state folder, e o link da `ACME-100` não aparece na `ACME-200`. (teste do adaptador, com o sandbox)
- [ ] Um endereço que não começa com `http://` ou `https://` é recusado no próprio campo, com a mensagem `Enter an http or https address.`, e nada é gravado. (teste da camada fina)
- [ ] "Set doc link…" com o endereço vazio apaga o link e a descrição volta a `not set`. (teste da camada fina)
- [ ] Numa Story com `spec.md`, `meeting.md` e `docs/adr/0001-late-fee-cap.md`, a linha `notes` tem ícone `note`, rótulo `Notes`, descrição `spec.md · 2 more`, começa fechada e tem três filhos nesta ordem: `spec.md`, `docs/adr/0001-late-fee-cap.md`, `meeting.md`. (teste do núcleo)
- [ ] Com um arquivo só, a descrição é o nome dele, sem `· 0 more`. Sem `spec.md`, o primeiro é o primeiro em ordem alfabética. (teste do núcleo)
- [ ] O issue file da Story, as pastas de Sub-task e tudo o que está dentro delas nunca aparecem em `notes`. Uma Story sem nenhuma nota não tem a linha `notes`. (teste do núcleo)
- [ ] Acionar um `noteFile` pede a abertura daquele arquivo no editor. (teste da camada fina)
- [ ] O simulador tem o cenário `story-links`, e `pnpm shot` grava as duas imagens dele com as três linhas visíveis, uma Story com link de doc e outra com `not set`. (captura do simulador)

## Decisões já tomadas

- Jira e Doc ficam dentro da Story porque são os dois lugares para onde se vai o dia todo.
- O link da issue é um endereço-base configurado uma vez, mais a chave. A extensão não consulta o rastreador (ADR 0006).
- Cada Sub-task tem o próprio link do Jira. O doc é um só, o da Story.
- O link do doc fica na state folder: é um dos três lugares em que a extensão grava (ADR 0006).
- Notas ficam ao lado do worktree, nunca dentro. O que está dentro entra no stage e vai para o PR.
- O endereço-base é configuração, não fica fixo no código: a extensão vai ser exportada.

## Testing Decisions

- **Endereço da issue (núcleo):** função pura de endereço-base e chave para endereço. Testada por tabela.
- **Notas (núcleo):** função que recebe o modelo de pastas da Story e devolve a lista ordenada e a descrição. Testada com o port de sistema de arquivos em memória.
- **Link do doc (núcleo e adaptador):** ler e gravar pelo port da state folder. O teste de adaptador grava e relê numa pasta temporária do sandbox.
- **Linhas e comandos (camada fina):** testados com a imitação do `vscode`, que registra o pedido de abertura externa e responde ao seletor.
- **Não se testa:** o navegador abrindo, se o endereço existe, e o conteúdo do doc.
- **Só o dono testa à mão:** abrir a issue de verdade no Jira dele e o doc de verdade, a partir do Codespace.

## Em aberto (para o grill)

1. **O issue file da Story entra em `notes`?** O glossário diz que notas são os outros arquivos da pasta. Recomendação: fica fora; os critérios acima supõem isso.
2. **Que nome o link do doc recebe quando o usuário deixa o nome em branco?** Recomendação: o host do endereço, como `docs.example`.
3. **O rótulo `Jira` é fixo ou vira configuração?** Recomendação: fixo na primeira versão; vira configuração quando alguém usar outro rastreador.

## Fora do escopo

- Notas das Sub-tasks na árvore.
- Criar, renomear ou apagar notas pela extensão.
- Ler o título, o status ou qualquer dado ao vivo do rastreador ou do doc.
- Mais de um doc por Story.
- O link do PR (é do `pr-status.md`).

## Depende de

- `01-stories-tree`.
