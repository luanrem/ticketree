# 33: Own GitHub login

## O que é

O token que o ambiente entrega pode enxergar só um repo. Onde ele não alcança, a sidebar mostra `no access`. Com uma configuração ligada, as chamadas que a própria extensão faz ao `git` e ao `gh` passam a usar o login que você fez no `gh`, e essas linhas voltam a ter dados. As sessões do Claude não mudam: continuam com o token limitado.

## Como deve ser

- Há uma configuração de ligar e desligar, `ticketree.useOwnGitHubLogin`, desligada por padrão (ver `docs/reference/settings.md`). Ela vale só nas configurações do usuário e nas do Codespace (`scope` `machine`), e a extensão lê só o valor do usuário: o do workspace é ignorado, e um valor que não é booleano vale desligada.
- Desligada: a extensão chama o `git` e o `gh` com o ambiente como ele vem, token incluído. É o comportamento de todas as outras features.
- Ligada: toda chamada que a extensão faz ao `git` e ao `gh` roda sem `GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN` e `GITHUB_ENTERPRISE_TOKEN`, e o `git` pede a credencial do `github.com` ao `gh`, por duas entradas de configuração (`GIT_CONFIG_COUNT`) no ambiente da chamada. Sem as variáveis, o `gh` usa o login que o usuário já fez.
- Isso vale para toda chamada da própria extensão: a busca do Sync, a leitura de PR, a procura de branch no remoto, o Start que baixa, o Unshallow, o `Add existing Sub-task…`, o `Create PR`, o Push e as leituras locais. A instalação das dependências continua com o ambiente como vem.
- As sessões do Claude continuam com o token do ambiente. Hoje a extensão não abre terminal de sessão: o critério dos terminais ficou para a feature das sessões (`docs/backlog/sessions-open.md`).
- A extensão nunca lê, guarda nem escreve o valor de um token. Ela só deixa de repassar a variável.
- Se o usuário não tem login no `gh`, as chamadas falham e a linha mostra `no access`, como antes, com a primeira linha do erro no tooltip. A extensão não pede credencial.
- Mudar a configuração vale a partir da chamada seguinte, sem recarregar a janela e sem buscar de novo: o `no access` some no próximo Sync, manual ou automático.
- O bloco do Diagnose ganha a linha `Credentials: your gh login` ou `Credentials: environment token`, a credencial da busca que falhou (`DESIGN.md`, C11).

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo. Esta feature não muda nenhuma tela além do que `09-sync` e `16-pr-status` já mostram, então não há captura.

- [x] O manifesto declara a configuração `ticketree.useOwnGitHubLogin`, booleana, com padrão `false` e a descrição `Use your own gh login for Ticketree's git and gh calls instead of the environment token. Sessions keep the environment token.` (teste da camada fina)
- [x] Desligada: o `git` e o `gh` de mentira recebem as variáveis de token com o mesmo valor que a extensão tem no ambiente. (teste do adaptador, com executáveis de mentira que gravam o ambiente que receberam)
- [x] Ligada: os mesmos executáveis recebem o ambiente sem nenhuma das variáveis de token, e com todas as outras variáveis iguais. (teste do adaptador, com executáveis de mentira)
- [x] A escolha do ambiente é uma função de duas entradas, o ambiente e a configuração, e devolve o ambiente da chamada sem alterar o original. (teste do núcleo)
- [x] Com um `gh` de mentira que falha quando recebe token e responde com o PR #220 gravado quando não recebe: desligada, a linha `pr` de `ACME-101` tem a descrição `no access`; ligada, tem `open · CI passing`. (teste da camada fina)
- [x] Ligar a configuração com a extensão já ativa muda a chamada seguinte, sem nova ativação. (teste da camada fina)
- Fora desta feature: o terminal de uma sessão nova nascer sem nenhuma troca de variável de ambiente. Hoje a extensão não abre terminal, e o teste não provaria nada; o critério já está em `docs/backlog/sessions-open.md`, que ganhou a nota de que esta configuração não vale para as sessões.
- [x] Ligada, com um `gh` de mentira que responde "sem login": a linha mostra `no access`, a primeira linha do erro vai para o tooltip, e nenhum campo de senha ou de token é aberto. (teste da camada fina)
- [x] Depois de rodar a busca e a leitura de PR com a configuração desligada e ligada, usando o token de mentira `ghs_fake_token_for_tests`, esse valor não aparece em nenhum arquivo da state folder, nas configurações do workspace nem no canal de saída da extensão. (teste do adaptador, com o sandbox, e da camada fina, que lê o canal)

## Decisões já tomadas

- Por padrão, a extensão e as sessões usam o token do GitHub que o ambiente entrega, e onde ele não alcança a linha mostra `no access` (ADR 0008). Com a configuração ligada, as chamadas da própria extensão são a exceção (ADR 0008, "Exceção").
- As sessões ficam com o token limitado mesmo com a configuração ligada. É o padrão mais seguro: a cerca não cobre comandos que escrevem no GitHub ou publicam pacote, e o token limitado não consegue escrever nos outros repos.
- A configuração troca as chamadas da própria extensão, e não as das sessões.
- Nenhum token entra no repositório, nas configurações nem na state folder.
- O `git` e o `gh` são chamados por linha de comando (ADR 0008), então trocar a credencial é trocar o ambiente da chamada.

## Testing Decisions

- **Escolha do ambiente (núcleo):** função pura de ambiente e configuração para ambiente da chamada. Testada por tabela.
- **Repasse (adaptador):** os adaptadores de `git` e de `gh` são testados com executáveis de mentira que gravam o ambiente recebido. Nenhum teste usa a rede nem um token de verdade.
- **Efeito na árvore (camada fina):** testado com a imitação do `vscode` e os adaptadores de verdade sobre um `git` e um `gh` de mentira. As sessões ficaram de fora (ver os critérios).
- **Vazamento (adaptador e camada fina):** um teste procura o token de mentira em tudo o que a extensão gravou, e outro, com a extensão ativa, lê também o canal de saída.
- **Não se testa:** o login de verdade no `gh`, e o que o GitHub devolve.
- **Só o dono testa à mão:** no Codespace, com o login feito no `gh`, ligar a configuração, rodar o Sync e ver um repo que estava `no access` passar a ter dados; e conferir, numa sessão, que ela continua sem alcançar esse repo.

## Decisões do planejamento

O planejamento (SOF-725) respondeu os dois itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-30, num cartão do grill (SOF-714): **todas as recomendações do documento foram seguidas**. A spec (SOF-604) tem o texto completo.

1. **O Push e o "Create PR" usam o login** (item 1 de "Em aberto"): ligada, vale para toda chamada da extensão, com a mesma confirmação do Push de sempre e sem texto novo.
2. **O `git` pede a credencial ao `gh`** (item 2 de "Em aberto"): o fato a verificar deixou de importar. Em vez de depender de como o `git` do Codespace está configurado, a chamada leva no ambiente duas entradas de configuração (`GIT_CONFIG_COUNT`, `credential.https://github.com.helper` vazio e depois `!gh auth git-credential`), o que o `gh auth setup-git` grava, mas só na chamada. Só vale para `https://github.com`; um GitHub de empresa fica com o ajudante que o `git` já tem.
3. **Quatro variáveis contam como token:** `GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN` e `GITHUB_ENTERPRISE_TOKEN`, e só elas saem.
4. **A configuração vale só no usuário:** `scope` `machine` no manifesto e leitura só do `globalValue`, porque o VS Code ainda lê o `settings.json` de um workspace que traga a chave, e um arquivo do projeto não liga sozinho o uso do login completo do usuário.
5. **É lida a cada chamada,** e a chamada seguinte já usa o valor novo.
6. **Vale para toda chamada ao `git` e ao `gh`,** inclusive as leituras locais, para a regra ser uma só. Um hook de commit ou de push roda, ligada, sem as variáveis de token também.
7. **A instalação das dependências continua com o ambiente como vem,** para não quebrar um registro privado de pacotes.
8. **Ligar ou desligar não dispara busca.** O `no access` some no próximo Sync, manual ou automático (até 15 minutos).
9. **O critério do terminal das sessões fica para a feature das sessões:** hoje não há terminal.
10. **O Diagnose ganha a linha `Credentials: your gh login` ou `Credentials: environment token`,** logo depois de `Command:`. Ela diz a credencial da busca que falhou, guardada junto da falha, e não o valor de agora da configuração, para o bloco não mentir quando a configuração mudou depois da busca.
11. **Falha ao ler a configuração:** a chamada falha, sem o `git` ou o `gh` rodar, com a primeira linha do erro de leitura como motivo. Nenhum aviso novo (decisão do planejamento).

Decisões técnicas, decorrentes das respostas:

- **A escolha do ambiente é uma função pura do núcleo** (`callEnvironment`, em `src/core/call-environment.ts`): recebe o ambiente e a configuração e devolve o ambiente da chamada junto da credencial (`ownGhLogin` ou `environmentToken`), sem alterar o original. Se o ambiente já traz `GIT_CONFIG_COUNT` com `n` entradas, as duas novas vão nas posições `n` e `n + 1`; um valor que não é inteiro de zero para cima vale zero entradas.
- **Os adaptadores de `git` e de `gh` recebem uma fonte,** chamada a cada chamada, que devolve o ambiente e a credencial daquela chamada. `GIT_TERMINAL_PROMPT=0` e `GH_PROMPT_DISABLED=1` continuam por cima. Sem fonte, usam o ambiente do processo, como antes. O adaptador da instalação e o do CLI do Claude não mudam.
- **A busca que falha guarda a credencial** com que rodou (`NoAccess.credential`). A busca que esbarra na trava de outra busca e a falha do Unshallow não a mudam.

## Correções da feature 33, primeira rodada (SOF-766)

Quatro achados, SOF-757, SOF-758, SOF-759 e SOF-760, registrados na revisão da feature 33 (SOF-604) e aprovados na triagem, viraram a feature de correções SOF-766, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-766, SOF-767 (planejamento), SOF-774 (PR #319) e SOF-775 (PR #317). Nada muda para quem usa: a tela, os avisos, o canal de saída e o ambiente que o `git` e o `gh` recebem ficaram como estavam. O que mudou são os testes e uma regra que estava copiada em dois adaptadores.

Os achados:

- **SOF-757:** o teste do `git credential fill` montava o ambiente à mão, sem passar pelo `createNodeGit`. Se o adaptador montasse o ambiente de outro jeito, os três testes que o usavam continuavam verdes.
- **SOF-758:** o teste do ambiente de cada chamada do `git` conferia que cada variável chegava igual, mas não que nada além do esperado chegava. O teste do `gh` tinha o mesmo defeito.
- **SOF-759:** `git.ts` e `gh.ts` repetiam a regra da fonte do ambiente, com falhas em formatos diferentes, e `git.ts` tinha uma função local chamada `callEnvironment`, o mesmo nome da função do núcleo que está no glossário.
- **SOF-760:** dois testes da camada fina esperavam 300 ms de tempo real, o mesmo valor do `QUIET_TIME_MS`, e contavam as chamadas pelo arquivo do `gh` ou do `git` de mentira, e não na hora em que a extensão chama.

Do dono (cartão respondido na SOF-767, em 2026-12-30):

1. **O teste do pedido de credencial passa pelo adaptador** (SOF-757, SOF-774): um `git` de mentira repassa o `git credential fill` ao `git` de verdade, com o ambiente exato que o `createNodeGit` lhe deu. Nada novo entra na extensão: o `GitPort` não ganhou método.
2. **O ambiente do `git` é conferido nos dois sentidos**, com a configuração ligada e desligada (SOF-758, SOF-774): nada além do esperado chega, e nada some além dos quatro tokens (só ligada).
3. **O teste do `gh` ganhou a mesma conferência, no mesmo ticket**, partindo de um ambiente pequeno em vez do `process.env` inteiro.
4. **A regra da fonte do ambiente fica numa peça só de `src/node`** (SOF-759, SOF-774), usada pelo `git` e pelo `gh`, com um nome que não é `callEnvironment`.
5. **Os textos de falha continuam os de hoje:** a primeira linha com texto, sem usuário e senha de um endereço, e `git failed` ou `gh failed` quando o erro não tem linha com texto.
6. **Os dois testes da camada fina contam as chamadas no porto**, na hora em que a extensão as faz, e disparam as esperas com relógio falso depois da troca (SOF-760, SOF-775).
7. **Só a anotação da credencial em `docs/reference/git-commands.md` muda.** Onde se confere: só os testes de unidade de sempre, sem captura de tela, sem teste no VS Code de verdade, sem item novo em `docs/reference/manual-checks.md` e sem passo novo em `docs/validation/33-own-github-login.md`.
8. **Dois tickets em paralelo**, um para os adaptadores e um para a camada fina.

Do planejamento, confirmadas pelo dono no mesmo cartão:

9. **O `git` de verdade é chamado pelo caminho completo** pelo `git` de mentira, achado antes de ele ir para o `PATH`, e a chamada que repassa é o `fetch`, que já leva `GIT_TERMINAL_PROMPT=0`.
10. **A peça nova devolve a falha como valor** e não lança; cada adaptador a converte no seu formato, como antes: o `Error` com `stderr` no `git`, o `{ reason }` no `gh`. Ela é `askCallSource`, em `src/node/call-source.ts`, e não é termo do domínio.
11. **O relógio falso avança além do `WORKTREE_QUIET_TIME_MS`** (1000 ms), a maior espera de silêncio da extensão, e nenhum teste prova ausência de chamada com espera de tempo real.

Entregue em duas PRs: os adaptadores (SOF-774, #319) e a camada fina (SOF-775, #317). A anotação da credencial em `docs/reference/git-commands.md` agora diz que o `git credential fill` é conferido pelo adaptador de `git`, e o estado "refeito" da linha continua o mesmo. O `GLOSSARY.md` não precisou mudar: `callEnvironment` continua só a função do núcleo, e não sobrou outra com esse nome em `src/node`.

Fora do escopo: um método novo no `GitPort` ou um comando novo de `git`; mudar o que o `git` ou o `gh` recebem no ambiente, ou o formato da falha de cada adaptador; juntar `describeFailure` do `gh.ts` com as funções de falha do `git.ts`; trocar outras esperas de tempo real nos testes; qualquer mudança de texto, de tela, do `DESIGN.md` ou do `GLOSSARY.md`.

Mudou: `src/node/call-source.ts` (com teste), `src/node/git.ts`, `src/node/gh.ts` e os testes `src/node/git-own-login.test.ts` e `src/node/gh.test.ts`, no PR da SOF-774; `src/vscode/own-github-login.test.ts`, no PR da SOF-775; `docs/reference/git-commands.md`, e este registro. Nenhum termo novo no glossário, e `DESIGN.md`, `GLOSSARY.md`, `fixtures/README.md`, `docs/reference/manual-checks.md`, `docs/validation/33-own-github-login.md` e `docs/README.md` (a feature 33 continua `entregue`) ficaram como estavam. Nenhum achado novo foi registrado nesta rodada.

## Notas

- **Entregue em três PRs:** a configuração e o `gh` com o login do usuário (SOF-727, #307), o `git` com o login do usuário, pelo ajudante de credencial no ambiente (SOF-728, #309), e a linha `Credentials:` do Diagnose com o roteiro de validação (SOF-729, #310).
- **A linha `Credentials:` some quando a busca falha sem o git rodar** (a leitura da configuração falhou, ou o adaptador não tem fonte): não há credencial a dizer, e qualquer texto seria falso. A spec não tomou essa decisão; ela está no `DESIGN.md` (C11) e no `GLOSSARY.md`, escolhida pelo ticket e aceita na revisão. Se o dono preferir outro texto, é uma linha.
- **O teste do manifesto** passou a conferir o `scope` à parte, e o teste que usava esta configuração como exemplo de feature não entregue passou a tirar os exemplos do próprio `docs/README.md`, sem nomear a 33.
- **Nenhuma tela mudou,** então não há cenário novo no simulador nem captura. O `sync-no-access` mostra a árvore, e o canal só aparece no roteiro do dono.
- **O que o dono confere:** `docs/validation/33-own-github-login.md`. A parte 3 precisa de um Codespace com o login feito no `gh`; as partes 1 e 2 rodam no workspace de exemplo. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono marcar.
- **Só o dono vê, no Codespace** (`docs/reference/manual-checks.md`): se o valor da aba User chega à janela do Codespace com o `scope` `machine` (não confirmado; senão, a aba do Codespace); um repo em `no access` ganhar dados depois do Sync, com o `git fetch` de verdade trocando de credencial; o Push, o Start e o `Create PR` num repo que o token não alcança; um workspace com a chave ligada não ligar nada; e o `gh auth git-credential` contra o GitHub de verdade, marcado como não conferido em `docs/reference/git-commands.md`.
- **Sem comando novo de `git`:** o ajudante vai pelo ambiente da chamada, conferido no sandbox com `git credential fill` (`docs/reference/git-commands.md`). Comando novo do `gh`, nunca rodado contra o GitHub: `gh auth git-credential get`.
- **Sem teste dentro de um VS Code de verdade** nesta feature.

## Fora do escopo

- Fazer o login no `gh` pelo usuário, ou guiar esse login.
- Dar o login completo às sessões, e o teste do terminal das sessões (vai para a feature das sessões).
- Guardar qualquer token, inclusive no armazenamento de segredos do VS Code.
- Escolher entre várias contas do `gh`.
- Trocar a credencial da instalação das dependências.
- Buscar de novo ao mudar a configuração.
- Um aviso novo na confirmação do Push ou no tooltip.
- O ajudante de credencial para um GitHub de empresa.
- O botão "Diagnose" da linha `no access` (é do `09-sync`; esta feature só acrescenta a linha `Credentials:` ao bloco dele).

## Depende de

- `09-sync`.
- `16-pr-status`.
- `sessions-open.md` não é obrigatória: é de onde vem o critério dos terminais, que ficou lá.
