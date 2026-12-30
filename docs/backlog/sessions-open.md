# Sessions open

## O que é

Dentro de cada Story há um grupo `Sessions`. Com um clique você abre um Claude Code no terminal, já na pasta certa da Story ou de uma Sub-task, numa aba à direita do editor. Você digita o comando que quiser nesse terminal. Cada sessão aberta vira uma linha na árvore, e clicar na linha traz a aba dela para a frente.

## Como deve ser

- Toda Story tem a linha `sessions` como primeiro filho: rótulo `Sessions`, descrição `({n})` com o número de linhas de sessão dentro dela, e o botão `add` "New session" (C4 do `DESIGN.md`).
- "New session" abre um seletor C12 com a Story e cada Sub-task dela. O menu de contexto de uma `subtask` também tem `New session`, que abre direto na pasta dela, sem seletor.
- A sessão é o CLI do Claude Code rodando num terminal C9. O terminal nasce na pasta escolhida: a da Story ou a da Sub-task.
- O CLI é iniciado com duas coisas: o workspace root como pasta adicional, para a sessão ler a Reference, as outras Stories e os outros worktrees sem pedir aprovação, e o nome da sessão. Não há comando inicial: o usuário digita.
- O nome da sessão começa como um número, contado por pasta: `1`, `2`. A aba do terminal se chama `{shortKey} · {nome}`, com a short key da Sub-task ou da Story. O ícone é `terminal`, na cor da Story.
- A primeira sessão cria a coluna do Claude, à direita do editor. As seguintes abrem como abas nessa mesma coluna. Não é o painel de baixo nem o painel do Claude Code.
- Cada sessão aberta é uma linha `session` dentro de `sessions`: `{shortKey} · {nome}` para sessão de Sub-task, `{nome}` para sessão de Story.
- Enquanto o estado da sessão não é conhecido (chega com `session-state.md`), a linha tem o ícone `terminal`, sem cor, e descrição vazia.
- O clique na linha traz o terminal dela para a frente.
- Fechar a aba do terminal encerra a sessão e, nesta feature, tira a linha da árvore.
- O terminal herda o ambiente como ele vem. A extensão não troca o token do GitHub das sessões, nem com a configuração `ticketree.useOwnGitHubLogin` ligada (feature 33): ela só vale para as chamadas da própria extensão ao `git` e ao `gh`.
- Se o CLI não está instalado, nenhum terminal abre e um aviso de erro C11 explica o que falta.
- A extensão não tem botão para skill nenhuma.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] O primeiro filho da Story `ACME-100` é uma linha de tipo `sessions`, ícone `terminal`, rótulo `Sessions`, descrição `(0)` sem sessões, com o botão `add` de tooltip `New session`. (teste da camada fina)
- [ ] "New session" na Story 100 mostra um seletor com o título `New session`, o texto de ajuda `Pick where the session starts` e três itens nesta ordem: `100 Late fees on invoices` com a descrição `Story folder`, `101 billing-api` e `102 web-app` com a descrição `Sub-task folder`. (teste da camada fina, com o seletor imitado)
- [ ] Escolher `101 billing-api` cria um terminal de nome `101 · 1`, com a pasta da Sub-task `ACME-101` como pasta de trabalho, ícone `terminal` na cor da Story 100 e posição na área do editor, ao lado. (teste da camada fina)
- [ ] O terminal recebe uma única linha de comando, que inicia o CLI com o workspace root como pasta adicional e o nome `101 · 1`, sem texto de pedido inicial. (teste do núcleo, na montagem do comando)
- [ ] Com um workspace root cujo caminho tem espaço, a pasta adicional chega ao CLI como um argumento só. (teste do núcleo)
- [ ] A segunda sessão na mesma Sub-task se chama `101 · 2`. A primeira sessão na pasta da Story tem a aba `100 · 1` e a linha de rótulo `1`. (teste do núcleo)
- [ ] `New session` no menu de contexto da `subtask` `ACME-102` cria o terminal `102 · 1` na pasta dela, sem mostrar seletor. (teste da camada fina)
- [ ] Depois de abrir duas sessões, a descrição de `sessions` é `(2)` e há duas linhas de tipo `session` com os rótulos `101 · 1` e `101 · 2`. (teste da camada fina)
- [ ] A segunda sessão abre na mesma coluna da primeira, e não numa coluna nova. (teste da camada fina)
- [ ] Acionar uma linha `session` pede que o terminal dela seja mostrado. (teste da camada fina)
- [ ] Quando o terminal fecha, a linha some e a descrição de `sessions` diminui em um. (teste da camada fina)
- [ ] Sem o CLI no caminho de execução, "New session" não cria terminal e mostra o erro `Claude Code CLI not found. Install it and make sure "claude" is on your PATH.` (teste da camada fina)
- [ ] A detecção acha o CLI quando há um executável com o nome dele no caminho de execução e não acha quando não há. (teste do adaptador, com um executável de mentira)
- [ ] O terminal é criado sem nenhuma troca de variável de ambiente, com a configuração `ticketree.useOwnGitHubLogin` ligada e desligada. (teste da camada fina)
- [ ] O simulador tem o cenário `sessions-open`, e `pnpm shot` grava as duas imagens dele com o grupo `Sessions (2)` na árvore e duas abas na coluna do Claude. (captura do simulador)

## Decisões já tomadas

- As sessões são o CLI do Claude Code em terminais, porque é o único caminho com pasta de trabalho por sessão (ADR 0004).
- O terminal abre numa coluna à direita do editor, onde o autor já olha para o agente. A organização segue a do Herdr: a Story é o workspace, cada Claude é uma sessão dentro dela.
- A sessão nasce na pasta da Story ou da Sub-task, e as sessões de uma Sub-task dividem o mesmo worktree.
- A sessão lê o workspace root inteiro: as skills do autor precisam ler todos os tickets da família e os outros repos.
- Não há botão para skills. O autor digita os comandos no terminal.
- As sessões usam o token do GitHub que o ambiente entrega (ADR 0008), mesmo com a configuração `ticketree.useOwnGitHubLogin` ligada (feature 33).
- Sem o CLI, o "New session" explica o que falta, em vez de falhar calado.

## Testing Decisions

- **Nome e numeração (núcleo):** função pura que recebe as sessões existentes e a pasta e devolve o próximo nome e o nome da aba.
- **Montagem do comando (núcleo):** função pura que devolve os argumentos do CLI. Testada com caminhos comuns e com espaço. Os nomes dos argumentos estão em `docs/reference/claude-code.md`.
- **Grupo, linhas, seletor e terminal (camada fina):** testados com a imitação do `vscode`, conferindo os campos do terminal criado, a linha enviada e os pedidos de mostrar.
- **Detecção do CLI (adaptador):** testada com um executável de mentira posto no caminho de execução do teste.
- **Simulador:** passa a desenhar as abas de terminal da coluna do Claude.
- **Não se testa:** o CLI de verdade, o que o Claude responde, e arrastar abas para dividir a coluna.
- **Só o dono testa à mão:** abrir uma sessão de verdade no Codespace; conferir que as skills pessoais funcionam nela, que ela lê a Reference sem pedir aprovação, que os conectores do Jira e do doc respondem no terminal, e que as abas ficam juntas na coluna depois de arrastar.

## Em aberto (para o grill)

1. **Como escolher entre a pasta da Story e a de uma Sub-task?** A conversa decidiu que as duas existem, não o gesto. Recomendação: o seletor no "New session" do grupo e o item direto no menu da Sub-task. Os critérios acima supõem isso.
2. **Fato a verificar: abrir um terminal como aba ao lado do editor pela API.** Se funcionar, vale o descrito. Se não, a sessão abre no painel de baixo e a coluna do Claude fica para depois.
3. **Fato a verificar: a pasta adicional vale quando a sessão nasce numa subpasta do workspace root.** Se valer, nada muda. Se não, a sessão pede aprovação a cada leitura fora da pasta dela; registrar em `docs/reference/manual-checks.md` e avaliar uma regra de leitura no nível do usuário.
4. **A sessão depois do "Add a Story…" (da feature 18).** O documento da feature 18 pedia que um Claude abrisse na pasta da Story logo depois da criação, sem comando inicial, e o planejamento tirou esse passo de lá até esta feature existir. Ficaram de fora os dois critérios: depois da criação, um terminal é aberto com a pasta `ACME-400` como pasta de trabalho, e o comando enviado não tem texto de pedido inicial; sem o CLI do Claude, a pasta `ACME-400` existe, a linha aparece e nenhum terminal é aberto. Falta decidir se eles entram aqui.

## Fora do escopo

- O contexto da sessão (`session-context.md`) e os estados (`session-state.md`).
- O aviso, o contador e o resumo na status bar (`session-attention.md`).
- Sessão `ended`, "Resume" e renomear (`session-resume.md`).
- A cerca (`fence.md`).
- Sessões abertas pelo painel do Claude Code ou por um terminal que a extensão não criou.
- Manter as linhas depois de recarregar a janela.

## Depende de

- `01-stories-tree`.
- `02-file-identity`, pela cor da Story.
