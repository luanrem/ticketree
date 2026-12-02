# Validação: 08 git-letter-in-worktrees

Validado pelo dono: não

## Preparar

Use o jeito B de `docs/validation/README.md` (instalar o pacote de teste) com **o exemplo montado fora do repositório**, como em `docs/validation/README.md`, "Exemplo fora do repositório". O `.sandbox/workspace` do jeito A fica dentro do repositório `ticketree`, e então o Git do VS Code se comporta ali de outro jeito: o repositório pai passa a ser dono de todo arquivo do exemplo. Aqui o que se vê é o que se vê num Codespace.

1. Na raiz do repositório: `node scripts/sandbox.ts ~/ticketree-sandbox`. O comando só monta a pasta; não toca nos seus repos.
2. Instale o pacote de teste (jeito B).
3. Abra a pasta `~/ticketree-sandbox/workspace` no VS Code (File, Open Folder…), numa janela nova, e confie na pasta.

- **Terminal:** os comandos partem da raiz do workspace (`…/workspace`). Abra por Terminal, New Terminal. O worktree de `ACME-101` é `z-tickets/ACME-100/ACME-101/billing-api`.
- **Temas:** a parte 3 pede os dois. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`): `Dark Modern` e `Light Modern`. Comece em `Dark Modern`.
- **Quanto esperar:** a lista se atualiza em cerca de 1 segundo depois de uma mudança em disco. A letra do Git depende de o Git do VS Code abrir o repositório depois da abertura da janela: conte até dez segundos antes de dar o passo por errado.
- **O que é "ver o canal":** View, Output, e escolha `Ticketree` (ou `Git`, onde o passo disser) na lista do canto.
- **Configurações:** as partes 4 e 5 mudam uma configuração do usuário cada uma, e dizem como desfazer. Em File, Preferences, Settings, procure o nome da configuração.

## Passos

### Parte 1: a letra, sem abrir arquivo nenhum antes (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Logo que a janela abrir, sem abrir arquivo nenhum no editor, clique no ícone do Ticketree na activity bar e abra a Story `100` e a Sub-task `101 billing-api`. | Dentro de `101 billing-api`, depois da linha `ACME-101-late-fee`: `src/late-fee.test.ts` com `A, 01` e `src/late-fee.ts` com `M, 01`, à direita de cada linha. **Anote:** se aparece só `01`, sem a letra, e se a letra passa a aparecer depois de abrir um dos dois arquivos no editor. |
| 2 | Veja o canal `Ticketree`. | Nenhuma linha `Could not open`. |
| 3 | No terminal: `cd z-tickets/ACME-100/ACME-101/billing-api` e `rm README.md`. | Em cerca de 1 segundo: a descrição de `101` passa para `↓3 ●3`, e entra a linha `README.md`, com `D, 01`, antes das outras duas. |
| 4 | Para desfazer, no mesmo terminal: `git reset -q -- README.md` e `git checkout -- README.md`. | Em cerca de 1 segundo: a linha `README.md` some e a descrição volta a `↓3 ●2`. |

### Parte 2: a letra na linha do arquivo, na aba e no Explorer (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 5 | No Explorer, abra `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`. Olhe a view `Where am I`, a primeira das três. | Na linha do arquivo de `Where am I`, a letra do Git e a sigla: `M, 01`. |
| 6 | Olhe a aba do arquivo aberto. | A aba `late-fee.ts · 101`, com a letra do Git e a sigla `01` na aba: `M, 01`. |
| 7 | No Explorer, olhe a linha de `late-fee.ts`. | À direita da linha de `late-fee.ts`, a letra do Git e a sigla: `M, 01`. |

### Parte 3: a cor que vence, nos dois temas

| # | Faça | Deve aparecer |
|---|---|---|
| 8 | Em `Dark Modern`, olhe a cor do rótulo e da letra das linhas `src/late-fee.test.ts` e `src/late-fee.ts` na view `Stories`. | Uma cor só vence. **Anote qual:** o azul da Story `100`, ou a cor que o Git dá a arquivo novo e a arquivo alterado. |
| 9 | Troque para `Light Modern` e olhe as mesmas duas linhas. | O mesmo texto e a mesma ordem, legíveis sobre o fundo claro. **Anote qual cor vence** nesse tema. |
| 10 | Volte para `Dark Modern`. | Tudo como no passo 8. |

### Parte 4: o Source Control e a busca automática

| # | Faça | Deve aparecer |
|---|---|---|
| 11 | Abra o Source Control (`Ctrl+Shift+G`) e, se a seção `Repositories` não estiver à mostra, abra-a pelo menu `…` do Source Control, `Views`, `Repositories`. | **Anote:** quantos repositórios a lista tem (o esperado: os seis repos da Reference, mais os três worktrees), o nome de cada linha, e se `billing-api` aparece duas vezes (a Reference e o worktree) e como cada uma se distingue da outra (a branch ao lado do nome, o caminho). Anote também se o painel de alterações de um worktree mostra os arquivos dele, e se o Source Control mostra os worktrees de um jeito próprio de worktree. |
| 12 | Nas configurações do usuário, ligue `git.autofetch` (`true`). Recarregue a janela (`Ctrl+Shift+P`, `Developer: Reload Window`). Espere até quatro minutos (o período padrão de `git.autofetchPeriod` é de 180 segundos) e veja o canal `Git`. | **Anote:** se o canal `Git` mostra um `git fetch` para o repositório de cada um dos três worktrees, ou só para os da Reference. Nenhum aviso do Ticketree. |
| 13 | Desligue `git.autofetch` de novo. | Nada mais a ver. |

### Parte 5: o Git do VS Code desligado

| # | Faça | Deve aparecer |
|---|---|---|
| 14 | Nas configurações do usuário, desligue `git.enabled` (`false`). Recarregue a janela (`Developer: Reload Window`) e espere dez segundos. | Nenhum aviso do Ticketree no canto de baixo à direita. |
| 15 | Olhe a view `Stories`, abrindo a Story `100` e a Sub-task `101 billing-api`. | As mesmas linhas da parte 1, com a sigla `01` e **sem** a letra: `src/late-fee.test.ts` e `src/late-fee.ts` só com `01`. A tela é a mesma do passo 1, sem a letra. |
| 16 | Veja o canal `Ticketree`. | Três linhas, uma por worktree, cada uma sem ponto no fim: `Could not open …/z-tickets/ACME-100/ACME-101/billing-api in the Git of VS Code: the Git extension is off`, e as duas de `ACME-201/web-app` e `ACME-202/shared-types` no mesmo formato. Nenhuma linha repetida. |
| 17 | Ligue `git.enabled` de novo e recarregue a janela. | A letra volta, como no passo 1, e o canal `Ticketree` sem linha `Could not open`. |

### Parte 6: o mesmo num Codespace

| # | Faça | Deve aparecer |
|---|---|---|
| 18 | Num Codespace do repositório, instale o pacote de teste (jeito B), rode `node scripts/sandbox.ts ~/ticketree-sandbox` e abra a pasta `~/ticketree-sandbox/workspace`, numa janela nova. Sem abrir arquivo nenhum, abra a Story `100` e a Sub-task `101 billing-api`. | `A, 01` em `src/late-fee.test.ts` e `M, 01` em `src/late-fee.ts`, como no passo 1. **Anote** se algo difere do computador. |
| 19 | No terminal do Codespace: `cd z-tickets/ACME-100/ACME-101/billing-api` e `rm README.md`. Depois desfaça, como no passo 4. | A linha `README.md` com `D, 01` e depois sumindo, como nos passos 3 e 4. |
| 20 | Repita a parte 5 (passos 14 a 17), no Codespace. | O mesmo do computador. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/08-git-letter-in-worktrees.md` e de `docs/reference/manual-checks.md`:

- **A letra do Git, sem abrir arquivo nenhum antes** (passos 1 a 4, 18 e 19): o teste dentro do VS Code só prova que o Git do VS Code tem um repositório em cada pasta de worktree; a letra na linha, o desenho dela e a tela são do VS Code.
- **A letra na linha do arquivo de `Where am I`, na aba e no Explorer** (passos 5 a 7).
- **Qual cor vence na linha**, nos dois temas (passos 8 e 9). Quem escolhe é o VS Code; a extensão não escolhe (`docs/reference/vscode-api.md`).
- **Como os worktrees aparecem no Source Control nativo, e quantas linhas a lista de repositórios ganha** (passo 11).
- **Se o Git do VS Code busca em cada worktree**, com `git.autofetch` ligado (passo 12). A feature 04 promete indicadores sem rede da extensão; essa busca é do VS Code, a mando de uma configuração do usuário.
- **Sem o Git do VS Code**: nenhum aviso, as mesmas linhas sem a letra, e uma linha por worktree no canal (passos 14 a 16).
- **O mesmo num Codespace**, onde a pasta do workspace não está dentro de outro repositório (passos 18 a 20).

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole a saída do canal `Ticketree` e, nos passos 11 e 12, a do canal `Git` (View, Output). No passo 1, anote também se a pasta do workspace está dentro de um repositório (`git -C ~/ticketree-sandbox/workspace rev-parse --show-toplevel` deve dizer que não é um repositório).
