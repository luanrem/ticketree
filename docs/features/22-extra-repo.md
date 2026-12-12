# 22: Extra repo

## O que é

A regra é um repo por Sub-task. Quando uma Sub-task precisa mexer em um segundo repo, você usa "Add extra repo…" e ela ganha outro worktree, marcado como exceção. A árvore mostra os dois, e a aba de um arquivo do repo extra diz o número da Sub-task e o repo, para não confundir com o principal.

## Como deve ser

- O menu de contexto da linha `subtask` com worktree tem "Add extra repo…".
- O fluxo é o do Start: escolher o repo e depois a branch, existente no remoto ou nova no padrão configurável. A lista de repos traz só os da lista de Reference que a Sub-task ainda não usa.
- O worktree extra nasce dentro da pasta da Sub-task, ao lado do principal, numa pasta com o nome do repo.
- O repo principal da Sub-task é o do primeiro worktree criado. Os outros são extras. Isso fica gravado na state folder. É a recomendação do item 2 de "Em aberto".
- A árvore mostra uma linha `subtask` por worktree, com a mesma short key e o repo de cada um, cada uma com os próprios indicadores, a própria branch e o próprio PR. O principal vem primeiro. É a recomendação do item 1 de "Em aberto".
- Arquivo do repo principal mantém o rótulo de aba com a short key só. Arquivo de repo extra usa a forma de extra repo de C7: short key, barra, repo.
- A sigla e a cor são as mesmas nos dois: são da Sub-task e da Story.
- O item Arquivo da status bar (C8) já diz o repo, então não muda de forma.
- As restrições do Start valem aqui: em clone raso, branch existente fica indisponível.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] O menu de contexto de `ACME-101` tem `Add extra repo…`; o de `ACME-102`, sem worktree, não tem. (teste da camada fina)
- [ ] O primeiro passo tem o título `Add extra repo to 101`, o texto de ajuda `Pick the repo` e lista cinco repos: todos os do sandbox menos `billing-api`. (teste da camada fina)
- [ ] Escolhido `web-app` com branch nova, passa a existir um worktree de `web-app` dentro da pasta de `ACME-101`, ao lado do de `billing-api`, que continua intacto. (teste do adaptador, com o sandbox)
- [ ] Depois disso a Story 100 tem três linhas `subtask`, nesta ordem e com estes rótulos: `101 billing-api`, `101 web-app`, `102 web-app`. (teste da camada fina)
- [ ] Cada uma das duas linhas de 101 tem a própria linha filha `branch`, com a branch do worktree dela. (teste da camada fina)
- [ ] A state folder guarda `billing-api` como repo principal de `ACME-101`, e isso se mantém depois de reler do zero. (teste do núcleo)
- [ ] Uma Sub-task que já tinha dois worktrees antes desta feature, sem registro de principal, tem como principal o primeiro em ordem alfabética. (teste do núcleo)
- [ ] Um arquivo `invoice.tsx` do worktree extra tem o rótulo de aba `invoice.tsx · 101/web-app`. (teste do núcleo)
- [ ] Um arquivo `late-fee.ts` do worktree principal continua com `late-fee.ts · 101`. (teste do núcleo)
- [ ] Os dois arquivos têm a sigla `01` e a mesma cor de Story. (teste da camada fina)
- [ ] Com o arquivo do repo extra ativo, o item Arquivo da status bar começa com `$(circle-filled) 101 · web-app`. (teste da camada fina)
- [ ] Com os indicadores `↓3 ●2` no principal e nenhum no extra, só a linha `101 billing-api` tem descrição e cor de atenção. (teste do núcleo)
- [ ] O simulador tem o cenário `extra-repo-tree`, com as duas linhas de 101 e as duas abas. (captura do simulador)

## Decisões já tomadas

- Um repo por Sub-task é a regra; o repo extra é exceção marcada. O inventário achou uma Sub-task real com branch em dois repos.
- A aba do repo extra diz short key e repo. Só o número deixaria duas abas iguais para arquivos de repos diferentes.
- O worktree extra fica dentro da pasta da Sub-task, como o principal (ADR 0001).
- A cor é da Story e a sigla é da Sub-task, então não mudam com o repo.
- O registro de qual repo é o principal fica na state folder, um dos lugares em que a extensão grava (ADR 0009).
- As sessões da Sub-task continuam dividindo a mesma pasta, agora com dois worktrees dentro (ADR 0004).

## Testing Decisions

- **Principal e extras (núcleo):** função pura sobre os worktrees achados e o registro da state folder, testada por tabela, incluindo o caso sem registro.
- **Rótulo de aba (núcleo):** a função da feature 02 ganha o caso de repo extra, testada por tabela.
- **Linhas da árvore (núcleo e camada fina):** o modelo com dois worktrees vira duas linhas. Testado contra o C4 e a ordem do `DESIGN.md`.
- **Criar o worktree extra (adaptador):** reaproveita o que o Start já testa no sandbox, com o caso de segundo worktree na mesma pasta.
- **Não se testa:** de novo os passos do Start, que já têm os próprios testes.
- **Só o dono testa à mão:** uma Sub-task real com dois repos, conferindo as abas no VS Code de verdade e se a skill de implementação escolhe o worktree certo pelo repo do plan ticket.

## Em aberto (para o grill)

1. **Como a árvore mostra os dois?** A conversa disse que mostra os dois, não como. Recomendação: uma linha `subtask` por worktree, como nos critérios. A alternativa, uma linha só com os repos como filhos, esconde os indicadores do segundo repo quando a linha está fechada.
2. **Quem é o principal?** Recomendação: o primeiro worktree criado, gravado na state folder. A alternativa, o repo do primeiro plan ticket, muda sozinha quando o plano é reescrito, e a aba mudaria junto.
3. **Marca de extra na linha.** Recomendação: nenhuma além do repo no rótulo. Duas linhas com a mesma short key já dizem que há exceção.

## Fora do escopo

- Três ou mais repos na mesma Sub-task têm o mesmo tratamento, mas não ganham desenho próprio.
- Remover só o worktree extra.
- Um Update, Commit ou Push que atue nos dois repos de uma vez: cada linha age no próprio worktree.
- Dizer à sessão qual worktree usar: é de `session-context.md`.
- Trocar o repo principal.

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `02-file-identity`: o rótulo de aba, a sigla e a status bar.
- `20-start-subtask`: os passos de repo e branch e a criação do worktree.
