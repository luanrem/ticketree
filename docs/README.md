# Índice dos documentos

Uma linha por documento: caminho, o que é e o estado.
Estados: rascunho, em grill, com spec, em implementação, entregue.
Só o que está em "Features" entra na fila. "Backlog" não entra.

## Features

- `docs/features/01-stories-tree.md`: ver as Stories e as Sub-tasks na sidebar, com o repo e a branch de cada uma. Estado: entregue.
- `docs/features/02-file-identity.md`: saber de quem é o arquivo aberto, pelo rótulo da aba, pela cor com sigla e pela status bar. Estado: entregue.
- `docs/features/03-reference.md`: ver a Reference de cada repo, com cadeado no editor e alerta quando ela sai da default ou ganha alteração. Estado: entregue.
- `docs/features/04-worktree-status.md`: os indicadores de cada worktree (`↓`, `⇣`, `↑`, `●`, `local only`, `shallow`) na linha e na status bar, sem usar a rede. Estado: entregue.
- `docs/features/05-changed-files.md`: os arquivos alterados sob a Sub-task, com o diff a um clique. Estado: entregue.
- `docs/features/06-where-am-i.md`: a view que lista todas as cópias do arquivo ativo e deixa abrir ou comparar com a Reference. Estado: entregue.
- `docs/features/07-restricted-mode-and-settings-save.md`: corrigir dois defeitos que o dono achou ao validar: a extensão some sem explicar em Restricted Mode, e o aviso de gravação que se repete quando o arquivo de configurações do workspace tem alteração não salva. Estado: entregue.
- `docs/features/08-git-letter-in-worktrees.md`: corrigir um defeito que o dono achou ao validar: a letra do Git (`M`, `A`, `D`) não aparece nos arquivos de um worktree, porque o Git do VS Code não abre o repositório dele. Estado: entregue.
- `docs/features/09-sync.md`: o Sync nos três alcances: busca em fila, avanço da Reference e recálculo dos estados. Estado: entregue.
- `docs/features/10-background-refresh.md`: a busca periódica e o "fetched N min ago" na status bar. Estado: entregue.
- `docs/features/11-conflict-preview.md`: a prévia de conflito na linha, antes de qualquer Update. Estado: entregue.
- `docs/features/12-pull.md`: o Pull, que avança a branch até o próprio remoto por fast-forward. Estado: entregue.
- `docs/features/13-sync-and-pull-corrections.md`: corrigir o que a auditoria de 2026-12-08 achou nas features 08 a 12: o Pull que não recusa com `merge.autoStash` ligado, o avanço da Reference sem as guardas da busca, o teste que falha no Mac e os documentos que não batem com o código. Estado: entregue.
- `docs/features/14-story-links-and-notes.md`: os links do Jira e do doc e as notas, dentro da Story. Estado: entregue.
- `docs/features/15-plan-progress.md`: o progresso do plano de cada Sub-task e o próximo arquivo liberado. Estado: entregue.
- `docs/features/16-pr-status.md`: o PR de cada Sub-task, com estado e CI. Estado: entregue.
- `docs/features/17-unshallow.md`: completar um clone raso e liberar o que ele desabilita. Estado: entregue.
- `docs/features/18-add-story.md`: adicionar uma Story pela chave. Estado: entregue.
- `docs/features/19-add-existing-subtask.md`: registrar uma Sub-task pela chave ou pela URL de um PR. Estado: entregue.
- `docs/features/20-start-subtask.md`: o Start, que cria o worktree numa branch nova ou existente. Estado: entregue.
- `docs/features/21-install-and-hooks.md`: instalar as dependências do worktree e avisar de hooks de commit ausentes. Estado: entregue.
- `docs/features/22-extra-repo.md`: um segundo repo na mesma Sub-task. Estado: entregue.
- `docs/features/23-first-run.md`: o primeiro uso: achar a Stories folder, sugerir a lista de Reference e detectar o CLI. Estado: entregue.
- `docs/features/24-validation-run-corrections.md`: corrigir o que a rodada dos roteiros 04, 05, 11 e 20 de 2026-12-16 achou: o rótulo da Sub-task que não troca de cor entre Atenção e Erro, a busca da abertura que não rodou no exemplo recém-montado, e quatro trechos de roteiro que pedem o que o produto não promete. Estado: entregue.
- `docs/features/25-update.md`: o Update de uma Sub-task com a default, com Abort, Finish e Undo. Estado: entregue.
- `docs/features/26-update-picker.md`: o "Update…" da Story, que deixa escolher quais worktrees atualizar. Estado: entregue.
- `docs/features/27-commit.md`: comitar o que está staged com a mensagem sugerida, ou copiar o comando. Estado: entregue.
- `docs/features/28-push-and-create-pr.md`: o Push, com aviso de versão alpha, e a criação do PR. Estado: entregue.
- `docs/features/29-remove-worktree.md`: remover o worktree de uma Sub-task e fechar uma Story. Estado: rascunho.
- `docs/features/30-move-under-story.md`: levar uma pasta de "Other folders" para dentro de uma Story. Estado: rascunho.
- `docs/features/31-adopt-reference.md`: o Adopt, que transforma uma Reference fora da default em worktree. Estado: rascunho.
- `docs/features/32-search-filter.md`: o filtro opcional que restringe a busca a uma Story. Estado: rascunho.
- `docs/features/33-own-github-login.md`: a configuração que faz as chamadas da extensão usarem o login do usuário no GitHub. Estado: entregue.
- `docs/features/34-start-on-existing-branch.md`: registrar uma Sub-task pela branch, sem PR, e o Start numa branch que já existe no remoto e não tem a chave no nome, achados no primeiro uso num Codespace em 2026-12-16. Estado: em implementação.
- `docs/features/35-set-title.md`: o "Set title…", que dá à Story ou à Sub-task um título digitado, sem depender do issue file. Estado: rascunho.

## Backlog

Na ordem em que entrariam na fila. Ao promover um, ele ganha o próximo número e vai para `docs/features/`.

- `docs/backlog/sessions-open.md`: abrir um Claude na pasta certa, numa aba de terminal na coluna da direita.
- `docs/backlog/session-context.md`: o contexto que cada sessão recebe ao nascer.
- `docs/backlog/session-state.md`: o hook de sessão e os cinco estados na árvore.
- `docs/backlog/session-attention.md`: o aviso, o contador do ícone e o resumo das sessões na status bar.
- `docs/backlog/session-resume.md`: retomar uma sessão encerrada e renomear uma sessão.
- `docs/backlog/fence.md`: a cerca, que limita o que cada sessão edita pela pasta em que nasceu.
- `docs/backlog/shared-file-marker.md`: a marca "2 sessions" no arquivo que duas sessões tocaram.

## Fora da aplicação

Não entra na fila e não vira código da extensão. São prompts que o dono roda no Claude Code.

- `docs/prompts/fetch-issue.md`: o prompt que busca uma issue no rastreador e grava o issue file na pasta da Story ou da Sub-task.

## Referência

- `GLOSSARY.md`: os termos do domínio e o nome de cada um no código.
- `CODING_STANDARDS.md`: o que o lint e o TypeScript não barram.
- `DESIGN.md`: a direção visual, as cores, os componentes e como conferir.
- `CLAUDE.md`: onde fica cada coisa, os comandos e as regras do repositório.
- `docs/adr/`: as decisões difíceis de reverter, uma por arquivo.
- `docs/reference/git-commands.md`: os comandos de git, como um teste em sandbox confirmou.
- `docs/reference/vscode-api.md`: o que a API do VS Code permite e os limites que importam.
- `docs/reference/claude-code.md`: o que o Claude Code oferece para sessões, hooks e permissões.
- `docs/reference/file-formats.md`: os arquivos que a extensão lê e os que ela grava.
- `docs/reference/settings.md`: as configurações da extensão e seus valores padrão.
- `docs/reference/manual-checks.md`: o que só o dono do projeto consegue testar à mão.
- `docs/validation/README.md`: como o dono roda e valida cada feature entregue, na máquina dele, e os roteiros de cada uma.
