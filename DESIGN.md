# Design

A direção visual do Ticketree. Quem implementa tela segue este arquivo; quem revisa confere contra ele. Valor que não está aqui não vai para a tela: primeiro entra aqui, depois no código.

Os termos estão no `GLOSSARY.md`. Os exemplos usam os dados de `fixtures/`: a Story `ACME-100` com as Sub-tasks `ACME-101` (repo `billing-api`) e `ACME-102` (repo `web-app`).

## Direção

1. **O Ticketree parece VS Code.** Não há tela própria (ADR 0002). Tudo é peça nativa: árvore lateral, abas do editor, status bar, terminal, seletor rápido e avisos. O que é nosso são os textos, a ordem das linhas, a escolha dos ícones, quatro cores de Story e quatro glifos de estado.
2. **O silêncio é o estado bom.** Uma linha em dia não tem marca nenhuma. Só aparece o que pede atenção ou diferencia uma cópia da outra.
3. **Todo arquivo diz de quem é, por três sinais.** Texto na aba, cor com sigla, e a status bar. Se um falhar, os outros seguram. Cor nunca é o único sinal de nada.
4. **Vermelho, âmbar e verde têm dono.** Significam erro, atenção e certo. Nenhuma Story usa essas cores.
5. **Interface em inglês.** Estados em minúsculas (`your turn`, `no worktree`). Botões e comandos com a primeira letra maiúscula (`Add existing Sub-task…`). Reticências (`…`, U+2026) só em comando que abre uma pergunta antes de agir, e em texto de algo em andamento (`installing…`).
6. **A árvore nativa não pinta pedaços de texto.** Onde o desenho original tinha um trecho colorido, vale esta tradução: a identidade (cor da Story) vai no ícone da linha; a gravidade (atenção ou erro) pinta o rótulo inteiro da linha, por decoração; o detalhe vai em texto simples na descrição.
7. **Botão de linha é ícone com tooltip.** O desenho original tinha botões com texto ("Start", "View"). Na árvore nativa cada um vira um ícone, e o texto vira o tooltip.

### O que não veio do desenho original

O desenho original era uma tela simulada em HTML. Ao traduzir para as peças nativas, estes pontos foram definidos aqui. O autor aceitou a lista em 2026-11-27 e pode pedir para trocar qualquer um depois de ver na tela. Se algum mudar, muda neste arquivo primeiro.

- Os ícones de cada linha e de cada botão (tabela C4), e as regras dos itens 6 e 7 acima.
- A quarta cor de Story (rosa) e os valores do tema claro.
- A cor da Story no item Arquivo da status bar inteiro, e não só numa bolinha.
- Os tooltips por extenso (C5), os textos de algo em andamento (C3), os de view vazia (C10), os de confirmação (C13) e os motivos de alerta da Reference além dos três do desenho.
- Os itens do menu de contexto (C14).
- O nome da state folder, `.ticketree`. O desenho a chamava de `.tickets`, de quando a extensão se chamava Tickets.

## Cores

### Próprias

Declaradas uma vez, em `contributes.colors` do `package.json`. O simulador lê os valores dali. Não repita os valores em outro lugar.

| Nome | Id (ThemeColor) | Variável CSS | Tema escuro | Tema claro | Onde usa |
|---|---|---|---|---|---|
| Story azul | `ticketree.storyBlue` | `--vscode-ticketree-storyBlue` | `#5AA2FF` | `#1F6FD6` | Ícone da Story e das Sub-tasks dela, aba, sigla, item da status bar, ícone do terminal |
| Story roxa | `ticketree.storyPurple` | `--vscode-ticketree-storyPurple` | `#B691FF` | `#7A4FD0` | Idem |
| Story verde-água | `ticketree.storyTeal` | `--vscode-ticketree-storyTeal` | `#45CFC0` | `#0B7F74` | Idem |
| Story rosa | `ticketree.storyPink` | `--vscode-ticketree-storyPink` | `#F58AC6` | `#B8347F` | Idem |

Alto contraste escuro usa o valor do tema escuro; alto contraste claro, o do tema claro. A cor é atribuída na ordem da tabela, à primeira Story sem cor, e fica gravada. A quinta Story recomeça do azul.

A descrição de cada cor, que o VS Code mostra na tela de configurações, é `Story blue`, `Story purple`, `Story teal` e `Story pink`.

### Do tema (não são nossas)

| Papel | Id (ThemeColor) | Variável CSS | Onde usa |
|---|---|---|---|
| Atenção | `list.warningForeground` | `--vscode-list-warningForeground` | Rótulo de linha atrasada, sino de sessão |
| Erro | `list.errorForeground` | `--vscode-list-errorForeground` | Rótulo e ícone de linha com conflito, sem acesso, ou Reference fora do lugar; ícone da linha `pr` sem acesso e do PR fechado |
| Certo | `testing.iconPassed` | `--vscode-testing-iconPassed` | Check de "your turn", PR aberto |
| Trabalhando | `charts.blue` | `--vscode-charts-blue` | Ícone de sessão "working" |
| Mesclado | `charts.purple` | `--vscode-charts-purple` | PR mesclado |
| Apagado | `disabledForeground` | `--vscode-disabledForeground` | Sub-task sem worktree, sessão "ended", linha `pr` sem PR |
| Descrição | `descriptionForeground` | `--vscode-descriptionForeground` | A descrição de toda linha (é o padrão do VS Code) |

### Do simulador

O simulador imita os temas Dark Modern e Light Modern. As variáveis `--vscode-*` que ele define ficam todas em `sim/theme.css`, um bloco por tema. Os valores foram copiados de memória desses temas: servem para a captura ficar legível, não como prova de cor no VS Code.

## Letra

- No VS Code, a letra é a da interface dele. Não declaramos fonte.
- No simulador: `-apple-system, "Segoe UI", system-ui, sans-serif`, 13 px, altura de linha 22 px. Terminal e nomes de branch: `ui-monospace, Menlo, Consolas, monospace`, 12 px.
- Separador entre pedaços de um mesmo texto: espaço, ponto médio (`·`, U+00B7), espaço.
- Glifos de estado: `↓` (U+2193), `⇣` (U+21E3), `↑` (U+2191), `●` (U+25CF), colados ao número: `↓3`.
- Números nunca levam zero à esquerda, exceto a sigla (`07`) e o número do plano (`next 01`).
- Singular e plural por extenso: `1 file`, `2 files`; `1 commit`, `2 commits`; `1 needs action`, `2 need action`; `1 session idle`, `2 sessions idle`.

## Espaço e forma

No VS Code, as medidas são dele. A tabela vale para o simulador, que as imita. Ficam em variáveis no topo de `sim/workbench.css`.

| Medida | Variável | Valor |
|---|---|---|
| Tela capturada | `--sim-width`, `--sim-height` | 1280 × 800 px |
| Largura da activity bar | `--sim-activity-width` | 48 px |
| Largura da sidebar | `--sim-sidebar-width` | 340 px |
| Largura da coluna do Claude | `--sim-claude-width` | 300 px |
| Altura de linha da árvore | `--sim-row-height` | 22 px |
| Recuo por nível | `--sim-indent` | 16 px |
| Seta de abrir e fechar | `--sim-twistie` | 16 px |
| Ícone da linha | `--sim-icon`, `--sim-icon-gap` | 16 px, 6 px de respiro à direita |
| Cabeçalho de view | `--sim-header-height` | 22 px, letra de 11 px, negrito, maiúsculas |
| Aba do editor | `--sim-tab-height` | 35 px, 10 px de respiro lateral |
| Status bar | `--sim-status-height` | 22 px, letra de 12 px |
| Botão de linha | `--sim-action` | 22 × 22 px, ícone de 16 px |
| Raio de canto | `--sim-radius`, `--sim-radius-large` | 2 px (botões), 4 px (avisos e seletor) |

## Estrutura de cada tela

### A janela

```
+----+----------------------+------------------------------+----------------+
| AB | SIDEBAR              | EDITOR                       | CLAUDE COLUMN  |
|    |  WHERE AM I          |  [abas]                      |  [abas de      |
|    |  STORIES             |                              |   terminal]    |
|    |  REFERENCE           |                              |                |
+----+----------------------+------------------------------+----------------+
| STATUS BAR: [arquivo] [sessões]                          [fetched … ago]  |
+---------------------------------------------------------------------------+
```

A sidebar é o contêiner `Ticketree` na activity bar (`AB`), com três views nesta ordem: `Where am I`, `Stories`, `Reference`. A coluna do Claude só existe depois da primeira sessão.

### A sidebar

`▾` e `▸` são a seta de abrir e fechar. `[ ]` é botão que aparece na linha com o mouse em cima ou com a linha selecionada. Os números são ilustrativos.

```
WHERE AM I  2 copies
  ▾ src/late-fee.ts  in billing-api
      ● 101  this tab · differs from REF             [Open] [Compare]
      🔒 REF  main · up to date
STORIES                                                  [Add] [Sync]
  ▾ ● 100 Late fees on invoices       1 needs permission
      ▾ ▣ Sessions (3)                                [New session]
            ◌ 101 · implement   working · 4 min
            ✓ 101 · review      your turn                    [View]
            🔔 grill            needs permission             [View]
        ↗ Jira   ACME-100
        ↗ Doc    Late fees design
      ▸ ▤ Notes  spec.md · 2 more
      ▾ ▣ 101 billing-api   ↓3 ●2             [Update] [Commit] …
            ⎇ ACME-101-late-fee
            ⇄ PR #220   open · CI passing                    [Open]
            ☰ Plan   0 of 4 done · next 01
            src/late-fee.test.ts                A
            src/late-fee.ts        2 sessions   M
      ▸ ▣ 102 web-app   no worktree                         [Start]
  ▸ ● 200 Invoice list filters        1 session idle
  ▸ ● 300 Export invoices to CSV
  ▸ ▢ Other folders (3)
REFERENCE  4 up to date, 2 need action
    ⚠ admin-tools     on a Sub-task branch                  [Adopt]
    ⚠ legacy-reports  no access                          [Diagnose]
  ▸ 🔒 up to date (4)
```

### As abas e a status bar

```
[ 🔒 late-fee.ts · REF/billing-api ] [ late-fee.ts · 101  01 ] [ filters.tsx · 201  01 ]
                                      ^ cor da Story 100         ^ cor da Story 200

● 101 · billing-api · ↓3 ●2    ▣ Sessions: 1 working · 1 needs permission · 1 your turn        fetched 4 min ago
```

### A coluna do Claude

Uma aba de terminal por sessão, com o ícone na cor da Story. Arrastar uma aba divide a coluna; isso é do VS Code.

```
[ ▣ 101 · 1 ] [ ▣ 100 · 1 ]
…/ACME-100/ACME-101 $ claude
>
```

### O seletor de "Update…"

```
Update 200 with the default branch
Pick worktrees · 1 not available (local changes)
[x] 202 shared-types   ↓2 · no conflicts
[ ] 201 web-app        ↓5 · conflict in 2 files
```

### O aviso

```
101 · implement: your turn. 2 files staged in billing-api.
                                   [View session] [View changes]
```

### A confirmação

```
Update 101 with main?
Merges 3 commits from origin/main into ACME-101-late-fee.
No conflicts expected.
                                            [Cancel] [Update]
```

## Componentes

Cada componente tem um nome, que os documentos de feature citam. "Peça" é a parte da API do VS Code que o desenha. Os estados que não se aplicam a um componente estão escritos como "não tem".

### C1. Ícone na activity bar

- **Peça:** contêiner de views, com `TreeView.badge`.
- **Normal:** o desenho `media/ticketree.svg`, de uma cor só, na cor que o tema der.
- **Com contador:** um número, que conta só o que precisa de você: Reference em alerta (C4, `referenceAlert`) e sessão em `needs permission`. Estar atrás não conta. Tooltip: `1 needs action`, `{n} need action`.
- **Vazio:** sem contador quando o número é zero. **Foco, erro, carregando:** não tem.

### C2. Cabeçalho de view

- **Peça:** `contributes.views`, `TreeView.description`, menu `view/title`.
- **Normal:** o nome da view em maiúsculas (o VS Code faz).
- **Resumo ao lado do nome:** em `Reference`, `{n} up to date, {m} need action` (com um só, `1 needs action`); com todas em dia, só `{n} up to date`; com nenhuma em dia, só `{m} need action` (ou `1 needs action`); com a lista vazia, sem texto. Em `Stories`, vazio; com o filtro de busca ligado, `search: {shortKey}`. Em `Where am I`, o número de linhas de cópia, a `REF` inclusive: `{n} copies`, e com uma só, `1 copy`; com a view vazia, sem texto.
- **Botões do título:** ícone com tooltip, sempre visíveis. Em `Stories`: `add` ("Add a Story…") e `sync` ("Sync all repos"), nessa ordem. O `add` só aparece com o workspace confiável (`isWorkspaceTrusted`): no Restricted Mode, nem ele nem o comando dele na paleta aparecem. O `add` abre a caixa do "Add a Story…" (C12).
- **Carregando:** a barra de progresso nativa nas views `Stories` e `Reference`, durante um Sync que você pediu, a partir do pedido; a busca automática sozinha não mostra a barra. Numa rodada que começou por um clique, a barra aparece quando a rodada começa; numa rodada que começou pelo relógio, ela aparece no primeiro pedido de Sync que você faz nela, qualquer alcance ou o clique no item Busca. Nos dois casos some quando a rodada termina (C8 diz o que é uma rodada). Um pedido de Sync que não busca nenhum repo não é pedido de Sync e não mostra a barra, dentro ou fora de uma rodada: o "Sync this Story" na Story `ACME-300`, que não tem worktree, não muda nada nas views. A barra não espera as perguntas ao `gh` que o Sync faz pelo PR de cada worktree dos repos que buscou (C4, `pr`): ela e o item Busca terminam com as buscas, e as linhas `pr` mudam quando as respostas chegam. A busca automática não relê os PRs. O Unshallow (C4, botão `cloud-download` da `referenceRepo`) não mostra a barra, nem esperando na fila do Sync nem rodando: só a linha diz que ele roda; numa rodada, a barra termina com as buscas dela, mesmo com um Unshallow ainda esperando. A view `Where am I` não tem. **Erro, vazio, foco:** não tem.

### C3. Linha da árvore

- **Peça:** `TreeItem`.
- **Anatomia, da esquerda para a direita:** seta (se tem filhos), ícone, rótulo, descrição (mais apagada), botões da linha, sigla de decoração (se houver).
- **Normal:** como descrito na tabela C4.
- **Botão de linha na paleta de comandos:** o comando de um botão de linha precisa saber a linha em que foi clicado, então fica fora da paleta de comandos (`menus.commandPalette` com `when: false`). A regra vale para todo botão de linha, o que já existe e o que vier: um comando que aparece em `view/item/context` e não tem a entrada com `when: false` quebra o teste do manifesto. Vale também para o `link-external` "Open" da linha `pr` (C4), que é o mesmo comando do clique nas linhas que abrem um endereço fora do VS Code (`issueLink`, `docLink`, `pr`), declarado com a categoria `Ticketree` e fora da paleta. Os botões do título do editor (C7) e os do título de uma view (C2) não são botões de linha e ficam na paleta.
- **Título de comando na paleta de comandos:** todo comando do Ticketree aparece na paleta como `Ticketree: {título}` (`Ticketree: Sync all repos`, `Ticketree: Open in Reference`, `Ticketree: Add a Story…`), porque todo comando do manifesto declara `category: "Ticketree"`, inclusive os que ficam fora da paleta: um comando novo que vá para a paleta já sai com o prefixo. Os botões (linha, título de uma view, topo do editor) e os tooltips deles mostram só o título, sem o prefixo.
- **Foco:** com o mouse em cima ou selecionada, aparecem os botões da linha, só ícone com tooltip, na ordem da tabela.
- **Erro:** o rótulo fica na cor de Erro e o ícone vira `warning` quando a tabela disser.
- **Atenção:** o rótulo fica na cor de Atenção.
- **Vazio:** a view sem linhas mostra o texto de C10.
- **Carregando:** o ícone vira `loading~spin` e a descrição diz o que está acontecendo: `starting…`, `installing…`, `pulling…`, `updating…`, `pushing…`, `removing…`, `unshallowing…`. Enquanto isso a linha não tem botões. O rótulo, a cor, o tooltip e os filhos continuam os da última leitura. A releitura do worktree que chega durante a ação (a do vigia, a do Sync, a da busca automática) muda o que está por baixo, mas não tira a linha do estado: a linha sai dele depois da releitura que o fim da ação pede, e nunca mostra o ícone `repo` com o indicador de antes da ação. A linha da Sub-task nesse estado tem o tipo `subtask.running`, e a da Reference, `referenceRepo.running` (C4). Hoje o Pull e o Unshallow usam este estado: o Pull na linha da Sub-task, com `pulling…`; o Unshallow na linha da Reference em dia e na de toda Sub-task com worktree do repo, com `unshallowing…`, do clique até o fim, inclusive enquanto espera na fila do Sync, pedido pelo botão da Reference ou pelo menu da Sub-task (C14). As linhas saem do estado depois da releitura da Reference e dos worktrees do repo que o fim do Unshallow pede, e nunca mostram o `{defaultBranch} · shallow` nem o `shallow` de antes depois do clique. A linha da Reference em alerta não muda durante o Unshallow.

### C4. Os tipos de linha

"Tipo" é o `contextValue` da linha. O rótulo de `story` e `subtask` destaca a short key (`TreeItemLabel.highlights`).

| Tipo | Ícone (codicon) e cor | Rótulo | Descrição | Botões da linha, na ordem |
|---|---|---|---|---|
| `story` | `circle-filled`, cor da Story | `{shortKey} {título}`; sem título, só `{shortKey}` | Resumo das sessões (C6); vazio sem sessões | `sync` "Sync this Story", `add` "Add existing Sub-task…", `ellipsis` "More…" |
| `sessions` | `terminal` | `Sessions` | `({n})`, contando todas as linhas do grupo, inclusive `ended`; sem nenhuma, `(0)` | `add` "New session" |
| `session` | por estado (C6) | Sub-task: `{shortKey} · {nome}`; Story: `{nome}` | por estado (C6) | por estado (C6) |
| `issueLink` | `link-external` | `Jira` | a chave inteira: `ACME-100` | nenhum; o clique abre |
| `docLink` | `link-external` | `Doc` | o nome do link; com o nome em branco, o site do endereço: `docs.example`; sem link, `not set` | `edit` "Set doc link…"; o clique abre, e sem link faz o mesmo que o botão |
| `notes` | `note` | `Notes` | `{primeiro} · {n} more`, com `n` o número de notas menos um; com uma só, `{primeiro}`. O primeiro é o `spec.md` direto na pasta da Story; sem ele, o primeiro na ordem, com o caminho quando está em subpasta: `docs/adr/0001-round-late-fees-per-invoice.md · 1 more`. Sem notas, a linha não existe | nenhum |
| `noteFile` | o do arquivo (tema de ícones) | o caminho relativo à pasta da Story | vazio | nenhum; o clique abre |
| `subtask` | `repo`, cor da Story; sem worktree, cor Apagado | `{shortKey} {repo}`; sem repo conhecido, `{shortKey}` | os indicadores (C5), ou `no worktree` | os que valem, nesta ordem: `play` "Start", `desktop-download` "Install", `close` "Abort update", `check` "Finish update", `discard` "Undo update", `repo-pull` "Pull", `git-merge` "Update", `git-commit` "Commit", `copy` "Copy command", `repo-push` "Push", `sync` "Sync this repo" |
| `branch` | `git-branch` | o nome da branch | vazio | nenhum |
| `pr` | `git-pull-request`: aberto na cor Certo, rascunho (`git-pull-request-draft`) sem cor, mesclado (`git-merge`) na cor Mesclado, fechado (`git-pull-request-closed`) na cor Erro; sem PR, `git-pull-request` na cor Apagado; sem acesso, `git-pull-request` na cor Erro | `PR #{n}`; sem PR, `no PR`; sem acesso, `PR` | `{estado} · CI {passing/failing/running}`; sem checagens, só `{estado}`; sem PR, vazio; sem acesso, `no access` | com PR, `link-external` "Open", e o clique faz o mesmo; sem PR e sem acesso, nenhum botão e nenhum clique. O tipo é `pr` com PR, `pr.none` sem PR e `pr.noAccess` sem acesso |
| `plan` | `checklist` | `Plan` | `{feitos} of {total} done · next {NN}`; tudo feito, `{total} of {total} done`; travado, `{feitos} of {total} done · blocked`. Sem plano, a linha não existe | nenhum; o clique abre em prévia, na coluna ativa, como o clique simples do Explorer: o próximo liberado, o primeiro não feito quando travado, e o último quando tudo está feito. A linha não aponta para o arquivo: o ícone continua `checklist`, sem as decorações do arquivo |
| `changedFile` | o do arquivo (tema de ícones); a letra do Git vem do VS Code | caminho relativo ao repo; no renomeado, o nome novo; no apagado, o caminho que tinha | vazio; `2 sessions`, quando duas sessões tocaram nele, é de `shared-file-marker.md` | `diff` "Open diff"; o clique faz o mesmo |
| `otherFolders` | `folder` | `Other folders` | `({n})` | nenhum |
| `otherFolder` | `folder` | nome da pasta | vazio | nenhum |
| `referenceAlert` | `warning`, cor Erro; o rótulo também na cor Erro | `{repo}` | o motivo: `on a Sub-task branch`, `not on {defaultBranch}`, `local changes`, `local commits`, `no access`, `default branch unknown`, `not a git repo` | pelo motivo: `arrow-swap` "Adopt", `diff` "View diff"; `local commits` não tem botão; `question` "Diagnose" sempre que `no access` está entre os motivos, mesmo que não seja o primeiro |
| `referenceGroup` | `lock` | `up to date` | `({n})` | nenhum |
| `referenceRepo` | `lock`; rodando o Unshallow, `loading~spin` | `{repo}` | `{defaultBranch}`; raso, `{defaultBranch} · shallow`; rodando o Unshallow, `unshallowing…` | raso: `cloud-download` "Unshallow"; rodando o Unshallow, nenhum. O tipo é `referenceRepo.shallow` na rasa e `referenceRepo.running` rodando o Unshallow (C3) |
| `activeFile` | o do arquivo (tema de ícones) | caminho relativo ao repo | `in {repo}` | nenhum; o clique não faz nada |
| `copySubtask` | `circle-filled`, cor da Story | `{shortKey}` | `this tab`, e depois `differs from REF`, `same as REF` ou `not in REF` | `go-to-file` "Open", `diff` "Compare with Reference"; sem cópia da Reference, só `go-to-file` "Open". O clique faz o mesmo que "Open" |
| `copyReference` | `lock`; em alerta, o rótulo na cor Erro | `REF` | `{defaultBranch} · up to date`; em alerta, `{defaultBranch} · ` e o primeiro motivo, como `main · local changes`; sem default conhecida, só `default branch unknown`; na aba ativa, começa com `this tab · ` | `go-to-file` "Open"; o clique faz o mesmo |

Regras que valem para a tabela:

- **Tooltip de `story` e `subtask`:** na primeira linha, `{chave inteira} {título}`; na segunda, `{status}, as of {data da busca}`, quando o issue file traz os dois. Na `subtask`, as linhas dos indicadores por extenso (C5) vêm depois da linha do status, uma por pedaço, na ordem dos pedaços. Tooltip de `pr`: com PR, o título do PR; `no PR`, nenhum; sem acesso, a primeira linha do erro do `gh`, limpa de segredo (C11), ou o texto da extensão para o que o `gh` não diz: `worktree folder not found` (a pasta do worktree não existe ou é um arquivo; o `gh` nem é chamado), `gh is not installed`, `gh failed` (o `gh` saiu com falha sem escrever nada, ou só espaços e linhas em branco), `timed out after 30 seconds` ou `unexpected answer from gh`. Tooltip de `plan`: o título do próximo plan ticket, sem o `#`, com o número (`01: Calculate the late fee of an overdue invoice`), e embaixo, quando o próximo tem pelo menos um bloqueio pelo caminho, `done means staged, not published`; tudo feito, o título do último; travado, o título do primeiro não feito e, embaixo, a linha de bloqueio dele como está no arquivo, sem os espaços de fora (`02: Read the late fee from the invoice resource` e ``**Blocked by:** `../ACME-101/tickets/02-expose-late-fee-in-api.md` ``). O título é a primeira linha com texto do plan ticket, sem os `#` e os espaços do começo; sem linha com texto, ou quando o arquivo não se lê, o nome do arquivo. Travado num plan ticket que não se lê, o tooltip é só o nome do arquivo (`01-calculate-late-fee.md`). Tooltip de `changedFile` marcado: `Edited by 101 · implement and 101 · review`. Tooltip de `copySubtask`: `{chave inteira} {Summary}`, o mesmo da sigla (C7), como `ACME-101 [billing-api] Calculate late fees`; sem issue file, ou sem `Summary` nele, só a chave inteira. Tooltip de `issueLink`: o endereço que o clique abre, como `https://tracker.example/browse/ACME-100`. Tooltip de `docLink` com link: o endereço do doc, como `https://docs.example/late-fees`; sem link, não tem. A `notes` e a `noteFile` não têm tooltip. A `activeFile` e a `copyReference` em dia não têm tooltip. A `copyReference` em alerta tem todos os motivos, um por linha, mesmo quando é um só, na mesma ordem da `referenceAlert`; ela não conta o atraso da Reference, então não tem `↓{n}`.
- **`issueLink`:** a linha `Jira` só existe com um endereço-base que vale (`ticketree.issueUrlBase` que, sem os espaços de fora, começa com `http://` ou `https://`, sem contar maiúsculas, e tem site depois). O endereço que o clique abre, fora do VS Code, é o endereço-base sem as barras do fim, uma barra e a chave inteira da Story. Sem endereço-base, ou com um que não vale, nenhuma Story tem a linha. Mudar a configuração relê a árvore na hora, sem esperar o silêncio do vigia nem a volta do foco: a linha aparece ou some junto com o `Open in Jira` das Sub-tasks (C14). Enquanto a linha `sessions` não existe, a `issueLink` é a primeira dentro da Story.
- **`docLink`:** toda Story tem a linha `Doc`, e por isso toda Story tem a seta: a que não tem Sub-task com worktree começa fechada. O link vem de `doc-links.json`, na state folder (`docs/reference/file-formats.md`), pela chave inteira da Story, e o de uma Story nunca aparece em outra. Com link, a descrição é o nome gravado; com o nome em branco (ou só espaços), o site do endereço, calculado na hora de mostrar (`https://docs.example/late-fees` dá `docs.example`); e o clique abre o endereço fora do VS Code. Sem link, a descrição é `not set`. Arquivo ausente vale como sem links; arquivo ilegível dá o aviso de C11 e toda Story mostra `not set`. Uma edição à mão no arquivo aparece na leitura seguinte da árvore. O botão `edit` "Set doc link…", e o clique na linha sem link, abrem as duas caixas de C12; a extensão grava o link em `doc-links.json`, troca o que existe, e apaga o link quando o endereço fica vazio (ou só espaços), sem abrir a segunda caixa. Esc em qualquer caixa não grava nada. A pasta `.ticketree` e o arquivo só são criados quando há um link para gravar; apagar o último deixa o arquivo com a lista vazia, e o link de uma Story cuja pasta sumiu fica no arquivo. Depois de gravar, a árvore relê na hora, sem esperar o vigia. Com o arquivo ilegível, o botão repete o aviso de leitura de C11 e não abre as caixas; com a gravação que falha, o aviso de gravação de C11, e a linha fica como estava antes do clique.
- **`notes`:** as notas são todos os arquivos da pasta da Story e das subpastas dela, menos o `ticket.md` direto na pasta da Story (um `ticket.md` de subpasta sem nome de issue entra), toda pasta direto na pasta da Story com nome de issue, seja Sub-task dela ou não (`ACME-101`, `ACME-150`), e tudo dentro dela, e todo arquivo e toda pasta cujo nome começa com ponto (`.DS_Store`, `.obsidian/`), e tudo dentro, em qualquer profundidade. Um atalho (link simbólico) que aponta para uma pasta também fica de fora, seja qual for o destino (`docs/self`, que aponta para a própria Story, ou `billing-code`, que aponta para um repo inteiro), com tudo dentro dele, em qualquer profundidade, sem linha no canal de saída. Um atalho que aponta para um arquivo entra como nota, com o caminho do atalho, e o clique abre o arquivo de destino. Entram os arquivos de uma pasta `tickets/` direto na pasta da Story, e uma pasta com nome de issue mais funda (`docs/ACME-150/`). A ordem: primeiro o `spec.md` direto na pasta da Story, sem contar maiúsculas (`Spec.md` conta; um `spec.md` de subpasta não vai na frente); o resto na ordem do Explorer, pelo caminho relativo à pasta da Story, com `/` entre as pastas. O rótulo de cada `noteFile` é esse caminho; um arquivo direto na pasta mostra só o nome. A `noteFile` aponta para o arquivo de verdade e tem o ícone do tema de ícones, sem botão, descrição nem tooltip; o clique a abre como o clique simples do Explorer: na coluna ativa, em aba de prévia, no editor do tipo do arquivo. A pasta das notas que não se lista (sem permissão, por exemplo) fica de fora, as outras notas aparecem, e o canal de saída recebe a linha de C11, a cada leitura da árvore, enquanto a falha durar. Nenhum aviso na tela. A `notes` começa fechada, e o VS Code guarda o "aberto" dela pelo id, que não muda entre leituras.
- **Plano:** a `plan` existe na Sub-task, com ou sem worktree, que tem pelo menos um plan ticket. Plan ticket é o arquivo direto na pasta de plano da Sub-task cujo nome são dois dígitos, um hífen e o resto, terminando em `.md`, sem contar maiúsculas na extensão (`01-calculate-late-fee.md`); um `README.md`, um `01-notes.txt`, um `1-intro.md` e uma subpasta `05-old/` não entram no total. Sem pasta de plano, ou com a pasta sem nenhum plan ticket, a linha não existe. O número do plan ticket são os dois dígitos do nome, como estão escritos, e é o `{NN}` de `next {NN}`. A ordem do plano é pelo número; com o mesmo número, pelo nome do arquivo, na ordem do Explorer. Dois plan tickets com o mesmo número (`02-a.md` e `02-b.md`) contam os dois no total.
  - **Feito:** o plan ticket que tem uma linha que, sem os espaços do começo, começa com o marcador de feito (`ticketree.plan.doneMarker`, padrão `**Done:**`), em qualquer lugar do arquivo, com recuo ou sem nada depois do marcador. Uma frase que cita o marcador no meio da linha não conta. Feito quer dizer staged, e não publicado.
  - **Bloqueios:** a primeira linha que, sem os espaços do começo, começa com o marcador de bloqueio (`ticketree.plan.blockedByMarker`, padrão `**Blocked by:**`), lida como em `docs/reference/file-formats.md`: sem a linha, ou com um texto que começa com `none` em qualquer caixa (`None (can start immediately)`), o plan ticket não tem bloqueio; senão, cada pedaço entre vírgulas e pontos e vírgulas que começa com dois dígitos é um bloqueio pelo número, e o que termina em `.md`, sem contar maiúsculas na extensão, sem espaço, é um bloqueio pelo caminho; a linha em que nenhum pedaço traz bloqueio é texto livre (`waiting for the design review`).
  - **O que trava:** um bloqueio pelo número fica liberado quando todos os plan tickets do plano com aquele número estão feitos; um número que nenhum plan ticket do plano tem (`05` num plano de `01` a `04`) trava. Um bloqueio pelo caminho parte da pasta da Sub-task (`../ACME-101/tickets/02-expose-late-fee-in-api.md`, na `ACME-102`, é o `02` de `ACME-101`) e fica liberado quando aquele arquivo existe dentro da pasta das Stories e está feito; o caminho absoluto, o que sai da pasta das Stories, o arquivo que não existe e o que não se lê travam. Texto livre trava.
  - **O próximo:** o primeiro plan ticket, na ordem do plano, que não está feito e tem todos os bloqueios liberados. Com o mesmo número repetido, o primeiro pelo nome é o próximo, e depois que ele é feito, o segundo: os dois mostram `next 02`. Quando falta fazer e nenhum está liberado, a descrição é `{feitos} of {total} done · blocked`, inclusive no plano em que dois plan tickets se esperam um ao outro, ou um espera a si mesmo.
  - **O que não se lê:** um plan ticket que existe e não se lê (sem permissão, por exemplo) conta no total, não está feito e está travado. A pasta de plano que não se lista deixa a Sub-task sem a `plan`, e o resto da árvore aparece; a Sub-task sem worktree, cujo repo vem do primeiro plan ticket, fica sem repo, e o rótulo mostra só a short key (`102`). Nenhum dos dois dá aviso na tela: cada um dá uma linha no canal de saída (C11).
- **PR:** a linha `pr` existe na `subtask` com worktree numa branch lida, quando o `gh` já respondeu para aquele worktree e aquela branch. Sem worktree, em HEAD solto, com a branch que não se leu e antes da primeira resposta, a linha não existe, e nada diz "carregando". O PR que vale: dos PRs da branch, ficam de fora os que vêm de outro repo (`isCrossRepository`, o fork de outra pessoa com uma branch de mesmo nome); dos que sobram, o aberto (o rascunho também é aberto); sem aberto, o de número maior, que é o criado por último; dois abertos, também o de número maior; sem nenhum, `no PR`. O estado: `OPEN` com rascunho é `draft`, sem rascunho `open`; `MERGED` é `merged`; `CLOSED` é `closed`. Cada checagem: a que não terminou está rodando; terminada, passa com sucesso, pulada ou neutra, e falha com qualquer outro resultado, inclusive cancelada, que passou do tempo e um valor que a extensão não conhece; um status de commit passa com sucesso, está rodando quando pendente ou esperado e falha com qualquer outro valor. O CI é `failing` se alguma falha; senão `running` se alguma roda; senão `passing`; sem checagem, a descrição é só o estado. A extensão pergunta ao `gh` na abertura da janela, depois da primeira leitura das Stories, por cada worktree numa branch, e quando uma leitura das Stories traz um worktree novo ou em outra branch, na hora; e a cada 5 minutos, por um relógio só contado a partir da abertura, por cada worktree com PR `open` ou `draft` e por cada `no access` cuja última leitura que deu certo, para o mesmo worktree e a mesma branch, foi `open` ou `draft`, que continua relida enquanto falhar e volta sozinha. O mesclado, o fechado, o `no PR` e o `no access` que nunca deu certo naquela branch ou cuja última leitura boa foi mesclado, fechado ou `no PR` não são relidos pelo relógio; a troca de branch esquece o que a branch de antes era. O Sync que você pede relê o PR de todo worktree de cada repo que busca, qualquer que seja a linha (`open`, `draft`, `merged`, `closed`, `no PR`, `no access`), depois da busca do repo, dê ela certo ou não: "Sync this Story" na `ACME-200` relê os PRs de `ACME-201` e `ACME-202`. Numa rodada que o relógio começou (C8), só os repos que um clique pediu têm os PRs relidos: depois da busca, se ela ainda não terminou, e na hora, se ela já terminou na rodada. A busca automática não relê os PRs. Um worktree que já espera na fila de perguntas não entra de novo; o que está sendo perguntado entra. Uma pergunta por vez. Na troca de branch, a linha do PR antigo sai na hora, e a do novo aparece quando a resposta chega; uma resposta para uma branch em que o worktree não está mais é descartada, e o worktree que some leva a linha junto. O id da linha não muda entre leituras nem entre os três tipos. Quando a pergunta ao `gh` falha, a linha daquela Sub-task é `no access` e as outras seguem com os seus dados: o `gh` que não está instalado, a pergunta que passa de 30 segundos, a resposta que a extensão não entende e o remoto que não é do GitHub são falhas como outra qualquer, e a extensão não reconhece o erro pelo texto. Uma releitura que falha depois de uma que deu certo leva a linha a `no access`, e a próxima que dá certo volta os dados. Nenhum aviso na tela: cada pergunta que falha escreve a sua linha no canal de saída (C11). No Restricted Mode nada é perguntado.
- **Quando as linhas da Story se releem:** uma nota criada, mudada ou apagada em qualquer profundidade da pasta da Story relê a árvore depois do silêncio do vigia (300 ms sem outra mudança), sem esperar a volta do foco: a `notes` e as `noteFile` mostram a nota nova na hora. Fora disso, dentro de uma pasta da Story com nome de issue, só relê o que a árvore lê dali: o `ticket.md`, a pasta `tickets/` e os plan tickets dela, a entrada `.git` de cada pasta, e a pasta que some, como a de um worktree removido. Salvar código num worktree, ou qualquer outro arquivo dentro da pasta com nome de issue, não relê a árvore, e um arquivo dentro de uma pasta oculta da Story também não. Numa pasta da pasta das Stories que não é Story (as de `Other folders`, inclusive a que tem nome de issue, como `OPS-7`, e a state folder), uma mudança dentro de uma subpasta não relê a árvore; o que está direto nela relê, como a pasta mesma. Quem diz se uma pasta é Story é a última leitura da árvore; antes de a primeira leitura terminar, toda pasta com nome de issue conta como Story. A `issueLink` e a `docLink` se releem na hora, como dito acima, e tudo se relê na volta do foco. A `plan` também se relê na hora, sem silêncio e sem esperar o foco, quando muda uma configuração `ticketree.plan.*` (a pasta de plano ou um dos três marcadores). O vigia segue a pasta de plano da configuração do momento: depois de mudá-la, um plan ticket salvo na pasta nova relê a árvore, e um salvo na antiga, não. A pasta das Stories que ele vigia continua a da ativação.
- **`changedFile`:** uma linha para cada arquivo que o `●{n}` conta, sem arrow e sem tooltip próprio. A linha aponta para o arquivo de verdade dentro do worktree (o apagado também, pelo caminho que tinha), e por isso herda as decorações daquele endereço: a letra do Git, posta pelo VS Code, e a sigla da Sub-task e a cor da Story que C7 dá a todo arquivo de worktree. As duas aparecem juntas (`M, 01`); só uma cor vence, e quem escolhe é o VS Code. O renomeado e posto no stage é uma linha só, com o nome novo; renomear sem stage são duas linhas, um apagado e um novo, como o `●` conta. Sem alteração, ou sem estado lido, ou com a leitura que falhou, a `subtask` não tem nenhuma linha `changedFile`, como não tem `●`.
- **`activeFile`:** a linha do arquivo da aba ativa; numa aba de comparação, o do lado direito. Aponta para o arquivo de verdade, como a `changedFile`, e por isso tem o ícone do tema e herda as decorações daquele endereço: a sigla e a cor da Story num arquivo de Sub-task, e a letra do Git, que o VS Code põe. Fica sempre aberta, com as cópias dentro, mesmo que o usuário a feche: o VS Code guarda o "fechado" pelo id da linha, então o id muda a cada troca de arquivo ativo, e não muda numa nova leitura do mesmo arquivo. Sem clique.
- **Cópias:** `copySubtask` e `copyReference` são os arquivos de mesmo caminho relativo ao repo, nos worktrees com o nome do repo do arquivo ativo e na Reference com esse nome, quando o git a confirmou como clone. A comparação com a Reference é byte a byte, pelo que está salvo no disco. Cópia em que o arquivo não existe não vira linha. Repo sem Reference (fora da lista, que não é repo, ou de leitura que falhou): só as `copySubtask`, com `this tab` na da aba ativa e nada depois, e nenhuma `copyReference`. Reference sem o arquivo: `not in REF`, e nenhuma `copyReference`.
- **Cópia que não se lê:** a cópia que existe e não se lê (sem permissão, por exemplo) continua como linha, sem `differs from REF` nem `same as REF`, porque não há o que comparar. Se a que não se lê é a da Reference, nenhuma `copySubtask` diz `differs from REF` ou `same as REF`, e a `copyReference` continua com o estado da Reference. Nenhum aviso na tela. O canal de saída `Ticketree` recebe uma linha por cópia que não se leu, `{caminho do arquivo}: {primeira linha do erro}`, a cada leitura, enquanto a falha durar.
- **Quando as cópias se leem de novo:** a cada troca de aba, depois de cada leitura das Stories e da Reference e quando um arquivo de um worktree muda no disco, depois de um segundo de silêncio daquele worktree, mesmo que o `●` dele não mude (salvar de novo um arquivo que já estava alterado). A comparação é com o que está salvo. Uma nova leitura do mesmo arquivo ativo não muda o id da `activeFile`.
- **Ordem das cópias, dentro da `activeFile`:** as `copySubtask` pelo número da short key; com o mesmo número, pela chave inteira, em ordem alfabética (`ACME-101` antes de `OPS-101`); a `copyReference` por último.
- **Botões e clique das cópias:** os botões aparecem em toda linha de cópia, inclusive na da aba ativa e na `same as REF`. "Open" e "Compare with Reference" vêm nessa ordem. A `copySubtask` sem cópia da Reference (o arquivo não existe nela, ou o repo não tem Reference) só tem "Open". O clique numa `copySubtask` ou numa `copyReference` faz o mesmo que "Open", e o clique na `activeFile` não faz nada. A API só deixa esconder um botão de linha pelo `contextValue`: o tipo continua `copySubtask`, e a linha sem cópia da Reference tem `copySubtask.noReference`. O `when` de "Compare with Reference" é `view == ticketree.whereAmI && viewItem == copySubtask`; o de "Open", `view == ticketree.whereAmI && viewItem =~ /^(copySubtask|copyReference)/`.
- **A linha de destino de "Open" e de "Compare with Reference":** a do cursor do editor de texto ativo (`window.activeTextEditor`); se a cópia de destino tem menos linhas, a última; sem editor de texto ativo, a primeira. O cursor vai para o começo da linha. O destino de "Open" é a cópia da linha; o de "Compare with Reference", a cópia do worktree, que fica à direita. Quando a cópia não se leu, vale a linha do cursor.
- **Abertura inicial:** `story` abre se alguma Sub-task dela tem worktree; `subtask` abre se tem worktree; a `subtask` sem worktree com plano tem a seta, pela `plan`, e começa fechada, e a sem worktree e sem plano não tem seta; `sessions` abre; `activeFile` abre; `notes`, `otherFolders` e `referenceGroup` começam fechados.
- **Ordem dentro de uma `story`:** `sessions`, `issueLink`, `docLink`, `notes`, depois as `subtask` em ordem de número. Dentro de uma `subtask`: `branch`, `pr`, `plan`, depois os `changedFile` em ordem alfabética. Stories em ordem de número; `otherFolders` por último.
- **Motivo de alerta da Reference:** `on a Sub-task branch` quando o nome da branch tem uma issue key; `not on {defaultBranch}` para qualquer outra branch ou HEAD solto. Sem default conhecida (`default branch unknown`), `not on {defaultBranch}` não existe, porque não há nome para pôr nele: `on a Sub-task branch` continua valendo, e uma branch sem issue key, ou HEAD solto, não traz motivo de branch. Com mais de um motivo, a descrição mostra o primeiro desta ordem (`not a git repo`, `default branch unknown`, branch, `local changes`, `local commits`, `no access`) e o tooltip traz todos, um por linha. `local commits` vale quando a Reference está na default, conhecida, e tem commit que o `origin/<default>` guardado não tem, em toda leitura e sem rede; fora da default, ou sem default conhecida, ele não entra. Some sozinho na leitura em que o commit já saiu. `no access` vale quando a última busca desse repo, nesta janela, falhou: some com uma busca que dá certo e ao recarregar a janela, porque não fica gravado em lugar nenhum, e antes da primeira busca o repo parece em dia. Vale também para o repo cuja Reference está em dia, que então passa a ser uma `referenceAlert` só com `no access`. A linha com `no access` entre os motivos, mesmo que não seja o primeiro (`admin-tools` com a busca falhando mostra `on a Sub-task branch`), tem o `contextValue` `referenceAlert.noAccess`, que é o que faz o botão `question` "Diagnose" aparecer: a API só esconde botão de linha pelo `contextValue`, e o `when` do botão é `view == ticketree.reference && viewItem == referenceAlert.noAccess`. Com `local changes` e `local commits` juntos, a descrição mostra `local changes`. Branch e `local changes` juntos são uma linha só, com a descrição da branch. `not a git repo` vale sozinho: é o que mostra o nome da lista que não é uma pasta do workspace root (nome com `/`, `\`, `.` ou `..` entra aqui sem o git ser consultado), a pasta que não existe, que não é repo ou que está dentro de um repo, e a leitura que falhou.
- **Ordem da Reference:** em ordem alfabética, sem contar maiúsculas e minúsculas, no topo e dentro do grupo (a ordem do Explorer, como as Stories). No primeiro nível, as `referenceAlert` e depois o `referenceGroup`, que some quando nenhuma Reference está em dia.
- **Tooltip da Reference:** só a `referenceAlert` tem, com todos os motivos, um por linha, mesmo quando é um só. O `referenceGroup` e a `referenceRepo` não têm. Na leitura que falhou, o tooltip é `not a git repo` e, embaixo, a primeira linha do erro do git. Com `no access`, a primeira linha do erro da busca vem por último, depois de todos os motivos: `no access` e, embaixo, `fatal: '/caminho/que/não/existe' does not appear to be a git repository`; com outros motivos, eles vêm antes (`on a Sub-task branch`, `no access` e a linha do erro). A primeira linha vem limpa de segredo (C11). A Reference com `no access` conta no resumo do cabeçalho e no contador do ícone, como todo alerta.
- **Clique na Reference:** nenhuma linha de Reference tem comando; o clique só seleciona a linha.
- **Botão `cloud-download` da `referenceRepo`:** "Unshallow" só aparece na Reference em dia e rasa (`{defaultBranch} · shallow`). A Reference completa não tem botão, e a rasa em alerta (`local changes`, por exemplo) também não: a linha `referenceAlert` continua como é, só com o motivo. A API só deixa pôr um botão de linha pelo `contextValue`: a rasa em dia tem o tipo `referenceRepo.shallow`, e o `when` do botão é `view == ticketree.reference && viewItem == referenceRepo.shallow`, grupo `inline`; ele fica fora da paleta de comandos (C3). Um clique, sem confirmação: completa o histórico do clone e passa a enxergar todas as branches do remoto, na pasta em que o Sync busca o repo (a Reference). Do clique até o fim, inclusive esperando na fila do Sync, a linha tem o tipo `referenceRepo.running`, o ícone `loading~spin`, a descrição `unshallowing…` e nenhum botão, com o rótulo `{repo}` (C3), e toda `subtask` com worktree do repo também: tipo `subtask.running`, `loading~spin`, `unshallowing…`, nenhum botão, e o `Open in Jira` continua no menu (C14). O mesmo vale para o Unshallow pedido pelo menu da `subtask.shallow` (C14). Um segundo clique no mesmo repo enquanto o primeiro roda ou espera não faz nada. O Unshallow entra no fim da fila do Sync e não conta no `Syncing {i} of {n}` (C8) nem mostra a barra de progresso (C2). No fim, a Reference e os worktrees do repo são relidos, e só então a linha sai de `unshallowing…`. Dando certo, nenhum aviso: a linha fica `{defaultBranch}`, sem botão, cada Sub-task do repo perde o `shallow` e mostra os indicadores que a leitura der (C5), e o `no access` do repo some, na Reference e nas Sub-tasks. Falhando, o aviso de erro do Unshallow (C11), e a linha como a releitura diz: `{defaultBranch} · shallow`, com o botão, quando nada mudou; `{defaultBranch}`, sem botão, quando o histórico já tinha sido completado antes da falha. A falha não põe o repo em `no access`. O item Arquivo da status bar (C8) não guarda nada durante o Unshallow: muda com a releitura do fim, junto com a linha.
- **Branch com HEAD solto ou falha do git:** a Sub-task continua como Sub-task com worktree (rótulo, ícone, cor e abertura iguais), mas sem a linha `branch`, e sai o aviso de erro da branch (C11).
- **Sub-task com dois worktrees:** uma linha `subtask` por worktree, a principal primeiro.
- **Botão `sync` da `subtask`:** "Sync this repo" só aparece na `subtask` com worktree. A API só deixa esconder um botão de linha pelo `contextValue`: a `subtask` com worktree tem `subtask`, ou `subtask.behindRemote` quando o Pull vale (abaixo), ou `subtask.shallow` quando o worktree foi lido num clone raso, e a sem worktree tem `subtask.noWorktree`. O tipo é decidido nesta ordem: sem worktree; ação rodando; Pull vale; raso; os demais. O Pull nunca vale em clone raso, então `subtask.behindRemote` e `subtask.shallow` nunca disputam a linha. O `when` do botão é `view == ticketree.stories && (viewItem == subtask || viewItem == subtask.behindRemote || viewItem == subtask.shallow)`, e ele fica fora da paleta de comandos (C3). A linha com uma ação rodando (`pulling…`, `unshallowing…`, C3) tem o tipo `subtask.running`, que o `when` não aceita: ela não tem nenhum botão.
- **Botão `repo-pull` da `subtask`:** "Pull" só aparece na linha com `⇣`: leitura do worktree que deu certo, na branch, fora de clone raso e com a branch atrás da própria branch no remoto (`⇣{n} from remote`, C5). Aparece também com `↑` junto (branch divergente; o clique recusa) e com `no access` (o Pull não busca no remoto; num clone `--filter=blob:none`, porém, o merge baixa o conteúdo dos arquivos e precisa da rede, e sem ela o clique mostra o aviso de erro do Pull, C11, e o botão continua aparecendo); não aparece em clone raso nem em HEAD solto, que não têm `⇣`, nem com a leitura que falhou ou que ainda não chegou, nem na `subtask.noWorktree`. Quem decide é uma regra só, a mesma do pedaço `⇣` dos indicadores: o botão e o `⇣` não discordam. O tipo da linha em que ele vale é `subtask.behindRemote`, e o `when` do botão é `view == ticketree.stories && viewItem == subtask.behindRemote`, que não aceita o `subtask.running`. Fica antes do "Sync this repo" na ordem da tabela, e fora da paleta de comandos (C3). Um clique, sem confirmação e sem busca: a linha passa a `pulling…` (C3), avança a branch até o `origin/{branch}` como está na hora do clique, só por fast-forward, e relê o worktree; a linha só sai de `pulling…` depois dessa releitura. Um segundo clique na mesma Sub-task enquanto o Pull roda não faz nada, e um clique durante um Sync roda na hora. O item Arquivo da status bar (C8) fica como estava no clique durante o Pull, com o `⇣` e com ou sem o `no access` do repo que havia na hora, e muda junto com a linha, no fim; só o pedaço do PR não fica guardado e segue a linha `pr`. Dando certo, nenhum aviso: o `⇣` some e a linha mostra o resultado. Recusando, o aviso de erro do Pull (C11) e a linha como estava.
- **Botão desabilitado:** a árvore nativa não desabilita botão. O botão que não vale não aparece, e o tooltip da linha ganha uma linha com o motivo: `Update unavailable: local changes`, `Update unavailable: a session is working here`, `Update unavailable: shallow clone`, `Pull unavailable: a session is working here`. O Pull só ganha esse texto quando as sessões existirem na árvore (`session-state.md`): a regra é a do Update, o botão some com uma sessão em `working` naquela Sub-task.

### C5. Indicadores de um worktree

A descrição de uma `subtask` e o item da status bar usam a mesma sequência, com os pedaços separados por um espaço, nesta ordem. Pedaço que não vale não aparece. Em dia, a descrição fica vazia.

| Pedaço | Texto | Gravidade | No tooltip |
|---|---|---|---|
| Merge em andamento | `merging · conflict in {k} files` | Erro | `Update in progress: {k} files in conflict`, e um caminho por linha |
| Atrás da default | `↓{n}`; com prévia, `↓{n} · no conflicts` ou `↓{n} · conflict in {k} files`, e com 1 arquivo, `↓{n} · conflict in 1 file` | Atenção; com conflito, Erro | `{n} commits behind {defaultBranch}`, e com 1, `1 commit behind {defaultBranch}`; com prévia, `, no conflicts expected` ou `, conflict in {k} files:` (com 1 arquivo, `, conflict in 1 file:`) e um caminho por linha |
| Atrás do próprio remoto | `⇣{n} from remote` | Atenção | `{n} commits behind its remote branch`, e com 1, `1 commit behind its remote branch` |
| Não enviados | `↑{n}`; sem branch no remoto, `local only`, mesmo sem commit novo, no lugar do `↑` | nenhuma | `{n} commits not pushed`, e com 1, `1 commit not pushed`; `Branch not on the remote yet` |
| Alterações locais | `●{n}` | nenhuma | `{n} files with local changes`, e com 1, `1 file with local changes` |
| Clone raso | `shallow` | Atenção | `Shallow clone: behind counts unavailable` |
| Hooks ausentes | `hooks missing` | Atenção | `Commit hooks are not installed in this worktree` |
| Sem acesso | `no access` | Erro | a primeira linha do erro |

A gravidade mais alta entre os pedaços pinta o rótulo da linha. A prévia só aparece em worktree sem alteração local. Em clone raso, só aparecem `●{n}` e `shallow`: as outras contagens sairiam erradas sem erro.

- **A prévia de conflito:** só aparece em worktree sem alteração local, atrás da default, fora de clone raso, na branch ou em HEAD solto. Cada arquivo do tooltip é o caminho inteiro dentro do repo, na ordem em que o git os dá, e todos aparecem, sem limite e sem `and {n} more`. Com `no access` a prévia continua, calculada com o que a última busca que deu certo deixou: `↓5 · conflict in 2 files ↑2 no access`. A prévia chega na mesma leitura do worktree, e a linha muda uma vez só: de `↓3 ●2` direto para `↓3 · no conflicts ↑1`, sem passar por `↓3 ↑1`. Se o cálculo falha, o pedaço fica `↓{n}`, sem aviso na tela, e o canal de saída `Ticketree` recebe `{caminho do worktree}: {primeira linha do erro}` (C11), a cada leitura em que ele falha. O cálculo que passa de 30 segundos é encerrado e falha.

- **O `●` conta arquivos:** uma entrada por arquivo, staged ou não. Arquivo novo que o git ainda não acompanha conta, e cada arquivo de uma pasta nova conta, não a pasta. Arquivo ignorado não conta.
- **Em HEAD solto:** só `↓{n}`, com a prévia quando ela vale, `↑{n}` e `●{n}`. Sem branch, não há `⇣` nem `local only`. O aviso `Detached HEAD in {repo} ({shortKey}).` (C11) continua.
- **Default desconhecida:** o repo não diz qual é a default e não guardou `origin/main` nem `origin/master`. O `↓` não aparece, a cor não muda, e o tooltip ganha a linha `Default branch unknown: behind count unavailable` no lugar da linha do `↓`. Em clone raso essa linha não aparece: a linha `Shallow clone: …` já explica.
- **Sem acesso:** o pedaço `no access` vale quando a última busca do repo do worktree, nesta janela, falhou (C4, "Motivo de alerta da Reference"), tenha o repo uma linha de Reference ou não: um repo de fora da lista, buscado pelo worktree, só mostra `no access` nas Sub-tasks. É o último pedaço, de gravidade Erro, e a gravidade Erro vence Atenção: o rótulo da linha fica na cor `list.errorForeground`. A linha do tooltip é a primeira linha do erro do git. Em clone raso `no access` aparece também, depois de `shallow` (`●1 shallow no access`), porque não é uma contagem que sairia errada. Sub-task sem worktree não muda. Some quando uma busca do repo dá certo.
- **Leitura que falhou:** a linha fica sem indicadores, sem cor e sem linhas de indicador no tooltip, e o item Arquivo da status bar termina no repo, mesmo que a última busca do repo tenha dado `no access`: sem leitura não há onde pôr o pedaço. Nenhum aviso na tela: o canal de saída `Ticketree` recebe `{caminho do worktree}: {primeira linha do erro}`, a cada leitura enquanto a falha durar. Os outros worktrees mostram os seus indicadores.
- **Na primeira leitura:** a linha fica sem indicadores, sem cor e sem linhas no tooltip até o resultado chegar. Não mostra número inventado.
- **Durante um recálculo:** a linha continua com o valor anterior até o novo chegar. Não há ícone de carregando nem texto de algo em andamento: o `loading~spin` do C3 é só para ações.

### C6. Sessão

| Estado | Ícone e cor | Descrição da linha | Botão | No resumo da Story |
|---|---|---|---|---|
| `working` | `loading~spin`, cor Trabalhando | `working`; a partir de 1 minuto, `working · {m} min`; a partir de 1 hora, `working · {h} h {m} min` | nenhum | `{n} working` |
| `needs permission` | `bell-dot`, cor Atenção | `needs permission` | `terminal` "View session" | `{n} needs permission` |
| `your turn` | `check`, cor Certo | `your turn` | `terminal` "View session" | `{n} your turn` |
| `idle` | `circle-outline`, sem cor | `idle` | nenhum | `1 session idle`, `{n} sessions idle` |
| `ended` | `circle-slash`, cor Apagado | `ended` | `debug-restart` "Resume" | não conta |
| sem estado (o hook não está instalado) | `terminal`, sem cor | vazio | nenhum | não conta |

O resumo da Story mostra só o estado mais urgente, nesta ordem: `needs permission`, `your turn`, `working`, `idle`. O clique em qualquer linha de sessão traz o terminal dela para a frente.

### C7. Aba do editor

- **Peça:** a configuração `workbench.editor.customLabels.patterns`, um `FileDecorationProvider` e o menu `editor/title`.
- **Arquivo de Sub-task:** `{arquivo} · {shortKey}`, texto e sigla na cor da Story. Sigla: os dois últimos dígitos da short key; com um dígito só, zero à esquerda.
- **Tooltip da sigla:** `{chave inteira} {Summary}`, como `ACME-101 [billing-api] Calculate late fees` (o `[billing-api]` é parte do Summary do issue file). Sub-task sem issue file, ou sem `Summary` nele, mostra só a chave inteira.
- **Explorer:** só os arquivos de um worktree ganham a sigla e a cor. A pasta do worktree e as pastas de dentro dele ficam sem decoração, assim como qualquer arquivo que não é de worktree. As linhas `changedFile` da sidebar (C4) também recebem a sigla e a cor, porque apontam para o arquivo de verdade.
- **Extra repo:** `{arquivo} · {shortKey}/{repo}`.
- **Arquivo da Reference:** `{arquivo} · REF/{repo}`, sem cor, sem sigla, com o cadeado que o VS Code põe em arquivo somente leitura.
- **Botões do título do editor**, em arquivo de Sub-task: `go-to-file` "Open in Reference" e `diff` "Compare with Reference". Só aparecem com um arquivo de Sub-task que existe na Reference: com um arquivo que a Reference não tem, com um repo sem Reference, com um arquivo da Reference, com um arquivo de ninguém e sem aba, não aparecem. Numa aba de comparação, vale o lado direito. Os dois ficam também na paleta de comandos, com o mesmo `when`, e a extensão não define atalho de teclado. "Open in Reference" faz o mesmo que "Open" da linha `REF` (C4) e "Compare with Reference" faz o mesmo que o botão da linha da aba ativa, os dois abrindo como descrito abaixo.
- **Aba do diff de um `changedFile`** (o botão `Open diff` e o clique na linha, C4): o título é `{arquivo} · {shortKey} (last commit ↔ disk)`, como `late-fee.ts · 101 (last commit ↔ disk)`; `{arquivo}` é o nome sem as pastas. Abre como prévia: a aba fica em itálico e o próximo diff aberto por um clique toma o lugar dela. À esquerda, o arquivo como está no último commit da branch, somente leitura; à direita, o arquivo do worktree, editável. Arquivo novo, staged ou não, abre com o lado esquerdo vazio. Arquivo apagado, staged ou não, abre com o lado direito vazio. Arquivo renomeado e posto no stage abre com o arquivo do último commit pelo caminho antigo à esquerda e o arquivo novo à direita, e o título leva o nome novo.
- **Aba de "Open" e de "Compare with Reference"** (os botões das linhas de cópia, C4): abrem na coluna ativa, como prévia, na linha do cursor (C4). "Open" abre a cópia da linha. "Compare with Reference" abre um diff com a cópia da Reference à esquerda, o arquivo dela, travado pelo cadeado (C7), e a cópia do worktree à direita; o título é `{arquivo} (REF ↔ {shortKey})`, como `late-fee.ts (REF ↔ 101)`, em que `{arquivo}` é o nome sem as pastas. A seleção cai no começo da linha de destino, no lado direito; o lado em que o VS Code põe a seleção do diff depende da conferência manual (`docs/reference/manual-checks.md`).
- **Outros arquivos:** a extensão não mexe.
- **Erro, vazio, carregando:** não tem. A aba do diff tem o erro de abrir, que é do C11.

### C8. Itens da status bar

| Item | Lado | Texto | Cor | Clique |
|---|---|---|---|---|
| Arquivo | esquerdo | Sub-task: `$(circle-filled) {shortKey} · {repo}`, mais ` · {indicadores}` e ` · PR #{n} {estado}` quando existem. Reference: `$(lock) REF · {repo} · {branch} · read-only`; HEAD solto, `detached HEAD` no lugar da branch | a da Story; Reference sem cor | mostra a linha na árvore |
| Sessões | esquerdo | `$(terminal) Sessions: ` e as contagens diferentes de zero, na ordem `working`, `needs permission`, `your turn`, separadas por ` · `. Só ociosas: `{n} idle` | sem cor | lista as sessões (C12) |
| Busca | direito | `fetched just now` (menos de 1 minuto), `fetched {n} min ago`, `fetched {h} h ago` (a partir de 60 minutos); nunca buscou, `not fetched yet`; buscando, `$(sync~spin) Syncing {i} of {n}` | sem cor | roda o Sync de tudo |

- **Item Busca:** existe também em repouso, e diz há quanto tempo foi a última busca, lida do próprio repo. A hora é arredondada para baixo e não tem dias: 4 min 50 s dá `fetched 4 min ago`, 90 minutos dá `fetched 1 h ago` e 26 horas dá `fetched 26 h ago`; uma hora no futuro (o relógio da máquina mudou) dá `fetched just now`. O texto muda na virada de cada minuto, sem outro evento. Em repouso o tooltip é `Sync all repos`; durante `Syncing` não tem tooltip. Não tem cor. O item some quando o "Sync all repos" não buscaria nenhum repo: lista de Reference sem clone confirmado e nenhum worktree; um worktree de um repo de fora da lista faz o item aparecer. O clique pede o Sync de tudo, que só acrescenta à rodada o que ainda não está nela: não repete repo nem começa uma segunda fila. **Quando nenhum repo alcança o remoto** (o token do ambiente não alcança nenhum), o item mostra a hora da última busca que deu certo, a mesma que já mostrava, no texto de sempre (`fetched 3 h ago`): o texto segue andando a partir dela, sem voltar para trás, e continua igual depois de reabrir a janela. Sem nenhuma hora guardada, `not fetched yet`. Nenhum aviso na tela.
- **A hora guardada, o fim da rodada e o começo:** o que as correções 2, 6 e 7 da feature 10 mudaram no item. (2) Quando algum repo que conta nunca foi buscado, o item mostra `not fetched yet` e a hora guardada é apagada, na memória e no estado do workspace; se depois todos os repos passarem a falhar, o item continua em `not fetched yet` até uma busca dar certo, também depois de reabrir a janela. A hora só é apagada fora de uma rodada. (6) Quando o último repo da rodada termina, o item continua no último `Syncing {n} of {n}` até a primeira leitura da hora feita depois do fim da rodada, e então mostra o texto dela (`fetched just now`); uma leitura que outra mais nova ultrapassou não conta. Se essa leitura falha, o item sai do `Syncing` com o texto de antes da rodada, e a leitura do minuto seguinte o corrige. (7) Uma rodada que começa antes da primeira leitura da hora, um Sync pedido logo ao abrir a janela, aparece como `Syncing {i} of {n}`, como qualquer outra.
- **Leitura da hora que falhou:** o repo cujo `FETCH_HEAD` não se lê fica fora da hora, e o item não muda por isso. Nenhum aviso na tela: o canal de saída `Ticketree` recebe `{caminho do repo}: {primeira linha do erro}`, a cada leitura enquanto a falha durar (a releitura roda a cada minuto), como na "Leitura que falhou" de C5.
- **Como o item Busca conta:** `{i}` é a posição, na rodada, do repo que está sendo buscado. `{n}` é quantos repos entraram na rodada, e cresce quando um pedido no meio dela traz repos que ainda não estavam: com "Sync this Story" em `Syncing 1 of 2`, um "Sync all repos" leva o item a `Syncing 1 of 6`, e ele segue até `Syncing 6 of 6`. A rodada seguinte recomeça em `1`. O Unshallow (C4) espera a vez na mesma fila, mas não conta no `{i}` nem no `{n}` e, sozinho na fila, não abre rodada: o item não muda por ele.
- **Posição:** os itens Arquivo e Sessões ficam do lado esquerdo, depois dos itens do próprio VS Code, o Arquivo primeiro e o Sessões logo à direita dele, quando existir.
- **Tooltip do item Arquivo:** o mesmo da sigla (C7): `{chave inteira} {Summary}`, como `ACME-101 [billing-api] Calculate late fees`. Sub-task sem issue file, ou sem `Summary` nele, mostra só a chave inteira.
- **PR no item Arquivo:** o pedaço ` · PR #{n} {estado}` só aparece com PR, nunca com `no PR` ou `no access`, e vem depois dos indicadores: `$(circle-filled) 101 · billing-api · PR #220 open`, `$(circle-filled) 101 · billing-api · ↓3 ●2 · PR #220 open`. É o PR da linha `pr` da Sub-task (C4), com o mesmo número e o mesmo estado (`open`, `draft`, `merged`, `closed`), sem o CI. Sem linha `pr` (antes da primeira resposta do `gh`, em HEAD solto), também não há pedaço. O pedaço muda quando a linha muda, sem trocar de aba. Durante um Pull, o item guarda os indicadores e o `no access` da hora do clique (C4), mas não o PR: o pedaço do PR segue a linha.
- **Item Arquivo da Reference:** `{branch}` é a branch em que a Reference está de fato, não a default: `$(lock) REF · admin-tools · ACME-104-audit-log · read-only`. Em alerta, o tooltip traz os motivos, um por linha, os mesmos do tooltip da linha (C4): `on a Sub-task branch`. Em dia, não tem tooltip.
- **Aba ativa:** o item Arquivo acompanha a aba ativa de qualquer tipo que tenha um arquivo (texto, comparação, imagem, notebook); na comparação vale o lado da direita. Aba sem arquivo (terminal, página web) deixa o item vazio.
- **Vazio:** o item Arquivo some quando o arquivo ativo não é de ninguém, e quando não há aba ativa; um arquivo de um nome da lista que não é um repo, ou de uma Reference cuja leitura falhou, também não é de ninguém; o item Sessões some sem sessões abertas. **Foco, erro:** não tem. **Carregando:** só o item Busca.

### C9. Aba de terminal de uma sessão

- **Peça:** `window.createTerminal`, com `location` na coluna do Claude.
- **Nome:** Sub-task: `{shortKey} · {nome}`; Story: `{shortKey da Story} · {nome}`. O nome começa como um número: `1`, `2`.
- **Ícone:** `terminal`, na cor da Story. O VS Code pinta só o ícone.
- **Erro, vazio, carregando, foco:** não tem.

### C10. Texto de view vazia

- **Peça:** `TreeView.message` quando o texto traz um dado; `contributes.viewsWelcome` quando é fixo e tem botão.

| View | Peça | Texto |
|---|---|---|
| `Stories` | `TreeView.message` | `No Stories found in {pasta}.`, com o valor de `ticketree.storiesFolder` |
| `Where am I` | `TreeView.message` | `Open a file from a repo to see its copies.` |
| `Reference` | `viewsWelcome`, só com o workspace confiável (`isWorkspaceTrusted`) | `No Reference repos configured.` e, na linha de baixo, o botão `Open settings` |
| `Where am I` | `viewsWelcome`, só com o workspace não confiável (`!isWorkspaceTrusted`) | `Ticketree is off in Restricted Mode.` e, na linha de baixo, o botão `Manage Workspace Trust`, que abre a tela de confiança do VS Code |
| `Stories` | `viewsWelcome`, só com o workspace não confiável (`!isWorkspaceTrusted`) | `Ticketree is off in Restricted Mode.` e, na linha de baixo, o botão `Manage Workspace Trust`, que abre a tela de confiança do VS Code |
| `Reference` | `viewsWelcome`, só com o workspace não confiável (`!isWorkspaceTrusted`) | `Ticketree is off in Restricted Mode.` e, na linha de baixo, o botão `Manage Workspace Trust`, que abre a tela de confiança do VS Code |

- **Restricted Mode:** o ícone do Ticketree aparece na activity bar e as três views mostram o texto e o botão da tabela, sem linhas e sem `TreeView.message`. Enquanto o workspace não é confiável, a extensão não mostra mais nada: nem linha, nem descrição ou contador numa view, nem item de status bar, nem aviso. Quando o workspace passa a ser confiável, o texto some e as views ganham as linhas.

### C11. Aviso

- **Peça:** `window.showInformationMessage`, sem modal.
- **Texto:** uma frase com o quem e o quê, terminada em ponto; depois o detalhe, em outra frase. `101 · implement: your turn. 2 files staged in billing-api.`
- **Botões:** no máximo dois, o principal primeiro: `View session`, `View changes`.
- **Erro:** `window.showErrorMessage`, com o que falhou e onde (`Install failed in billing-api (101).`), ou a primeira linha do erro do git, e o botão `Show output`, que abre o canal de saída `Ticketree`.
- **Erro mudo do git:** quando o git roda e sai com falha sem escrever nada, a primeira linha do erro é `git failed` em todo lugar: nos avisos, nos tooltips e no canal de saída `Ticketree`. Quando o git nem começa a rodar (não está instalado, por exemplo), a primeira linha é a mensagem do sistema, como `spawn git ENOENT`. O comando que o Node monta (`Command failed: git …`) nunca aparece.
- **Erro de abrir o diff:** `Could not open the diff of {caminho} in {repo} ({shortKey}).`, como `Could not open the diff of src/late-fee.ts in billing-api (101).`, quando a leitura do arquivo no último commit falha (o git falha naquele worktree: a pasta foi apagada entre a leitura da lista e o clique, por exemplo), com o botão `Show output`. O diff não abre. O canal de saída recebe uma linha com o caminho do worktree e a primeira linha do erro do git: `{caminho do worktree}: {primeira linha do erro}`. `{caminho}` é o da linha: o nome novo, no renomeado. Sai um aviso por clique que falhou. Arquivo novo não lê o último commit, então não tem este erro.
- **Erro da branch:** `Detached HEAD in {repo} ({shortKey}).` quando o worktree está fora de qualquer branch, e `Reading the branch failed in {repo} ({shortKey}).` quando o git falha ao ler a branch, os dois com o botão `Show output`. O canal de saída recebe uma linha com o caminho do worktree e `detached HEAD`, ou a primeira linha do erro do git. Sai um aviso por worktree com problema, a cada leitura da árvore, enquanto o problema durar.
- **Erro do Pull:** `Pull failed in {repo} ({shortKey}). {primeira linha do erro}`, como `Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.`, com o botão `Show output`, quando o git recusa o avanço do botão `Pull` (C4): um arquivo do worktree no caminho (criado e não adicionado, no stage, ou alterado), mesmo com o autostash do git ligado, um commit local que o remoto não tem, um commit sem assinatura, quando o git exige assinatura, ou um git que precisaria de senha (o Pull nunca para para pedir). Em HEAD solto na hora do clique, o texto é `Pull failed in {repo} ({shortKey}). detached HEAD`. A primeira linha é a primeira que não começa com `hint:`, limpa de segredo: o git abre a recusa de um commit local com linhas de dica. Um erro feito só de dicas, ou vazio, mostra `git failed`, como `Pull failed in shared-types (202). git failed`, e o canal fica só com a linha da pasta. O canal de saída `Ticketree` recebe a linha `{caminho do worktree}: {primeira linha do erro}` e, embaixo, o erro inteiro do git, uma linha do canal para cada linha do erro, sem as linhas `hint:`, com os arquivos que travaram (`docs/filters.md`). Qualquer endereço com usuário ou senha no erro perde a parte antes do `@`, no aviso e no canal, como na busca do Sync. Nada muda no worktree, que é relido como depois de um Pull que deu certo. Sai um aviso por clique que falhou. Um Pull que deu certo não tem aviso: o `⇣` some e a linha mostra o resultado.
- **Erro do Unshallow:** `Unshallow failed in {repo}. {primeira linha do erro}`, como `Unshallow failed in docs-site. fatal: '/sandbox/remotes/docs-site.git' does not appear to be a git repository`, com o botão `Show output`, quando o Unshallow do botão `cloud-download` da `referenceRepo` (C4) ou do item `Unshallow` do menu da `subtask` (C14) falha: o remoto que não responde ou não existe, o limite de 30 minutos (`Unshallow failed in docs-site. timed out after 30 minutes`), ou a trava de outra busca no clone, achada de novo na segunda tentativa, 5 segundos depois da primeira (a primeira linha da trava). O texto não tem a Sub-task. A primeira linha é a primeira que não começa com `hint:`, limpa de segredo; um erro feito só de dicas, ou vazio, mostra `git failed`, e o canal fica só com a linha da pasta. O canal de saída `Ticketree` recebe a linha `{caminho da pasta}: {primeira linha do erro}`, com a pasta em que o Unshallow rodou (a Reference; num repo sem Reference, o primeiro worktree dele), e, embaixo, o erro inteiro do git, uma linha do canal para cada linha do erro, sem as linhas `hint:` e sem linha em branco nas pontas. Qualquer endereço com usuário ou senha no erro perde a parte antes do `@`, no aviso e no canal, como na busca do Sync. Sai um aviso por Unshallow que falhou. Um Unshallow que deu certo não tem aviso. Um erro que escapa do git (o git que nem roda, por exemplo) não tem aviso: vai só para o canal, `{caminho da pasta}: {primeira linha do erro}`, e a linha volta a ser como a leitura diz.
- **Erro das cores das Stories:** `Could not read the Story colors.` quando `story-colors.json` existe e não se consegue ler (JSON inválido, versão desconhecida, campo de tipo errado), e `Could not save the Story colors.` quando a gravação falha, os dois com o botão `Show output`. O canal de saída recebe uma linha com o caminho do arquivo e a primeira linha do erro. Sai um aviso de cada tipo por leitura da árvore, enquanto a falha durar. Arquivo ausente não gera aviso.
- **Erro dos links do doc:** `Could not read the doc links.` quando `doc-links.json` existe e não se consegue ler (JSON inválido, versão desconhecida, `links` que não é objeto, link que não é objeto, link sem `url` de texto, `name` que não é texto, `url` que não é um endereço `http` ou `https` com site), com o botão `Show output`. O canal de saída recebe uma linha com o caminho do arquivo e a primeira linha do erro: `{caminho do arquivo}: {primeira linha do erro}`. Sai um aviso por leitura da árvore, enquanto a falha durar, e toda Story mostra `Doc  not set`. A extensão nunca apaga nem reescreve o arquivo: "Set doc link…" repete o aviso e não abre as caixas. Arquivo ausente não gera aviso. `Could not save the doc link.` quando a gravação de "Set doc link…" falha, com o botão `Show output`; o canal recebe `{caminho do arquivo}: {primeira linha do erro}`, e a linha `Doc` fica como estava antes do clique. Sai um aviso por gravação que falhou.
- **Erro dos rótulos de aba:** `Could not read the tab labels.` quando `vscode-settings.json` existe e não se consegue ler (JSON inválido, versão desconhecida, campo de tipo errado), e `Could not save the tab labels.` quando a gravação do arquivo, ou a da configuração `workbench.editor.customLabels.patterns`, falha, os dois com o botão `Show output`. O canal de saída recebe uma linha com o caminho do arquivo, ou o nome da configuração, e a primeira linha do erro. Sem poder ler o arquivo, a extensão não mexe na configuração de rótulos. Sai um aviso de cada tipo por leitura, enquanto a falha durar. Arquivo ausente não gera aviso. A recusa da configuração com o `.vscode/settings.json` do workspace aberto com alteração não salva não é este erro: é o erro das configurações do workspace com o arquivo não salvo, logo abaixo.
- **Erro dos cadeados das Reference:** `Could not read the Reference locks.` quando `vscode-settings.json` existe e não se consegue ler, e `Could not save the Reference locks.` quando a gravação do arquivo, ou a da configuração `files.readonlyInclude`, falha, os dois com o botão `Show output`. O canal de saída recebe uma linha com o caminho do arquivo, ou o nome da configuração, e a primeira linha do erro. Sem poder ler o arquivo, a extensão não mexe em `files.readonlyInclude`. Como o arquivo é o mesmo dos rótulos de aba, um arquivo ilegível dá os dois avisos de leitura, o dos rótulos e o dos cadeados, porque nenhuma das duas configurações é tocada. Sai um aviso de cada tipo por leitura, enquanto a falha durar. Arquivo ausente não gera aviso. A recusa da configuração com o `.vscode/settings.json` do workspace aberto com alteração não salva não é este erro: é o erro das configurações do workspace com o arquivo não salvo, logo abaixo.
- **Erro das configurações do workspace com o arquivo não salvo:** `Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.`, com o botão `Show output`, quando o VS Code recusa a gravação de `workbench.editor.customLabels.patterns` ou de `files.readonlyInclude` e, nesse momento, o `.vscode/settings.json` da primeira pasta do workspace está aberto com alteração não salva. Vale o arquivo aberto, não o texto do erro, que muda com o idioma do VS Code. Sai um aviso só, para as duas configurações, no lugar dos avisos `Could not save the tab labels.` e `Could not save the Reference locks.`. O canal de saída recebe uma linha só, o caminho absoluto do arquivo e `: unsaved changes`: `{caminho do .vscode/settings.json}: unsaved changes`. O aviso sai uma vez, e não a cada leitura: enquanto o arquivo segue não salvo, a extensão não grava as configurações nem o registro da state folder, e não avisa nem escreve no canal de saída por isso. Quando o arquivo é salvo, a extensão grava sozinha, com a última leitura de cada lado; se a gravação for recusada de novo com o arquivo não salvo, sai um aviso novo e uma linha nova, uma vez. Se o arquivo deixa de estar não salvo sem ser salvo (fechado sem salvar, alteração desfeita), a leitura seguinte grava como de costume. A extensão nunca salva nem reverte o arquivo.
- **Erro da leitura da Reference:** `Could not read the Reference {repo}.` quando o git não roda, ou falha numa pasta que ele confirmou como clone, com o botão `Show output`. A linha da Reference fica no topo com `not a git repo` (C4), e as outras Reference aparecem como são. O canal de saída recebe uma linha com o caminho da pasta e a primeira linha do erro. Sai um aviso por Reference que falhou, a cada leitura, enquanto a falha durar. A falta de `origin/HEAD` não é falha: o clone só fica sem default conhecida. Pasta que não existe, que não é repo ou que está dentro de um repo não gera aviso.
- **Erro da busca do Sync:** sem aviso na tela, só uma linha no canal de saída `Ticketree` a cada busca que falha: `{caminho onde a busca rodou}: {primeira linha do erro}`. O caminho é o da Reference ou, num repo buscado pelo worktree, o do primeiro worktree. O repo vira `no access` (C4, C5) e os outros seguem. Uma busca que passa de 2 minutos é encerrada e falha com o texto `timed out after 2 minutes`. Qualquer endereço com usuário ou senha no erro (`https://usuario:segredo@host/r.git`) perde a parte antes do `@` (`https://host/r.git`), no canal de saída e no tooltip: nenhuma mensagem mostra token. Quando a busca esbarra na trava de outra busca no mesmo repo (o autofetch do Git do VS Code, por exemplo), ela é tentada de novo uma vez, depois de 5 segundos; se esbarrar de novo, o canal de saída recebe a mesma linha com a primeira linha do erro, o repo **não** vira `no access`, fica como estava e é tentado no próximo Sync.
- **Erro da prévia de conflito:** sem aviso na tela, só uma linha no canal de saída `Ticketree` a cada leitura do worktree em que o cálculo da prévia falha: `{caminho do worktree}: {primeira linha do erro}` (C5). A linha da Sub-task fica só com `↓{n}`. O cálculo nunca para pedindo senha, e o que passa de 30 segundos é encerrado e falha com o texto `timed out after 30 seconds`. Quando o git sai com conflito sem nomear arquivo e sem dizer nada, a linha é `{caminho do worktree}: git reported a conflict without naming a file`; quando o cálculo falha sem o git dizer nada, `{caminho do worktree}: git failed`. Qualquer endereço com usuário ou senha no erro perde a parte antes do `@`, como na busca do Sync.
- **Bloco do Diagnose:** o botão `question` "Diagnose" da `referenceAlert` com `no access` (C4) escreve no fim do canal de saída `Ticketree` o bloco do repo e abre o canal, sem aviso na tela. O bloco, uma linha por linha do texto, é: `Diagnose {repo}`; `Folder: {caminho onde a busca rodou}`, o mesmo caminho da linha da busca que falhou; `Command: git fetch --prune origin`; e o erro inteiro do git da última busca que falhou, uma linha do canal para cada linha do erro, sem o erro cortado na primeira linha. Um erro sem texto, de um git que não disse nada, dá a linha `git failed` depois do `Command`. O erro vem limpo de segredo, como o do canal e o do tooltip: o bloco nunca mostra usuário, senha nem token, e não mostra a conta que o ambiente usa. Cada clique escreve o bloco de novo, e o canal só cresce.
- **Erro do avanço da Reference:** sem aviso na tela, só uma linha no canal de saída `Ticketree`, quando o Sync busca um repo e não consegue levar a Reference até a default do remoto por fast-forward: `{caminho da Reference}: {primeira linha do erro}`, em que a primeira linha é a primeira que não começa com `hint:`, limpa de segredo; um erro só de dicas, ou vazio, dá `git failed`. O avanço nunca para pedindo usuário e senha e não roda os hooks do repo. O que passa de 2 minutos é encerrado e falha com o texto `timed out after 2 minutes`, o mesmo da busca (`{caminho da Reference}: timed out after 2 minutes` no canal), e a fila segue. Uma recusa deixa a Reference onde estava, e ela é tentada de novo no próximo Sync. Um corte no meio pode deixá-la em alerta `local changes` (C4), por arquivos que o git já tinha escrito. Uma Reference em alerta não é tentada, e por isso não gera esta linha.
- **Erro da view `Where am I`:** sem aviso na tela, só uma linha no canal de saída `Ticketree`, a cada leitura enquanto a falha durar: `Could not read the copies of the active file: {primeira linha do erro}`, quando a leitura das cópias falha por inteiro (a view fica sem linhas e sem texto, como a das Stories), e `Could not set the context of the buttons at the top of the editor: {primeira linha do erro}`, quando o VS Code não aceita a chave de contexto (C7); a leitura seguinte tenta de novo. A cópia que existe e não se lê tem a linha dela, `{caminho do arquivo}: {primeira linha do erro}` (C4).
- **Linhas de falha do canal de saída:** toda linha de falha do canal de saída `Ticketree` leva só a primeira linha do erro, sem usuário e senha: a primeira linha com texto, sem espaço nas pontas, e qualquer endereço com usuário ou senha perde a parte antes do `@`, como na busca do Sync. Um erro sem texto dá um texto vazio depois do que a linha diz; uma falha do git sem texto não chega vazia, porque diz `git failed` (ver "Erro mudo do git"). O que o erro diz nas outras linhas não chega ao canal. Os textos das linhas abaixo são os de cada uma, e as do "Erro da view `Where am I`" já estão acima:
  - `Could not decorate {caminho do arquivo}: {primeira linha do erro}`, quando a decoração de um arquivo no Explorer ou na aba falha;
  - `Could not show the file item: {primeira linha do erro}`, quando o item Arquivo da status bar (C8) não se monta;
  - `Could not show a notice: {primeira linha do erro}`, quando o VS Code não mostra um aviso;
  - `Could not read the worktrees: {primeira linha do erro}`, quando a leitura dos worktrees falha por inteiro;
  - `Could not read {pasta das Stories}: {primeira linha do erro}`, como `Could not read z-tickets: …`, quando a leitura da pasta das Stories falha por inteiro;
  - `Could not read the Reference repos: {primeira linha do erro}`, quando a leitura das Reference falha por inteiro;
  - `ticketree.lastFetch: {primeira linha do erro}`, quando a hora da última busca não se grava no estado do workspace;
  - `{id da view}: {primeira linha do erro}`, como `ticketree.stories: …`, quando a barra de progresso de uma view não abre;
  - `Could not update the settings of the workspace: {primeira linha do erro}`, quando a gravação das configurações do workspace falha de um jeito que a extensão não espera;
  - `Could not read the worktree {caminho do worktree}: {primeira linha do erro}`, quando os vigias não leem um worktree;
  - `Could not watch the worktrees: {primeira linha do erro}`, quando os vigias dos worktrees não se montam;
  - `{caminho onde a busca rodou}: {primeira linha do erro}`, quando um erro escapa da busca de um repo na fila do Sync, ou do pedido dos PRs de um repo cuja busca já terminou na rodada quando um clique o pede (o mesmo formato do "Erro da busca do Sync");
  - `{primeira linha do erro}`, sozinha, quando uma rodada da busca automática falha;
  - `{primeira linha do erro}`, sozinha, quando a busca automática não lê os repos;
  - `{primeira linha do erro}`, sozinha, quando a leitura da hora da última busca falha por inteiro;
  - `{caminho do worktree}: git reported a conflict without naming a file`, quando o cálculo da prévia de conflito (C5) sai com conflito sem nomear arquivo e sem dizer nada;
  - `{caminho do worktree}: git failed`, quando o cálculo da prévia de conflito falha sem o git dizer nada;
  - `{caminho do worktree}: {primeira linha do erro}`, quando a leitura do status de um worktree falha (C5, "Leitura que falhou"), a cada leitura enquanto a falha durar;
  - `{caminho do worktree}: {primeira linha do erro}`, quando o git não dá as pastas do git de um worktree, e os vigias dos worktrees não ouvem o que o git escreve nelas; elas são pedidas de novo quando a lista de worktrees muda;
  - `{caminho do worktree}: {primeira linha do erro}`, como `/workspace/z-tickets/ACME-200/ACME-201/web-app: HTTP 404: Not Found`, quando uma pergunta ao `gh` pelo PR de um worktree falha (C4, `pr`), a cada pergunta que falha, mesmo que a anterior tenha falhado igual. O texto é o mesmo do tooltip da linha `no access`: a pasta do worktree que não existe, ou que é um arquivo, dá `worktree folder not found`, como `/workspace/z-tickets/ACME-200/ACME-201/web-app: worktree folder not found`, e o `gh` nem é chamado; o `gh` que não está instalado, numa pasta que existe, dá `gh is not installed`; o `gh` que sai com falha sem escrever nada, ou só espaços e linhas em branco, dá `gh failed`; a pergunta que passa de 30 segundos é encerrada e dá `timed out after 30 seconds`, o mesmo texto da prévia de conflito; e a resposta que a extensão não entende dá `unexpected answer from gh`;
  - `ticketree.issueUrlBase is not an http or https address: {valor}`, como `ticketree.issueUrlBase is not an http or https address: tracker.example/browse/`, quando o endereço-base está preenchido e não vale (C4, `issueLink`). `{valor}` é o da configuração, sem os espaços de fora. A linha sai uma vez quando a extensão liga e uma vez a cada mudança da configuração para um valor que não vale, e não a cada leitura da árvore. Vazio não dá linha;
  - `Could not set the context of Open in Jira: {primeira linha do erro}`, quando o VS Code não aceita a chave de contexto `ticketree.issueUrlBaseValid` (C14);
  - `{caminho da pasta}: {primeira linha do erro}`, quando uma pasta das notas de uma Story não se lista (C4, `notes`). `{caminho da pasta}` é o caminho absoluto. A linha sai a cada leitura da árvore, enquanto a falha durar;
  - `{caminho da pasta}: {primeira linha do erro}`, quando a pasta de plano de uma Sub-task não se lista (C4, "Plano"), ou a de uma pasta com nome de issue e sem issue file direto na pasta das Stories, que por isso vai para `Other folders` (`GLOSSARY.md`, "Own plan"). `{caminho da pasta}` é o caminho absoluto. A linha sai a cada leitura da árvore, enquanto a falha durar, e uma vez só por leitura;
  - `{caminho do arquivo}: {primeira linha do erro}`, quando um plan ticket, ou o arquivo de outra Sub-task apontado por um bloqueio pelo caminho, existe e não se lê (C4, "Plano"). `{caminho do arquivo}` é o caminho absoluto. A linha sai a cada leitura da árvore, enquanto a falha durar, e uma vez só quando o mesmo arquivo é as duas coisas.
- **Erro do pedido ao Git do VS Code:** sem aviso na tela, só uma linha no canal de saída `Ticketree`, quando o Git do VS Code não abre o repositório de um worktree: `Could not open {caminho do worktree} in the Git of VS Code: {motivo}`, sem ponto no fim. `{caminho do worktree}` é o caminho absoluto da pasta. Os motivos são três: `the Git extension is off` (a extensão `vscode.git` não existe, ou está com `enabled` falso), `it did not open the repository` (o pedido voltou sem repositório) e a primeira linha do erro (algum passo do pedido lançou erro). As views têm as mesmas linhas, com a sigla e a cor, sem a letra do Git. A linha sai uma vez por worktree por janela, e não a cada leitura da árvore: o worktree que falhou fica sem novo pedido até a janela recarregar, mesmo que suma da lista e volte.
- **Erro do Add a Story:** `Could not create the Story {chave}.`, como `Could not create the Story ACME-400.`, com o botão `Show output`, quando a pasta da Story não se cria: sem permissão de escrita, disco cheio, ou o nome criado por outro programa entre a caixa e o Enter. O canal de saída `Ticketree` recebe `{caminho da pasta da Story}: {primeira linha do erro}`. A árvore não muda. Sai um aviso por tentativa.
- **Mensagem da cerca:** vem do hook, não do VS Code, e começa com `Ticketree fence:`.
- **Foco, vazio, carregando:** não tem.

### C12. Seletor

- **Peça:** `window.showQuickPick` e `window.showInputBox`.
- **Título:** o que vai acontecer e com quem (`Update 200 with the default branch`, `Start 102`, `Add a Story`). **Texto de ajuda:** o que escolher ou digitar (`Pick worktrees`).
- **Item:** rótulo como o da linha da árvore (`101 billing-api`), descrição com os indicadores.
- **Item indisponível:** o seletor nativo não desabilita item. O que não pode ser escolhido fica fora da lista, e o texto de ajuda avisa: `Pick worktrees · 1 not available (local changes)`.
- **Erro:** a validação aparece sob a caixa, numa frase: `Not an issue key. Example: ACME-400.`
- **As caixas do "Set doc link…" (C4, `docLink`):** duas `window.showInputBox`, uma depois da outra, as duas com o título `Set doc link of {shortKey}` (`Set doc link of 100`).
  - Primeira, o endereço: texto `Enter the address of the doc.`, placeholder `https://docs.example/late-fees`, e o endereço atual como valor (vazia, sem link). Recusa, com `Enter an http or https address.` embaixo, o que, sem os espaços de fora, não começa com `http://` ou `https://` (sem contar maiúsculas) ou não tem site depois disso (`https://` sozinho); com a recusa, a caixa não fecha. `HTTPS://docs.example/late-fees` é aceito. Vazia (ou só espaços), apaga o link sem abrir a segunda.
  - Segunda, o nome: texto `Enter a name for the link, or leave it blank to use the host.`, o nome atual como valor (em branco, se foi gravado em branco), sem placeholder. O nome é gravado sem os espaços de fora; em branco, a linha mostra o site do endereço.
  - Esc em qualquer uma cancela tudo: nada é gravado.
- **A caixa do "Add a Story…" (C2):** uma `window.showInputBox` com o título `Add a Story` e o texto de ajuda `Story key, like ACME-400`, sem placeholder, vazia. O texto é lido sem os espaços de fora e em maiúsculas: ` acme-400 ` é `ACME-400`. Recusa, com `Not an issue key. Example: ACME-400.` embaixo, o que não é issue key (`acme`, `ACME-`, `400`, `ACME 400`); a mensagem aparece a cada mudança do texto, e com ela o Enter não fecha a caixa. Recusa também a chave que já está ocupada, com estas mensagens, testadas nesta ordem, a primeira que vale: a Story que já existe, `{chave} already exists.` (`ACME-100 already exists.`, também para `acme-100`); um arquivo com o nome da chave na pasta das Stories, `{nome no disco} already exists.` (`ACME-400 already exists.`); outra pasta com o nome da chave na pasta das Stories, em "Other folders" ou ainda não lida pela árvore, `{nome no disco} already exists in Other folders.` (`OPS-7 already exists in Other folders.`, `acme-400 already exists in Other folders.`); a chave de uma Sub-task, `{chave} is already in Story {shortKey}.` (`ACME-101 is already in Story 100.`), com a primeira Story na ordem da árvore quando ela está em mais de uma. O nome igual conta sem olhar maiúsculas. O que está ocupado vem da listagem do primeiro nível da pasta das Stories, feita quando a caixa abre, e da última leitura da árvore; a listagem que falha escreve no canal de saída `Ticketree` a linha `Could not read {pasta das Stories}: {primeira linha do erro}`, e a caixa abre assim mesmo, recusando pelo que a leitura tem. Nenhuma recusa cria ou altera pasta. Vazia (ou só espaços), sem mensagem, e o Enter fecha sem criar nada. Esc não cria nada. Com a chave aceita, a pasta vazia da Story é criada na pasta das Stories (e a pasta das Stories, se ainda não existe), e a linha da Story aparece na árvore na hora, selecionada e com o foco.
- **Vazio:** `Nothing to update.` **Carregando:** o indicador de ocupado do próprio seletor.

### C13. Confirmação

- **Peça:** `window.showWarningMessage`, com `modal: true` e `detail`.
- **Título:** uma pergunta com o verbo e o alvo. **Detalhe:** um fato por linha, do que vai mudar e do que se perde.
- **Botão principal:** o mesmo verbo do título. O botão de cancelar é do VS Code.
- **Foco, erro, vazio, carregando:** não tem.

| Ação | Título | Linhas do detalhe | Botão |
|---|---|---|---|
| Update | `Update 101 with main?` | `Merges 3 commits from origin/main into ACME-101-late-fee.` e `No conflicts expected.` ou `Conflicts expected in 2 files:` com um caminho por linha | `Update` |
| Update de vários | `Update 2 worktrees?` | uma linha por worktree: `101 billing-api: 3 commits, no conflicts` | `Update` |
| Commit | `Commit 2 files in billing-api?` | a mensagem, e um arquivo por linha | `Commit` |
| Push | `Push ACME-101-late-fee to origin?` | `2 commits.` e, se for o caso, `Version 1.4.0-alpha.2 contains "alpha": this push may publish a package.` | `Push` |
| Adopt | `Adopt admin-tools into 104?` | `Moves ACME-104-audit-log to a worktree in ACME-104.`, `admin-tools goes back to master.` | `Adopt` |
| Remove worktree | `Remove the worktree of 101?` | o que se perde, um por linha, e `Frees 420 MB.` (a partir de 1024 MB, `Frees 1.2 GB.`) | `Remove worktree` |
| Close Story | `Close Story 200?` | uma linha por worktree que será removido, com o que se perde em cada um | `Close Story` |
| Hook de sessão | `Install the Ticketree session hook?` | o que o hook faz e onde é gravado | `Install` |

### C14. Menu de contexto e "More…"

- **Peça:** menu `view/item/context` sem grupo `inline`. O botão `ellipsis` da `story` abre um seletor (C12) com os mesmos itens do menu dela.
- **`Open in Jira`:** abre fora do VS Code a issue da própria Sub-task: o endereço-base, uma barra e a chave inteira dela (C4, `issueLink`). Aparece no menu de todo tipo de `subtask` (`subtask`, `subtask.noWorktree`, `subtask.behindRemote`, `subtask.shallow` e `subtask.running`), porque abrir o Jira não mexe no worktree, e só com um endereço-base que vale: o `when` é `view == ticketree.stories && viewItem =~ /^subtask/ && ticketree.issueUrlBaseValid`. Enquanto `New session` não existe, é o primeiro item. Fica fora da paleta de comandos.
- **`Unshallow`:** o mesmo comando do botão `cloud-download` da `referenceRepo` (C4), no menu da Sub-task cujo worktree foi lido num clone raso, sem ação rodando: o tipo `subtask.shallow`. O `when` é `view == ticketree.stories && viewItem == subtask.shallow`, grupo `navigation@5`. Não aparece na Sub-task de clone completo, na sem worktree, na de leitura que falhou ou que ainda não chegou, nem na `subtask.running`. Roda na mesma pasta em que o Sync busca o repo: a Reference, quando o git a confirmou como clone, mesmo em alerta; senão, o primeiro worktree do repo na ordem das Stories, inclusive num repo fora da lista de Reference. Do clique até o fim, a Reference em dia e as Sub-tasks com worktree do repo ficam em `unshallowing…` (C3); o fim, a falha e o segundo pedido são os do botão (C4, C11). Enquanto `New session`, `Compare with Reference` e `Add extra repo…` não existem, vem logo depois do `Open in Jira`. Fica fora da paleta de comandos.

| Linha | Itens, na ordem |
|---|---|
| `story` | `Update…`, `Search only in this Story` (ligado, vira `Stop filtering search`), `Close Story` |
| `subtask` | `New session`, `Open in Jira`, `Compare with Reference`, `Add extra repo…`, `Unshallow` (só em clone raso), `Remove worktree` |
| `session` | `Rename session…`, `Forget session` (só em `ended`) |
| `otherFolder` | `Move under a Story…` |

- **Foco, erro, vazio, carregando:** não tem.

## Movimento

Não há animação nossa. As duas únicas coisas que se mexem são do VS Code: o ícone `loading~spin` e a barra de progresso da view. Na captura, o simulador congela as duas.

## Como conferir

1. Rode `pnpm shot`. Sai uma imagem por estado e por tema em `shots/`, com o nome `{cenário}.{dark|light}.png`.
2. Confira cada imagem contra o desenho em texto da tela e contra a tabela do componente: texto exato, ordem das linhas, ícone, cor, botões.
3. Confira as duas imagens de cada cenário: nada pode depender de um tema só.
4. O cenário `test-card` mostra todos os recursos do simulador numa tela. Se ele mudar sem que você tenha mexido no simulador, algo quebrou.

O que a captura prova: o que a camada fina entregou à API do VS Code (textos, ordem, ícones, cores, botões). O que ela não prova: como o VS Code de verdade desenha aquilo, onde corta um texto comprido e o que acontece com o teclado. Por isso todo critério de peça nativa é verificado por teste da camada fina, e a captura é apoio.

O simulador desenha hoje a activity bar, as views com suas linhas e a barra de progresso delas, as abas do editor, a status bar, os avisos e a confirmação. Ainda não desenha o seletor (C12), o menu de contexto (C14) nem a coluna do Claude (C9): a feature que primeiro precisar de um deles acrescenta ao simulador.
