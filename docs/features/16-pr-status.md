# 16: PR status

## O que é

Sob cada Sub-task com worktree, uma linha mostra o PR da branch dela: o número, se está aberto, em rascunho, mesclado ou fechado, e como estão as checagens. O título aparece ao passar o mouse e um clique abre o PR no navegador. Você não precisa sair do editor para saber se o CI passou.

## Como deve ser

- A Sub-task com worktree numa branch lida ganha uma linha `pr`, depois da linha `branch` e antes da `plan` e dos arquivos alterados (ordem do C4 do `DESIGN.md`). Sub-task sem worktree, worktree em HEAD solto e worktree cuja branch não se leu não têm essa linha.
- A extensão pergunta ao `gh` pela lista dos PRs da branch do worktree, em todos os estados, com o token que o ambiente entrega, e escolhe ela mesma: ficam de fora os PRs de outro repo (o fork de outra pessoa com a mesma branch); dos que sobram, vale o aberto (rascunho também é aberto); sem aberto, o de número maior, que é o criado por último; sem nenhum, `no PR`.
- Com PR: rótulo `PR #{n}`, ícone e cor pelo estado, descrição `{estado} · CI {resultado}`, tooltip com o título do PR e o botão "Open". O clique na linha faz o mesmo que "Open".
- Estados: `open`, `draft`, `merged`, `closed`.
- Resultado das checagens: `failing` se alguma falhou; senão `running` se alguma ainda não terminou; senão `passing`. Passam a checagem com sucesso, pulada ou neutra; falha qualquer outro resultado, inclusive cancelada, que passou do tempo e um valor que a extensão não conhece. Um status de commit pendente ou esperado está rodando. Sem nenhuma checagem, a descrição é só o estado.
- Sem PR: tipo `pr.none`, rótulo `no PR`, ícone `git-pull-request` na cor Apagado, sem descrição, sem tooltip, sem botão e sem clique.
- Sem acesso: tipo `pr.noAccess`, rótulo `PR`, descrição `no access`, ícone `git-pull-request` na cor Erro, e o tooltip traz a primeira linha do erro, sem usuário e senha. A pasta do worktree que não existe, ou que é um arquivo, dá `worktree folder not found`, e o `gh` nem é chamado. Sem o `gh` instalado, o tooltip é `gh is not installed`; o `gh` que sai com falha sem escrever nada, ou só espaços e linhas em branco, dá `gh failed`; a pergunta que passa de 30 segundos dá `timed out after 30 seconds`; a resposta que a extensão não entende dá `unexpected answer from gh`. Um remoto que não é do GitHub é uma falha como outra qualquer. As outras linhas continuam funcionando. Cada pergunta que falha escreve no canal de saída `Ticketree` a linha `{caminho do worktree}: {primeira linha do erro}`, sem aviso na tela.
- "Open" abre o endereço do PR no navegador.
- Nada diz "carregando": a linha aparece quando a resposta chega, e numa releitura fica com o que tinha. Uma releitura que falha depois de uma que deu certo leva a linha a `no access`; a próxima que dá certo volta os dados.
- A extensão pergunta na ativação, depois da primeira leitura das Stories; na hora, quando um worktree aparece ou troca de branch (a linha do PR antigo sai na hora, e uma resposta para a branch antiga é descartada); a cada 5 minutos, por um relógio só, para PR `open` ou `draft` e para a linha `no access` cuja última leitura boa naquela branch foi `open` ou `draft`; e no Sync que o usuário pede, depois da busca de cada repo, para todo worktree daquele repo, qualquer que seja a linha. A busca automática de 15 minutos não relê os PRs. A barra de progresso do Sync não espera as respostas do `gh`. Uma pergunta por vez, em fila separada da fila de buscas. No Restricted Mode nada é perguntado.
- O item Arquivo da status bar (C8) ganha o pedaço ` · PR #{n} {estado}`, depois dos indicadores, quando o arquivo ativo é de uma Sub-task com PR; com `no PR` ou `no access`, nada.
- A extensão só lê: o único comando do `gh` que ela roda é `gh pr list`. Nunca comenta, aprova, edita nem mescla um PR.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. `ACME-101` (`billing-api`, branch `ACME-101-late-fee`) tem o PR #220, aberto, com duas checagens passando; `ACME-201` (`web-app`, branch `ACME-201-invoice-filters`) tem o #58, em rascunho, com uma checagem falhando; `ACME-202` (`shared-types`, branch `ACME-202-filter-types`) não tem PR. As saídas gravadas de `fixtures/gh` são a lista de PRs da branch.

### A linha

- [x] Com a saída gravada do PR #220, a Sub-task `ACME-101` tem uma linha de tipo `pr`, ícone `git-pull-request` na cor `testing.iconPassed`, rótulo `PR #220`, descrição `open · CI passing`, tooltip `ACME-101: add late fee calculation` e o botão `link-external` com o tooltip `Open`. (teste da camada fina)
- [x] Com a saída gravada do PR #58, a Sub-task `ACME-201` tem ícone `git-pull-request-draft` sem cor, rótulo `PR #58` e descrição `draft · CI failing`. (teste da camada fina)
- [x] A Sub-task `ACME-202`, sem PR (a lista veio vazia), tem uma linha de tipo `pr.none`, ícone `git-pull-request` na cor `disabledForeground`, rótulo `no PR`, descrição vazia, nenhum tooltip, nenhum botão e nenhum comando de clique. (teste da camada fina)
- [x] Um PR mesclado tem o ícone `git-merge` na cor `charts.purple` e a descrição começa com `merged`. Um PR fechado sem checagens tem o ícone `git-pull-request-closed` na cor `list.errorForeground` e a descrição `closed`. Os dois têm o botão "Open". (teste do núcleo)
- [x] A linha `pr` vem depois de `branch` e antes de `plan` e de todo `changedFile`. Uma Sub-task sem worktree não tem linha `pr`. Um worktree em HEAD solto, ou cuja branch não se leu, não tem linha `pr`, como não tem `branch`. (teste do núcleo)
- [x] Antes da primeira resposta do `gh` para a branch do worktree, a Sub-task não tem linha `pr`, e nada diz "carregando". O id da linha não muda entre leituras nem entre os três tipos (`pr`, `pr.none`, `pr.noAccess`). (teste do núcleo)

### A escolha do PR

- [x] A extensão pede ao `gh` a lista dos PRs da branch, em todos os estados, e escolhe ela mesma. Fica de fora todo PR vindo de outro repo (`isCrossRepository` verdadeiro). Dos que sobram, vale o aberto (rascunho também é aberto); sem aberto, o de número maior. Com um fechado e um aberto, a linha mostra o aberto. Com o #210 fechado e o #220 mesclado, mostra o #220. Com um PR aberto de fork e o #220 mesclado do próprio repo, mostra o #220. Lista vazia, ou só com PRs de fork, é `no PR`. (teste do núcleo, por tabela)
- [x] Estado: `OPEN` com `isDraft` é `draft`; `OPEN` sem `isDraft` é `open`; `MERGED` é `merged`; `CLOSED` é `closed`. (teste do núcleo)

### As checagens

- [x] Cada item de `statusCheckRollup` tem um resultado. Um `CheckRun` com `status` diferente de `COMPLETED` está rodando. Terminado, `SUCCESS`, `SKIPPED` e `NEUTRAL` passam; `FAILURE`, `CANCELLED`, `TIMED_OUT`, `ACTION_REQUIRED`, `STARTUP_FAILURE` e qualquer outro valor falham. Um `StatusContext` com `state` `SUCCESS` passa, `PENDING` ou `EXPECTED` está rodando, e `FAILURE`, `ERROR` ou qualquer outro valor falha. (teste do núcleo, por tabela)
- [x] O resultado das checagens é `failing` se alguma falhou; senão `running` se alguma está rodando; senão `passing`. Uma falhando e uma rodando dá `CI failing`; nenhuma falhando e uma rodando dá `CI running`; todas passando ou puladas dá `CI passing`; uma cancelada e uma passando dá `CI failing`; a lista vazia não acrescenta nada ao estado. (teste do núcleo, por tabela)

### Sem acesso

- [x] Quando o `gh` responde com erro para um worktree, a linha daquela Sub-task tem o tipo `pr.noAccess`, ícone `git-pull-request` na cor `list.errorForeground`, rótulo `PR`, descrição `no access`, a primeira linha do erro no tooltip, nenhum botão e nenhum comando de clique, e as linhas `pr` das outras Sub-tasks continuam com os dados delas. (teste da camada fina, com o port do `gh` imitado)
- [x] A primeira linha do erro segue a regra das linhas de falha do canal (C11): a primeira linha com texto, sem espaço nas pontas, e todo endereço com usuário ou senha perde a parte antes do `@`. Um erro com `https://usuario:segredo@github.example/acme/web-app` mostra `https://github.example/acme/web-app` no tooltip e no canal. (teste do núcleo)
- [x] Sem o `gh` instalado (`ENOENT`), toda linha `pr` é `no access` com o tooltip `gh is not installed`. (teste do adaptador, com o `PATH` sem `gh`, e teste do núcleo)
- [x] Uma pergunta ao `gh` que passa de 30 segundos é encerrada e vira `no access` com o tooltip `timed out after 30 seconds`. (teste do adaptador, com um `gh` de mentira que dorme e um limite curto)
- [x] Um repo cujo remoto não é do GitHub é uma falha como outra qualquer: `no access`, com a primeira linha do erro do `gh` no tooltip. A extensão não reconhece o erro pelo texto. (teste da camada fina)
- [x] Cada pergunta que falha escreve no canal de saída `Ticketree` a linha `{caminho do worktree}: {primeira linha do erro}`, com o mesmo texto do tooltip, como `/workspace/z-tickets/ACME-200/ACME-201/web-app: HTTP 404: Not Found`. Nenhum aviso na tela. (teste da camada fina)
- [x] Uma releitura que falha depois de uma que deu certo leva a linha a `no access`; a próxima leitura que der certo volta os dados. (teste da camada fina)
- [x] O que o `gh` responde com sucesso e a extensão não entende vira `no access`, com o tooltip `unexpected answer from gh` e a linha `{caminho do worktree}: unexpected answer from gh` no canal: um texto que não é JSON, um JSON que não é uma lista, um PR sem `number`, `url` ou `state`, ou com um `state` que não é `OPEN`, `MERGED` nem `CLOSED`. Um resultado de checagem desconhecido não é resposta estranha: conta como falha. (teste do núcleo, por tabela, e teste do adaptador)

### O clique e o "Open"

- [x] Acionar "Open" na linha de `ACME-101`, ou clicar na própria linha, pede `env.openExternal` com o endereço gravado do PR #220 (`https://github.example/acme/billing-api/pull/220`), uma vez por acionamento. O clique numa linha `pr.none` ou `pr.noAccess` não pede nada. (teste da camada fina)

### Quando a linha é lida

- [x] Na ativação, depois da primeira leitura das Stories, a extensão pergunta pelo PR de cada worktree numa branch, uma pergunta por vez. (teste da camada fina, com o port do `gh` imitado)
- [x] Quando uma leitura das Stories traz um worktree novo, ou um worktree em outra branch, a extensão pergunta pelo PR dele na hora. Na troca de branch, a linha do PR antigo sai na hora, e a do novo aparece quando a resposta chega. Uma resposta para uma branch em que o worktree não está mais é descartada. Um worktree que some leva junto a linha e o que se sabia do PR dele. (teste do núcleo e teste da camada fina)
- [x] Avançando 5 minutos no relógio imitado, a extensão faz exatamente uma nova pergunta para `ACME-101` e uma para `ACME-201`, e nenhuma para uma Sub-task com PR mesclado, fechado ou sem PR. (teste da camada fina, com o relógio imitado)
- [x] O relógio de 5 minutos também pergunta por uma linha `no access` cuja última leitura que deu certo, para o mesmo caminho e a mesma branch, foi um PR aberto ou em rascunho, e continua perguntando enquanto ela falhar, uma linha no canal por falha. Não pergunta por uma `no access` que nunca deu certo naquela branch, nem por uma cuja última leitura boa foi mesclado, fechado ou `no PR`. Com `ACME-201` em `draft`, uma releitura que falha e, 5 minutos depois, uma que dá certo, a linha volta a `draft · CI failing` sem Sync. (teste do núcleo, com o relógio imitado, e teste da camada fina)
- [x] Quando o Sync termina a busca de um repo, dê ela certo ou não, a extensão pergunta pelo PR de cada worktree daquele repo, qualquer que seja o estado da linha. "Sync this Story" na `ACME-200` relê os PRs de `ACME-201` e `ACME-202`. As perguntas correm por fora da fila de buscas: a barra de progresso e o item Busca terminam quando as buscas terminam. (teste da camada fina)
- [x] A rodada que a busca automática começa sozinha não relê os PRs. Quando um clique pede um repo numa rodada que o relógio começou, o PR daquele repo é relido: depois da busca dele, se ela ainda não terminou; na hora, se ela já terminou nessa rodada. (teste do núcleo, na fila de buscas, e teste da camada fina)
- [x] Há uma pergunta ao `gh` por vez, em fila, separada da fila de buscas. Um worktree que já espera na fila não entra de novo; um que está sendo perguntado entra de novo, e é perguntado depois que a resposta chega. (teste do núcleo)
- [x] Desligar a extensão cancela o relógio de 5 minutos e espera a pergunta em curso; nada é perguntado depois. Os testes que ligam a extensão num sandbox de pasta temporária esperam esse trabalho antes de apagar a pasta. (teste da camada fina)
- [x] No Restricted Mode nada é perguntado ao `gh`. (teste da camada fina)

### A status bar

- [x] Com um arquivo de `ACME-101` ativo, o texto do item Arquivo termina com ` · PR #220 open`, depois dos indicadores. Com um arquivo de `ACME-202` (`no PR`) ativo, ou de uma Sub-task com `no access` na linha `pr`, o texto não tem o pedaço do PR. O pedaço muda quando a linha muda. (teste da camada fina)

### O adaptador e o comando

- [x] O adaptador do `gh` roda `gh pr list` na pasta do worktree e devolve, com os arquivos de `fixtures/gh`, o mesmo modelo que os testes do núcleo esperam: a lista de PRs, ou a falha com o texto do erro. (teste do adaptador, com um `gh` de mentira)
- [x] A extensão não roda nenhum comando do `gh` que escreve: só `gh pr list`. (teste do adaptador, conferindo os argumentos do `gh` de mentira)

### O simulador e os documentos

- [x] O simulador tem o cenário `pr-status`, e `pnpm shot` grava as duas imagens dele com um PR aberto (`ACME-101`), um rascunho falhando (`ACME-201`), um `no PR` (um worktree de `ACME-102` em `web-app`, montado só no cenário) e um `no access` (`ACME-202`, com o `gh` do cenário falhando para `shared-types`). As capturas dos outros cenários mostram as linhas de PR. (captura do simulador e teste do cenário)
- [x] O `DESIGN.md` (cores, C2, C3, C4, C8 e C11), o `docs/reference/git-commands.md` (o comando do `gh`, marcado como não conferido), o `fixtures/README.md`, o `fixtures/gh/README.md` e o `docs/reference/manual-checks.md` dizem o que a feature decidiu. (conferido na revisão e no fechamento)
- [x] O roteiro do dono é `docs/validation/16-pr-status.md`, com a linha na tabela de `docs/validation/README.md`. (conferido na revisão)

## Decisões já tomadas

- Os dados do PR vêm do `gh`, onde o token do ambiente tiver acesso (ADR 0008).
- Onde o token não alcança, a linha mostra `no access` e o resto segue. A extensão não pede outra credencial.
- O título do PR aparece no tooltip: foi pedido do autor e não cabe na linha.
- A atualização em segundo plano é a cada 5 minutos e só para PR aberto. Em segundo plano a extensão só muda o que ninguém edita.
- A extensão não escreve em PR: nada vai para o GitHub sem uma ação do usuário (ADR 0007).

## Testing Decisions

- Um bom teste aqui confere o que sai: a linha (tipo, ícone, cor, rótulo, descrição, tooltip, botão, posição entre as irmãs), o pedido de abertura externa, o texto do item Arquivo, as linhas do canal e quantas perguntas o port do `gh` imitado recebeu, de quem e quando. Não confere como o JSON é percorrido por dentro.
- **Núcleo:** a leitura da saída do `gh`, com os arquivos de `fixtures/gh` e com variações montadas no teste, e a resposta estranha, por tabela; a escolha do PR, o estado e as checagens, por tabela; as linhas; o item Arquivo; a vigia dos PRs, com o port do `gh` e o relógio imitados; a fila de buscas dizendo se um clique pediu cada repo.
- **Adaptador:** um `gh` de mentira no `PATH`, no molde do `git` de mentira, que devolve a saída gravada, um erro com código diferente de zero, um texto que não é JSON, ou dorme; e um `PATH` montado no teste sem nenhum `gh`, para o `ENOENT`, que não depende do `gh` da máquina. Nenhum teste usa a rede.
- **Camada fina, com o VS Code de mentira:** a linha, o tooltip, o botão e o clique, a abertura externa, o item Arquivo, as linhas do canal, o relógio de 5 minutos, a releitura pela troca de branch e pelo Sync, o desligar e o Restricted Mode. Todo teste que liga a extensão num sandbox de pasta temporária a desliga e espera o trabalho dela antes de apagar a pasta (feature 13).
- **Manifesto:** o comando `ticketree.openLink` como botão de linha da `pr`, fora da paleta.
- **Simulador:** o cenário `pr-status`, com teste do cenário, e as duas imagens do `pnpm shot`.
- **Não se testa:** o GitHub de verdade, o conteúdo das checagens e o navegador abrindo.
- **Só o dono confere à mão, no Codespace (`docs/reference/manual-checks.md`):** o comando do `gh` contra o GitHub de verdade, com a saída igual à gravada no formato; o PR de um repo que o token alcança, com o estado e o CI certos; o `no access` num repo que ele não alcança, e a mensagem de erro do `gh` nesse caso, que passa a ser gravada; o clique e o "Open" abrindo o navegador; a linha mudando depois de um Sync, de um push que muda o CI e de uma troca de branch no terminal; um repo com mais de um remoto. Nada roda num VS Code de verdade além do teste que já existe; o dono decidiu não acrescentar um. No sandbox, todo repo tem remoto local, e as linhas de PR mostram `no access`.

## Decisões do planejamento

O planejamento (SOF-270) respondeu as escolhas que o documento não fazia. O dono decidiu em 2026-12-10, em dois cartões. A spec foi conferida contra a `main` de novo em 2026-12-11, depois de entregues as features 14 e 15, e nenhuma decisão deixou de valer.

1. A extensão pede ao `gh` a lista de PRs da branch e escolhe ela mesma qual mostrar.
2. O comando do `gh` é usado sem ter sido conferido contra o GitHub de verdade, anotado como não conferido; a validação do dono no Codespace confere.
3. O PR aberto a partir do fork de outra pessoa, com o mesmo nome de branch, fica de fora.
4. Sem PR aberto, vale o criado por último.
5. Checagem cancelada conta como falha.
6. Na linha `no access`, o ícone do PR na cor de erro.
7. Sem o `gh` instalado, as linhas mostram `no access` com o tooltip `gh is not installed`.
8. Num repo cujo remoto não é do GitHub, a linha mostra `no access`.
9. Cada leitura que falha escreve uma linha no canal de saída, com o worktree e o erro.
10. Nada de "carregando": a linha aparece quando a resposta chega, e numa releitura fica com o que tinha.
11. Uma releitura que falha depois de uma que deu certo leva a linha a `no access`.
12. O clique na linha com PR abre o PR, como o botão "Open".
13. A linha `no PR` não tem tooltip.
14. O item Arquivo da status bar não ganha pedaço com `no PR` nem com `no access`.
15. Um worktree em HEAD solto não tem linha de PR.
16. Quando um worktree aparece ou troca de branch, o PR é lido na hora.
17. O Sync relê o PR de toda Sub-task dos repos que busca, qualquer que seja o estado, por fora da fila de buscas, sem a barra de progresso esperar.
18. Uma pergunta ao `gh` por vez, com limite de 30 segundos.
19. Cada parte é verificada onde "Testing Decisions" diz, sem teste novo num VS Code de verdade.
20. A busca automática de 15 minutos não relê os PRs; só o Sync que o usuário pede.
21. O relógio de 5 minutos continua relendo a linha que caiu para `no access`, mas só se ela era aberta ou rascunho antes da falha.
22. O que o `gh` responde e a extensão não entende mostra `no access` com `unexpected answer from gh` no tooltip.

Decisões técnicas da spec, decorrentes das respostas:

- **O "criado por último" é o de número maior.** O GitHub numera os PRs de um repo em ordem de criação, e o número já vem na lista; não depende de hora nenhuma.
- **Fork é o PR com `isCrossRepository` verdadeiro.** O `gh pr list --head` filtra só pelo nome da branch e não aceita o dono do repo; o campo diz se o PR vem de outro repo.
- **Status de commit (`StatusContext`) entra na regra, com `PENDING` e `EXPECTED` rodando e `ERROR` falhando.** O `statusCheckRollup` traz os dois tipos, e a resposta 5 pede que o que não é sucesso, pulado ou neutro conte como falha.
- **Um resultado que a extensão não conhece conta como falha.** Um valor novo do GitHub não pode pintar o CI de verde.
- **Dois PRs abertos da mesma branch (para bases diferentes): vale o de número maior.** É a regra do "criado por último", que já vale sem aberto.
- **Os tipos `pr.none` e `pr.noAccess`.** A API só esconde um botão de linha pelo `contextValue`, e o "Open" só vale com PR (C4, como o `copySubtask.noReference`).
- **A linha só existe com a leitura do PR para o caminho e a branch de agora.** A linha nunca mostra o PR de uma branch em que o worktree não está mais, e nada diz "carregando".
- **O Sync pergunta depois da busca do repo, dê ela certo ou não.** A busca é do `git` e a pergunta é do `gh`, com acessos diferentes; o erro do `gh` diz o dele.
- **Um worktree que espera na fila não entra de novo; o que está sendo perguntado entra.** Uma pergunta em curso pode ter saído antes do push que o Sync quer ver.
- **A linha do canal sai com o mesmo texto do tooltip**, inclusive `gh is not installed` e `timed out after 30 seconds`. O erro cru `spawn gh ENOENT` não diz o que falta.
- **`GH_PROMPT_DISABLED=1` no ambiente do `gh`.** Como o `git` da extensão, o `gh` nunca pode parar esperando uma resposta.
- **O ciclo de 5 minutos é um relógio só, contado a partir da ativação**, que pergunta por todos os `open` e `draft` de uma vez, em fila.
- **"Era aberto antes" é a última leitura que deu certo, para o mesmo caminho e a mesma branch.** Uma troca de branch começa do zero, e uma linha que nunca deu certo não era aberta.
- **O clique que entra numa rodada do relógio relê o PR dos repos que pediu.** A releitura dos PRs vem do pedido do usuário, não de quem começou a rodada; a fila de buscas passou a dizer, no fim de cada repo, se um clique o pediu.
- **Resposta estranha é o que impede montar a lista de PRs; resultado de checagem desconhecido não é.** A resposta 5 já decidiu que um valor de checagem novo conta como falha.
- **O pedaço do PR no item Arquivo não é guardado durante um Pull.** O Pull não muda o PR; o que o item guarda (C4) é a leitura do worktree e o `no access` da busca.
- **O clique e o "Open" usam o comando que já existia, `ticketree.openLink`** (feature 14), agora declarado no manifesto como botão da linha `pr`. A linha `pr` põe o endereço do PR no campo `link`; `pr.none` e `pr.noAccess` não têm `link`.
- **O botão "Create PR" saiu da linha `pr` sem PR no `DESIGN.md`.** Criar o PR é do `push-and-create-pr`, no backlog; sem PR, a linha não tem botão.
- **O cenário `pr-status` monta um worktree de `ACME-102` em `web-app`, numa branch sem PR, e deixa `ACME-202` sem acesso.** O exemplo só tem três worktrees, e o cenário precisa dos quatro estados.

Um repo com mais de um remoto pode fazer o `gh` pedir um repo padrão (`gh repo set-default`); sem prompt, isso é uma falha, e a linha diz `no access` com o erro do `gh`. Fica para a validação do dono. O relógio de 5 minutos relendo uma linha `no access` escreve uma linha no canal a cada 5 minutos enquanto a falha durar; é o que o dono escolheu, e só vale para a linha que era aberta ou rascunho.

## Correções da feature 16 (SOF-361)

Os achados da revisão da feature 16 (SOF-355, SOF-354, SOF-358 e SOF-357, aprovados na triagem SOF-360) viraram a feature de correções SOF-361, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-361, SOF-362 (planejamento) e SOF-368 a SOF-370. O dono decidiu em 2026-12-12, num cartão do planejamento. A decisão 5 da spec (o seguro dos 15 minutos na busca automática) muda a feature 10 e está no documento dela; a 6 e a 7 são de lugar de teste e de quebra em tickets.

1. **A pasta do worktree que não existe** (SOF-355, SOF-368, dono): a linha vira `PR  no access` com motivo próprio, e não é ignorada até a leitura seguinte das Stories. A pasta que virou arquivo tem o mesmo texto. Antes, o tooltip dizia `gh is not installed`, porque o sistema dá o mesmo `spawn gh ENOENT` para as duas faltas, e com a pasta que é arquivo o Node lançava `spawn ENOTDIR` na hora e o tooltip mostrava esse texto do sistema.
2. **O texto da pasta que não existe** (dono): `worktree folder not found`, no tooltip e no canal (`{caminho do worktree}: worktree folder not found`, como `/workspace/z-tickets/ACME-200/ACME-201/web-app: worktree folder not found`).
3. **O texto do `gh` que falha sem dizer nada** (SOF-354, SOF-368, dono): `gh failed`, espelho do `git failed`. Vale para a saída de erro vazia, só com espaços ou só com linhas em branco. Antes, o tooltip ficava vazio e o canal recebia `{caminho do worktree}: ` sem motivo. O `gh` que diz o motivo continua dando a primeira linha com texto dele, sem espaço nas pontas.
4. **Como separar a pasta que sumiu do `gh` que não está instalado** (planejamento): o adaptador confere a pasta no disco antes de chamar o `gh`, e de novo quando o `gh` não começa (o código do erro é um texto do sistema, ou o Node lança na hora). Sem pasta, ou com um arquivo no lugar, `worktree folder not found`; com a pasta, `ENOENT` continua `gh is not installed` e outro código dá a mensagem do sistema. Uma falha da conferência que não seja "não existe" nem "não é pasta" (sem permissão, por exemplo) não decide nada, e o `gh` é chamado. O `gh` que não começa é sempre uma falha, nunca uma exceção. Conferir de novo cobre a pasta que some entre a conferência e o começo. Os textos ficam no adaptador (`src/node/gh.ts`); o núcleo e a camada fina não mudam.

Também mudou, sem decisão nova: o teste da camada fina do critério 25 ("desligar cancela o relógio de 5 minutos") passou a conferir que o relógio imitado não tem nenhum timer armado depois de desligar e de a pergunta em andamento terminar (SOF-357, SOF-370). Antes, ele passaria mesmo com o relógio não cancelado. Nada muda na tela além dos dois textos: não há cenário novo no simulador. O roteiro `docs/validation/16-pr-status.md` ganhou os dois textos nos passos do tooltip.

## Em aberto (para o grill)

Nada.

## Fora do escopo

- Criar o PR e o botão "Create PR" (é do `push-and-create-pr.md`).
- Comentar, revisar, aprovar, editar ou mesclar.
- O PR de outra pessoa, inclusive o de um fork com a mesma branch.
- O detalhe de cada checagem e aviso quando o CI muda de estado.
- O PR de uma Sub-task sem worktree, e o de um worktree em HEAD solto.
- Reconhecer pelo texto o erro do `gh` (remoto que não é do GitHub, branch sem PR): toda falha é `no access`.
- Um "carregando" na linha de PR.
- Usar o login do usuário no lugar do token do ambiente (é do `own-github-login.md`).

## Depende de

- `01-stories-tree`.
- `02-file-identity`, para o pedaço na status bar.
