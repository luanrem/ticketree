# 25: Update

## O que é

O Update traz a default para dentro da branch da Sub-task, com um merge, quando você decide. Antes do clique a linha já avisou se haverá conflito. Havendo, a extensão lista os arquivos e deixa abortar ou concluir. Não havendo, dá para desfazer até o próximo push.

## Como deve ser

- O botão `git-merge` "Update" aparece na linha `subtask` que está atrás da default (`↓`).
- Ele fica desabilitado em três casos, e o tooltip da linha diz qual: há alteração local no worktree, há uma sessão em `working` naquela Sub-task, ou o repo é raso.
- O clique abre a confirmação C13: a pergunta com a Sub-task e a default, quantos commits entram e o que a prévia espera.
- Sem conflito, o Update cria um commit de merge com a mensagem padrão do git. O `↓` some.
- Com conflito, o merge para no meio. Os arquivos em conflito aparecem sob a Sub-task, e a linha oferece "Abort" e "Finish".
- "Abort" devolve o worktree exatamente ao ponto de antes.
- "Finish" só fica disponível quando nenhum arquivo está mais em conflito, e conclui o commit de merge. Resolver os arquivos é com você ou com uma sessão, no editor.
- Depois de um Update concluído, a linha oferece "Undo" até o próximo push daquela branch. A extensão guarda o ponto de antes e volta para ele.
- O "Undo" não apaga alteração não comitada feita depois do Update. Se ela estiver no caminho, ele recusa.
- Nunca rebase, e não existe botão de force-push.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] A linha da Sub-task `ACME-201`, limpa e com `↓5`, tem o botão `git-merge` "Update" habilitado. A linha de `ACME-202`, sem `↓`, não tem o botão. (teste da camada fina)
- [ ] Na linha de `ACME-101`, com dois arquivos staged, o Update está desabilitado. Num worktree do repo raso `docs-site` e numa Sub-task com sessão em `working`, também. (teste do núcleo)
- [ ] Com `ACME-101` limpa (o teste comita os dois arquivos), a confirmação tem o título `Update 101 with main?`, o detalhe com as linhas `Merges 3 commits from origin/main into ACME-101-late-fee.` e `No conflicts expected.`, e o botão principal `Update`. (teste da camada fina)
- [ ] Cancelar a confirmação não muda nada: a branch fica no mesmo commit. (teste do adaptador, com o sandbox)
- [ ] Confirmar em `ACME-101` limpa cria exatamente um commit novo, com dois pais: o commit anterior da branch e o da `main` do remoto. A descrição da linha deixa de ter `↓`. (teste do adaptador, com o sandbox)
- [ ] Os commits que a branch tinha antes do Update continuam com os mesmos identificadores depois dele. (teste do adaptador, com o sandbox)
- [ ] "Undo" depois desse Update devolve a branch ao commit de antes, e a descrição volta a ter `↓3`. (teste do adaptador, com o sandbox)
- [ ] "Undo" mantém igual uma alteração não comitada feita depois do Update num arquivo que o merge não tocou. (teste do adaptador, com o sandbox)
- [ ] Depois que o teste envia a branch ao remoto, o "Undo" não é mais oferecido. (teste do núcleo)
- [ ] Confirmar em `ACME-201` deixa o repo com um merge em andamento, os 2 arquivos em conflito aparecem sob a Sub-task, e a linha oferece "Abort" e "Finish", com o "Finish" desabilitado. (teste do adaptador, com o sandbox)
- [ ] "Abort" em `ACME-201` devolve a branch ao commit de antes, sem merge em andamento e sem alteração local. (teste do adaptador, com o sandbox)
- [ ] Depois que o teste resolve os 2 arquivos, o "Finish" fica habilitado e cria um commit com dois pais. A descrição deixa de ter `↓`. (teste do adaptador, com o sandbox)
- [ ] A confirmação de `ACME-201` diz, no detalhe, que há conflito esperado em 2 arquivos. (teste da camada fina)
- [ ] O simulador tem os cenários `update-confirm` e `update-conflict`, e `pnpm shot` grava as imagens deles. (captura do simulador)

## Decisões já tomadas

- Para atualizar com a default, merge e nunca rebase. Com PR em review, o merge não exige force-push (ADR 0007).
- O Update só acontece com o seu clique e pede confirmação com resumo. Ele cria commit e pode abrir conflito.
- Fica desabilitado com alteração local: a prévia só compara o que está comitado, e o merge de verdade recusaria. No fluxo do autor o staged é o estado normal.
- Fica desabilitado com sessão trabalhando ali, para não trocar os arquivos debaixo do agente.
- Fica desabilitado em clone raso: o merge falha por falta de histórico (confirmado em sandbox).
- O Undo volta ao ponto guardado sem apagar alteração não comitada. Voltar do jeito comum do git apagaria o trabalho local.
- O commit de merge é criado por ação do usuário, nunca por uma sessão (ADR 0007). O git é chamado por linha de comando (ADR 0008), e os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **Quando o Update vale e por que não vale (núcleo):** função pura sobre o estado do worktree, o estado das sessões e o ponto guardado. Testada por tabela, incluindo quando o Undo deixa de valer.
- **Texto da confirmação (núcleo):** função pura que monta título e detalhe a partir do atraso e da prévia.
- **Merge, Abort, Finish e Undo (adaptador):** testados contra o sandbox: `ACME-101` para o caso limpo e `ACME-201` para o conflito armado.
- **Botões e confirmação (camada fina):** testados com a imitação do `vscode`. O estado da sessão vem imitado.
- **Não se testa:** o editor de conflitos do VS Code.
- **Só o dono testa à mão:** num repo de verdade, com os hooks de commit instalados, conferir se algum deles barra a mensagem padrão do merge. E fazer um Update com uma sessão do Claude aberta na mesma Sub-task.

## Em aberto (para o grill)

1. **O "Undo" vale depois de um commit novo em cima do merge?** A conversa disse "até o próximo push". Voltar ao ponto guardado jogaria fora os commits feitos depois. Recomendação: o "Undo" só é oferecido enquanto o commit de merge é o último da branch e ainda não foi enviado.
2. **Onde ficam "Abort", "Finish" e "Undo", e com que texto?** O `DESIGN.md` não tem esses botões nem o estado de merge em andamento. Recomendação: botões da linha `subtask`, `close` "Abort update", `check` "Finish update" e `discard` "Undo update", e um pedaço novo no C5, `merging · {k} files in conflict`, com gravidade Erro.
3. **Textos que faltam no `DESIGN.md`.** O motivo do Update desabilitado e o detalhe da confirmação com conflito. Recomendação: uma linha a mais no tooltip, `Update unavailable: local changes`, `Update unavailable: a session is working here` ou `Update unavailable: shallow clone`; e, na confirmação, `Conflicts expected in 2 files.` seguido de um caminho por linha.
4. **Fato a verificar: algum hook de commit barra a mensagem padrão do merge?** Se não barrar, vale a mensagem padrão do git. Se barrar, recomendação: a mensagem passa a seguir o padrão de commit configurado, com a chave da Sub-task na frente.

## Fora do escopo

- Escolher vários worktrees de uma vez (`26-update-picker`).
- Resolver conflito automaticamente.
- Fazer Pull antes do Update, ou enviar depois dele.
- Atualizar em segundo plano.

## Depende de

- `04-worktree-status`: o `↓`, o `●` e o `shallow`.
- `11-conflict-preview`: o que a confirmação espera.
- `05-changed-files`: a lista dos arquivos em conflito sob a Sub-task.
- `session-state.md`: saber se há sessão em `working`. Sem ela, essa condição não vale.
