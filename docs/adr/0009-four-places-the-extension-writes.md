# 0009: A extensão grava em quatro lugares

Substitui o item 4 do ADR 0006. O resto do 0006 continua valendo.

## Contexto

O ADR 0006 diz que a extensão grava em três lugares e mais nenhum: a state folder, as configurações do workspace e o hook de sessão. A feature 10 precisou guardar a hora da última busca que contou, para o item Busca mostrá-la quando nenhum repo alcança o remoto e para ela sobreviver a reabrir a janela. Essa hora não existe em arquivo nenhum do usuário nem do repo: o `FETCH_HEAD` de uma busca que falha é vazio. Ela foi para o `workspaceState`, que é um quarto lugar, e o ADR e a regra 20 do `CODING_STANDARDS.md` não o previam. Sem o ADR dizendo isso, o próximo agente ou desfaz uma gravação legítima ou barra outra.

## Decisão

A extensão grava em quatro lugares e mais nenhum:

1. a state folder, dentro da Stories folder;
2. as configurações do VS Code do workspace;
3. o hook de sessão, na configuração do usuário do Claude Code;
4. o armazenamento interno que o VS Code dá à extensão: o de dados (`workspaceState` e `globalState`) e o de segredos (`secrets`).

O quarto guarda só o que a extensão mesma calcula, ou um segredo. Nunca algo que o usuário edita: o que o usuário edita fica num arquivo que ele vê (o primeiro e o segundo lugar). Hoje só a hora da última busca vai nele, no `workspaceState`.

## Por quê

- O `workspaceState` é por workspace, não aparece em arquivo nenhum e o VS Code o apaga junto com o workspace: serve ao que é só da extensão e que não vale um arquivo na Stories folder.
- O `secrets` é o lugar que o ADR 0008 já aponta para o dia em que a extensão precisar guardar um segredo.
- Deixar de fora o que o usuário edita mantém uma fonte só para cada informação (ADR 0006): nada que ele muda à mão fica escondido num armazenamento que ele não abre.

## Consequências

- Quem acrescentar uma chave no armazenamento interno confere antes se ela é calculada pela extensão. Se o usuário pode editá-la, ela vai para a state folder ou para as configurações.
- Perder o armazenamento interno não perde trabalho: a extensão volta a calcular o que guardava. No caso da hora da última busca, perdê-la só pesa quando nenhum repo alcança o remoto: se algum repo conta, a hora vem do `FETCH_HEAD` e o item mostra `fetched {n} min ago` sem precisar do que estava guardado. Quando nenhum repo conta, o item mostra `not fetched yet` até uma busca dar certo.
- A regra 20 do `CODING_STANDARDS.md` fala em quatro lugares e cita este ADR. O arquivo do ADR 0006 não muda, como manda o índice.

## Emenda (feature 13): o que o git muda nos repos

A decisão acima não muda: os quatro lugares continuam os únicos onde a extensão guarda dados dela. Fica escrito aqui, para ninguém tomar por um quinto lugar, o que o git muda nos repos do usuário quando a extensão o roda, a pedido do usuário (Pull, Sync) ou da fila (busca automática, avanço da Reference). Não são dados da extensão: são o trabalho normal do git.

- **A busca** (Sync e busca automática) grava refs, objetos e `FETCH_HEAD` no clone, na Reference ou na pasta de um worktree, que dividem o mesmo clone.
- **O avanço da Reference**, que roda na fila depois de cada busca, muda os arquivos e o commit da Reference, só por fast-forward.
- **O Pull** muda os arquivos e a branch do worktree, só por fast-forward.
- **A prévia de conflito** grava objetos soltos na pasta de objetos do clone (`merge-tree --write-tree`). Não muda arquivo, índice, branch nem `HEAD`.

## Emenda (feature 18): a pasta da Story

A decisão acima não muda. O botão "Add a Story…" cria, a pedido do usuário, a pasta vazia da Story na pasta das Stories (`z-tickets/ACME-400`), e a pasta das Stories também, quando ela ainda não existe. Essas pastas não são um quinto lugar: são o que o usuário pediu, como as mudanças do git da emenda da feature 13. A extensão não grava nada dentro da pasta da Story: o issue file, a spec e as notas são das skills.

## Emenda (feature 19): a pasta da Sub-task

A decisão acima não muda. O botão "Add existing Sub-task…" da linha da Story cria, a pedido do usuário, a pasta vazia da Sub-task dentro da pasta da Story (`z-tickets/ACME-300/ACME-302`). Ela não é um quinto lugar: é o mesmo que o usuário faria no Explorer, e a pasta é dele, como a da Story da emenda da feature 18. A extensão não cria a pasta da Story que sumiu nem grava nada dentro da pasta da Sub-task.

## Emenda (feature 20): o Start

A decisão acima não muda. O Start roda o git no clone da Reference, a pedido do usuário, e o git cria o worktree, com a pasta dele dentro da pasta da Sub-task (`z-tickets/ACME-100/ACME-102/web-app`), e a branch no clone: a nova, ou, numa branch do remoto, a local que a rastreia, depois de acrescentar a linha de busca dela à configuração do clone (`git remote set-branches --add`), uma vez só, e de buscá-la. São o trabalho normal do git, como as mudanças da emenda da feature 13, e não um quinto lugar de dados da extensão. A extensão não grava nada dentro da pasta do worktree.

Quando a criação falha, o Start tira o que aquele clique criou, e só isso. Antes de criar, ele anota o que já existe: alguma coisa com o nome do repo na pasta da Sub-task e a branch no clone. Na falha, o git tira o worktree que registrou (`git worktree remove --force`), com a pasta dele, quando a pasta não existia antes; uma pasta que o git não registrou e que não existia antes é apagada. Depois o git apaga a branch (`git branch -D`), quando ela não existia antes. Uma pasta vazia com o nome do repo que existia antes, e que o git leva junto com o worktree que não consegue criar, é criada de novo, vazia como era. O que existia antes do clique não é tocado: um nome de branch que o clone já tem, ou uma pasta com arquivos, o git recusa antes de criar qualquer coisa. A linha de busca que o clique acrescentou também sai (`git config --fixed-value --unset remote.origin.fetch <linha>`), na falha da busca da branch ou da criação; uma linha que já estava lá antes do clique fica. O `origin/<branch>` que uma busca bem-sucedida deixa fica no clone.

## Emenda (feature 21): a instalação

A decisão acima não muda. A extensão roda, a pedido do usuário, o comando de instalação do repo dentro do worktree (`yarn install --frozen-lockfile` em `billing-api`): pelo botão `Install`, ou logo depois de um Start que dá certo, no worktree novo (`npm ci` no de `ACME-102`). Roda no shell do sistema e com a pasta do worktree como pasta de trabalho. O que o comando grava, as dependências, a pasta gerada dos hooks (`.husky/_`) e o `core.hooksPath` que o Husky grava no clone, é do comando, como o que o git grava na emenda da feature 13, e não um quinto lugar de dados da extensão. A extensão não grava nada ali por conta própria, e uma instalação que falha não desfaz nada.

## Emenda (feature 23): o primeiro uso

A decisão acima não muda. O quarto lugar guarda, além da hora da última busca, que o primeiro uso do workspace foi feito: `ticketree.firstRunDone`, no `workspaceState`, gravado quando o resumo do primeiro uso aparece. É algo que a extensão mesma calcula, por workspace, e perdê-lo só faz o resumo aparecer de novo uma vez. A frase "Hoje só a hora da última busca vai nele", acima, passa a valer com essa chave também.

O botão `Create {pasta}` do aviso `No Stories folder found in this workspace.` cria, a pedido do usuário, a Stories folder vazia no workspace root (`z-tickets`), com as pastas de cima que faltam quando o valor de `ticketree.storiesFolder` tem `/`. Ela não é um quinto lugar: é o que o usuário pediu, como a pasta das Stories que o "Add a Story…" cria na emenda da feature 18. O `Choose folder…` não cria nada: grava a pasta escolhida em `ticketree.storiesFolder`, nas configurações do workspace, o segundo lugar.

Como a decisão não muda, emendar não fere a regra do índice ("para mudar uma decisão, escreva uma nova").

## Emenda (correções da feature 23): a pasta da anotação em uso

A decisão acima não muda. O quarto lugar guarda também `ticketree.ownedEntriesFolder`, no `workspaceState`: a pasta das Stories cujo `vscode-settings.json` (a anotação das owned entries) a extensão está usando, com o valor de `ticketree.storiesFolder` como era. É algo que a extensão mesma calcula, por workspace, e perdê-lo só faz a troca seguinte da pasta das Stories passar sem levar a anotação. A frase "Hoje só a hora da última busca vai nele", acima, passa a valer com essa chave também.

## Emenda (feature 25): o Update point e o Update

A decisão acima não muda. O quarto lugar guarda também `ticketree.updatePoints`, no `workspaceState`: por caminho de worktree, a branch, o commit de antes do Update e, depois de concluído o merge, o commit de merge, para o "Undo update". É algo que a extensão mesma calcula, o usuário não o edita, e perdê-lo só faz o Undo não aparecer. A frase "Hoje só a hora da última busca vai nele", acima, passa a valer com essa chave também.

O Update, o "Abort update", o "Finish update" e o "Undo update" mudam, a pedido do usuário, os arquivos, o índice e a branch do worktree: um merge da `origin/{default}`, o `merge --abort`, o `commit --no-edit` e a volta da branch ao commit de antes (`read-tree` e `update-ref`). São o trabalho normal do git, como o Pull na emenda da feature 13, e não um quinto lugar de dados da extensão. O que o usuário faz com o botão a extensão faz; uma sessão do Claude Code continua sem poder comitar nem mesclar (ADR 0007).
