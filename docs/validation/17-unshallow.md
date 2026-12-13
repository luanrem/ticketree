# Validação: 17 unshallow

Validado pelo dono: não

## Preparar

As partes 1 a 5 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 6 precisa de algo de fora dele: um Codespace com um repo grande de verdade, clonado raso, e o token que o ambiente entrega ao git.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Os remotos ficam em `../remotes`.
- **O que o exemplo tem:** `docs-site` é um clone raso (`--depth=1`) da `main`, com 3 commits no remoto e uma branch só. Na view `Reference` ele fica no grupo `up to date`, que começa fechado, como `docs-site` `main · shallow`. Nenhuma Sub-task do exemplo tem worktree de `docs-site`: a parte 2 cria dois.
- **Ordem:** o Unshallow que dá certo não se desfaz. Faça as partes 1 a 3 nesta ordem, no mesmo exemplo. As partes 4 e 5 pedem um exemplo novo: use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).
- **Devagar para dar para ver:** o Unshallow do exemplo leva menos de um segundo. A parte 3 põe no clone de `docs-site` um `uploadpack` que espera 15 segundos antes de cada busca; o Unshallow faz duas, e leva cerca de 30 segundos. O passo 22 o tira.
- **Temas:** a parte 5 pede o `Light Modern`. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.

## Passos

### Parte 1: o botão da Reference, e a falha (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar, abra a view `Reference` e abra o grupo `up to date`. Espere o item da status bar mostrar `fetched just now`. | A linha `docs-site` com o ícone `lock` e a descrição `main · shallow`. |
| 2 | Passe o mouse sobre `docs-site`. | Um botão só, uma nuvem com seta para baixo (`cloud-download`), com o tooltip `Unshallow`. |
| 3 | Passe o mouse sobre `billing-api`, `shared-types` e `web-app`, uma de cada vez. | Nenhum botão: são clones completos. |
| 4 | Abra a paleta (`Ctrl+Shift+P`) e digite `Unshallow`. | Nenhuma entrada `Unshallow` do Ticketree. Feche a paleta com `Esc`. |
| 5 | No terminal, tire o remoto de `docs-site` do lugar: `mv ../remotes/docs-site.git ../remotes/docs-site.git-aside`. Clique no botão `Unshallow` de `docs-site`. | Nenhuma janela de confirmação. Um aviso de erro no canto de baixo à direita: `Unshallow failed in docs-site. fatal: '{caminho}/remotes/docs-site.git' does not appear to be a git repository`, com um só botão, `Show output`. |
| 6 | Clique em `Show output` no aviso. | O canal `Ticketree` abre. Perto do fim: a linha `{caminho de docs-site}: fatal: '{caminho}/remotes/docs-site.git' does not appear to be a git repository` e, embaixo, o erro inteiro do git, uma linha por linha. Nenhuma linha começa por `hint:`. |
| 7 | Olhe a linha de `docs-site`. | `main · shallow`, o ícone `lock` e o botão `Unshallow` de volta. A linha não ficou em alerta nem com `no access`. |
| 8 | No terminal: `git -C docs-site rev-parse --is-shallow-repository`. Depois, devolva o remoto: `mv ../remotes/docs-site.git-aside ../remotes/docs-site.git`. | `true`: o clone continua raso. |

### Parte 2: o item `Unshallow` no menu da Sub-task (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 9 | No terminal, crie dois worktrees de `docs-site`, nas Sub-tasks `ACME-102` e `ACME-301`, que não têm worktree: `git -C docs-site worktree add -q -b ACME-102-docs-row ../z-tickets/ACME-100/ACME-102/docs-site origin/main` e `git -C docs-site worktree add -q -b ACME-301-docs-faq ../z-tickets/ACME-300/ACME-301/docs-site origin/main`. Abra as Stories `100` e `300` na view `Stories`. | Em alguns segundos, sem clicar em nada: `102 docs-site` e `301 docs-site`, cada uma com o ícone `repo` e a descrição `shallow`, o rótulo em amarelo (a cor de Atenção). |
| 10 | Passe o mouse sobre `102 docs-site`. | Um botão só: `sync` ("Sync this repo"). |
| 11 | Configure o endereço-base do Jira, se ainda não estiver: nas configurações do workspace, `ticketree.issueUrlBase` igual a `https://tracker.example/browse/`. Clique com o botão direito em `102 docs-site`. | O menu tem `Open in Jira` e, logo depois, `Unshallow`. Feche o menu com `Esc`. |
| 12 | Clique com o botão direito em `101 billing-api`, em `201 web-app` e em `202 shared-types`, uma de cada vez. | Só `Open in Jira`. Nenhum `Unshallow`: são clones completos. |
| 13 | Na view `Reference`, passe o mouse sobre `docs-site`. | O botão `Unshallow` continua: o botão da Reference e o item do menu da Sub-task levam à mesma ação. |

### Parte 3: o Unshallow pelo menu, devagar (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 14 | No terminal: `git -C docs-site config remote.origin.uploadpack 'sleep 15; git-upload-pack'`. Deixe a view `Reference` (grupo `up to date` aberto) e a view `Stories` (Stories `100` e `300` abertas) visíveis ao mesmo tempo. | Nenhuma saída. |
| 15 | Clique com o botão direito em `301 docs-site` e escolha `Unshallow`. Olhe as duas views logo depois. | Nenhuma confirmação. Na `Reference`, a linha `docs-site` com um círculo girando (`loading~spin`) e a descrição `unshallowing…`. Nas `Stories`, `102 docs-site` e `301 docs-site` também com o círculo girando e `unshallowing…`. Os rótulos continuam os mesmos. Nenhuma barra de progresso no alto das views. |
| 16 | Ainda durante os cerca de 30 segundos, passe o mouse sobre `docs-site` na `Reference` e sobre `102 docs-site` e `301 docs-site` nas `Stories`. | Nenhum botão em nenhuma das três: nem `Unshallow`, nem `Sync this repo`. Em `101 billing-api`, o `Sync this repo` continua. |
| 17 | Ainda durante o Unshallow, clique com o botão direito em `102 docs-site`. | Só `Open in Jira`: o `Unshallow` sumiu do menu. Feche o menu com `Esc`. |
| 18 | Ainda durante o Unshallow, olhe o item Busca, do lado direito da status bar. | Ele não muda por causa do Unshallow: nada de `Syncing`. |
| 19 | Espere o Unshallow acabar. | As três linhas saem de `unshallowing…` de uma vez, sem passar de novo por `shallow`. `docs-site` fica `main`, com o ícone `lock` e sem botão. `102 docs-site` e `301 docs-site` ficam com o ícone `repo` e `local only` (as branches dos passos 9 nunca foram enviadas), e o `shallow` sumiu. Nenhum aviso aparece, nem de informação. |
| 20 | Clique com o botão direito em `301 docs-site`. | Só `Open in Jira`. |
| 21 | No terminal: `git -C docs-site rev-parse --is-shallow-repository`, `git -C docs-site rev-list --count main` e `git -C docs-site status -sb`. | `false`; `3`, o mesmo número de commits do remoto; e `## main...origin/main`, sem nenhum arquivo alterado: a Reference ficou no mesmo commit. |
| 22 | No terminal, tire a espera: `git -C docs-site config --unset remote.origin.uploadpack`. | Nenhuma saída. |

### Parte 4: um repo sem Reference, num exemplo novo (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 23 | Abra um exemplo novo (**Ticketree on a fresh sandbox**). Nas configurações do workspace (`.vscode/settings.json` da raiz do exemplo), tire `docs-site` da lista `ticketree.referenceRepos`. Repita o passo 9. | A view `Reference` não tem mais a linha `docs-site`. Nas `Stories`, `102 docs-site` e `301 docs-site` com `shallow`. |
| 24 | Clique com o botão direito em `301 docs-site` e escolha `Unshallow`. | As duas Sub-tasks passam por `unshallowing…` e voltam com o ícone `repo` e `local only`, sem `shallow`. Nenhum aviso. |
| 25 | No terminal: `git -C z-tickets/ACME-100/ACME-102/docs-site rev-parse --is-shallow-repository` e `git -C docs-site branch -r`. | `false`, e as branches do remoto de `docs-site` (`origin/main`, ao menos): o Unshallow rodou no primeiro worktree do repo, o de `102`, e completou o clone que os dois dividem. |

### Parte 5: tema claro e as capturas

| # | Faça | Deve aparecer |
|---|---|---|
| 26 | Num exemplo novo, repita os passos 9 e 14, troque para `Light Modern`, e repita o passo 15. | O círculo girando e `unshallowing…` legíveis sobre o fundo claro, na `Reference` e nas duas Sub-tasks; nenhum botão. |
| 27 | Compare com as capturas do simulador: `shots/reference-shallow.dark.png`, `shots/reference-shallow.light.png`, `shots/unshallow-running.dark.png` e `shots/unshallow-running.light.png`, que o `pnpm shot` grava (ou os cenários na página do simulador). | Nas de `reference-shallow`, o mouse sobre `docs-site` `main · shallow` mostra o botão `Unshallow`. Nas de `unshallow-running`, a linha de `docs-site` tem `unshallowing…`, o círculo (parado na captura) e nenhum botão. O simulador não desenha o menu de clique direito: o `Unshallow` do menu só se vê aqui. As cores do VS Code de verdade podem diferir um pouco das da captura. **Anote** a diferença, se houver. |
| 28 | Volte para `Dark Modern` e tire a espera (passo 22). | Tudo como na parte 3. |

### Parte 6: um repo grande de verdade, no Codespace

Esta parte precisa de algo de fora do exemplo: um Codespace com o pacote de teste instalado (jeito B), um repo grande de verdade clonado raso (`git clone --depth=1`) na pasta do workspace, listado em `ticketree.referenceRepos`, e o token que o ambiente entrega ao git. Não use o exemplo aqui.

| # | Faça | Deve aparecer |
|---|---|---|
| 29 | No terminal do Codespace: `du -sh {repo}/.git` e **anote** o tamanho. Abra a view `Reference` e o grupo `up to date`. | A linha do repo com `{default} · shallow` e, com o mouse sobre ela, o botão `Unshallow`. |
| 30 | Clique no botão `Unshallow` e **anote** a hora. Espere a linha sair de `unshallowing…`. | O círculo girando e `unshallowing…` até o fim, sem pedir senha nem login, em janela, no alto da tela ou no terminal. No fim, `{default}`, sem botão, e nenhum aviso. **Anote** quanto tempo levou. |
| 31 | No terminal: `du -sh {repo}/.git`, `git -C {repo} rev-parse --is-shallow-repository` e `git -C {repo} branch -r | wc -l`. | `false`, e mais de uma branch do remoto. **Anote** o tamanho novo e quanto o disco cresceu. |
| 32 | Se o repo tiver uma Sub-task com worktree, olhe a linha dela nas `Stories`. | Sem `shallow`, com os indicadores que valem (`↓`, `↑`, `local only`). |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" da spec da feature 17 e de `docs/reference/manual-checks.md`:

- **O Unshallow num repo grande de verdade, com o token do Codespace** (passos 29 a 31): o tempo que leva e o quanto o disco cresce. Os testes usam o `docs-site` do exemplo, com 3 commits e um remoto que é uma pasta local.
- **O ícone girando na Reference e nas Sub-tasks** (passos 15, 16 e 26): a captura do simulador o congela e usa as cores do `DESIGN.md`, não as do VS Code.
- **O `Unshallow` no menu de clique direito da Sub-task** (passos 11, 12, 17 e 20): o simulador não desenha o menu de contexto; os testes conferem o `when` do manifesto, que o VS Code avalia.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também a saída de `git -C docs-site status -sb` e de `git -C docs-site rev-parse --is-shallow-repository`, e as linhas do canal `Ticketree` (View, Output). No passo 19, anote se alguma linha voltou a mostrar `shallow` antes de sair de `unshallowing…`.
