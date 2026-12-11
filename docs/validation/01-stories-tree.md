# Validação: 01 stories-tree

Validado pelo dono: sim, em 2026-11-30

## Preparar

Use o jeito B de `docs/validation/README.md` (instalar o pacote de teste no Codespace). O jeito A, com F5, também serve para a parte 1.

- **Partes 1 a 3 (workspace de exemplo):** com o pacote instalado, rode `pnpm sandbox` na pasta do repositório e abra `.sandbox/workspace` (File, Open Folder…). Os comandos de terminal dessas partes partem da raiz desse workspace: abra o terminal por Terminal, New Terminal.
- **Parte 4 (as suas pastas reais):** precisa de algo de fora do workspace de exemplo. Abra o seu workspace de verdade, com a Stories folder `z-tickets` e ao menos uma Story com o `ticket.md` que a skill gravou e uma Sub-task com worktree.
- **Temas:** as partes 1 e 2 pedem os dois. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`): `Dark Modern` e `Light Modern`.

## Passos

### Parte 1: a árvore do workspace de exemplo (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Troque o tema para `Dark Modern`. Clique no ícone do Ticketree na activity bar. | A sidebar com a view `Stories` (o VS Code escreve o nome em maiúsculas). |
| 2 | Olhe as linhas do primeiro nível. | Quatro linhas, nesta ordem: `100 Late fees on invoices`, `200 Invoice list filters`, `300 Export invoices to CSV` e `Other folders` com a descrição `(3)`. Nos três rótulos de Story, o `100`, o `200` e o `300` estão destacados. |
| 3 | Veja o que está aberto sem clicar em nada. | `100` e `200` abertas; `300` e `Other folders` fechadas. |
| 4 | Olhe dentro da Story `100`. | Nesta ordem: `Doc  not set`, `Notes  spec.md · 2 more`, `101 billing-api` e `102 web-app`. `101 billing-api` está aberta, com uma linha filha `ACME-101-late-fee`; `102 web-app` tem a descrição `no worktree`, sem seta. |
| 5 | Olhe dentro da Story `200`. | Nesta ordem: `Doc  not set`, `Notes  spec.md`, `201 web-app` e `202 shared-types`. `201 web-app` com a filha `ACME-201-invoice-filters`; e `202 shared-types` com a filha `ACME-202-filter-types`. |
| 6 | Abra a Story `300`. | Nesta ordem: `Doc  not set` e `301`. A linha `301` mostra só a short key, com a descrição `no worktree`, sem seta. |
| 7 | Passe o mouse sobre a Story `100`. | O tooltip, em duas linhas: `ACME-100 Late fees on invoices` e `In Progress, as of 2026-11-20`. |
| 8 | Abra `Other folders`. | Três linhas, nesta ordem: `_retro`, `OPS-7` e `scratch`. |
| 9 | Compare com o Explorer: abra `z-tickets` e veja as pastas. | Cada Story, Sub-task e branch da view bate com as pastas e com as branches dos worktrees. O arquivo `GLOSSARY.md` da `z-tickets` não aparece na view. |

### Parte 2: a cor `charts.blue`, nos dois temas

| # | Faça | Deve aparecer |
|---|---|---|
| 10 | Em `Dark Modern`, olhe os ícones: o círculo cheio da Story `100`, o ícone de repo de `101 billing-api` e o de `102 web-app`. | O círculo da Story e o ícone de `101 billing-api` em azul, o mesmo azul. O ícone de `102 web-app` em cinza apagado. |
| 11 | Troque o tema para `Light Modern`. Olhe os mesmos três ícones. | O círculo da Story e o ícone de `101 billing-api` em azul (o azul do tema claro), os dois iguais entre si. O ícone de `102 web-app` em cinza apagado. |
| 12 | Ainda em `Light Modern`, olhe a Story `300` e a linha `301`. | O círculo da Story `300` em azul, igual ao da `100`. O ícone de `301` em cinza apagado. |
| 13 | Ainda em `Light Modern`, repita os passos 2 a 6. | As mesmas linhas, textos e ordem do tema escuro. Nenhum texto some nem fica ilegível no tema claro. |

### Parte 3: a árvore se atualiza sozinha, e o HEAD solto

Volte ao tema que preferir. Estes passos usam o terminal, na raiz do workspace de exemplo.

| # | Faça | Deve aparecer |
|---|---|---|
| 14 | No terminal: `mkdir z-tickets/ACME-300/ACME-302`. Olhe a Story `300`, aberta. | Em menos de um segundo, sem clicar em nada, uma linha nova `302`, com a descrição `no worktree`. |
| 15 | No terminal: `rmdir z-tickets/ACME-300/ACME-302`. | Em menos de um segundo, a linha `302` some. |
| 16 | No terminal: `cd z-tickets/ACME-100/ACME-101/billing-api` e depois `git switch --detach`. Salve qualquer arquivo de código dentro dessa pasta (por exemplo, `src/late-fee.ts`, com uma letra a mais, e desfaça). | Nenhum aviso. A view não muda: a linha `ACME-101-late-fee` continua sob `101 billing-api`. |
| 17 | Troque de janela: clique em outro aplicativo (no Codespace pelo navegador, em outra aba) e volte ao VS Code. | Um aviso de erro no canto da tela: `Detached HEAD in billing-api (101).`, com o botão `Show output`. Sob `101 billing-api` a linha `ACME-101-late-fee` sumiu; a linha `101 billing-api` continua igual (aberta, ícone azul). |
| 18 | Clique em `Show output`. | O painel Output abre, no canal `Ticketree`, com uma linha que termina em `billing-api: detached HEAD`, começando pelo caminho do worktree. |
| 19 | Feche o aviso (o `X` dele) e repita o passo 17. | O mesmo aviso aparece de novo, `Detached HEAD in billing-api (101).`, e outra linha igual no canal `Ticketree`. A cada volta do foco é assim, enquanto o HEAD continuar solto. |
| 20 | Para voltar o worktree à branch, no terminal: `git switch ACME-101-late-fee`. Feche o aviso que estiver aberto e repita o passo 17. | Nenhum aviso. A linha `ACME-101-late-fee` voltou sob `101 billing-api`. |

### Parte 4: as suas pastas reais (Codespace, workspace de verdade)

| # | Faça | Deve aparecer |
|---|---|---|
| 21 | Abra o seu workspace de verdade e clique no ícone do Ticketree. | A view `Stories` com uma linha por Story da sua Stories folder, e `Other folders` no fim, fechada, se houver pasta que não é Story. |
| 22 | Para cada Story da view, abra a pasta dela no Explorer e compare. | Cada Sub-task da pasta tem a sua linha, com o repo igual ao nome da pasta do worktree. Cada branch sob uma Sub-task é a que `git branch --show-current` dá dentro daquele worktree. Uma Sub-task sem worktree diz `no worktree`. |
| 23 | Abra o `ticket.md` de uma Story e passe o mouse sobre a linha dela na view. | O rótulo é a short key e o campo `Summary` do arquivo. O tooltip tem na primeira linha a chave inteira e o `Summary`, e na segunda o `Status` e a data da linha `Fetched from Jira on …`, no formato `{Status}, as of {data}`. |
| 24 | Faça o mesmo no `ticket.md` de uma Sub-task. | O mesmo: a primeira linha do tooltip é a chave inteira e o `Summary`. |
| 25 | Olhe `Other folders` e compare com as pastas da `z-tickets` que não são Story. | Cada pasta que não é Story, e só elas, está ali, em ordem alfabética, com a contagem certa na descrição. |
| 26 | Troque os dois temas e olhe os ícones. | Os ícones de Story e de Sub-task com worktree em azul, os de Sub-task sem worktree em cinza apagado, nos dois temas. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/01-stories-tree.md` e das pendências de `docs/reference/manual-checks.md`:

- **A árvore contra as pastas reais** (passos 21, 22 e 25): instalar o pacote no Codespace e conferir.
- **O formato real das linhas do `ticket.md`** (passos 23 e 24): o leitor aceita `Summary: x`, `**Summary:** x` e `**Summary**: x`. O que a skill grava de verdade só o seu arquivo mostra.
- **A cor `charts.blue` nos dois temas** (passos 10 a 12 e 26): a captura do simulador usa cores copiadas de memória e não prova a cor do VS Code.
- **O aviso de HEAD solto** (passos 16 a 20): o texto, o botão `Show output`, o canal `Ticketree` que ele abre, e o aviso de novo a cada volta do foco.
- **O vigia da Stories folder** (passos 14, 15 e 16): uma pasta nova relê a árvore sozinha, e salvar um arquivo de código dentro de um worktree não.

O teste que roda dentro de um VS Code de verdade, só na verificação do GitHub, prova apenas que a extensão ativa sem erro e acha as três Stories dos dados de exemplo. A cor, o aviso e o vigia não passam por ele.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Nos passos 17 a 19, copie também o conteúdo do canal `Ticketree` (Output, e escolha `Ticketree` na lista). Nos passos 23 e 24, cole as primeiras linhas do `ticket.md`, sem nada que seja de um projeto real.
