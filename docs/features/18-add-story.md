# 18: Add Story

## O que é

Você clica em "Add a Story…" no título da view `Stories`, digita a chave e a Story aparece na árvore na hora, ainda sem título, já com a cor dela. Um Claude abre na pasta da Story para você digitar o primeiro comando. Quando uma skill gravar o issue file, a linha ganha título e status sem você fazer nada.

## Como deve ser

- O título da view `Stories` tem o botão `add`, com o tooltip `Add a Story…` (C2).
- O botão abre uma caixa de texto (C12) que pede a chave da Story.
- A caixa só aceita uma issue key. Texto que não é chave mostra o motivo embaixo da caixa e não cria nada.
- Chave que já tem pasta na Stories folder, como Story ou em "Other folders", é recusada com o motivo.
- Aceita a chave, a extensão cria a pasta da Story, vazia. Não cria issue file, spec nem nota: isso é das skills.
- A Story nova recebe a próxima cor livre, na ordem do `DESIGN.md`, e a cor fica gravada na state folder.
- A linha aparece na posição do número dela, com a short key como rótulo, sem descrição e fechada. A árvore seleciona a linha nova.
- Em seguida abre uma sessão na pasta da Story, sem comando inicial. Sem o CLI do Claude, a Story é criada do mesmo jeito e aparece a explicação de `sessions-open.md`.
- Quando o issue file aparece na pasta, a linha ganha título e tooltip de status sozinha. É a atualização automática da feature 01.
- Cancelar a caixa não cria nada.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] O título da view `Stories` tem um botão de ícone `add` com o tooltip `Add a Story…`. (teste da camada fina)
- [ ] O botão abre uma caixa de texto com o título `Add a Story` e o texto de ajuda `Story key, like ACME-400`. (teste da camada fina)
- [ ] Com `ACME-400` digitado, passa a existir na Stories folder uma pasta `ACME-400` sem nenhum arquivo dentro. (teste do adaptador, com o sandbox)
- [ ] Depois disso a view tem cinco linhas no primeiro nível, nesta ordem: Story 100, Story 200, Story 300, Story 400, `Other folders`. (teste da camada fina)
- [ ] A linha nova tem o rótulo `400`, a descrição vazia, o tipo `story`, nenhum filho e começa fechada. (teste da camada fina)
- [ ] Com os dados de exemplo, em que 100, 200 e 300 já têm cor, a Story 400 recebe `ticketree.storyPink`, e uma quinta Story receberia `ticketree.storyBlue`. (teste do núcleo)
- [ ] A cor da Story 400 continua a mesma depois de reler a state folder do zero. (teste do núcleo)
- [ ] Os textos `acme`, `ACME-`, `400` e o texto vazio mostram a mensagem `Not an issue key. Example: ACME-400.` e nenhuma pasta é criada. (teste do núcleo)
- [ ] `ACME-100` mostra a mensagem `ACME-100 already exists.` e `OPS-7` mostra `OPS-7 already exists in Other folders.`; nenhuma pasta é criada nem alterada. (teste da camada fina)
- [ ] Cancelar a caixa deixa a Stories folder e a state folder como estavam. (teste da camada fina)
- [ ] Depois da criação, um terminal é aberto com a pasta `ACME-400` como pasta de trabalho, e o comando enviado não tem texto de pedido inicial. (teste da camada fina)
- [ ] Sem o CLI do Claude, a pasta `ACME-400` existe, a linha aparece e nenhum terminal é aberto. (teste da camada fina)
- [ ] Quando um issue file com o resumo `Refund flow` aparece na pasta e o vigia de arquivos avisa, o rótulo passa a `400 Refund flow`, sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [ ] O simulador tem o cenário `add-story-new`, e a captura mostra a linha `400`, sem título, com o ícone na cor rosa, entre a Story 300 e `Other folders`. (captura do simulador)

## Decisões já tomadas

- A Story entra pela chave, e a extensão cria só a pasta. Quem busca a issue e grava o issue file é a skill (ADR 0006).
- A Story aparece na hora, sem título. Esperar a skill deixaria a tela sem resposta ao clique.
- A sessão abre sem comando inicial. Não há botão para skills: o usuário digita o comando no terminal.
- A cor é da Story e é atribuída na ordem do `DESIGN.md`. A família inteira usa a mesma.
- O único dado gravado é a cor, na state folder, um dos lugares em que a extensão grava (ADR 0009).
- A sessão é o CLI num terminal, nascida na pasta da Story (ADR 0004).

## Testing Decisions

- **Validação da chave e próxima cor (núcleo):** funções puras, testadas por tabela.
- **Criação da pasta (núcleo e adaptador):** a regra usa o port de sistema de arquivos, testada em memória. O adaptador é testado contra o sandbox: a pasta nasce vazia, no lugar certo.
- **O botão, a caixa e a sessão (camada fina):** testados com a imitação do `vscode`, com a resposta da caixa roteirizada e o terminal imitado. Confere textos, mensagens de validação e a pasta de trabalho do terminal.
- **O título que chega depois:** reaproveita o vigia imitado da feature 01.
- **Não se testa:** o que a skill grava no issue file, e o CLI de verdade.
- **Só o dono testa à mão:** adicionar uma Story real no Codespace, rodar a skill de grill no terminal que abriu e ver a linha ganhar título.

## Em aberto (para o grill)

1. **Chave em minúsculas.** A conversa não disse se `acme-400` é aceito. Recomendação: aceitar e gravar em maiúsculas, porque a pasta precisa ter o nome exato que as skills procuram.
2. **Chave que já existe em "Other folders".** Recomendação: recusar, como nos critérios, e deixar o caminho para `move-under-story.md`. Criar uma Story por cima de uma pasta antiga misturaria os dois layouts.

## Fora do escopo

- Buscar a issue no rastreador ou gravar o issue file.
- Aceitar a URL da issue no lugar da chave.
- Escolher a cor à mão ou trocar a cor de uma Story.
- Registrar Sub-tasks (`19-add-existing-subtask`).
- Apagar uma Story.

## Depende de

- `01-stories-tree`: a árvore e a atualização automática.
- `02-file-identity`: a atribuição e a gravação da cor da Story.
- `sessions-open.md`: o passo de abrir a sessão. Sem ela, esta feature entrega até a linha na árvore.
