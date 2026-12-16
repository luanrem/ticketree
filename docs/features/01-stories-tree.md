# 01: Stories tree

## O que é

Você abre o workspace e, na sidebar do Ticketree, vê as suas Stories com as Sub-tasks de cada uma, o repo e a branch em que cada Sub-task está. Não precisa ler caminho nem rodar comando para saber o que existe e onde está o código de cada uma.

## Como deve ser

- A activity bar ganha o ícone do Ticketree. Dentro dele há a view `Stories`.
- Cada Story da Stories folder vira uma linha, com a short key e o título lido do issue file dela. Story sem issue file mostra só a short key.
- Quem diz se uma pasta é uma Story é o rastreador, pelo que a skill gravou no issue file: é Story a pasta do primeiro nível cujo nome é uma issue key e cujo issue file tem o tipo `Story`. Os tipos que contam como Story são configuráveis.
- Uma pasta com nome de issue key que ainda não tem issue file é tratada como Story, desde que não tenha plano próprio. É o caso da Story que acabou de ser criada e ainda não foi buscada.
- Dentro da Story, cada Sub-task vira uma linha com a short key e o nome do repo.
- O repo de uma Sub-task é o nome da pasta do worktree dela. Sem worktree, é o repo escrito no primeiro plan ticket. Sem os dois, a linha mostra só a short key.
- Sub-task com worktree tem, dentro, uma linha com a branch em que o worktree está.
- Sub-task sem worktree mostra `no worktree` e fica com o ícone apagado.
- Tudo o que está na Stories folder e não é Story aparece junto, numa linha `Other folders` no fim, fechada. A state folder nunca aparece.
- A árvore se atualiza sozinha quando algo muda na Stories folder e quando a janela volta a ter foco. Não há botão de atualizar.
- Sem nenhuma Story, a view mostra o texto de view vazia.
- Ícones, textos, ordem e abertura inicial seguem os componentes C3, C4 e C10 do `DESIGN.md`.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] O manifesto declara um contêiner `Ticketree` na activity bar, com o ícone `media/ticketree.svg`, e nele a view de id `ticketree.stories` e nome `Stories`. (teste da camada fina)
- [x] O manifesto declara as configurações `ticketree.storiesFolder` (padrão `z-tickets`), `ticketree.storyIssueTypes` (padrão uma lista só com `Story`), `ticketree.plan.folder` (padrão `tickets`) e `ticketree.plan.repoMarker` (padrão `**Repo:**`). (teste da camada fina)
- [x] Uma pasta do primeiro nível com nome de issue key e issue file de tipo `Story` é uma Story. A comparação do tipo ignora maiúsculas e minúsculas. (teste do núcleo)
- [x] Uma pasta com nome de issue key e issue file de outro tipo, como a `OPS-7` dos dados de exemplo, de tipo `Task`, vai para `Other folders`, com ou sem plano. (teste do núcleo)
- [x] Com `ticketree.storyIssueTypes` contendo `Story` e `Task`, a `OPS-7` passa a ser uma Story. (teste do núcleo)
- [x] Uma pasta com nome de issue key, sem issue file e sem plano próprio, é uma Story. A mesma pasta com plano próprio vai para `Other folders`. (teste do núcleo)
- [x] Uma pasta cujo nome não é uma issue key vai para `Other folders`, tenha o que tiver dentro. (teste do núcleo)
- [x] Com os dados de exemplo, a view tem quatro linhas no primeiro nível, nesta ordem: Story 100, Story 200, Story 300, `Other folders`. (teste do núcleo)
- [x] A linha da Story `ACME-100` tem o rótulo `100 Late fees on invoices`, com destaque nos caracteres 0 a 3, o ícone `circle-filled` e o tipo `story`. (teste da camada fina)
- [x] O tooltip dessa linha é `ACME-100 Late fees on invoices` na primeira linha e `In Progress, as of 2026-11-20` na segunda. (teste da camada fina)
- [x] Uma Story cuja pasta não tem issue file tem como rótulo só a short key, sem espaço no fim, e não tem tooltip de status. (teste do núcleo)
- [x] A Sub-task `ACME-101` tem o rótulo `101 billing-api`, o ícone `repo`, o tipo `subtask`, a descrição vazia e exatamente uma linha filha, de tipo `branch`, ícone `git-branch` e rótulo `ACME-101-late-fee`. (teste da camada fina, com o sandbox)
- [x] A Sub-task `ACME-102`, sem worktree e com plano, tem o rótulo `102 web-app`, a descrição `no worktree`, o ícone `repo` na cor `disabledForeground` e, nesta feature, nenhuma linha filha. (teste da camada fina)
- [x] Uma Sub-task sem worktree e sem plano tem o rótulo igual à short key e a descrição `no worktree`. (teste do núcleo)
- [x] As Stories aparecem em ordem crescente de número, e as Sub-tasks de cada Story também. (teste do núcleo)
- [x] A linha `Other folders` é a última, tem a descrição `(3)` com os dados de exemplo, começa fechada, e os filhos dela são os nomes das pastas em ordem alfabética. (teste da camada fina)
- [x] Nenhuma linha, em nenhum nível, tem o nome da state folder. (teste do núcleo)
- [x] A Story 100, que tem worktree, começa aberta. A Story 300, que não tem nenhum, começa fechada. (teste da camada fina)
- [x] Com a Stories folder vazia ou inexistente, a view não tem linhas e a mensagem dela é `No Stories found in z-tickets.` (teste da camada fina)
- [x] Depois que uma pasta de Sub-task nova aparece dentro de uma Story e o vigia de arquivos avisa, a view anuncia a mudança e a leitura seguinte traz a linha nova, sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [x] Quando a janela volta a ter foco, a view relê a Stories folder. (teste da camada fina)
- [x] O simulador tem o cenário `stories-basic`, e `pnpm shot` grava `stories-basic.dark.png` e `stories-basic.light.png`, com as linhas dos critérios acima visíveis. (captura do simulador)
- [x] No VS Code de verdade, aberto no sandbox, a extensão ativa sem erro e informa as três Stories dos dados de exemplo. (teste dentro do VS Code, só na verificação do GitHub)

## Decisões já tomadas

- O layout é aninhado: Story, dentro dela a Sub-task, dentro dela o worktree. É o que as skills do autor já gravam (ADR 0001).
- Quem decide o que é Story é o rastreador. A extensão não o consulta e não há busca automática de issue: o usuário pede ao Claude Code, que busca a issue e grava o issue file na pasta. A extensão lê dali, e funciona sem ele (ADR 0006).
- Pasta sem issue file conta como Story se o nome é issue key e ela não tem plano próprio. Sem isso, a Story recém-criada só apareceria depois da primeira busca.
- O padrão de `ticketree.storiesFolder` é `z-tickets`: é o nome que o autor já usa.
- A árvore é a nativa do VS Code, sem tela própria. É mais barata e fica igual ao resto do editor (ADR 0002).
- Título e status vêm do issue file. A extensão não consulta o rastreador: quem busca a issue são as skills (ADR 0006).
- A linha mostra a short key; a chave inteira fica no tooltip. A sidebar é estreita e a Sub-task é de um repo só, então o número basta.
- O issue file é lido com tolerância, porque o formato das linhas não é fixo. Vale a primeira linha que começar com `Summary`, `Status`, `Key`, `Type` ou `Parent`, com ou sem negrito, seguida de dois-pontos. A data vem da linha `Fetched from Jira on <data>`. O que não for achado fica em branco.
- "Other folders" só lista. Ticket sem pai e layout antigo ficam ali até a feature de mover.
- A árvore se atualiza sozinha: em segundo plano a extensão só muda o que ninguém edita, e reler pastas não muda nada.
- Interface em inglês, porque a extensão vai ser exportada.

## Decisões do planejamento

O documento não dizia estes pontos. O planejamento (SOF-39) escolheu cada um e o dono decidiu numa rodada de perguntas em 2026-11-27: confirmou 11 e trocou 4 (os itens 6, 7, 10 e 11 abaixo).

1. **Ordem alfabética de `Other folders`:** a do Explorer do VS Code, sem diferenciar maiúsculas e minúsculas, com números comparados pelo valor e pontuação antes das letras. Com os dados de exemplo: `_retro`, `OPS-7`, `scratch`.
2. **Mesmo número, prefixos diferentes:** as Stories (e as Sub-tasks) desempatam pela chave inteira, na mesma ordem do item 1.
3. **Sem nenhuma Other folder,** a linha `Other folders` não existe.
4. **Só Other folders, nenhuma Story:** a view mostra a mensagem de view vazia e, abaixo, a linha `Other folders`. Com a Stories folder vazia ou ausente, nenhuma linha.
5. **Workspace sem pasta aberta:** igual à Stories folder ausente. Com várias pastas, vale a primeira.
6. **Sub-task confere o issue file.** É a pasta de nome issue key dentro da Story, menos a que tem issue file com `Parent` preenchido e diferente da chave inteira da Story (comparada sem os espaços das pontas). Sem issue file, ou com o `Parent` em branco, a pasta conta. A pasta que não conta não aparece em lugar nenhum nesta feature, como as pastas de notas.
7. **Worktree confirmado pelo git.** A extensão pergunta ao `git` se cada pasta da Sub-task, fora a pasta de plano, é a raiz de um worktree, em vez de olhar a entrada `.git`. É mais certo e mais lento. O comando é `git rev-parse --show-toplevel` comparado ao caminho real da pasta; o `--show-prefix`, que o planejamento tinha como candidato, falhou no sandbox (`docs/reference/git-commands.md`, segunda tabela). Um clone completo dentro da Sub-task também conta. Git que não roda (não instalado): a pasta não conta e o erro vai para o canal de saída `Ticketree`, sem aviso.
8. **Plano** existe quando a pasta de plano tem pelo menos um `.md`; o "primeiro plan ticket" é o primeiro por nome de arquivo.
9. **Tooltip sem título:** só a chave inteira, sem espaço no fim. O mesmo para a Sub-task.
10. **Cor dos ícones** de Story e de Sub-task com worktree: `charts.blue`, cor fixa do tema, até a feature 02 dar uma cor a cada Story. Entrou no `DESIGN.md` antes.
11. **HEAD solto ou falha do git ao ler a branch:** a linha `branch` não aparece, a Sub-task continua como "com worktree" e sai um aviso de erro (C11) com o botão `Show output`, que abre o canal de saída `Ticketree`. O aviso se repete a cada releitura enquanto o problema durar. Os textos são `Detached HEAD in {repo} ({shortKey}).` e `Reading the branch failed in {repo} ({shortKey}).`.
12. **Pastas ocultas** do primeiro nível, menos a state folder, vão para `Other folders`. Se a Stories folder for um repo git, a pasta `.git` dela aparece ali.
13. **Mudança de configuração:** a releitura usa sempre o valor atual. O vigia é criado na ativação, para a Stories folder daquele momento: trocar `ticketree.storiesFolder` vale a partir do próximo foco da janela, e o vigia acompanha depois de recarregar a janela. Registro da decisão da época: as correções da feature 23 (SOF-570) mudaram isso, e trocar `ticketree.storiesFolder` vale na hora, para a leitura e para o vigia, sem recarregar a janela.
14. **Teste dentro do VS Code:** `activate` devolve um objeto pequeno, só para teste, com as chaves das Stories que a view mostra. Não é comando nem tela.
15. **Vigia:** cobre só os níveis que a árvore lê (Story, Sub-task, issue files, pastas da Sub-task, a entrada `.git` dentro delas e os plan tickets), não o conteúdo dos worktrees. Salvar um arquivo de código não relê a árvore; a troca de branch aparece no próximo foco.

## Testing Decisions

- **Leitura da Stories folder (núcleo):** uma função que recebe um port de sistema de arquivos e devolve o modelo (Stories, Sub-tasks, worktrees, Other folders). Testada com um port em memória, uma árvore de pastas por caso. É onde ficam os casos de borda: sem issue file, sem plano, pasta estranha, state folder.
- **Leitura do issue file e do plan ticket (núcleo):** funções puras de texto para campos. Testadas com os arquivos dos dados de exemplo e com variações de formato.
- **Modelo para linhas (núcleo):** uma função pura que devolve as linhas como dados (rótulo, destaque, descrição, ícone, cor, tipo, abertura). Testada por tabela, contra o C4 do `DESIGN.md`.
- **A view (camada fina):** registra a view e converte linha em `TreeItem`. Testada com a imitação do `vscode`, conferindo os campos que a view entrega e o anúncio de mudança.
- **Adaptador de disco e de git (adaptador):** testado contra o sandbox, que tem repos de verdade. É o único teste desta feature que roda `git`.
- **Dentro do VS Code:** um teste só, do caminho principal, que roda apenas no GitHub.
- **Não se testa:** como o VS Code desenha a linha, e o resto do conteúdo do issue file.
- **Só o dono testa à mão:** instalar a extensão no Codespace dele e conferir a árvore contra as pastas reais.

## Em aberto (para o grill)

Nada.

## Fora do escopo

- Cor da Story no ícone (feature 02).
- Indicadores do git, arquivos alterados, PR e plano na linha da Sub-task.
- Sessões, links do Jira e do doc, e notas dentro da Story.
- Qualquer botão de linha ou de título, e o menu de contexto.
- Criar Story, registrar Sub-task e criar worktree.
- Mais de um worktree na mesma Sub-task: a árvore mostra o primeiro em ordem alfabética, até a feature `22-extra-repo`.

## Depende de

Nada.
