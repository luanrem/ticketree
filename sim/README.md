# O simulador

Uma página web que imita a janela do VS Code e desenha o que a extensão registrou. É o que `pnpm shot` fotografa. Não é o produto e não vai dentro da extensão (ADR 0002).

## Como funciona

1. `sim/vscode/` é uma imitação do módulo `vscode`. No build do simulador e nos testes, `import ... from 'vscode'` resolve para ela.
2. Um cenário (`sim/scenarios/`) monta o palco e chama a camada fina de verdade (`src/vscode`), com ports de exemplo no lugar dos adaptadores. Os ports de exemplo ficam em `sim/ports/`; o do disco é montado de `fixtures/workspace/` (a mesma pasta que o sandbox copia), mais as pastas dos worktrees que o sandbox cria, cada uma com um arquivo (para o disco dizer o que é arquivo e o que é pasta nas siglas); o do git (`example-git.ts`) confirma essas pastas como raiz de worktree e diz a branch e o estado (`↓`, `⇣`, `↑`, `●`) de cada uma. As duas listas, o estado e o arquivo de cada worktree vêm de `example-worktrees.ts`. O do `gh` (`example-gh.ts`) responde pela branch, em qualquer pasta, com as saídas gravadas de `fixtures/gh`, e com a lista vazia (sem PR) para uma branch sem gravação; um cenário pode dar, pelo nome do repo (a última pasta do worktree), o erro com que ele falha para todo worktree daquele repo, como o `pr-status` faz com `shared-types`; serve também aos testes que ligam a extensão no sandbox. O relógio (`manual-clock.ts`) só anda quando o teste manda `advance`; um cenário o deixa parado, e o git de exemplo diz que todos os repos foram buscados na hora em que ele começa (`EXAMPLE_NOW`), para a busca automática não abrir um ciclo ao ligar; um cenário ou teste diz outra hora, ou `never`. Um teste que abre a extensão num git de verdade (o sandbox, onde um clone nunca foi buscado) o embrulha com `fetchedAt` (`fetched-at.ts`), que diz a mesma coisa. Um teste em que o relógio passa de 15 minutos usa `recordingFetches` (do mesmo arquivo): cada busca grava a hora do relógio, como o `FETCH_HEAD`, `failed` quando a busca falhou; assim a hora que o item mostra, e de que o ciclo seguinte conta, é a da busca que o teste fez, e o teste vê só o que montou. Um teste de quando o git não roda usa `createFailingGit(detalhe)` (`failing-git.ts`): uma porta do git que falha em tudo com o texto dado, e que diz que uma pasta não é repositório para a lista de Reference. O disco vivo (`live-disk.ts`) é o disco dos testes da camada fina que mudam os arquivos enquanto a extensão roda: relê a cada chamada o registro de arquivos que o teste muda, grava nele o que a extensão escreve e as pastas que ela cria, sobre o disco do workspace de exemplo ou outro que o teste der, e falha ao criar pasta, ao listar ou ao gravar um caminho, desde o momento em que o teste liga a falha. O `sizeOf` dos discos soma os bytes dos arquivos da pasta, sem seguir link, e o do disco de exemplo dá o tamanho do exemplo de um worktree que tem um (`bytes` em `example-worktrees.ts`: `ACME-101` mede 420 MB, `440401920` bytes). Para o Remove worktree, o git de exemplo tira o worktree da lista e deixa a branch no clone, onde o `branch -d` apaga a de `ACME-101`, igual à do remoto, e recusa a de `ACME-201` como não mesclada (tem commits não enviados); a lista dos ignorados (`ignored`) e a pasta do clone saem dos dados do exemplo. Um teste que liga a extensão num sandbox de pasta temporária a liga com `createTurnedOn()` (`sim/turned-on.ts`), e no `afterAll` chama `turnOff()` antes de apagar a pasta: ele descarta as `subscriptions` de cada extensão ligada, como o VS Code faz ao desligá-la, e espera o trabalho que ela deixou rodando (`workFinished` da API de teste). A janela de cada teste também é desligada no fim do próprio teste, com `turnOff()` num `afterEach` do grupo, antes de o teste seguinte limpar a imitação (`host.reset()`) e abrir a dele: assim nenhum aviso nem linha do canal de saída de uma janela cai no teste seguinte. Um grupo em que uma janela aberta uma vez serve a vários testes a liga com um `createTurnedOn()` só dele e a desliga no `afterAll` desse grupo. Nesse grupo, a limpeza da imitação antes de cada teste apaga os avisos e o canal de saída; por isso o preparo do grupo guarda, no fim, o que o teste confere (uma cópia dos avisos e se o canal foi aberto), e o teste confere o que foi guardado. Apagar a pasta com a extensão ainda ligada falha com `ENOTEMPTY` quando ela ainda grava no sandbox; o teste de `src/vscode/turn-off.test.ts` mostra isso com um `git` cujo `merge-tree` demora (`scripts/slow-merge-tree.ts`, em Node, por isso fora de `sim/`).
3. `sim/host/snapshot.ts` lê o que foi registrado na imitação e devolve dados puros: views, linhas, status bar, avisos, abas.
4. `sim/host/render.ts` desenha esses dados. Não decide nada.

Um teste da camada fina usa os passos 1 a 3 e confere os dados. A captura usa os quatro. Por isso o que o teste confere é o que a imagem mostra.

## O que ele desenha hoje

A activity bar com o contador, as views com linhas (ícone, cor, destaque, descrição, cor de decoração, sigla, botões no foco, a linha selecionada por `TreeView.reveal`), o texto de view vazia, as abas do editor com rótulo (o que `workbench.editor.customLabels.patterns` produz), cor, sigla e cadeado (o que `files.readonlyInclude` cobre, com a regra do padrão relativo à pasta do workspace), a barra de progresso de uma view (parada, pelo `window.withProgress` de uma view), a status bar, os avisos, a confirmação, o seletor de `window.createQuickPick` aberto no alto da janela (o título, o texto de ajuda na caixa vazia, as opções com a descrição, o item marcado (`activeItems`) e a barra do indicador de ocupado, parada) e a caixa de `window.showInputBox`, no mesmo lugar: o título, o campo com o texto digitado (ou o valor com que abriu, ou o texto em cinza), o texto de ajuda embaixo do campo e a mensagem de validação embaixo, com a borda de informação, de aviso ou de erro (`--vscode-inputValidation-*`, em `sim/theme.css`). Com mais de um seletor aberto, desenha o último; a caixa de texto só se desenha sem seletor aberto. Como o teste não digita, o cenário que captura uma caixa a abre com `host.untilInputBox` e digita nela, sem confirmar, com `host.typeInInputBox(caixa, texto)`: a caixa guarda o texto e a mensagem que o `validateInput` dá para ele (`typed` e `message` em `host.inputBoxes`). A cor de decoração e a sigla, das linhas e das abas, são as que a imitação guarda por endereço, como o VS Code guarda (`sim/vscode/decorations.ts`): cada provedora é perguntada uma vez por endereço, e de novo só pelos endereços que o evento `onDidChangeFileDecorations` dela trouxe, ou por todos quando o evento vem sem endereço. Uma provedora que lança erro ou rejeita não dá decoração naquela captura, e a falha não fica guardada: a captura seguinte pergunta de novo, como o VS Code. Para os testes, o mesmo arquivo pede a decoração de um endereço a todas as provedoras na hora, sem o que está guardado (`askDecorations`), e junta os endereços que os avisos de troca trazem (`listenToChangedAddresses`). Uma troca que a extensão não avisa não aparece na captura, como não aparece no VS Code. Um cenário que captura um seletor espera por ele com `host.untilQuickPick`, que devolve o primeiro seletor aberto que mostra o que o cenário quer, agora ou quando ele mudar.

Ainda não desenha: o menu de contexto e a coluna do Claude com as abas de terminal. A feature que primeiro precisar de um deles acrescenta aqui, no mesmo pull request.

## Acrescentar um cenário

1. Crie `sim/scenarios/nome.ts` exportando um `Scenario`. O `id` vira o nome do arquivo de imagem.
2. No `setup`, use `host` para montar o palco (pastas, configurações, abas abertas com `host.openTab`, que aceita os tipos de entrada de aba do VS Code e troca a ativa com `host.activateTab`) e chame a função de início da extensão.
3. Sem `manifest`, o cenário usa o `package.json` da extensão: as views, os menus e as cores de verdade.
4. Para mostrar os botões de uma linha, liste a linha em `hover`.
   A linha que a extensão revela fica selecionada, com os botões à mostra, como no VS Code.
   Para mostrar aberta uma linha que começa fechada (como o grupo `up to date`), liste-a em `opened`: a captura a desenha como o usuário a veria depois de abri-la.
5. Acrescente o cenário à lista de `sim/scenarios/index.ts`.
6. Rode `pnpm shot` e abra as duas imagens.

## Acrescentar um pedaço da API

A imitação tem só o que o Ticketree usa. Ao precisar de mais:

1. Implemente em `sim/vscode/` como a documentação do VS Code descreve, guardando o estado em `state.ts`.
2. Se um teste ou cenário precisa agir como o usuário ou ler o resultado, exponha isso em `host.ts`.
3. Se aparece na tela, leve para o snapshot e para o desenho.
4. Escreva o teste junto, em `sim/host/snapshot.test.ts` ou num arquivo ao lado.

## O cartão de teste

O cenário `test-card` mostra todos os recursos do simulador, sem código do produto. Se a imagem dele mudar sem que alguém tenha mexido em `sim/`, algo quebrou.

## Limites

As cores do tema em `sim/theme.css` foram copiadas de memória dos temas Dark Modern e Light Modern. A captura prova o que foi entregue à API, não como o VS Code desenha.
