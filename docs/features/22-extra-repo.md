# 22: Extra repo

## O que é

A regra é um repo por Sub-task. Quando uma Sub-task precisa mexer em um segundo repo, você usa "Add extra repo…" e ela ganha outro worktree, marcado como exceção. A árvore mostra os dois, e a aba de um arquivo do repo extra diz o número da Sub-task e o repo, para não confundir com o principal.

## Como deve ser

- O menu de contexto da linha `subtask` com worktree tem "Add extra repo…".
- O fluxo é o do Start: escolher o repo e depois a branch, existente no remoto ou nova no padrão configurável. A lista de repos traz só os da lista de Reference que a Sub-task ainda não usa.
- O worktree extra nasce dentro da pasta da Sub-task, ao lado do principal, numa pasta com o nome do repo.
- O repo principal da Sub-task é o do primeiro worktree criado. Os outros são extras. Isso fica gravado na state folder. É a recomendação do item 2 de "Em aberto".
- A árvore mostra uma linha `subtask` por worktree, com a mesma short key e o repo de cada um, cada uma com os próprios indicadores, a própria branch e o próprio PR. O principal vem primeiro. É a recomendação do item 1 de "Em aberto".
- Arquivo do repo principal mantém o rótulo de aba com a short key só. Arquivo de repo extra usa a forma de extra repo de C7: short key, barra, repo.
- A sigla e a cor são as mesmas nos dois: são da Sub-task e da Story.
- O item Arquivo da status bar (C8) já diz o repo, então não muda de forma.
- As restrições do Start valem aqui: em clone raso, branch existente fica indisponível.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] O menu de contexto de `ACME-101` tem `Add extra repo…`; o de `ACME-102`, sem worktree, não tem. (teste da camada fina)
- [x] O primeiro passo tem o título `Add extra repo to 101`, o texto de ajuda `Pick the repo` e lista cinco repos: todos os do sandbox menos `billing-api`. (teste da camada fina)
- [x] Escolhido `web-app` com branch nova, passa a existir um worktree de `web-app` dentro da pasta de `ACME-101`, ao lado do de `billing-api`, que continua intacto. (teste do adaptador, com o sandbox)
- [x] Depois disso a Story 100 tem três linhas `subtask`, nesta ordem e com estes rótulos: `101 billing-api`, `101 web-app`, `102 web-app`. (teste da camada fina)
- [x] Cada uma das duas linhas de 101 tem a própria linha filha `branch`, com a branch do worktree dela. (teste da camada fina)
- [x] A state folder guarda `billing-api` como repo principal de `ACME-101`, e isso se mantém depois de reler do zero. (teste do núcleo)
- [x] Uma Sub-task que já tinha dois worktrees antes desta feature, sem registro de principal, tem como principal o primeiro em ordem alfabética. (teste do núcleo)
- [x] Um arquivo `invoice.tsx` do worktree extra tem o rótulo de aba `invoice.tsx · 101/web-app`. (teste do núcleo)
- [x] Um arquivo `late-fee.ts` do worktree principal continua com `late-fee.ts · 101`. (teste do núcleo)
- [x] Os dois arquivos têm a sigla `01` e a mesma cor de Story. (teste da camada fina)
- [x] Com o arquivo do repo extra ativo, o item Arquivo da status bar começa com `$(circle-filled) 101 · web-app`. (teste da camada fina)
- [x] Com os indicadores `↓3 ●2` no principal e nenhum no extra, só a linha `101 billing-api` tem descrição e cor de atenção. (teste do núcleo)
- [x] O simulador tem o cenário `extra-repo-tree`, com as duas linhas de 101 e as duas abas. (captura do simulador)

## Decisões já tomadas

- Um repo por Sub-task é a regra; o repo extra é exceção marcada. O inventário achou uma Sub-task real com branch em dois repos.
- A aba do repo extra diz short key e repo. Só o número deixaria duas abas iguais para arquivos de repos diferentes.
- O worktree extra fica dentro da pasta da Sub-task, como o principal (ADR 0001).
- A cor é da Story e a sigla é da Sub-task, então não mudam com o repo.
- O registro de qual repo é o principal fica na state folder, um dos lugares em que a extensão grava (ADR 0009).
- As sessões da Sub-task continuam dividindo a mesma pasta, agora com dois worktrees dentro (ADR 0004).

## Testing Decisions

- **Principal e extras (núcleo):** função pura sobre os worktrees achados e o registro da state folder, testada por tabela, incluindo o caso sem registro.
- **Rótulo de aba (núcleo):** a função da feature 02 ganha o caso de repo extra, testada por tabela.
- **Linhas da árvore (núcleo e camada fina):** o modelo com dois worktrees vira duas linhas. Testado contra o C4 e a ordem do `DESIGN.md`.
- **Criar o worktree extra (adaptador):** reaproveita o que o Start já testa no sandbox, com o caso de segundo worktree na mesma pasta.
- **Não se testa:** de novo os passos do Start, que já têm os próprios testes.
- **Só o dono testa à mão:** uma Sub-task real com dois repos, conferindo as abas no VS Code de verdade e se a skill de implementação escolhe o worktree certo pelo repo do plan ticket.

## Decisões do planejamento

O planejamento (SOF-391) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-12, num cartão só. A spec (SOF-377) tem o texto completo, com 37 critérios.

1. **A árvore:** uma linha `subtask` por worktree, o principal primeiro, cada uma com a própria branch, o próprio PR, os próprios arquivos alterados, os próprios indicadores e os próprios botões. (Item 1 de "Em aberto".)
2. **O principal:** o repo do primeiro worktree criado, guardado pela extensão em `primary-repos.json`, na state folder. Não muda quando o plano é reescrito. (Item 2 de "Em aberto".)
3. **Marca de extra:** nenhuma além do repo no rótulo. (Item 3 de "Em aberto".)
4. **O plano:** a linha `Plan` só sob o principal.
5. **Três ou mais repos:** os extras depois do principal, em ordem alfabética, sem desenho próprio.
6. **Quando grava:** só no Add extra repo, ao acrescentar o primeiro extra, e só se a Sub-task ainda não tem entrada. Uma Sub-task de um repo só não tem registro; a que já tinha dois sem registro usa o primeiro em ordem alfabética. O Start não grava nada.
7. **A cópia que sobrou:** quando só sobra a do extra, ela vale como principal e a aba dela é `invoice.tsx · 101`. O registro continua guardado: se o principal voltar, volta a ser o principal. Se o registrado sumiu e sobram dois, vale o primeiro em ordem alfabética.
8. **O arquivo:** `primary-repos.json`, com `version` e `subtasks`, no molde de `doc-links.json` e `pr-branches.json`. Arquivo ilegível dá o aviso `Could not read the primary repos.` a cada leitura da árvore, e o Add para sem reescrever o arquivo.
9. **O menu:** `Add extra repo…` nas duas linhas da Sub-task, menos na que está ocupada. A Sub-task sem cópia nunca o tem. A API só esconde item de menu pelo tipo da linha, então o item continua no menu mesmo sem repo para acrescentar.
10. **Sem repo para acrescentar:** o seletor abre vazio, com `No other repo to add`.
11. **O repo proposto:** o primeiro repo escrito nos plan tickets, na ordem do plano, que a Sub-task ainda não usa; sem nenhum, nada marcado.
12. **Os passos:** iguais aos do Start, mudando só o título, `Add extra repo to 101`, com o texto de ajuda `Pick the repo`. O que mudar no Start muda aqui junto.
13. **Enquanto cria:** a linha clicada gira e diz `adding web-app…`; no fim, a linha nova aparece embaixo, sem aviso de sucesso. Um segundo Add na mesma Sub-task enquanto o primeiro roda não faz nada.
14. **Botões de cada linha:** Pull e `Sync this repo` agem só na cópia daquela linha, e só a linha que puxa mostra `pulling…`. O guarda das ações que rodam é por worktree, pelo caminho.
15. **`Sync this Story` e `Sync all repos`:** incluem o repo extra.
16. **A view `Where am I`:** a cópia do repo extra aparece como `101/web-app`. (O cartão recomendava só `101`; o dono escolheu repetir a forma da aba.)
17. **Os títulos das comparações:** a mesma forma da aba, `invoice.tsx · 101/web-app (last commit ↔ disk)` e `invoice.tsx (REF ↔ 101/web-app)`.
18. **Onde testar:** como o documento diz. O caso real vai para `docs/reference/manual-checks.md`. Nada dentro de um VS Code de verdade.

Decisões técnicas, decorrentes das respostas:

- **O modelo:** a `Subtask` mantém o `worktree`, agora o principal, e ganha os extras (`Subtask.extras`). Expandir antes de migrar: cada parte passou a enxergar os extras no ticket dela.
- **Ordem da gravação:** a entrada primeiro, o worktree depois, e na falha do worktree a entrada sai. Gravar depois deixaria, numa falha da gravação, um worktree sem registro, e o principal poderia trocar pela ordem alfabética.
- **Registro que já existe:** o Add nunca o muda. Trocar o principal está fora do escopo.
- **Ids das linhas:** os do principal não mudam, para o VS Code manter aberto o que o usuário abriu; os do extra levam o repo.
- **O nome da cópia:** `{shortKey}` para o principal e `{shortKey}/{repo}` para um extra, numa função só (`copyNameOf`), que a aba, os dois títulos de comparação e a cópia da view `Where am I` usam. O rótulo da linha (`{shortKey} {repo}`) e o item Arquivo da status bar (`{shortKey} · {repo}`) não mudam de forma.
- **A lista de repos:** a mesma lista que o Start usa, menos os repos que a Sub-task já tem em worktree.

Decisões da implementação, conferidas e registradas nos documentos de referência:

- **Nenhum comando de git novo:** o worktree extra nasce pela operação de criação do Start; `docs/reference/git-commands.md` não mudou.
- **O desfazer deixa o arquivo vazio, não ausente:** quando a criação do worktree falha, a entrada que o Add gravou é tirada. Se ela era a única e o Add tinha criado o arquivo, ele fica com `"subtasks": {}`, que se lê como sem entrada, e não some. O critério 33 dizia "voltando o arquivo ao que tinha"; para o comportamento, é a mesma coisa. É a regra do `pr-branches.json`, e está em `docs/reference/file-formats.md`.
- **O caso da skill:** `session-context.md` e a escolha do worktree pela sessão não são desta feature. O dono confere à mão se a skill de implementação escolhe o worktree certo pelo repo do plan ticket (`docs/validation/22-extra-repo.md`).

## Correções da feature 22 (SOF-517)

Três achados da entrega (SOF-511, SOF-509 e SOF-510) viraram a feature de correções SOF-517, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-517, SOF-518 (planejamento), SOF-519 (PR #227) e SOF-520 (PR #226). O dono decidiu num cartão do planejamento (SOF-518); a spec é de 2026-12-15.

Do dono:

1. **A linha sem worktree gira em `installing…` na hora** (SOF-511, SOF-519). A linha de uma Sub-task sem worktree passa a girar em `installing…` quando a instalação de um worktree dentro da pasta dela roda ou espera na fila, como já girava em `starting…` durante o Start. Assim a linha passa de `starting…` direto a `installing…`, e a branch nova aparece embaixo quando a pasta é relida. Antes, no intervalo entre a troca da ação do Start para a instalação e a releitura da pasta da Story, a linha ainda não tinha worktree e voltava a `no worktree`, com o botão `Start`. Efeito aceito: se a pasta de um worktree some enquanto ele instala, a linha da Sub-task, já sem worktree, fica em `installing…` até a instalação acabar, e só depois mostra `no worktree` com o `Start`.
2. **O clique antigo em `Start` durante a instalação do Start é ignorado sem aviso** (SOF-511, SOF-519). Uma linha da `102` desenhada antes do Start, clicada enquanto a instalação do Start roda ou espera na fila, não abre o passo do repo, não mostra aviso e não cria um segundo worktree na mesma Sub-task (nem `shared-types` nem outro repo). A linha continua em `installing…`. É a mesma recusa do segundo clique enquanto o Start cria o worktree, que agora olha também a instalação.
3. **Os dois testes do Sync que davam o repo eles mesmos saem** (SOF-509, SOF-520): o de uma Sub-task sem worktree e o de uma sem repo. Entra um que parte da linha da árvore: monta as linhas com a Sub-task de dois worktrees, pega o Sync da `101 billing-api` e o da `101 web-app`, confere que cada um busca só o próprio repo pela respectiva Reference, e que a `102`, sem worktree, não leva Sync. O código do Sync não mudou.
4. **O id da linha de um worktree é montado num lugar só** (SOF-510, SOF-519), usado pela árvore e pela busca da linha da Sub-task que o "Add existing Sub-task…" usa para revelar a Sub-task nova. O formato não mudou (`subtask:{Story}/{Sub-task}` para o principal e para a sem worktree, `subtask:{Story}/{Sub-task}:{repo}` para um extra), e o VS Code continua lembrando o que estava aberto. Um teste acha a linha principal de uma Sub-task com dois worktrees, e não a do extra.
5. **Dois tickets**, que andaram ao mesmo tempo: a linha do Start e o id da linha (SOF-519), e os testes do Sync (SOF-520). Os testes ficaram no núcleo e na camada fina com a imitação do VS Code, sem VS Code de verdade, sem cenário novo e sem `pnpm shot`: nenhuma tela desenhada mudou.

Do planejamento, por ser detalhe que não muda a tela:

6. **Com o Start e o Install no mesmo caminho da pasta, a linha sem worktree mostra o Start.** A ordem só precisa ser fixa, e a recusa do clique impede o caso.
7. **O Pull e o Add extra repo não contam para a linha sem worktree.** Só rodam num worktree que existe, e o worktree apagado durante eles ficou fora do escopo.
8. **O `DESIGN.md`, C3, também diz** que a linha sem worktree fica em `installing…` durante a instalação de um worktree da pasta dela, inclusive o que sumiu, porque é o efeito que o dono aceitou e a regra 7 do `CLAUDE.md` pede a tela no `DESIGN.md`.
9. **A pasta continua comparada com a barra no fim,** para `ACME-1020/web-app` não contar na pasta `ACME-102`.

Fora do escopo, por decisão do dono: um aviso para o clique antigo em `Start`; passo novo no roteiro de validação; recusar no código do Sync o pedido de uma Sub-task sem worktree; qualquer mudança no formato dos ids das linhas; o worktree apagado durante um Pull ou um Add extra repo.

Mudou: o C3 ("Carregando", a linha sem worktree em `installing…`) e o C4 ("Botão `play` da `subtask`", a recusa calada do clique também durante a instalação do Start) do `DESIGN.md`. O roteiro `docs/validation/22-extra-repo.md` não ganhou passo: o intervalo do defeito dura uma fração de segundo e não dá para conferir à mão. `GLOSSARY.md`, `docs/reference/` e `fixtures/` não mudaram, e nenhum termo é novo. Na tela muda só o que a linha da `102` mostra no meio de um Start com instalação: nunca mais `no worktree` com o botão `Start`.

## Correções da feature 22, segunda rodada (SOF-538)

Um achado da revisão da primeira rodada (SOF-535) virou a feature de correções SOF-538, que não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-538, SOF-539 (planejamento) e SOF-543 (PR #233). O achado não pede nada que mude a tela ou apague dado, e por isso não houve cartão para o dono: todas as decisões são do planejamento, de 2026-12-15. A correção é só da suíte.

Decisões do planejamento:

1. **A troca do `fire` é desfeita num `try/finally` dentro do próprio teste** (SOF-535, SOF-543). O teste da instalação depois de um Start que confere a passagem da linha `102 web-app` de `starting…` direto a `installing…` troca o `fire` do protótipo do `EventEmitter` da imitação do VS Code, para redesenhar a árvore a cada evento da janela. A troca vale para todos os `EventEmitter` da imitação e só era desfeita no caminho feliz; se o teste falhasse antes, os testes seguintes do arquivo rodavam com o `fire` trocado, e uma falha virava outras, contra a regra 17 do `CODING_STANDARDS.md`. Agora o trecho do clique em `Start` da `102` até a espera depois da instalação começar fica num `try`, e a restauração no `finally`, no mesmo ponto de antes, ou seja, antes da leitura final da linha. Um `afterEach` no grupo só restauraria no fim do teste e deixaria o `fire` trocado durante o resto dele. Nada que o teste confere mudou.
2. **A configuração do Vitest não muda.** Ligar a restauração automática de espiões na suíte toda seria maior que o achado e mexeria em todos os testes.
3. **A correção se limita a este teste.** Conferido no código: é o único espião num protótipo; o outro `vi.spyOn` da camada fina espia o provedor de uma view recriada a cada teste.
4. **Nada de tela, texto ou documento muda**, e o roteiro de validação não ganhou passo: não há o que conferir à mão.
5. **Um ticket só**, sem teste novo: a correção é do próprio teste, e um teste que confere outro teste seria acoplado a detalhe interno da suíte. A prova foi uma demonstração local, sem commit: a espera do teste foi forçada a falhar (`install.runs.length === 2`); antes da correção falharam 3 testes (o forçado e os dois seguintes, pelo espião vazado), depois falhou só o forçado.

Mudou só `src/vscode/install.test.ts`. O código da extensão, a imitação do VS Code, `DESIGN.md`, `GLOSSARY.md`, `docs/reference/`, `fixtures/README.md` e `docs/validation/22-extra-repo.md` ficaram como estavam, e nenhum termo é novo. Sem `pnpm shot`: na tela nada muda.

## Notas

- **O que o dono confere:** `docs/validation/22-extra-repo.md`, partes 1 a 5 no sandbox e parte 6 num Codespace, com uma Sub-task de verdade em dois repos. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono marcar.
- **O sandbox não mudou:** o teste do adaptador monta o segundo worktree em `ACME-101` e o tira no fim; o caso está em `fixtures/README.md`.
- **Achados da entrega** (SOF-509, SOF-510 e SOF-511 corrigidos em "Correções da feature 22"): SOF-509 (dois testes do escopo `subtask` do Sync só conferem o repo que eles mesmos passam), SOF-510 (o formato do id da linha `subtask` é montado em dois lugares de `stories-view.ts`), SOF-511 (a linha do Start pode voltar a "no worktree", com o botão Start, antes de passar a `installing…`) e SOF-512 (o `GLOSSARY.md` não dizia a forma `{shortKey}/{repo}` em "Tab label" e "Copy"; corrigido neste fechamento).
- **A feature 21 não instala depois do Add:** o worktree extra mostra `hooks missing` e o botão `Install` como qualquer outro (`docs/features/21-install-and-hooks.md`, "Fora do escopo").

## Fora do escopo

- Três ou mais repos na mesma Sub-task têm o mesmo tratamento, mas não ganham desenho próprio.
- Remover só o worktree extra.
- Um Update, Commit ou Push que atue nos dois repos de uma vez: cada linha age no próprio worktree.
- Dizer à sessão qual worktree usar: é de `session-context.md`.
- Trocar o repo principal.
- Gravar o principal no Start.

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `02-file-identity`: o rótulo de aba, a sigla e a status bar.
- `20-start-subtask`: os passos de repo e branch e a criação do worktree.
