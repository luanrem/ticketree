# 11: Conflict preview

## O que é

Antes de clicar em Update, a linha da Sub-task já diz se a default entra sem conflito ou em quantos arquivos vai dar conflito. Você decide com a informação na frente, sem tentar para ver.

## Como deve ser

- Quando a Sub-task está atrás da default, o worktree está limpo e a prévia é conhecida, o pedaço `↓` da descrição vira `↓{n} · no conflicts` ou `↓{n} · conflict in {k} files`. Com um arquivo só, `conflict in 1 file`.
- Sem conflito, a gravidade do pedaço continua Atenção. Com conflito, passa a Erro, e o rótulo da linha fica na cor de Erro (C5).
- O tooltip da linha lista os arquivos em conflito, um por linha.
- A prévia é calculada sem tocar em nada: nem arquivo, nem stage, nem branch.
- A prévia só enxerga o que está comitado. Por isso só aparece em worktree sem alteração local. Com alteração local, a linha mostra só `↓{n}`.
- Em clone raso não há prévia.
- Sem atraso da default não há prévia.
- A prévia é recalculada depois de cada Sync daquele repo, e quando o worktree fica limpo ou ganha um commit.
- Se o cálculo falhar, a linha mostra só `↓{n}`, sem aviso.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] A linha da Sub-task `ACME-201`, limpa, tem a descrição `↓5 · conflict in 2 files ↑2`, e o rótulo usa a cor `list.errorForeground`. (teste do adaptador, com o sandbox)
- [ ] O tooltip dessa linha traz os dois caminhos em conflito do sandbox, um por linha. (teste da camada fina, com o sandbox)
- [ ] A linha da Sub-task `ACME-101`, com os dois arquivos staged, tem a descrição `↓3 ●2`, sem prévia, e o rótulo usa `list.warningForeground`. (teste do adaptador, com o sandbox)
- [ ] Depois que o teste comita os dois arquivos de `ACME-101`, a descrição passa a ser `↓3 · no conflicts ↑1`, e o rótulo continua em `list.warningForeground`. (teste do adaptador, com o sandbox)
- [ ] Um conflito em um arquivo só dá o texto `conflict in 1 file`. (teste do núcleo)
- [ ] A linha da Sub-task `ACME-202`, que não está atrás da default, não tem `no conflicts` nem `conflict in`. (teste do adaptador, com o sandbox)
- [ ] Depois de calcular a prévia de `ACME-201`, o commit da branch, o stage e os arquivos do worktree são os mesmos de antes, e não há merge em andamento. (teste do adaptador, com o sandbox)
- [ ] Um worktree criado no repo raso `docs-site` não tem `no conflicts` nem `conflict in` na descrição. (teste do adaptador, com o sandbox)
- [ ] Com `ACME-101` limpa, depois que o teste acrescenta à `main` do remoto um commit que mexe nas mesmas linhas e roda o Sync, a descrição passa a ter `↓4 · conflict in 1 file`. (teste do adaptador, com o sandbox)
- [ ] Quando o port de git imitado devolve erro no cálculo, a descrição é `↓5 ↑2`, e nenhum aviso é mostrado. (teste do núcleo)
- [ ] O simulador tem o cenário `conflict-preview`, e `pnpm shot` grava as duas imagens dele, com uma linha sem conflito e uma com conflito. (captura do simulador)

## Decisões já tomadas

- A linha diz antes do clique se a default entra com ou sem conflito. Foi um pedido do autor na segunda rodada do desenho.
- A prévia compara só o que está comitado. No fluxo do autor o trabalho fica staged, então o Update fica desabilitado com alteração local e a prévia espera o worktree ficar limpo.
- Em clone raso a prévia falha, e o merge também (confirmado em sandbox). Lá não se calcula.
- Calcular a prévia não muda nada no disco, então pode rodar em segundo plano.
- O git é chamado por linha de comando (ADR 0008). Os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **Resultado para texto e gravidade (núcleo):** função pura que recebe o atraso e o resultado da prévia e devolve o pedaço do C5 e o tooltip. Testada por tabela, incluindo singular, falha e ausência de prévia.
- **Quando recalcular (núcleo):** a regra de em quais worktrees a prévia roda (limpo, atrás da default, repo não raso). Testada com estados imitados.
- **O cálculo (adaptador):** testado contra o sandbox, que traz um conflito armado em `ACME-201`. Confere também que nada mudou no worktree.
- **Linha e tooltip (camada fina):** testados com a imitação do `vscode`.
- **Não se testa:** o merge de verdade, que é do `update.md`.
- **Só o dono testa à mão:** num clone feito com filtro de arquivos sob demanda, o cálculo precisa de rede e de credencial. Medir o tempo nos repos de verdade e conferir que a falha de rede só tira a prévia da linha.

## Em aberto (para o grill)

1. **Texto do tooltip.** O `DESIGN.md` não traz o tooltip do pedaço com prévia. Recomendação: `5 commits behind main, conflict in 2 files:` seguido de um caminho por linha, e `3 commits behind main, no conflicts expected`.
2. **O seletor do "Update…" mostra prévia para worktree com alteração local?** No desenho original, uma Sub-task com `●2` aparecia no seletor com `no conflicts`, o que contradiz "a prévia só aparece em worktree limpo". Recomendação: vale a regra do worktree limpo, e o seletor segue a linha.

## Fora do escopo

- O Update, o Abort e o Finish (`update.md`).
- O seletor de vários worktrees (`update-picker.md`).
- Prever conflito do Pull, que só faz fast-forward.
- Prever conflito entre duas Sub-tasks.

## Depende de

- `04-worktree-status`: o pedaço `↓` e a gravidade da linha.
- `09-sync`: o recálculo depois da busca.
