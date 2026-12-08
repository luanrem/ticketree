# Shared file marker

## O que é

As sessões de uma Sub-task dividem o mesmo worktree. Quando duas delas mexem no mesmo arquivo, a linha desse arquivo na árvore ganha a marca `2 sessions`. A extensão não impede: ela avisa, para você olhar o diff antes de comitar uma mistura do trabalho das duas.

## Como deve ser

- O hook de sessão passa a registrar, na state folder, cada arquivo que uma sessão editou pelas ferramentas de edição: qual sessão e qual arquivo.
- Escrita feita por comando de shell não é registrada. A marca cobre o que o hook enxerga.
- Uma linha `changedFile` cujo arquivo foi editado por duas ou mais sessões diferentes ganha a descrição `{n} sessions`, com o número de sessões (C4 do `DESIGN.md`).
- A mesma sessão editando várias vezes conta uma vez. Sessão `ended` continua contando: a edição dela ainda está no arquivo.
- O tooltip da linha diz quais sessões, pelo nome da aba de cada uma.
- A marca dura enquanto o arquivo estiver na lista de alterados. Quando ele sai da lista, por commit ou por ter voltado ao que era, os registros dele são descartados, e uma edição nova começa a contagem do zero.
- A marca não muda a cerca: a segunda sessão continua podendo editar o arquivo.
- O botão "Open diff" da linha é o mesmo de `05-changed-files`.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Com a entrada de edição concluída de `fixtures/hooks`, de uma sessão nascida em `ACME-101`, o hook grava um registro com a sessão e o arquivo. Com a entrada de uma leitura ou de um comando de shell, não grava registro de arquivo. (teste do adaptador, com o sandbox)
- [ ] Com `src/late-fee.ts` editado por uma sessão só, a linha `changedFile` dele tem a descrição vazia. (teste do núcleo)
- [ ] Com o mesmo arquivo editado por duas sessões de `ACME-101`, a descrição é `2 sessions`. Com três, `3 sessions`. (teste do núcleo)
- [ ] Dez edições da mesma sessão no mesmo arquivo contam como uma sessão. (teste do núcleo)
- [ ] Uma das duas sessões passa a `ended` e a descrição continua `2 sessions`. (teste do núcleo)
- [ ] `src/late-fee.test.ts`, editado por uma sessão só, fica sem marca na mesma árvore em que `src/late-fee.ts` tem `2 sessions`. (teste da camada fina)
- [ ] O tooltip da linha marcada é `Edited by 101 · implement and 101 · review`. Com três sessões, os nomes são separados por vírgula e o último por `and`. (teste do núcleo)
- [ ] Um registro com o caminho absoluto do arquivo casa com a linha de caminho relativo `src/late-fee.ts` do worktree de `ACME-101`. (teste do núcleo)
- [ ] Quando o arquivo sai da lista de alterados, os registros dele são descartados. Uma edição posterior de uma sessão só deixa a linha sem marca. (teste do núcleo)
- [ ] Para uma sessão de `ACME-101`, editar um arquivo que outra sessão da mesma Sub-task já editou continua permitido pela cerca. (teste do núcleo)
- [ ] Um registro novo de arquivo faz a view anunciar mudança sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [ ] O simulador tem o cenário `shared-file`, e `pnpm shot` grava as duas imagens dele com `src/late-fee.ts` marcado com `2 sessions` e `src/late-fee.test.ts` sem marca. (captura do simulador)

## Decisões já tomadas

- Vários Claudes no mesmo repo dividem a mesma pasta. Não há cópia isolada por sessão (ADR 0004).
- Quando duas sessões tocam no mesmo arquivo, a extensão marca, não impede.
- Quem registra os arquivos editados é o hook único de sessão (ADR 0005), e o registro fica na state folder, um dos lugares em que a extensão grava (ADR 0009).
- Um `/implement` por Sub-task é a regra de uso: dois pegariam o mesmo plan ticket e misturariam o stage. As outras sessões da Sub-task analisam ou revisam.

## Testing Decisions

- **Registro de edição (núcleo):** a mesma função pura do hook de `session-state.md`, que para as ferramentas de edição devolve também o arquivo. Testada com os arquivos de `fixtures/hooks`.
- **Arquivos divididos (núcleo):** uma função pura que recebe os registros, a lista de arquivos alterados do worktree e os nomes das sessões, e devolve, por arquivo, quantas e quais sessões. Testada por tabela, incluindo o descarte.
- **Descrição e tooltip (camada fina):** testados com a imitação do `vscode`, sobre as linhas `changedFile`.
- **Gravação (adaptador):** testada com o hook rodando contra o sandbox.
- **Não se testa:** o Claude Code disparando o hook de verdade, e edições feitas por shell.
- **Só o dono testa à mão:** abrir duas sessões de verdade na mesma Sub-task, pedir às duas uma edição no mesmo arquivo e ver a marca aparecer.

## Em aberto (para o grill)

1. **Fato a verificar: o hook recebe o texto do pedido.** O aviso de um segundo `/implement` na mesma Sub-task depende disso. Se receber, a recomendação é pintar de Atenção as linhas das duas sessões e dizer no tooltip `Two sessions are running /implement on this Sub-task.`, com o nome do comando vindo de configuração. Se não receber, não há aviso, e a marca `2 sessions` é o único sinal. Este documento não tem critério para o aviso enquanto o fato não for verificado.
2. **A linha marcada muda de cor?** O desenho original mostrava a marca em âmbar. Na árvore nativa, a cor do rótulo de um arquivo alterado já é a do Git. Recomendação: não pintar; a marca fica só no texto.

## Fora do escopo

- Impedir a segunda edição, ou travar arquivo por sessão.
- Dizer qual trecho do arquivo é de qual sessão.
- Enxergar escrita feita por comando de shell.
- Marcar arquivo que duas Sub-tasks diferentes alteraram, cada uma no seu worktree.
- O aviso de segundo `/implement`, até o fato do item 1 ser verificado.

## Depende de

- `session-state.md`.
- `05-changed-files`.
- `fence.md`, só para o critério de que a marca não vira bloqueio.
