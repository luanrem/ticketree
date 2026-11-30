# Validação: 02 file-identity

Validado pelo dono: sim, em 2026-11-30

## Preparar

Use o jeito A ou o B de `docs/validation/README.md`. Em qualquer um, o workspace é o de exemplo (`.sandbox/workspace`), com a extensão carregada. Nada aqui precisa de algo de fora dele.

- **Terminal:** os comandos partem da raiz do workspace de exemplo. Abra por Terminal, New Terminal.
- **Temas:** a parte 1 e a parte 6 pedem os dois. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`): `Dark Modern` e `Light Modern`. Comece em `Dark Modern`.
- **Cores:** a Story `100` é azul, e as Stories `200` e `300` são roxa e verde-água. Então as Sub-tasks `101` (Story `100`) saem azuis, e as `201` e `202` (Story `200`) saem roxas.
- **Arquivos:** os passos abrem o `package.json` de quatro lugares. Todo repo do exemplo tem um, então o mesmo nome de arquivo aparece em quatro cópias. Abra sempre com clique duplo no Explorer, para a aba não ser substituída pela próxima.

## Passos

### Parte 1: o mesmo arquivo em quatro cópias (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar. Depois volte ao Explorer. | A view `Stories` abre (é isso que liga a extensão). No Explorer, nada mudou ainda. |
| 2 | No Explorer, abra (clique duplo) `billing-api/package.json`, a cópia da Reference. | Uma aba `package.json`, sem nada depois do nome, sem cor e sem sigla. Nenhum item novo na status bar. |
| 3 | Abra `z-tickets/ACME-100/ACME-101/billing-api/package.json`. | Uma aba `package.json · 101`. O texto da aba e a sigla `01` em azul. |
| 4 | Abra `z-tickets/ACME-200/ACME-201/web-app/package.json` e `z-tickets/ACME-200/ACME-202/shared-types/package.json`. | Duas abas novas: `package.json · 201` com a sigla `01`, e `package.json · 202` com a sigla `02`, as duas em roxo. As quatro abas se distinguem só pelo rótulo, sem ler o caminho. |
| 5 | Olhe as quatro linhas `package.json` no Explorer (a da Reference e as três de worktree). | A da Reference sem cor e sem sigla. A de `ACME-101` com o nome em azul e a sigla `01`; a de `ACME-201`, roxo e `01`; a de `ACME-202`, roxo e `02`. |
| 6 | No Explorer, olhe as pastas dos worktrees: `ACME-101`, `billing-api` (dentro dela) e `src`. | Sem cor e sem sigla: só os arquivos têm. |
| 7 | Passe o mouse sobre a linha `package.json` do worktree de `ACME-101`. | O tooltip traz `ACME-101 [billing-api] Calculate late fees`. |
| 8 | Clique em cada uma das quatro abas, uma de cada vez, e olhe a status bar, do lado esquerdo. | Na de `101`: `101 · billing-api`, com um círculo cheio, em azul. Na de `201`: `201 · web-app`, em roxo. Na de `202`: `202 · shared-types`, em roxo. Na da Reference: nenhum item Arquivo. |

### Parte 2: arquivo sem extensão

| # | Faça | Deve aparecer |
|---|---|---|
| 9 | No terminal: `touch z-tickets/ACME-100/ACME-101/billing-api/Makefile`. Abra esse `Makefile` no Explorer (clique duplo). | Uma aba `Makefile` com ` · 101` no fim, na cor azul, e a sigla `01` na linha do Explorer. **Anote o texto exato da aba.** Pela leitura do código do VS Code, é `Makefile.${extname} · 101`; a spec supunha `Makefile. · 101`. Qualquer um dos dois, com o ponto ou o `${extname}` sobrando, é defeito conhecido e vira ticket de correção; o que se confere aqui é qual dos dois aparece, ou se aparece `Makefile · 101`. |

### Parte 3: a letra do Git e a sigla juntas

| # | Faça | Deve aparecer |
|---|---|---|
| 10 | Abra `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts` (no sandbox, este arquivo está modificado e na área de stage). Espere alguns segundos. | Na linha do Explorer e na aba, a letra do Git `M` e a sigla `01` juntas, e o nome em azul. Se só uma das duas aparecer, anote qual. |
| 11 | Olhe `late-fee.test.ts`, na mesma pasta (novo, na área de stage). | A letra do Git (`A`) e a sigla `01`, juntas. |
| 12 | Olhe o `Makefile` do passo 9 no Explorer (não está no Git). | A letra `U` do Git e a sigla `01`, juntas. |

### Parte 4: a posição do item Arquivo na status bar

| # | Faça | Deve aparecer |
|---|---|---|
| 13 | Com a aba de `late-fee.ts` ativa, olhe a status bar inteira. | O item `101 · billing-api` fica do lado esquerdo, depois dos itens do próprio VS Code que estiverem ali (por exemplo a branch `ACME-101-late-fee` e o contador de erros e avisos). Nenhum item do VS Code fica depois dele, do lado esquerdo. |
| 14 | Abra Help, Welcome (a página de boas-vindas vira uma aba). | O item Arquivo some: a aba não é de um arquivo. |

### Parte 5: o item numa comparação e numa imagem

| # | Faça | Deve aparecer |
|---|---|---|
| 15 | No Explorer, clique com o botão direito em `billing-api/src/late-fee.ts` (a da Reference) e escolha `Select for Compare`. Depois, clique com o botão direito em `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts` e escolha `Compare with Selected`. | Abre uma aba de comparação: a Reference à esquerda, o worktree à direita. O item Arquivo mostra `101 · billing-api`, em azul (vale o lado direito). |
| 16 | Repita invertendo: `Select for Compare` na cópia do worktree, `Compare with Selected` na da Reference. | O item Arquivo some: o lado direito agora é a Reference. |
| 17 | No terminal: `echo iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg== \| base64 -d > z-tickets/ACME-100/ACME-101/billing-api/pixel.png`. Abra `pixel.png` no Explorer. | A imagem abre (é de um pixel só). O item Arquivo mostra `101 · billing-api`, em azul. A aba é `pixel.png · 101`. |

### Parte 6: os dois temas

| # | Faça | Deve aparecer |
|---|---|---|
| 18 | Em `Dark Modern`, com as quatro abas de `package.json` abertas, clique na de `101` e na de `201`. | Em cada uma, a mesma cor no texto da aba, na sigla do Explorer e no item da status bar: azul (`#5AA2FF`) em `101`, roxo (`#B691FF`) em `201`. Tudo legível. |
| 19 | Troque o tema para `Light Modern` e repita o passo 18. | A mesma coisa, com os tons do tema claro: azul (`#1F6FD6`) em `101`, roxo (`#7A4FD0`) em `201`. Nenhum texto some nem fica ilegível sobre o fundo claro. |
| 20 | Em `Light Modern`, repita os passos 5 e 8. | As mesmas cores, siglas e itens do tema escuro. |

### Parte 7: abas reabertas antes de abrir a view `Stories`

| # | Faça | Deve aparecer |
|---|---|---|
| 21 | Deixe abertas as abas de `package.json` de `101` e de `201`, com a de `101` ativa. Mostre o Explorer na barra lateral (não a view do Ticketree). Rode `Developer: Reload Window` na paleta de comandos (`Ctrl+Shift+P`). **Não clique no ícone do Ticketree.** | A janela volta com as abas reabertas, e elas já têm o rótulo: `package.json · 101` e `package.json · 201`. Elas não têm a sigla, nem na aba nem no Explorer, e a status bar não tem o item Arquivo. |
| 22 | Clique no ícone do Ticketree. | A sigla `01` aparece nas duas abas e nas linhas do Explorer, e o item `101 · billing-api` aparece na status bar. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/02-file-identity.md` e das pendências de `docs/reference/manual-checks.md`:

- **Rótulo, cor e sigla em aba e Explorer** (passos 2 a 8, 18 a 20): como o VS Code casa de verdade os padrões de rótulo, que o simulador desenha pela mesma regra lida do código, sem teste.
- **O arquivo sem extensão** (passo 9): o texto exato da aba.
- **A letra do Git junto da sigla** (passos 10 a 12): o VS Code junta dois selos num arquivo? E ele acha o repo de um worktree que está funda na pasta?
- **A posição do item Arquivo** (passos 13 e 14): depois dos itens do próprio VS Code.
- **O item numa comparação e numa imagem** (passos 15 a 17): vale o lado direito da comparação.
- **As cores nos dois temas** (passos 18 a 20): a captura do simulador usa as cores do `DESIGN.md`, não as do VS Code.
- **Abas reabertas antes da view** (passos 21 e 22): rótulo sim, sigla e item não, até a extensão ligar.

O teste que roda dentro de um VS Code de verdade, só na verificação do GitHub, prova que a extensão ativa, acha as três Stories, e grava no workspace do sandbox as três entradas de rótulo (`ACME-101`, `ACME-201` e `ACME-202`, com os valores `${filename}.${extname} · 101`, `· 201` e `· 202`), sem tirar `ticketree.referenceRepos`. O que o VS Code desenha com elas não passa por ele.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Nos passos 2 a 9, abra a configuração `workbench.editor.customLabels.patterns` do workspace (`.vscode/settings.json` do workspace de exemplo) e cole as linhas dela. No passo 9, copie o texto da aba letra por letra.
