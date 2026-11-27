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
