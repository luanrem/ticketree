# 06: Where am I

## O que é

Com um arquivo aberto, você vê no topo da sidebar todas as cópias dele: a da Reference e a de cada worktree daquele repo. Um clique abre outra cópia ou compara com a Reference. É para pular entre cópias, não para bater o olho.

## Como deve ser

- O contêiner do Ticketree ganha a view `Where am I`, a primeira das três. Ao lado do nome, o número de cópias: `2 copies`, `1 copy`; com a view vazia, sem texto.
- A view acompanha a aba ativa e muda a cada troca de aba.
- A primeira linha é `activeFile`: o caminho relativo ao repo, com a descrição `in {repo}`.
- Dentro dela há uma linha por cópia que existe daquele mesmo caminho naquele mesmo repo: uma `copySubtask` por worktree, em ordem de número da Sub-task, e por último a `copyReference`. Cópia em que o arquivo não existe não vira linha.
- A `copySubtask` da aba ativa começa com `this tab`. Toda `copySubtask` diz `differs from REF` ou `same as REF`, comparando byte a byte o conteúdo salvo dela com o da Reference, ou `not in REF` quando a Reference não tem o arquivo. Repo sem Reference, ou cópia que não se lê: nada depois de `this tab`.
- A `copyReference` mostra `{defaultBranch} · up to date`. Em alerta, mostra a branch default e o primeiro motivo (`main · local changes`), com o rótulo `REF` na cor Erro e todos os motivos no tooltip; sem default conhecida, só `default branch unknown`. Quando ela é a aba ativa, a descrição começa com `this tab`.
- Os botões são os do C4: na `copySubtask`, "Open" e "Compare with Reference" (só "Open" quando não há cópia da Reference); na `copyReference`, "Open". Clicar numa linha de cópia faz o mesmo que "Open"; clicar na linha do arquivo não faz nada.
- "Open" e "Compare with Reference" abrem na coluna ativa, como prévia, na linha em que está o cursor (na última, se a outra cópia for menor). "Compare with Reference" abre um diff com a Reference à esquerda e a cópia à direita, de título `late-fee.ts (REF ↔ 101)`.
- Quando o arquivo ativo é de uma Sub-task e existe na Reference, o título do editor ganha dois botões, `go-to-file` "Open in Reference" e `diff` "Compare with Reference", que também ficam na paleta de comandos, só quando valem.
- A leitura se atualiza a cada troca de aba, a cada leitura das Stories e da Reference e, em cerca de 1 segundo, quando uma cópia muda no disco.
- Numa aba de diff, vale o arquivo do lado direito.
- Arquivo que não é de ninguém, ou nenhuma aba aberta: a view fica sem linhas, com o texto de view vazia do C10.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] O manifesto declara a view de id `ticketree.whereAmI` e nome `Where am I`, antes de `ticketree.stories`. (teste da camada fina)
- [x] Com `src/late-fee.ts` do worktree de `ACME-101` ativo, a primeira linha é do tipo `activeFile`, com o rótulo `src/late-fee.ts` e a descrição `in billing-api`. (teste da camada fina, com o sandbox)
- [x] Nesse caso, dentro dela há duas linhas, nesta ordem: uma `copySubtask` de rótulo `101`, ícone `circle-filled` na cor `ticketree.storyBlue` e descrição `this tab · differs from REF`; e uma `copyReference` de rótulo `REF`, ícone `lock` e descrição `main · up to date`. (teste da camada fina, com o sandbox)
- [x] Com o mesmo arquivo aberto pela Reference, a `copyReference` tem a descrição `this tab · main · up to date` e a `copySubtask` tem `differs from REF`. (teste da camada fina, com o sandbox)
- [x] Duas cópias com o mesmo conteúdo dão `same as REF`; com um byte de diferença, `differs from REF`. (teste do núcleo)
- [x] Com dois worktrees do mesmo repo, as duas `copySubtask` aparecem em ordem crescente de número, antes da `copyReference`. (teste do núcleo)
- [x] Com `src/late-fee.test.ts` ativo, que só existe no worktree, há uma linha só dentro de `activeFile`: a `copySubtask` de `101`, com a descrição `this tab · not in REF` e sem o botão "Compare with Reference". Não há `copyReference`. (teste da camada fina, com o sandbox)
- [x] A `copySubtask` tem os botões `go-to-file` "Open" e `diff` "Compare with Reference", nessa ordem. A `copyReference` tem só `go-to-file` "Open". (teste da camada fina)
- [x] "Open" na `copyReference` pede ao VS Code para abrir o arquivo da Reference. "Compare with Reference" pede um diff com a Reference à esquerda e o arquivo do worktree à direita. (teste da camada fina)
- [x] Com o `spec.md` da Story `ACME-100` ativo, ou sem nenhuma aba, a view não tem linhas e a mensagem dela é `Open a file from a repo to see its copies.` (teste da camada fina)
- [x] Trocar a aba ativa de um arquivo de `ACME-101` para um de `ACME-201` faz a view anunciar a mudança, e a leitura seguinte traz `in web-app`. (teste da camada fina, com a troca de aba imitada)
- [x] Os dois comandos do título do editor só ficam disponíveis quando o arquivo ativo é de uma Sub-task e existe na Reference. Com um arquivo da Reference ativo, não ficam. (teste da camada fina)
- [x] O simulador tem o cenário `where-am-i`, e `pnpm shot` grava as duas imagens dele, com a view preenchida como no desenho da sidebar do `DESIGN.md` e o mouse sobre a linha `101`. (captura do simulador)

## Decisões já tomadas

- A view fica no topo porque muda a cada troca de aba e responde à pergunta principal do autor: de quem é este arquivo.
- Ela é o quinto sinal, não o primeiro: serve para pular entre cópias e comparar. Quem responde de relance são a aba, a cor com sigla e a status bar (feature 02).
- A Reference é a resposta fixa para "isto é da default?", porque fica sempre na default e não se edita (ADR 0001).
- A view é uma árvore nativa (ADR 0002).
- Ter cópias de Stories diferentes abertas ao mesmo tempo é o normal. Nada aqui gera aviso.

## Testing Decisions

- **Cópias de um arquivo (núcleo):** uma função que recebe o dono do arquivo ativo, o modelo das Stories, as Reference confirmadas e o port do disco, e devolve as cópias com o resultado da comparação, byte a byte (`readFileCopies`). Testada com port em memória.
- **Cópias para linhas (núcleo):** função pura (`buildCopiesView`), testada por tabela contra os tipos `activeFile`, `copySubtask` e `copyReference` do C4. A linha de destino do cursor (`targetLine`) e a chave de contexto do topo do editor também são do núcleo.
- **A view e os comandos (camada fina):** testados com a imitação do `vscode`: campos das linhas, mensagem de view vazia, reação à troca de aba e os pedidos de abrir e de diff.
- **Com arquivos de verdade (adaptador):** um teste contra o sandbox, com o arquivo modificado de `ACME-101` e o arquivo novo.
- **Não se testa:** o editor de diff do VS Code e o desenho dos botões no título do editor. Nenhum teste novo dentro do VS Code de verdade.
- **Só o dono testa à mão:** no VS Code de verdade, conferir que a view acompanha abas de diff, que os botões aparecem no título do editor, que "Open" e "Compare with Reference" caem na linha do cursor como prévia e que o rótulo `REF` fica vermelho em alerta. Está em `docs/validation/06-where-am-i.md` e em `docs/reference/manual-checks.md`.

## Decisões do planejamento

O planejamento (SOF-79) respondeu os quatro itens que estavam em aberto e propôs uma opção para cada escolha que o documento não fazia. O dono decidiu em dois cartões de perguntas em 2026-12-01 e seguiu a recomendação em todas as respostas, menos uma: o cabeçalho da view (a 7), onde escolheu mostrar o número de cópias no lugar de deixá-lo sem texto.

1. **Reference em alerta (era o item 1 do grill):** a linha `REF` mostra a branch default e o primeiro motivo (`main · local changes`, `main · on a Sub-task branch`), sem contar o atraso da Reference (`↓{n}`), que chega com o Sync (`docs/features/09-sync.md`). Sem default conhecida, só `default branch unknown`. `up to date` tem o sentido da view `Reference`: na default e sem alteração local.
2. **Com a Reference em alerta**, o rótulo `REF` fica vermelho (cor Erro, por decoração), o ícone continua `lock` e o tooltip traz todos os motivos, um por linha, como a linha dela na view `Reference`.
3. **Arquivo que não existe na Reference (era o item 3):** `this tab · not in REF` na aba ativa, e `not in REF` numa cópia que não é a da aba ativa. Não há linha `REF` nem botão "Compare with Reference".
4. **Repo sem Reference** (fora da lista, pasta que não é repo, ou leitura da Reference que falhou): só as cópias dos worktrees, sem `differs/same/not in REF`, sem botão de comparar e sem os botões do topo do editor.
5. **A linha do arquivo ativo** tem o ícone do tipo do arquivo e, por apontar para ele, a sigla, a cor da Story e a letra do Git, como as linhas `changedFile`.
6. **Tooltip da `copySubtask`:** a chave inteira e o título (`ACME-101 [billing-api] Calculate late fees`), o mesmo texto da sigla na aba e da status bar.
7. **Cabeçalho da view:** o número de cópias, a `REF` inclusive (`2 copies`, `1 copy`); com a view vazia, sem texto. Foi a única resposta diferente da recomendação.
8. **A linha do arquivo ativo fica sempre aberta** e reabre a cada troca de aba, mesmo que o usuário a tenha fechado.
9. **Desempate:** duas Sub-tasks de mesmo número vêm pela chave inteira, em ordem alfabética (`ACME-101` antes de `OPS-101`).
10. **Desenho da sidebar:** no `DESIGN.md`, os botões `[Open] [Compare]` passam da linha `REF` para a linha `101`, e o cenário mostra o mouse sobre a `101`.
11. **Botões do topo do editor (era o item 2):** `go-to-file` "Open in Reference" e `diff` "Compare with Reference", como o C7 já dizia.
12. **Esses dois comandos ficam na paleta**, só quando valem, e a extensão não define atalho.
13. **O clique** numa linha de cópia faz o mesmo que "Open"; o clique na linha do arquivo não faz nada.
14. **Os botões aparecem em toda linha de cópia**, inclusive na da aba ativa e na `same as REF`, para a linha não mudar de forma.
15. **A posição do cursor (era o item 4):** "Open" e "Compare with Reference", das linhas e do topo do editor, levam à linha do cursor; se a outra cópia tiver menos linhas, a última; sem editor de texto ativo, a primeira. O cursor vai para o começo da linha.
16. **Onde abrem:** na coluna ativa, como aba de prévia, que segue `workbench.editor.enablePreview`.
17. **Título da aba do diff:** `late-fee.ts (REF ↔ 101)`.
18. **A atualização pelo disco** reaproveita os vigias que já existem e compara o que está salvo.
19. **Cópia que não se lê:** fica sem `differs/same`, sem aviso na tela; o erro vai só para o canal de saída `Ticketree`, como `{caminho do arquivo}: {primeira linha do erro}`.
20. **Onde testar:** as regras no núcleo; a view, os botões, a paleta, o clique, a prévia, o cursor e a atualização com a imitação do VS Code; os arquivos de verdade contra o sandbox; a tela no cenário `where-am-i`. O que só o dono confere vai para o roteiro.

Consequências diretas das respostas:

- A comparação é byte a byte, como o critério "um byte de diferença" pede: o port do disco ganhou a leitura em bytes (`tryReadBytes`).
- O id da linha `activeFile` leva um número de trecho que muda a cada troca de arquivo ativo, inclusive na volta a um arquivo que já esteve ativo (A → B → A), e não muda numa nova leitura do mesmo arquivo: o VS Code guarda o "fechado" pelo id.
- O vigia dos worktrees passou a avisar também quando um arquivo muda sem mudar o `●`, como salvar de novo um arquivo já alterado.
- Com a Reference que só vale confirmada, a leitura dela que falhou deixa o repo sem Reference na view.
- A `copySubtask` sem cópia da Reference tem o `contextValue` `copySubtask.noReference`, o único jeito de o VS Code esconder um botão de linha.
- Os dois comandos do topo do editor têm ids próprios (`ticketree.openInReference`, `ticketree.compareWithReference`), separados dos das linhas (`ticketree.openCopy`, `ticketree.compareCopy`), porque os das linhas recebem uma `Row`. Os das linhas ficam fora da paleta.
- "Linha 2" é a segunda linha do editor, `line: 1` na API.
- Os dois textos do canal de saída que não vêm da leitura de uma cópia (`Could not read the copies of the active file: …`, quando a leitura inteira falha, e `Could not set the context of the buttons at the top of the editor: …`) estão no C11 do `DESIGN.md`.

Escolhas que o dono pode pedir para trocar:

- Que a seleção do `vscode.diff` e o `activeTextEditor` caiam no lado direito do diff não está confirmado (`docs/reference/vscode-api.md`); se a validação mostrar o contrário, é um ticket de correção.
- Uma Reference fora da default é comparada como está no disco: `differs/same` diz a diferença com a pasta da Reference, não com a default do remoto.

## Em aberto (para o grill)

Os quatro itens do grill foram respondidos (ver "Decisões do planejamento"). Sobraram três dúvidas, achadas na revisão dos tickets. Nenhuma foi decidida; só o dono decide, e só viram ticket se ele pedir.

1. **Arquivo de alguém que não tem nenhuma cópia** (a aba de um arquivo recém-apagado): a spec diz que ela não tem linha da própria cópia, mas não diz o que a view mostra. Hoje a linha `activeFile` fica sem filhas e o cabeçalho sem texto. Está certo, ou a view deve ficar vazia, com `Open a file from a repo to see its copies.`?
2. **Arquivo que existe na Reference, mas a Reference não se lê:** os botões do topo do editor aparecem (a chave de contexto fica verdadeira). O documento não decide este caso.
3. **Erro de "Open" ou "Compare with Reference":** se `vscode.open` ou `vscode.diff` falha (o arquivo foi apagado depois da leitura), o erro não passa pelo C11, ao contrário do "Open diff" da feature 05. O `DESIGN.md` não diz o que fazer.

## Fora do escopo

- Os três sinais de relance: rótulo da aba, cor com sigla e status bar (feature 02).
- Cópias de Sub-tasks com mais de um repo (`22-extra-repo`).
- Comparar duas Sub-tasks entre si, sem a Reference no meio.
- Botões no título do editor para arquivo da Reference.
- Contar quantos commits a Reference está atrás do remoto (`↓{n}` na linha `REF`): é do Sync (`docs/features/09-sync.md`).
- Comparar o que está no editor sem salvar.
- Aviso na tela quando uma cópia não se lê.
- Atalho de teclado definido pela extensão.

## Depende de

- `01-stories-tree`: o modelo das Stories e dos worktrees.
- `02-file-identity`: saber de quem é o arquivo ativo, e a cor da Story.
- `03-reference`: a lista de repos de Reference e o estado de cada uma.
