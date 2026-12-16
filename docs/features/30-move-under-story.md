# 30: Move under a Story

## O que é

Uma pasta de ticket que ficou em "Other folders", por estar no layout antigo ou por ter nascido sem pai, pode ir para dentro de uma Story com um clique. Ela vira Sub-task daquela Story, com o plano e, se houver, o worktree funcionando no lugar novo.

## Como deve ser

- O menu de contexto de uma linha `otherFolder` cujo nome é uma issue key tem "Move under a Story…". Pasta com outro tipo de nome não tem o item.
- O item abre um seletor (C12) com as Stories da árvore, em ordem de número.
- Escolhida a Story, a pasta passa a ficar dentro da pasta dela, com o mesmo nome, e vira uma linha `subtask`. "Other folders" perde uma pasta.
- Tudo o que estava na pasta vai junto: issue file, plano e notas.
- Se há worktree dentro da pasta, ele é movido pela operação de mover do git, nunca por um mover comum de pasta. Depois da mudança ele continua ligado ao clone e utilizável.
- Se a Story já tem uma pasta com aquele nome, nada é movido e o motivo aparece.
- Se algo falha no meio, a extensão para, diz o que já foi movido e não apaga nada.
- A Story de destino precisa existir. Para criar uma, o caminho é `18-add-story`.
- Não há confirmação modal: a escolha da Story é a confirmação.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] O menu de contexto da linha `OPS-7` tem `Move under a Story…`; os das linhas `_retro` e `scratch` não têm. (teste da camada fina)
- [ ] O seletor tem o título `Move OPS-7 under a Story`, o texto de ajuda `Pick the Story` e três itens, nesta ordem: `100 Late fees on invoices`, `200 Invoice list filters`, `300 Export invoices to CSV`. (teste da camada fina)
- [ ] Escolhida a Story 300, a pasta `OPS-7` deixa de existir na raiz da Stories folder e passa a existir dentro da pasta de `ACME-300`, com o issue file e os plan tickets que tinha. (teste do adaptador, com o sandbox)
- [ ] Depois disso a Story 300 tem duas linhas `subtask`, na ordem 7, 301, e a linha `Other folders` tem a descrição `(2)`. (teste da camada fina)
- [ ] A linha nova tem o repo lido do primeiro plan ticket de `OPS-7` e a descrição `no worktree`. (teste do núcleo)
- [ ] Com um worktree de `billing-api` criado antes dentro de `OPS-7`, depois da mudança o repo lista o worktree no caminho novo, nenhuma entrada dele é marcada como quebrada, e ler o estado daquele worktree funciona. (teste do adaptador, com o sandbox)
- [ ] No mesmo caso, os arquivos alterados e o stage do worktree são os mesmos de antes da mudança. (teste do adaptador, com o sandbox)
- [ ] A mudança de uma pasta com worktree usa a operação de mover worktree do git para cada worktree, e nenhuma chamada de limpeza geral de worktrees. (teste do núcleo, com o port do git imitado registrando as chamadas)
- [ ] Se a Story escolhida já tem uma pasta `OPS-7`, aparece `300 already has OPS-7.` e nenhuma pasta muda de lugar. (teste da camada fina)
- [ ] Se mover um worktree falha, a pasta de origem continua existindo com o que ainda não foi movido, e o aviso de erro lista o que já foi. (teste do núcleo, com o port imitado falhando no segundo passo)
- [ ] Cancelar o seletor não move nada. (teste da camada fina)
- [ ] Depois da mudança, os padrões de rótulo de aba gravados nas configurações do workspace não citam mais o caminho antigo. (teste da camada fina)
- [ ] O simulador tem o cenário `move-under-story-pick`, com o seletor aberto. (captura do simulador)

## Decisões já tomadas

- O layout que vale é o aninhado. O que está fora dele fica em "Other folders" até ser movido (ADR 0001).
- Mover pasta com worktree usa a operação de mover do git. No sandbox, um mover comum seguido de limpeza apagou a ligação do worktree: os arquivos ficaram e o stage se perdeu.
- A extensão não cria a Story de destino nem consulta o rastreador para descobrir o pai (ADR 0006).
- Ticket sem pai continua em "Other folders" na primeira versão. Esta feature é o caminho para quem quiser aninhar.
- O git roda por linha de comando. Os comandos confirmados estão em `docs/reference/git-commands.md` (ADR 0008).

## Testing Decisions

- **Plano da mudança (núcleo):** uma função que, dada a pasta e a Story, devolve os passos na ordem: criar o destino, mover cada worktree, mover o resto, remover a origem vazia. Testada com ports imitados, inclusive com falha no meio.
- **A mudança de verdade (adaptador):** testada contra o sandbox, com `OPS-7` sem worktree e com um worktree criado pelo teste.
- **Menu e seletor (camada fina):** testados com a imitação do `vscode` e a resposta roteirizada.
- **Não se testa:** mover entre discos diferentes.
- **Só o dono testa à mão:** aninhar uma pasta antiga real no Codespace e rodar a skill de implementação na Sub-task movida, para conferir que as skills a encontram.

## Em aberto (para o grill)

1. **Pasta com sessão aberta.** Uma sessão nascida na pasta perde a pasta de trabalho quando ela muda de lugar. Recomendação: recusar com `Close the sessions of OPS-7 first.` enquanto houver sessão não encerrada ali.
2. **Pasta que não tem nome de issue key.** Recomendação: não oferecer o item, como nos critérios. Dentro de uma Story, uma pasta assim seria só uma nota, e isso o usuário faz pelo Explorer.
3. **Chave de outro projeto do rastreador.** `OPS-7` dentro de `ACME-300` mistura prefixos. Recomendação: permitir sem aviso; a short key `7` basta na linha e a chave inteira fica no tooltip.

## Fora do escopo

- Criar a Story de destino.
- Mover uma Sub-task de uma Story para outra, ou de volta para "Other folders".
- Transformar um ticket sem pai em Story e Sub-task dele mesmo.
- Mover várias pastas de uma vez.
- Corrigir caminhos escritos dentro do plano ou das notas.

## Depende de

- `01-stories-tree`: a linha `otherFolder` e as Stories.
- `02-file-identity`: os rótulos de aba, que precisam acompanhar o caminho novo.
- `session-state.md`: só para o item 1 de "Em aberto".
