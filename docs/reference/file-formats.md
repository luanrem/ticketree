# Os arquivos que a extensão lê e os que ela grava

Os exemplos estão em `fixtures/workspace/z-tickets/`, no formato que as skills do autor gravam. A extensão lê esses arquivos com tolerância: o que não achar fica em branco, e nenhum arquivo malformado derruba a árvore.

## O layout

```
<workspace root>/
  billing-api/                  Reference, na default branch
  web-app/                      Reference
  z-tickets/                    Stories folder (ticketree.storiesFolder)
    GLOSSARY.md                 glossário de domínio das skills; não é lido
    .ticketree/                 state folder: um dos lugares em que a extensão grava
      story-colors.json         a cor de cada Story
      doc-links.json            o link do doc de cada Story
      titles.json               o título digitado de cada Story e de cada Sub-task
      pr-branches.json          o repo e a branch guardados de cada Sub-task registrada por PR ou por uma branch
      primary-repos.json        o repo principal de cada Sub-task com um extra repo
      vscode-settings.json      o que a extensão gravou nas configurações do VS Code
    ACME-100/                   Story
      ticket.md                 issue file
      spec.md  notes-*.md  docs/adr/…    notas
      ACME-101/                 Sub-task
        ticket.md               issue file
        tickets/01-….md         plan tickets
        billing-api/            worktree, na branch da Sub-task
        web-app/                worktree extra, quando há (o principal vem de primary-repos.json; sem entrada, é o primeiro em ordem alfabética)
    OPS-7/                      não é Story: vai para "Other folders"
```

## O que ela lê

### Issue file (`ticket.md`)

Escrito por uma skill, a partir do rastreador. A primeira linha é `Fetched from Jira on <data>`. Depois vêm, nesta ordem, `Key`, `Type`, `Parent`, `Status`, `Assignee`, `Sprint`, `Summary`, e as seções de descrição, critérios, comentários, Sub-tasks, links e anexos.

A extensão usa só cinco campos e a data. Quem busca a issue e grava este arquivo é o Claude Code, a pedido do usuário, por uma skill ou pelo prompt de `docs/prompts/fetch-issue.md`. A extensão nunca consulta o rastreador, e funciona sem o arquivo. O formato exato de cada linha não é fixo, então vale a primeira linha que começar com o nome do campo, com ou sem negrito, seguida de dois-pontos: `Summary: x`, `**Summary:** x`. O formato real dos arquivos do autor **não foi conferido**; o dos fixtures usa negrito.

| Campo | Vira |
|---|---|
| `Summary` | o título na linha da Story, enquanto a chave não tem título digitado (`titles.json`, abaixo) |
| `Status` e a data da primeira linha | a segunda linha do tooltip: `In Progress, as of 2026-11-20` |
| `Type` | o que decide se a pasta é uma Story: vale quando é um dos tipos de `ticketree.storyIssueTypes` |
| `Key`, `Parent` | conferência; não aparecem na tela |

### Plan ticket (`tickets/NN-slug.md`)

Escrito por uma skill, um por arquivo, numerado em ordem de dependência.

```markdown
# 01: Calculate the late fee of an overdue invoice

**Repo:** `billing-api`

**Sub-task:** `ACME-101` (Story `ACME-100`)

**What to build:** …

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Returns zero on the due date

**Done:** 2026-11-21, ACME-101: calculate the late fee
```

| Linha | Vira |
|---|---|
| `# 01: …` | o título, que o tooltip da linha `Plan` mostra: a primeira linha com texto, sem os `#` e os espaços do começo (`01: Calculate the late fee of an overdue invoice`). Sem linha com texto, o título é o nome do arquivo |
| `**Repo:**` | o repo de uma Sub-task que ainda não tem worktree |
| `**Blocked by:**` | o bloqueio: `None…` é livre; um número (`01: …`) é um plan ticket da mesma Sub-task; um caminho (`../ACME-101/tickets/02-….md`) é de outra Sub-task; texto livre é tratado como travado. Como a linha é lida, abaixo |
| `**Done:** <data>, <mensagem>` | feito, e a mensagem de commit sugerida. Só existe depois de implementado; as skills a gravam no fim do arquivo, mas ela vale em qualquer lugar. Como a linha é lida, abaixo |
| `**Status:**` | nada. Nenhuma skill lê nem altera essa linha |

"Feito" quer dizer que a mudança ficou staged. Não quer dizer comitado, enviado nem publicado.

Plan ticket é só o arquivo direto na pasta de plano cujo nome são dois dígitos, um hífen e o resto, terminando em `.md` (sem contar maiúsculas na extensão): `01-calculate-late-fee.md` é; `README.md`, `01-notes.txt`, `1-intro.md` e uma subpasta `05-old/` não são. O número do plan ticket são os dois dígitos do nome, como estão escritos.

**A linha de feito.** O plan ticket está feito quando alguma linha, sem os espaços do começo, começa com o marcador de feito, em qualquer lugar do arquivo. Vale com recuo (`   **Done:** 2026-11-21`) e sem nada depois do marcador (`**Done:**` sozinho). O marcador só vale no começo da linha: uma frase que cita `**Done:**` no meio do texto não conta.

**A linha de bloqueio.** É a primeira linha que, sem os espaços do começo, começa com o marcador de bloqueio; o texto dela é o que vem depois do marcador, sem os espaços de fora. Ela é lida assim:

1. Sem linha de bloqueio, o plan ticket não tem bloqueio.
2. Um texto que começa com `none`, em qualquer caixa, sozinho ou seguido de algo que não é letra, também não tem bloqueio: `None (can start immediately)`, `none` e `NONE.` contam; `Nonetheless …` não.
3. Senão, o texto é dividido nas vírgulas e nos pontos e vírgulas. Em cada pedaço, sem os espaços de fora e sem as crases de fora: se começa com dois dígitos que não são seguidos de outro dígito, é um bloqueio pelo plan ticket desse número do mesmo plano; senão, se termina em `.md` (sem contar maiúsculas na extensão, como no nome do plan ticket: `../ACME-101/tickets/02-x.MD` conta) e não tem espaço, é um bloqueio pelo arquivo desse caminho, como está escrito, que parte da pasta da Sub-task; senão, o pedaço não traz bloqueio (é título ou texto).
4. Uma linha de bloqueio de que nenhum pedaço traz bloqueio é texto livre (`waiting for the design review`), e trava.

| Texto depois do marcador | Bloqueios |
|---|---|
| `None (can start immediately)` | nenhum |
| `01: Rotate logs older than 30 days` | o `01`; o `30` do título não conta |
| `01: Calculate the late fee, 03: Round the late fee` | o `01` e o `03` |
| `01: Calculate the late fee, rounded per invoice` | o `01`; o pedaço sem número é do título |
| `01: Update README.md` | o `01`; o pedaço começa com número |
| `` `../ACME-101/tickets/02-expose-late-fee-in-api.md` `` | o arquivo `../ACME-101/tickets/02-expose-late-fee-in-api.md` |
| `waiting for the design review` | texto livre, trava |

**O bloqueio pelo caminho.** O caminho parte da pasta da Sub-task do plan ticket que o escreve, com `/` entre as pastas: `../ACME-101/tickets/02-expose-late-fee-in-api.md`, na `ACME-102`, é o `02` de `ACME-101`. Ele fica liberado quando aquele arquivo existe e tem a linha de feito, julgada pelo mesmo marcador de feito dos plan tickets, mesmo que o trabalho de lá esteja só staged. Travam:

- o arquivo que não existe;
- o arquivo que existe e não se lê;
- o caminho absoluto (`/…`, `\…` ou com letra de drive, `C:…`);
- o caminho que, em algum ponto, sai da pasta das Stories (`../../../README.md`, a partir de uma Sub-task), mesmo que volte para dentro dela depois.

O arquivo do caminho absoluto e do que sai da pasta das Stories não é lido.

O que cada bloqueio trava, e qual é o próximo plan ticket, está no `DESIGN.md` (C4, "Plano").

Os três marcadores e o nome da pasta são configuráveis (ver `settings.md`).

### O que vem do `git` e do `gh`

Branch, atrasos, alterações e clone raso vêm do `git`, no worktree. Número, título, estado e checagens do PR vêm do `gh`, no formato de `fixtures/gh/`. Os comandos estão em `git-commands.md`.

## O que ela grava

Quatro lugares, e mais nenhum (ADR 0009).

### A state folder (`.ticketree/`, dentro da Stories folder)

Guarda o que não existe em outro arquivo: a cor de cada Story, o link do doc de cada Story, o repo e a branch guardados de cada Sub-task registrada por PR ou por uma branch, o repo principal de cada Sub-task com um extra repo, as entradas de configuração do VS Code que são da extensão, e o estado de cada sessão.

Regras do formato, para a feature que criar cada arquivo:

- JSON, um arquivo por assunto, com um campo `version` no topo.
- Chaves pela issue key inteira (`ACME-100`), nunca pela short key.
- Arquivo ausente ou ilegível vale como vazio; a extensão não apaga o que não entende.
- O estado das sessões é gravado pelo hook, um arquivo por sessão, e lido pela extensão. Quem grava e quem lê nunca escrevem no mesmo arquivo.
- Nada de token, senha ou conteúdo de conversa.

A feature que cria um arquivo novo aqui descreve os campos nesta página, no mesmo pull request.

#### `story-colors.json`

A cor de cada Story, dada uma vez e gravada. A pasta `.ticketree` e o arquivo só são criados quando há uma cor para gravar: num workspace sem Stories, nada é criado.

```json
{ "version": 1, "colors": { "ACME-100": "blue", "ACME-200": "purple" } }
```

| Campo | O que é |
|---|---|
| `version` | `1`. Outra versão torna o arquivo ilegível |
| `colors` | objeto da issue key inteira para a cor, que é `blue`, `purple`, `teal` ou `pink` (os nomes de `StoryColor`) |

- A cor de uma Story cuja pasta sumiu continua no arquivo, e a Story volta com ela quando a pasta reaparece.
- Arquivo ausente vale como vazio, sem aviso. Arquivo ilegível (JSON inválido, `version` desconhecida, `colors` que não é objeto, cor que não é uma das quatro) dá o aviso `Could not read the Story colors.`; a extensão nunca o apaga nem o reescreve, e dá as cores em memória até a janela fechar.
- Gravação que falha dá o aviso `Could not save the Story colors.`; as cores continuam em memória e a próxima leitura tenta gravar de novo.

#### `doc-links.json`

O link do doc de cada Story, que a linha `Doc` da Story mostra e abre (C4 do `DESIGN.md`). A extensão grava o arquivo pelo "Set doc link…" da linha (C12), e ele também se edita à mão; uma edição aparece na leitura seguinte da árvore. A pasta `.ticketree` e o arquivo só são criados quando há um link para gravar.

```json
{ "version": 1, "links": { "ACME-100": { "url": "https://docs.example/late-fees", "name": "Late fees design" } } }
```

| Campo | O que é |
|---|---|
| `version` | `1`. Outra versão torna o arquivo ilegível |
| `links` | objeto da issue key inteira da Story para o link |
| `url` | o endereço. O "Set doc link…" grava sem os espaços de fora, e a extensão lê assim também: um endereço editado à mão com espaços em volta é lido sem eles, sem aviso, e a próxima gravação o escreve sem eles. Vale quando, sem os espaços, começa com `http://` ou `https://`, sem contar maiúsculas, e tem site depois: a mesma regra do endereço-base (`ticketree.issueUrlBase`) |
| `name` | o nome, sem os espaços de fora; `""` quando ficou em branco, e então a linha mostra o site do endereço (o `hostname` que o `URL` dá: `docs.example`) |

- O link de uma Story só aparece nela; o de uma Story cuja pasta sumiu fica no arquivo e volta com a pasta.
- Arquivo ausente vale como sem links, sem aviso. Arquivo ilegível (JSON inválido, `version` desconhecida, `links` que não é objeto, link que não é objeto, link sem `url` de texto, `name` que não é texto, `url` que não vale pela regra acima) dá o aviso `Could not read the doc links.`, a cada leitura da árvore enquanto a falha durar, e toda Story mostra `not set`. A extensão nunca o apaga nem o reescreve: "Set doc link…" repete o aviso e não abre as caixas.
- "Set doc link…" relê o arquivo antes de gravar, e grava só a Story do clique: os links das outras, inclusive os de Stories cuja pasta sumiu, ficam como estavam. Endereço vazio apaga o link; apagar o último deixa `"links": {}`, sem apagar o arquivo. Apagar um link que o arquivo não tem não grava nada.
- Gravação que falha dá o aviso `Could not save the doc link.`, e a linha `Doc` fica como estava antes do clique.

#### `titles.json`

O título digitado ("typed title" no `GLOSSARY.md`) de cada Story e de cada Sub-task, que vale no lugar do `Summary` do issue file enquanto existe (C4 do `DESIGN.md`, "O título que vale"). A extensão grava o arquivo pelo "Set title…" da linha (C12), e ele também se edita à mão; uma edição aparece na leitura seguinte da árvore. A pasta `.ticketree` e o arquivo só são criados quando há um título para gravar.

```json
{ "version": 1, "titles": { "ACME-400": "Late fee rules", "ACME-302": "Export totals" } }
```

O arquivo é escrito com dois espaços de recuo e uma quebra de linha no fim, como `doc-links.json`.

| Campo | O que é |
|---|---|
| `version` | `1`. Outra versão torna o arquivo ilegível |
| `titles` | objeto da issue key inteira da Story ou da Sub-task para o título, que é texto |

- Só vale a chave exata: `acme-400` não acha a Story `ACME-400` e fica no arquivo, sem aviso. O título de uma Story ou Sub-task cuja pasta sumiu fica no arquivo e volta a valer com a pasta. "Other folders" não lê o arquivo: o título de `OPS-7` nele não muda a linha.
- A extensão lê cada título sem os espaços das pontas, como o "Set title…" o grava. Um título vazio, ou só com espaços, vale como sem título, sem aviso, e fica no arquivo como `""` até outra gravação da mesma chave. Um título à mão com quebra de linha vale como está escrito.
- Arquivo ausente vale como sem títulos, sem aviso. Arquivo ilegível (JSON inválido, algo que não é objeto, `version` desconhecida, `titles` que não é objeto, título que não é texto) dá o aviso `Could not read the titles.`, a cada leitura da árvore enquanto a falha durar, e as linhas ficam com o `Summary`. A extensão nunca o apaga nem o reescreve: "Set title…" repete o aviso e não abre a caixa.
- "Set title…" relê o arquivo antes de gravar, e muda só a chave do clique: as outras entradas, inclusive as de pastas que sumiram, ficam como a leitura as deu. Texto vazio apaga a entrada; apagar o último título deixa `"titles": {}`, sem apagar o arquivo. Apagar um título que o arquivo não tem não grava nada, e um arquivo ausente não é criado por isso.
- Gravação que falha dá o aviso `Could not save the title.`, e a linha fica como estava antes do clique.

#### `pr-branches.json`

O repo e a branch pelos quais uma Sub-task foi registrada ("PR branch" no `GLOSSARY.md`): os do PR, ou os do endereço de uma branch ("Branch address"), por chave inteira da Sub-task. O arquivo tem o mesmo nome e a versão `1` nos dois casos. A linha da Sub-task sem worktree mostra o repo guardado (C4 do `DESIGN.md`, "Repo da `subtask`"), e o Start propõe os dois: o repo guardado vem marcado no passo do repo e, com ele escolhido, a branch vem em primeiro no passo da branch, se o PR não vem de fork e o remoto ainda a tem (C12 do `DESIGN.md`). O arquivo também se edita à mão; uma edição aparece na leitura seguinte da árvore. A pasta `.ticketree` e o arquivo só são criados quando há uma entrada para gravar.

```json
{
  "version": 1,
  "subtasks": {
    "ACME-201": { "repo": "web-app", "branch": "ACME-201-invoice-filters" },
    "ACME-302": { "repo": "billing-api", "branch": "ACME-302-export-totals" }
  }
}
```

A primeira entrada veio do endereço de um PR; a segunda, do endereço de uma branch (`https://github.example/acme/billing-api/tree/ACME-302-export-totals`).

| Campo | O que é |
|---|---|
| `version` | `1`. Outra versão torna o arquivo ilegível |
| `subtasks` | objeto da issue key inteira da Sub-task para a entrada |
| `repo` | o nome do repo no endereço do PR (`/{dono}/{repo}/pull/…`) ou no da branch (`/{dono}/{repo}/tree/…`), sem conferir com a lista de Reference. Texto |
| `branch` | a branch do PR, como o `gh` a nomeia (`headRefName`); ou a do endereço da branch, tudo o que vem depois de `/tree/` até um `?` ou `#`, sem a barra do fim e com os códigos `%XX` traduzidos. Texto |
| `fork` | opcional: `true` quando o PR vem de fork (`isCrossRepository` do `gh`), e então a branch não vem em primeiro no Start, porque a de mesmo nome no remoto é outra. A gravação escreve `"fork": true` só na entrada de fork; a do próprio repo, e a de uma branch, saem sem o campo. Na leitura, sem o campo ou com `false`, não é fork, e um `false` lido sai sem o campo na próxima gravação |

- O repo da linha vale nesta ordem: a pasta do worktree, o repo guardado, o do primeiro plan ticket.
- Uma entrada nova da mesma chave troca a que existe; as outras ficam como estão no arquivo, relido antes de gravar. A entrada de uma Sub-task cuja pasta sumiu fica no arquivo e volta a valer quando a pasta volta.
- Quando a entrada se grava e o que vinha depois falha, a extensão a tira de novo: relê o arquivo e põe de volta a entrada da mesma chave que havia, ou tira a chave. Se a gravação criou o arquivo, ele fica com `"subtasks": {}`.
- Arquivo ausente vale como sem entradas, sem aviso. Arquivo ilegível (JSON inválido, `version` desconhecida, `subtasks` que não é objeto, entrada que não é objeto, `repo` ou `branch` que não é texto, `repo` ou `branch` em branco, vazio ou só com espaços, `fork` que não é `true` nem `false`, checado depois do repo e da branch) dá o aviso `Could not read the saved repos and branches.`, a cada leitura da árvore enquanto a falha durar, e as linhas mostram o repo como se o arquivo não existisse. A extensão nunca o apaga nem o reescreve.
- Gravação que falha dá o aviso `Could not save the repo and branch of {chave}.`

#### `primary-repos.json`

O repo principal de cada Sub-task ("Primary repo" no `GLOSSARY.md`), por chave inteira da Sub-task: o da primeira linha dela na árvore, quando a pasta da Sub-task tem mais de um worktree (C4 do `DESIGN.md`, "Sub-task com dois worktrees"). O arquivo também se edita à mão; uma edição aparece na leitura seguinte da árvore. A pasta `.ticketree` e o arquivo só são criados quando há uma entrada para gravar, e uma entrada só é gravada pelo Add extra repo, quando a Sub-task ainda não tem uma: o Start não grava nada aqui.

```json
{
  "version": 1,
  "subtasks": {
    "ACME-101": "billing-api"
  }
}
```

| Campo | O que é |
|---|---|
| `version` | `1`. Outra versão torna o arquivo ilegível |
| `subtasks` | objeto da issue key inteira da Sub-task para o nome do repo principal, que é o nome da pasta do worktree. Texto, não em branco |

- A leitura percorre a pasta da Sub-task inteira: toda pasta que o git confirma como worktree, fora a pasta de plano, é um worktree da Sub-task. O principal é o repo da entrada, quando o worktree dele existe; sem entrada, ou com o worktree da entrada sumido, o primeiro em ordem alfabética; com um worktree só, ele. Os outros são os extras, em ordem alfabética.
- O `Add extra repo…` grava a entrada antes de criar o worktree extra, e só quando a Sub-task ainda não tem uma: o principal que a regra dá na hora, isto é, o primeiro em ordem alfabética entre os worktrees que ela já tem. O arquivo é lido de novo logo antes da gravação, e as outras entradas ficam como estão. Quando a criação do worktree falha, a entrada sai de novo do arquivo; se era a única, o arquivo fica com `"subtasks": {}`, que se lê como sem entrada. Um arquivo ilegível nunca é gravado: o Add para antes dos passos.
- A entrada fica quando o worktree principal ou a pasta da Sub-task somem, e volta a valer quando a pasta volta.
- Arquivo ausente vale como sem entradas, sem aviso. Arquivo ilegível (JSON inválido, `version` desconhecida, `subtasks` que não é objeto, repo que não é texto, repo em branco, vazio ou só com espaços) dá o aviso `Could not read the primary repos.`, a cada leitura da árvore enquanto a falha durar, e as linhas seguem a regra de quem não tem entrada. Ele nunca é lido pela metade: uma entrada que não se entende torna o arquivo todo ilegível. A extensão nunca o apaga nem o reescreve.

#### `vscode-settings.json`

O que a extensão gravou nas configurações do VS Code do workspace, por configuração, para saber quais entradas são dela. A pasta `.ticketree` e o arquivo só são criados quando há uma entrada para registrar. Num workspace sem a pasta das Stories (`ticketree.storiesFolder`), ou com um arquivo com o nome dela, nada é gravado: nem a pasta `.ticketree`, nem o arquivo, nem as duas configurações, e as entradas que elas já têm ficam como estão, porque sem o arquivo a extensão não sabe quais são dela. A leitura seguinte depois de a pasta existir (pelo `Create {pasta}` ou pelo `Choose folder…` do primeiro uso, ou pelo terminal) grava como sempre.

```json
{
  "version": 1,
  "customLabels": {
    "workspace/z-tickets/ACME-100/ACME-101/billing-api/**": "${filename}.${extname} · 101",
    "workspace/billing-api/**": "${filename}.${extname} · REF/billing-api"
  },
  "readonlyInclude": { "billing-api/**": true }
}
```

| Campo | O que é |
|---|---|
| `version` | `1`. Outra versão torna o arquivo ilegível |
| `customLabels` | objeto do padrão de `workbench.editor.customLabels.patterns` para o valor que a extensão gravou nele. É o registro das entradas da extensão: uma por worktree (`{pasta do workspace}/{pasta das Stories}/{Story}/{Sub-task}/{repo}/**`) e uma por Reference (`{pasta do workspace}/{repo}/**`, com o rótulo `${filename}.${extname} · REF/{repo}`) |
| `readonlyInclude` | objeto do padrão de `files.readonlyInclude` para o valor que a extensão gravou nele, `true` ou `false`. Uma entrada por Reference confirmada como repo: `{repo}/**`, relativo à pasta do workspace. Campo da feature 03: o arquivo da feature 02 não o tem |

- Uma entrada está no registro enquanto a configuração do workspace tem, para o mesmo padrão, o valor que a extensão gravou. Valor diferente quer dizer que o usuário mexeu: a entrada sai do registro e passa a ser do usuário. Entrada que sumiu da configuração, com o worktree ainda existindo, volta com o valor da extensão.
- Um padrão que o usuário já tinha posto na configuração, antes de a extensão gravar o dela, não entra no registro: é do usuário.
- A extensão grava primeiro o registro, depois a configuração, e só quando algo mudou.
- A regra de dono vale para as duas configurações, e para o cadeado como para o rótulo: o cadeado da extensão mudado à mão para `false` passa a ser do usuário e continua lá depois de o repo sair da lista; apagado, com a Reference na lista, volta na leitura seguinte; um repo que sai da lista, ou deixa de ser repo, perde as duas entradas, se ainda forem da extensão. Uma entrada do usuário para exatamente `billing-api/**` fica como está e não é registrada.
- Uma parte que não foi lida não tira as entradas dela: com a leitura das Stories falhada, as dos worktrees ficam; com a leitura de uma Reference falhada, as dela ficam, e nenhuma é criada para ela. Um nome da lista que não é repo não ganha nada.
- `readonlyInclude` ausente vale como "nenhum cadeado registrado": é o arquivo da feature 02, e a extensão o completa na primeira gravação.
- Arquivo ausente vale como vazio, sem aviso. Arquivo ilegível (JSON inválido, `version` desconhecida, `customLabels` ou `readonlyInclude` que não é objeto, valor de `customLabels` que não é texto, valor de `readonlyInclude` que não é `true` nem `false`) dá os dois avisos de leitura, `Could not read the tab labels.` e `Could not read the Reference locks.`; a extensão nunca o apaga nem o reescreve e, sem saber quais entradas são dela, não mexe em nenhuma das duas configurações.
- Gravação que falha dá o aviso do assunto: `Could not save the tab labels.` ou `Could not save the Reference locks.`. Se foi a configuração, a próxima leitura vê a entrada registrada e ausente, e grava de novo. Se foi o arquivo, nenhuma das configurações cujo registro mudou é gravada.
- O arquivo é gravado uma vez por leitura, com os dois registros, e as duas configurações uma depois da outra: nunca duas gravações ao mesmo tempo.
- O arquivo acompanha a troca da pasta das Stories (`ticketree.storiesFolder`), com a janela aberta ou fechada. A extensão lembra no `workspaceState` (`ticketree.ownedEntriesFolder`) de qual pasta é o arquivo em uso. Quando a pasta lembrada não é a atual, a leitura seguinte lê o arquivo da pasta lembrada e o junta ao da pasta atual (ausente conta como vazio); onde os dois têm o mesmo padrão com valores diferentes, vale o da pasta lembrada. A junção é gravada na pasta atual mesmo que nada mais mude, e só então a pasta atual passa a ser a lembrada. O arquivo da pasta anterior fica, intocado. Ilegível, ele dá os dois avisos de leitura com o caminho dele, e nada é gravado até ele ser consertado ou apagado; ausente, a leitura segue só com o da pasta atual. Sem a pasta atual, nada é gravado e o arquivo é levado quando ela passar a existir. Sem pasta lembrada (o primeiro uso, ou a primeira abertura depois de atualizar a extensão), nenhum outro arquivo é lido. Levar o arquivo não dá aviso nem linha no canal.

### As configurações do VS Code do workspace

| Configuração do VS Code | Para quê |
|---|---|
| `workbench.editor.customLabels.patterns` | o rótulo das abas: uma entrada por worktree e uma por Reference. Só o nível do workspace; `workbench.editor.customLabels.enabled` a extensão não lê nem grava |
| `files.readonlyInclude` | o cadeado das Reference: uma entrada `{repo}/**` com `true` por Reference confirmada como repo. Só o nível do workspace |
| `files.exclude` ou `search.exclude` | só se o usuário ligar o filtro de busca |

A extensão acrescenta e retira só as entradas dela, e lembra quais são na state folder. As do usuário ficam intocadas.

### O hook de sessão

Um hook na configuração do usuário do Claude Code, instalado uma vez, com consentimento (ADR 0005). As entradas que ele recebe estão em `fixtures/hooks/`.

### O armazenamento interno do VS Code

O quarto lugar (ADR 0009): o `workspaceState` e o `globalState`, para dados, e o `secrets`, para segredos. Guarda só o que a extensão mesma calcula, ou um segredo, nunca algo que o usuário edita. Hoje existem três chaves, todas do `workspaceState` (`docs/reference/vscode-api.md`): `ticketree.lastFetch`, a hora da última busca que contou, em milissegundos; `ticketree.firstRunDone`, `true` quando o resumo do primeiro uso apareceu; e `ticketree.ownedEntriesFolder`, o valor de `ticketree.storiesFolder` (relativo ao workspace root, com `/`) da pasta cujo `vscode-settings.json` a extensão está usando, para levar a anotação numa troca da pasta das Stories.
