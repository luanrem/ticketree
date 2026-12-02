# 04: Worktree status

## O que é

Cada Sub-task com worktree mostra, na própria linha, o quanto está atrás da default, o quanto está atrás do próprio remoto, quantos commits ainda não enviou e quantos arquivos têm alteração. O mesmo resumo aparece na status bar para o arquivo ativo. Você sabe o estado de cada cópia sem abrir um terminal.

## Como deve ser

- A descrição da linha `subtask` com worktree é a sequência de indicadores do C5, na ordem fixa de lá. Worktree em dia fica com a descrição vazia.
- Tudo é calculado com o que já está no disco. Esta feature nunca fala com o remoto: os atrasos valem para a última busca que alguém fez.
- `↓{n}` conta os commits da default do remoto que a branch não tem. O nome da default é lido de cada repo.
- `⇣{n} from remote` conta os commits da própria branch no remoto que o worktree não tem.
- `↑{n}` conta os commits locais que não estão em nenhuma branch do remoto. Quando a branch ainda não existe no remoto, aparece `local only` no lugar do `↑`.
- `●{n}` conta os arquivos com alteração não comitada, staged ou não.
- Em clone raso as contagens saem erradas sem dar erro. Por isso, em worktree de repo raso, aparece `shallow` e só mais o `●{n}`: não aparecem `↓`, `⇣`, `↑` nem `local only`.
- A gravidade mais alta entre os pedaços pinta o rótulo da linha, como diz o C5.
- O tooltip da linha repete cada pedaço por extenso, um por linha. O `DESIGN.md` só traz dois textos: `3 commits behind main` e `2 files with local changes`. Os outros entram lá antes de serem implementados.
- O item Arquivo da status bar (C8) ganha os mesmos indicadores depois do repo.
- O estado é recalculado quando um arquivo muda dentro do worktree e quando a janela volta a ter foco. A leitura não disputa o índice do git com as sessões: ela não grava nada na pasta de controle do git.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] A linha da Sub-task `ACME-101` tem a descrição `↓3 ●2`. (teste do adaptador, com o sandbox)
- [x] A linha da Sub-task `ACME-201` tem a descrição `↓5 ↑2`. (teste do adaptador, com o sandbox)
- [x] A linha da Sub-task `ACME-202` tem a descrição `⇣4 from remote`. (teste do adaptador, com o sandbox)
- [x] Um worktree sem atraso, sem commit por enviar e sem alteração tem a descrição vazia, sem espaço. (teste do núcleo)
- [x] Com os quatro pedaços presentes, a descrição é `↓3 ⇣4 from remote ↑2 ●1`, nessa ordem e com um espaço entre os pedaços. (teste do núcleo)
- [x] Uma branch criada no sandbox e nunca enviada tem `local only` na descrição e não tem `↑`. (teste do adaptador, com o sandbox)
- [x] O rótulo da linha de `ACME-101` e o de `ACME-202` usam a cor `list.warningForeground`. Uma linha só com `↑2 ●1` não tem cor de gravidade. (teste da camada fina)
- [x] Um worktree criado no repo `docs-site`, que é raso, tem `shallow` na descrição, não tem `↓` nem `⇣`, e o rótulo usa a cor `list.warningForeground`. (teste do adaptador, com o sandbox)
- [x] O tooltip da linha de `ACME-101` tem as linhas `3 commits behind main` e `2 files with local changes`, nessa ordem. (teste da camada fina)
- [x] Num worktree criado no repo `admin-tools`, o tooltip de atraso termina em `behind master`, e nenhum teste passa com o nome da default fixo no código. (teste do adaptador, com o sandbox)
- [x] Com um arquivo de `ACME-101` ativo, o item Arquivo da status bar tem o texto `$(circle-filled) 101 · billing-api · ↓3 ●2`. Com um arquivo de um worktree em dia, o texto termina no nome do repo. (teste da camada fina)
- [x] Com as pastas dos remotos do sandbox apagadas do disco, as três descrições acima saem iguais. (teste do adaptador, com o sandbox)
- [x] Depois de uma leitura de estado, o arquivo de índice do git do worktree tem o mesmo conteúdo e a mesma data de modificação de antes. (teste do adaptador, com o sandbox)
- [x] Depois que um terceiro arquivo é alterado no worktree de `ACME-101` e o vigia de arquivos avisa, a descrição passa de `↓3 ●2` para `↓3 ●3` sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [x] Quando a janela volta a ter foco, o estado de todos os worktrees é lido de novo. (teste da camada fina)
- [x] O simulador tem o cenário `worktree-status`, e `pnpm shot` grava as duas imagens dele, com as três linhas acima visíveis. (captura do simulador)

## Decisões já tomadas

- Os indicadores, a ordem e os glifos são os do C5. O silêncio é o estado bom: linha em dia não tem marca.
- `↓` e `⇣` são setas diferentes porque medem contra bases diferentes. O grill achou uma branch 23 commits atrás do próprio remoto aparecendo como se fosse atraso da default.
- O `↑` não depende de a branch rastrear um remoto: conta o que não está em nenhuma branch do remoto. Branch criada sem rastreamento daria erro de outro jeito.
- Em clone raso a contagem sai errada sem erro (confirmado em sandbox). Mostrar `shallow` é melhor do que mostrar um número falso.
- Em segundo plano a extensão só muda o que ninguém edita. Ler o estado não muda nada e não toma a trava do índice, porque o fluxo do autor deixa trabalho staged e há sessões mexendo no mesmo worktree.
- Estar atrás não entra no contador do ícone (C1), senão o número nunca zera.
- O git é chamado por linha de comando (ADR 0008), e a regra fica no núcleo (ADR 0003). Os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **Saída do git para estado (núcleo):** funções puras que recebem o texto devolvido pelo git e devolvem o estado do worktree. Testadas com saídas gravadas.
- **Estado para descrição, gravidade e tooltip (núcleo):** função pura, testada por tabela contra o C5.
- **Leitura do estado de um worktree (adaptador):** testada contra o sandbox, que tem repos de verdade com remotos locais. É o único teste que roda `git`. Os casos que o sandbox padrão não traz (branch nunca enviada, worktree em repo raso, worktree em `admin-tools`) são montados pelo próprio teste.
- **Linha, decoração e status bar (camada fina):** testadas com a imitação do `vscode`, incluindo o recálculo disparado pelo vigia imitado e pelo foco da janela.
- **Não se testa:** como o VS Code desenha a cor do rótulo, e a busca no remoto, que esta feature não faz.
- **Só o dono testa à mão:** num Codespace com clones rasos de verdade, conferir os números contra o terminal, e conferir que a leitura não atrapalha o git de uma sessão do Claude trabalhando no mesmo worktree.

## Decisões do planejamento

O planejamento (SOF-68) respondeu os quatro itens que estavam em aberto e propôs uma opção para cada escolha que o documento não fazia. O dono decidiu num cartão de perguntas em 2026-11-30 e seguiu a recomendação nas 15 respostas.

1. **Arquivo novo que o git ainda não acompanha:** conta no `●`, como no `git status`. Arquivo ignorado pelo projeto, nunca.
2. **Pasta nova:** cada arquivo dentro dela conta, e não a pasta como um só. Um arquivo renomeado conta uma vez.
3. **Clone raso:** a linha mostra só `●{n}` e `shallow`. Somem também o `↑` e o `local only`, porque um clone raso só enxerga uma branch do remoto e um commit já enviado pareceria não enviado.
4. **Quanto esperar antes de recalcular:** 1 segundo sem novo aviso, por worktree. A rajada de um worktree não atrasa o outro.
5. **Textos do tooltip que faltavam no `DESIGN.md`:** `{n} commits behind its remote branch`, `{n} commits not pushed`, `Branch not on the remote yet`, `Shallow clone: behind counts unavailable`, e o singular `1 commit behind {defaultBranch}`, `1 commit behind its remote branch`, `1 commit not pushed` e `1 file with local changes`.
6. **`local only`:** aparece sempre que a branch não existe no remoto, mesmo sem commit novo, no lugar do `↑`.
7. **HEAD solto:** aparecem `↓`, `↑` e `●`. Não há `⇣` nem `local only`. O aviso `Detached HEAD in {repo} ({shortKey}).` continua.
8. **Default desconhecida:** o `↓` some, o tooltip ganha `Default branch unknown: behind count unavailable` no lugar da linha do `↓`, e a cor não muda. Em clone raso essa linha não aparece.
9. **Falha do git ao ler um worktree:** a linha fica sem indicadores, sem cor e sem linhas de indicador no tooltip; o item Arquivo termina no repo. O erro vai só para o canal de saída `Ticketree`, a cada leitura enquanto a falha durar, como `{caminho do worktree}: {primeira linha do erro}`. Não sai aviso na tela.
10. **Um commit ou uma busca feitos no terminal atualizam a linha:** a extensão também vigia, só lendo, a pasta do git própria de cada worktree (`HEAD`, índice, `logs/`) e as refs que o clone compartilha. Um aviso na pasta própria relê aquele worktree; um aviso nas refs compartilhadas relê todos os worktrees do clone.
11. **Durante a leitura:** na primeira leitura de um worktree a linha fica sem marca; num recálculo mantém o valor anterior. Não há ícone de carregando: o `loading~spin` do C3 continua só para ações.
12. **Tooltip do item Arquivo da status bar:** fica como está, só com a chave e o título.
13. **Ao reler tudo:** até 4 worktrees ao mesmo tempo. As leituras de um mesmo worktree são uma depois da outra, e o resultado de uma leitura nunca substitui o de uma mais nova.
14. **Onde cada critério é verificado:** a regra no núcleo, a leitura do git contra o sandbox, a linha e a status bar com a imitação do `vscode`, e a captura como apoio. Nenhum teste dentro do VS Code de verdade.

Consequências diretas das respostas:

- "A branch existe no remoto" é a existência local de `refs/remotes/origin/{branch}`, porque a feature não fala com o remoto. `git ls-remote` fica de fora.
- Contar cada arquivo de uma pasta nova pede `--untracked-files=all` no `status`, e a mesma opção passa por cima de `status.showUntrackedFiles=no`.
- Cada leitura da Stories folder relê todos os worktrees. É o que cobre a volta do foco da janela e um worktree recém-criado.
- A leitura roda `status` com `--no-optional-locks` e não escreve nada na pasta do git.
- O estado do worktree é o termo `Worktree status` (`WorktreeStatus` no código), e o `GitPort` o lê com `readWorktreeStatus`. As pastas do git de um worktree vêm de `worktreeGitFolders`.

Escolhas que o dono pode pedir para trocar:

- O texto aceito para o clone raso fala só dos atrasos (`behind counts unavailable`), embora o `↑` e o `local only` também sumam. Se o dono quiser outro texto ao ver na tela, é uma troca no `DESIGN.md`.
- Que o VS Code de verdade avise de mudanças dentro de `.git` e numa pasta fora do workspace não está confirmado. Se o aviso não vier, a volta do foco da janela relê tudo. Está em `docs/reference/manual-checks.md` e no roteiro `docs/validation/04-worktree-status.md`.

## Em aberto (para o grill)

Nada.

## Fora do escopo

- Buscar no remoto (`09-sync`, `10-background-refresh`).
- A prévia de conflito colada ao `↓` (`11-conflict-preview`).
- A lista de arquivos alterados sob a Sub-task (`05-changed-files`).
- Os indicadores `hooks missing` e `no access`, que vêm com as features deles.
- Qualquer botão de linha: Pull, Update, Commit e Push são outros documentos.

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `02-file-identity`: o item Arquivo da status bar.
