# 26: Update picker

## O que é

Numa Story com várias Sub-tasks atrasadas, "Update…" abre uma lista para você escolher quais atualizar agora. As que não têm conflito já vêm marcadas. Você atualiza um pedaço da família sem abrir Sub-task por Sub-task, e nunca tudo às cegas.

## Como deve ser

- O menu da linha `story` (o botão `ellipsis` "More…" e o menu de contexto) ganha a entrada `Update…`.
- Ela abre um seletor (C12) de múltipla escolha, com o título `Update {shortKey da Story} with the default branch` e o texto de ajuda `Pick worktrees`.
- A lista só traz Sub-tasks daquela Story, com worktree e atrás da default, em ordem de número.
- Cada item tem o rótulo da linha da árvore (`101 billing-api`) e, na descrição, o pedaço `↓` com a prévia (`↓3 · no conflicts`).
- As sem conflito já vêm marcadas. As com conflito vêm desmarcadas, e você pode marcar sabendo o que vem.
- Sem nenhuma Sub-task para atualizar, o seletor mostra `Nothing to update.`
- Depois do OK vem uma confirmação só (C13), com uma linha por worktree escolhido.
- Os Updates rodam um por vez, cada um como no `25-update`. Se um parar em conflito, ele fica com "Abort" e "Finish", e os outros seguem.
- Não existe "update all" de um clique: o seletor sempre abre, mesmo com um item só.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] O menu da linha `story` tem a entrada `Update…`, com as reticências em U+2026. (teste da camada fina)
- [ ] Na Story 200 do sandbox, o seletor tem o título `Update 200 with the default branch`, o texto de ajuda `Pick worktrees` e aceita mais de uma escolha. (teste da camada fina)
- [ ] Na Story 200, a lista tem um item só: rótulo `201 web-app`, descrição `↓5 · conflict in 2 files`, desmarcado. A Sub-task `ACME-202`, que não está atrás da default, não aparece. (teste da camada fina, com o sandbox)
- [ ] Numa Story com duas Sub-tasks limpas e atrasadas, uma sem conflito e uma com, a sem conflito vem marcada, a com conflito vem desmarcada, e as duas aparecem em ordem crescente de número. (teste do núcleo)
- [ ] Nenhum item do seletor de uma Story é Sub-task de outra Story. (teste do núcleo)
- [ ] Numa Story sem Sub-task atrasada, o seletor mostra `Nothing to update.` e nenhuma confirmação aparece. (teste da camada fina)
- [ ] Fechar o seletor sem dar OK não muda nada e não abre confirmação. (teste da camada fina)
- [ ] Com dois itens escolhidos, aparece exatamente uma confirmação antes de qualquer merge, com uma linha de detalhe por worktree. Cancelar não muda nada. (teste da camada fina)
- [ ] Confirmando com dois itens, os dois worktrees são atualizados, e em nenhum momento há dois merges rodando. (teste do núcleo, com o port de git imitado)
- [ ] Se o primeiro para em conflito, o segundo é atualizado mesmo assim, e o primeiro fica com o merge em andamento. (teste do adaptador, com o sandbox)
- [ ] O manifesto não tem nenhum comando que atualize todas as Sub-tasks de uma Story sem abrir o seletor. (teste da camada fina)
- [ ] O simulador desenha o seletor, tem o cenário `update-picker`, e `pnpm shot` grava as duas imagens dele, como no desenho do seletor no `DESIGN.md`. (captura do simulador)

## Decisões já tomadas

- "Update…" deixa escolher o pedaço: um, alguns ou todos. Foi pedido do autor que a atualização fosse clara e granular.
- Não existe "update all" de um clique. O Update cria commit e pode abrir conflito, então a escolha é sempre explícita.
- A lista só traz as Sub-tasks daquela Story, e as sem conflito já vêm marcadas.
- A prévia aparece antes do clique, na própria lista.
- O seletor segue a regra da linha (feature 11): a Sub-task com alteração local não aparece com prévia, e nunca com `no conflicts`.
- O Update pede confirmação com resumo. Com vários worktrees, uma confirmação só, para não virar uma fila de perguntas.
- Merge e nunca rebase (ADR 0007). O seletor é o nativo do VS Code (ADR 0002).

## Testing Decisions

- **Itens do seletor (núcleo):** função pura que recebe a Story, o estado de cada worktree e a prévia, e devolve os itens em ordem, com o marcado de cada um. Testada por tabela.
- **A sequência de Updates (núcleo):** recebe os escolhidos e um port de git, e garante um por vez e a continuação depois de um conflito. Testada com port imitado.
- **Seletor e confirmação (camada fina):** testados com a imitação do `vscode`, com as respostas do usuário roteirizadas: OK, cancelar e escolha vazia.
- **Dois worktrees de verdade (adaptador):** um teste contra o sandbox, com um caso limpo e o conflito armado de `ACME-201`.
- **O simulador:** ganha o desenho do seletor, que a base não tem.
- **Não se testa:** o seletor nativo do VS Code.
- **Só o dono testa à mão:** abrir o "Update…" numa Story de verdade com três repos e conferir a lista contra o terminal.

## Em aberto (para o grill)

1. **Como aparece a Sub-task que está atrasada, mas não pode ser atualizada agora (alteração local, sessão trabalhando, clone raso)?** O seletor nativo não desabilita item. Recomendação: ela não entra na lista, e o texto de ajuda avisa quantas ficaram de fora e por quê, como em `Pick worktrees · 1 not available (local changes)`.
2. **Texto da confirmação com vários worktrees.** O `DESIGN.md` só traz o caso de um. Recomendação: título `Update 2 worktrees?` e uma linha por worktree, como `101 billing-api: 3 commits from origin/main, no conflicts expected.`
3. **Quem cria o menu "More…" da Story?** Várias features põem entradas nele. Recomendação: a primeira que chegar cria o menu, e as outras só acrescentam.

## Fora do escopo

- O Update de uma Sub-task só, com Abort, Finish e Undo (`25-update`).
- Escolher Sub-tasks de Stories diferentes numa lista só.
- As outras entradas do menu "More…": o filtro de busca e o Close Story.
- Atualizar em segundo plano.

## Depende de

- `25-update`: o Update de cada worktree.
- `11-conflict-preview`: a prévia que marca os itens.
- `01-stories-tree`: a linha `story`.
