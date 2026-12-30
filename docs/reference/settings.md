# Configurações e identificadores

Tudo o que é convenção do autor é configuração, com o valor dele como padrão. Uma configuração entra no manifesto junto com a primeira feature que a usa, com o nome e o padrão desta página. Nome novo entra aqui primeiro.

## Configurações

| Nome | Tipo | Padrão | Para quê | Entra com |
|---|---|---|---|---|
| `ticketree.storiesFolder` | texto | `z-tickets` | A Stories folder, relativa ao workspace root, com `/` entre as pastas. O primeiro uso grava aqui, nas configurações do workspace, a pasta escolhida no `Choose folder…`. | `01-stories-tree` |
| `ticketree.storyIssueTypes` | lista de textos | `["Story"]` | Os tipos de issue que contam como Story, como estão no issue file. A comparação ignora maiúsculas e minúsculas. | `01-stories-tree` |
| `ticketree.referenceRepos` | lista de textos | `[]` | Os repos que são Reference: nomes de pastas do workspace root. O primeiro uso, o `Ticketree: Run setup again` e o botão `Choose repos…` gravam aqui, nas configurações do workspace, a lista confirmada no seletor `Choose Reference repos`, em ordem alfabética. | `03-reference` |
| `ticketree.issueUrlBase` | texto | vazio | O endereço-base de uma issue; a chave vai no fim. Vazio: sem link. | `14-story-links-and-notes` |
| `ticketree.plan.folder` | texto | `tickets` | A pasta dos plan tickets, dentro da Sub-task. | `01-stories-tree` |
| `ticketree.plan.repoMarker` | texto | `**Repo:**` | A linha do plan ticket que diz o repo. | `01-stories-tree` |
| `ticketree.plan.doneMarker` | texto | `**Done:**` | A linha que marca o plan ticket como feito. | `15-plan-progress` |
| `ticketree.plan.blockedByMarker` | texto | `**Blocked by:**` | A linha que diz o que trava o plan ticket. | `15-plan-progress` |
| `ticketree.branchNameTemplate` | texto | `{key}-{slug}` | O nome de uma branch nova: `{key}` é a chave inteira da Sub-task, `{slug}` o começo do título. | `20-start-subtask` |
| `ticketree.installCommands` | objeto de nome de repo para texto | `{}` | O comando de instalação de cada repo, pelo nome do repo, no lugar do que o arquivo de trava dá: `{ "billing-api": "yarn install --frozen-lockfile && yarn build" }`. O comando vazio, ou só com espaços, desliga a instalação do repo. Um valor que não é texto vale como se o repo não estivesse lá. Num repo com as dependências guardadas no git, nada instala, qualquer que seja o valor. | `21-install-and-hooks` |
| `ticketree.commitMessageTemplate` | texto | `{subtaskKey}: {message}` | A mensagem de commit sugerida quando o plano não tem linha de feito de onde tirá-la, ou a escolhida não tem texto: `{subtaskKey}` é a chave inteira da Sub-task e `{message}` vira nada, como `ACME-101: `. O formato que é texto e tem algo além de espaços é usado como foi escrito, com os espaços das pontas (`[{subtaskKey}] ` sugere `[ACME-101] `, com o espaço no fim). Vazio, só com espaços ou que não é texto vale o padrão. | `27-commit` |
| `ticketree.useOwnGitHubLogin` | sim ou não | não | As chamadas da própria extensão ao `git` e ao `gh` usam o login que o usuário fez no `gh`, em vez do token do ambiente: ligada, rodam sem `GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN` e `GITHUB_ENTERPRISE_TOKEN`, e o `git` pede a credencial do `github.com` ao `gh` (duas entradas de configuração no ambiente da chamada, `docs/reference/git-commands.md`). Vale para toda chamada, inclusive as leituras locais e o Push. Vale só nas configurações do usuário e nas do Codespace (`scope` `machine`, e a extensão lê só o valor do usuário): o valor da configuração do workspace é ignorado. Só `true` liga; um valor que não é booleano vale desligada. É lida a cada chamada, e ligar ou desligar não busca de novo. A instalação das dependências, o CLI do Claude e as sessões continuam com o ambiente como vem. | `33-own-github-login` |

O layout das pastas (Story, Sub-task, repo) é fixo na primeira versão (ADR 0001). Torná-lo configurável fica para depois e ainda não tem documento.

## Identificadores

| O quê | Nome |
|---|---|
| Extensão | `ticketree`, com o publicador `luanrem`. Sem licença por enquanto; as duas coisas se revêem na hora de publicar |
| Contêiner na activity bar | `ticketree`, título `Ticketree`, ícone `media/ticketree.svg` |
| Views, nesta ordem | `ticketree.whereAmI` ("Where am I"), `ticketree.stories` ("Stories"), `ticketree.reference` ("Reference") |
| Cores | `ticketree.storyBlue`, `ticketree.storyPurple`, `ticketree.storyTeal`, `ticketree.storyPink` |
| Comandos | `ticketree.` mais o nome do `GLOSSARY.md`: `ticketree.sync`, `ticketree.startSubtask`, `ticketree.addExistingSubtask` |
| Título de comando na paleta | `Ticketree: ` mais o texto do botão: `Ticketree: Sync all repos`. O prefixo vem da `category` `Ticketree` que todo comando do manifesto declara; os botões e os tooltips mostram só o título |
| Tipo de linha (`contextValue`) | os nomes da tabela C4 do `DESIGN.md` |
| Chaves de contexto | `ticketree.` mais um nome em camelCase. `ticketree.issueUrlBaseValid`, verdadeira quando `ticketree.issueUrlBase` é um endereço `http` ou `https` com site, que mostra o `Open in Jira` no menu das Sub-tasks (C14) e muda junto com a configuração |
| Canal de saída | `Ticketree` |
| Esquema de endereço das linhas da árvore | `ticketree` |
| Esquema de endereço do lado esquerdo do diff | `ticketree-commit`. O caminho do endereço é o do arquivo no repo (`/src/late-fee.ts`), para o editor saber a linguagem; a consulta é a pasta do worktree, e sem consulta o lado é vazio. A extensão registra um sistema de arquivos somente leitura (`isReadonly`) para ele |
| Comando do diff | `ticketree.openDiff`, título `Open diff`, ícone `$(diff)`. Fora da paleta de comandos (`menus.commandPalette` com `when: "false"`): precisa da linha em que foi clicado |

## Versões

- VS Code: a partir da 1.90 (`engines.vscode`). O rótulo de aba exige a 1.88.
- A extensão roda do lado do workspace (`extensionKind`), porque precisa do `git` e do disco de onde o código está.
