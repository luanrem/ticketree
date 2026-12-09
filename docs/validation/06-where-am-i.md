# Validação: 06 where-am-i

Validado pelo dono: não

## Preparar

Use o jeito A ou o B de `docs/validation/README.md`. Em qualquer um, o workspace é o de exemplo (`.sandbox/workspace`), com a extensão carregada. Nada aqui precisa de algo de fora dele.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`). Abra por Terminal, New Terminal.
- **Temas:** as partes 1 e 5 pedem os dois. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`): `Dark Modern` e `Light Modern`. Comece em `Dark Modern`.
- **O que o exemplo tem:** o arquivo `src/late-fee.ts` existe em dois lugares do repo `billing-api`: na Reference (`billing-api/src/late-fee.ts`, com 4 linhas) e no worktree de `ACME-101` (`z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`, com 6 linhas e outro conteúdo). O `src/late-fee.test.ts` só existe no worktree. A Reference `billing-api` está na `main`, em dia.
- **Refazer o exemplo:** as partes 4 e 5 mudam arquivos do exemplo, e cada passo diz como desfazer. Se algo ficar fora do lugar, use o jeito A com **Ticketree on a fresh sandbox**.
- **Quanto esperar:** a view se atualiza em cerca de 1 segundo depois de uma mudança em disco. Conte até três antes de dar o passo por errado.
- **Arquivos:** abra com clique duplo no Explorer, para a aba não ser substituída pela próxima. Os passos que conferem a prévia dizem quando abrir com um clique só.
- **Cursor:** os passos que falam da "linha 2" contam como a barra de status do VS Code: `Ln 2`.

## Passos

### Parte 1: a view com o arquivo de `ACME-101` (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar. Antes de abrir qualquer arquivo, olhe a view `Where am I`, a primeira das três. | O texto `Open a file from a repo to see its copies.`, sem linhas, e nenhum texto ao lado do nome da view. |
| 2 | No Explorer, abra (clique duplo) `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`. | A view mostra a linha `src/late-fee.ts`, com a descrição `in billing-api`, aberta, e ao lado do nome da view o texto `2 copies`. Dentro dela, duas linhas, nesta ordem: `101` com a descrição `this tab · differs from REF` e um círculo azul, e `REF` com a descrição `main · up to date` e o ícone de cadeado. |
| 3 | Olhe a linha `src/late-fee.ts` da view. | O ícone do tipo do arquivo, do seu tema de ícones; do lado direito, a letra do Git e a sigla da Sub-task, juntas (`M, 01`, como nas linhas de arquivo alterado). **Anote:** se aparece só `01`, sem a letra, é o caso do Git do VS Code não achar o worktree numa pasta funda (o mesmo do passo 2 de `docs/validation/05-changed-files.md`). |
| 4 | Passe o mouse sobre a linha `101` e depois sobre a linha `REF`. | Sobre a `101`, o tooltip `ACME-101 [billing-api] Calculate late fees` e dois botões, `go-to-file` ("Open") e `diff` ("Compare with Reference"), nessa ordem. Sobre a `REF`, sem tooltip, e um botão só, `go-to-file` ("Open"). Na linha `src/late-fee.ts`, nenhum botão. |
| 5 | Abra (clique duplo) `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.test.ts`. | A view passa a `src/late-fee.test.ts`, `in billing-api`, `1 copy`, e uma linha só dentro dela: `101`, com `this tab · not in REF`. Não há linha `REF`. Passando o mouse sobre a `101`, só o botão `go-to-file` ("Open"), sem "Compare with Reference". |
| 6 | Abra (clique duplo) `z-tickets/ACME-100/spec.md`, que é da Story. | A view fica vazia, com `Open a file from a repo to see its copies.`, e nada ao lado do nome. |
| 7 | Abra `billing-api/src/late-fee.ts`, a cópia da Reference. | A view mostra `src/late-fee.ts`, `in billing-api`, `2 copies`, com `101` com `differs from REF` (sem `this tab`) e `REF` com `this tab · main · up to date`. |

### Parte 2: a view acompanha as abas

| # | Faça | Deve aparecer |
|---|---|---|
| 8 | Clique, uma de cada vez, nas abas `late-fee.ts · 101`, `late-fee.test.ts · 101` e `spec.md`. | A view muda a cada clique para o que o passo 2, o 5 e o 6 mostraram, sem clicar em nada na view. |
| 9 | Na view, com `src/late-fee.ts` ativo, feche a linha do arquivo (a seta ao lado do nome). As linhas `101` e `REF` somem. Troque de aba e volte. | A linha do arquivo está aberta de novo, com as duas cópias dentro: a view reabre a linha a cada troca de arquivo, mesmo depois de fechada. |
| 10 | Na view `Stories`, abra a Story `100` e a Sub-task `101 billing-api`, passe o mouse sobre a linha `src/late-fee.ts` e clique no botão `Open diff`. | Abre uma aba de diff `late-fee.ts · 101 (last commit ↔ disk)`. A view `Where am I` mostra `src/late-fee.ts`, com `101` marcada `this tab`: numa aba de diff, vale o lado direito. |
| 11 | Feche a aba do diff e clique na aba `late-fee.ts · 101`. | A view mostra `src/late-fee.ts` com `this tab · differs from REF` na `101`. |

### Parte 3: "Open" e "Compare with Reference" na mesma linha do cursor (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 12 | Abra `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`, ponha o cursor na linha 2 (na barra de status, `Ln 2`) e, na view, passe o mouse sobre `REF` e clique em "Open". | Abre `late-fee.ts · REF/billing-api`, com o cadeado, na mesma coluna, como prévia (aba em itálico), com o cursor na linha 2 (`  return 0;`). A aba `late-fee.ts · 101` continua aberta. |
| 13 | Com a aba da Reference ativa, ponha o cursor na linha 3 e, na view, clique em "Open" na linha `101`. | Abre `late-fee.ts · 101` com o cursor na linha 3. |
| 14 | Na aba de `late-fee.ts · 101`, ponha o cursor na linha 6 e, na view, clique em "Open" na `REF`. | A Reference tem 4 linhas, então o cursor fica na última linha dela. |
| 15 | Na aba de `late-fee.ts · 101`, ponha o cursor na linha 2 e, na view, clique em "Compare with Reference" na `101`. | Abre uma aba de diff `late-fee.ts (REF ↔ 101)`, em itálico, na mesma coluna. À esquerda, a Reference (`return 0;`), com o cadeado e sem aceitar digitação. À direita, o arquivo do worktree, que aceita digitação. O cursor está na linha 2 do lado direito. **Anote** em que lado o cursor ficou, se não foi o direito. |
| 16 | Com o diff ainda em prévia, clique em "Open" na `REF` da view. | A prévia é substituída pela aba da Reference: uma só aba em itálico. |
| 17 | Na view, clique no texto da linha `101` (não nos botões). Depois no texto da linha `REF`. Depois no texto da linha `src/late-fee.ts`. | O clique na `101` abre o arquivo do worktree, e o clique na `REF` abre o da Reference, como "Open". O clique na linha do arquivo não faz nada. |

### Parte 4: os botões do topo do editor (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 18 | Abra `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts` e olhe o canto direito da barra de abas do editor. | Dois botões: um com o ícone `go-to-file` e o tooltip `Open in Reference`, e um com o ícone `diff` e o tooltip `Compare with Reference`, nessa ordem. |
| 19 | Ponha o cursor na linha 2 e clique em `Open in Reference`. | O mesmo do passo 12: a Reference aberta como prévia (aba em itálico) na mesma coluna, com o cursor na linha 2. |
| 20 | Com a aba da Reference ativa, olhe o canto direito da barra de abas. | Nenhum dos dois botões. |
| 21 | Volte para a aba de `late-fee.ts · 101`, ponha o cursor na linha 2 e clique em `Compare with Reference`. | O mesmo do passo 15: o diff `late-fee.ts (REF ↔ 101)`, como prévia, na mesma coluna, com o cursor na linha 2. |
| 22 | Com a aba do diff `late-fee.ts (REF ↔ 101)` ativa, olhe o canto direito da barra de abas. | Os dois botões, porque o lado direito é o arquivo de `ACME-101`. |
| 23 | Abra `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.test.ts`. | Nenhum dos dois botões, porque a Reference não tem esse arquivo. |
| 24 | Abra `z-tickets/ACME-100/spec.md` e depois `z-tickets/ACME-100/ACME-101/billing-api/package.json`. | Em `spec.md`, nenhum botão (não é de nenhuma Sub-task). Em `package.json` do worktree, os dois botões (a Reference tem o arquivo). |
| 25 | Abra a paleta de comandos (`Ctrl+Shift+P`) com `late-fee.ts · 101` ativa e digite `Reference`. | Na lista, `Ticketree: Open in Reference` e `Ticketree: Compare with Reference`, uma vez cada. Digite `Open diff`: nenhum comando da extensão. Os botões das linhas da view (`Open` e `Compare with Reference` das linhas `101` e `REF`) não vão para a paleta: `Compare with Reference` aparece uma vez só. |
| 26 | Troque para `late-fee.test.ts · 101` ou para `spec.md`, abra a paleta de novo e digite `Reference`. | Nenhum dos dois comandos da extensão na lista. |
| 27 | Abra `File`, `Preferences`, `Keyboard Shortcuts` e procure por `Reference`. | Os dois comandos aparecem na lista, **sem atalho**: a extensão não define nenhum. |

### Parte 5: a Reference em alerta e a atualização sozinha

| # | Faça | Deve aparecer |
|---|---|---|
| 28 | Com `late-fee.ts · 101` ativa, no terminal: `touch billing-api/anotacao.txt`. Olhe a linha `REF` da view (tema `Dark Modern`). | Em cerca de 1 segundo, sem clicar em nada: o rótulo `REF` em vermelho, com a descrição `main · local changes` e o ícone de cadeado. Passando o mouse, o tooltip `local changes`. |
| 29 | Troque o tema para `Light Modern`. Olhe a linha `REF`. | Mesmo texto e mesma cor de erro, legível sobre o fundo claro. Volte para `Dark Modern`. |
| 30 | No terminal: `rm billing-api/anotacao.txt`. | Em cerca de 1 segundo, a linha `REF` volta ao normal: rótulo sem cor, descrição `main · up to date`, sem tooltip. |
| 31 | Abra `billing-api/src/late-fee.ts`, selecione tudo (`Ctrl+A`) e copie (`Ctrl+C`). Vá para `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`, selecione tudo, cole (`Ctrl+V`) e salve (`Ctrl+S`). Olhe a linha `101` da view, sem trocar de aba. | Em cerca de 1 segundo, sem clicar em nada: a descrição da `101` muda de `this tab · differs from REF` para `this tab · same as REF`. |
| 32 | Na mesma aba, desfaça (`Ctrl+Z`) e salve (`Ctrl+S`). | Em cerca de 1 segundo, a descrição volta a `this tab · differs from REF`. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/06-where-am-i.md`, da spec e de `docs/reference/manual-checks.md`:

- **A view acompanhando abas de diff** (passo 10): o lado direito vale; a imitação só entrega o endereço da aba.
- **Os botões no topo do editor** (passos 18 a 24): aparecem com um arquivo de `ACME-101`, e somem com `src/late-fee.test.ts`, com um arquivo da Reference e com um arquivo de ninguém. A imitação confere o menu e o `when` do manifesto; quem desenha os botões é o VS Code.
- **"Open" e "Compare with Reference" na mesma linha do cursor, como prévia, na mesma coluna** (passos 12 a 16, 19 e 21): a prévia segue `workbench.editor.enablePreview`. Em que lado do diff o VS Code põe o cursor (passo 15) não está confirmado.
- **O rótulo `REF` vermelho com a Reference em alerta, nos dois temas** (passos 28 a 30): o VS Code não pinta o rótulo de uma linha de árvore sozinho, e a extensão o faz por uma decoração do endereço da linha.
- **A linha do arquivo reabrindo a cada troca de aba depois de fechada** (passo 9): o VS Code guarda as linhas fechadas pelo id, e o id da linha muda a cada troca de arquivo ativo.
- **O ícone do arquivo, a sigla e a letra do Git na linha do arquivo** (passo 3).
- **Os dois comandos na paleta, só quando valem** (passos 25 e 26), e sem atalho (passo 27).
- **O `differs/same` mudando sozinho ao salvar** (passos 31 e 32): o aviso do vigia de arquivos e a espera de 1 segundo, num VS Code de verdade.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Nos passos de abrir e comparar, anote a linha do cursor antes do clique e a linha em que ele ficou, o título da aba e se ela está em itálico. Cole a saída do canal `Ticketree` (View, Output). Nos passos de atualização sozinha (28, 30, 31 e 32), cole também a saída de `git -C billing-api status --short`.
