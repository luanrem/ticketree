# Validação: 05 changed-files

Validado pelo dono: não

## Preparar

Use o jeito A ou o B de `docs/validation/README.md`. Em qualquer um, o workspace é o de exemplo (`.sandbox/workspace`), com a extensão carregada. Nada aqui precisa de algo de fora dele.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`). Abra por Terminal, New Terminal. Os passos usam o terminal **integrado do VS Code**.
- **O que o exemplo tem:** `ACME-101` (`billing-api`, pasta `z-tickets/ACME-100/ACME-101/billing-api`) tem 2 arquivos staged: `src/late-fee.ts` (alterado) e `src/late-fee.test.ts` (novo). Os outros arquivos do worktree são `README.md` e `package.json`, sem alteração. `ACME-202` (`shared-types`) não tem alteração local.
- **Temas:** a parte 1 pede os dois. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`): `Dark Modern` e `Light Modern`. Comece em `Dark Modern`.
- **Refazer o exemplo:** as partes 3 a 5 mudam o worktree de `ACME-101`, e cada uma diz como desfazer. Se algo ficar fora do lugar, use o jeito A com **Ticketree on a fresh sandbox**.
- **Quanto esperar:** são duas esperas. A da linha e do contador: a lista se atualiza depois de 1 segundo sem novo aviso do worktree, sem clicar em nada. Os passos dizem "em cerca de 1 segundo"; conte até três antes de dar o passo por errado. A da letra do Git (`D`, `R`, `U`, `M`): a letra é do Git do VS Code, e não da extensão, e ele só relê o worktree com a janela do exemplo em foco. Os passos dizem "em até dez segundos, com a janela em foco": rode o comando no terminal integrado, que mantém a janela em foco, e conte até dez. A letra que não aparece em dez segundos com a janela em foco é falha do passo; anote como qualquer outra.
- **Abas:** o diff abre como prévia (aba em itálico), e o próximo clique a substitui. É o que os passos conferem; não use clique duplo na aba.

## Passos

### Parte 1: as linhas de `ACME-101` (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e abra a Story `100` e a Sub-task `101 billing-api`. | Dentro de `101 billing-api`, depois da linha `ACME-101-late-fee`: duas linhas, `src/late-fee.test.ts` e `src/late-fee.ts`, nessa ordem, cada uma com o ícone do arquivo do seu tema de ícones e sem descrição. A descrição de `101` continua `↓3 ●2`: duas linhas, dois arquivos. |
| 2 | Olhe o lado direito de cada uma das duas linhas. | A letra do Git e a sigla da Sub-task, juntas: `A, 01` em `src/late-fee.test.ts` e `M, 01` em `src/late-fee.ts`. **Anote:** se aparece só `01`, sem a letra, é o caso de o Git do VS Code não achar o worktree na pasta funda; vale um ticket de correção. |
| 3 | Olhe a cor do rótulo e da sigla dessas linhas. | Uma cor só vence. **Anote qual:** o azul da Story `100` (a cor da sigla `01`), ou a cor que o Git dá a arquivo alterado e a arquivo novo. |
| 4 | Passe o mouse sobre `src/late-fee.ts`. | O tooltip da linha é o que o VS Code mostra para uma linha que aponta para um arquivo (o caminho dele), sem texto da extensão. Aparece um botão só, com o ícone `diff` e o tooltip `Open diff`. |
| 5 | Passe o mouse sobre `101 billing-api`, sobre a linha `ACME-101-late-fee` e sobre `102 web-app`. | Nenhuma dessas linhas tem o botão `Open diff`. |
| 6 | Abra a Story `200` e a Sub-task `202 shared-types`. | Só a linha `branch`: nenhuma linha de arquivo, porque não há alteração local. |

### Parte 2: o diff de um arquivo alterado e de um novo (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 7 | Clique na linha `src/late-fee.ts` (no texto, não no botão). | Abre uma aba de diff chamada `late-fee.ts · 101 (last commit ↔ disk)`, em itálico. À esquerda, o arquivo do último commit, com `return 0;`. À direita, o arquivo do disco, com `DAILY_RATE`. A aba **não** tem o rótulo `late-fee.ts · 101` da feature 02 sozinho. |
| 8 | Tente digitar no lado esquerdo. Depois digite um espaço no direito e desfaça (`Ctrl+Z`). | O esquerdo não aceita digitação (somente leitura). O direito aceita. |
| 9 | Clique na linha `src/late-fee.test.ts`. | A aba anterior é **substituída** pela nova (prévia): uma só aba de diff, chamada `late-fee.test.ts · 101 (last commit ↔ disk)`. O lado esquerdo está vazio, e o direito tem o conteúdo do arquivo. |
| 10 | Passe o mouse sobre `src/late-fee.ts` e clique no botão `Open diff`. | O mesmo diff do passo 7, com o mesmo título, no lugar da aba do passo 9. |
| 11 | Na paleta de comandos (`Ctrl+Shift+P`), digite `Open diff`. | Nenhum comando `Ticketree: Open diff` na lista. |

### Parte 3: um arquivo apagado (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 12 | No terminal: `rm z-tickets/ACME-100/ACME-101/billing-api/README.md`. | Em cerca de 1 segundo, sem clicar em nada: a descrição de `101` passa para `↓3 ●3`, e entra a linha `README.md`, com a sigla `01`, antes das outras duas (ordem alfabética). Em até dez segundos, com a janela em foco: a letra `D` do Git ao lado da sigla, `D, 01`. |
| 13 | Clique em `README.md`. | Uma aba de diff chamada `README.md · 101 (last commit ↔ disk)`. À esquerda, o `README.md` do último commit (`# billing-api`); o lado direito vazio. |
| 14 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api add README.md` (o apagado vai para o stage) e clique em `README.md` de novo. | Em cerca de 1 segundo: a linha continua com o mesmo nome e `●3`, e o diff é o mesmo do passo 13: último commit à esquerda, direito vazio. Em até dez segundos, com a janela em foco: a letra `D` do Git na linha, `D, 01`. |
| 15 | Para desfazer: `git -C z-tickets/ACME-100/ACME-101/billing-api reset -q -- README.md` e `git -C z-tickets/ACME-100/ACME-101/billing-api checkout -- README.md`. | Em cerca de 1 segundo: a linha `README.md` some e a descrição volta a `↓3 ●2`. |

### Parte 4: um arquivo renomeado (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 16 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api mv package.json package.renamed.json`. | Em cerca de 1 segundo: `●3`, e **uma** linha nova, `package.renamed.json`, com a sigla `01`. Nenhuma linha `package.json`. Em até dez segundos, com a janela em foco: a letra `R` do Git na linha nova, `R, 01`. |
| 17 | Clique em `package.renamed.json`. | Uma aba de diff chamada `package.renamed.json · 101 (last commit ↔ disk)`. À esquerda, o `package.json` do último commit (`"name": "billing-api"`); à direita, o arquivo novo, com o mesmo conteúdo. |
| 18 | Para desfazer: `git -C z-tickets/ACME-100/ACME-101/billing-api mv package.renamed.json package.json`. Depois renomeie **sem** o git: `mv z-tickets/ACME-100/ACME-101/billing-api/package.json z-tickets/ACME-100/ACME-101/billing-api/package.renamed.json`. | Em cerca de 1 segundo, duas linhas: `package.json` (apagado) e `package.renamed.json` (novo), e `●4`. Em até dez segundos, com a janela em foco: a letra `D` do Git em `package.json` e a `U` em `package.renamed.json`. O clique em `package.json` abre o diff com o lado direito vazio; o clique em `package.renamed.json`, o diff com o lado esquerdo vazio. |
| 19 | Para desfazer: `mv z-tickets/ACME-100/ACME-101/billing-api/package.renamed.json z-tickets/ACME-100/ACME-101/billing-api/package.json`. | Em cerca de 1 segundo: as duas linhas somem, e a descrição volta a `↓3 ●2`. |

### Parte 5: um arquivo binário (tema `Dark Modern`)

Se o git pedir quem é você, acrescente `-c user.name=Ana -c user.email=ana@example.com` logo depois de `git`.

| # | Faça | Deve aparecer |
|---|---|---|
| 20 | No terminal, crie e comite um binário, e depois altere o do disco: `{ printf '\0'; head -c 599 /dev/urandom; } > z-tickets/ACME-100/ACME-101/billing-api/logo.bin`, `git -C z-tickets/ACME-100/ACME-101/billing-api add logo.bin`, `git -C z-tickets/ACME-100/ACME-101/billing-api commit -q -m "Add the logo" -- logo.bin` (só o `logo.bin` entra no commit; os dois arquivos staged continuam) e `{ printf '\0'; head -c 79 /dev/urandom; } > z-tickets/ACME-100/ACME-101/billing-api/logo.bin`. Os dois arquivos começam com um byte zero, que é o que faz o VS Code tratá-los como binários. | Em cerca de 1 segundo: a linha `logo.bin` entra; a descrição de `101` é `↓3 ↑1 ●3` (o commit feito agora é o `↑1`). Em até dez segundos, com a janela em foco: a letra `M` do Git na linha, `M, 01`. |
| 21 | Clique em `logo.bin`. | Uma aba `logo.bin · 101 (last commit ↔ disk)`. O VS Code mostra o diff como mostra o de qualquer binário (um aviso de que o arquivo é binário, ou o visualizador dele), **sem** texto de caracteres embaralhados. |
| 22 | Para desfazer: `git -C z-tickets/ACME-100/ACME-101/billing-api reset -q --soft HEAD~1` e `git -C z-tickets/ACME-100/ACME-101/billing-api rm -qf logo.bin`. | Em cerca de 1 segundo: a linha `logo.bin` some e a descrição volta a `↓3 ●2`. |

### Parte 6: os dois temas

| # | Faça | Deve aparecer |
|---|---|---|
| 23 | Troque o tema para `Light Modern`. Olhe as duas linhas de `101` e abra o diff de `src/late-fee.ts`. | O mesmo texto, a mesma ordem, a letra do Git e a sigla `01` legíveis sobre o fundo claro; a mesma cor vencendo que no passo 3 (ou a que o tema claro dá a ela). O diff com o mesmo título. |
| 24 | Volte para `Dark Modern`. | Tudo como no passo 3. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/05-changed-files.md`, da spec e de `docs/reference/manual-checks.md`:

- **A letra do Git nas linhas de um worktree numa pasta funda** (passo 2): o VS Code só abre sozinho os repositórios do primeiro nível, e a pasta do worktree está em `z-tickets/ACME-100/ACME-101/billing-api`. Se a letra não aparecer, vira um ticket de correção que pede ao Git do VS Code para abrir cada worktree. Em 2026-12-01 o dono viu só `01`, sem a letra, nos passos 2 e 12: a correção é a feature `08-git-letter-in-worktrees`.
- **Qual cor vence na linha, e a sigla `M, 01`** (passos 2, 3 e 23): a da Story ou a do Git. Quem escolhe é o VS Code; a captura do simulador desenha só a sigla, nunca a letra do Git.
- **O clique e o botão abrem o diff, com o título certo, como prévia** (passos 7, 9 e 10): `late-fee.ts · 101 (last commit ↔ disk)`, e não um rótulo de aba da feature 02; a prévia, que o próximo clique substitui, segue a configuração `workbench.editor.enablePreview` do VS Code.
- **O diff de um arquivo novo, de um apagado, de um renomeado e de um binário** (passos 9, 13, 17 e 21): o editor de diff é do VS Code. Os testes provam o que a extensão pede a ele; como ele mostra um binário, não.
- **`Open diff` fora da paleta** (passo 11).
- **A lista se atualizar sozinha** (passos 12, 16, 18 e 20): o aviso do vigia de arquivos e a espera de 1 segundo, num VS Code de verdade (o mesmo vigia de `docs/validation/04-worktree-status.md`).
- **A letra do Git nos arquivos alterados em até dez segundos, com a janela em foco** (passos 12, 14, 16, 18 e 20): ela é do Git do VS Code, que relê o worktree quando a janela tem o foco. Em 2026-12-16, com a janela quase sempre sem o foco e o terminal fora do VS Code, a letra faltou nos passos 12, 16 e 18 (`docs/features/24-validation-run-corrections.md`).

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Nos passos de lista (1, 12, 16, 18 e 20), cole também a saída de `git -C z-tickets/ACME-100/ACME-101/billing-api status --short`. Nos passos de diff, anote o título da aba e o que cada lado mostra, e cole a saída do canal `Ticketree` (View, Output). Se apareceu o aviso `Could not open the diff of … in billing-api (101).`, cole o texto dele e a linha do canal.
