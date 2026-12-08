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

- [x] Sem nenhuma cor gravada, as Stories 100, 200 e 300 dos dados de exemplo recebem azul, roxo e verde-água, nessa ordem. Uma quinta Story recebe azul de novo. (teste do núcleo)
- [x] Uma Story que já tem cor gravada fica com ela, mesmo que outra Story com número menor apareça depois. (teste do núcleo)
- [x] As cores atribuídas são gravadas na state folder e lidas de volta na ativação seguinte, com o mesmo resultado. (teste do adaptador, com pasta temporária)
- [x] O manifesto declara as quatro cores de Story com os ids e os valores da tabela "Próprias" do `DESIGN.md`, nos temas escuro, claro e nos dois de alto contraste. (teste da camada fina)
- [x] A linha da Story `ACME-100` tem o ícone `circle-filled` na cor `ticketree.storyBlue`; a da Sub-task `ACME-101`, o ícone `repo` na cor `ticketree.storyBlue`; a da `ACME-201`, `ticketree.storyPurple`. A `ACME-102`, sem worktree, continua na cor `disabledForeground`. (teste da camada fina)
- [x] Para o arquivo `src/late-fee.ts` dentro do worktree de `ACME-101`, o dono é a Sub-task `ACME-101`, da Story `ACME-100`, no repo `billing-api`. Para `spec.md` da Story, para um plan ticket e para um arquivo fora da Stories folder, o dono é ninguém. (teste do núcleo)
- [x] Depois da ativação no sandbox, a configuração de rótulos de aba do workspace tem exatamente três entradas da extensão, uma por worktree (`ACME-101`, `ACME-201`, `ACME-202`). A de `ACME-101` casa com todo arquivo dentro do worktree dele e produz, para `src/late-fee.ts`, o rótulo `late-fee.ts · 101`. (teste da camada fina)
- [x] Uma entrada que já existia nessa configuração, posta pelo usuário, continua lá com o mesmo valor depois da ativação. (teste da camada fina)
- [x] Quando um worktree deixa de existir e a árvore relê as pastas, a entrada dele sai da configuração e as outras ficam. (teste da camada fina)
- [x] Um arquivo do worktree de `ACME-101` tem a sigla `01` e a cor `ticketree.storyBlue`; um do worktree de `ACME-201`, a sigla `01` e a cor `ticketree.storyPurple`. Uma Sub-task de short key `7` tem a sigla `07`. Um arquivo que não é de worktree não tem decoração da extensão. (teste da camada fina)
- [x] Com um arquivo do worktree de `ACME-101` ativo, o item Arquivo está visível do lado esquerdo, com o texto `$(circle-filled) 101 · billing-api` e a cor `ticketree.storyBlue`. (teste da camada fina)
- [x] Ao ativar um arquivo de `ACME-201`, o item passa a `$(circle-filled) 201 · web-app`, na cor `ticketree.storyPurple`. Ao ativar um arquivo que não é de worktree, ou sem editor ativo, o item some. (teste da camada fina)
- [x] O simulador tem o cenário `file-identity`, com três abas abertas (uma de `ACME-101`, uma de `ACME-201`, uma sem dono), e `pnpm shot` grava `file-identity.dark.png` e `file-identity.light.png` com os rótulos, as siglas, as cores e o item Arquivo. (captura do simulador)

## Decisões já tomadas

- Três sinais para a mesma informação: texto na aba, cor com sigla, status bar. Se um falhar, os outros seguram.
- O rótulo da aba é o sinal principal: é texto, aparece em todas as abas ao mesmo tempo e não depende de cor.
- A cor é da Story, para a família inteira ter a mesma. O número é o da Sub-task, porque é ele que vai na branch e no commit.
- A paleta tem quatro cores: azul, roxo, verde-água e rosa, com os valores do `DESIGN.md`. A quinta Story reusa a primeira cor. Quatro cobrem o que o autor mantém aberto ao mesmo tempo.
- Vermelho, âmbar e verde ficam fora da paleta: já significam erro, atenção e certo.
- A sigla são os dois últimos dígitos da short key. Duas Sub-tasks podem terminar igual; a cor e o rótulo desempatam.
- A extensão grava nas configurações do VS Code do workspace e na state folder, e em mais nenhum lugar (ADR 0006). (Trocada pelo ADR 0009: são quatro lugares; o quarto é o armazenamento interno do VS Code.)
- A cor de uma Story não muda depois de atribuída: cor que troca de dono faz errar a cópia.
- Nada de modo de foco nem de fechar abas por Story: o autor achou estranho e trabalha com várias Stories abertas.

## Decisões do planejamento

O documento não dizia estes pontos. O planejamento (SOF-48) propôs uma opção para cada um e o dono decidiu num cartão de perguntas em 2026-11-28: confirmou 13 e trocou 3 (os itens 1, 10 e 13 abaixo).

1. **Quando a extensão liga:** só quando a view `Stories` é aberta, como na feature 01. (Trocada na feature 03: a extensão passa a ligar ao abrir a janela, sem esperar a view.) Até lá, as abas reabertas ficam sem sigla, cor e item da status bar; o rótulo, gravado na configuração, já aparece. Depois da ativação, a leitura da identidade roda na mudança da Stories folder e no foco da janela, mesmo com a view escondida.
2. **Próxima cor:** a primeira da paleta que nenhuma Story da leitura atual usa. Com as quatro em uso, a menos usada; em empate, a primeira da tabela. Uma Story que sumiu não conta como cor em uso.
3. **Cor de uma Story cuja pasta sumiu:** continua guardada, e a Story volta com ela. Durante a janela, as cores dadas ficam em memória: uma releitura não troca a cor, mesmo com a gravação falhando.
4. **Explorer:** só os arquivos do worktree ganham sigla e cor; as pastas, inclusive a do worktree, não.
5. **Tooltip da sigla e do item Arquivo:** a chave inteira com o repo e o título da Sub-task, `ACME-101 [billing-api] Calculate late fees`; sem issue file ou sem `Summary`, só `ACME-101`.
6. **Posição do item Arquivo:** do lado esquerdo, depois dos itens do próprio VS Code, sem nome próprio e sem clique. O item Sessões, de uma feature futura, entra logo à direita dele. A posição exata só o dono confere.
7. **Que abas o item acompanha:** a aba ativa do grupo ativo, de qualquer tipo de arquivo, inclusive imagem e comparação (pelo lado da direita). Terminal, página web, nenhuma aba ativa ou arquivo de ninguém: o item some. Só endereços com o esquema `file` têm dono.
8. **Arquivo sem extensão:** uma entrada por worktree, como o documento diz, mesmo que `Makefile` possa sair `Makefile. · 101`. Se o dono vir isso na validação, vira um ticket de correção.
9. **Entrada do usuário igual à da extensão:** a do usuário vale, e a extensão não grava a dela.
10. **Entrada da extensão editada ou apagada à mão:** editada passa a ser do usuário e a extensão não mexe mais nela, nem quando o worktree sumir; apagada, volta na próxima leitura. A extensão sabe que foi editada porque guarda o valor que gravou. (trocado; o planejamento tinha proposto voltar sempre)
11. **Rótulos personalizados desligados no VS Code:** a extensão deixa desligado. Ela não lê nem grava `workbench.editor.customLabels.enabled`; sem ele, a aba fica `late-fee.ts`, e a cor, a sigla e o item continuam.
12. **Forma do padrão:** a partir do nome da pasta do workspace, não do caminho do disco: `{pasta do workspace}/{ticketree.storiesFolder}/{Story}/{Sub-task}/{repo}/**`. Vale a primeira pasta do workspace. O rótulo é `${filename}.${extname} · {shortKey}`.
13. **Falha ao ler ou gravar os arquivos da extensão ou a configuração:** aviso de erro com o botão `Show output` e a linha com o detalhe no canal de saída `Ticketree`, como o erro da branch. Os textos (C11) são `Could not read the Story colors.`, `Could not save the Story colors.`, `Could not read the tab labels.` e `Could not save the tab labels.`; um aviso de cada tipo por leitura, enquanto a falha durar. Arquivo ilegível nunca é apagado nem reescrito: com `story-colors.json` ilegível, as cores são dadas em memória; com `vscode-settings.json` ilegível, a extensão não mexe nos rótulos, porque não sabe quais entradas são dela. (trocado; o planejamento tinha proposto só o canal de saída)
14. **Arquivos da state folder:** dois, `story-colors.json` e `vscode-settings.json` (campos em `docs/reference/file-formats.md`). A pasta `.ticketree` e cada arquivo só são criados quando há o que gravar.
15. **Cena da captura:** três abas, `late-fee.ts` de `ACME-101` (ativa), `filters.tsx` de `ACME-201` e `spec.md` da Story `ACME-100`, com a status bar de `ACME-101`.
16. **Onde testar:** um teste dentro do VS Code de verdade confere as três entradas de rótulo gravadas no workspace de exemplo, e a configuração `ticketree.referenceRepos` continua lá. Cor, sigla e status bar ficam com o dono.

Outras escolhas do planejamento, que o dono pode pedir para trocar:

- **Nível da configuração:** a extensão lê e grava só o valor do nível do workspace, para não copiar para ele entradas do usuário de outro nível.
- **Ordem e economia da gravação:** grava primeiro o registro, depois a configuração, para que uma gravação que falhe no meio seja refeita na leitura seguinte; e só grava o que mudou, para não reescrever o `settings.json` do workspace a cada foco da janela.
- **Cores do manifesto:** `ticketree.storyBlue`, `storyPurple`, `storyTeal` e `storyPink`, com as descrições `Story blue`, `Story purple`, `Story teal` e `Story pink`. `dark` e `highContrast` usam o valor do tema escuro; `light` e `highContrastLight`, o do tema claro.
- **Dono do arquivo:** a Sub-task cujo worktree contém o caminho. A Reference é da feature 03 e aqui não existe: nesta feature `File owner` só tem os casos `subtask` e `none`.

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
- Os indicadores do git no item Arquivo (`04-worktree-status`) e o PR (`16-pr-status`).
- A view "Where am I" e os botões de comparar (`06-where-am-i`).
- O rótulo `{shortKey}/{repo}` de um segundo repo na mesma Sub-task (`extra-repo.md`).
- O clique no item Arquivo.
- Cor no ícone do terminal de uma sessão (`sessions-open.md`).

## Depende de

- `01-stories-tree`.
