# 15: Plan progress

## O que é

Sob cada Sub-task, uma linha diz quanto do plano já foi feito e qual é o próximo plan ticket liberado. Você bate o olho e sabe em que ponto a implementação está, e com um clique abre o arquivo que vem a seguir.

## Como deve ser

- A Sub-task que tem plano ganha uma linha `plan`, depois de `branch` e de `pr` e antes dos arquivos alterados (ordem do C4 do `DESIGN.md`). Vale também para a Sub-task sem worktree.
- O plano são os arquivos da pasta de plano da Sub-task cujo nome começa com dois dígitos e hífen. Outros arquivos da pasta são ignorados.
- Um plan ticket está feito quando tem uma linha que começa com o marcador de feito. "Feito" quer dizer que o trabalho ficou staged, não que foi comitado, enviado ou publicado.
- Os bloqueios de um plan ticket vêm da linha que começa com o marcador de bloqueio. Números de dois dígitos apontam para plan tickets do mesmo plano. Um caminho que termina em `.md` aponta para um plan ticket de outra Sub-task. `None`, com qualquer complemento, quer dizer sem bloqueio.
- O próximo liberado é o primeiro, em ordem de número, que não está feito e cujos bloqueios estão todos feitos.
- A descrição segue o C4: `{feitos} of {total} done · next {NN}`. Com tudo feito, `{total} of {total} done`. Quando falta fazer e nenhum está liberado, `{feitos} of {total} done · blocked`.
- O tooltip diz o título do próximo. No caso travado, repete a linha de bloqueio do primeiro plan ticket não feito, como o arquivo diz.
- O clique abre o próximo liberado. No caso travado, abre o primeiro não feito. Com tudo feito, abre o último.
- A pasta de plano e os dois marcadores são configuração (ver `docs/reference/settings.md`).
- A linha se atualiza sozinha quando um arquivo do plano muda.
- Sem pasta de plano, ou com ela sem nenhum plan ticket, a linha `plan` não existe.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] A Sub-task `ACME-101` tem uma linha de tipo `plan`, ícone `checklist`, rótulo `Plan` e descrição `0 of 4 done · next 01`, logo depois da linha `branch`. (teste da camada fina)
- [ ] A Sub-task `ACME-201`, com o primeiro de três feito, mostra `1 of 3 done · next 02`. (teste do núcleo)
- [ ] A Sub-task `ACME-102`, sem worktree, tem a linha `plan` com `0 of 2 done · next 01`. (teste da camada fina)
- [ ] Num plano de três com os três feitos, a descrição é `3 of 3 done`, sem `next`. (teste do núcleo)
- [ ] No plano de `ACME-102` com o `01` feito e o `02` travado por um plan ticket de `ACME-101` que não está feito, a descrição é `1 of 2 done · blocked`. Quando aquele arquivo ganha a linha de feito, passa a `1 of 2 done · next 02`. (teste do núcleo)
- [ ] Num plano em que o `01` está travado por fora e o `02` não tem bloqueio, o próximo é o `02`. (teste do núcleo)
- [ ] Num plano em que o `02` é travado pelo `01` e nenhum está feito, o próximo é o `01`; com o `01` feito, o próximo é o `02`. (teste do núcleo)
- [ ] `None (can start immediately)` na linha de bloqueio conta como sem bloqueio. (teste do núcleo)
- [ ] O marcador de feito só vale no começo de uma linha. Uma frase que cita o marcador no meio do texto não torna o plan ticket feito. (teste do núcleo)
- [ ] Um arquivo `README.md` na pasta de plano não entra no total. (teste do núcleo)
- [ ] Com o marcador de feito configurado como `**Completed:**`, uma linha `**Done:**` não conta e uma linha `**Completed:**` conta. (teste do núcleo)
- [ ] Uma Sub-task sem pasta de plano, ou com a pasta vazia, não tem linha `plan`. (teste do núcleo)
- [ ] Acionar a linha de `ACME-101` pede a abertura do plan ticket `01` no editor. No caso travado, pede o primeiro não feito. Com tudo feito, pede o último. (teste da camada fina)
- [ ] Depois que um plan ticket de `ACME-101` ganha a linha de feito e o vigia de arquivos avisa, a descrição muda de `0 of 4 done · next 01` para `1 of 4 done · next 02`, sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [ ] O tooltip de `ACME-101` traz o título do plan ticket `01`, como escrito na primeira linha do arquivo. (teste da camada fina)
- [ ] O simulador tem o cenário `plan-progress`, e `pnpm shot` grava as duas imagens dele com um plano em andamento, um travado e um completo. (captura do simulador)

## Decisões já tomadas

- O plano fica sob a Sub-task, porque é o que a sessão de implementação está seguindo.
- A extensão lê o que as skills já gravam: os arquivos do plano, o marcador de feito e o de bloqueio. Ela não escreve no plano (ADR 0006).
- "Feito" significa staged, não publicado. Saber se uma biblioteca foi publicada fica fora da primeira versão; a linha mostra o bloqueio como o arquivo diz.
- A pasta de plano e os marcadores são configuração, porque são convenção do autor e a extensão vai ser exportada.
- O progresso se atualiza na hora em que os arquivos mudam, sem botão.

## Testing Decisions

- **Leitura do plan ticket (núcleo):** função pura de texto para número, título, feito e bloqueios. Testada com os arquivos de `fixtures/` e com variações de formato da linha de bloqueio.
- **Progresso (núcleo):** função pura que recebe os plan tickets de uma Sub-task e os de quem a trava, e devolve feitos, total, próximo e estado. Testada por tabela, um caso por critério.
- **Leitura da pasta (núcleo, com port):** usa o port de sistema de arquivos da feature 01, em memória nos testes.
- **Linha e clique (camada fina):** testados com a imitação do `vscode`, conferindo os campos da linha e o pedido de abertura.
- **Não se testa:** o conteúdo do plan ticket além das linhas usadas, e se o trabalho descrito foi mesmo feito.
- **Só o dono testa à mão:** rodar a skill de implementação num plano de verdade e ver a linha avançar quando ela grava a linha de feito.

## Em aberto (para o grill)

1. **Bloqueio por plan ticket de outra Sub-task: libera quando aquele arquivo tem a linha de feito, mesmo sem publicação?** Recomendação: sim, e o tooltip da linha avisa `done means staged, not published`. Os critérios acima supõem isso.
2. **O que fazer quando a linha de bloqueio tem texto que não é número, caminho nem `None`?** O formato é livre. Recomendação: tratar como travado e mostrar o texto no tooltip, para o erro aparecer em vez de sumir.

## Fora do escopo

- Saber se o que foi feito já foi comitado, enviado ou publicado.
- Marcar um plan ticket como feito, ou editar o plano, pela extensão.
- Ler a linha de status do plan ticket.
- Mostrar cada plan ticket como uma linha da árvore.
- O plano de pastas que estão em "Other folders".

## Depende de

- `01-stories-tree`.
