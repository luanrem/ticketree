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

- [ ] A Sub-task `ACME-101` tem exatamente duas linhas `changedFile`, depois da linha `branch`, com os rótulos `src/late-fee.test.ts` e `src/late-fee.ts`, nessa ordem. (teste da camada fina, com o sandbox)
- [ ] Cada uma dessas linhas tem o tipo `changedFile`, a descrição vazia, aponta para o arquivo dentro do worktree e tem um botão só, de ícone `diff` e tooltip `Open diff`. (teste da camada fina)
- [ ] A Sub-task `ACME-202`, sem alteração local, não tem nenhuma linha `changedFile`. (teste do adaptador, com o sandbox)
- [ ] O número de linhas `changedFile` de um worktree é igual ao número do `●{n}` da mesma linha `subtask`. (teste do núcleo)
- [ ] Um terceiro arquivo de `ACME-101` modificado sem ir para o stage aparece como terceira linha, igual às outras duas. (teste do adaptador, com o sandbox)
- [ ] Um arquivo criado no worktree e coberto pelas regras de ignorar do repo não aparece. (teste do adaptador, com o sandbox)
- [ ] Um arquivo rastreado que foi apagado aparece com o caminho antigo. (teste do adaptador, com o sandbox)
- [ ] "Open diff" em `src/late-fee.ts` pede ao VS Code um editor de diff com a versão do último commit à esquerda e o arquivo do worktree à direita. (teste da camada fina)
- [ ] "Open diff" em `src/late-fee.test.ts`, que é novo, pede um diff com o lado esquerdo vazio. (teste da camada fina)
- [ ] Abrir o diff não altera nenhum arquivo nem o stage do worktree. (teste do adaptador, com o sandbox)
- [ ] Depois que um arquivo novo é alterado e o vigia de arquivos avisa, a linha dele aparece sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [ ] O simulador tem o cenário `changed-files`, e `pnpm shot` grava as duas imagens dele, com as duas linhas de `ACME-101` visíveis. (captura do simulador)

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

## Em aberto (para o grill)

1. **Fato a verificar: a letra do Git aparece em worktree dentro de pasta funda?** O Git do VS Code só abre sozinho os repositórios do primeiro nível, e a detecção de worktrees vem desligada nas versões novas. Se aparecer, nada muda. Se não aparecer, recomendação: a extensão pede ao Git do VS Code para abrir o repositório de cada worktree; se isso poluir o Source Control, a extensão passa a dar a própria letra por decoração.
2. **O clique na linha abre o arquivo ou o diff?** O `DESIGN.md` só define o botão. Recomendação: o clique abre o diff, como na view de Source Control.
3. **O diff compara com o último commit ou com o stage?** Recomendação: com o último commit, porque mostra tudo o que ainda não foi comitado de uma vez.
4. **Arquivo novo não rastreado entra na lista?** É a mesma pergunta do `04-worktree-status`, e a resposta tem de ser a mesma. A feature 04 já decidiu (SOF-68, 2026-11-30): arquivo novo conta no `●`, cada arquivo de uma pasta nova conta, e arquivo ignorado não. Recomendação: entra, com a mesma regra; confirmar com o dono.

## Fora do escopo

- A marca `2 sessions` na descrição (`shared-file-marker.md`).
- Os arquivos em conflito durante um Update (`update.md`).
- Pôr e tirar arquivo do stage, descartar alteração e comitar.
- Limitar a lista quando houver centenas de arquivos.

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `04-worktree-status`: a leitura do estado e o recálculo.
