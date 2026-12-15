# Dados de exemplo

Tudo aqui é fictício. Não use nomes, chaves nem números de projetos reais em teste, cenário ou documento.

## O que existe

| Onde | O que é |
|---|---|
| `fixtures/workspace/z-tickets/` | Uma Stories folder pronta: Stories, Sub-tasks, issue files, specs e plan tickets, no formato que as skills gravam. |
| `scripts/sandbox.ts` | Monta um workspace completo numa pasta: os repos com remotos locais, a Stories folder copiada daqui e os worktrees. `pnpm sandbox` grava em `.sandbox/`. Os testes chamam a mesma função numa pasta temporária. |
| `fixtures/gh/` | Saídas gravadas do `gh`: a lista dos PRs da branch de cada Sub-task, como `gh pr list --json` a escreve, e um PR lido pelo endereço, como `gh pr view --json` o escreve, para os testes que leem PR sem rede e para o `gh` de exemplo do simulador (`sim/ports/example-gh.ts`). Ver `fixtures/gh/README.md`. |
| `fixtures/hooks/` | Entradas de hook do Claude Code, com os campos documentados, para os testes de estado de sessão e de cerca. |

## O workspace do sandbox

A default branch é `main` em todos os repos, menos em `admin-tools`, que usa `master`. Assim nenhum teste passa com o nome da default fixo no código.

| Repo | Reference | Para que serve |
|---|---|---|
| `billing-api` | na `main`, em dia | Repo da Sub-task `ACME-101` |
| `web-app` | na `main`, em dia | Repo das Sub-tasks `ACME-102` e `ACME-201` |
| `shared-types` | na `main`, em dia | Repo da Sub-task `ACME-202` |
| `docs-site` | na `main`, clone raso (`--depth=1`) | O caso `shallow` |
| `admin-tools` | na branch `ACME-104-audit-log`, fora da default | O caso `on a Sub-task branch` |
| `legacy-reports` | na `main`, com o remoto apontando para um caminho que não existe | O caso `no access` |

| Story | Sub-task | Repo e branch | Estado do worktree |
|---|---|---|---|
| `ACME-100` Late fees on invoices | `ACME-101` | `billing-api`, `ACME-101-late-fee` | 3 commits atrás da `main`, sem conflito; branch enviada; 2 arquivos staged: `src/late-fee.ts` (modificado) e `src/late-fee.test.ts` (novo). No último commit, `src/late-fee.ts` é `export function lateFee(): number {\n  return 0;\n}\n` e `src/late-fee.test.ts` não existe; é o lado esquerdo do diff, e o git de exemplo do simulador o dá (`sim/ports/example-worktrees.ts`) |
| | `ACME-102` | `web-app`, sem branch | Sem worktree. Tem plano. |
| `ACME-200` Invoice list filters | `ACME-201` | `web-app`, `ACME-201-invoice-filters` | 5 commits atrás da `main`, com conflito em 2 arquivos; 2 commits não enviados |
| | `ACME-202` | `shared-types`, `ACME-202-filter-types` | 4 commits atrás do próprio remoto; em dia com a `main` |
| `ACME-300` Export invoices to CSV | `ACME-301` | `billing-api`, sem branch | Sem worktree e sem plano |

Para a view `Where am I`, o `src/late-fee.ts` da Reference `billing-api` (o da `main`) é `export function lateFee(): number {\n  return 0;\n}\n`, e o do worktree de `ACME-101` é outro: `differs from REF`. O `src/late-fee.test.ts` só existe no worktree (`not in REF`). O disco de exemplo do simulador guarda esses três arquivos com o conteúdo do sandbox (`sim/ports/example-files.ts`), e também o `README.md` de cada Reference (`# {repo}`), que põe as seis pastas no workspace root, para o seletor `Choose Reference repos` do primeiro uso (feature 23) achá-las; um teste confere que o sandbox tem os mesmos bytes. O git de exemplo diz que cada uma é a raiz de um repositório.

`billing-api` e `web-app` guardam `.husky/pre-commit` no git, e `shared-types` não tem `.husky`. Os hooks do Husky estão instalados nos worktrees de `ACME-101` e de `ACME-201`, sem nenhum hook de verdade: o clone de cada um tem `core.hooksPath = .husky/_`, e o worktree tem a pasta gerada `.husky/_` só com um `.gitignore` que tem `*`, como o Husky 9 faz. Assim nenhum dos dois mostra `hooks missing`, o `●` não muda, e os commits que os testes fazem neles não rodam hook. Um worktree novo de `billing-api` ou de `web-app` não tem a pasta gerada e mostra `hooks missing` (`local only hooks missing`). Cada repo tem um arquivo de trava na raiz, de mentira, que o botão `Install` e o fim do Start leem para escolher o comando: `billing-api` tem `yarn.lock` (`yarn install --frozen-lockfile`), `web-app` tem `package-lock.json` (`npm ci`) e `shared-types` tem `pnpm-lock.yaml` (`pnpm install --frozen-lockfile`). Como os manifestos não têm dependência, esses arquivos de mentira não fazem a instalação falhar: com o npm 11.19 e o yarn 1.22, o `npm ci` de `web-app` e o `yarn install --frozen-lockfile` de `billing-api` dão certo sem rede e sem reescrever o arquivo de trava, nenhum dos dois cria a pasta gerada do Husky, e o do yarn deixa `node_modules/.yarn-integrity`, que `billing-api` não ignora (o `●` sobe). O cenário `subtask-hooks-missing` do simulador tira a pasta gerada do worktree de `ACME-101`, e o `subtask-installing` dá Start em `ACME-102`, em `web-app`, e segura o `npm ci` que vem depois. No git em memória dos testes e do simulador, um worktree novo lê os arquivos do repo (os hooks do Husky, o `core.hooksPath`, os arquivos de trava e o `node_modules`) como um worktree do mesmo clone, sem a pasta gerada: o de `ACME-102` em `web-app` tem `hooks missing` e `package-lock.json`, como no sandbox. Nenhum repo guarda `node_modules` no git: o teste das dependências guardadas comita `node_modules/left-pad/index.js` num worktree novo de `billing-api`. O sandbox não traz `ticketree.installCommands`, que só um usuário teria.

Na Stories folder há ainda três pastas que não são Story e caem em "Other folders": `OPS-7` (um ticket sem pai, no layout antigo, com plano direto na pasta), `_retro` e `scratch`. O arquivo `GLOSSARY.md` da raiz não é pasta e não aparece.

O plano de `ACME-101` tem quatro plan tickets, nenhum feito. O de `ACME-201` tem três, o primeiro feito. O de `ACME-102` tem dois; o segundo é travado por um plan ticket de `ACME-101`. O de `ACME-202` tem um, nenhum feito (`Plan  0 of 1 done · next 01`). `OPS-7` também tem plano, mas fica em "Other folders" e não tem linha `Plan`.

O cenário `plan-progress` (`sim/scenarios/plan-progress.ts`) acrescenta, no disco de exemplo do simulador, a linha `**Done:** 2026-11-24, {mensagem}` no fim do `01` de `ACME-102` e do `02` e do `03` de `ACME-201`, para mostrar o plano travado e o completo. O sandbox não muda.

Os testes do extra repo acrescentam, no git e no disco de exemplo do simulador, um worktree extra de `ACME-101` em `web-app` (`EXTRA_WORKTREE_101`, em `sim/ports/example-worktrees.ts`), ao lado do de `billing-api`, na branch `ACME-101-invoice-late-fee`, em dia com a `main` e sem alteração, com o arquivo `src/invoice.tsx`. O registro do repo principal (`primary-repos.json`) é montado por cada teste que precisa dele. O cenário `extra-repo-tree` (`sim/scenarios/extra-repo-tree.ts`) monta o mesmo worktree, com `src/invoice.tsx`, e o registro `{"version": 1, "subtasks": {"ACME-101": "billing-api"}}`, e abre as abas `late-fee.ts · 101` e `invoice.tsx · 101/web-app`, esta ativa. A Story 200 aparece fechada, para a view Reference caber na imagem. O sandbox não muda. O teste do adaptador do `Add extra repo…` (`src/node/git-add-extra-repo.test.ts`) cria, num sandbox de verdade, o worktree de `web-app` dentro da pasta de `ACME-101`, na branch nova `ACME-101-invoice`, e o tira no fim, com a branch; na falha (`bad..name`), nada fica. Os testes da camada fina criam o mesmo worktree no git e no disco de exemplo.

O cenário `pr-status` (`sim/scenarios/pr-status.ts`) acrescenta, no git e no disco de exemplo do simulador, um worktree de `ACME-102` em `web-app`, na branch `ACME-102-late-fee-row`, em dia com a `main` e sem alteração, que não tem PR (`no PR`), e faz o `gh` de exemplo falhar para `shared-types` com o texto montado `HTTP 404: Not Found` (`no access` em `ACME-202`). A mensagem de verdade do `gh` num repo sem acesso não está gravada. O sandbox não muda.

O cenário `add-story-new` (`sim/scenarios/add-story-new.ts`) acrescenta, no disco de exemplo do simulador, a pasta `z-tickets/ACME-400` vazia, como o botão "Add a Story…" a cria: a linha `400`, sem título, com a cor rosa (`ticketree.storyPink`), a próxima livre depois das de 100, 200 e 300, entre a Story 300 e "Other folders". O sandbox não muda.

O cenário `add-subtask-from-pr` (`sim/scenarios/add-subtask-from-pr.ts`) tira do disco de exemplo do simulador a pasta `z-tickets/ACME-200/ACME-201`, com o worktree dela, e roda o "Add existing Sub-task…" na Story 200 com o endereço `https://github.example/acme/web-app/pull/58` na caixa e o `gh` de exemplo, que responde com `pr-view-58.json`. A extensão cria a pasta vazia `ACME-201` e grava `z-tickets/.ticketree/pr-branches.json` com o repo `web-app` e a branch `ACME-201-invoice-filters`: a linha `201 web-app`, `no worktree`, selecionada na Story 200 aberta. O sandbox não muda.

Os cenários `start-pick-repo` e `start-pick-branch` (`sim/scenarios/`) clicam no "Start" e param num passo, sem responder: o primeiro, na linha `102 web-app`, com o passo do repo aberto e `web-app` marcado; o segundo, na linha `301`, com `billing-api` escolhido e o passo da branch aberto. Para o segundo, o git de exemplo do simulador diz que o remoto de `billing-api` tem também a branch `ACME-301-export-csv`, como se alguém a tivesse enviado depois do sandbox. O sandbox não muda.

O cenário `first-run-reference-pick` (`sim/scenarios/first-run-reference-pick.ts`) deixa `ticketree.referenceRepos` vazio nas configurações do workspace, mostra a view `Reference` e para no seletor `Choose Reference repos` do primeiro uso, aberto e sem resposta, com os seis repos do sandbox marcados. Nada é gravado. O sandbox não muda.

## Os PRs gravados

Cada arquivo é a lista dos PRs da branch, com um PR ou nenhum. Nenhum PR gravado vem de fork (`isCrossRepository` falso).

| Sub-task | Arquivo | PR | Estado |
|---|---|---|---|
| `ACME-101` | `pr-list-acme-101.json` | #220, "ACME-101: add late fee calculation" | aberto, checagens passando |
| `ACME-201` | `pr-list-acme-201.json` | #58, "ACME-201: filter the invoice list" | rascunho, uma checagem falhando |
| `ACME-202` | `pr-list-acme-202.json` | nenhum: a lista vazia | |

`pr-view-58.json` é o PR #58 lido pelo endereço `https://github.example/acme/web-app/pull/58`, como a caixa "Add existing Sub-task…" o lê: número 58, título "ACME-201: filter the invoice list", branch `ACME-201-invoice-filters`. O `gh` de exemplo responde por endereço só a ele; qualquer outro endereço falha com o texto montado `HTTP 404: Not Found`.

## O que o sandbox não traz

Estes casos não vêm prontos. O teste que precisa de um deles monta o caso em cima do sandbox, numa pasta temporária:

- um worktree com os casos da lista de arquivos alterados, montados em cima de um worktree novo de `billing-api`: um arquivo coberto pelo `.gitignore` (não aparece), um arquivo rastreado que foi apagado (aparece com o caminho que tinha), um renomeado com `git mv` (um item, com o caminho antigo) e um renomear sem stage (dois itens), um arquivo com espaço e acento no nome (sai como é), e um terceiro arquivo de `ACME-101` alterado sem stage (a terceira linha);
- os casos do diff de um arquivo alterado, montados em cima de um worktree novo de `billing-api`, ou nos de `ACME-101` e `ACME-202`, com o que se muda desfeito no fim: um arquivo binário (os 256 valores de byte, e um arquivo de mais de 1 MB) criado e comitado, com os bytes lidos de volta iguais; um arquivo de texto com fim de linha `CRLF` comitado com `core.autocrlf` ligado (o commit guarda `LF`, e a leitura devolve o que o commit guarda); um arquivo com espaço e acento no nome; um arquivo comitado e alterado de novo, no stage e no disco (vale o último commit); e um novo não acompanhado (`src/untracked.ts`, no worktree de `ACME-101`), que abre com o lado esquerdo vazio; um arquivo apagado (staged ou não) e um renomeado com `git mv`, que o último commit entrega pelo caminho que tinham (`package.json` de `ACME-101`), e a leitura num worktree que o git não lê, que é uma falha com a primeira linha do erro;
- os casos das cópias da view `Where am I`, que só o port em memória cobre: duas Sub-tasks de mesmo número em Stories diferentes (`ACME-101` e `OPS-101`, no mesmo repo), duas cópias com o mesmo conteúdo da Reference em dois worktrees (`same as REF` nos dois), e dois arquivos diferentes que não são UTF-8 (a mesma leitura como texto os juntaria);
- um worktree de `ACME-102` em `web-app`, numa branch nova saída de `origin/main`, criado com `git worktree add`: o caso de dois worktrees do mesmo clone, que o Sync recalcula juntos, e o primeiro, na ordem das Stories, a ser usado quando a Reference não está na lista. O teste o remove no fim;
- um repo com worktree fora da lista de Reference: o sandbox com `ticketree.referenceRepos` sem `web-app`, de modo que `web-app` só é alcançado pelos worktrees dele (`ACME-102` e `ACME-201`), e a busca roda na pasta do primeiro;
- uma Reference com alteração local: um arquivo alterado, ou um arquivo novo que o git ainda não acompanha;
- uma Reference na default com commit local: um commit na `main` de `billing-api` que o remoto não tem (`local commits`), feito pelo teste e desfeito no fim com `git reset --hard origin/main`;
- um remoto que não responde, para a busca que passa do tempo limite: um clone do sandbox com `remote.origin.uploadpack` igual a `sleep 30 #`, que faz o git esperar um programa que dorme. O teste dá um tempo limite curto à busca e confere que ela é encerrada com `timed out after 2 minutes`;
- a trava de busca: um clone do sandbox com um arquivo `.git/refs/remotes/origin/main.lock` criado pelo teste, e um commit novo no remoto, o que faz a busca falhar com `error: cannot lock ref … File exists.`, como faz a busca de outro processo (o autofetch do Git do VS Code, por exemplo). O teste apaga o arquivo no fim, e a mesma busca dá certo;
- os casos da leitura da última busca (`FETCH_HEAD`), montados em clones do remoto do sandbox feitos pelo teste, cada um com o seu: um clone recém-feito, que nunca foi buscado (`never`); o mesmo clone depois de `git fetch --prune origin`, com a hora de dentro do intervalo da busca (`fetched`), e depois de uma segunda busca que não trouxe nada, que também muda a hora; um worktree novo do clone (`ACME-199-note` e semelhantes, saídos de `origin/main`), buscado por dentro, o que grava o `FETCH_HEAD` da pasta própria dele e muda a hora lida; um clone cujo `origin` passa a apontar para `remotes/missing.git`, como o de `legacy-reports`, que deixa o `FETCH_HEAD` vazio (`failed`); um clone com a trava `refs/remotes/origin/main.lock` e um commit novo no remoto, que deixa o `FETCH_HEAD` com conteúdo (`fetched`); e uma pasta que não é repo, ou uma máquina sem `git` no `PATH` (`unreadable`). Um commit novo no remoto vem de um clone do remoto feito pelo teste, que comita e envia para a `main`, como o de `docs/NOTES.md` em `billing-api`;
- o ciclo da busca automática, que roda de verdade em cima do próprio sandbox, numa pasta temporária: o teste leva um commit novo à `main` do remoto de `billing-api` (a descrição de `ACME-101` passa de `↓3 ●2` para `↓4 ●2`), e confere que a Reference de `billing-api` avançou, que os arquivos staged e o commit de `ACME-101` e de `ACME-202` ficaram como estavam e que a falha de `legacy-reports` não mostra aviso;
- um clone do sandbox sem `origin/HEAD`, com o remoto dele apagado: `main` ou `master` pelo que o clone guardou, e sem nenhuma das duas, `default branch unknown`;
- um clone com o índice corrompido, que o git confirma como clone e não consegue ler: a falha de leitura da Reference;
- um worktree num clone raso (`docs-site`), que não pede a prévia de conflito, e um worktree em `admin-tools`, que está atrás da `master` quando o teste leva um commit novo ao remoto;
- os casos do Unshallow, em cima de `docs-site`, numa pasta temporária: uma branch nova no remoto (`ACME-399-pricing-page`, com `pricing.md`), que o clone raso não enxerga; um worktree de `docs-site` (`ACME-398-docs-note`, saído de `origin/main`) criado antes, com `index.md` alterado e `note.md` novo; e, depois do Unshallow, um commit novo na `main` do remoto (`faq.md`), que leva o worktree a `↓1` depois de uma busca. Os outros casos usam um remoto de `docs-site` só deles (uma cópia do do sandbox) e um clone raso dele: o remoto apagado do disco; o clone completado à mão com `git fetch --unshallow`, que ainda enxerga uma branch só, com uma branch nova no remoto (`ACME-397-support-page`); e a trava `refs/remotes/origin/main.lock`, com um commit novo na `main` do remoto, no clone raso e no completado à mão. O teste do botão Unshallow, na camada fina, usa o sandbox inteiro numa pasta temporária: o remoto de `docs-site` (`remotes/docs-site.git`) mudado de nome durante o teste, como o remoto apagado do disco, e devolvido no fim; e depois o Unshallow que dá certo, por último;
- um worktree em HEAD solto: um worktree de `billing-api` criado com `git worktree add --detach` no commit de `ACME-101` (`↓3`), com um commit novo e um arquivo alterado (`↓3 ↑1 ●1 hooks missing`); limpo, no mesmo commit, é o caso da prévia de conflito em HEAD solto (`↓3 · no conflicts hooks missing`);
- os casos da prévia de conflito, em cima do sandbox: o commit dos dois arquivos de `ACME-101` (`src/late-fee.ts` e `src/late-fee.test.ts`, que o sandbox deixa no stage), que leva a descrição de `↓3 ●2` a `↓3 · no conflicts ↑1` e é desfeito no fim com `git reset --soft HEAD~1`; um commit novo na `main` do remoto de `billing-api` que muda as mesmas linhas de `src/late-fee.ts` (`return 10;` no lugar de `return 0;`), buscado pelo teste com `git fetch` e desfeito no fim com `git update-ref` na `origin/main` da Reference, o que leva `ACME-101`, comitada, a `↓4 · conflict in 1 file ↑1`; o par de commits que a prévia lembrada usa: o commit de `ACME-101` depois de comitar os dois arquivos (muda, e o de `origin/main` fica), o `origin/main` de `billing-api` depois do commit novo no remoto e da busca (muda, e o commit do worktree fica), e um clone sem default conhecida (só o commit do worktree); e um worktree de `shared-types` com um arquivo de nome com espaço e acento (`relatório final/cobrança de multa.md`) criado nos dois lados, que dá o conflito com o caminho como é, sem aspas;
- os casos do Pull, em cima do worktree de `ACME-202` (4 commits atrás do próprio remoto), numa pasta temporária: uma alteração em `src/filters.ts`, que os 4 commits não tocam (`⇣4 from remote ●1`, e `●1` depois do Pull), desfeita no fim; 2 commits a mais na branch de `ACME-202` no remoto (`docs/fifth.md` e `docs/sixth.md`), enviados por um clone do remoto feito pelo teste e buscados sem reler a árvore, o que leva o remoto ao sexto commit; worktrees de `shared-types` saídos de `origin/main`, cada um numa branch nova (`ACME-299-scratch-N`) que o remoto também tem, com commits novos enviados à branch dela; e um desses worktrees em HEAD solto (`git switch --detach`), em que o Pull falha com `detached HEAD`;
- as recusas do Pull, em cima do worktree de `ACME-202`, numa pasta temporária, cada uma desfeita no fim: `docs/filters.md` criado, sem `git add` (o git recusa com `error: The following untracked working tree files would be overwritten by merge:`) e depois posto no stage (`error: Your local changes to the following files would be overwritten by merge:`); um commit local, `local.txt`, que o remoto não tem (`fatal: Not possible to fast-forward, aborting.`, depois das linhas `hint:`);
- o hook `post-merge` instalado no clone de `shared-types` (`.git/hooks/post-merge`), que grava o valor de `GIT_TERMINAL_PROMPT` num arquivo da pasta temporária, e outro que dorme 1 segundo, com o tempo limite da busca encurtado para 200 ms, para o Pull que não tem tempo limite;
- uma branch que nunca foi enviada (`local only`), que é um worktree novo de `billing-api` saído de `origin/main` (`local only hooks missing`, sem a pasta gerada do Husky);
- os hooks do Husky ausentes de `ACME-101`: a pasta `.husky/_` do worktree apagada, ou o `core.hooksPath` tirado do clone de `billing-api` (`↓3 ●2 hooks missing`), cada um desfeito no fim;
- os arquivos de trava, em worktrees novos de `billing-api` saídos de `origin/main`: um `package-lock.json` a mais ao lado do `yarn.lock`; o `yarn.lock` apagado, com um `packages/yarn.lock` numa subpasta, que não conta; e o `yarn.lock` trocado por um link para si mesmo, que faz a leitura falhar;
- a instalação, numa pasta temporária, com comandos inofensivos do shell no lugar do yarn, do npm e do pnpm: `pwd`, `echo`, `read`, `exit` e `kill`; nenhum teste roda um gerenciador de pacotes, que precisaria da rede;
- um worktree com o índice corrompido, em que o `status` falha com `fatal: .git/index: index file smaller than expected`: a falha de leitura do worktree;
- a pasta da Sub-task `ACME-104`, dona da branch em que `admin-tools` está;
- os casos do Start, numa pasta temporária: a branch `ACME-301-export-csv`, com um commit próprio, enviada ao remoto de `billing-api` depois do clone da Reference por um clone do remoto feito pelo teste, que a Reference não conhece; um clone de `billing-api` de uma branch só (`--single-branch`), que só conhece a `main`; a Sub-task `ACME-501` (`[docs-site] New page`) numa Story `ACME-500`, de `docs-site`, o clone raso; a branch `ACME-104-audit-log`, em que a Reference de `admin-tools` está, enviada ao remoto, com a pasta da Sub-task `ACME-104`; o nome inválido `bad..name`; e um clone em que o checkout falha depois de o git criar a branch (`* filter=broken` em `.git/info/attributes`, com um filtro obrigatório que falha);
- um merge parado em conflito.

O workspace do sandbox traz as configurações que um usuário teria: `ticketree.referenceRepos` com os seis repos. Os testes do seletor `Choose Reference repos` (feature 23) esvaziam essa lista no próprio teste; o resumo do primeiro uso com o sandbox como está diz `3 Stories, 6 Reference repos`.

Antes da primeira busca, `legacy-reports` parece em dia: o `no access` só aparece quando alguém tenta buscar.

## Os links das Stories

| Dado | Valor | Onde é usado |
|---|---|---|
| Endereço-base das issues (`ticketree.issueUrlBase`) | `https://tracker.example/browse/` | Testes do núcleo (`src/core/issue-link.test.ts`, `src/core/stories-view.test.ts`), da camada fina (`src/vscode/issue-link.test.ts`, `src/vscode/doc-link.test.ts`) e o cenário `story-links` (`sim/scenarios/story-links.ts`, `sim/scenarios/story-links.test.ts`) |
| Endereço do doc da Story `ACME-100` | `https://docs.example/late-fees` | Testes do núcleo (`src/core/doc-links.test.ts`, `src/core/stories-view.test.ts`), dos adaptadores (`src/node/disk.test.ts`), da camada fina (`src/vscode/doc-link.test.ts`), da imitação (`sim/vscode/input-box.test.ts`), o texto em cinza da caixa do endereço em `Set doc link…` e o cenário `story-links` (`sim/scenarios/story-links.ts`, `sim/scenarios/story-links.test.ts`) |
| Nome do doc da Story `ACME-100` | `Late fees design` | Os mesmos testes, com a imitação (`sim/vscode/input-box.test.ts`), e o cenário `story-links` |
| `z-tickets/.ticketree/doc-links.json` | `{ "version": 1, "links": { "ACME-100": { "url": "https://docs.example/late-fees", "name": "Late fees design" } } }` | O cenário `story-links`, que o grava no disco de exemplo do simulador, e os testes do núcleo, dos adaptadores e da camada fina, que leem e gravam o mesmo formato |

O sandbox começa sem `ticketree.issueUrlBase` e sem o `z-tickets/.ticketree/doc-links.json`: os dois são postos à mão, como no roteiro de `docs/validation/14-story-links-and-notes.md`.

## Regras

- Dado novo que uma tela ou regra precise entra aqui primeiro, com uma linha nesta página.
- O sandbox é determinístico: mesmas datas, mesmos autores, mesma ordem. Não dependa do `git config` da máquina.
- Nada de token, senha ou endereço real.
