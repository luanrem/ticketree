# 02: File identity

## O que é

Com worktrees, o mesmo arquivo fica aberto em duas ou três cópias. Esta feature faz cada arquivo de Sub-task dizer de quem é: o nome da aba ganha a short key, a aba e o Explorer ganham a cor da Story com uma sigla, e a status bar descreve o arquivo ativo. Você sabe em qual cópia está sem ler caminho.

## Como deve ser

- Cada Story tem uma cor. A cor é dada na ordem da tabela de cores do `DESIGN.md` à primeira Story que ainda não tem, fica gravada na state folder e não muda mais.
- Na árvore, o ícone da linha `story` e o das `subtask` com worktree passam a usar a cor da Story.
- A aba de um arquivo de worktree mostra o nome do arquivo, o ponto médio e a short key da Sub-task (C7).
- O rótulo vem de uma configuração do VS Code gravada no workspace: uma entrada por worktree. Worktree novo ganha a entrada; worktree que some perde a dele. Entradas que não são da extensão ficam intocadas.
- A aba e a linha do arquivo no Explorer ganham a sigla da Sub-task, na cor da Story (C7).
- A status bar tem o item Arquivo (C8), que acompanha a aba ativa: short key, repo, na cor da Story. Some quando o arquivo ativo não é de nenhuma Sub-task.
- Ter abas de Stories diferentes abertas ao mesmo tempo é o normal: nada disso gera aviso.
- Arquivo fora de worktree (notas, plano, Reference, qualquer outro) não ganha rótulo, cor, sigla nem item nesta feature.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Sem nenhuma cor gravada, as Stories 100, 200 e 300 dos dados de exemplo recebem azul, roxo e verde-água, nessa ordem. Uma quinta Story recebe azul de novo. (teste do núcleo)
- [ ] Uma Story que já tem cor gravada fica com ela, mesmo que outra Story com número menor apareça depois. (teste do núcleo)
- [ ] As cores atribuídas são gravadas na state folder e lidas de volta na ativação seguinte, com o mesmo resultado. (teste do adaptador, com pasta temporária)
- [ ] O manifesto declara as quatro cores de Story com os ids e os valores da tabela "Próprias" do `DESIGN.md`, nos temas escuro, claro e nos dois de alto contraste. (teste da camada fina)
- [ ] A linha da Story `ACME-100` tem o ícone `circle-filled` na cor `ticketree.storyBlue`; a da Sub-task `ACME-101`, o ícone `repo` na cor `ticketree.storyBlue`; a da `ACME-201`, `ticketree.storyPurple`. A `ACME-102`, sem worktree, continua na cor `disabledForeground`. (teste da camada fina)
- [ ] Para o arquivo `src/late-fee.ts` dentro do worktree de `ACME-101`, o dono é a Sub-task `ACME-101`, da Story `ACME-100`, no repo `billing-api`. Para `spec.md` da Story, para um plan ticket e para um arquivo fora da Stories folder, o dono é ninguém. (teste do núcleo)
- [ ] Depois da ativação no sandbox, a configuração de rótulos de aba do workspace tem exatamente três entradas da extensão, uma por worktree (`ACME-101`, `ACME-201`, `ACME-202`). A de `ACME-101` casa com todo arquivo dentro do worktree dele e produz, para `src/late-fee.ts`, o rótulo `late-fee.ts · 101`. (teste da camada fina)
- [ ] Uma entrada que já existia nessa configuração, posta pelo usuário, continua lá com o mesmo valor depois da ativação. (teste da camada fina)
- [ ] Quando um worktree deixa de existir e a árvore relê as pastas, a entrada dele sai da configuração e as outras ficam. (teste da camada fina)
- [ ] Um arquivo do worktree de `ACME-101` tem a sigla `01` e a cor `ticketree.storyBlue`; um do worktree de `ACME-201`, a sigla `01` e a cor `ticketree.storyPurple`. Uma Sub-task de short key `7` tem a sigla `07`. Um arquivo que não é de worktree não tem decoração da extensão. (teste da camada fina)
- [ ] Com um arquivo do worktree de `ACME-101` ativo, o item Arquivo está visível do lado esquerdo, com o texto `$(circle-filled) 101 · billing-api` e a cor `ticketree.storyBlue`. (teste da camada fina)
- [ ] Ao ativar um arquivo de `ACME-201`, o item passa a `$(circle-filled) 201 · web-app`, na cor `ticketree.storyPurple`. Ao ativar um arquivo que não é de worktree, ou sem editor ativo, o item some. (teste da camada fina)
- [ ] O simulador tem o cenário `file-identity`, com três abas abertas (uma de `ACME-101`, uma de `ACME-201`, uma sem dono), e `pnpm shot` grava `file-identity.dark.png` e `file-identity.light.png` com os rótulos, as siglas, as cores e o item Arquivo. (captura do simulador)

## Decisões já tomadas

- Três sinais para a mesma informação: texto na aba, cor com sigla, status bar. Se um falhar, os outros seguram.
- O rótulo da aba é o sinal principal: é texto, aparece em todas as abas ao mesmo tempo e não depende de cor.
- A cor é da Story, para a família inteira ter a mesma. O número é o da Sub-task, porque é ele que vai na branch e no commit.
- A paleta tem quatro cores: azul, roxo, verde-água e rosa, com os valores do `DESIGN.md`. A quinta Story reusa a primeira cor. Quatro cobrem o que o autor mantém aberto ao mesmo tempo.
- Vermelho, âmbar e verde ficam fora da paleta: já significam erro, atenção e certo.
- A sigla são os dois últimos dígitos da short key. Duas Sub-tasks podem terminar igual; a cor e o rótulo desempatam.
- A extensão grava nas configurações do VS Code do workspace e na state folder, e em mais nenhum lugar (ADR 0006).
- A cor de uma Story não muda depois de atribuída: cor que troca de dono faz errar a cópia.
- Nada de modo de foco nem de fechar abas por Story: o autor achou estranho e trabalha com várias Stories abertas.

## Testing Decisions

- **Atribuição de cor (núcleo):** função pura que recebe as Stories e as cores já gravadas e devolve a cor de cada uma. Teste de tabela.
- **Dono do arquivo (núcleo):** função pura que recebe um caminho e o modelo da feature 01 e devolve o dono. Teste de tabela, com caminhos de worktree, de notas, de plano e de fora.
- **Entradas de rótulo (núcleo):** função pura que recebe o modelo e as entradas atuais e devolve as entradas novas, separando as da extensão das do usuário. O teste confere também o rótulo que cada entrada produz, pela regra documentada em `docs/reference/vscode-api.md`.
- **State folder (adaptador):** leitura e gravação testadas numa pasta temporária.
- **Configuração, decoração e status bar (camada fina):** testadas com a imitação do `vscode`. A imitação precisa ganhar o editor ativo e a troca de editor; isso entra no mesmo ticket que usa.
- **Simulador:** passa a desenhar o rótulo de aba a partir da configuração, pela mesma regra documentada.
- **Não se testa:** como o VS Code casa os padrões de verdade. A regra de casamento veio da leitura do código do VS Code, sem teste.
- **Só o dono testa à mão:** abrir três cópias do mesmo arquivo no VS Code de verdade e conferir rótulo, cor e sigla em aba e Explorer; conferir um arquivo sem extensão; conferir que a letra do Git e a sigla aparecem juntas.

## Em aberto (para o grill)

Nada.

## Fora do escopo

- Arquivos da Reference: rótulo `REF/{repo}`, cadeado e item da status bar (feature 03).
- Os indicadores do git no item Arquivo (`worktree-status.md`) e o PR (`pr-status.md`).
- A view "Where am I" e os botões de comparar (`where-am-i.md`).
- O rótulo `{shortKey}/{repo}` de um segundo repo na mesma Sub-task (`extra-repo.md`).
- O clique no item Arquivo.
- Cor no ícone do terminal de uma sessão (`sessions-open.md`).

## Depende de

- `01-stories-tree`.
