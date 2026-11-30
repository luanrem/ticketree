# Session attention

## O que é

Você não precisa ficar olhando a árvore para saber quando um Claude terminou ou travou num pedido de permissão. Um aviso aparece no canto do VS Code, a linha da Story resume o que há de mais urgente, o ícone do Ticketree ganha um número quando alguma sessão espera aprovação, e a status bar mostra o resumo de todas as sessões.

## Como deve ser

- Quando uma sessão passa para `your turn` ou para `needs permission`, aparece um aviso C11 do `DESIGN.md`. Nunca para a sessão que já está na frente: a aba dela é o terminal ativo e a janela tem foco.
- O "quem" do aviso é o nome da aba da sessão (C9). Em `your turn`, o texto é `{aba}: your turn.` e, se a Sub-task tem arquivos staged, ganha a frase `{n} files staged in {repo}.` (`1 file staged` no singular). Em `needs permission`, o texto é `{aba}: needs permission.`
- Botões: `View session` sempre. `View changes` só no aviso de `your turn` que traz a frase de arquivos staged.
- `View session` traz o terminal da sessão para a frente. `View changes` mostra a linha da Sub-task na árvore, aberta, com os arquivos alterados.
- Cada passagem de estado gera um aviso só. Reler a árvore não repete o aviso.
- A descrição da linha `story` vira o resumo das sessões dela, só com o estado mais urgente, nesta ordem: `{n} needs permission`, `{n} your turn`, `{n} working`, `{n} session idle` ou `{n} sessions idle`. Sessões `ended` não contam. Sem sessões abertas, a descrição fica vazia.
- O contador do ícone (C1) passa a somar as sessões em `needs permission` ao que a feature 03 já conta. `your turn` não entra, senão o número nunca zera.
- A status bar ganha o item Sessões (C8), do lado esquerdo: `$(terminal) Sessions: ` e as contagens diferentes de zero, na ordem `working`, `needs permission`, `your turn`. Só com ociosas, `{n} idle`. Sem sessões abertas, o item some.
- O clique no item abre um seletor C12 com as sessões abertas de todas as Stories. Escolher uma traz o terminal dela para a frente.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Quando a sessão de aba `101 · implement`, fora da frente, passa de `working` para `your turn` com 2 arquivos staged em `billing-api`, a extensão mostra um aviso de texto `101 · implement: your turn. 2 files staged in billing-api.` com os botões `View session` e `View changes`, nessa ordem. (teste da camada fina)
- [ ] Com 1 arquivo staged, a segunda frase é `1 file staged in billing-api.` Com nenhum, o texto é `101 · implement: your turn.` e o único botão é `View session`. (teste do núcleo)
- [ ] Quando a sessão de Story de aba `100 · grill` passa para `needs permission`, o aviso é `100 · grill: needs permission.` com o único botão `View session`. (teste da camada fina)
- [ ] Se a sessão é o terminal ativo e a janela tem foco, a passagem de estado não mostra aviso. (teste da camada fina)
- [ ] Uma passagem gera um aviso. Duas leituras seguidas do mesmo estado não geram um segundo. Duas passagens seguidas para `needs permission` geram dois. (teste do núcleo)
- [ ] `View session` pede que o terminal da sessão seja mostrado. `View changes` pede que a linha `subtask` de `ACME-101` seja revelada e aberta na view `Stories`. (teste da camada fina)
- [ ] Com uma sessão `working`, uma `your turn` e uma `needs permission`, a descrição da Story é `1 needs permission`. Com duas `working` e uma `idle`, é `2 working`. Com uma `idle`, é `1 session idle`; com duas, `2 sessions idle`. Só com sessões `ended`, é vazia. (teste do núcleo)
- [ ] Com os dois alertas de Reference dos dados de exemplo e uma sessão em `needs permission`, o contador do ícone é 3 e o tooltip é `3 need action`. Quando a sessão volta a `working`, o contador é 2. Uma sessão em `your turn` não muda o contador. (teste da camada fina)
- [ ] Com uma sessão em cada um dos três estados, o item Sessões tem o texto `$(terminal) Sessions: 1 working · 1 needs permission · 1 your turn`, do lado esquerdo e sem cor. (teste da camada fina)
- [ ] Contagem zero não aparece: com duas `working`, o texto é `$(terminal) Sessions: 2 working`. Só com duas ociosas, `$(terminal) Sessions: 2 idle`. Sem sessões abertas, o item está escondido. (teste do núcleo)
- [ ] O clique no item mostra um seletor com o título `Sessions` e um item por sessão aberta, com o nome da aba como rótulo e o estado como descrição. Escolher um pede que aquele terminal seja mostrado. (teste da camada fina, com o seletor imitado)
- [ ] O simulador tem o cenário `session-attention`, e `pnpm shot` grava as duas imagens dele com o resumo na linha da Story, o contador no ícone, o item Sessões na status bar e um aviso aberto. (captura do simulador)

## Decisões já tomadas

- O aviso aparece quando uma sessão passa a vez ou pede permissão, e nunca para a sessão que já está na frente. Foi pedido do autor, e é como o Herdr avisa.
- O aviso é o do VS Code, no canto. Aviso do sistema operacional ou no celular fica para depois.
- O contador do ícone conta só o que precisa do usuário. Na parte das sessões, só `needs permission`.
- O sinal sobe para a linha da Story, para ser visto com a Story fechada. Como a árvore nativa não tem um segundo ícone à direita, ele vira texto na descrição (ADR 0002).
- O resumo na status bar leva ao terminal de cada sessão.

## Testing Decisions

- **Passagem de estado para aviso (núcleo):** função pura que recebe o estado anterior e o novo de cada sessão, quem está na frente e os arquivos staged, e devolve os avisos a mostrar. Testada por tabela.
- **Resumo da Story, contador e texto do item (núcleo):** funções puras de lista de sessões para texto ou número. Testadas por tabela contra o C6, o C1 e o C8.
- **Aviso, botões, item e seletor (camada fina):** testados com a imitação do `vscode`, que registra os avisos mostrados e responde aos botões.
- **Simulador:** passa a desenhar o aviso aberto.
- **Não se testa:** por quanto tempo o VS Code deixa o aviso na tela, e o som.
- **Só o dono testa à mão:** trabalhar em outra aba enquanto uma sessão de verdade termina, e conferir que o aviso chega e que não chega para a sessão que está na frente.

## Em aberto (para o grill)

1. **O que `View changes` abre?** A conversa só nomeou o botão. Recomendação: revela a linha da Sub-task na árvore, aberta nos arquivos alterados. Os critérios acima supõem isso.

## Fora do escopo

- Aviso do sistema operacional, som e aviso no celular.
- Aviso quando o CI de um PR muda.
- O aviso de dois `/implement` na mesma Sub-task (`shared-file-marker.md`).
- Os estados em si e o hook (`session-state.md`).
- Um histórico de avisos.

## Depende de

- `session-state.md`.
- `03-reference`, pela parte do contador que já existe.
- `05-changed-files`, para a frase de arquivos staged e o `View changes`. Sem ele, o aviso sai sem a frase e sem o segundo botão.
