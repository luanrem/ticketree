# O que só o dono do projeto testa à mão

Os agentes não têm VS Code, não têm o CLI do Claude Code com conta, nem credencial de serviço nenhum. Tudo o que depende disso fica nesta página. Nenhum critério de aceitação depende de um item daqui: cada feature tem uma versão que roda com os dados de exemplo.

## Antes de construir as sessões

Estes fatos mudam o desenho das features de sessão. Estão em ordem de importância.

1. **Os conectores do rastreador e dos documentos existem numa sessão do CLI em terminal?** Se não, as conversas que usam o rastreador ficam no painel oficial, e o terminal fica para implementar e revisar.
2. **A skill de implementação, sem alteração, usa o worktree quando o contexto da sessão manda?** Se ela ainda parar na Reference, a skill precisa mudar, e isso é fora da extensão.
3. **Quais repos o token do ambiente enxerga**, para buscar e para ler PR.
4. **O hook único funciona com três sessões ao mesmo tempo**, e a recusa dele vale dentro de uma pasta adicional?
5. **O hook recebe o texto do pedido?** Disso dependem o nome automático da sessão e o aviso de segunda sessão implementando.
6. **A coluna do Claude:** o terminal abre como aba ao lado do editor, as abas ficam juntas depois de arrastar, e uma sessão pode ser retomada depois que o ambiente dorme?

## A cada feature entregue

Rodar a extensão como `docs/validation/README.md` ensina e seguir o roteiro da feature, que traz o que o documento dela lista em "Só o dono testa à mão". Em geral:

- A tela no VS Code de verdade contra a captura do simulador: texto cortado, ordem, cor nos dois temas.
- O que a imitação não cobre: o cadeado, o casamento dos rótulos de aba, a letra do Git junto da sigla, o teclado.
- O que depende de rede e de credencial: busca num repo real, leitura de PR, `no access`.

## Pendências conhecidas do VS Code

- O rótulo de aba de um arquivo sem extensão.
- Que o item Arquivo da status bar fique depois dos itens do próprio VS Code, e com o item Sessões logo à direita dele quando existir.
- O item Arquivo numa aba de comparação (vale o lado direito) e numa imagem.
- A letra do Git e a sigla juntas na linha do Explorer, na aba e na linha de um arquivo alterado (`late-fee.ts` do sandbox), com o Git do VS Code abrindo o repositório de cada worktree a pedido da extensão (feature 08). Visto em 2026-12-01, na 1.146, antes do pedido: o Git do VS Code não abriu nenhum worktree do sandbox, e a aba `late-fee.ts · 101` mostrou só a sigla. O roteiro é `docs/validation/08-git-letter-in-worktrees.md`, passos 1 a 7, 18 e 19.
- Abas reabertas ao abrir a janela: o rótulo já aparece (vem da configuração), e a sigla e o item Arquivo aparecem logo que a extensão liga, que é ao terminar de abrir o VS Code (`onStartupFinished`), sem abrir a barra lateral.
- Como os worktrees aparecem no Source Control nativo, e quantas linhas a lista de repositórios ganha com os três worktrees do exemplo (`docs/validation/08-git-letter-in-worktrees.md`, passo 11).
- Qual cor vence na linha de arquivo alterado, a azul da Story ou a do Git, nos dois temas, agora que a letra aparece (`docs/validation/08-git-letter-in-worktrees.md`, passos 8 e 9).
- A busca automática do Git do VS Code nos worktrees, com `git.autofetch` ligado: se ele busca em cada um (`docs/validation/08-git-letter-in-worktrees.md`, passo 12).
- Sem o Git do VS Code (`git.enabled` desligado e a janela recarregada): nenhum aviso, as mesmas linhas sem a letra, e uma linha `Could not open … in the Git of VS Code: the Git extension is off` por worktree no canal `Ticketree` (`docs/validation/08-git-letter-in-worktrees.md`, passos 14 a 16).
- O efeito do filtro de busca na busca de texto e na abertura rápida.
- O cadeado de `files.readonlyInclude`: que o VS Code case `billing-api/**`, relativo à pasta do workspace (sem o nome da pasta na frente), com todos os arquivos da Reference, desenhe o cadeado na aba e no Explorer, e não deixe digitar. O roteiro é `docs/validation/03-reference.md`, passos 1 a 5.
- O rótulo de aba `REF/{repo}` e o item Arquivo `REF · {repo} · {branch} · read-only` de um arquivo de Reference (`docs/validation/03-reference.md`, passos 1 a 8, 19 e 34).
- A cor do rótulo de uma linha de árvore por decoração com esquema próprio: o rótulo de `admin-tools`, na view `Reference`, em vermelho de erro como o ícone (`docs/validation/03-reference.md`, passos 12, 35 e 36).
- O contador `1` no ícone do Ticketree na activity bar, com o tooltip `1 needs action`, e o resumo ao lado do nome da view `Reference` (`docs/validation/03-reference.md`, passos 9, 10, 17 e 29).
- O botão `Choose repos…` da view `Reference` com a lista vazia, que trocou o `Open settings` com a feature 23: abre o seletor `Choose Reference repos` (`docs/validation/03-reference.md`, passos 29 e 30, e `docs/validation/23-first-run.md`).
- O vigia da view `Reference` num VS Code de verdade: trocar a branch de `billing-api` pelo terminal (`git switch`), alterar um arquivo dela e desfazer a alteração levam a linha para o topo e de volta ao grupo, sem comando e em menos de um segundo; tirar `billing-api` de `ticketree.referenceRepos` faz a linha sumir, e pôr de volta faz voltar. O aviso de uma troca de branch, que escreve dentro de `.git`, é o que não está confirmado (`docs/reference/vscode-api.md`); se não vier em menos de um segundo, a volta de foco da janela é o que relê (`docs/validation/03-reference.md`, passos 17 a 24).
- Trocar o nome de um terminal já aberto.
- O vigia da Stories folder num VS Code de verdade: uma Sub-task nova, um issue file gravado e um `git worktree add` fazem a árvore se reler sozinha em menos de um segundo, e salvar um arquivo de código dentro de um worktree não faz.
- Os indicadores dos worktrees se atualizando sozinhos num VS Code de verdade (`docs/validation/04-worktree-status.md`):
  - um arquivo criado, apagado ou salvo dentro de um worktree muda o `●` da linha e do item Arquivo em cerca de 1 segundo (passos 12 a 15);
  - um commit feito no terminal integrado muda a linha em cerca de 1 segundo, e uma busca feita no terminal integrado muda o `↓` da linha dos worktrees daquele clone em cerca de 1 segundo (passos 16 a 23). Que o VS Code avise de mudanças **dentro de `.git`** e **numa pasta fora do workspace** (a pasta própria do worktree e a das refs compartilhadas, que ficam no clone) não está confirmado (`docs/reference/vscode-api.md`); se o aviso não vier, a volta de foco da janela é o que relê tudo;
  - a leitura não atrapalha o git de uma sessão do Claude no mesmo worktree: nenhum `index.lock` recusa um `git add` nem um commit (passos 28 e 29);
  - num Codespace com clones rasos de verdade, os números da linha contra os do terminal, e `●{n} shallow` no lugar de `↓` e `⇣` (passos 24 a 27).
- O rótulo em amarelo de Atenção da linha de uma Sub-task atrás da default (`↓`, `⇣` ou `shallow`), e o item Arquivo com os indicadores, nos dois temas (`docs/validation/04-worktree-status.md`, passos 1 a 11).
- Os arquivos alterados sob a Sub-task num VS Code de verdade, nos arquivos de `ACME-101` do sandbox (`docs/validation/05-changed-files.md`):
  - a letra do Git nas linhas `changedFile` de um worktree que está fundo na pasta do workspace (`A, 01` e `M, 01`); se aparecer só a sigla, vira um ticket de correção que pede ao Git do VS Code para abrir cada worktree (passo 2). Visto em 2026-12-01: apareceu só a sigla, também na linha de um arquivo apagado (passo 12); a correção é a feature `08-git-letter-in-worktrees`;
  - a letra do Git em até dez segundos, com a janela em foco, num arquivo apagado (com e sem stage), num renomeado com `git mv`, num renomeado sem o git e num binário alterado (passos 12, 14, 16, 18 e 20). A letra é do Git do VS Code, que só relê com a janela em foco; a linha e o contador vêm antes, em cerca de 1 segundo. Visto em 2026-12-16, com a janela quase sempre sem o foco: a letra faltou nos passos 12, 16 e 18 (`docs/features/24-validation-run-corrections.md`);
  - qual cor vence na linha, a da Story ou a do Git, nos dois temas (passos 3 e 23). Em 2026-12-01 a linha ficou no azul da Story, sem a letra do Git; com a letra, ainda não se sabe;
  - o botão `diff` com o tooltip `Open diff` e o clique na linha abrindo o mesmo diff; a aba com o título `late-fee.ts · 101 (last commit ↔ disk)` (e não um rótulo de aba da feature 02), em itálico (prévia) e trocada pelo diff seguinte; o lado esquerdo com o arquivo do último commit, sem poder digitar, e o direito editável (passos 7 a 10);
  - o diff de um arquivo novo (lado esquerdo vazio), de um apagado (lado direito vazio, staged ou não), de um renomeado com `git mv` (o caminho antigo à esquerda, o novo à direita) e de um binário comitado (passos 9, 13, 14, 17 e 21). O binário: os dois lados de `logo.bin` começam com um byte zero, e o VS Code mostra o aviso de binário, sem texto embaralhado. Visto em 2026-12-16, quando o roteiro fazia o arquivo só com bytes ao acaso: texto embaralhado dos dois lados;
  - o comando fora da paleta: `Ticketree: Open diff` não aparece em `Ctrl+Shift+P` (passo 11);
  - a lista se atualizando sozinha quando um arquivo é apagado, renomeado ou criado no terminal (passos 12, 16, 18 e 20).
- Os botões das cópias da view `Where am I` num VS Code de verdade, com o arquivo de `ACME-101` aberto (`docs/features/06-where-am-i.md`):
  - o mouse sobre a linha `101` mostra `go-to-file` "Open" e `diff` "Compare with Reference", nessa ordem, e sobre `REF` só "Open"; com `src/late-fee.test.ts` ativo, a `101` mostra só "Open";
  - o clique na `101` e na `REF` abre a cópia, e o clique na linha do arquivo não faz nada;
  - "Open" abre a cópia na coluna ativa, como prévia (aba em itálico), com o cursor na linha em que estava o cursor do editor, ou na última linha da cópia se ela for menor, ou na primeira sem editor de texto ativo;
  - "Compare with Reference" abre o diff com a Reference à esquerda e a cópia do worktree à direita, com o título `late-fee.ts (REF ↔ 101)`, como prévia, com o cursor na mesma linha do lado direito (que `activeTextEditor` e a seleção do `vscode.diff` caiam no lado esperado não está confirmado);
  - os dois comandos não aparecem na paleta (`Ctrl+Shift+P`).
- A view `Where am I` inteira num VS Code de verdade (`docs/validation/06-where-am-i.md`):
  - a view acompanhando abas de diff, que vale o lado direito (passo 10);
  - os botões `go-to-file` "Open in Reference" e `diff` "Compare with Reference" no topo do editor com um arquivo de `ACME-101`, e sumindo com `src/late-fee.test.ts`, com um arquivo da Reference e com um arquivo de ninguém (passos 18 a 24); a chave de contexto `ticketree.activeFileHasReferenceCopy` e o `when` do manifesto avaliados pelo VS Code de verdade;
  - "Open", "Open in Reference" e "Compare with Reference" abrindo na mesma linha do cursor, como prévia, na mesma coluna (passos 12 a 16, 19 e 21);
  - os dois comandos do topo do editor na paleta (`Ctrl+Shift+P`) só quando valem, e sem atalho de teclado (passos 25 a 27);
  - o rótulo `REF` vermelho com a Reference em alerta (`main · local changes`), nos dois temas (passos 28 a 30);
  - a linha do arquivo reabrindo a cada troca de aba depois de fechada (passo 9);
  - o ícone do tipo do arquivo, a sigla e a letra do Git na linha do arquivo (passo 3). Em 2026-12-01 o ícone e a sigla apareceram, e a letra não (feature `08-git-letter-in-worktrees`);
  - o `differs from REF` e o `same as REF` mudando sozinhos, em cerca de 1 segundo, ao salvar o arquivo (passos 31 e 32).
- O Ticketree em Restricted Mode num VS Code de verdade (`docs/validation/07-restricted-mode-and-settings-save.md`, passos 1 a 10, `docs/features/07-restricted-mode-and-settings-save.md`):
  - o texto `Ticketree is off in Restricted Mode.` e o botão `Manage Workspace Trust` aparecem nas três views, sem linhas, pelo `viewsWelcome` condicionado por `!isWorkspaceTrusted`, com o ícone do Ticketree na activity bar (passos 2 e 3). A documentação do VS Code não mostra esse uso de `isWorkspaceTrusted` num `viewsWelcome` de extensão. Se não aparecerem, o plano B, decidido pelo dono, é `TreeView.message` posto pela extensão, sem botão, num ticket de correção;
  - no título da view `Stories`, só o botão `sync`, sem o `+`, e o clique nele mostrando o aviso azul `Ticketree is off in Restricted Mode.` com o botão `Manage Workspace Trust`, e não o erro `command 'ticketree.syncAll' not found` (passo 3). Os testes usam a imitação da `showInformationMessage`;
  - o botão abre a tela de confiança com o id `workbench.trust.manage` (passo 6), e as views enchem sem recarregar a janela depois do `Trust` (passos 7 e 8);
  - a frase `Ticketree runs git in the repos of this workspace and writes workspace settings.` na tela de Extensions (passo 10).
- Por que o `.vscode/settings.json` ficou com alteração não salva em 2026-11-30, logo depois da primeira gravação da extensão, com `editor.formatOnSave` ligado e um formatador de JSON no VS Code do dono. Não foi achada. O teste dentro do VS Code, na verificação do GitHub, roda com `editor.formatOnSave` ligado (`test-in-vscode/stories.test.ts`) e confere que o arquivo tem as duas configurações e que nenhum documento fica não salvo; em 2026-12-02, na 1.148, ele passou: o defeito não apareceu lá. A causa fica como pendência conhecida, e a feature entrega o aviso que diz o que fazer e a nova tentativa ao salvar. A primeira abertura com `editor.formatOnSave` ligado (passos 11 a 15 do roteiro da feature 07) mostra se ela se repete na máquina do dono. O host de extensões que reiniciou duas vezes nesse minuto também não foi explicado.
- O Sync num VS Code de verdade (`docs/validation/09-sync.md`, `docs/features/09-sync.md`):
  - o Sync no Codespace, com o token que o ambiente entrega: quais repos ele alcança, e quanto demora com todos os repos (passos 34 a 37 e 39). É o item 3 de "Antes de construir as sessões", agora para a busca. Anotar o número de repos, o tempo e os que viram `no access`;
  - nenhum pedido de senha ou de login aparece, nem janela, nem campo no alto da tela, nem pedido no terminal (passo 35). O git roda com `GIT_TERMINAL_PROMPT=0`;
  - a barra de progresso nativa no alto das views `Stories` e `Reference`, e nenhuma na `Where am I`, do começo ao fim da rodada, e o item `Syncing {i} of {n}` na status bar, do lado direito, sem cor e sem tooltip (passos 10 e 35). Com remotos locais a rodada pode acabar antes de dar para ver;
  - o botão `question` "Diagnose" na linha `no access`, abrindo o painel de saída no canal `Ticketree` com o bloco do repo no fim, escrito de novo a cada clique (passos 19 a 22 e 38), e fora da paleta de comandos (passos 23 e 24);
  - o `no access` sumindo ao recarregar a janela, porque nada dele é gravado (passo 32), desde que a última busca tenha menos de 15 minutos: depois disso a janela busca ao abrir e o `no access` volta;
  - o vermelho de erro do `no access` na linha da Sub-task e na da Reference, nos dois temas (passos 27 a 29);
  - a busca da abertura numa janela aberta no exemplo recém-montado: o item da status bar passa por `Syncing {i} of 6`, e em até um minuto `legacy-reports` aparece com `no access` na view `Reference` e no seletor de repo do Start, com a linha do erro dele no canal `Ticketree` (o "Preparar" dos roteiros 09, 11 e 20, e `docs/validation/24-validation-run-corrections.md`). Visto em 2026-12-16, no pacote do commit `88c30ce`: a busca não rodou, a `Reference` mostrou `5 up to date, 1 needs action` e o item já dizia `fetched just now`. A causa: outra janela já tinha buscado o exemplo há menos de 15 minutos (a que ficou aberta enquanto o exemplo era montado de novo). Na janela nova, os outros cinco repos estão em dia, `legacy-reports` fica fora da conta porque a busca dele falhou, e a regra da feature 10 não busca ao abrir; o `no access` só existe na janela que fez a busca. O teste com duas janelas seguidas no mesmo exemplo mostra isso na camada fina (`src/vscode/opening-fetch.test.ts`). Numa janela sozinha no exemplo recém-montado, a busca roda, na camada fina e num VS Code de verdade na verificação do GitHub (`test-in-vscode/stories.test.ts`). Se ela não rodar, clique em `Sync all repos` na view `Stories`.
- A busca automática num Codespace aberto por uma hora (`docs/validation/10-background-refresh.md`, passos 11 e 17 a 21, `docs/features/10-background-refresh.md`): que os ciclos rodam sozinhos a cada 15 minutos, que o item vai de `Syncing {n} of {n}` direto para `fetched just now` no fim de um ciclo, sem mostrar o texto de antes no meio (passo 19), que o token do ambiente aguenta ciclo após ciclo sem pedir senha, login nem causar bloqueio, e que nenhuma sessão do Claude Code foi atrapalhada (nenhum arquivo, branch nem commit de worktree mudou, e nenhum `index.lock` recusou um comando dela). Anotar o número de ciclos, a duração de cada um e os repos que viraram `no access`.
- A prévia de conflito num VS Code de verdade (`docs/validation/11-conflict-preview.md`, `docs/features/11-conflict-preview.md`):
  - num clone feito com `--filter=blob:none`, o cálculo precisa de rede e de credencial para baixar o que falta: se a prévia aparece, e quanto demora (passos 27 e 28);
  - o tempo do cálculo nos repos de verdade, para saber se o limite de 30 segundos serve: anotar o repo e o tempo (passo 27);
  - sem rede, a prévia só some da linha: a descrição fica `↓{n}`, nenhum aviso no canto, nenhum pedido de senha, e uma linha `{caminho do worktree}: {primeira linha do erro}` no canal `Ticketree` (passo 28);
  - o vermelho de Erro de `list.errorForeground` na linha com conflito, distinto do amarelo de Atenção, nos dois temas (passos 1, 4, 23 e 24);
  - a cor do rótulo trocando sem recarregar a janela, com a janela em foco: `101 billing-api` de amarelo a vermelho depois do Sync que traz o conflito (passo 16), e `201 web-app` de vermelho a amarelo com a alteração local (passo 20). Os testes conferem o evento de troca de decoração e a cor pedida depois dele (camada fina e simulador); que o VS Code redesenha o rótulo com esse evento só se vê nele (`docs/features/24-validation-run-corrections.md`).
- O Pull num VS Code de verdade (`docs/validation/12-pull.md`, `docs/features/12-pull.md`):
  - enviar commits de um Codespace, abrir o outro, rodar o Sync e conferir que o `⇣{n} from remote` aparece e que o Pull alcança o remoto: a branch fica no mesmo commit da dela no remoto, sem aviso (passos 30 a 32). Os testes usam um remoto que é uma pasta local;
  - num clone feito com `--filter=blob:none`, conferir que o Pull baixa o que precisa ou falha com o aviso `Pull failed in {repo} ({shortKey}). …`, sem parar pedindo senha ou login, nem em janela, nem no terminal (passo 33). Anotar o tempo, se baixou arquivos, e a linha do canal `Ticketree` quando falhou;
  - a linha em `pulling…` com o ícone girando, sem botões, e a volta ao ícone `repo` junto com o `⇣` que some, sem nunca mostrar o `repo` com o `⇣` de antes, e o item Arquivo da status bar mudando junto (passos 19 e 20 a 23).
- As correções do Sync e do Pull, o que só o dono confere (`docs/validation/13-sync-and-pull-corrections.md`, `docs/features/13-sync-and-pull-corrections.md`):
  - `pnpm test` 10 vezes seguidas no Mac, todas passando, sem `ENOTEMPTY` na limpeza de um teste (passos 1 e 2). Os agentes não têm Mac, e a verificação do GitHub não roda em macOS. Anotar quantas das 10 passaram e, de cada falha, o teste e a linha do erro;
  - `git config --get merge.autoStash` no Codespace do dono (passo 3): diz se a configuração que fazia o Pull deixar marcas de conflito está ligada lá. Anotar a saída: `true`, `false`, ou nenhuma (a configuração não existe);
  - com `merge.autoStash=true` no clone `shared-types` do exemplo, o clique no Pull de `ACME-202` com uma alteração no caminho (`docs/filters.md` no stage) mostra a recusa, sem marcas de conflito no arquivo e com `git stash list` vazio (passos 4 a 13). Os testes provam o mesmo contra o git de verdade, no sandbox; aqui o dono vê o aviso no VS Code.
- Os links e as notas da Story num VS Code de verdade (`docs/validation/14-story-links-and-notes.md`, a spec da feature 14, "Decisões de teste"):
  - abrir a issue no Jira e o doc de verdade a partir do Codespace, pela linha `Jira`, pelo `Open in Jira` de uma Sub-task e pela linha `Doc` (passos 54 a 57). Os testes só conferem o endereço pedido a `env.openExternal`. Anotar se o VS Code perguntou antes de abrir o site;
  - as duas caixas do "Set doc link…": o placeholder `https://docs.example/late-fees` em cinza na primeira caixa vazia, a mensagem `Enter an http or https address.` embaixo da caixa, que não fecha com a recusa, as caixas já preenchidas ao editar, e o `Esc` em qualquer uma sem gravar nada (passos 18 a 33);
  - a nota abrindo com um clique em aba de prévia (o nome da aba em itálico), na coluna ativa, e uma imagem abrindo no visualizador de imagem do VS Code, não como texto (passos 45 a 48);
  - o `Open in Jira` no botão direito de toda Sub-task (com e sem worktree, e com `⇣`), como primeiro item, só com um endereço-base que vale, e sumindo na hora quando a configuração fica vazia (passos 2, 4, 10 a 13 e 15). O simulador não desenha o menu de contexto, e o `when` com `ticketree.issueUrlBaseValid` é avaliado pelo VS Code;
  - a nota nova numa subpasta funda (`docs/adr/deep/deeper/`) aparecendo em `Notes` em cerca de 1 segundo, sem a janela perder o foco, pelo vigia de arquivos de verdade com o padrão `**` da pasta das Stories (passo 49).
- O progresso do plano num VS Code de verdade (`docs/validation/15-plan-progress.md`, a spec da feature 15, "Decisões de teste"):
  - rodar a skill de implementação num plano de verdade e ver a linha `Plan` avançar sozinha quando ela grava a linha de feito, sem clicar em nada (passos 36 e 37). Os testes imitam o vigia de arquivos. Anotar quanto tempo levou entre a gravação e a mudança;
  - o tooltip de duas linhas: travado, o título do primeiro plan ticket não feito e, embaixo, a linha de bloqueio como está no arquivo, com as crases e os asteriscos sem virar formatação; e o lembrete `done means staged, not published` embaixo do título, quando o próximo depende de outra Sub-task (passos 9, 12 e 19);
  - o clique na linha `Plan` abrindo o plan ticket em aba de prévia (o nome da aba em itálico), na coluna ativa, e o clique seguinte trocando o arquivo na mesma aba (passos 5, 10 e 15). Os testes conferem o pedido `vscode.open` com `preview: true`;
  - a linha `Plan` mudando na hora, sem recarregar a janela nem esperar a volta do foco, ao trocar a pasta de plano ou um dos três marcadores no `settings.json` (passos 26 a 35). Os testes imitam a mudança de configuração.
- O PR de cada Sub-task contra o GitHub de verdade, no Codespace (`docs/validation/16-pr-status.md`, a spec da feature 16, "Decisões de teste"). No workspace de exemplo toda linha de PR diz `no access`, porque os remotos são pastas locais:
  - o comando do `gh` (`docs/reference/git-commands.md`, "Os PRs de uma branch", não conferido) rodado no worktree de um repo de verdade, com a saída igual à gravada em `fixtures/gh` no formato: os mesmos campos, com os mesmos nomes e tipos, `isCrossRepository` e `statusCheckRollup` inclusive (passo 6);
  - o PR de um repo que o token do ambiente alcança, com o estado (`open`, `draft`) e o CI (`CI passing`, `CI failing`, `CI running`) iguais aos do GitHub, o ícone e a cor nos dois temas, o título no tooltip, o pedaço ` · PR #{n} {estado}` no item Arquivo, e `no PR` numa branch sem PR (passos 7, 8, 11 e 13);
  - o `no access` num repo que o token não alcança, e a mensagem de erro do `gh` nesse caso, no tooltip e no canal `Ticketree`. A mensagem ainda não está gravada: o dono a anota, e ela entra em `fixtures/gh` (passo 12);
  - o clique na linha e o botão "Open" abrindo a página do PR no navegador, uma vez por acionamento, e nada abrindo em `no PR` e `no access` (passos 9 e 10). Os testes conferem o pedido `env.openExternal`;
  - a linha mudando depois de um Sync do repo, depois de um push que faz o CI rodar de novo (pelo relógio de 5 minutos, sem Sync) e depois de trocar a branch do worktree no terminal (passos 14 a 17). Os testes imitam o `gh`, o relógio e a troca de branch;
  - um repo com mais de um remoto: o `gh` pode pedir um repo padrão (`gh repo set-default`), e sem prompt isso é uma falha, com a linha em `no access` e o erro do `gh` no tooltip; depois do `gh repo set-default` e de um Sync, a linha mostra o PR (passo 18).
- O Unshallow num VS Code de verdade (`docs/validation/17-unshallow.md`, a spec da feature 17, "Decisões de teste"):
  - o Unshallow num repo grande de verdade, clonado raso, com o token do Codespace: anotar o tempo que leva e o quanto o disco cresce (`du -sh {repo}/.git` antes e depois), e que ele termina sem pedir senha nem login (passos 29 a 31). Os testes usam o `docs-site` do exemplo, com 3 commits e um remoto que é uma pasta local;
  - o ícone girando (`loading~spin`) e o `unshallowing…` na linha da Reference e nas linhas das Sub-tasks com worktree do repo, do clique até o fim, sem botões, nos dois temas (passos 15, 16 e 26). A captura do simulador congela o ícone;
  - o `Unshallow` no menu de clique direito da Sub-task que mostra `shallow`, logo depois do `Open in Jira`, e sumindo durante o Unshallow e depois dele (passos 11, 12, 17 e 20). O simulador não desenha o menu de contexto, e o `when` com `viewItem == subtask.shallow` é avaliado pelo VS Code.
- O Add a Story num VS Code de verdade (`docs/validation/18-add-story.md`, a spec da feature 18, "Decisões de teste"):
  - a caixa de verdade: a mensagem embaixo da caixa enquanto se digita (`Not an issue key. Example: ACME-400.` e as recusas da chave ocupada), o Enter recusado com ela, e o Enter na caixa vazia fechando sem criar nada (passos 2 a 13). Os testes usam a imitação da `showInputBox`;
  - o `+` "Add a Story…" antes do `sync` no título da view `Stories`, e o comando na paleta como `Ticketree: Add a Story…` (passos 1 e 24). Os testes conferem o manifesto;
  - o `+` e o comando da paleta escondidos no Restricted Mode, e aparecendo depois do `Trust`, sem recarregar a janela (passos 31 a 34). O `when` com `isWorkspaceTrusted` é avaliado pelo VS Code;
  - no Restricted Mode, o `sync` que fica sozinho no título da view `Stories` e `Ticketree: Sync all repos` que fica na paleta; o aviso azul `Ticketree is off in Restricted Mode.`, com o botão `Manage Workspace Trust`, pelo botão e pela paleta, desenhado de verdade, sem erro de comando não encontrado; o botão do aviso abrindo a tela de confiança do VS Code; e, depois do `Trust`, sem recarregar, o Sync de verdade pelo `sync`, sem o aviso (passos 32 a 34). Os testes usam a imitação da `showInformationMessage` e do comando `workbench.trust.manage`, que não abre tela nenhuma;
  - a linha nova selecionada, com o foco na view `Stories`, inclusive rodando pela paleta com a view fechada (passos 14 e 25). Os testes só conferem o pedido `TreeView.reveal` com `select` e `focus`;
  - a pasta da Story criada no Codespace, vazia e com o nome em maiúsculas, e a linha ganhando título e status depois de rodar a skill no terminal (passos 38 e 39). Anotar quanto tempo levou;
  - a linha ganhando título quando a pasta das Stories nasceu pelo botão (passos 35 a 37): o vigia de arquivos segue a pasta das Stories da configuração, por um padrão relativo ao workspace, e a imitação não prova que o vigia de verdade vê a pasta criada depois. Anotar se o título só apareceu com a volta do foco à janela.
- O Add existing Sub-task pela chave num VS Code de verdade (`docs/validation/19-add-existing-subtask.md`, partes 1 a 3, a spec da feature 19, "Decisões de teste"):
  - o `+` "Add existing Sub-task…" depois do `sync` na linha da Story, com o mouse em cima ou com a linha selecionada, e fora da paleta de comandos. Os testes conferem o manifesto;
  - a caixa de verdade: a mensagem embaixo da caixa enquanto se digita (`Type an issue key or a pull request URL.` e as recusas da chave ocupada), o Enter recusado com ela, e o Enter na caixa vazia fechando sem criar nada. Os testes usam a imitação da `showInputBox`;
  - a Story fechada que se abre, e a linha nova da Sub-task selecionada, com o foco na view `Stories`. Os testes só conferem o pedido `TreeView.reveal` com `select` e `focus`.
- O Add existing Sub-task pelo endereço de um PR real (`docs/validation/19-add-existing-subtask.md`, parte 7, a spec da feature 19, "Decisões de teste"). Os testes usam a saída gravada `fixtures/gh/pr-view-58.json` e nunca a rede:
  - o endereço de um PR real de um repo que o token alcança: a linha nova com a chave e o repo do PR, a barra da view `Stories` enquanto o `gh` lê, e `pr-branches.json` com o repo e a branch do PR;
  - o endereço de um PR de um repo que o token não alcança: o aviso `Cannot read that pull request: no access.` com `Show output`, e a linha do canal com o endereço e a primeira linha do erro de verdade do `gh`. Anotar a mensagem;
  - `gh pr view {endereço} --json number,title,headRefName,isCrossRepository` no terminal, com o mesmo PR: a saída é um objeto JSON com `number`, `title`, `headRefName` e `isCrossRepository`, como `fixtures/gh/pr-view-58.json`, com `isCrossRepository` `false` num PR do próprio repo e, se houver um PR de fork à mão, `true` nele. O comando está como não conferido em `docs/reference/git-commands.md`.
- O Start num VS Code de verdade (`docs/validation/20-start-subtask.md`, partes 1 a 6, a spec da feature 20, "Decisões de teste"):
  - o botão `play` "Start" só na linha da Sub-task sem worktree, com o mouse em cima ou com a linha selecionada, e fora da paleta de comandos. Os testes conferem o manifesto;
  - os dois passos de verdade: o seletor no alto da janela com o repo da linha marcado, o passo da branch aparecendo na hora, ocupado, com a barra do próprio seletor, e a branch indisponível de um clone raso que não fecha o passo. Os testes usam a imitação de `createQuickPick`, e a captura congela a barra;
  - a caixa do nome de verdade: o nome proposto já escrito, a mensagem embaixo da caixa enquanto se digita (`Enter a branch name.`, `Branch {nome} already exists.`, `Branch {nome} already exists on the remote.`) e o Enter recusado com ela. Os testes usam a imitação da `showInputBox`;
  - o ícone girando e o `starting…` na linha enquanto o worktree nasce, e a linha virando a do worktree sem aviso nenhum.
  - a branch do PR: com o repo e a branch guardados em `pr-branches.json`, o repo do PR marcado e a branch dele em primeiro no passo da branch, mesmo sem a chave no nome, e fora dele com outro repo. No exemplo, a entrada é escrita à mão, porque o "Add existing Sub-task…" pede o `gh` de verdade;
- O Start num repo real, no Codespace (`docs/validation/20-start-subtask.md`, parte 7, a spec da feature 20, "Decisões de teste"). Os testes usam os remotos locais do sandbox e nunca a rede:
  - o Start numa branch nova num clone parcial (`git clone --filter=blob:none`) de um repo de verdade: criar o worktree baixa os arquivos pela rede e pede credencial, e a criação não tem limite de tempo. Anotar quanto tempo a linha ficou em `starting…`, se o VS Code ou o terminal pediu login, e se o worktree nasceu com os arquivos;
  - a procura das branches num remoto de verdade (`git ls-remote --heads origin`, sem pedir senha, com limite de 30 segundos): a branch com a chave da Sub-task aparecendo com `on the remote`, a caixa abrindo direto sem nenhuma, e, num repo que o token não alcança, a caixa com `· no access: cannot check the remote` e a linha do erro de verdade no canal `Ticketree`. Anotar quanto tempo a procura levou e a mensagem do erro;
  - o Start numa branch do remoto de verdade, num clone parcial: o worktree na branch, rastreando a do remoto, sem diferença de commits.
- O prefixo `Ticketree: ` na paleta de comandos num VS Code de verdade (`docs/validation/06-where-am-i.md`, passo 25, e `docs/validation/09-sync.md`, passo 24): que `Ticketree: Sync all repos` aparece sempre, que `Ticketree: Open in Reference` e `Ticketree: Compare with Reference` aparecem com um arquivo de Sub-task que tem cópia na Reference, e que os botões das views e do topo do editor, e os tooltips deles, mostram só o título, sem o prefixo (`docs/reference/vscode-api.md`, "Título de um comando na paleta").
- O extra repo numa Sub-task real com dois repos (`docs/validation/22-extra-repo.md`, a spec da feature 22, "Decisões de teste"). Os testes usam a imitação do `vscode` e os remotos locais do sandbox:
  - o `Add extra repo…` no menu de verdade, depois do `Open in Jira`, nas duas linhas da Sub-task, e fora da linha sem worktree e da que gira;
  - os passos com o título `Add extra repo to {shortKey}`, a linha clicada girando com `adding {repo}…` e a linha nova aparecendo embaixo, sem aviso;
  - as abas de verdade: `invoice.tsx · 101/web-app` num arquivo do extra e `late-fee.ts · 101` num do principal, com a mesma sigla e a mesma cor, e os títulos das comparações;
  - se a skill de implementação, numa sessão do Claude Code, escolhe o worktree certo pelo repo escrito no plan ticket.
- A pasta das Stories do primeiro uso num VS Code de verdade (a spec da feature 23, "Decisões de teste"). Os testes usam a imitação de `window.showInformationMessage` e de `window.showOpenDialog`, e a janela do sistema não é testada:
  - o aviso `No Stories folder found in this workspace.` com `Create z-tickets` e `Choose folder…`, nessa ordem, num workspace sem a pasta;
  - a janela de pasta de verdade: aberta no workspace root, com o título `Choose the Stories folder` (que o macOS pode não mostrar) e o botão `Use as Stories folder`, escolhendo só pastas, uma só;
  - escolhido o workspace root ou uma pasta fora dele, o aviso `Choose a folder inside the workspace.` e a janela abrindo de novo na hora;
  - escolhida uma pasta, a view `Stories` mostrando as Stories dela, e se a view ouve, sem recarregar a janela, uma Story criada depois nessa pasta: o vigia de arquivos segue a pasta das Stories da configuração e é refeito quando ela muda, e a imitação não prova que o vigia de verdade ouve a pasta nova. Anotar se a linha só apareceu com a volta do foco à janela;
  - trocada `ticketree.storiesFolder` nas configurações, sem recarregar a janela, a view `Stories` mostrando as Stories da pasta nova sem a janela perder o foco, e uma Story criada depois nela pelo terminal aparecendo em cerca de 1 segundo (`docs/validation/23-first-run.md`, parte 9);
  - num workspace com `ticketree.referenceRepos` preenchida e sem `z-tickets`, o aviso aparecendo, `ls -A` sem `z-tickets` antes da resposta, um arquivo de `billing-api` abrindo sem cadeado e, depois do `Create z-tickets`, com cadeado (`docs/validation/23-first-run.md`, parte 8);
  - trocada `ticketree.storiesFolder` com a janela fechada, a abertura seguinte levando a anotação: tirado da lista `ticketree.referenceRepos`, o repo perde o cadeado. Isso confere que o `workspaceState` sobrevive a fechar e abrir a janela de verdade; os testes usam a imitação dele (`docs/validation/23-first-run.md`, parte 10).
- O primeiro uso no Codespace (a spec da feature 23, "Decisões de teste", e `docs/validation/23-first-run.md`). Não há teste no VS Code de verdade, por decisão do dono:
  - abrir a extensão pela primeira vez no workspace, com a barra do Ticketree visível, e ver o resumo `Ticketree is ready: …` uma vez, e nada na reabertura da janela;
  - a sugestão do seletor `Choose Reference repos` contra os repos reais do workspace root;
  - desmarcar o repo que não é do time e confirmar: só os outros ganham cadeado;
  - clicar fora do seletor não o fecha;
  - a janela de pasta do `Choose folder…` aberta no workspace root, com o título `Choose the Stories folder` e o botão `Use as Stories folder`;
  - `Ticketree: Run setup again` na paleta, só com o workspace confiável, e o botão `Choose repos…` da view `Reference` vazia.
- O aviso de erro da branch (`Detached HEAD in …`, com o botão `Show output`) num worktree de verdade com HEAD solto: o texto, o botão e o canal que abre.

## Pendências conhecidas do git e do ambiente

- Os hooks de commit num worktree de verdade, e se algum barra a mensagem padrão do merge.
- O tempo de clone e de criação de worktree com filtro de blobs, nos repos reais. O da criação, pelo Start, está no roteiro da feature 20 (`docs/validation/20-start-subtask.md`, parte 7).
- A mensagem de erro do `gh` num repo sem acesso (`docs/validation/16-pr-status.md`, passo 12).
- O formato real das linhas do `ticket.md` que as skills gravam.
- A instalação depois do Start, num repo real com Husky (`docs/validation/21-install-and-hooks.md`, parte 9). É o fato a verificar da decisão 7 da feature 21: a feature foi planejada com a instalação resolvendo os hooks. Conferir que a instalação cria a pasta gerada `.husky/_` dentro do worktree, e não no clone, que o `core.hooksPath` lido no worktree aponta para ela, que o `hooks missing` some, e que um commit feito no worktree roda os hooks. Se a pasta não nascer no worktree, isso vira uma feature de correções.
- O Start num repo que guarda `node_modules` no git: a linha não passa por `installing…`, nada roda, e o worktree nasce sem arquivo alterado.
- O `yarn install --frozen-lockfile` com o yarn 2 ou mais novo: se ele aceita a opção. Se recusar, a instalação falha com o aviso de erro, e o comando certo do repo vai em `ticketree.installCommands`.
- Que a instalação acha o `yarn`, o `npm` e o `pnpm` do Codespace, pelo shell do sistema que a extensão abre, como o terminal acha.

## Fora do trabalho dos agentes

- Publicar a extensão. O pacote de teste é gerado pela verificação do GitHub.
- Instalar a extensão num Codespace.
- Proteger a branch `main` no GitHub.
- Qualquer mudança nas skills ou nas instruções pessoais do autor.
