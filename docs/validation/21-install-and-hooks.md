# Validação: 21 install-and-hooks

Validado pelo dono: não

## Preparar

As partes 1 a 8 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo, montado do zero (no jeito A, **Ticketree on a fresh sandbox**). A parte 9 precisa de algo de fora do exemplo: um Codespace com o pacote de teste instalado (jeito B) e um workspace com:

- a pasta das Stories e a pasta de uma Story de verdade, com uma Sub-task sem worktree (uma pasta com o nome da chave, com ou sem issue file);
- em `ticketree.referenceRepos`, um repo de verdade que usa o Husky (guarda a pasta `.husky` no git e tem o `husky` nas dependências, com o script `prepare`), com um arquivo de trava na raiz, clonado na raiz do workspace;
- se tiver, em `ticketree.referenceRepos`, um repo que guarda `node_modules` no git, e uma segunda Sub-task sem worktree.

Abaixo, na parte 9: `{repo}` é o repo com Husky; `{CHAVE}` é a chave inteira da Sub-task; `{STORY}` é a pasta da Story.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou a pasta `workspace` do exemplo fora do repositório). Abra por Terminal, New Terminal.
- **O que o exemplo tem:** `billing-api` e `web-app` guardam `.husky/pre-commit` no git, e `shared-types` não tem `.husky`. Os hooks estão instalados nos worktrees de `ACME-101` (`101 billing-api`, com `↓3 ●2`) e de `ACME-201` (`201 web-app`), sem nenhum hook de verdade dentro. `ACME-102` (`102 web-app`) e `ACME-301` (`301`) não têm worktree. Cada repo tem um arquivo de trava de mentira na raiz: `billing-api` tem `yarn.lock`, `web-app` tem `package-lock.json` e `shared-types` tem `pnpm-lock.yaml`. O exemplo não traz `ticketree.installCommands`.
- **Os arquivos de trava de mentira:** os manifestos do exemplo não têm dependência, e por isso o `npm ci` de `web-app` dá certo sem rede (conferido com o npm 11.19), e não cria os hooks. A falha da instalação se vê com um comando que falha de propósito, posto na configuração. O `npm` precisa estar no `PATH`: ele vem com o Node.
- **A configuração:** no Explorer, abra `.vscode/settings.json` do workspace de exemplo. Para pôr um valor, acrescente a linha `"{nome}": {valor},` logo depois da `{` do começo e salve com `Ctrl+S`; para trocar, edite a linha e salve. Cada gravação é uma mudança da configuração; a tela de configurações (`Ctrl+,`) grava enquanto se digita.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto. `{caminho do exemplo}` é a pasta do workspace de exemplo.
- **Ordem:** faça as partes 1 a 8 nesta ordem, no mesmo exemplo.
- **Temas:** as partes 4 a 6 pedem o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.

## Passos

### Parte 1: o indicador `hooks missing` (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar. | Nenhuma linha da view `Stories` com `hooks missing`. `101 billing-api` com `↓3 ●2`, e `202 shared-types`, cujo repo não tem `.husky`, sem `hooks missing`. |
| 2 | No terminal: `rm -rf z-tickets/ACME-100/ACME-101/billing-api/.husky/_`. Passe o mouse sobre a linha `101 billing-api` e clique no `sync` dela ("Sync this repo"). | Depois do Sync, a linha `101 billing-api  ↓3 ●2 hooks missing`, com o rótulo `101 billing-api` na cor de Atenção (amarelo). Com o mouse em cima, dois botões, nesta ordem: a seta para baixo `desktop-download`, com o tooltip `Install`, e o `sync`. O `●2` não muda. |
| 3 | Pare o mouse sobre o rótulo da `101`. | O tooltip ganha, embaixo das linhas dos outros indicadores, `Commit hooks are not installed in this worktree`. |
| 4 | Compare com as capturas `shots/subtask-hooks-missing.dark.png` e `shots/subtask-hooks-missing.light.png`, que o `pnpm shot` grava (ou o cenário `Hooks missing` na página do simulador). | A mesma linha, a mesma cor e os mesmos dois botões. As cores e as medidas do VS Code de verdade podem diferir um pouco das da captura. **Anote** outra diferença, se houver. |
| 5 | Abra a paleta (`Ctrl+Shift+P`) e digite `Install`. | Nenhuma entrada `Ticketree: Install`. Feche a paleta com Esc. |

### Parte 2: a instalação que dá certo (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 6 | Em `.vscode/settings.json`, ponha `"ticketree.installCommands": { "billing-api": "mkdir -p .husky/_ && echo '*' > .husky/_/.gitignore" },` e salve. Esse comando só cria a pasta gerada dos hooks, como o Husky faria, sem hook nenhum. | A linha `101` não muda: continua com o botão `Install`. |
| 7 | Clique no `Install` da `101`. | A linha gira por um instante, com o ícone `loading~spin`, a descrição `installing…` e nenhum botão. Depois, sem aviso nenhum, ela volta a `101 billing-api  ↓3 ●2`, sem `hooks missing`, e com o mouse em cima só o `sync`. O canal de saída não abre sozinho. |
| 8 | Abra o canal `Ticketree`. | No fim, duas linhas: `Installing in {caminho do exemplo}/z-tickets/ACME-100/ACME-101/billing-api: mkdir -p .husky/_ && echo '*' > .husky/_/.gitignore` e `{caminho do exemplo}/z-tickets/ACME-100/ACME-101/billing-api: install finished`. |
| 9 | No terminal: `ls -A z-tickets/ACME-100/ACME-101/billing-api/.husky/_`. | `.gitignore`. |

### Parte 3: sem comando, e a instalação que falha (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 10 | No terminal: `rm -rf z-tickets/ACME-100/ACME-101/billing-api/.husky/_`. Em `.vscode/settings.json`, troque o comando de `billing-api` por `""` e salve. Clique no `sync` da `101`. | A linha `101 billing-api  ↓3 ●2 hooks missing`, com o mouse em cima só o `sync`: sem comando, sem botão `Install`. No tooltip, embaixo de `Commit hooks are not installed in this worktree`, a linha `Install unavailable: no install command for billing-api`. |
| 11 | Troque o comando de `billing-api` por `"echo checking the registry && exit 3"` e salve. | Logo, sem reler nada: o botão `Install` volta à `101`, e a linha `Install unavailable` sai do tooltip. |
| 12 | Clique no `Install` da `101`. | A linha gira com `installing…` por um instante. Depois, um aviso de erro: `Install failed in billing-api (101).`, com um só botão, `Show output`. A linha volta a `101 billing-api  ↓3 ●2 hooks missing`, com o botão `Install`. |
| 13 | Clique em `Show output`. | O canal `Ticketree` abre. No fim, três linhas, a última só uma vez: `Installing in {caminho do exemplo}/z-tickets/ACME-100/ACME-101/billing-api: echo checking the registry && exit 3`, `checking the registry` e `{caminho do exemplo}/z-tickets/ACME-100/ACME-101/billing-api: install failed with exit code 3`. |

### Parte 4: a instalação depois do Start (tema `Light Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 14 | Troque para `Light Modern`. Em `.vscode/settings.json`, deixe a configuração assim, com o comando de `web-app` atrasado em 15 segundos para dar tempo de olhar: `"ticketree.installCommands": { "billing-api": "echo checking the registry && exit 3", "web-app": "sleep 15 && npm ci" },`. Salve. | A tela não muda. |
| 15 | Clique no `play` da `102`, aperte Enter em `web-app` e Enter na caixa, com o nome proposto `ACME-102-show-late-fee`. | A linha `102` gira com `starting…` por um instante e passa direto a `installing…`, sem mostrar a linha normal no meio. Ela ganha a branch `ACME-102-show-late-fee` embaixo e continua girando, sem botão com o mouse em cima, por uns 15 segundos. |
| 16 | Enquanto ela gira, compare com as capturas `shots/subtask-installing.light.png` e `shots/subtask-installing.dark.png` (ou o cenário `Installing after Start`). | A mesma linha `102 web-app` com `installing…`, o rótulo na cor de Atenção, e a branch nova embaixo. Na captura o ícone está parado; aqui ele gira. **Anote** outra diferença, se houver. |
| 17 | Espere a linha parar de girar. Abra o canal `Ticketree`. | Sem aviso nenhum, a linha vira `102 web-app` com `local only hooks missing`: o `npm ci` do exemplo deu certo, mas o `web-app` de mentira não tem o Husky nas dependências e não cria os hooks. No canal, `Installing in {caminho do exemplo}/z-tickets/ACME-100/ACME-102/web-app: sleep 15 && npm ci`, as linhas do `npm`, e `{caminho do exemplo}/z-tickets/ACME-100/ACME-102/web-app: install finished`. |
| 18 | No terminal: `git -C z-tickets/ACME-100/ACME-102/web-app status --short`. | Nada: a instalação não reescreveu o `package-lock.json`, e o worktree nasce sem arquivo alterado. |

### Parte 5: a instalação que falha depois do Start (tema `Light Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 19 | Abra a Story 300. Clique no `play` da `301`, escolha `billing-api` (desça com as setas) e aperte Enter na caixa, com o nome proposto `ACME-301-csv-export-endpoint`. O comando de `billing-api` ainda é o que falha. | A linha `301` gira com `starting…` e passa direto a `installing…`. Depois, o aviso de erro `Install failed in billing-api (301).`, com o botão `Show output`. A linha vira `301 billing-api`, com `local only hooks missing`, a branch `ACME-301-csv-export-endpoint` embaixo e, com o mouse em cima, o botão `Install`. |
| 20 | No terminal: `git -C billing-api worktree list` e `git -C billing-api branch --list 'ACME-301*'`. | O primeiro mostra a linha `z-tickets/ACME-300/ACME-301/billing-api` na `[ACME-301-csv-export-endpoint]`; o segundo, a branch. A falha da instalação não desfez o Start. |

### Parte 6: uma instalação por vez (tema `Light Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 21 | Em `.vscode/settings.json`, deixe a configuração assim: `"ticketree.installCommands": { "billing-api": "sleep 15 && mkdir -p .husky/_ && echo '*' > .husky/_/.gitignore", "web-app": "mkdir -p .husky/_ && echo '*' > .husky/_/.gitignore" },`. Salve. | `101`, `102` e `301` continuam com o botão `Install`. |
| 22 | Clique no `Install` da `101` e, logo depois, antes de 15 segundos, no `Install` da `102`. Abra o canal `Ticketree`. | As duas linhas giram com `installing…`. No canal, a linha `Installing in {caminho do exemplo}/z-tickets/ACME-100/ACME-101/billing-api: sleep 15 && …`, e ainda nenhuma linha `Installing in` da `102`: ela espera. |
| 23 | Espere as duas pararem de girar. | No canal, nesta ordem: `…/ACME-101/billing-api: install finished`, `Installing in {caminho do exemplo}/z-tickets/ACME-100/ACME-102/web-app: mkdir -p .husky/_ && echo '*' > .husky/_/.gitignore` e `…/ACME-102/web-app: install finished`. Sem aviso: `101 billing-api  ↓3 ●2` e `102 web-app  local only`, sem `hooks missing`. |

### Parte 7: nenhuma instalação sem um clique

| # | Faça | Deve aparecer |
|---|---|---|
| 24 | No terminal: `rm -rf z-tickets/ACME-100/ACME-101/billing-api/.husky/_`. Clique no `sync` da `101`. | `101 billing-api  ↓3 ●2 hooks missing`, com o botão `Install`. |
| 25 | Abra a paleta e rode `Developer: Reload Window`. Depois, clique em outra janela e volte. Rode `Ticketree: Sync all repos` pela paleta. Deixe a janela aberta 15 minutos, para a busca automática. Abra o canal `Ticketree`. | A `101` continua com `hooks missing` e o botão `Install`. No canal, que a recarga esvaziou, nenhuma linha `Installing in`: abrir, ganhar o foco, o Sync e a busca automática não instalam. |

### Parte 8: a instalação que deixa um processo para trás

| # | Faça | Deve aparecer |
|---|---|---|
| 26 | A `101` está com `hooks missing` e o botão `Install`, como a parte 7 deixa. Em `.vscode/settings.json`, troque o comando de `billing-api` por `"sleep 120 & echo installed in the background"` e salve. Clique no `Install` da `101`. Abra o canal `Ticketree`. No terminal: `pgrep -f "sleep 120"`. | Em segundos, sem esperar os 2 minutos do `sleep`, a linha sai de `installing…` e volta a `101 billing-api  ↓3 ●2 hooks missing`, com o botão `Install`, sem aviso nenhum: o comando não cria os hooks. No canal, no fim: `Installing in {caminho do exemplo}/z-tickets/ACME-100/ACME-101/billing-api: sleep 120 & echo installed in the background`, `installed in the background` e `{caminho do exemplo}/z-tickets/ACME-100/ACME-101/billing-api: install finished`. O `pgrep` não mostra nada: o `sleep` que o comando deixou rodando foi encerrado. |

### Parte 9: num repo de verdade com Husky, no Codespace

Esta parte precisa do que o "Preparar" diz. Os passos de terminal partem da raiz desse workspace.

| # | Faça | Deve aparecer |
|---|---|---|
| 27 | Clique no `play` da Sub-task `{CHAVE}`, escolha `{repo}` e confirme a branch nova. | A linha gira com `starting…` e passa direto a `installing…`, sem a linha normal no meio, enquanto o gerenciador de pacotes baixa as dependências. Depois, sem aviso, a linha vira a do worktree, com `local only`, **sem** `hooks missing`. **Anote** quanto tempo a linha ficou em `installing…`. Se falhou, **anote** o aviso e as últimas linhas do canal `Ticketree`, inclusive a do comando. |
| 28 | No terminal: `ls -A {STORY}/{CHAVE}/{repo}/.husky/_` e `git -C {STORY}/{CHAVE}/{repo} config --get core.hooksPath`. | O primeiro lista os arquivos que o Husky gerou dentro do worktree; o segundo, `.husky/_` (ou `.husky`, no Husky 5 a 8). **Anote** se a pasta gerada nasceu no worktree ou só no clone (`ls -A {repo}/.husky/_`): é o fato a verificar da decisão 7. |
| 29 | No terminal: `git -C {STORY}/{CHAVE}/{repo} commit --allow-empty -m "check hooks"` e depois `git -C {STORY}/{CHAVE}/{repo} reset --soft HEAD~1`. | O commit roda os hooks do repo: aparece a saída do `pre-commit` (ou a recusa dele). O `reset` desfaz o commit. **Anote** a saída. |
| 30 | Se o `{repo}` usa o yarn 2 ou mais novo (`yarn --version` dentro do worktree): olhe a linha `Installing in` do canal. | **Anote** se o `yarn install --frozen-lockfile` deu certo ou falhou, e a linha do fim. Se falhou, o comando certo vai em `ticketree.installCommands`. |
| 31 | Se tiver o repo que guarda `node_modules` no git: clique no `play` da segunda Sub-task, escolha esse repo e confirme. | A linha passa de `starting…` à do worktree, sem `installing…` e sem aviso. `git -C {pasta do worktree} status --short` não mostra nada. |
| 32 | Desfaça à mão o que os passos 27 e 31 criaram: `git -C {repo} worktree remove --force {STORY}/{CHAVE}/{repo}` e `git -C {repo} branch -D` na branch nova; o mesmo para o repo do passo 31. | As linhas voltam a `no worktree`. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Decisões de teste" da spec da feature 21 e de `docs/reference/manual-checks.md`:

- **O botão `Install` só na linha com `hooks missing` e comando, e fora da paleta** (passos 2, 5, 10 e 11): os testes conferem o manifesto, que o VS Code desenha.
- **O `installing…` girando, e a linha que passa de `starting…` direto a `installing…`** (passos 7, 15, 19 e 22): os testes imitam a árvore, e a captura congela o ícone.
- **O canal de saída que não abre sozinho, e a saída chegando enquanto o comando roda** (passos 7, 8, 17 e 22): os testes imitam o canal.
- **O comando rodando no shell de verdade da máquina** (partes 2 a 8): os testes do adaptador rodam comandos inofensivos numa pasta temporária, e os da tela imitam a instalação.
- **A instalação num repo real com Husky** (parte 9): se ela cria a pasta gerada dentro do worktree, se o `hooks missing` some, e se um commit ali roda os hooks. Nenhum teste roda yarn, npm ou pnpm de verdade, que precisariam da rede.
- **O Start num repo que guarda `node_modules` no git, o `yarn install --frozen-lockfile` com o yarn 2 ou mais novo, e o yarn, o npm e o pnpm achados no Codespace** (passos 27, 30 e 31).

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também as linhas do canal `Ticketree` (View, Output), a configuração `ticketree.installCommands` do `.vscode/settings.json`, e a saída de `ls -A {pasta do worktree}/.husky` e de `git -C {pasta do worktree} config --get core.hooksPath` do worktree da linha.
