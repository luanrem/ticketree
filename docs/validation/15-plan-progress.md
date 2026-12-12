# Validação: 15 plan progress

Validado pelo dono: não

## Preparar

As partes 1 a 4 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 5 precisa de algo de fora dele: um plano de verdade, gravado pelas skills, e o Claude Code com a skill de implementação.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Nos comandos, `S` é a pasta da Story `ACME-100` e `T` a da Story `ACME-200`; defina-as uma vez no terminal: `S=z-tickets/ACME-100 T=z-tickets/ACME-200`.
- **O que o exemplo tem:** o plano de `ACME-101` tem `01` a `04`, nenhum feito (o `02` e o `03` esperam o `01`, o `04` espera o `02`); o de `ACME-102`, sem worktree, tem `01`, sem bloqueio, e `02`, que espera `../ACME-101/tickets/02-expose-late-fee-in-api.md`; o de `ACME-201` tem `01` feito, e `02` e `03` esperando o `01`; o de `ACME-202` tem só o `01`, sem bloqueio. `ACME-301` não tem plano. `OPS-7`, em `Other folders`, tem plano, e fica sem a linha.
- **Cópia do plano:** as partes 2 e 3 gravam nos plan tickets. Antes da parte 2, guarde-os no terminal: `mkdir -p /tmp/plan && cp -R $S/ACME-101/tickets /tmp/plan/101 && cp -R $S/ACME-102/tickets /tmp/plan/102 && cp -R $T/ACME-201/tickets /tmp/plan/201`. O passo 25 os devolve.
- **A configuração:** no Explorer, abra `.vscode/settings.json` do workspace de exemplo. Para pôr um valor, acrescente a linha `"{nome}": "{valor}",` logo depois da `{` do começo e salve com `Ctrl+S`; para tirar, apague a linha e salve. Cada gravação é uma mudança da configuração; a tela de configurações (`Ctrl+,`) grava enquanto se digita e daria uma mudança por pedaço do texto.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **A volta do foco:** clicar fora da janela do VS Code (em outro programa) e voltar a ela relê a árvore. Os passos que dizem "volte o foco" pedem isso.
- **Temas:** a feature não traz cor nova; comece em `Dark Modern` e troque para `Light Modern` só no passo 6 (File, Preferences, Theme, Color Theme, ou `Ctrl+K Ctrl+T`).
- **Ordem:** faça as partes na ordem. Para refazer do zero, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).

## Passos

### Parte 1: a linha `Plan`

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e abra as Stories `100`, `200` e `300` na view `Stories`, se estiverem fechadas. | Dentro de `101 billing-api`, nesta ordem: `ACME-101-late-fee`, `Plan  0 of 4 done · next 01`, depois `src/late-fee.test.ts` e `src/late-fee.ts`. A linha `Plan` tem o ícone `checklist` (uma lista com marcas) e nenhuma seta. `102 web-app  no worktree` tem seta e está fechada. Dentro de `201 web-app`: a linha da branch e `Plan  1 of 3 done · next 02`. Dentro de `202 shared-types`: a linha da branch e `Plan  0 of 1 done · next 01`. Dentro de `300`: `301  no worktree`, sem seta. |
| 2 | Abra `102 web-app`. | Uma linha só: `Plan  0 of 2 done · next 01`. |
| 3 | Abra `Other folders` e olhe `OPS-7`. | Nenhuma linha `Plan` sob `OPS-7`. |
| 4 | Passe o mouse sobre `Plan  0 of 4 done · next 01` e espere o tooltip. Faça o mesmo em `Plan  1 of 3 done · next 02`. | O primeiro: `01: Calculate the late fee of an overdue invoice`, sem o `#`. O segundo: `02: Keep the chosen filter in the URL`. Nenhum botão aparece nas linhas `Plan`. |
| 5 | Clique uma vez em `Plan  0 of 4 done · next 01`. Depois, uma vez em `Plan  1 of 3 done · next 02`. | `01-calculate-late-fee.md` abre na coluna ativa, numa aba de prévia (o nome da aba em itálico). O segundo clique troca, na mesma aba de prévia, para `02-keep-filter-in-url.md`. |
| 6 | Troque o tema para `Light Modern` e olhe as linhas `Plan`. Depois volte a `Dark Modern`. | Nos dois temas, `Plan` legível, com a descrição em cinza como as das outras linhas, o ícone `checklist` e sem cor própria. |

### Parte 2: a linha avança sozinha

Antes desta parte, guarde a cópia do plano, como em "Preparar".

| # | Faça | Deve aparecer |
|---|---|---|
| 7 | No terminal: `printf '\n**Done:** 2026-12-11, ACME-101: calculate the late fee\n' >> $S/ACME-101/tickets/01-calculate-late-fee.md`. Não clique na janela: o terminal é do próprio VS Code. | Em cerca de 1 segundo, sem a janela perder o foco: a linha de `101` passa a `Plan  1 of 4 done · next 02`, e o tooltip dela a `02: Expose the late fee in the invoice resource`. |
| 8 | No terminal: `printf '\n**Done:** 2026-12-11, ACME-102: add the late fee row\n' >> $S/ACME-102/tickets/01-late-fee-row.md`. | Em cerca de 1 segundo: a linha de `102` passa a `Plan  1 of 2 done · blocked`. |
| 9 | Passe o mouse sobre `Plan  1 of 2 done · blocked` e espere o tooltip. | Duas linhas: `02: Read the late fee from the invoice resource` e, embaixo, `` **Blocked by:** `../ACME-101/tickets/02-expose-late-fee-in-api.md` ``, com as crases e os asteriscos como estão no arquivo. |
| 10 | Clique uma vez em `Plan  1 of 2 done · blocked`. | `02-read-late-fee-from-api.md` abre numa aba de prévia, na coluna ativa. |
| 11 | No terminal: `printf '\n**Done:** 2026-12-11, ACME-101: expose the late fee\n' >> $S/ACME-101/tickets/02-expose-late-fee-in-api.md`. | Em cerca de 1 segundo, as duas linhas mudam juntas: `101` passa a `Plan  2 of 4 done · next 03`, e `102` passa a `Plan  1 of 2 done · next 02`. |
| 12 | Passe o mouse sobre a linha `Plan` de `102` e espere o tooltip. | Duas linhas: `02: Read the late fee from the invoice resource` e, embaixo, `done means staged, not published`. |
| 13 | Passe o mouse sobre a linha `Plan` de `101`. | Uma linha só: `03: Round the late fee per invoice`, sem o lembrete do staged. |
| 14 | No terminal: `printf '\n**Done:** 2026-12-11, ACME-201: keep the filter\n' >> $T/ACME-201/tickets/02-keep-filter-in-url.md && printf '\n**Done:** 2026-12-11, ACME-201: show an empty state\n' >> $T/ACME-201/tickets/03-empty-state.md`. | Em cerca de 1 segundo: `201` passa a `Plan  3 of 3 done`, sem `next`. |
| 15 | Passe o mouse sobre `Plan  3 of 3 done` e espere o tooltip. Depois clique na linha. | O tooltip `03: Show an empty state when no invoice matches`. O clique abre `03-empty-state.md` numa aba de prévia. |

### Parte 3: o que conta como plano, feito e bloqueio

| # | Faça | Deve aparecer |
|---|---|---|
| 16 | No terminal: `printf '# Notes\n' > $S/ACME-101/tickets/README.md && printf 'x\n' > $S/ACME-101/tickets/1-intro.md && printf 'x\n' > $S/ACME-101/tickets/05-notes.txt && mkdir $S/ACME-101/tickets/05-old`. | A linha de `101` continua `Plan  2 of 4 done · next 03`: nenhum dos quatro entra no total. |
| 17 | No terminal: `printf '\nSee the **Done:** line at the end.\n' >> $S/ACME-101/tickets/03-round-per-invoice.md`. | A linha continua `Plan  2 of 4 done · next 03`: o marcador no meio da frase não conta. |
| 18 | No terminal: `printf '\n   **Done:**\n' >> $S/ACME-101/tickets/03-round-per-invoice.md`, com três espaços antes e nada depois do marcador. | Em cerca de 1 segundo: `Plan  3 of 4 done · next 04`. |
| 19 | Clique uma vez em `Plan  3 of 4 done · next 04`. No editor, troque a linha `**Blocked by:** 02: Expose the late fee in the invoice resource` por `**Blocked by:** waiting for the design review` e salve com `Ctrl+S`. | Em cerca de 1 segundo: `Plan  3 of 4 done · blocked`. O tooltip tem duas linhas: `04: Record the late fee when the invoice is paid` e `**Blocked by:** waiting for the design review`. |
| 20 | No editor, troque a mesma linha por `**Blocked by:** NONE.` e salve. Depois por `**Blocked by:** Nonetheless, the design review` e salve. | Com `NONE.`: `Plan  3 of 4 done · next 04`. Com `Nonetheless, …`: `Plan  3 of 4 done · blocked` de novo. |
| 21 | No editor, troque a mesma linha por `**Blocked by:** 05: Archive the old fees` e salve. Feche a aba. | `Plan  3 of 4 done · blocked`: o plano não tem `05`. |
| 22 | No terminal: `chmod 000 $S/ACME-101/tickets/04-record-fee-on-payment.md`. Volte o foco. Olhe a linha de `101` e o canal `Ticketree`. | `Plan  3 of 4 done · blocked`, e o tooltip é só `04-record-fee-on-payment.md`. No fim do canal, uma linha que começa com o caminho completo de `04-record-fee-on-payment.md`, dois-pontos e o erro de permissão (`EACCES: permission denied…`). Nenhum aviso no canto da tela. Num terminal como `root`, o arquivo continua legível e nada muda: anote isso e siga. |
| 23 | No terminal: `chmod 000 $S/ACME-102/tickets`. Volte o foco. | A Sub-task `102` perde a linha `Plan` e a seta, e o rótulo fica só `102`, sem o repo, com `no worktree`. As outras Sub-tasks e Stories continuam. No canal, uma linha que começa com o caminho completo da pasta `ACME-102/tickets`, dois-pontos e o erro de permissão. Nenhum aviso na tela. Num terminal como `root`, a pasta continua listável e nada muda: anote isso e siga. |
| 24 | No terminal: `chmod 755 $S/ACME-102/tickets && chmod 644 $S/ACME-101/tickets/04-record-fee-on-payment.md`. Volte o foco. | `102 web-app` volta, com a seta e `Plan  1 of 2 done · next 02`. O canal não ganha linha nova. |
| 25 | No terminal, devolva o plano guardado: `rm -r $S/ACME-101/tickets $S/ACME-102/tickets $T/ACME-201/tickets && cp -R /tmp/plan/101 $S/ACME-101/tickets && cp -R /tmp/plan/102 $S/ACME-102/tickets && cp -R /tmp/plan/201 $T/ACME-201/tickets`. | Em cerca de 1 segundo: `101` com `Plan  0 of 4 done · next 01`, `102` com `Plan  0 of 2 done · next 01` e `201` com `Plan  1 of 3 done · next 02`, como no passo 1. |

### Parte 4: as configurações mudam a linha na hora

Em cada passo, olhe a view `Stories` sem clicar nela nem trocar de janela.

| # | Faça | Deve aparecer |
|---|---|---|
| 26 | Em `.vscode/settings.json`, ponha `"ticketree.plan.doneMarker": "**Completed:**",` e salve. | Logo, sem recarregar a janela: `201` passa de `Plan  1 of 3 done · next 02` a `Plan  0 of 3 done · next 01`. |
| 27 | No terminal: `printf '\n**Completed:** 2026-12-11\n' >> $S/ACME-101/tickets/01-calculate-late-fee.md`. | Em cerca de 1 segundo: `101` passa a `Plan  1 of 4 done · next 02`. |
| 28 | Tire a linha `ticketree.plan.doneMarker` e salve. | Logo: `201` volta a `Plan  1 of 3 done · next 02`, e `101` a `Plan  0 of 4 done · next 01`. |
| 29 | No terminal: `printf '\n**Done:** 2026-12-11\n' >> $S/ACME-102/tickets/01-late-fee-row.md`. | Em cerca de 1 segundo: `102` com `Plan  1 of 2 done · blocked`. |
| 30 | Ponha `"ticketree.plan.blockedByMarker": "**Waits for:**",` e salve. | Logo: `102` passa a `Plan  1 of 2 done · next 02`: nenhum plan ticket tem a linha `**Waits for:**`, e sem linha de bloqueio nada trava. |
| 31 | Tire a linha `ticketree.plan.blockedByMarker` e salve. | Logo: `102` volta a `Plan  1 of 2 done · blocked`. |
| 32 | Ponha `"ticketree.plan.repoMarker": "**Repository:**",` e salve. Depois tire a linha e salve. | Com o valor: o rótulo de `102` fica só `102`, sem o repo. Sem ele: volta a `102 web-app`. |
| 33 | Ponha `"ticketree.plan.folder": "plan",` e salve. | Logo: as linhas `Plan` somem de todas as Sub-tasks, e `102` perde a seta e o repo: o rótulo fica só `102`. |
| 34 | No terminal: `mkdir $S/ACME-101/plan && cp /tmp/plan/101/01-calculate-late-fee.md $S/ACME-101/plan/`. | Em cerca de 1 segundo, sem a janela perder o foco: `101` ganha `Plan  0 of 1 done · next 01`. |
| 35 | Tire a linha `ticketree.plan.folder` e salve. No terminal: `rm -r $S/ACME-101/plan`. | As linhas `Plan` voltam, como no passo 31, com `101` em `Plan  0 of 4 done · next 01`, e o rótulo volta a `102 web-app`. |

### Parte 5: com a skill de implementação, num plano de verdade

| # | Faça | Deve aparecer |
|---|---|---|
| 36 | Num workspace seu, com uma Sub-task cujo plano as skills gravaram e um plan ticket liberado, abra a view `Stories` e anote a linha `Plan` dessa Sub-task. | `Plan  {feitos} of {total} done · next {NN}`, com o `{NN}` do plan ticket que você espera ser o próximo. |
| 37 | Rode, no Claude Code, a skill de implementação nesse plan ticket, até ela gravar a linha de feito. Não toque na view `Stories`. | Logo depois de a skill gravar a linha `**Done:**`, sem clicar em nada: `{feitos}` sobe um, e `next` mostra o plan ticket seguinte, ou `blocked`, ou `{total} of {total} done`. **Anote** quanto tempo levou entre a gravação e a mudança. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Decisões de teste" da spec da feature e de `docs/reference/manual-checks.md`:

- **A skill de implementação avançando a linha** (passos 36 e 37): os testes imitam o vigia de arquivos; aqui é a skill de verdade gravando a linha de feito, e o vigia do VS Code avisando.
- **O tooltip de duas linhas** (passos 9, 12 e 19): os testes conferem o texto com a quebra de linha; como o VS Code desenha as duas linhas, e as crases e os asteriscos da linha de bloqueio sem virar formatação, só se vê aqui.
- **O clique abrindo o plan ticket em aba de prévia** (passos 5, 10 e 15): os testes conferem o pedido `vscode.open` com `preview: true` na coluna ativa; a aba em itálico, trocada no clique seguinte, só se vê aqui.
- **A linha mudando na hora ao trocar um marcador ou a pasta de plano** (passos 26 a 35): os testes imitam a mudança de configuração; aqui é a gravação do `settings.json` de verdade.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também as linhas do canal `Ticketree` (View, Output) e o texto do plan ticket envolvido (`cat` do arquivo). Nos passos 7, 8, 11, 14, 18, 19, 25, 27, 29 e 34, anote se a linha mudou sozinha ou só quando a janela voltou a ter foco; nos passos 26, 28 e 30 a 35, se mudou logo depois de salvar ou só depois.
