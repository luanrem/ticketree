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

Supõe as recomendações dos itens 1 a 5 de "Em aberto".

- O Pull e o avanço da Reference rodam o merge com `--no-autostash`. Com uma alteração local no caminho, os dois recusam, e o commit, o arquivo, o stage e a lista de stash ficam como estavam, com `merge.autoStash` ligado ou não.
- O avanço da Reference roda com `GIT_TERMINAL_PROMPT=0`, como a busca e o Pull. O git nunca para a fila para pedir usuário e senha.
- O avanço da Reference tem um limite de tempo. Quando o limite estoura, o avanço conta como falha daquele repo, vai uma linha ao canal de saída e a fila segue para o próximo repo.
- O Pull continua sem limite de tempo e com os hooks do repo, como a feature 12 decidiu.
- Os testes que ligam a extensão num sandbox desligam a extensão e esperam o que ela deixou rodando antes de apagar a pasta. `pnpm test` passa no Mac várias vezes seguidas.
- Os documentos passam a dizer o que o código faz: o ADR 0009, o `DESIGN.md`, o `docs/reference/git-commands.md` e as linhas velhas da `09-sync` e da `12-pull`.
- Cada teste apontado em "Testes que não provam o critério" ou passa a provar o critério, ou sai da lista com o motivo escrito.
- O texto dos avisos, as linhas das views e os botões não mudam. A única linha nova na tela é a do canal de saída quando o avanço estoura o limite.

## Critérios de aceitação

Nada aqui muda o que as capturas do simulador mostram. Cada critério diz onde é verificado.

- [ ] Em `ACME-202`, com `merge.autoStash=true` na configuração do clone e uma alteração fora do stage num arquivo com versão que os 4 commits tocam, o Pull recusa: a branch fica no mesmo commit, o arquivo fica igual e `git stash list` fica vazio. (teste do adaptador, com o sandbox)
- [ ] O mesmo caso sem `merge.autoStash` também recusa, com a primeira linha `error: Your local changes to the following files would be overwritten by merge:`. (teste do adaptador, com o sandbox)
- [ ] O Pull roda `git merge --ff-only --no-autostash origin/<branch>`. (teste do adaptador)
- [ ] O avanço da Reference roda `git merge --ff-only --no-autostash origin/<default>`, com `GIT_TERMINAL_PROMPT=0` mesmo quando o ambiente diz `1`. (teste do adaptador)
- [ ] Com um limite curto dado pelo teste e um avanço que não termina, o processo é encerrado e o resultado é uma falha com o texto do limite. (teste do adaptador)
- [ ] Depois de um avanço que estourou o limite, a fila busca o repo seguinte, e o canal de saída recebe `{pasta da Reference}: {texto do limite}`. (teste do núcleo)
- [ ] Depois de um avanço encerrado pelo limite, a Reference está no commit de antes ou no commit novo, sem arquivo pela metade, e um Sync seguinte dá certo. (teste do adaptador, com o sandbox; depende do item 3 de "Em aberto")
- [ ] `docs/reference/git-commands.md` tem `--no-autostash` nas linhas do Pull e do avanço da Reference, com o que o sandbox confirmou, e a linha do avanço diz o ambiente, o limite e o que acontece com os hooks. (leitura do documento, no pull request)
- [ ] `pnpm test` passa 10 vezes seguidas no Mac do dono. (só o dono confere; ver item 6 de "Em aberto")
- [ ] Nenhum teste apaga a pasta do sandbox com a extensão ainda ligada: os cinco arquivos de teste citados desligam o contexto antes. (leitura do código, no pull request)
- [ ] O ADR 0009 diz o que o Sync e o Pull mudam nos repos, pelo git, além dos quatro lugares. (leitura do documento)
- [ ] O `DESIGN.md` e a `12-pull` não dizem mais que o Pull não usa a rede sem a ressalva do clone com `--filter=blob:none`. (leitura do documento)
- [ ] Cada um dos nove testes da lista tem um teste que falha quando a regra do critério é retirada, ou uma linha em "Decisões do planejamento" que diz por que ficou como está. (os testes; leitura do documento)

## Decisões já tomadas

- Os achados entram numa feature própria, a pedido do dono em 2026-12-08, como foi com a 07 e a 08.
- O Pull não tem limite de tempo e roda os hooks do repo (feature 12). Esta feature não muda isso.
- A Reference só é avançada depois de uma busca que deu certo e de uma releitura que a mostra na default, sem alteração e sem commit local (feature 09).
- Toda busca passa pela fila única, um repo de cada vez (ADR 0008).
- Um comando de git só entra no código depois de estar em `docs/reference/git-commands.md`, confirmado no sandbox (regra do `CLAUDE.md`).

## Testing Decisions

- **Autostash (adaptador, contra o sandbox):** o teste liga `merge.autoStash` na configuração do próprio clone do sandbox, e não na do usuário. Confere o commit, o conteúdo do arquivo, o stage e `git stash list`.
- **Guardas do avanço (adaptador):** o mesmo jeito dos testes da busca: o ambiente que o processo recebe, e um limite curto dado pelo teste com um comando que não termina.
- **A fila depois de um avanço que falhou (núcleo):** com o git imitado.
- **Limpeza dos testes:** a correção é desligar e esperar, e não tentar apagar de novo. Tentar de novo esconde o trabalho que ficou rodando.
- **Não se testa:** o que o git faz dentro do merge.
- **Só o dono testa à mão:** rodar `pnpm test` várias vezes no Mac; ver se o Codespace tem `merge.autoStash` ligado (`git config --get merge.autoStash`); com a configuração ligada no clone de exemplo, clicar no Pull com uma alteração no caminho e ver a recusa.

## Em aberto (para o grill)

1. **Como desligar o autostash.** `--no-autostash` na linha de comando ou `-c merge.autoStash=false`. Recomendação: `--no-autostash`, que o experimento confirmou no git 2.56.1. Fato a verificar: desde que versão do git o `merge` aceita essa opção, e qual é a mínima que a extensão promete.
2. **O avanço da Reference também ganha `--no-autostash`?** A releitura já barra uma Reference com alteração, e o caso só acontece com uma alteração feita entre a releitura e o merge. Recomendação: sim, para os dois merges serem o mesmo comando e a recusa não depender da configuração do usuário.
3. **O limite de tempo do avanço.** O Pull não tem limite porque um merge cortado no meio deixa arquivos escritos pela metade. O avanço roda o mesmo merge, mas dentro da fila, onde um comando parado prende tudo. Recomendação: `GIT_TERMINAL_PROMPT=0` sem discussão, e um limite igual ao da busca (2 minutos), com teste no sandbox do que sobra na pasta depois do corte. Se o corte deixar a Reference num estado que a extensão não sabe mostrar, a recomendação muda para: sem limite, e o item Busca mostra em que repo a fila está.
4. **Os hooks no avanço da Reference.** O `post-merge` do clone roda no avanço, na fila, a cada Sync e a cada busca periódica. No Pull isso foi decidido; no avanço, não. Recomendação: desligar os hooks no avanço (`-c core.hooksPath=/dev/null`, confirmado no experimento). A Reference é só leitura, e um hook que instala dependências não tem o que fazer ali. Fato a verificar: se algum repo de verdade do dono tem `post-merge`.
5. **Que outras configurações do usuário mudam o merge.** Por exemplo `branch.<nome>.mergeOptions` e `merge.ff`. Recomendação: quem planeja lista as que mudam um `merge --ff-only` e decide caso a caso; o que não for barrado fica escrito em `docs/reference/git-commands.md`.
6. **Como saber que o teste do Mac ficou bom.** A verificação do GitHub não roda em macOS, e o repositório é privado, onde esse tipo de máquina custa mais. Recomendação: corrigir pela causa (desligar e esperar antes de apagar), o dono roda `pnpm test` 10 vezes no Mac, e nenhuma máquina macOS entra na verificação.
7. **A causa da falha é mesmo a prévia de conflito?** É suspeita. Recomendação: o primeiro ticket confirma, fazendo a falha acontecer sempre (por exemplo, com uma prévia lenta), antes de corrigir.
8. **O ADR 0009.** Emendar o ADR 0009 ou escrever um novo sobre o que a extensão muda nos repos. Recomendação: emendar. Os quatro lugares continuam sendo os únicos onde a extensão grava dado dela; o que o Sync e o Pull mudam é feito pelo git, a pedido do usuário ou da fila, e ganha um parágrafo próprio com a lista. Vizinho deste item: a SOF-183 corrige a frase do backlog `add-existing-subtask` que chama a state folder de único lugar de dados da extensão (SOF-175).
9. **Os nove testes.** Recomendação: quem planeja confirma cada um lendo o teste. O que for confirmado ganha teste; o que não for sai da lista com o motivo.
10. **Os documentos das features 09 e 12.** As linhas velhas são de features entregues. Recomendação: corrigir a linha e deixar uma nota curta com a feature que mudou o comportamento, como as seções "Mudanças da correção" já fazem.

## Fora do escopo

- Mudar o que o Pull faz além da recusa: buscar antes, limite de tempo, hooks.
- O Pull num worktree em que uma sessão está trabalhando. Fica para `session-state`, como a feature 12 decidiu.
- O Pull com `index.lock` na pasta. A feature 12 não trata, e nenhum defeito foi visto.
- Os objetos soltos que a prévia de conflito grava no clone. São inofensivos.
- Rodar a verificação do GitHub em macOS.
- A validação do dono das features 04 a 12, que continua pendente em `docs/validation/README.md`.
- Os achados SOF-168 (o erro de leitura das pastas do git de um worktree vai ao canal de saída sem tirar o segredo) e SOF-178 (a cópia de `firstLine` em `src/node/disk.ts`). Já estão na feature de correções SOF-187, que tem spec.
- O Update e o unshallow, que continuam no backlog.

## Depende de

- `09-sync`: a fila e o avanço da Reference.
- `10-background-refresh`: a busca periódica, que também avança a Reference.
- `11-conflict-preview`: a prévia, suspeita da falha do teste.
- `12-pull`: o Pull.
- `08-git-letter-in-worktrees`: três dos nove testes.
