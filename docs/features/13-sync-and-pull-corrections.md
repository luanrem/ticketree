# 13: Sync and Pull corrections

## O que é

A correção do que uma auditoria das features 08 a 12 achou em 2026-12-08, depois de as cinco entregues. Nenhum critério de aceitação ficou sem implementação. Sobraram três defeitos, alguns documentos que dizem uma coisa onde o código faz outra, e nove testes que não provam o critério que citam.

Os três defeitos:

1. O Pull deixa de recusar quando o git do usuário tem `merge.autoStash` ligado. Ele guarda a alteração local, avança a branch e reaplica a alteração, e pode deixar marcas de conflito no arquivo. A feature 12 promete que uma recusa não muda nada na pasta.
2. O avanço da Reference roda sem as duas guardas que a busca tem: pode parar para pedir usuário e senha, e não tem limite de tempo. Ele roda na fila única, a cada Sync e a cada busca periódica.
3. `pnpm test` falha no Mac do dono em duas de três execuções, na limpeza de um teste. A verificação do GitHub, que só roda em Linux, passa.

Depois desta feature, o Pull e o avanço da Reference recusam do mesmo jeito qualquer que seja a configuração de git do usuário, um avanço não prende a fila do Sync, `pnpm test` passa no Mac, e os documentos dizem o que o código faz.

### O que foi visto

Fatos de 2026-12-08, no commit `d868965`, no Mac do dono, com git 2.56.1 e Node 24. Cada fato diz de onde vem: de um experimento, da leitura do código, ou da leitura que três agentes fizeram dos testes. O que veio dos agentes e não foi refeito está marcado como achado da leitura.

Três features de correção entram antes desta na fila. Elas existem só no Paperclip, sem documento em `docs/`: a SOF-183 (correções das correções da 10), a SOF-187 (correções das correções da 11) e a SOF-165 (correções da 12). A SOF-165 muda a linha do erro do Pull e do avanço da Reference, no mesmo trecho de `src/node/git.ts` que esta feature toca. As linhas de código citadas aqui são do commit `d868965`: quem planeja relê o código depois das três.

**O Pull e `merge.autoStash`.** Experimento numa pasta temporária, fora do sandbox, com a configuração de git isolada: um clone um commit atrás do remoto, e um arquivo com versão, alterado e fora do stage, que o commit que chega também altera.

- Sem a configuração, `git merge --ff-only origin/main` recusa com `error: Your local changes to the following files would be overwritten by merge:`. O commit e o arquivo ficam como estavam. É o que a feature 12 espera.
- Com `merge.autoStash=true`, o git responde `Created autostash`, `Fast-forward` e `Applied autostash.`. O commit avança, o arquivo fica com as duas alterações e o `git status` mostra ` M`. Nada é recusado.
- Com `merge.autoStash=true` e a mesma linha alterada dos dois lados, o fast-forward acontece e a reaplicação dá conflito. O arquivo fica com as marcas `<<<<<<< Updated upstream` e `>>>>>>> Stashed changes`, o `git status` mostra `UU`, e sobra um `stash@{0}: autostash`.
- Com `--no-autostash` na linha de comando e a configuração ligada, o git recusa como no primeiro caso.
- No código, `src/node/git.ts:317` roda `git merge --ff-only origin/<branch>` com a configuração de git do usuário. `docs/reference/git-commands.md` não fala de autostash.
- O git global do dono não tem `merge.autoStash`. A configuração do Codespace não foi vista.
- O critério 6 da `12-pull` ("uma alteração local num arquivo que os 4 commits tocam") não tem teste com um arquivo que já existe, alterado e fora do stage. As recusas testadas em `src/node/git-pull.test.ts` são as de `docs/filters.md`, um arquivo novo: sem adicionar e no stage.

**O avanço da Reference.** Leitura do código e um experimento.

- `src/node/git.ts:302` roda `git merge --ff-only origin/<default>` pelo ajudante genérico da linha 98, com o ambiente do processo: sem `GIT_TERMINAL_PROMPT=0` e sem limite de tempo. A busca (linha 260) tem as duas guardas. O Pull (linha 317) tem a primeira e, por decisão da feature 12, não tem a segunda.
- `src/core/sync-queue.ts` espera o avanço de cada repo antes de passar ao seguinte. Um avanço que não termina para o Sync em andamento e toda busca periódica depois dele.
- `docs/reference/git-commands.md` diz que, num clone feito com `--filter=blob:none`, o `merge` precisa de rede e de credencial. É o clone que o mesmo documento recomenda no lugar do raso.
- Experimento: um hook `post-merge` do clone roda num `git merge --ff-only`. Com `-c core.hooksPath=/dev/null` ele não roda, e o avanço acontece igual. O Pull roda os hooks por decisão. Do avanço da Reference nenhum documento diz se roda.
- O avanço com `merge.autoStash` ligado não foi experimentado. A Reference só é avançada quando a releitura a mostra sem alteração, então o caso depende de uma alteração feita entre a releitura e o merge.
- Ninguém viu a fila presa. É risco lido no código.

**O teste que falha no Mac.** Três execuções de `pnpm test`.

- Os 2.280 testes passam nas três. Em duas, o comando sai com falha: `ENOTEMPTY` ao apagar `…/sandbox/workspace/web-app/.git/objects`, no `afterAll` de `src/vscode/file-decorations.test.ts:303`.
- Esse teste liga a extensão num sandbox de pasta temporária e apaga a pasta sem desligar a extensão antes.
- Suspeita, não confirmada: a prévia de conflito de `ACME-201` ainda está rodando, e o `git merge-tree --write-tree` grava objetos na pasta enquanto ela é apagada.
- A mesma limpeza está em `src/vscode/conflict-preview.test.ts:150`, `src/vscode/sync.test.ts:618`, `src/vscode/background-refresh.test.ts:314` e `src/vscode/changed-files.test.ts:32`.
- A verificação do GitHub roda só em `ubuntu-latest`. `typecheck`, `lint`, `build` e `package` passam no Mac.

**Documentos que não batem com o código.**

- O ADR 0009 diz que "a extensão grava em quatro lugares e mais nenhum". O Sync e o Pull mudam os repos pelo git: o avanço da Reference e o Pull mudam arquivos da pasta, e a busca e a prévia de conflito gravam objetos dentro do clone. O ADR não fala disso.
- O `DESIGN.md:263` e a decisão 5 da `12-pull` dizem que o Pull não usa a rede. O `docs/reference/git-commands.md` diz que num clone com `--filter=blob:none` o `merge` precisa dela.
- `docs/features/09-sync.md:17` diz que o item Busca some quando a fila esvazia. Desde a feature 10 ele passa a `fetched just now`. O comentário de `sim/scenarios/sync-no-access.ts:27` diz o mesmo.
- Achado da leitura: `docs/features/09-sync.md:63` aponta `src/node/git-sync.test.ts` e `scripts/sandbox.test.ts` para critérios que são conferidos em `src/vscode/sync.test.ts`.
- Achado da leitura: o C8 do `DESIGN.md` não traz o que as correções 2, 6 e 7 da feature 10 mudaram no item Busca.
- Achado da leitura: quatro linhas que o canal de saída recebe não estão no `DESIGN.md`: `ticketree.lastFetch: {error}`, `{viewId}: {error}`, `git reported a conflict without naming a file` e `git failed`. Depois da feature de correções SOF-196, as duas primeiras estão no C11 do `DESIGN.md` (como `ticketree.lastFetch: {primeira linha do erro}` e `{id da view}: {primeira linha do erro}`); sobram as duas últimas.

**Testes que não provam o critério.** Achados da leitura, um por critério, para quem planeja confirmar.

- `08`, critério 2 (nenhum pedido para pasta de Reference): o teste nunca configura `ticketree.referenceRepos`, então não há Reference para ficar sem pedido.
- `08`, critério 4 (as views têm as mesmas linhas): só as linhas da view `Stories` são comparadas.
- `08`, critério 5 (a API do Git do VS Code não é usada para mais nada): ler outro membro da API não faz nenhum teste falhar.
- `10`, critério 5 (a busca por fora no minuto 14): a ordem das conferências deixa o critério mal provado.
- `10`, critério 7 (o alcance `all` com um repo que só tem worktree): provado só pela soma de dois testes, sem um teste do caso.
- `10`, critério 11 (`not fetched yet` com a fila parada): o caso não é montado num teste da camada fina.
- `11`, critério 8 (worktree no repo raso `docs-site`): o teste passa sem exercitar a regra.
- `11`, critério 18 (o limite padrão de 30 segundos): o texto `timed out after 30 seconds` com o limite padrão não é conferido.
- `12`, critério 6: o caso descrito acima, e o aviso de erro não é conferido de ponta a ponta nessa recusa.

## Como deve ser

- O Pull e o avanço da Reference rodam o merge com `--no-autostash`. Com uma alteração local no caminho, os dois recusam, e o commit, o arquivo, o stage e a lista de stash ficam como estavam, com `merge.autoStash` ligado ou não, e também com `--autostash` em `branch.<nome>.mergeOptions`.
- O avanço da Reference roda `git -c core.hooksPath=/dev/null merge --ff-only --no-autostash origin/<default>`, com `GIT_TERMINAL_PROMPT=0` mesmo quando o ambiente diz `1`, com limite de 2 minutos e sem limite de tamanho de saída. O git nunca para a fila para pedir usuário e senha, e o hook `post-merge` do clone não roda.
- Quando o limite estoura, o avanço conta como falha daquele repo, o canal de saída recebe `{caminho da Reference}: timed out after 2 minutes`, o mesmo texto da busca, e a fila segue para o próximo repo. Depois do corte, a Reference é relida como depois de qualquer avanço: no commit de antes ou no novo, em dia, ou em alerta `local changes` se sobrar arquivo pela metade.
- O Pull continua sem limite de tempo e com os hooks do repo, como a feature 12 decidiu.
- Com `merge.verifySignatures` ligado, o Pull e o avanço respeitam a configuração: o git recusa um commit sem assinatura, nada muda, e a recusa aparece como qualquer outra.
- Os testes que ligam a extensão num sandbox de pasta temporária desligam a extensão e esperam o que ela deixou rodando antes de apagar a pasta, sem tentar apagar de novo. `pnpm test` passa no Mac do dono (a conferência é dele).
- Os documentos dizem o que o código faz: o ADR 0009, o `DESIGN.md`, o `docs/reference/git-commands.md` e as linhas velhas da `09-sync` e da `12-pull`.
- Cada teste apontado em "Testes que não provam o critério" ou passou a provar o critério, ou saiu da lista com o motivo escrito (ver "Os nove testes").
- O texto dos avisos, as linhas das views e os botões não mudam. A única linha nova na tela é a do canal de saída quando o avanço estoura o limite.

## Critérios de aceitação

Nada aqui muda o que as capturas do simulador mostram. Cada critério diz onde é verificado.

- [x] Em `ACME-202`, com `merge.autoStash=true` na configuração do clone e uma alteração fora do stage num arquivo com versão que um commit novo do remoto também muda (`src/filters.ts`), o Pull recusa: a branch fica no mesmo commit, o arquivo fica igual, o stage fica igual e `git stash list` fica vazio. O mesmo com `--autostash` em `branch.ACME-202-filter-types.mergeOptions`. (teste do adaptador, com o sandbox)
- [x] O mesmo caso sem `merge.autoStash` também recusa, com a primeira linha `error: Your local changes to the following files would be overwritten by merge:`, e o aviso que o núcleo monta é `Pull failed in shared-types (202). error: Your local changes to the following files would be overwritten by merge:`. (teste do adaptador, com o sandbox)
- [x] O Pull roda `git merge --ff-only --no-autostash origin/<branch>`. (teste do adaptador)
- [x] O avanço da Reference roda `git -c core.hooksPath=/dev/null merge --ff-only --no-autostash origin/<default>`, com `GIT_TERMINAL_PROMPT=0` mesmo quando o ambiente diz `1`. (teste do adaptador)
- [x] O avanço da Reference com `merge.autoStash=true` na configuração da Reference e um arquivo alterado recusa, sem mudar o commit, o arquivo nem a lista de stash. (teste do adaptador, com o sandbox)
- [x] Com um limite curto dado pelo teste e um avanço que não termina, o processo é encerrado e o resultado é uma falha com o texto `timed out after 2 minutes`. (teste do adaptador)
- [x] Depois de um avanço que estourou o limite, a fila busca o repo seguinte, e o canal de saída recebe `{caminho da Reference}: timed out after 2 minutes`. (teste do núcleo)
- [x] Depois de um avanço de verdade cortado no meio (um filtro lento no checkout), a Reference está no commit de antes ou no novo, em dia, ou em alerta `local changes`, e a busca seguinte do repo dá certo. (teste do adaptador, com o sandbox)
- [x] O avanço não roda o hook `post-merge` do clone, e o Pull continua rodando o dele. (teste do adaptador, com o sandbox)
- [x] Os três limites padrão do adaptador (busca 2 minutos, prévia 30 segundos, avanço 2 minutos) ficam num lugar só, e um teste confere os três valores. (teste do adaptador)
- [x] Nenhum teste que liga a extensão num sandbox de pasta temporária apaga a pasta com a extensão ainda ligada: os onze arquivos desligam a extensão e esperam o trabalho dela antes do `rm`, que não tenta de novo. A causa foi vista antes da correção: com uma prévia de conflito lenta, o `rm` falha com `ENOTEMPTY`. (teste do adaptador e da camada fina; leitura do código, no pull request)
- [ ] `pnpm test` passa 10 vezes seguidas no Mac do dono. (só o dono confere, com `docs/validation/13-sync-and-pull-corrections.md`; ver "O que fica com o dono")
- [x] `docs/reference/git-commands.md` tem `--no-autostash` nas linhas do Pull e do avanço da Reference, com o que o sandbox confirmou, e a linha do avanço diz o ambiente, o limite, os hooks e o que um corte deixou. As configurações testadas e as não testadas estão lá. (leitura do documento, no pull request)
- [x] O ADR 0009 diz o que o git muda nos repos, além dos quatro lugares. (leitura do documento)
- [x] O `DESIGN.md` e a `12-pull` não dizem mais que o Pull não usa a rede sem a ressalva do clone com `--filter=blob:none`; o C8, o C11 e o `09-sync` dizem o que o código faz. (leitura do documento)
- [x] Cada um dos nove testes da lista tem um teste que falha quando a regra do critério é retirada, ou uma linha em "Os nove testes" que diz por que ficou como está. (os testes; leitura do documento)

## Decisões já tomadas

- Os achados entram numa feature própria, a pedido do dono em 2026-12-08, como foi com a 07 e a 08.
- O Pull não tem limite de tempo e roda os hooks do repo (feature 12). Esta feature não muda isso.
- A Reference só é avançada depois de uma busca que deu certo e de uma releitura que a mostra na default, sem alteração e sem commit local (feature 09).
- Toda busca passa pela fila única, um repo de cada vez (ADR 0008).
- Um comando de git só entra no código depois de estar em `docs/reference/git-commands.md`, confirmado no sandbox (regra do `CLAUDE.md`).

## Testing Decisions

- Um bom teste aqui confere o que sai: o comando e o ambiente que o git recebe, o commit, os arquivos, o stage e a lista de stash depois de uma recusa, a linha exata do canal de saída, o texto do aviso.
- **Recusa com autostash (adaptador, contra o sandbox):** a configuração vai no clone do sandbox, nunca na do usuário. O Pull roda três vezes (sem configuração, com `merge.autoStash=true`, com `mergeOptions=--autostash`) e o avanço roda com `merge.autoStash=true`. O commit que muda o arquivo vai para o remoto do sandbox e é desfeito no fim; o workspace de exemplo não muda.
- **O comando, a senha e o limite do avanço (adaptador):** com o `fakeGit` de `src/node/fake-git.ts`, que escreve os argumentos e o `GIT_TERMINAL_PROMPT` recebidos, e um que não termina, com limite curto dado pelo teste. Os três limites padrão são conferidos pelo valor, porque esperar o limite real é lento demais.
- **O que sobra depois de um corte (adaptador, contra o sandbox):** um avanço de verdade cortado no meio, com um filtro lento configurado na Reference do sandbox. O que o sandbox mostrou está em `docs/reference/git-commands.md`.
- **A fila depois de um avanço que estourou (núcleo, git imitado).**
- **Hooks no avanço (adaptador, contra o sandbox):** um `post-merge` no clone que escreve um arquivo; o avanço acontece e o arquivo não aparece.
- **A limpeza:** primeiro o teste que mostra a falha sempre (o primeiro commit do pull request da causa); depois, a correção, e a leitura no pull request de que cada teste desliga e espera antes de apagar.
- **Os nove testes:** cada confirmado ganhou o teste descrito em "Os nove testes", na camada que a descrição diz.
- **Documentos:** leitura na revisão.
- **Não se testa:** o que o git faz dentro do merge; a rede de verdade (o remoto do sandbox é uma pasta local); nada roda num VS Code de verdade; nenhuma captura de tela muda.
- **Só o dono confere (`docs/reference/manual-checks.md` e `docs/validation/13-sync-and-pull-corrections.md`):** `pnpm test` 10 vezes seguidas no Mac; `git config --get merge.autoStash` no Codespace; com `merge.autoStash=true` no clone de exemplo, clicar no Pull de `ACME-202` com uma alteração no caminho e ver a recusa, sem marcas de conflito e com `git stash list` vazio.

## Decisões do planejamento

O planejamento (SOF-222) respondeu os dez itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-08, num cartão de 18 perguntas. Todas seguiram a recomendação. A spec foi conferida contra a `main` de novo em 2026-12-09, na vez da feature, e nenhuma decisão deixou de valer.

1. **Como desligar o autostash:** `--no-autostash` na linha de comando, e não `-c merge.autoStash=false`. A opção na linha de comando vence também o `--autostash` de `branch.<nome>.mergeOptions`; a troca de configuração não vence.
2. **O avanço da Reference também recusa com alteração no caminho**, mesmo com o autostash ligado: os dois merges são o mesmo comando.
3. **Nenhuma versão mínima do git é prometida.** O `docs/reference/git-commands.md` diz desde que versão a opção existe (2.27) e em que git foi conferida (2.47.3).
4. **O avanço da Reference tem limite de 2 minutos e nunca para pedindo senha** (`GIT_TERMINAL_PROMPT=0`). Um avanço cortado deixa a Reference no commit de antes ou no novo, em dia, ou em alerta `local changes`; nenhum estado novo na tela.
5. **A linha do avanço encerrado pelo limite é o mesmo texto da busca:** `{caminho da Reference}: timed out after 2 minutes`.
6. **O avanço da Reference não roda os hooks do repo** (`-c core.hooksPath=/dev/null`). O Pull continua rodando os dele.
7. **`merge.verifySignatures` é respeitado** no Pull e no avanço, e fica anotado no documento dos comandos.
8. **As outras configurações testadas**, que não mudam o resultado (`merge.ff=false`, `--no-ff` em `mergeOptions`), ficam só anotadas, sem código. Submódulos e Git LFS não foram testados e também ficam anotados.
9. **O teste da recusa com autostash** cria no remoto o commit que muda um arquivo que já existe; o workspace de exemplo não muda.
10. **A falha do Mac:** a correção vai pela causa, e o dono roda `pnpm test` 10 vezes seguidas no Mac. Nenhuma máquina macOS entra na verificação do GitHub.
11. **A causa é provada antes da correção.** Se não se confirmasse, o ticket pararia e avisaria.
12. **O ADR 0009 é emendado, não substituído:** os quatro lugares continuam os únicos onde a extensão guarda dados dela, e um parágrafo diz o que o git muda nos repos.
13. **O guia de tela ganha a ressalva do clone `--filter=blob:none`** no Pull; o botão Pull continua num repo `no access`.
14. **Nos documentos de features entregues**, a linha passa a dizer o que o código faz, com uma nota da feature que mudou.
15. **As duas linhas da prévia de conflito** (`git reported a conflict without naming a file` e `git failed`) entram no guia de tela, com o texto de hoje. O `git failed` só passou a sair de fato nas correções desta feature (SOF-278): antes, o adaptador mostrava a linha `Command failed: …` que o Node monta. Agora a regra vale para todo erro mudo do git (ver "Mudanças das correções de 2026-12").
16. **Os nove testes são conferidos um a um** na spec, e de novo na vez da feature.
17. **Cada parte é verificada onde este documento propõe;** o roteiro do dono traz as 10 execuções no Mac, o `merge.autoStash` do Codespace e o Pull com a configuração ligada.
18. **Quando escrever:** a spec saiu com os tickets, na vez da feature.

Decisões técnicas do planejamento:

- O avanço roda com saída sem limite de tamanho (`maxBuffer` infinito, já na `main` desde a SOF-245), para só o tempo dar `timed out`: com o limite de saída do Node, uma saída grande também encerraria o processo e apareceria como `timed out` sem ter passado do tempo.
- Os três limites padrão do adaptador (busca, prévia, avanço) ficam num lugar só, e o adaptador ganha a opção do limite do avanço, como já tinha a da busca e a da prévia.
- A limpeza vale para os onze arquivos de teste da camada fina que ligam a extensão num sandbox, e não só para os cinco que este documento citava: `file-decorations`, `conflict-preview`, `sync`, `background-refresh`, `changed-files`, `no-access`, `reference-locks`, `reference-view`, `stories-view`, `tab-labels` e `where-am-i-view`. Para isso, a extensão para de chamar disco e `git` depois que as `subscriptions` são descartadas, e a API de teste ganhou `workFinished()`.
- A recusa com autostash é provada também com `branch.<nome>.mergeOptions=--autostash`, porque é o caso que justificou a escolha de `--no-autostash`.
- O caso do Pull sem autostash, com `src/filters.ts` alterado, confere também o texto do aviso montado pelo núcleo: cobre o "de ponta a ponta" que a auditoria pediu para o critério 6 da 12.
- O núcleo da fila não mudou: ele já trata uma falha do avanço como uma linha no canal e segue.

### Os nove testes

Conferidos um a um na `main`, lendo o teste e o código que ele exercita: sete confirmados, um confirmado em parte e um não confirmado.

1. **08, critério 2 (nenhum pedido para pasta de Reference): confirmado.** O teste dos pedidos ao Git do VS Code nunca configurava `ticketree.referenceRepos`, que tem `[]` como padrão. Teste novo (camada fina): com as Reference do exemplo, os pedidos são exatamente os dos worktrees, e nenhum é de uma pasta de Reference (SOF-262).
2. **08, critério 4 (as views têm as mesmas linhas): confirmado.** Os testes só comparavam as linhas da view `Stories`. Teste novo (camada fina): com as Reference do exemplo e uma aba aberta num arquivo de `ACME-101`, as linhas das três views com e sem o Git são iguais, e cada view tem linhas (SOF-262).
3. **08, critério 5 (a API do Git do VS Code não é usada para mais nada): confirmado.** A imitação da extensão de Git passou a registrar cada membro lido (com teste dela, regra 8 do `CLAUDE.md`), e o teste da camada fina confere que os membros lidos estão entre os permitidos (SOF-262).
4. **10, critério 5 (busca por fora no minuto 14): confirmado em parte.** A metade do ciclo já era provada; a do item não. Teste novo (núcleo): depois de gravar a busca por fora no minuto 14, a releitura dá `fetched 14 min ago`, mantendo a conferência do ciclo no minuto 15 (SOF-263).
5. **10, critério 7 (o alcance `all` com um repo que só tem worktree): confirmado.** O fio entre o núcleo e a camada fina não tinha teste. Teste novo (camada fina, relógio imitado): com `ticketree.referenceRepos` sem `web-app`, o ciclo respeita a hora mais antiga do worktree de `web-app` e busca a pasta dele (SOF-263).
6. **10, critério 11 (`not fetched yet` com a fila parada): confirmado.** Os testes passavam pelo caso "nenhum repo conta", e não pelo de "um repo nunca buscado". Teste novo (camada fina, relógio imitado): a última busca de `docs-site` diz sempre "nunca buscado", o item fica em `not fetched yet` com o tooltip `Sync all repos`, e 14 minutos depois nenhuma busca nova começou (SOF-263).
7. **11, critério 8 (worktree no repo raso `docs-site`): confirmado.** O worktree do teste não estava atrás da default, então a regra do clone raso nunca era alcançada. Teste novo (adaptador, sandbox): um commit novo na `main` do remoto deixa o worktree atrás da default, a leitura dá clone raso, e nada é pedido ao git para a prévia (SOF-263).
8. **11, critério 18 (o limite padrão de 30 segundos): confirmado.** Todo teste dava o seu limite. Teste novo (adaptador): os três limites padrão ficam num lugar só e um teste confere os valores (SOF-260).
9. **12, critério 6 (recusa com alteração num arquivo que os 4 commits tocam): não confirmado; sai da lista.** Os 4 commits só criam `docs/filters.md`, que não existe no worktree: os dois casos de alteração local nele (criado e não adicionado, e no stage) têm teste contra o sandbox, e uma troca plausível do `pull` (autostash, checkout, reset) faz esses testes falharem. O aviso de erro é montado para toda falha do Pull, sem condição. O caso de um arquivo que já existe, alterado e fora do stage, não é do critério: entrou nesta feature, nos testes da recusa com autostash, que conferem também o texto do aviso (SOF-259).

## O que fica com o dono

O critério de `pnpm test` 10 vezes seguidas no Mac fica aberto até o dono rodar o roteiro. Os agentes não têm Mac, e a verificação do GitHub não roda em macOS. O teste da causa mostra a mesma falha (`ENOTEMPTY`) na máquina dos agentes sem a correção, e some com ela; só as 10 execuções no Mac mostram que a falha de lá acabou. O roteiro é `docs/validation/13-sync-and-pull-corrections.md`, e a pendência está em `docs/reference/manual-checks.md`.

## Mudanças das correções de 2026-12 (SOF-278)

Quatro achados da revisão desta feature (SOF-268, SOF-267, SOF-265 e SOF-266, aprovados na triagem SOF-271) entraram na feature de correções SOF-278, que não tem documento próprio. Foram dois tickets (SOF-295, PR #126, e SOF-296, PR #125). Esta rodada não tem roteiro de validação, item na lista do dono nem linha nova no índice: o estado que muda para quem usa só aparece com um git que falha sem escrever nada, que o dono não consegue provocar à mão no sandbox, e os testes do adaptador provam com um git de mentira. Nenhuma view, linha, ícone ou cor muda, e não há cenário novo do simulador.

1. **O erro mudo do git diz `git failed`** (SOF-268, SOF-295, PR #126). Quando o git rodava e saía com falha sem escrever nada, o adaptador usava a mensagem do erro do Node, que é a linha com o comando inteiro (`Command failed: git merge-tree …`). Ela chegava ao aviso do Pull, ao canal de saída (busca, prévia, avanço, leituras), ao tooltip do `no access` e ao bloco do Diagnose. Agora a primeira linha de uma falha é, nesta ordem: a primeira linha com texto do que o git escreveu no erro; se o git não começou a rodar (o código do erro é um texto, como `ENOENT`), a primeira linha da mensagem do sistema; senão, `git failed`, a constante `GIT_FAILED` que o núcleo já usava para a recusa sem linha. O erro inteiro é o que o git escreveu, aparado; ou a mensagem do sistema, se o git não começou; ou vazio. A mensagem `Command failed: …` nunca é usada. O aviso do Pull fica `Pull failed in shared-types (202). git failed`, e o canal só com a linha da pasta.
2. **O bloco do Diagnose termina com `git failed`** quando o erro inteiro da busca não tem texto, depois de `Command: git fetch --prune origin` (SOF-295, núcleo).
3. **As guardas dos pedidos ao git num lugar só** (SOF-265, SOF-295, PR #126). A busca, a prévia de conflito, o avanço da Reference e o Pull passam por um pedido com guardas, interno ao adaptador (`guarded` em `src/node/git.ts`): o ambiente com `GIT_TERMINAL_PROMPT=0` por cima, a saída sem limite, o limite de tempo de cada pedido (o Pull não tem) e a leitura de "parado pelo limite". Os textos dos limites, as opções de tempo do adaptador e os valores padrão não mudaram.
4. **O teste da causa em `turn-off.test.ts` limpa mesmo quando falha** (SOF-267, SOF-296, PR #125). Um `afterEach` no bloco dele desliga a extensão e apaga a pasta temporária com `force`. O corpo do teste continua conferindo que apagar a pasta, com a extensão desligada, resolve sem erro.
5. **O teste antigo dos pedidos ao Git perdeu a Reference do nome** (SOF-266, SOF-296, PR #125). Ele nunca configurava `ticketree.referenceRepos`, e agora se chama `asks for no Sub-task without a worktree and no folder of Other folders`. O comentário diz que a Reference é provada no teste de baixo, o da SOF-262 (item 1 de "Os nove testes").

Decisões do dono (SOF-279, 2026-12-10):

- Quando o git falha sem escrever nenhuma mensagem, a extensão mostra `git failed`, e não a linha `Command failed: …` do Node, nem `git failed (exit code 128)`.
- Esse texto vale para todo erro mudo do git, e não só para os três lugares em que o guia de tela já falava em `git failed` (o Pull, a prévia e o avanço): inclui o tooltip do `no access`, o bloco do Diagnose e as leituras (a branch, o worktree, a Reference, o arquivo no último commit, a hora da última busca e as pastas do git de um worktree).

Decisões do planejamento:

- O git que não começa a rodar mantém a mensagem do sistema (`spawn git ENOENT`), que já diz o motivo.
- O erro inteiro de um git mudo é vazio, e não `git failed`: com `git failed` nele, o canal do Pull repetiria a linha embaixo da linha da pasta. Quem mostra uma linha dele (o núcleo) diz `git failed`.
- O `git failed` do adaptador é a constante do núcleo, e não uma cópia.
- O pedido com guardas serve também ao Pull, que repetia o ambiente sem senha e a saída sem limite.
- As opções de tempo do adaptador continuam separadas (`fetchTimeoutMs`, `previewTimeoutMs`, `advanceTimeoutMs`): juntá-las num objeto mexeria em dez testes sem mudar nada para quem usa.
- O gancho de fim é um `afterEach`, no molde dos outros arquivos de teste da camada fina, e não um `try/finally`.
- O teste antigo dos pedidos ao Git não passa a configurar a Reference, para não duplicar a prova do teste de baixo.

## Em aberto

Os dez itens do grill foram respondidos (ver "Decisões do planejamento"). Sobram só as conferências do dono, acima.

## Fora do escopo

- Mudar o que o Pull faz além da recusa: buscar antes, limite de tempo, hooks.
- Prometer uma versão mínima do git ou descobrir a de cada comando.
- Código para `merge.ff`, `--no-ff` na configuração da branch, submódulos ou Git LFS: ficam anotados.
- Ignorar `merge.verifySignatures`.
- Tirar o botão Pull de um repo `no access`.
- O Pull num worktree em que uma sessão trabalha, como a feature 12 decidiu. Fica para `session-state`.
- O Pull com `index.lock` na pasta. A feature 12 não trata, e nenhum defeito foi visto.
- Os objetos soltos que a prévia de conflito grava no clone. São inofensivos.
- Rodar a verificação do GitHub em macOS.
- A validação do dono das features 04 a 12, que continua pendente em `docs/validation/README.md`.
- O Update, que continua no backlog, e o unshallow, que é a feature `17-unshallow`.

## Depende de

- `09-sync`: a fila e o avanço da Reference.
- `10-background-refresh`: a busca periódica, que também avança a Reference.
- `11-conflict-preview`: a prévia, suspeita da falha do teste.
- `12-pull`: o Pull.
- `08-git-letter-in-worktrees`: três dos nove testes.
