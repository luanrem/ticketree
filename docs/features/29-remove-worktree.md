# 29: Remove worktree

## O que é

Quando o código de uma Sub-task não é mais necessário no disco, você clica em "Remove worktree". Antes de apagar, a extensão mostra tudo o que seria perdido e quanto espaço volta. "Close Story" faz o mesmo para todas as Sub-tasks de uma Story. Os dois valem a qualquer momento, com ou sem PR mesclado.

## Como deve ser

- O menu de contexto da linha `subtask` com worktree tem "Remove worktree". O menu "More…" da linha `story` tem "Close Story".
- Antes de apagar vem a confirmação (C13), com um fato por linha do que seria perdido naquele worktree: arquivos com alteração local, arquivos ignorados fora da pasta de dependências, e commits não enviados.
- Se há sessão aberta que nasceu naquela Sub-task, essa é a primeira linha do detalhe.
- A última linha diz quanto de disco a remoção libera.
- Sem nada a perder, o detalhe diz isso em uma linha, e a confirmação continua valendo.
- Confirmado, o worktree é removido mesmo com alterações locais: o usuário já viu a lista.
- Depois a extensão tenta apagar a branch local, só do jeito seguro, que recusa branch com commits não mesclados. Se a branch fica, um aviso (C11) diz que ela ficou.
- Apagar à força só é oferecido quando o PR da Sub-task está mesclado, e pede outra confirmação.
- A linha volta a `no worktree`, com o botão "Start".
- O PR não é tocado. O issue file, o plano e as notas ficam onde estão. A extensão não faz limpeza geral de worktrees do repo.
- "Close Story" mostra uma confirmação só, com um bloco por Sub-task que tem worktree, e remove todos na ordem dos números.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] O menu de contexto de `ACME-101` tem `Remove worktree`; o de `ACME-102`, sem worktree, não tem. (teste da camada fina)
- [ ] A confirmação de `ACME-101` tem o título `Remove the worktree of 101?`, o botão `Remove worktree` e a linha de detalhe `2 files with local changes`. (teste da camada fina, com o sandbox)
- [ ] A de `ACME-201` tem a linha `2 commits not pushed`. (teste do adaptador, com o sandbox)
- [ ] Com um arquivo ignorado na raiz do worktree e outro dentro da pasta de dependências, o detalhe tem `1 ignored file outside node_modules` e não conta o segundo. (teste do adaptador, com o sandbox)
- [ ] Com uma sessão não encerrada nascida em `ACME-101`, a primeira linha do detalhe é `1 session is open here`. (teste do núcleo)
- [ ] A última linha do detalhe é `Frees {n} MB`, com o tamanho da pasta do worktree arredondado para o megabyte; a partir de 1024 MB, `Frees {n} GB` com uma casa decimal. (teste do núcleo)
- [ ] Num worktree limpo, enviado e sem arquivo ignorado, o detalhe é `Nothing would be lost.` seguido da linha de disco. (teste do núcleo)
- [ ] Confirmado em `ACME-101`, a pasta do worktree deixa de existir, o repo `billing-api` não lista mais aquele worktree, e o issue file e os quatro plan tickets continuam na pasta da Sub-task. (teste do adaptador, com o sandbox)
- [ ] Depois disso a linha tem a descrição `no worktree` e o botão `Start`. (teste da camada fina)
- [ ] Uma branch com commits não mesclados continua existindo no clone depois da remoção, e aparece o aviso `Branch ACME-201-invoice-filters was kept: it has commits that are not merged.` (teste do adaptador, com o sandbox)
- [ ] Uma branch já mesclada na default é apagada junto, sem pergunta extra. (teste do adaptador, com o sandbox)
- [ ] Com o PR gravado como mesclado, aparece a segunda confirmação, de título `Delete branch {nome}?` e botão `Delete branch`; com PR aberto, ausente ou sem acesso, ela não aparece e a branch fica. (teste do núcleo, com o port do `gh` imitado)
- [ ] Outro worktree do mesmo repo, de outra Sub-task, continua intacto e utilizável depois da remoção. (teste do adaptador, com o sandbox)
- [ ] Cancelar a confirmação não apaga nada. (teste da camada fina)
- [ ] "Close Story" na Story 200 mostra uma confirmação de título `Close Story 200?`, botão `Close Story`, com um bloco para 201 e outro para 202; confirmado, as duas ficam `no worktree`. (teste da camada fina, com o sandbox)
- [ ] O simulador tem o cenário `remove-worktree-confirm`, com a confirmação de `ACME-101`. (captura do simulador)

## Decisões já tomadas

- Remover vale a qualquer momento, não só depois do merge. Foi pedido do usuário.
- A lista do que se perde é conta da extensão. O teste em sandbox mostrou que o git apaga calado os arquivos ignorados e remove worktree limpo com commits não enviados.
- A pasta de dependências fica fora da lista de arquivos ignorados: ela se refaz com uma instalação.
- A confirmação diz quanto libera. O disco do ambiente do autor vive cheio, e cada worktree custa de centenas de megabytes a um gigabyte.
- Primeiro o apagar seguro da branch; à força, só com PR mesclado e confirmação.
- Sem limpeza geral de worktrees: no sandbox ela apagou a ligação de um worktree que tinha sido movido.
- O PR não é tocado e as notas ficam (ADR 0006). Remove worktree pede confirmação com resumo, como o desenho lista.

## Testing Decisions

- **Lista do que se perde e texto do disco (núcleo):** funções puras sobre o estado medido, testadas por tabela.
- **Medir e remover (adaptador):** testados contra o sandbox: alterações, ignorados dentro e fora da pasta de dependências, commits não enviados, branch mesclada e não mesclada. Os casos que o sandbox padrão não tem são montados pelo teste.
- **PR mesclado:** vem do port do `gh` imitado, com saída gravada. Sem rede.
- **Menus e confirmações (camada fina):** testados com a imitação do `vscode` e respostas roteirizadas.
- **Não se testa:** o tamanho exato em disco de um repo real.
- **Só o dono testa à mão:** remover um worktree real com `node_modules` e conferir o espaço liberado, e o "Close Story" com sessões abertas.

## Em aberto (para o grill)

1. **O que acontece com a Story na árvore depois de "Close Story"?** A conversa não decidiu. Recomendação: ela continua na árvore, fechada, como qualquer Story sem worktree, e mantém a cor. Para sumir, o usuário tira a pasta da Stories folder.
2. **O que acontece com as sessões abertas ali?** O desenho só diz que o aviso vem antes. Recomendação: a extensão avisa e não encerra nenhum terminal.
3. **Onde fica o "Remove worktree"?** O `DESIGN.md` não lista esse item. Recomendação: só no menu de contexto da `subtask`, fora dos botões da linha, para não ficar ao lado de "Commit" e "Push".

## Fora do escopo

- Apagar a pasta da Sub-task, o plano ou as notas.
- Apagar a branch no remoto, fechar ou mesclar o PR.
- Arquivar ou esconder a Story.
- Guardar as alterações em algum lugar antes de remover.
- Remover o worktree de um repo extra em separado (`22-extra-repo`).

## Depende de

- `01-stories-tree`: as linhas `story` e `subtask`.
- `04-worktree-status`: alterações locais e commits não enviados.
- `16-pr-status`: saber se o PR está mesclado. Sem ela, a branch nunca é apagada à força.
- `session-state.md`: saber se há sessão aberta. Sem ela, a linha de sessão não aparece.
