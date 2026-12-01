# 05: Changed files

## O que é

Ao abrir uma Sub-task na árvore, você vê os arquivos que têm alteração naquele worktree, e um clique mostra o diff de cada um. É o jeito de conferir o que uma sessão deixou pronto sem sair da sidebar.

## Como deve ser

- Dentro da linha `subtask`, depois de `branch`, `pr` e `plan`, há uma linha `changedFile` para cada arquivo com alteração não comitada, staged ou não.
- As linhas ficam em ordem alfabética do caminho.
- O rótulo é o caminho relativo ao repo. O ícone é o do arquivo. A letra do Git (`M`, `A`, `D`) é o VS Code que põe, porque a linha aponta para o arquivo de verdade.
- A lista tem exatamente os arquivos que o `●{n}` conta: os mesmos, na mesma quantidade.
- Arquivo ignorado pelo git nunca aparece.
- Arquivo apagado aparece com o caminho que tinha.
- O botão da linha é `diff` "Open diff". Ele abre o diff daquele arquivo: de um lado a versão do último commit da branch, do outro o arquivo como está no disco. Arquivo novo abre com o lado antigo vazio.
- Worktree sem alteração não tem nenhuma linha `changedFile`.
- A lista se atualiza junto com os indicadores: quando um arquivo muda no worktree e quando a janela volta a ter foco.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] A Sub-task `ACME-101` tem exatamente duas linhas `changedFile`, depois da linha `branch`, com os rótulos `src/late-fee.test.ts` e `src/late-fee.ts`, nessa ordem. (teste da camada fina, com o sandbox)
- [x] Cada uma dessas linhas tem o tipo `changedFile`, a descrição vazia, aponta para o arquivo dentro do worktree e tem um botão só, de ícone `diff` e tooltip `Open diff`. (teste da camada fina)
- [x] A Sub-task `ACME-202`, sem alteração local, não tem nenhuma linha `changedFile`. (teste do adaptador, com o sandbox)
- [x] O número de linhas `changedFile` de um worktree é igual ao número do `●{n}` da mesma linha `subtask`. (teste do núcleo)
- [x] Um terceiro arquivo de `ACME-101` modificado sem ir para o stage aparece como terceira linha, igual às outras duas. (teste do adaptador, com o sandbox)
- [x] Um arquivo criado no worktree e coberto pelas regras de ignorar do repo não aparece. (teste do adaptador, com o sandbox)
- [x] Um arquivo rastreado que foi apagado aparece com o caminho antigo. (teste do adaptador, com o sandbox)
- [x] "Open diff" em `src/late-fee.ts` pede ao VS Code um editor de diff com a versão do último commit à esquerda e o arquivo do worktree à direita. (teste da camada fina)
- [x] "Open diff" em `src/late-fee.test.ts`, que é novo, pede um diff com o lado esquerdo vazio. (teste da camada fina)
- [x] Abrir o diff não altera nenhum arquivo nem o stage do worktree. (teste do adaptador, com o sandbox)
- [x] Depois que um arquivo novo é alterado e o vigia de arquivos avisa, a linha dele aparece sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [x] O simulador tem o cenário `changed-files`, e `pnpm shot` grava as duas imagens dele, com as duas linhas de `ACME-101` visíveis. (captura do simulador)

## Decisões já tomadas

- Os arquivos ficam dentro da Sub-task. O desenho pede "`●4` e os arquivos ao expandir".
- A letra do Git vem do VS Code. Linha de árvore que aponta para um arquivo de verdade herda as marcas dele, e a extensão não reinventa essa marca.
- Staged e não staged aparecem do mesmo jeito. No fluxo do autor quem põe no stage é a sessão, e o que importa é o que ainda não virou commit.
- O worktree fica dentro da pasta da Sub-task (ADR 0001), então todo caminho mostrado é relativo ao repo.
- O git é chamado por linha de comando (ADR 0008). Os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **Estado para lista de arquivos (núcleo):** função pura que recebe o estado do worktree e devolve as linhas em ordem. Testada por tabela, incluindo arquivo apagado e arquivo renomeado.
- **Leitura dos arquivos alterados (adaptador):** testada contra o sandbox, com os dois arquivos staged de `ACME-101` e com alterações que o próprio teste cria.
- **Linhas e botão (camada fina):** testadas com a imitação do `vscode`, conferindo os campos da linha e o pedido de diff feito ao VS Code.
- **Não se testa:** o editor de diff do VS Code, e a letra do Git, que é dele.
- **Só o dono testa à mão:** conferir no VS Code de verdade se a letra do Git aparece nas linhas de um worktree que fica numa pasta funda.

## Decisões do planejamento

O planejamento (SOF-74) respondeu os quatro itens que estavam em aberto e propôs uma opção para cada escolha que o documento não fazia. O dono decidiu em dois cartões de perguntas em 2026-11-30 e seguiu a recomendação em todas as respostas, menos uma: o título da aba do diff (a 10).

1. **Letra do Git em worktree numa pasta funda:** confiar que o VS Code a põe nas linhas. A conferência vai para o roteiro de validação; se a letra não aparecer, um ticket de correção pede ao Git do VS Code para abrir cada worktree.
2. **O clique na linha** abre o diff, igual ao botão.
3. **O diff compara com o último commit** da branch, não com o stage.
4. **Arquivo novo que o git ainda não acompanha** entra na lista, com a mesma regra do `●` da feature 04.
5. **Renomeado e posto no stage:** uma linha, com o nome novo; o diff põe o caminho antigo do último commit à esquerda e o arquivo novo à direita. Renomear sem stage: duas linhas, como o `●`.
6. **Arquivo apagado:** o diff mostra o último commit à esquerda e o lado direito vazio.
7. **O lado esquerdo é lido pela própria extensão**, com o git, e não pelo Git do VS Code.
8. **A lista e o `●` saem da mesma leitura do git**, feita uma vez só.
9. **Ordem:** alfabética do caminho inteiro, sem diferenciar maiúsculas, com a regra das outras listas.
10. **Título da aba do diff:** `late-fee.ts · 101 (last commit ↔ disk)`. O dono escolheu este no lugar do recomendado, `late-fee.ts · 101 (Working Tree)`. O mesmo título vale para arquivo novo, apagado e renomeado.
11. **A linha do arquivo não tem tooltip próprio.**
12. **Se a extensão não conseguir ler o último commit:** aviso de erro `Could not open the diff of src/late-fee.ts in billing-api (101).` com `Show output`; o canal de saída `Ticketree` recebe o caminho do worktree e a primeira linha do erro; o diff não abre.
13. **O lado do último commit vai ao VS Code byte a byte**, para binário e outras codificações aparecerem como em qualquer diff do VS Code.
14. **"Open diff" fica fora da paleta de comandos**, porque rodado de lá ele não saberia qual arquivo abrir.
15. **O diff abre numa aba de prévia**, que segue `workbench.editor.enablePreview`.
16. **As linhas mostram também a sigla da Sub-task e a cor da Story**, como no Explorer. O dono confere no roteiro qual cor vence.
17. **Onde cada critério é verificado:** a regra no núcleo; a leitura do git e o byte a byte contra o sandbox; as linhas, o pedido de diff, o aviso de erro, a prévia e a paleta com a imitação do VS Code; a sigla na captura e no roteiro. O editor de diff e a letra do Git só o dono.

Consequências diretas das respostas:

- O `localChanges` do `WorktreeStatus` deixou de ser um número e virou a lista de `ChangedFile`; o `●` conta a lista. Um worktree cuja leitura falhou fica sem `●` e sem linhas.
- O `status` passou a usar `-z`, para os nomes chegarem como são. A contagem não mudou.
- Byte a byte pediu um provedor de arquivos somente leitura (`registerFileSystemProvider`), no esquema `ticketree-commit`, e não um provedor de texto.
- Para o aviso sair antes de qualquer aba, o comando lê o último commit antes de pedir o diff.
- Se o lado esquerdo é vazio decide o código do `status`, não a saída do git, porque um caminho fora do último commit sai 128, como uma falha.
- "Open diff" é o primeiro comando da extensão (`ticketree.openDiff`).

Escolhas que o dono pode pedir para trocar:

- Sem conversão: num repo com `core.autocrlf` ou Git LFS, o lado esquerdo é o que o commit guarda, e o diff pode marcar todas as linhas ou mostrar o ponteiro do LFS. Se o dono vir isso, é um ticket de correção.
- Uma aba de diff restaurada depois de recarregar a janela pode abrir antes de a extensão ligar (`onStartupFinished`) e mostrar erro no lado esquerdo. Se aparecer na validação, é um ticket de correção.
- Que a letra do Git apareça num worktree numa pasta funda, e qual cor vence na linha, só se confere no VS Code de verdade. Está em `docs/reference/manual-checks.md` e no roteiro `docs/validation/05-changed-files.md`.

## Em aberto (para o grill)

Os quatro itens do grill foram respondidos (ver "Decisões do planejamento"). Sobrou uma dúvida, achada na implementação:

1. **Arquivo copiado (`C` no `git status`): abre diff, e de que lado?** A tabela do diff tem quatro casos (alterado, novo, apagado, renomeado) e o planejamento não falou de cópia. Dá para ler de duas formas: como renomeado (esquerdo é o último commit pelo caminho de origem da cópia, direito é o arquivo novo no disco), ou como novo posto no stage (esquerdo vazio, direito é o arquivo no disco). Hoje `C` não tem diff, nem o arquivo em conflito (que é de `update.md`). Ninguém decidiu sobre a cópia; é o dono quem decide, e só vira ticket se ele pedir.

## Fora do escopo

- A marca `2 sessions` na descrição (`shared-file-marker.md`).
- Os arquivos em conflito durante um Update (`update.md`).
- Pôr e tirar arquivo do stage, descartar alteração e comitar.
- Limitar a lista quando houver centenas de arquivos.

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `04-worktree-status`: a leitura do estado e o recálculo.
