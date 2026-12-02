# 09: Sync

## O que é

Um clique busca as novidades do remoto, leva cada Reference para o ponto mais novo da default e refaz as contas de todos os worktrees. Você escolhe o alcance: todos os repos, os de uma Story ou o de uma Sub-task. Nada do que você ou uma sessão está editando muda.

## Como deve ser

- O Sync aparece em três lugares, com o mesmo ícone `sync` e um tooltip por alcance. No título da view `Stories`, "Sync all repos" busca todos os repos de Reference. Na linha `story`, "Sync this Story" busca os repos das Sub-tasks dela. Na linha `subtask`, "Sync this repo" busca o repo dela.
- Buscar um repo recalcula todos os worktrees daquele repo, mesmo os de outras Stories.
- As buscas vão para uma fila e rodam uma por vez. Nunca há duas buscas ao mesmo tempo, e um repo que já está na fila não entra de novo.
- Depois de buscar um repo, a Reference dele avança até a default do remoto, só por fast-forward, e só se estiver na default e sem alteração local. Reference em alerta não é tocada.
- Depois disso, os indicadores de cada worktree daquele repo são recalculados.
- Enquanto roda, a view mostra a barra de progresso nativa (C2) e o item Busca da status bar (C8) mostra `$(sync~spin) Syncing {i} of {n}`.
- Ao terminar, o resumo no cabeçalho da view `Reference` reflete o estado novo.
- Quando a busca de um repo falha, ele vira `no access`: uma linha `referenceAlert` com esse motivo, o erro do git no tooltip e o botão "Diagnose". As Sub-tasks daquele repo ganham o indicador `no access`. Os outros repos seguem normalmente, e o Sync não mostra aviso de erro por causa disso.
- Uma busca que dá certo depois limpa o `no access`.
- O Sync não pede confirmação, porque só muda o que ninguém edita.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] O título da view `Stories` tem o botão `sync` com o tooltip `Sync all repos`. A linha `story` tem `sync` "Sync this Story" como primeiro botão. A linha `subtask` com worktree tem `sync` "Sync this repo" como último botão. (teste da camada fina)
- [ ] "Sync all repos", com o sandbox padrão, busca cada um dos 6 repos exatamente uma vez, e em nenhum momento há duas buscas rodando. (teste do núcleo, com o port de git imitado)
- [ ] Dois pedidos de "Sync all repos" seguidos, sem esperar o primeiro acabar, resultam em 6 buscas, não em 12. (teste do núcleo)
- [ ] "Sync this Story" na Story 200 busca só `web-app` e `shared-types`. (teste do núcleo)
- [ ] "Sync this repo" na Sub-task `ACME-201` busca só `web-app` e recalcula todos os worktrees de `web-app`, inclusive um criado pelo teste para `ACME-102`. (teste do adaptador, com o sandbox)
- [ ] Depois que o teste acrescenta um commit à `main` do remoto de `billing-api` e roda o Sync, a Reference de `billing-api` está nesse commit e a descrição de `ACME-101` passa de `↓3 ●2` para `↓4 ●2`. (teste do adaptador, com o sandbox)
- [ ] Depois do Sync, os dois arquivos staged de `ACME-101` continuam staged, com o mesmo conteúdo, e a branch dela está no mesmo commit. (teste do adaptador, com o sandbox)
- [ ] Uma Reference em que o teste alterou um arquivo não avança: fica no mesmo commit e a alteração continua lá. (teste do adaptador, com o sandbox)
- [ ] A Reference de `admin-tools` continua na branch `ACME-104-audit-log`, no mesmo commit. (teste do adaptador, com o sandbox)
- [ ] A busca de `legacy-reports` falha, e os outros 5 repos terminam. Surge uma linha `referenceAlert` de rótulo `legacy-reports`, descrição `no access`, tooltip com a primeira linha do erro do git e o botão `question` "Diagnose". Nenhum aviso de erro é mostrado. (teste da camada fina, com o sandbox)
- [ ] Antes do primeiro Sync, o resumo da view `Reference` é `5 up to date, 1 need action`. Depois, é `4 up to date, 2 need action`. (teste da camada fina, com o sandbox)
- [ ] Durante um Sync de 6 repos, o item Busca mostra, em ordem, de `$(sync~spin) Syncing 1 of 6` a `$(sync~spin) Syncing 6 of 6`. (teste da camada fina)
- [ ] O Sync não abre nenhuma confirmação. (teste da camada fina)
- [ ] O simulador tem os cenários `sync-progress` e `sync-no-access`, e `pnpm shot` grava as imagens deles. (captura do simulador)

## Decisões já tomadas

- Sync, Pull e Update são três verbos, com nomes e ícones diferentes, porque o risco é diferente. O Sync é o único que não mexe em arquivo de ninguém.
- Uma busca por repo, em fila. No sandbox, seis buscas paralelas no mesmo repo falharam em cinco.
- O Sync na Sub-task busca o repo dela e recalcula todos os worktrees daquele repo, porque os worktrees dividem o mesmo clone (ADR 0001).
- A Reference só avança limpa e na default. Fora disso ela é um alerta, e alerta não se conserta sozinho.
- A extensão usa o token que o ambiente entrega. Onde ele não alcança, a linha mostra `no access` e o resto segue (ADR 0008).
- Não existe "update all": o Sync nunca faz merge em worktree (ADR 0007).
- Os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **A fila (núcleo):** recebe pedidos de alcance e um port de git, e garante uma busca por vez e nenhum repo repetido. Testada com um port imitado que registra o começo e o fim de cada busca.
- **Alcance para lista de repos (núcleo):** função pura, a partir do modelo das Stories. Testada por tabela.
- **Busca, avanço da Reference e falha (adaptador):** testados contra o sandbox, cujos remotos são pastas locais. O teste empurra commits para um remoto e confere o resultado. A falha de acesso é o repo `legacy-reports`, cujo remoto não existe.
- **Botões, progresso e alerta (camada fina):** testados com a imitação do `vscode`.
- **Não se testa:** a barra de progresso nativa, e o GitHub de verdade.
- **Só o dono testa à mão:** rodar o Sync no Codespace, com o token que ele entrega, e anotar quais repos ele alcança e quanto demora com todos os repos.

## Em aberto (para o grill)

1. **O que o "Diagnose" faz?** A conversa só deu o nome do botão. Recomendação: abre o canal de saída do Ticketree com o comando que falhou, o erro inteiro e qual conta o ambiente está usando, sem nunca mostrar o token.
2. **Reference na default, mas com commit local, não avança por fast-forward. O que a linha mostra?** O `DESIGN.md` só tem três motivos de alerta. Recomendação: um quarto motivo, `local commits`, sem botão de conserto.
3. **Fora do Sync, o que o item Busca mostra?** O texto de repouso (`fetched {n} min ago`) está no `10-background-refresh`. Recomendação: até ele existir, o item some quando o Sync termina.

## Fora do escopo

- A busca automática e o texto `fetched {n} min ago` (`10-background-refresh`).
- A prévia de conflito e o estado do PR, que se penduram neste recálculo (`11-conflict-preview`, `pr-status.md`).
- Pull e Update, que mexem em worktree.
- Trocar as chamadas da extensão para o login do usuário (`own-github-login.md`).
- Completar clone raso (`unshallow.md`).

## Depende de

- `01-stories-tree`: as linhas `story` e `subtask`.
- `03-reference`: a view `Reference`, o resumo dela e a linha `referenceAlert`.
- `04-worktree-status`: o recálculo dos indicadores.
