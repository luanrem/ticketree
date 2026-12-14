# Validação: 07 restricted-mode-and-settings-save

Validado pelo dono: não

## Preparar

Use o jeito B de `docs/validation/README.md` (instalar o pacote de teste). O jeito A, com F5, não serve para a parte 1: o `.sandbox/workspace` fica dentro da pasta do repositório, e uma pasta dentro de uma pasta já confiável abre confiável, sem Restricted Mode.

- **Pastas novas, fora do repositório.** Cada parte usa o workspace de exemplo numa pasta que o VS Code nunca viu. A raiz do repositório vai até o fim do roteiro:

  | Parte | Comando, na raiz do repositório | Abra |
  |---|---|---|
  | 1 | `node scripts/sandbox.ts ~/ticketree-restricted` | `~/ticketree-restricted/workspace` |
  | 2 | `node scripts/sandbox.ts ~/ticketree-format` | `~/ticketree-format/workspace` |
  | 3 | `node scripts/sandbox.ts ~/ticketree-unsaved` | `~/ticketree-unsaved/workspace` |

  Abra a pasta com File, Open Folder…, e feche a janela da parte anterior antes de começar a próxima. O comando só monta a pasta; não toca nos seus repos.
- **Terminal:** os comandos de terminal partem da raiz do workspace aberto na parte (`…/workspace`). Abra por Terminal, New Terminal.
- **Configuração do usuário:** a parte 2 pede `editor.formatOnSave` ligado e um formatador de JSON (o do próprio VS Code serve, ou o que você já usa). Desligue de novo depois, se quiser. Em File, Preferences, Settings, procure `Format On Save`.
- **Quanto esperar:** a view se atualiza em cerca de 1 segundo depois de uma mudança em disco. Conte até três antes de dar o passo por errado.
- **O que é "ver o canal":** View, Output, e escolha `Ticketree` na lista do canto.

## Passos

### Parte 1: Restricted Mode (`~/ticketree-restricted`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Abra `~/ticketree-restricted/workspace`. Na pergunta de confiança, escolha a opção de **não** confiar nos autores da pasta. | A janela abre em Restricted Mode: `Restricted Mode` na status bar, em baixo à esquerda. **Anote:** se a pergunta não saiu e a janela abriu confiável, a pasta está dentro de uma pasta confiável; refaça com outro caminho. |
| 2 | Olhe a activity bar. | O ícone do Ticketree está lá, sem número em cima, como numa pasta confiável. |
| 3 | Clique no ícone do Ticketree. Olhe as três views, `Where am I`, `Stories` e `Reference`, e o título da view `Stories`. Clique nas setas `sync` do título e feche o aviso pelo X, sem clicar no botão dele. | Nas três, sem nenhuma linha, o texto `Ticketree is off in Restricted Mode.` e, na linha de baixo, o botão `Manage Workspace Trust`. Nenhum texto ao lado do nome de uma view. No título da view `Stories`, só o botão `sync`, sem o `+`. O clique nele mostra o aviso azul `Ticketree is off in Restricted Mode.`, com o botão `Manage Workspace Trust`, e nenhum erro de comando não encontrado. Esse aviso só sai do clique: fechado ele, o passo 4 vale como está. |
| 4 | Olhe a status bar e espere cinco segundos. | Nenhum item do Ticketree, e nenhum aviso do Ticketree no canto de baixo à direita. |
| 5 | No Explorer, abra `.vscode/settings.json` (só leia, não digite). | Só a chave `ticketree.referenceRepos`, com os seis repos. Nem `workbench.editor.customLabels.patterns` nem `files.readonlyInclude`. Feche a aba. |
| 6 | Clique no botão `Manage Workspace Trust`, em qualquer das três views. | Abre a tela de confiança do VS Code (`Workspace Trust`), numa aba do editor. |
| 7 | Na tela, confie na pasta (`Trust`). Se o VS Code perguntar de uma pasta-mãe ou do pai, escolha só esta pasta. Não recarregue a janela. | A status bar perde o `Restricted Mode`. A janela não recarrega: a aba da tela de confiança e o terminal, se aberto, continuam onde estavam. |
| 8 | Olhe as três views, sem clicar em nada. | O texto de Restricted Mode e o botão sumiram. `Stories` tem `100 Late fees on invoices`, `200 Invoice list filters`, `300 Export invoices to CSV` e `Other folders` com `(3)`; `Reference` tem os seis repos; `Where am I` mostra `Open a file from a repo to see its copies.`. |
| 9 | Abra `.vscode/settings.json` de novo. | As três chaves: `ticketree.referenceRepos`, `workbench.editor.customLabels.patterns` e `files.readonlyInclude`. A aba sem a marca de alteração não salva. |
| 10 | Abra a tela de Extensions (`Ctrl+Shift+X`), clique em Ticketree e procure, na página dela, o que fala de Restricted Mode. | A frase `Ticketree runs git in the repos of this workspace and writes workspace settings.` **Anote:** em que parte da página ela aparece. |

### Parte 2: a primeira abertura com `editor.formatOnSave` ligado (`~/ticketree-format`)

| # | Faça | Deve aparecer |
|---|---|---|
| 11 | Ligue `editor.formatOnSave` nas configurações do usuário (`Format On Save` marcado). Abra `~/ticketree-format/workspace` e confie na pasta quando perguntar. Espere dez segundos sem clicar em nada. | A janela abre confiável. Nenhum aviso `Could not save the tab labels.`, `Could not save the Reference locks.` nem `Could not save the workspace settings.`. |
| 12 | Olhe as abas do editor. | Nenhuma aba `settings.json` apareceu sozinha. Nenhuma aba com a marca de alteração não salva. |
| 13 | Veja o canal `Ticketree`. | Sem nenhuma linha de erro: nada com `unsaved changes` nem `Could not`. |
| 14 | Abra `.vscode/settings.json`. | As três chaves: `ticketree.referenceRepos`, `workbench.editor.customLabels.patterns` e `files.readonlyInclude`. A aba sem a marca de alteração não salva. |
| 15 | Abra qualquer arquivo de um worktree, por exemplo `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`. | A aba com o rótulo `late-fee.ts · 101`, o que prova que a gravação dos rótulos chegou ao VS Code. |

### Parte 3: arquivo de configurações com alteração não salva (`~/ticketree-unsaved`)

| # | Faça | Deve aparecer |
|---|---|---|
| 16 | Abra `~/ticketree-unsaved/workspace`, confie na pasta, espere dez segundos e abra `.vscode/settings.json`. Clique no fim do arquivo, depois da última chave `}`, e aperte Enter. **Não salve.** | A aba `settings.json` com a marca de alteração não salva (o ponto no lugar do `x`). |
| 17 | No terminal: `git -C docs-site worktree add -b ACME-301-export ../z-tickets/ACME-300/ACME-301/docs-site`. Olhe a view `Stories`, a Story `300`. | Em cerca de 1 segundo, a Sub-task `301` com a descrição do worktree. E um aviso só, no canto de baixo à direita: `Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.`, com o botão `Show output`. |
| 18 | Clique em `Show output`. | O canal `Ticketree` abre com uma linha só: o caminho absoluto do `.vscode/settings.json`, e `: unsaved changes`. |
| 19 | No terminal: `mkdir z-tickets/ACME-300/ACME-302`. Espere três segundos. | A linha `302` aparece na Story `300`. **Nenhum aviso novo** e nenhuma linha nova no canal `Ticketree`. |
| 20 | Volte à aba `settings.json` e salve (`Ctrl+S`). Espere três segundos. | A marca de alteração não salva some e **fica** sumida. Sem aviso novo. O arquivo ganha, em `workbench.editor.customLabels.patterns`, uma entrada nova que termina em `ACME-300/ACME-301/docs-site/**`, com o rótulo `${filename}.${extname} · 301`. A extensão gravou sozinha, sem nova leitura da árvore. |
| 21 | Veja o canal `Ticketree`. | Continua com a linha do passo 18 e nada além dela. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/07-restricted-mode-and-settings-save.md` e de `docs/reference/manual-checks.md`:

- **O ícone, o texto e o botão nas três views em Restricted Mode** (passos 2 e 3): que `viewsWelcome` com `!isWorkspaceTrusted` valha numa extensão com `capabilities.untrustedWorkspaces` `limited`. Se não aparecerem, o plano B é `TreeView.message` posto pela extensão, sem botão, num ticket de correção (`docs/reference/manual-checks.md`).
- **O botão `Manage Workspace Trust`** (passo 6): o id `workbench.trust.manage` abrindo a tela de confiança.
- **As views enchendo sem recarregar** (passos 7 e 8): a ativação por `onStartupFinished` e o evento de confiança concedida, numa janela de verdade.
- **A frase da `description` na tela de Extensions** (passo 10).
- **A primeira abertura com `editor.formatOnSave`** (passos 11 a 15): se o arquivo de configurações ainda fica com alteração não salva no VS Code do dono. O teste que roda dentro do VS Code, na verificação do GitHub, faz o mesmo com o formatador padrão; a causa de 2026-11-30 continua sendo pendência conhecida.
- **O aviso uma vez, e a gravação ao salvar** (passos 17 a 21): `workspace.textDocuments`, `isDirty` e `onDidSaveTextDocument` num VS Code de verdade.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, e uma captura da tela. Cole a saída do canal `Ticketree` (View, Output). Nos passos 1 a 10, anote também se a status bar mostrava `Restricted Mode`. Nos passos 11 a 21, anote o formatador de JSON que você usa e cole o `.vscode/settings.json` como ficou.
