# 0001: Um worktree por Sub-task, dentro da pasta dela

## Contexto

O workspace tem vários repos lado a lado e uma Stories folder. O usuário trabalha em três ou quatro Sub-tasks ao mesmo tempo, com agentes em paralelo. Com um clone só por repo, trocar de Sub-task é trocar de branch, e duas Sub-tasks do mesmo repo não coexistem. O problema que ele apontou como o mais difícil é saber de qual cópia é o arquivo aberto.

## Decisão

1. Cada Sub-task tem a própria cópia do repo: um `git worktree`, na branch dela.
2. O worktree mora dentro da pasta da Sub-task: Stories folder, pasta da Story, pasta da Sub-task, pasta com o nome do repo.
3. O clone original, no workspace root, vira a Reference: fica sempre na default branch e é somente leitura no editor.
4. Uma Sub-task é um repo, uma branch e um PR. Um segundo repo na mesma Sub-task é exceção marcada.
5. O layout é fixo na primeira versão. Só o nome da Stories folder é configurável. Um layout configurável é trabalho futuro, sem documento ainda.

## Por quê

- A branch vira consequência do lugar na árvore: quem está na pasta da Sub-task está na branch dela.
- "Isso é da default?" passa a ter resposta fixa: a Reference.
- O plano, as notas e o código ficam sob a mesma pasta em que a sessão nasce.
- É o layout que as skills do autor já gravam; a extensão só acrescenta o worktree.

## Consequências

- Notas ficam ao lado do worktree, nunca dentro: o que está dentro entra no stage e vai para o PR.
- Cada worktree tem as próprias dependências instaladas, o que custa disco.
- Mover a pasta de uma Sub-task exige a operação de mover worktree do git; um mover comum de pasta quebra a ligação.
- Copiar a Stories folder para outra máquina não leva os worktrees.
- Em clone raso, parte disso não funciona (ver `docs/reference/git-commands.md`).
- Ticket sem pai não tem lugar neste layout e fica em "Other folders".
