# Validação: 03 reference

Validado pelo dono: sim, em 2026-11-30

## Preparar

Use o jeito A ou o B de `docs/validation/README.md`. Em qualquer um, o workspace é o de exemplo (`.sandbox/workspace`), com a extensão carregada. Nada aqui precisa de algo de fora dele.

- **Terminal:** os comandos partem da raiz do workspace de exemplo. Abra por Terminal, New Terminal.
- **Temas:** as partes 1, 2 e 7 pedem os dois. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`): `Dark Modern` e `Light Modern`. Comece em `Dark Modern`.
- **O que o exemplo tem:** seis Reference, as pastas `admin-tools`, `billing-api`, `docs-site`, `legacy-reports`, `shared-types` e `web-app`, todas na lista `ticketree.referenceRepos` do workspace. Cinco estão na default (`main`). A `admin-tools` tem `master` como default e foi deixada na branch `ACME-104-audit-log`, com um commit. A `docs-site` é um clone raso.
- **Arquivos:** abra sempre com clique duplo no Explorer, para a aba não ser substituída pela próxima.
- **Só leitura:** o cadeado vale para o editor e o Explorer. O terminal continua escrevendo, e é por ele que se mexe nas Reference nas partes 4 e 5.

## Passos

### Parte 1: o arquivo de Reference (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Mostre o Explorer na barra lateral. **Não clique no ícone do Ticketree.** Abra (clique duplo) `billing-api/src/late-fee.ts`. | Uma aba `late-fee.ts · REF/billing-api`, com o cadeado do VS Code, sem cor e sem sigla. Na status bar, do lado esquerdo, depois dos itens do próprio VS Code: `REF · billing-api · main · read-only`, com o ícone de cadeado, sem cor. O item aparece sem a barra lateral do Ticketree ter sido aberta. |
| 2 | Passe o mouse sobre o item da status bar. | Sem tooltip: a Reference está em dia. |
| 3 | Olhe a linha `late-fee.ts` no Explorer, dentro de `billing-api/src`. | Um cadeado ao lado do nome. Nenhuma sigla e nenhuma cor da extensão. |
| 4 | Clique dentro do arquivo e tente digitar uma letra, Enter, e apagar com Backspace. | Nada entra no arquivo e a aba não ganha o ponto de "alterado". O VS Code avisa que o editor é somente leitura. |
| 5 | Abra `admin-tools/src/audit.ts`. | Uma aba `audit.ts · REF/admin-tools`, com cadeado. Na status bar: `REF · admin-tools · ACME-104-audit-log · read-only`: a branch em que a Reference está de fato, não a default. |
| 6 | Passe o mouse sobre o item da status bar. | O tooltip `on a Sub-task branch`. |
| 7 | Abra `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`, o mesmo arquivo no worktree. | A aba `late-fee.ts · 101` **sem** cadeado, e a status bar `101 · billing-api`, em azul. Dá para digitar nela (desfaça com `Ctrl+Z`). |
| 8 | Abra `docs-site/index.md`. | A aba `index.md · REF/docs-site`, com cadeado. Na status bar: `REF · docs-site · main · read-only`. |

### Parte 2: a view `Reference` (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 9 | Clique no ícone do Ticketree na activity bar. Olhe a view `Reference`, a de baixo. | O título `REFERENCE` (o VS Code escreve em maiúsculas) e, ao lado, `5 up to date, 1 needs action`. |
| 10 | Olhe o ícone do Ticketree na activity bar. | Um contador `1`. O tooltip do ícone: `1 needs action`. |
| 11 | Olhe as linhas do primeiro nível da `Reference`. | Duas linhas, nesta ordem: `admin-tools` e o grupo `up to date` com a descrição `(5)`. O grupo está fechado. |
| 12 | Olhe a linha `admin-tools`. | O ícone de aviso e o nome na mesma cor vermelha de erro, e a descrição `on a Sub-task branch`. |
| 13 | Passe o mouse sobre `admin-tools`. | O tooltip `on a Sub-task branch`, numa linha só. |
| 14 | Passe o mouse sobre `up to date`. | Sem tooltip. |
| 15 | Abra o grupo `up to date`. | Cinco linhas, nesta ordem, cada uma com o ícone de cadeado: `billing-api` com `main`, `docs-site` com `main · shallow`, `legacy-reports` com `main`, `shared-types` com `main`, `web-app` com `main`. |
| 16 | Clique em cada linha da view. | Só seleciona a linha. Nada abre e nada roda. |

### Parte 3: a Reference troca de lugar pelo terminal (tema `Dark Modern`)

Deixe a view `Reference` visível e o grupo `up to date` aberto. Estes passos não usam nenhum comando da extensão: a view se atualiza sozinha.

| # | Faça | Deve aparecer |
|---|---|---|
| 17 | No terminal: `git -C billing-api switch -c tmp`. Olhe a view. | Em menos de um segundo, sem clicar em nada: `billing-api` sobe para o topo, em vermelho, com a descrição `not on main`. O grupo vira `(4)`. O resumo vira `4 up to date, 2 need action` e o contador do ícone vira `2`, com o tooltip `2 need action`. |
| 18 | Passe o mouse sobre `billing-api` no topo. | O tooltip `not on main`. |
| 19 | Clique na aba de `billing-api/src/late-fee.ts`. | Na status bar: `REF · billing-api · tmp · read-only`, e o tooltip `not on main`. |
| 20 | Se o passo 17 não mudou nada em um segundo, troque de janela (clique em outro aplicativo e volte). | A view muda ao voltar o foco. **Anote que o aviso não veio sozinho:** é a pendência do vigia dentro de `.git`. |
| 21 | No terminal: `git -C billing-api switch main`, depois `git -C billing-api branch -d tmp`. | Em menos de um segundo, `billing-api` volta ao grupo `up to date`, que volta a `(5)`. O resumo volta a `5 up to date, 1 needs action` e o contador a `1`. A status bar volta a `REF · billing-api · main · read-only`. |

### Parte 4: alteração local (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 22 | No terminal: `touch billing-api/anotacao.txt`. Olhe a view. | Em menos de um segundo, `billing-api` sobe para o topo, em vermelho, com a descrição `local changes`. O resumo é `4 up to date, 2 need action` e o contador é `2`. Passando o mouse, o tooltip é `local changes`. |
| 23 | No terminal: `git -C billing-api switch -c tmp`. | `billing-api` continua uma linha só, com a descrição `not on main`. O tooltip traz duas linhas: `not on main` e `local changes`. |
| 24 | No terminal: `git -C billing-api switch main`, `git -C billing-api branch -d tmp` e `rm billing-api/anotacao.txt`. | `billing-api` volta ao grupo, o resumo a `5 up to date, 1 needs action` e o contador a `1`. |

### Parte 5: a lista de Reference (tema `Dark Modern`)

A lista mora na configuração `ticketree.referenceRepos`. Para mudá-la: `Ctrl+,`, aba `Workspace`, busque `ticketree.referenceRepos`. Cada nome é um item da lista.

| # | Faça | Deve aparecer |
|---|---|---|
| 25 | Tire `billing-api` da lista (o `X` ao lado do item). | A linha `billing-api` some da view; o grupo vira `(4)` e o resumo `4 up to date, 1 needs action`. |
| 26 | Abra de novo `billing-api/src/late-fee.ts`, ou olhe a aba que já estava aberta, e o Explorer. | A aba é só `late-fee.ts`, sem ` · REF/billing-api` e sem cadeado. No Explorer, sem cadeado. A status bar não tem o item `REF · billing-api …`. Dá para digitar (desfaça com `Ctrl+Z` e não salve). |
| 27 | Olhe o arquivo `.vscode/settings.json` do workspace. | Em `files.readonlyInclude`, as cinco entradas das outras Reference (`admin-tools/**`, `docs-site/**`, `legacy-reports/**`, `shared-types/**`, `web-app/**`), todas `true`, e nenhuma de `billing-api/**`. Em `workbench.editor.customLabels.patterns`, as cinco entradas `REF/` e as três dos worktrees, e nenhuma de `billing-api`. |
| 28 | Ponha `billing-api` de volta na lista. | A linha volta ao grupo `up to date`, que volta a `(5)`. A aba volta a `late-fee.ts · REF/billing-api`, com cadeado. |
| 29 | Tire todos os itens da lista. | A view `Reference` não tem linhas: só o texto `No Reference repos configured.` e, embaixo, o botão `Choose repos…` (até a feature 23, `Open settings`). O título não tem resumo. O ícone do Ticketree não tem contador. Nenhuma aba de Reference tem cadeado nem `REF/`. |
| 30 | Clique em `Choose repos…`. | Abre o seletor `Choose Reference repos`, com os seis repos, todos marcados (`docs/validation/23-first-run.md`, parte 3). Aperte Esc. |
| 31 | Ponha de volta os seis nomes. Se preferir, edite o `.vscode/settings.json` e escreva `"ticketree.referenceRepos": ["admin-tools", "billing-api", "docs-site", "legacy-reports", "shared-types", "web-app"]`. | A view volta a ter `admin-tools` e o grupo `up to date` com `(5)`, e o resumo `5 up to date, 1 needs action`. |

### Parte 6: abrir a janela (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 32 | Deixe abertas as abas `z-tickets/ACME-100/ACME-101/billing-api/package.json` (ativa) e `billing-api/package.json`. Mostre o Explorer na barra lateral. Rode `Developer: Reload Window` na paleta de comandos (`Ctrl+Shift+P`). **Não clique no ícone do Ticketree.** | A janela volta com as duas abas, `package.json · 101` e `package.json · REF/billing-api`, a segunda com cadeado. |
| 33 | Olhe a status bar e a linha `package.json` do worktree no Explorer, ainda sem abrir a barra lateral do Ticketree. | A status bar tem `101 · billing-api`, em azul, e a linha do Explorer tem a sigla `01`: a extensão ligou ao abrir a janela. |
| 34 | Clique na aba `package.json · REF/billing-api`. | A status bar troca para `REF · billing-api · main · read-only`. |

### Parte 7: os dois temas

| # | Faça | Deve aparecer |
|---|---|---|
| 35 | Em `Dark Modern`, com a view `Reference` aberta e o grupo `up to date` aberto, olhe `admin-tools`, o contador, o grupo e as abas `audit.ts` e `late-fee.ts` de Reference. | `admin-tools` com o ícone e o nome em vermelho, e a descrição legível. O contador `1` legível sobre o ícone. As abas de Reference sem cor, com cadeado. Tudo legível. |
| 36 | Troque o tema para `Light Modern` e repita o passo 35. | O mesmo, com o vermelho de erro do tema claro: o ícone e o nome de `admin-tools` na mesma cor, e nenhum texto some nem fica ilegível sobre o fundo claro. |
| 37 | Ainda em `Light Modern`, repita os passos 1, 5, 9 a 15 e 17. | Os mesmos textos, ordem e itens do tema escuro. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/03-reference.md` e das pendências de `docs/reference/manual-checks.md`:

- **O cadeado** (passos 1, 3, 4, 5, 26 e 29): o VS Code casa de verdade `billing-api/**`, relativo à pasta do workspace, com os arquivos da pasta, desenha o cadeado na aba e no Explorer e não deixa digitar.
- **A cor do rótulo da linha em alerta** (passos 12, 35 e 36): o rótulo de `admin-tools` vem de uma decoração com esquema próprio. Só no VS Code de verdade se vê se ele fica vermelho como o ícone.
- **O vigia dentro de `.git`** (passos 17 a 24): se uma troca de branch pelo terminal chega à view em menos de um segundo, ou só quando a janela volta a ter foco (passo 20).
- **O contador no ícone e o resumo no título** (passos 9, 10, 17, 22 e 29): o número e o tooltip no ícone do contêiner, e o texto ao lado do nome da view.
- **O botão `Choose repos…`** (passos 29 e 30): o botão da view vazia e o seletor que ele abre.
- **A lista e os cadeados** (passos 25 a 28): tirar e pôr um nome atualiza a view, o cadeado e o `REF/` juntos.
- **A status bar** (passos 1 a 8, 19 e 34): o item depois dos itens do próprio VS Code, e o `REF · … · read-only` da Reference.
- **A extensão ligando ao abrir a janela** (passos 32 a 34).
- **As cores nos dois temas** (passos 35 a 37): a captura do simulador usa as cores do `DESIGN.md`, não as do VS Code.

O teste que roda dentro de um VS Code de verdade, só na verificação do GitHub, prova que a extensão ativa, e que grava no workspace do sandbox as seis entradas de `files.readonlyInclude` (`{repo}/**`, com `true`) e as seis entradas `REF/` de `workbench.editor.customLabels.patterns`, junto das três dos worktrees, sem tirar `ticketree.referenceRepos`. O que o VS Code desenha com elas não passa por ele.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Nos passos de cadeado e de rótulo (1 a 8, 25 a 28), cole as linhas de `files.readonlyInclude` e de `workbench.editor.customLabels.patterns` do `.vscode/settings.json` do workspace de exemplo. Nos passos 17 a 24, cole também a saída de `git -C billing-api status --short --branch`.
