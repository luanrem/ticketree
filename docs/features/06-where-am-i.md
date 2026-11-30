# 06: Where am I

## O que é

Com um arquivo aberto, você vê no topo da sidebar todas as cópias dele: a da Reference e a de cada worktree daquele repo. Um clique abre outra cópia ou compara com a Reference. É para pular entre cópias, não para bater o olho.

## Como deve ser

- O contêiner do Ticketree ganha a view `Where am I`, a primeira das três.
- A view acompanha a aba ativa e muda a cada troca de aba.
- A primeira linha é `activeFile`: o caminho relativo ao repo, com a descrição `in {repo}`.
- Dentro dela há uma linha por cópia que existe daquele mesmo caminho naquele mesmo repo: uma `copySubtask` por worktree, em ordem de número da Sub-task, e por último a `copyReference`. Cópia em que o arquivo não existe não vira linha.
- A `copySubtask` da aba ativa começa com `this tab`. Toda `copySubtask` diz `differs from REF` ou `same as REF`, comparando o conteúdo dela com o da Reference.
- A `copyReference` mostra `{defaultBranch} · up to date`. Quando ela é a aba ativa, a descrição começa com `this tab`.
- Os botões são os do C4: na `copySubtask`, "Open" e "Compare with Reference"; na `copyReference`, "Open".
- "Compare with Reference" abre um diff com a Reference à esquerda e a cópia à direita.
- Quando o arquivo ativo é de uma Sub-task e existe na Reference, o título do editor ganha dois botões: abrir o mesmo arquivo na Reference e comparar com a Reference.
- Numa aba de diff, vale o arquivo do lado direito.
- Arquivo que não é de ninguém, ou nenhuma aba aberta: a view fica sem linhas, com o texto de view vazia do C10.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] O manifesto declara a view de id `ticketree.whereAmI` e nome `Where am I`, antes de `ticketree.stories`. (teste da camada fina)
- [ ] Com `src/late-fee.ts` do worktree de `ACME-101` ativo, a primeira linha é do tipo `activeFile`, com o rótulo `src/late-fee.ts` e a descrição `in billing-api`. (teste da camada fina, com o sandbox)
- [ ] Nesse caso, dentro dela há duas linhas, nesta ordem: uma `copySubtask` de rótulo `101`, ícone `circle-filled` na cor `ticketree.storyBlue` e descrição `this tab · differs from REF`; e uma `copyReference` de rótulo `REF`, ícone `lock` e descrição `main · up to date`. (teste da camada fina, com o sandbox)
- [ ] Com o mesmo arquivo aberto pela Reference, a `copyReference` tem a descrição `this tab · main · up to date` e a `copySubtask` tem `differs from REF`. (teste da camada fina, com o sandbox)
- [ ] Duas cópias com o mesmo conteúdo dão `same as REF`; com um byte de diferença, `differs from REF`. (teste do núcleo)
- [ ] Com dois worktrees do mesmo repo, as duas `copySubtask` aparecem em ordem crescente de número, antes da `copyReference`. (teste do núcleo)
- [ ] Com `src/late-fee.test.ts` ativo, que só existe no worktree, há uma linha só dentro de `activeFile`: a `copySubtask` de `101`, com a descrição `this tab` e sem o botão "Compare with Reference". Não há `copyReference`. (teste da camada fina, com o sandbox)
- [ ] A `copySubtask` tem os botões `go-to-file` "Open" e `diff` "Compare with Reference", nessa ordem. A `copyReference` tem só `go-to-file` "Open". (teste da camada fina)
- [ ] "Open" na `copyReference` pede ao VS Code para abrir o arquivo da Reference. "Compare with Reference" pede um diff com a Reference à esquerda e o arquivo do worktree à direita. (teste da camada fina)
- [ ] Com o `spec.md` da Story `ACME-100` ativo, ou sem nenhuma aba, a view não tem linhas e a mensagem dela é `Open a file from a repo to see its copies.` (teste da camada fina)
- [ ] Trocar a aba ativa de um arquivo de `ACME-101` para um de `ACME-201` faz a view anunciar a mudança, e a leitura seguinte traz `in web-app`. (teste da camada fina, com a troca de aba imitada)
- [ ] Os dois comandos do título do editor só ficam disponíveis quando o arquivo ativo é de uma Sub-task e existe na Reference. Com um arquivo da Reference ativo, não ficam. (teste da camada fina)
- [ ] O simulador tem o cenário `where-am-i`, e `pnpm shot` grava as duas imagens dele, com a view preenchida como no desenho da sidebar do `DESIGN.md`. (captura do simulador)

## Decisões já tomadas

- A view fica no topo porque muda a cada troca de aba e responde à pergunta principal do autor: de quem é este arquivo.
- Ela é o quinto sinal, não o primeiro: serve para pular entre cópias e comparar. Quem responde de relance são a aba, a cor com sigla e a status bar (feature 02).
- A Reference é a resposta fixa para "isto é da default?", porque fica sempre na default e não se edita (ADR 0001).
- A view é uma árvore nativa (ADR 0002).
- Ter cópias de Stories diferentes abertas ao mesmo tempo é o normal. Nada aqui gera aviso.

## Testing Decisions

- **Cópias de um arquivo (núcleo):** uma função que recebe o dono do arquivo ativo, o modelo das Stories e um port de sistema de arquivos, e devolve as cópias com o resultado da comparação. Testada com port em memória.
- **Cópias para linhas (núcleo):** função pura, testada por tabela contra os tipos `activeFile`, `copySubtask` e `copyReference` do C4.
- **A view e os comandos (camada fina):** testados com a imitação do `vscode`: campos das linhas, mensagem de view vazia, reação à troca de aba e os pedidos de abrir e de diff.
- **Com arquivos de verdade (adaptador):** um teste contra o sandbox, com o arquivo modificado de `ACME-101` e o arquivo novo.
- **Não se testa:** o editor de diff do VS Code e o desenho dos botões no título do editor.
- **Só o dono testa à mão:** no VS Code de verdade, conferir que a view acompanha abas de diff e que os botões aparecem no título do editor.

## Em aberto (para o grill)

1. **O que a linha `REF` mostra quando a Reference não está em dia ou está em alerta?** O `DESIGN.md` só traz `up to date`. Recomendação: atrás da default do remoto, `{defaultBranch} · ↓{n}`; em alerta, o motivo do alerta (`on a Sub-task branch`, `local changes`).
2. **Ícones e textos dos dois botões do título do editor.** Não estão no `DESIGN.md`. Recomendação: `go-to-file` "Open in Reference" e `diff` "Compare with Reference", acrescentados ao C7.
3. **Arquivo que só existe no worktree.** Recomendação: a `copySubtask` mostra `this tab · not in REF`, em vez de só `this tab`.
4. **"Open" mantém a posição do cursor?** Recomendação: sim, abre a outra cópia na mesma linha.

## Fora do escopo

- Os três sinais de relance: rótulo da aba, cor com sigla e status bar (feature 02).
- Cópias de Sub-tasks com mais de um repo (`extra-repo.md`).
- Comparar duas Sub-tasks entre si, sem a Reference no meio.
- Botões no título do editor para arquivo da Reference.

## Depende de

- `01-stories-tree`: o modelo das Stories e dos worktrees.
- `02-file-identity`: saber de quem é o arquivo ativo, e a cor da Story.
- `03-reference`: a lista de repos de Reference e o estado de cada uma.
