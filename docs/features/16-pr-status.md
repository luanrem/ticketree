# 16: PR status

## O que é

Sob cada Sub-task com worktree, uma linha mostra o PR da branch dela: o número, se está aberto, em rascunho, mesclado ou fechado, e como estão as checagens. O título aparece ao passar o mouse e um clique abre o PR no navegador. Você não precisa sair do editor para saber se o CI passou.

## Como deve ser

- A Sub-task com worktree ganha uma linha `pr`, logo depois da linha `branch` (ordem do C4 do `DESIGN.md`). Sub-task sem worktree não tem essa linha.
- A extensão pergunta ao `gh` pelo PR da branch do worktree, com o token que o ambiente entrega.
- Com PR: rótulo `PR #{n}`, ícone e cor pelo estado, descrição `{estado} · CI {resultado}`, tooltip com o título do PR e o botão "Open".
- Estados: `open`, `draft`, `merged`, `closed`. Havendo mais de um PR para a branch, vale o aberto; sem aberto, o mais recente.
- Resultado das checagens: `failing` se alguma falhou; senão `running` se alguma ainda não terminou; senão `passing`. Checagem pulada conta como passando. Sem nenhuma checagem, a descrição é só o estado.
- Sem PR: rótulo `no PR`, ícone `git-pull-request` na cor Apagado, sem botão nesta feature.
- Sem acesso: rótulo `PR`, descrição `no access`, e o tooltip traz a primeira linha do erro. As outras linhas continuam funcionando.
- "Open" abre o endereço do PR no navegador.
- A leitura acontece na ativação e depois a cada 5 minutos, só para PR `open` ou `draft`. O Sync também relê (ver `09-sync`).
- O item Arquivo da status bar (C8) ganha o pedaço ` · PR #{n} {estado}` quando o arquivo ativo é de uma Sub-task com PR.
- A extensão só lê. Nunca comenta, aprova, edita nem mescla um PR.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Com a saída gravada do PR #220, a Sub-task `ACME-101` tem uma linha de tipo `pr`, ícone `git-pull-request` na cor `testing.iconPassed`, rótulo `PR #220`, descrição `open · CI passing`, tooltip `ACME-101: add late fee calculation` e o botão `link-external` com o tooltip `Open`. (teste da camada fina)
- [ ] Com a saída gravada do PR #58, a Sub-task `ACME-201` tem ícone `git-pull-request-draft` sem cor, rótulo `PR #58` e descrição `draft · CI failing`. (teste da camada fina)
- [ ] A Sub-task `ACME-202`, sem PR, tem rótulo `no PR`, descrição vazia e nenhum botão. (teste da camada fina)
- [ ] Um PR mesclado tem o ícone `git-merge` na cor `charts.purple` e a descrição começa com `merged`. Um PR fechado sem checagens tem o ícone `git-pull-request-closed` na cor `list.errorForeground` e a descrição `closed`. (teste do núcleo)
- [ ] Regra das checagens: uma falhando e uma rodando dá `CI failing`; nenhuma falhando e uma rodando dá `CI running`; todas com sucesso ou puladas dá `CI passing`; lista vazia não acrescenta nada ao estado. (teste do núcleo)
- [ ] Com dois PRs para a mesma branch, um fechado e um aberto, a linha mostra o aberto. (teste do núcleo)
- [ ] Quando o `gh` responde com erro de acesso para um repo, a linha daquela Sub-task tem rótulo `PR`, descrição `no access` e a primeira linha do erro no tooltip, e as linhas `pr` das outras Sub-tasks continuam com os dados delas. (teste da camada fina, com o port do `gh` imitado)
- [ ] Acionar "Open" pede a abertura externa do endereço gravado do PR #220, uma vez. (teste da camada fina)
- [ ] A linha `pr` vem depois de `branch` e antes de `plan`. Uma Sub-task sem worktree não tem linha `pr`. (teste do núcleo)
- [ ] Avançando 5 minutos no relógio imitado, a extensão faz exatamente uma nova pergunta para `ACME-101` e uma para `ACME-201`, e nenhuma para uma Sub-task com PR mesclado, fechado ou sem PR. (teste da camada fina, com o relógio imitado)
- [ ] Com um arquivo de `ACME-101` ativo, o texto do item Arquivo termina com ` · PR #220 open`. Com um arquivo de `ACME-202` ativo, o texto não tem o pedaço do PR. (teste da camada fina)
- [ ] O adaptador do `gh` lê os arquivos de `fixtures/gh` e devolve o mesmo modelo que os testes do núcleo esperam. (teste do adaptador, com um `gh` de mentira que devolve a saída gravada)
- [ ] O simulador tem o cenário `pr-status`, e `pnpm shot` grava as duas imagens dele com um PR aberto, um rascunho falhando, um `no PR` e um `no access`. (captura do simulador)

## Decisões já tomadas

- Os dados do PR vêm do `gh`, onde o token do ambiente tiver acesso (ADR 0008).
- Onde o token não alcança, a linha mostra `no access` e o resto segue. A extensão não pede outra credencial.
- O título do PR aparece no tooltip: foi pedido do autor e não cabe na linha.
- A atualização em segundo plano é a cada 5 minutos e só para PR aberto. Em segundo plano a extensão só muda o que ninguém edita.
- A extensão não escreve em PR: nada vai para o GitHub sem uma ação do usuário (ADR 0007).

## Testing Decisions

- **Saída do `gh` para modelo (núcleo):** função pura que recebe o texto gravado e devolve número, título, estado, endereço e resultado das checagens. Testada com os arquivos de `fixtures/gh` e com variações montadas no teste.
- **Linha e pedaço da status bar (núcleo):** funções puras de modelo para linha, testadas por tabela contra o C4 e o C8.
- **Ciclo de leitura (camada fina):** testado com o port do `gh` e o relógio imitados, contando as perguntas feitas.
- **Adaptador do `gh`:** testado com um executável de mentira no lugar do `gh`, que devolve a saída gravada ou um erro. Nenhum teste usa a rede.
- **Não se testa:** o GitHub de verdade, o conteúdo das checagens e o navegador abrindo.
- **Só o dono testa à mão:** ver o PR de um repo que o token do Codespace alcança e o `no access` num repo que ele não alcança.

## Em aberto (para o grill)

Nada.

## Fora do escopo

- Criar o PR (é do `push-and-create-pr.md`).
- Comentar, revisar, aprovar ou mesclar.
- O PR de outra pessoa.
- O detalhe de cada checagem e aviso quando o CI muda de estado.
- O PR de uma Sub-task sem worktree.
- Usar o login do usuário no lugar do token do ambiente (é do `own-github-login.md`).

## Depende de

- `01-stories-tree`.
- `02-file-identity`, para o pedaço na status bar.
