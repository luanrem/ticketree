# Validação: 04 worktree-status

Validado pelo dono: não

## Preparar

Use o jeito A ou o B de `docs/validation/README.md`. Em qualquer um, o workspace é o de exemplo (`.sandbox/workspace`), com a extensão carregada. As partes 1 a 5 e 7 só usam o exemplo. A parte 6 precisa de algo de fora dele: um Codespace com um clone raso de verdade.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`). Abra por Terminal, New Terminal. Nas partes 3 a 5 e 7 o terminal é o **integrado do VS Code**: é ele que o roteiro mede.
- **Temas:** a parte 2 pede os dois. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`): `Dark Modern` e `Light Modern`. Comece em `Dark Modern`.
- **O que o exemplo tem:** três worktrees. `ACME-101` (`billing-api`) está 3 commits atrás da `main` e tem 2 arquivos staged. `ACME-201` (`web-app`) está 5 commits atrás e tem 2 commits que o remoto não tem. `ACME-202` (`shared-types`) está em dia com a `main` e 4 commits atrás da própria branch no remoto. Os remotos ficam em `.sandbox/remotes`.
- **Refazer o exemplo:** as partes 3 a 5 e 7 mudam os repos do exemplo. Para voltar ao começo, use o jeito A com **Ticketree on a fresh sandbox**.
- **Quanto esperar:** a extensão relê um worktree depois de 1 segundo sem novo aviso dele. Os passos dizem "em cerca de 1 segundo"; conte até três antes de dar o passo por errado.
- **Largura da sidebar:** na largura em que ela abre, a descrição de uma linha pode aparecer cortada no fim, com `…`. Antes do primeiro passo, alargue a sidebar, arrastando a borda dela, até a descrição de `201 web-app` aparecer inteira: `↓5 · conflict in 2 files ↑2`. Os passos esperam o texto inteiro.
- **Arquivos:** abra com clique duplo no Explorer, para a aba não ser substituída pela próxima.

## Passos

### Parte 1: os três worktrees do exemplo (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e abra as Stories `100` e `200`. | `101 billing-api` com a descrição `↓3 ●2`; `102 web-app` com `no worktree`; `201 web-app` com `↓5 · conflict in 2 files ↑2` (a prévia de conflito, da feature 11, que o roteiro `11-conflict-preview.md` confere); `202 shared-types` com `⇣4 from remote`. O rótulo de `101` e o de `202` em amarelo (a cor de Atenção, porque estão atrás), o de `201` em vermelho (a cor de Erro, por causa do conflito); o de `102` sem cor. |
| 2 | Passe o mouse sobre `101 billing-api`. | O tooltip termina em duas linhas, nesta ordem: `3 commits behind main` e `2 files with local changes`. |
| 3 | Passe o mouse sobre `201 web-app`. | O tooltip tem, nesta ordem: `5 commits behind main, conflict in 2 files:`, os dois caminhos em conflito, um por linha, e `2 commits not pushed`. |
| 4 | Passe o mouse sobre `202 shared-types`. | O tooltip termina em `4 commits behind its remote branch`. |
| 5 | Abra `z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts`. Olhe a status bar, do lado esquerdo. | `101 · billing-api · ↓3 ●2`, com o círculo cheio, em azul (a cor da Story `100`). O tooltip do item continua só com a chave e o título. |
| 6 | Abra `z-tickets/ACME-200/ACME-201/web-app/src/invoices/filters.tsx`. | `201 · web-app · ↓5 · conflict in 2 files ↑2`, em roxo. |
| 7 | Abra `z-tickets/ACME-200/ACME-202/shared-types/src/filters.ts`. | `202 · shared-types · ⇣4 from remote`, em roxo. |
| 8 | Abra `billing-api/src/late-fee.ts`, o arquivo da Reference. | `REF · billing-api · main · read-only`, sem indicadores. |

### Parte 2: os dois temas

| # | Faça | Deve aparecer |
|---|---|---|
| 9 | Em `Dark Modern`, com a aba de `ACME-101` ativa (passo 5), olhe as linhas da view `Stories` e a status bar. | O amarelo de `101` e `202` e o vermelho de `201` legíveis sobre o fundo escuro, mais chamativo que o texto comum, e o texto `↓3 ●2` legível na descrição e na status bar. |
| 10 | Troque o tema para `Light Modern` e olhe a mesma tela. | O mesmo texto e a mesma ordem. O rótulo de `101` e o de `202` no amarelo de Atenção do tema claro e o de `201` no vermelho de Erro do tema claro, legíveis sobre o fundo claro; `102` sem cor. A status bar com `101 · billing-api · ↓3 ●2`, legível. |
| 11 | Volte para `Dark Modern`. | Tudo como no passo 9. |

### Parte 3: um arquivo muda dentro do worktree (tema `Dark Modern`)

Deixe a aba de `ACME-101` ativa e a view `Stories` visível. Estes passos não usam nenhum comando da extensão: a linha e a status bar se atualizam sozinhas.

| # | Faça | Deve aparecer |
|---|---|---|
| 12 | No terminal: `touch z-tickets/ACME-100/ACME-101/billing-api/nova.txt`. | Em cerca de 1 segundo, sem clicar em nada: a descrição de `101` passa de `↓3 ●2` para `↓3 ●3`, e a status bar para `101 · billing-api · ↓3 ●3`. |
| 13 | No editor, escreva uma linha em `late-fee.ts` e salve (`Ctrl+S`). | A descrição continua `↓3 ●3`: o arquivo já estava contado, e um arquivo conta uma vez só. A árvore não pisca nem se reorganiza. |
| 14 | No terminal: `mkdir z-tickets/ACME-100/ACME-101/billing-api/docs-novos` e `touch z-tickets/ACME-100/ACME-101/billing-api/docs-novos/a.md z-tickets/ACME-100/ACME-101/billing-api/docs-novos/b.md z-tickets/ACME-100/ACME-101/billing-api/docs-novos/c.md`. | Em cerca de 1 segundo: `↓3 ●6`. Cada um dos três arquivos da pasta nova conta; a pasta não conta como um. |
| 15 | No terminal: `rm -r z-tickets/ACME-100/ACME-101/billing-api/docs-novos z-tickets/ACME-100/ACME-101/billing-api/nova.txt`. Depois desfaça a linha de `late-fee.ts` no editor (`Ctrl+Z`) e salve. | Em cerca de 1 segundo: `↓3 ●2`, na linha e na status bar. As linhas de `201` e `202` não mudaram. |

### Parte 4: um commit feito no terminal (tema `Dark Modern`)

Os dois arquivos staged de `ACME-101` são o `late-fee.ts` e o `late-fee.test.ts`.

| # | Faça | Deve aparecer |
|---|---|---|
| 16 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api commit -m "Note the late fee"` (se o git pedir quem é você, acrescente `-c user.name=Ana -c user.email=ana@example.com` logo depois de `git`). | Em cerca de 1 segundo, sem clicar em nada: a descrição de `101` vira `↓3 · no conflicts ↑1`: o `●2` sumiu e entrou o `↑1`, e, com o worktree limpo, a prévia de conflito. A status bar vira `101 · billing-api · ↓3 · no conflicts ↑1`. |
| 17 | Passe o mouse sobre `101 billing-api`. | O tooltip tem `3 commits behind main, no conflicts expected` e `1 commit not pushed`, no singular. |
| 18 | No terminal, compare com o git: `git -C z-tickets/ACME-100/ACME-101/billing-api rev-list --left-right --count origin/main...HEAD` e, em seguida, `git -C z-tickets/ACME-100/ACME-101/billing-api rev-list --count HEAD --not --remotes=origin`. | O primeiro número da primeira resposta é `3`, e a segunda resposta é `1`: os números da linha. |
| 19 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api reset --soft HEAD~1`. | Em cerca de 1 segundo: `↓3 ●2` de novo. |

Se o passo 16 não mudou nada em 3 segundos, troque de janela (clique em outro aplicativo e volte): a linha muda ao voltar o foco. **Anote que o aviso não veio sozinho:** é a pendência do vigia dentro de `.git`.

### Parte 5: uma busca feita no terminal (tema `Dark Modern`)

Uma busca grava as refs do clone, que o worktree compartilha. A linha de `ACME-101` tem de mudar sem nenhum arquivo do worktree mudar.

| # | Faça | Deve aparecer |
|---|---|---|
| 20 | Faça o remoto ter mais um commit. No terminal: `git clone ../remotes/billing-api.git /tmp/outro-billing-api`, depois `git -C /tmp/outro-billing-api -c user.name=Ana -c user.email=ana@example.com commit --allow-empty -m "More on the remote"` e `git -C /tmp/outro-billing-api push origin HEAD:main`. | Nada muda na tela: a Reference ainda não buscou, e o roteiro nunca fala com o remoto sozinho. `101` continua `↓3 ●2`. |
| 21 | No terminal: `git -C billing-api fetch`. | Em cerca de 1 segundo, sem clicar em nada: a descrição de `101` passa para `↓4 ●2`, e a status bar para `101 · billing-api · ↓4 ●2`. O tooltip termina em `4 commits behind main` e `2 files with local changes`. |
| 22 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api rev-list --left-right --count origin/main...HEAD`. | O primeiro número é `4`. |
| 23 | No terminal: `rm -rf /tmp/outro-billing-api`. Para voltar ao exemplo de antes, refaça o sandbox (jeito A, **Ticketree on a fresh sandbox**). | Nada na tela. |

### Parte 6: clone raso de verdade e os números contra o terminal (Codespace)

Precisa de um Codespace com a extensão instalada pelo jeito B, e de um repo seu clonado com `--depth=1`. Use os nomes que quiser; os comandos abaixo chamam o clone de `<raso>`, a branch de `<branch>` e a default de `<default>`. O workspace precisa de uma Stories folder com uma Sub-task que aponte para esse repo.

| # | Faça | Deve aparecer |
|---|---|---|
| 24 | No terminal: `git clone --depth=1 <url-do-repo> <raso>`. Depois crie o worktree da Sub-task dentro da pasta dela: `git -C <raso> worktree add --no-track -b <branch> <caminho-absoluto-da-pasta-da-sub-task>/<raso> origin/<default>` (o caminho é relativo a `<raso>`, por isso o absoluto). | A linha da Sub-task com a descrição `shallow`. O rótulo em amarelo de Atenção. Nenhum `↓`, `⇣`, `↑` nem `local only`, mesmo a branch nunca tendo sido enviada. |
| 25 | Passe o mouse sobre a linha. | Uma linha de tooltip, `Shallow clone: behind counts unavailable`. |
| 26 | No terminal, crie um arquivo no worktree: `touch <pasta-da-sub-task>/<raso>/nova.txt`. | Em cerca de 1 segundo: `●1 shallow`. |
| 27 | Num worktree de um clone **completo** do mesmo Codespace (um repo que tenha atraso, ou comitado e não enviado, ou arquivo alterado), rode no terminal `git rev-list --left-right --count origin/<default>...HEAD`, `git rev-list --count HEAD..origin/<branch>`, `git rev-list --count HEAD --not --remotes=origin` e `git status --porcelain --untracked-files=all`, e compare. | Na linha: `↓` é o primeiro número do primeiro comando; `⇣` é o do segundo (quando a branch existe no remoto); `↑` é o do terceiro; `●` é o número de linhas do quarto. |

### Parte 7: a leitura não atrapalha o git (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 28 | No terminal, num laço de commits seguidos no worktree de `ACME-201`, enquanto a view `Stories` está visível: `cd z-tickets/ACME-200/ACME-201/web-app`, depois `for i in $(seq 1 40); do echo $i > tick-$i.txt; git add tick-$i.txt; git -c user.name=Ana -c user.email=ana@example.com commit -q -m "tick $i" || break; done`. | O laço termina sem nenhum erro `Unable to create '…/index.lock': File exists` nem `fatal:`. Em cerca de 1 segundo depois do último commit, a descrição de `201` é `↓5 · conflict in 2 files ↑42`. Para desfazer: `git reset --hard HEAD~40`, e a descrição volta a `↓5 · conflict in 2 files ↑2`. |
| 29 | Se tiver uma sessão do Claude Code aberta no worktree de `ACME-201`, peça a ela que crie cinco arquivos e comite cada um, e faça o passo 28 de novo na outra janela do terminal, ao mesmo tempo. | Nenhum dos dois recebe um erro de `index.lock`, e a descrição de `201` acompanha os commits dos dois. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Só o dono testa à mão" de `docs/features/04-worktree-status.md`, da spec e das pendências de `docs/reference/manual-checks.md`:

- **O aviso de dentro de `.git` e de fora do workspace** (passos 16 a 23): se um commit e uma busca feitos no terminal integrado chegam à linha em cerca de 1 segundo, ou só quando a janela volta a ter foco. Os testes provam o que a extensão faz com o aviso; que o VS Code de verdade o dê, para uma pasta que pode estar fora do workspace e para uma pasta de nome `.git`, não está confirmado.
- **O arquivo que muda dentro do worktree** (passos 12 a 15): o aviso do vigia de arquivos e a espera de 1 segundo, num VS Code de verdade.
- **Os números contra o terminal, em clones de verdade** (passos 1 a 4, 18, 22 e 24 a 27): inclusive o clone raso, que o teste só monta no sandbox.
- **A leitura não atrapalha o git** (passos 28 e 29): que a leitura não tome a trava do índice quando uma sessão do Claude trabalha no mesmo worktree.
- **O rótulo em amarelo de Atenção, o vermelho de Erro de `201` e o item Arquivo, nos dois temas** (passos 9 a 11): a captura do simulador usa as cores do `DESIGN.md`, não as do VS Code; só aqui se vê se o amarelo de `list.warningForeground` do tema fica legível.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Nos passos de contagem (1 a 4, 12 a 22 e 24 a 27), cole também a saída de `git status --short --branch` e das contas de `git rev-list` do worktree. Nos passos 16 a 23, anote se a linha mudou sozinha ou só quando a janela voltou a ter foco. No passo 28, cole a mensagem de erro inteira e a saída do canal `Ticketree` (View, Output).
