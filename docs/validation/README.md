# Validação pelo dono

Como ver, na sua máquina, cada feature que os agentes entregaram. Os agentes não têm VS Code: esta é a única conferência feita num VS Code de verdade, e é sua.

## Dois jeitos de rodar

### A. Do código, com F5 (o mais rápido no seu computador)

1. Atualize o repositório e instale as dependências:

   ```bash
   git pull
   ```

   ```bash
   pnpm install
   ```

2. Abra a pasta do repositório no VS Code.
3. Vá em "Run and Debug" e escolha **Ticketree on a fresh sandbox**. Aperte F5.
4. Abre uma segunda janela do VS Code, no workspace de exemplo, com a extensão carregada.

O workspace de exemplo fica em `.sandbox/workspace`: seis repos de mentira, com remotos locais, e as Stories `ACME-100`, `ACME-200` e `ACME-300`. Nada dos seus repos de verdade é tocado, e nada é instalado no seu VS Code.

Para continuar de onde parou, sem refazer o workspace, use **Ticketree on the sandbox as it is**.

### B. Instalando o pacote de teste (para um Codespace, ou sem o código)

Toda execução da verificação do GitHub gera um pacote de teste.

1. Baixe o pacote da última execução:

   ```bash
   gh run download --repo luanrem/ticketree --name ticketree-vsix
   ```

   Pelo site: aba "Actions", a execução mais recente de "CI", e no fim da página o arquivo `ticketree-vsix`.

2. No VS Code: "Extensions", o menu "…", "Install from VSIX…", e escolha `ticketree.vsix`.
3. Abra um workspace. Para os dados de exemplo, rode `pnpm sandbox` e abra `.sandbox/workspace`.

Para tirar: "Extensions", Ticketree, "Uninstall". O pacote de teste não é uma versão publicada.

### Exemplo fora do repositório

Cada roteiro diz, no começo, se usa este jeito de preparar. O F5 e o `pnpm sandbox` não mudam.

O `.sandbox/workspace` fica dentro do repositório `ticketree`, e o Git do VS Code trata o repositório pai como dono de todo arquivo do exemplo. Num Codespace a pasta do workspace não está dentro de outro repositório. Para ver o que se vê lá, monte o exemplo numa pasta fora do repositório:

1. Na raiz do repositório, rode o comando com a pasta de destino. O comando só monta a pasta; não toca nos seus repos:

   ```bash
   node scripts/sandbox.ts ~/ticketree-sandbox
   ```

2. Instale o pacote de teste, como no jeito B.
3. Abra a pasta `workspace` dali (`~/ticketree-sandbox/workspace`), numa janela nova.

### Montar o exemplo de novo

Vale para o jeito A, para o `pnpm sandbox` e para o exemplo fora do repositório.

- **Feche a janela do exemplo antes.** Montar o exemplo de novo com a janela dele aberta deixa a extensão com toda Sub-task em `no worktree` e a view `Reference` com `No Reference repos configured`, até a janela ser fechada e aberta de novo. No jeito A, **Ticketree on a fresh sandbox** monta o exemplo: feche antes a janela do exemplo da vez anterior.
- **A aba `settings.json` com alteração não salva.** Se a janela do exemplo abrir com a aba `settings.json` com alteração não salva, e com o aviso `Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.`: feche a aba com "Don't Save" e recarregue a janela (`Developer: Reload Window`, na paleta de comandos) antes do primeiro passo. Fica o arquivo do disco, que é o do exemplo novo. **Não salve a aba**: ela traz um conteúdo antigo, e salvar troca o arquivo do exemplo por ele.

## O roteiro de cada feature

Cada feature entregue traz um roteiro em `docs/validation/NN-nome.md`. Quem implementa o último ticket da feature escreve o roteiro, no mesmo pull request.

O roteiro segue este modelo:

```markdown
# Validação: NN nome

Validado pelo dono: não

## Preparar

Qual dos dois jeitos usar e o que abrir.

## Passos

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar. | A view "Stories" com três Stories: 100, 200 e 300. |

## Só dá para conferir aqui

O que o simulador e os testes não provam, tirado de "Só o dono testa à mão" do documento da feature.

## Se algo estiver errado

O que anotar e onde: o passo, o que apareceu, e uma captura da tela.
```

Regras do roteiro:

- Usa o workspace de exemplo. Um passo que precise de algo de fora dele diz isso no "Preparar".
- Cada passo é uma ação e um resultado que dá para ver. Nada de "confira se está certo".
- Os textos de tela estão em inglês, exatamente como aparecem.
- Cobre os dois temas quando a feature mostra cor.

Depois de validar, troque a primeira linha do roteiro para `Validado pelo dono: sim, em <data>` e marque a tabela abaixo.

## Features entregues

| Feature | Roteiro | Validado pelo dono |
|---|---|---|
| 01 Stories e Sub-tasks na sidebar | `docs/validation/01-stories-tree.md` | sim, em 2026-11-30 |
| 02 Saber de quem é o arquivo aberto | `docs/validation/02-file-identity.md` | sim, em 2026-11-30 |
| 03 A Reference de cada repo | `docs/validation/03-reference.md` | sim, em 2026-11-30 |
| 04 Os indicadores de cada worktree | `docs/validation/04-worktree-status.md` | não |
| 05 Os arquivos alterados sob a Sub-task | `docs/validation/05-changed-files.md` | não: em 2026-12-01 a letra do Git não apareceu (passos 2 e 12), e a correção é a feature 08 |
| 06 A view Where am I | `docs/validation/06-where-am-i.md` | não |
| 07 Restricted Mode e gravação das configurações | `docs/validation/07-restricted-mode-and-settings-save.md` | não |
| 08 A letra do Git nos worktrees | `docs/validation/08-git-letter-in-worktrees.md` | não |
| 09 O Sync | `docs/validation/09-sync.md` | não |
| 10 A busca periódica | `docs/validation/10-background-refresh.md` | não |
| 11 A prévia de conflito | `docs/validation/11-conflict-preview.md` | não |
| 12 O Pull | `docs/validation/12-pull.md` | não |
| 13 As correções do Sync e do Pull | `docs/validation/13-sync-and-pull-corrections.md` | não |
| 14 Os links e as notas da Story | `docs/validation/14-story-links-and-notes.md` | não |
| 15 O progresso do plano | `docs/validation/15-plan-progress.md` | não |
| 16 O PR de cada Sub-task | `docs/validation/16-pr-status.md` | não |
| 17 Unshallow | `docs/validation/17-unshallow.md` | não |
| 18 Add Story | `docs/validation/18-add-story.md` | não |
| 19 Add existing Sub-task | `docs/validation/19-add-existing-subtask.md` | não |
| 20 Start Sub-task | `docs/validation/20-start-subtask.md` | não |
| 21 Install and hooks | `docs/validation/21-install-and-hooks.md` | não |
| 22 Extra repo | `docs/validation/22-extra-repo.md` | não |
| 23 First run | `docs/validation/23-first-run.md` | não |
| 24 As correções da rodada de validação | `docs/validation/24-validation-run-corrections.md` | não |
| 25 Update | `docs/validation/25-update.md` | não |
| 26 Update picker | `docs/validation/26-update-picker.md` | não |
| 27 Commit | `docs/validation/27-commit.md` | não |
| 28 Push and create PR | `docs/validation/28-push-and-create-pr.md` | não |
| 33 Own GitHub login | `docs/validation/33-own-github-login.md` | não |
| 34 Start on existing branch | `docs/validation/34-start-on-existing-branch.md` | não |
| 35 Set title | `docs/validation/35-set-title.md` | não |
