# 21: Install and hooks

## O que é

Logo depois do Start, a extensão instala as dependências do worktree novo, para a sessão conseguir rodar os testes ali. E a linha da Sub-task avisa quando os hooks de commit do repo não estão instalados naquele worktree, porque sem eles um commit passaria sem nenhuma checagem.

## Como deve ser

- Quando um Start termina, a instalação das dependências começa sozinha naquele worktree. Ela faz parte do clique no Start: a extensão nunca instala em segundo plano por conta própria.
- Enquanto instala, a linha `subtask` fica no estado carregando de C3, com a descrição `installing…`.
- A saída da instalação vai para o canal de saída da extensão.
- Se a instalação falha, aparece o aviso de erro (C11) e a linha volta ao estado normal.
- Repo que versiona as próprias dependências não instala nada e não mostra `installing…`.
- Repo em que nenhum comando de instalação é reconhecido também não instala, sem erro.
- Um repo tem hooks de commit quando traz a pasta de hooks do Husky versionada. Eles só rodam naquele worktree se a parte gerada pela instalação existir ali.
- Quando o repo tem hooks e a parte gerada não existe no worktree, a linha mostra o indicador `hooks missing`, na posição e com a gravidade de C5.
- Com `hooks missing`, a linha ganha o botão "Install", que roda a mesma instalação. Quando ela termina e os hooks passam a existir, o indicador some sozinho.
- Repo sem hooks versionados nunca mostra `hooks missing`.

## Critérios de aceitação

Tudo aqui, menos os cenários, é peça nativa do VS Code e não se verifica por captura. Cada critério é verificado pelo teste que diz, com os dados de exemplo; a captura do simulador serve de apoio a quem revisa. Nada roda num VS Code de verdade (decisão do dono). Os números são os da spec.

Os exemplos usam o sandbox: `billing-api` (com `yarn.lock` e `.husky/pre-commit`), `web-app` (com `package-lock.json` e `.husky/pre-commit`) e `shared-types` (com `pnpm-lock.yaml`, sem `.husky`); as Sub-tasks `ACME-101` (`billing-api`, `↓3 ●2`), `ACME-102` (`web-app`, sem worktree), `ACME-201` (`web-app`) e `ACME-202` (`shared-types`). Nenhum repo do sandbox guarda `node_modules` no git: o teste que precisa monta um.

### O indicador `hooks missing`

- [x] 1. Um worktree tem `hooks missing` quando o repo tem hooks do Husky (a pasta `.husky` tem arquivo no último commit do worktree) e os hooks não estão instalados nele. Estão instalados quando as duas coisas valem: a pasta gerada `.husky/_` existe no worktree, e o `core.hooksPath` que o git lê naquele worktree aponta para `.husky/_` ou para `.husky` daquele worktree (relativo, com ou sem `/` no fim, ou o caminho absoluto dessas pastas). Por tabela: pasta gerada e `core.hooksPath` = `.husky/_`, não tem; = `.husky`, não tem; sem a pasta gerada, tem; com a pasta gerada e sem `core.hooksPath`, tem; com `core.hooksPath` = `.git/hooks` ou `/dev/null`, tem. (teste do núcleo, por tabela)
- [x] 2. Um repo sem `.husky` no último commit nunca tem `hooks missing`: com ou sem a pasta gerada, com ou sem `core.hooksPath`, com ou sem dependências instaladas. `ACME-202` (`shared-types`) não tem. (teste do núcleo, por tabela)
- [x] 3. Na descrição, `hooks missing` vem depois de `shallow` e antes de `no access`; sozinho, pinta o rótulo com `list.warningForeground`. O tooltip ganha a linha `Commit hooks are not installed in this worktree`, na ordem dos pedaços. Por não ser uma contagem, ele aparece também em clone raso (`●1 shallow hooks missing no access`) e em HEAD solto; numa leitura que falhou, não aparece. (teste do núcleo)
- [x] 4. Com `●2` e `hooks missing`, a descrição é exatamente `●2 hooks missing`. (teste do núcleo)
- [x] 5. No sandbox, `ACME-101` e `ACME-201` não têm `hooks missing` e as descrições continuam `↓3 ●2` e as de hoje. Apagada a pasta `.husky/_` do worktree de `ACME-101`, a releitura dá `↓3 ●2 hooks missing`; com a pasta de volta e o `core.hooksPath` do clone tirado, também. Um worktree novo de `billing-api` saído de `origin/main` dá `local only hooks missing`. A pasta gerada do sandbox não conta no `●`. (teste do adaptador, com o sandbox)
- [x] 6. O item Arquivo da status bar (C8) mostra `hooks missing` na mesma sequência da linha, porque os dois usam os mesmos pedaços. (teste da camada fina)

### O comando de instalação

- [x] 7. O comando de um repo, por tabela: com `node_modules` no último commit do worktree, nenhum (`dependencies are committed`), qualquer que seja a configuração ou o arquivo de trava; senão, com o repo em `ticketree.installCommands`, o comando dela, ou nenhum (`no install command`) quando ele é vazio ou só espaços; senão, pelo arquivo de trava na raiz do worktree, o primeiro nesta ordem: `pnpm-lock.yaml` dá `pnpm install --frozen-lockfile`, `yarn.lock` dá `yarn install --frozen-lockfile`, `package-lock.json` dá `npm ci`; sem nenhum, nenhum (`no install command`). `billing-api` dá `yarn install --frozen-lockfile`, `web-app` dá `npm ci`, `shared-types` dá `pnpm install --frozen-lockfile`; com `yarn.lock` e `package-lock.json` juntos, `yarn install --frozen-lockfile`. (teste do núcleo, por tabela)
- [x] 8. A configuração `ticketree.installCommands` está declarada no manifesto, um objeto de nome de repo para texto, com o padrão `{}`. Um valor que não é texto vale como se o repo não estivesse lá. (teste do núcleo; e o teste do manifesto, que confere as configurações contra `docs/reference/settings.md`)
- [x] 9. Num repo montado pelo teste com `node_modules/left-pad/index.js` comitado, a leitura diz que as dependências estão guardadas; em `billing-api`, não; numa pasta `node_modules` que existe e o `.gitignore` cobre, não. (teste do adaptador, com o sandbox)

### O botão `Install`

- [x] 10. A linha com `hooks missing` e um comando de instalação tem o botão de ícone `desktop-download` com o tooltip `Install`, depois do `Start` e antes do `Pull` na ordem da tabela C4; sem o indicador, não tem. O comando fica fora da paleta de comandos. (teste da camada fina; e o teste do manifesto)
- [x] 11. Com `hooks missing` e sem comando, a linha não tem o botão, e o tooltip ganha, embaixo da linha do indicador, `Install unavailable: no install command for billing-api` (sem arquivo de trava, ou com o comando vazio na configuração) ou `Install unavailable: dependencies are committed`. (teste do núcleo; e da camada fina para o botão)
- [x] 12. O tipo da linha (`contextValue`) ganha a marca `.install` quando o botão vale: `subtask.install`, `subtask.behindRemote.install`, `subtask.shallow.install`. `subtask.noWorktree` e `subtask.running` nunca a têm. Avaliado cada `when` do manifesto contra todos os tipos de `subtask`: o `Install` aceita só os com a marca; o `Pull` aceita `subtask.behindRemote`, com ou sem a marca; o `Sync this repo` aceita `subtask`, `subtask.behindRemote` e `subtask.shallow`, com ou sem a marca; o `Unshallow` do menu aceita `subtask.shallow`, com ou sem a marca; o `Open in Jira` continua em todos; nenhum botão aceita `subtask.running`. (teste do manifesto, com o avaliador de `when` do simulador)
- [x] 13. Clicado o `Install` de `ACME-101`, a linha tem o tipo `subtask.running`, o ícone `loading~spin`, a descrição `installing…` e nenhum botão até a releitura do worktree que o fim da instalação pede; o port de instalação é chamado uma vez, com a pasta do worktree de `ACME-101` e `yarn install --frozen-lockfile`. Quando ele termina, a linha volta ao normal, sem `hooks missing`, e nenhum aviso aparece. (teste da camada fina, com o port de instalação imitado e segurado)
- [x] 14. Com `ticketree.installCommands` dando a `billing-api` um comando inofensivo que só cria a pasta gerada dos hooks, e a pasta `.husky/_` apagada do worktree de `ACME-101`, rodar a instalação desse worktree pelo adaptador faz a releitura seguinte não ter mais `hooks missing`, sem outro comando do usuário. (teste do adaptador, com o sandbox)

### A instalação

- [x] 15. O adaptador roda o comando no shell do sistema, com a pasta do worktree como pasta de trabalho e sem entrada de teclado: um comando que lê do teclado termina em vez de esperar. O ambiente é o da extensão, com `GIT_TERMINAL_PROMPT=0`. O que o comando escreve, na saída e na de erro, chega linha a linha enquanto ele roda. Saída 0 é instalado; outra, falha com o código. (teste do adaptador, com comandos inofensivos numa pasta temporária)
- [x] 16. A instalação que passa de 10 minutos é encerrada inteira, com o que o comando abriu (um `sleep` filho não sobrevive), e falha com `timed out after 10 minutes`, qualquer que seja o tempo que o teste dê. (teste do adaptador, com um tempo curto)
- [x] 17. O shell que não começa, ou a pasta que não existe, dá a falha com a primeira linha do erro do sistema. (teste do adaptador)
- [x] 18. O canal `Ticketree` recebe `Installing in {pasta}: {comando}` no começo, cada linha da saída enquanto chega, e no fim uma destas: `{pasta}: install finished`, `{pasta}: install failed with exit code {n}`, `{pasta}: timed out after 10 minutes` ou `{pasta}: {primeira linha do erro}`. Todo endereço com usuário ou senha perde a parte antes do `@`, como nas outras linhas. O canal nunca abre sozinho. (teste do núcleo para os textos; e da camada fina para o canal)
- [x] 19. Quando a instalação falha, aparece o aviso de erro `Install failed in billing-api (101).` com o botão `Show output`, que abre o canal; a linha deixa o estado carregando, e o canal não repete a linha do fim. Sai um aviso por instalação que falhou. Em `ACME-101` com `hooks missing`, a linha volta com o indicador e o botão `Install`. (teste da camada fina)

### Depois do Start

- [x] 20. Depois de um Start bem-sucedido de `ACME-102`, o port de instalação é chamado uma vez, com a pasta do worktree novo (`{pasta de ACME-102}/web-app`) como pasta de trabalho e `npm ci`. (teste da camada fina, com o Start e o port de instalação imitados)
- [x] 21. Do clique no Start até o fim da instalação, a linha nunca sai do estado carregando: `starting…`, depois `installing…`, sem passar pela linha normal; ela só sai depois da releitura que o fim da instalação pede. (teste da camada fina, com o port de instalação segurado)
- [x] 22. Quando a instalação depois do Start falha, o worktree e a branch criados ficam, aparece `Install failed in web-app (102).`, e a linha fica `102 web-app` normal, com os indicadores que a releitura der. (teste da camada fina)
- [x] 23. Num repo que guarda `node_modules` no git, o Start termina sem chamar a instalação, e a linha nunca mostra `installing…`. (teste do núcleo)
- [x] 24. Num repo sem arquivo de trava reconhecido e sem configuração, ou com o comando vazio na configuração, o Start termina sem chamar a instalação e nenhum aviso aparece. (teste do núcleo)
- [x] 25. Um Start que falha não chama a instalação. (teste do núcleo)

### A fila

- [x] 26. Uma instalação por vez na janela, na ordem dos pedidos: com a instalação de `ACME-102` rodando, o `Install` de `ACME-101` deixa as duas linhas em `installing…`, e o port só é chamado para `ACME-101` quando a de `ACME-102` termina, dando certo ou não. (teste do núcleo, com o port imitado; e da camada fina para as duas linhas)
- [x] 27. Nenhuma instalação começa sem um clique em `Start` ou em `Install`: abrir o workspace, ganhar foco, mudar arquivo, o Sync e a busca automática não chamam o port de instalação. (teste da camada fina)

### O simulador e os documentos

- [x] 28. O simulador tem os cenários `subtask-hooks-missing` (`101 billing-api  ↓3 ●2 hooks missing`, rótulo na cor de Atenção, o mouse em cima e o botão `Install` à vista) e `subtask-installing` (`102 web-app` com `loading~spin` e `installing…`, logo depois de um Start, com a branch nova embaixo), e `pnpm shot` grava as duas imagens de cada um. Os cenários que já existem não mudam. (captura do simulador) Na captura de `subtask-hooks-missing`, a sidebar de 340 px com os dois botões da linha corta a descrição em `↓3 ●2 hooks miss…`: o dono escolheu aceitar o corte (decisão 18 do planejamento).
- [x] 29. `DESIGN.md`, `GLOSSARY.md`, `docs/reference/git-commands.md`, `docs/reference/settings.md`, `docs/reference/manual-checks.md`, `fixtures/README.md`, a emenda do ADR 0009 e `docs/validation/` dizem o que o código faz. O roteiro do dono é `docs/validation/21-install-and-hooks.md`, com a linha na tabela de `docs/validation/README.md`. (conferido na revisão e no fechamento)
- [x] 30. `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm build` passam. (verificação do GitHub)

## Decisões já tomadas

- Instalar é ação de clique. O desenho põe a instalação em "só quando você manda"; depois do Start ela é parte daquele clique.
- A linha avisa de hooks ausentes. O teste em sandbox mostrou que, sem a parte gerada, o commit passa sem hook e sem aviso.
- A detecção é a do Husky, que é o que os repos do autor usam.
- Repo que versiona as dependências não instala. No inventário há um repo assim, e instalar ali sujaria o worktree.
- A extensão nunca contorna os hooks (ADR 0007).
- Os comandos rodam por linha de comando, no worktree (ADR 0008).

## Testing Decisions

- **Detectar hooks ausentes e escolher o comando (núcleo):** funções puras, testadas por tabela: os hooks (critérios 1 e 2), a ordem e a cor dos indicadores (3 e 4), o comando (7 e 8), o motivo no tooltip (11), os textos do canal e do aviso (18 e 19), o que o fim do Start pede (23 a 25) e a fila (26), com o port imitado.
- **Rodar a instalação e ler os fatos (adaptador):** nenhum teste roda um gerenciador de pacotes de verdade, porque precisaria de rede. A leitura dos fatos (5 e 9) e o `Install` que faz o indicador sumir (14) usam o sandbox e o comando inofensivo da configuração por repo. O adaptador de instalação usa comandos inofensivos numa pasta temporária: pasta de trabalho, saída ao vivo, código de saída, sem teclado, limite e falha ao começar (15 a 17).
- **A linha e os botões (camada fina):** testados com a imitação do `vscode` e o port de instalação imitado, que o teste segura para observar o estado carregando: o item Arquivo (6), o botão (10 e 11), o clique (13), o canal e o aviso (18 e 19), depois do Start (20 a 22), as duas linhas na fila (26) e nenhuma instalação sem clique (27).
- **Manifesto:** o botão fora da paleta, a configuração contra `docs/reference/settings.md` e os `when` avaliados contra os tipos (8, 10 e 12).
- **Dado de exemplo novo:** os clones de `billing-api` e `web-app` já guardavam `.husky/pre-commit`, e os worktrees de `ACME-101` e `ACME-201` ganharam os hooks instalados. Entrou primeiro em `fixtures/README.md`.
- **Captura:** os cenários `subtask-hooks-missing` e `subtask-installing` (28).
- **Sem teste dentro de um VS Code de verdade** nesta feature: o dono escolheu ficar como o documento diz.
- **Não se testa:** o conteúdo dos hooks, nem se a instalação de um repo real funciona.
- **Só o dono testa à mão** (`docs/reference/manual-checks.md` e `docs/validation/21-install-and-hooks.md`, parte 9): o Start num repo real com Husky, conferindo que a instalação cria a pasta gerada dentro do worktree e que um commit feito ali roda os hooks; o Start num repo que guarda `node_modules` no git; o `yarn install --frozen-lockfile` com o yarn 2 ou mais novo; e que a instalação acha o yarn, o npm e o pnpm do Codespace.

## Decisões do planejamento

O planejamento (SOF-390) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-12, num cartão de 17 perguntas, todas com a opção recomendada, menos a dos hooks instalados (decisão 6).

1. **De onde sai o comando:** do arquivo de trava na raiz do worktree, com uma configuração por repo que troca o comando. (Item 1 de "Em aberto".)
2. **Os comandos:** `pnpm install --frozen-lockfile`, `yarn install --frozen-lockfile` e `npm ci`, que nunca reescrevem o arquivo de trava.
3. **Mais de um arquivo de trava:** vale o primeiro na ordem pnpm, yarn, npm.
4. **A configuração:** `ticketree.installCommands`, um comando por nome de repo; o comando vazio desliga a instalação daquele repo.
5. **Dependências guardadas:** quando `node_modules` tem arquivo guardado no git, naquele worktree. (Item 2 de "Em aberto".)
6. **Hooks instalados:** a pasta gerada `.husky/_` existe no worktree **e** o git aponta para ela (`core.hooksPath`); o repo tem hooks quando `.husky` tem arquivo guardado no git. A opção recomendada era só a pasta; o dono pediu também a configuração do git.
7. **O fato a verificar:** planeja-se com o botão `Install` resolvendo os hooks, e o dono confere à mão, num repo real, se a instalação cria a pasta gerada dentro do worktree. Se não criar, vira uma feature de correções. (Item 3 de "Em aberto"; segue como pendência em `docs/reference/manual-checks.md`.)
8. **Sem comando:** `hooks missing` sem o botão, com o motivo no tooltip.
9. **Tempo limite:** 10 minutos, com o aviso de erro.
10. **Uma por vez:** em fila, e a que espera já mostra `installing…`.
11. **Depois do Start:** direto de `starting…` para `installing…`; a instalação que falha não desfaz o worktree.
12. **Sucesso:** sem aviso.
13. **Canal de saída:** a saída ao vivo, com uma linha de começo e uma de fim, sem abrir sozinho.
14. **Workspace de exemplo:** os worktrees de `ACME-101` e `ACME-201` ganham os hooks instalados, e as telas de hoje não mudam.
15. **Cenários:** `subtask-installing` com 102 em `web-app` instalando, e `subtask-hooks-missing` com 101 em `billing-api` e o botão `Install`.
16. **Decisões técnicas:** a marca no tipo da linha e os `when` por pedaço; o shell do sistema, na pasta do worktree, sem teclado; os dois comandos de git novos, registrados; o port de instalação, imitado nos testes.
17. **Onde testar:** como o documento diz, sem teste dentro de um VS Code de verdade.

Do dono, durante a implementação:

18. **A captura cortada** (SOF-424, critério 28): com a sidebar de 340 px (`DESIGN.md`) e os dois botões da linha, a captura de `subtask-hooks-missing` mostra `101 billing-api  ↓3 ●2 hooks miss…`. O dono, num cartão na SOF-376, em 2026-12-14, escolheu aceitar o corte, como o VS Code faz numa sidebar dessa largura. O texto inteiro continua no tooltip e no teste do cenário, e o `DESIGN.md` e o texto do indicador não mudam.

Decisões técnicas da spec, decorrentes das respostas:

- **Dependências guardadas vencem a configuração:** o documento diz, sem exceção, que um repo que versiona as dependências não instala, e a decisão 5 não abriu exceção. Um repo assim com hooks mostra `hooks missing` com `Install unavailable: dependencies are committed`.
- **Comando só com espaços:** vale como vazio e desliga, como a configuração do nome da branch trata o só espaços como vazio.
- **"Guardado no git" é o último commit do worktree:** num worktree recém-criado é o mesmo que o índice, e um comando só (`git ls-tree`) responde pelos dois, sem listar os milhares de arquivos de um `node_modules` guardado.
- **`core.hooksPath` aceito:** `.husky/_` (Husky 9) e `.husky` (Husky 5 a 8), relativos ou com o caminho absoluto do próprio worktree, com ou sem `/` no fim. Qualquer outro valor, ou nenhum, conta como hooks ausentes, porque o git não rodaria os hooks do `.husky`.
- **Em clone raso e em HEAD solto:** `hooks missing` aparece, como o `no access`, porque não é uma contagem que sairia errada.
- **Os fatos entram na leitura do worktree:** o botão e o tooltip precisam deles a cada leitura; a falha de um deles é falha da leitura, como as outras.
- **O comando é decidido de novo no clique:** a leitura pode ser velha; se no clique não há mais comando, nada roda e o worktree é relido.
- **Aviso sem a linha do erro:** `Install failed in billing-api (101).`, como o C11 já escreve. O motivo está no canal, que recebe a saída inteira.
- **`GIT_TERMINAL_PROMPT=0` no ambiente:** uma dependência buscada por git nunca para pedindo senha, como todo comando da extensão.
- **Fila própria:** a instalação não é git e pode levar minutos; na fila do Sync, ela atrasaria as buscas.
- **O canal não repete a linha do fim:** ela já é a linha da pasta que todo aviso de erro escreve.
- **O sandbox continua sem `ticketree.installCommands`:** ele traz só as configurações que um usuário teria. O roteiro de validação diz como pôr o comando inofensivo para ver a instalação dar certo, e como mostrar a falha.
- **ADR 0009:** a emenda ganha a instalação: a extensão roda o comando do repo no worktree, pelo botão `Install` ou logo depois de um Start que dá certo, e o que ele grava (as dependências, a pasta gerada, o `core.hooksPath` que o Husky grava no clone) é do comando, não um quinto lugar de dados da extensão.

Decisões da implementação, conferidas e registradas nos documentos de referência:

- **Os dois comandos de git novos** estão em `docs/reference/git-commands.md` com a marca **refeito**: `git ls-tree --name-only HEAD -- .husky node_modules` e `git config --get core.hooksPath`, conferidos no sandbox com git 2.47.3 por `src/node/worktree-status.test.ts`. A pasta gerada do Husky e os arquivos de trava são lidos do disco, e uma falha de disco além de "não existe" (`ELOOP`, por exemplo) é falha da leitura inteira. O comando de instalação tem a própria seção. A linha "A instalação de dependências de um repo real" de "O que não foi testado" continua lá.
- **Comando parado por um sinal:** falha com 128 mais o número do sinal, como o shell daria (`DESIGN.md`, C11).
- **A configuração refaz as linhas:** mudar `ticketree.installCommands` refaz as linhas na hora, sem reler o git, para o botão e o tooltip do critério 11 não ficarem velhos (`DESIGN.md`, C4).
- **A instalação do `Install` e a do fim do Start usam a mesma fila** (`createInstallQueue`): a próxima começa mesmo quando a anterior falha.

## Correções da feature 21 (SOF-513)

Cinco achados da entrega (SOF-502, SOF-503, SOF-504, SOF-505 e SOF-506) viraram a feature de correções SOF-513, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-513, SOF-514 (planejamento), SOF-521 (PR #223), SOF-524 (PR #224), SOF-522 (PR #221) e SOF-523 (PR #222). O dono decidiu em 2026-12-15, num cartão do planejamento (SOF-514). Foi escrita com a feature 22 já entregue: o estado de ação de uma linha (`pulling…`, `installing…`) é do worktree, e uma Sub-task pode ter uma linha por worktree.

Do dono:

1. **A instalação termina com o comando** (SOF-503, SOF-521). Quando o shell do comando sai, a extensão encerra na hora o que ele deixou rodando no grupo de processos dele (`SIGKILL` no grupo), espera as últimas linhas da saída por até 5 segundos, e dá o resultado do comando: `installed` com o código 0, a falha com o código de saída nos outros (128 mais o número do sinal, para um shell parado por sinal). Antes, a instalação só terminava quando a saída fechava, e um processo deixado para trás, como um vigia de arquivos ou um `sleep`, segurava a linha em `installing…` até o limite de 10 minutos encerrar o grupo, e aí contava como `installed`, sem aviso.
2. **No limite dos 10 minutos**, a extensão encerra o grupo inteiro, espera as últimas linhas pelos mesmos 5 segundos no máximo e dá a falha de tempo. Em nenhum dos dois casos a linha espera um processo que escapou do grupo: ela sai de `installing…` no máximo 5 segundos depois, e o que chegar depois disso não vai para o canal.
3. **O processo que escapou do grupo** (uma sessão própria, como um serviço que um script de instalação deixou rodando sozinho) não é procurado nem encerrado: a extensão não tem como achá-lo. A linha sai assim mesmo, sem texto novo: o aviso continua `Install failed in billing-api (101).`, e o canal continua com `{caminho do worktree}: timed out after 10 minutes`, `install failed with exit code {n}` ou `install finished`.
4. **Um clique em `Pull` ou `Install` com o repo da linha em Unshallow é ignorado calado** (SOF-502, SOF-524). O comando do botão recebe a linha do momento em que a árvore foi desenhada, e o clique numa linha de antes do Unshallow rodava o `git pull` ou a instalação junto com o Unshallow do mesmo repo. Agora, com o repo da linha com o Unshallow rodando ou esperando na fila, o clique não faz nada: nenhum aviso, nenhum comando de git ou de instalação, nenhuma releitura, e a linha continua `unshallowing…`, como num segundo clique enquanto a ação roda. Numa Sub-task com um worktree extra, só a linha do repo em Unshallow recusa.
5. **O Start de uma Sub-task sem worktree e o Unshallow pedido durante um Pull ou um Install ficam como estão.** Só o Pull e o Install esperam o Unshallow.
6. **O teste do manifesto lê `docs/reference/settings.md`, nos dois sentidos** (SOF-505, SOF-522). Toda configuração do manifesto tem uma linha no documento, com o mesmo tipo e o mesmo padrão; e toda linha do documento de uma feature já entregue tem a configuração no manifesto. As de features futuras ficam de fora. Antes, o teste comparava com uma cópia escrita nele mesmo, e o documento e o manifesto já tinham se afastado.
7. **A descrição de `ticketree.installCommands` na tela de configurações diz tudo o que o documento diz** (SOF-505, SOF-522): o exemplo de `billing-api`, que só espaços também desliga, que um valor que não é texto vale como se o repo não estivesse lá, e que num repo com as dependências no git nada instala. `docs/reference/settings.md` não mudou.
8. **O teste do Unshallow com o remoto de `docs-site` apagado espera a busca da abertura acabar** (SOF-506, SOF-523) antes de tirar o remoto do lugar, para ela não falhar pelo remoto sumido, marcar `docs-site` como `no access` e deixar uma PR vermelha sem motivo. Só esse teste mudou.
9. **Quatro tickets:** a instalação que termina com o comando, com a frase dos 10 minutos no adaptador (SOF-521); o clique durante o Unshallow (SOF-524); o teste do manifesto (SOF-522); e o teste do Unshallow (SOF-523). Os testes ficaram onde a feature já testa cada parte, sem VS Code de verdade, sem cenário novo e sem `pnpm shot`: nenhuma tela desenhada mudou.

Do planejamento, por ser detalhe que não muda a tela:

10. **A frase dos 10 minutos mora no adaptador** (SOF-504, SOF-521), ao lado do limite, como o adaptador do `gh` faz com os 30 segundos. O resultado de tempo esgotado do porto da instalação passou a levar um `detail`, o texto da falha, como o de um comando que não começou; o núcleo escreve no canal `{caminho do worktree}: {detail}` e não guarda mais a frase. O texto na tela e no canal não mudou. Os 5 segundos são uma constante do adaptador (`DEFAULT_INSTALL_GRACE_MS`), ao lado do limite (`DEFAULT_INSTALL_TIMEOUT_MS`), e um teste pode dar outro valor.
11. **Depois dos 5 segundos o adaptador fecha o lado dele da saída**, nos dois fluxos: nada mais chega a `onLine`, e o processo escapado não segura nada da extensão. Num sistema sem grupos de processos, o encerramento continua caindo no shell, e vale o limite de 5 segundos.
12. **A recusa do clique fica na camada fina**, ao lado da que já recusa o clique numa linha com uma ação rodando, e olha o repo da linha. Os comandos do `Pull` e do `Install` recebem o conjunto do Unshallow que a montagem da extensão já cria. O Add extra repo, que como o Start cria um worktree a partir do clone, também fica como está, e a instalação do fim de um Start, que não passa pelo botão, não muda.
13. **"Feature já entregue", no teste das configurações,** é a de `docs/features/` que `docs/README.md` marca com `Estado: entregue`. O tipo e o padrão do documento são lidos por uma tabela de conversão (`texto`, `lista de textos`, `objeto de nome de repo para texto` e `sim ou não`; o padrão em código é o texto, o que começa com `[` ou `{` é JSON, `vazio` é o texto vazio), e um tipo desconhecido quebra o teste, com o nome da configuração. A descrição continua conferida em inglês no teste; a tradução é do revisor.
14. **O teste do Unshallow espera a busca da abertura** do jeito que os testes da busca automática e do item da busca na status bar já esperam (`vi.waitFor` no item da busca, até `fetched`), sem peça nova na extensão. Os outros testes que abrem o workspace de exemplo não foram revistos atrás da mesma corrida.
15. **O ticket do clique durante o Unshallow esperou o da instalação**, porque os dois mexem no teste da camada fina do Install e no `DESIGN.md`.

Fora do escopo, por decisão do dono: um aviso para o clique recusado; o Start e o Add extra repo esperarem o Unshallow, e o Unshallow esperar um Pull ou um Install; uma linha nova no canal sobre um processo que escapou, e procurar ou encerrar esse processo; deixar vivo o que o comando deixou no grupo; mudar `docs/reference/settings.md` ou comparar a descrição em português com a do manifesto.

Mudou: o C4 do `DESIGN.md` ("Botão `desktop-download` da `subtask`" e "Botão `repo-pull` da `subtask`", a recusa calada do clique durante o Unshallow); o C11 ("Erro da instalação" e "Canal da instalação", a regra do fim da instalação); o roteiro `docs/validation/21-install-and-hooks.md`, com a parte 8 nova, o passo 26 (um comando que deixa um `sleep` em segundo plano) e a numeração seguinte (a parte do Codespace virou a 9, e os passos 26 a 31 viraram 27 a 32); a descrição de `ticketree.installCommands` no `package.json`. Nenhum termo novo no glossário. `docs/reference/settings.md`, `GLOSSARY.md`, `docs/reference/git-commands.md`, `docs/reference/file-formats.md`, `docs/reference/manual-checks.md` (além da referência à parte do Codespace, que passou de 8 a 9) e `fixtures/` não mudaram de conteúdo. Na tela muda só o tempo em que a linha fica em `installing…` quando o comando deixa um processo para trás, e a recusa calada do clique em `Pull` e `Install` durante o `unshallowing…`.

## Correções da feature 21, segunda rodada (SOF-533)

Cinco achados da revisão da primeira rodada (SOF-525, SOF-526, SOF-527, SOF-528 e SOF-530) viraram a feature de correções SOF-533, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-533, SOF-534 (planejamento), SOF-540 (PR #230), SOF-541 (PR #231) e SOF-542 (PR #229). O dono decidiu em 2026-12-15, num cartão do planejamento (SOF-534). Nenhuma delas muda o que quem usa a extensão vê: são correções de testes e de documentos.

Do dono:

1. **O teste das configurações confere toda linha da tabela** (SOF-525, SOF-540). Toda linha da tabela "Configurações" de `docs/reference/settings.md` tem de ter o nome entre crases e uma coluna "Entra com" entre crases que aponta um arquivo que existe: uma feature de `docs/features/`, pelo nome sem `.md` (`21-install-and-hooks`), ou um arquivo de `docs/backlog/`, com `.md` (`27-commit`), como a tabela escreve hoje. Uma linha que não segue isso quebra o teste, com o nome da configuração ou a linha que ele não leu. Antes, uma célula sem crases, com `.md` numa feature, ou uma coluna nova depois de "Entra com" deixava a configuração de fora da cobrança do manifesto, calada, e uma linha com o nome sem crases sumia nos dois sentidos. O manifesto e o documento não mudaram.
2. **As janelas do grupo do Unshallow com o sandbox não se cruzam** (SOF-526, SOF-541). Ao abrir uma janela nova no sandbox, o teste desliga antes a anterior e espera o trabalho dela acabar, para a busca da abertura de uma não se cruzar com a da outra (uma falha pela trava de ref deixaria `docs-site` em `no access` e a PR vermelha, como em SOF-506). Vale para os dois grupos do arquivo que usam essa parte. A espera do teste do remoto apagado pelo item da busca dizer `fetched …` ficou, porque protege contra a busca da própria janela.
3. **A espera pelo Unshallow confere que ele começou** (SOF-530, SOF-542). Nos testes do clique em `Pull` e em `Install` durante o Unshallow, a parte do teste que pede o Unshallow espera a linha do repo pedido, na view Reference, dizer `unshallowing…`, e quebra se não disser dentro da espera. Antes, os testes esperavam a linha da Sub-task mostrar uma descrição que ela já tinha, a espera saía na primeira volta, e as contraprovas passavam mesmo se o Unshallow de `docs-site` não começasse.
4. **A linha "Instalar as dependências de um worktree" de `docs/reference/git-commands.md` diz o fim de hoje da instalação** (SOF-528, no fechamento, sem ticket): o grupo encerrado quando o shell sai, o resultado do shell, a espera de 5 segundos pela saída, o mesmo no limite dos 10 minutos, o processo escapado que não é procurado, a frase do limite no adaptador, e os testes de `src/node/install.test.ts`. A marca continua `refeito`.
5. **SOF-527 ficou sem ticket**: a parte errada do roteiro em `docs/reference/manual-checks.md` (parte 8 no lugar da 9) já tinha sido corrigida no fechamento da primeira rodada (SOF-531, commit `d8ef8b5`).

Do planejamento, por ser detalhe que não muda a tela:

6. **Três tickets, ao mesmo tempo**, cada um num arquivo de teste (a correção 3 em dois, o do `Pull` e o do `Install`, num ticket só). As correções 1 e 3 foram provadas estragando o defeito uma vez, sem commitar, e vendo o teste quebrar. A 2 ganhou um teste novo (`opens a window only once the one before is off and the fetch it started when it opened has ended`), que falha sem a correção: atrasar a busca da abertura não quebrou o teste do remoto apagado nem sem a correção, porque um `git fetch` sem nada novo no remoto não disputa a trava de ref, e o risco do SOF-526 continua lido no código, sem reprodução.
7. **Só o arquivo do Unshallow foi revisto** para a corrida das janelas: os outros testes que abrem a extensão no sandbox de verdade não foram, e uma corrida igual neles virou um achado separado, o SOF-544 (`reference-view`, `stories-view`, `file-decorations`, `tab-labels` e `conflict-preview` deixam a janela de cada teste ligada até o `afterAll`).

Nada mudou na tela nem no código da extensão: sem `pnpm shot`, sem cenário novo, e `DESIGN.md`, `GLOSSARY.md`, `docs/validation/21-install-and-hooks.md` e `docs/reference/manual-checks.md` ficaram como estavam. Mudou `docs/reference/git-commands.md`, só na linha da instalação.

## Correções da feature 21, terceira rodada (SOF-548)

Dois achados da revisão da segunda rodada (SOF-544 e SOF-545) viraram a feature de correções SOF-548, que não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-548, SOF-549 (planejamento) e SOF-552 (PR #235). O dono decidiu em 2026-12-15, num cartão do planejamento (SOF-549). Ela não muda o que quem usa a extensão vê: é uma correção de testes e de um documento.

Do dono:

1. **A janela de cada teste com o sandbox é desligada no fim do teste** (SOF-544, SOF-545, SOF-552). Cada grupo de teste que abre a extensão no sandbox de pasta temporária ganhou um `afterEach` que chama `turnOff()` e espera o trabalho da janela acabar, antes de o teste seguinte limpar a imitação (`host.reset()`) e abrir a dele. Antes, a janela de um teste só era desligada no `afterAll` do grupo, e a busca, a leitura, o aviso ou a linha do canal de saída dela cruzavam com o teste seguinte. Resolve os dois achados de uma vez: no teste seguinte não há janela anterior ligada, nem antes nem depois da limpeza.
2. **Vale para todos os grupos que abrem a extensão no sandbox**, e não só para os cinco do SOF-544: a view Reference, a view Stories, a marca dos arquivos, os nomes das abas, a prévia de conflito, os arquivos alterados de uma Sub-task, o Sync this repo, o Where am I, as travas da Reference, o repo `legacy-reports` sem acesso, a busca automática e o Unshallow (a parte que monta o sandbox e abre a extensão, usada pelos dois grupos dele).
3. **Dois grupos em que uma janela aberta uma vez serve a vários testes** (a busca automática depois de um commit novo no remoto de `billing-api` e um ciclo; o Sync de `billing-api` depois desse commit) ligam a janela com um `createTurnedOn()` só deles e a desligam no `afterAll` do grupo pequeno, antes de qualquer teste seguinte do arquivo. O `afterEach` do grupo de fora não toca nela. Nenhum dos dois foi refeito para abrir uma janela por teste.
4. **As reservas ficam**: no Unshallow, abrir uma janela continua desligando antes a anterior e esperando o trabalho dela (o teste que abre duas janelas no mesmo teste precisa disso), e o `afterAll` de cada grupo continua desligando tudo antes de apagar a pasta do sandbox.
5. **O `sim/README.md` descreve o desligamento de hoje**: a janela de cada teste é desligada no fim do teste, e o grupo em que uma janela serve a vários testes a desliga no fim desse grupo (SOF-552, no mesmo ticket).
6. **Um ticket só**, porque as duas correções são a mesma mudança, nos mesmos arquivos de teste. O ajudante `createTurnedOn`, a extensão, a imitação do VS Code e os dados de exemplo não mudaram; o passo de fim de teste ficou escrito em cada grupo, à vista de quem lê o teste, e não dentro do ajudante.

Do planejamento, por ser detalhe que não muda a tela:

7. **A prova foi estragar o defeito uma vez, sem commitar**, no grupo "the button Unshallow, with the real adapters and the sandbox": a janela do teste 2 ganhou uma busca de abertura presa por 3 segundos que mostra um aviso no fim. Sem o `afterEach`, o teste 3 começou 10 ms depois do fim do corpo do teste 2, com a busca ainda presa, e falhou com o aviso na `host.messages`. Com o `afterEach`, o teste 3 só começou depois de a busca acabar, sem aviso, e passou. Nenhum teste novo entrou: conferir o que o teste anterior deixou dependeria da ordem dos testes. Os 13 arquivos afetados (os 12 do ticket e `turn-off.test.ts`) passaram, 513 testes; a execução completa roda na verificação do GitHub.
8. **Fora do escopo**: levar o desligamento de fim de teste para dentro do ajudante; refazer os dois grupos de janela compartilhada para uma janela por teste; tirar as reservas; um teste novo que confira o desligamento.
9. **Achado da spec, no backlog:** SOF-550 (nos dois grupos de janela compartilhada, a conferência de que não houve aviso roda depois da limpeza da imitação e nunca falha).

Nada mudou na tela nem no código da extensão: sem `pnpm shot`, sem cenário novo, e `DESIGN.md`, `GLOSSARY.md`, `docs/validation/21-install-and-hooks.md`, `docs/reference/` e `fixtures/` ficaram como estavam. Mudou `sim/README.md`, só na descrição do desligamento. Nenhum termo novo no glossário.

## Correções da feature 21, quarta rodada (SOF-556)

Um achado da spec da terceira rodada (SOF-550) virou a feature de correções SOF-556, que não tem documento próprio: o que ela mudou fica aqui. Spec e ticket estão nas issues SOF-556, SOF-557 (planejamento) e SOF-558 (PR #242). O dono decidiu em 2026-12-15, num cartão do planejamento (SOF-557). Ela não muda o que quem usa a extensão vê: é uma correção de testes e de um documento.

Do dono:

1. **O preparo de cada grupo de janela compartilhada guarda o que a janela mostrou, e o teste confere o guardado** (SOF-550, SOF-558). Nos dois grupos em que uma janela aberta uma vez no sandbox serve a vários testes, o teste de "nenhum aviso" lia a imitação do VS Code depois de o `host.reset()` do `beforeEach` do topo do arquivo já a ter limpado, e por isso nunca falhava: um aviso indevido, o canal de saída aberto ou uma confirmação passariam sem nenhum teste ver. Agora o `beforeAll` do grupo guarda, logo depois do trabalho da janela, uma cópia dos avisos (`[...host.messages]`), e o teste confere a cópia. A cópia é de verdade, e não a referência ao arquivo de avisos, que a limpeza troca.
   - **Busca automática** (`src/vscode/background-refresh.test.ts`, grupo "after a new commit on the main branch of the remote of billing-api and a cycle"): o preparo guarda também se o canal de saída `Ticketree` foi aberto (`host.outputShown('Ticketree')`). O teste "goes on past legacy-reports, which has no remote, and shows no message" confere `[]` e `false` guardados.
   - **Sync de `billing-api`** (`src/vscode/sync.test.ts`, grupo "after a new commit on the main branch of the remote of billing-api"): o teste "asks for no confirmation" confere os avisos guardados, `[]`. Continua conferindo só os avisos, sem o canal de saída: isso seria uma promessa nova.
2. **A cópia cobre desde a abertura da janela até o fim do ciclo ou do Sync.** O preparo limpa a imitação no começo, antes de abrir a janela, e tira a cópia no fim; um aviso mostrado na abertura conta.
3. **A limpeza antes de cada teste continua como está**, nos dois arquivos, e cada teste do grupo lê só o que o preparo guardou, sem depender da ordem dos outros.
4. **Se a extensão mostrasse de fato um aviso ali**, o ticket pararia e perguntaria ao dono, sem mudar a extensão nem o teste para aceitar o aviso. Não foi preciso: com a correção e sem estrago, os dois grupos passaram.
5. **O `sim/README.md` diz a convenção** (SOF-558, no mesmo ticket): num grupo em que uma janela serve a vários testes, a limpeza da imitação antes de cada teste apaga os avisos e o canal de saída; por isso o preparo guarda o que o teste confere (uma cópia dos avisos e se o canal foi aberto), e o teste confere o que foi guardado.
6. **Um ticket só**, porque as duas correções são a mesma mudança, em dois arquivos de teste, mais a frase do `sim/README.md`.

Do planejamento, por ser fato e não escolha:

7. **O resumo do primeiro uso (feature 23) não aparece nesses dois grupos:** na imitação as views começam escondidas, e nenhum dos grupos torna uma view visível. Conferido na `main` em `f39f31d` e de novo com a feature 23 inteira na `main`.
8. **A prova foi estragar o defeito uma vez, sem commitar:** a porta do git de cada grupo embrulhada para mostrar um aviso numa busca (a de `legacy-reports` na busca automática, a de `billing-api` no Sync), e, para o canal de saída, um canal `Ticketree` criado antes da janela e mostrado na busca de `legacy-reports`. Sem a correção, com o estrago: os testes dos dois arquivos passaram (86 de 86), e o do canal também (24 de 24). Com a correção e o mesmo estrago: "asks for no confirmation" e "goes on past legacy-reports, which has no remote, and shows no message" falharam, com o aviso nos avisos recebidos; e com o canal aberto, o segundo falhou com `expected true to be false`. Com a correção e sem estrago, 86 de 86. Nenhum teste novo entrou.
9. **Fora do escopo:** conferir o canal de saída no teste do Sync; tirar a limpeza antes de cada teste ou mover a conferência para dentro do preparo; um teste novo que prove a correção; qualquer mudança no código da extensão, no simulador, no `DESIGN.md` ou no roteiro de validação.

Nada mudou na tela nem no código da extensão: sem `pnpm shot`, sem cenário novo, e `DESIGN.md`, `GLOSSARY.md`, `docs/validation/21-install-and-hooks.md`, `docs/reference/` e `fixtures/` ficaram como estavam. Mudou `sim/README.md`, só com a frase sobre o grupo de janela compartilhada. Nenhum termo novo no glossário.

## Notas

- **O arquivo de trava de mentira do sandbox:** a spec dizia que o `npm ci` de `ACME-102` falharia sem usar a rede. Conferido com o npm 11.19, ele dá certo: com um arquivo de trava `{}` e um manifesto sem dependência, sai com código 0; o `yarn install --frozen-lockfile` 1.22 com o `yarn.lock` vazio também. O roteiro de validação mostra a falha com um comando que falha de propósito, posto em `ticketree.installCommands`, e não com o arquivo de trava de mentira. Depois do Start de `ACME-102`, a linha vira `local only hooks missing`: o `web-app` de mentira não tem o Husky e não cria os hooks.
- **Os worktrees novos do sandbox mostram `hooks missing`:** um worktree novo de `billing-api` ou `web-app` nasce sem `.husky/_`. Os testes e os roteiros que conferem a descrição deles (por exemplo `docs/validation/20-start-subtask.md`) foram atualizados. No simulador, o worktree novo de um Start nunca tem `.husky`, ao contrário do sandbox (SOF-501).
- **Achados da entrega, no backlog:** SOF-501 (o simulador e o sandbox divergem no `.husky` de um worktree novo), SOF-502 (o Pull e o Install de uma linha antiga rodam durante o Unshallow do repo), SOF-503 (a instalação que passou do limite ainda espera o `close`), SOF-504 (os 10 minutos ficam em duas camadas sem nada que os amarre), SOF-505 (os testes do manifesto não leem `docs/reference/settings.md`) e SOF-506 (o teste do Unshallow com o remoto apagado falhou uma vez no GitHub).
- **O que o dono confere:** `docs/validation/21-install-and-hooks.md`, partes 1 a 8 no sandbox e parte 9 num repo real com Husky, no Codespace. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono rodar o roteiro.

## Fora do escopo

- Outros gerenciadores de hooks além do Husky.
- Atualizar dependências quando o arquivo de trava muda depois de um Update ou Pull.
- Conferir os hooks antes do commit: é de `27-commit`.
- Instalar na Reference.
- Instalar depois do `Add extra repo…` (feature 22): a spec dela não pede. O worktree extra mostra `hooks missing` e o botão `Install` como qualquer outro.
- Mostrar o progresso da instalação em porcentagem.
- Cancelar uma instalação que está rodando.

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `04-worktree-status`: a sequência de indicadores onde `hooks missing` entra.
- `20-start-subtask`: o momento em que a instalação começa.
