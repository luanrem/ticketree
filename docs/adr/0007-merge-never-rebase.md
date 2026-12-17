# 0007: Atualizar com merge, sem force-push; commit e push só por ação do usuário

## Contexto

As branches das Sub-tasks ficam atrás da default e têm PR em revisão. Um push pode publicar um pacote. Há agentes editando os worktrees.

## Decisão

1. Trazer a default para a branch da Sub-task é sempre um merge. Não há rebase.
2. Não existe botão de force-push.
3. O Push envia sempre para a branch de mesmo nome no remoto.
4. Commit e push são ações do usuário, por botão com confirmação ou por comando copiado. Uma sessão nunca comita, envia nem mescla; a cerca recusa.
5. Em segundo plano, a extensão só muda o que ninguém edita: busca, e avanço da Reference limpa. O que o usuário ou um agente está editando só muda com clique.
6. Não existe "atualizar tudo" de um clique: o usuário escolhe os worktrees.

## Por quê

- Com PR em revisão, merge não exige force-push nem reescreve o que o revisor já viu.
- Um push errado tem custo alto e não se desfaz.
- O usuário quer ser quem confirma cada commit.

## Consequências

- O histórico das branches ganha commits de merge.
- Um Update concluído pode ser desfeito enquanto não foi enviado, porque a extensão guarda o ponto de antes.
- A sessão faz o stage e sugere a mensagem; o usuário comita.

## Emenda (feature 25): o Finish update

A decisão acima não muda. O item 4 pede confirmação ou comando copiado para commit e push; o botão "Finish update" é a única exceção, e fica escrita aqui para ninguém tomá-la por violação do item, nem "corrigi-la" com uma confirmação.

- **O que ele faz sem confirmação.** O "Finish update" comita num clique, sem modal. Só existe com um merge em andamento e nenhum arquivo em conflito, e o clique relê o worktree antes de agir: sem merge em andamento, ele não comita (um `commit --no-edit` fora de merge criaria um commit comum com o que está no stage). Faz só o commit de merge (`git commit --no-edit`), com a mensagem padrão do git e os hooks do repo; um hook que barra o commit deixa o merge em andamento e vira o aviso `Finish failed in…`.
- **Por quê.** Ele conclui um merge que o usuário já decidiu: pela confirmação do Update, ou pelo `git merge` que ele mesmo rodou no terminal. O que está no stage do merge é o que entra no commit. Pedir confirmação de novo não protegeria nada: o merge não se envia por este botão. Quando foi o Update que começou o merge, o "Undo update" o desfaz enquanto o commit de merge é o último da branch e não foi enviado; um merge começado no terminal não ganha o Undo.
- **O que continua pedindo confirmação.** Todo outro commit e todo push continuam por botão com confirmação ou por comando copiado. O Abort e o Undo confirmam. Uma sessão continua sem comitar, enviar nem mesclar; a cerca recusa.
