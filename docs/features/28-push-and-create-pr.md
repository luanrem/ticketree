# 28: Push and create PR

## O que é

Com commits prontos, você clica em "Push" na Sub-task e a branch vai para o remoto, sempre para a branch de mesmo nome. Antes, a extensão mostra o que vai sair e avisa quando aquele push pode publicar um pacote. Depois, "Create PR" abre a criação do PR no navegador.

## Como deve ser

- A linha `subtask` tem o botão `repo-push` "Push" quando há commits não enviados (`↑{n}`) ou quando a branch ainda não existe no remoto (`local only`). Fora isso, o botão some (C4).
- O Push envia sempre para a branch de mesmo nome no remoto e passa a rastreá-la. Isso também corrige uma branch que rastreava a branch errada.
- Antes vem a confirmação (C13): quantos commits saem, para onde, e se a branch vai ser criada no remoto.
- Quando a versão do pacote, como está comitada na raiz do worktree, contém "alpha", a confirmação ganha uma linha de aviso: aquele push pode publicar o pacote.
- Não existe force-push, em nenhum botão, menu ou comando.
- Se o remoto recusa, por ter commits que o worktree não tem ou por falta de acesso, aparece o aviso de erro (C11) e nada muda no worktree.
- Enquanto envia, a linha fica no estado carregando de C3. Um repo com checagens antes do push pode demorar.
- Depois do Push, `↑{n}` e `local only` somem da linha.
- A linha `pr` sem PR tem o botão `git-pull-request-create` "Create PR" (C4). Ele abre a criação do PR no navegador, para a branch da Sub-task. A extensão não preenche nem envia nada: quem cria é o usuário.
- Com a branch ainda `local only`, "Create PR" avisa que falta o Push e não abre nada.
- Nenhuma sessão faz push. A cerca nega, e a extensão só envia por clique.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] A linha de `ACME-201`, com `↑2`, tem o botão `repo-push` "Push"; a de `ACME-101`, sem commits a enviar, não tem. (teste da camada fina)
- [x] Uma linha com `local only` tem o botão "Push". (teste do núcleo)
- [x] A confirmação de `ACME-201` tem o título `Push ACME-201-invoice-filters to origin?`, o botão `Push` e a linha de detalhe `2 commits not on the remote yet.` (teste da camada fina)
- [x] Para uma branch `local only`, o detalhe tem a linha `Creates the branch on the remote.` (teste do núcleo)
- [x] Com a versão comitada `1.4.0-alpha.2`, o detalhe tem a linha `Version 1.4.0-alpha.2 contains "alpha": this push may publish a package.`; com `1.4.0`, não tem. (teste do núcleo)
- [x] O aviso de alpha lê a versão comitada: com `1.4.0` comitado e `1.4.0-alpha.2` só no disco, a linha não aparece. (teste do adaptador, com o sandbox)
- [x] Num worktree sem manifesto de pacote na raiz, a confirmação não tem linha de alpha e não dá erro. (teste do núcleo)
- [x] Confirmado, a branch `ACME-201-invoice-filters` do remoto local aponta para o mesmo commit do worktree, e a linha deixa de ter `↑2`. (teste do adaptador, com o sandbox)
- [x] Uma branch local que rastreava a `main` do remoto passa, depois do Push, a rastrear a branch de mesmo nome, e a `main` do remoto não muda. (teste do adaptador, com o sandbox)
- [x] Com o remoto à frente do worktree, o Push falha, o worktree fica no mesmo commit, e aparece `Push rejected: the remote has commits you do not have.` com o botão `Show output`. (teste do adaptador, com o sandbox)
- [x] Nenhuma chamada de push feita pela extensão leva opção de forçar, e o manifesto não declara comando com "force" no nome. (teste do núcleo e teste da camada fina)
- [x] Cancelar a confirmação não envia nada. (teste da camada fina)
- [x] A linha `pr` com o rótulo `no PR` tem o botão `git-pull-request-create` "Create PR"; uma linha `pr` com PR não tem. (teste da camada fina)
- [x] "Create PR" numa branch `local only` mostra `Push the branch first.` e não chama o `gh` nem abre endereço. (teste da camada fina)
- [x] "Create PR" numa branch enviada pede a abertura da página de criação para aquela branch e não chama nenhuma operação de escrita do `gh`. (teste da camada fina, com o port do `gh` imitado)
- [x] O simulador tem o cenário `push-confirm-alpha`, com a confirmação e a linha de alpha. (captura do simulador)

## Decisões já tomadas

- O agente nunca dá push. Push é ação do usuário, com confirmação (ADR 0007).
- O Push vai sempre para a branch de mesmo nome. Isso corrige o rastreamento errado achado no inventário.
- Há aviso de alpha. Nos repos do autor, um push de versão com "alpha" publica um pacote a partir de qualquer branch.
- Não há force-push. Atualizar com a default é por merge, então nunca é preciso (ADR 0007).
- O PR é criado pelo usuário, no navegador. Nada vai para o ar sem ele.
- O git e o `gh` rodam por linha de comando, com o token do ambiente. Onde ele não alcança, vale `no access` (ADR 0008).

## Testing Decisions

- **Resumo da confirmação e regra do alpha (núcleo):** funções puras sobre contagem, nome da branch e versão. Testadas por tabela.
- **O push (adaptador):** testado contra os remotos locais do sandbox, sem rede: caso normal, branch nova, rastreamento errado e remoto à frente.
- **Botões e confirmação (camada fina):** testados com a imitação do `vscode`.
- **Create PR:** o `gh` é um port. O teste usa o port imitado e confere a chamada pedida, sem rede e sem credencial.
- **Não se testa:** checagens de antes do push de repos reais, nem a publicação de pacote.
- **Só o dono testa à mão:** um Push real para um repo que o token alcança e para um que não alcança, e o "Create PR" dentro do Codespace, no desktop e no navegador.

## Decisões do planejamento

O planejamento (SOF-632) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-17, em dois cartões do grill. A spec (SOF-599) tem o texto completo.

1. **Create PR abre a página pelo VS Code** (item 1 de "Em aberto"): pelo `env.openExternal`, e não pelo `gh --web`, o mesmo caminho do Open do Jira e do PR. A dúvida sobre o Codespace virou conferência do dono (`docs/reference/manual-checks.md`).
2. **O endereço do repo vem do `gh`** (`gh repo view --json url`, na pasta do worktree), e não do endereço do `origin` no clone. O `GhPort` ganhou a terceira leitura e continua só de leitura.
3. **Sessão `working`** (item 2 de "Em aberto"): a regra fica para `session-state.md`. O Push fica liberado, e a linha `1 session is working here.` fica no `DESIGN.md`, reservada e sem uso. A recomendação de pô-la no detalhe da confirmação não foi seguida: sem sessões na árvore, hoje não há como saber.
4. **A linha da contagem** é `{n} commits not on the remote yet.`, e o C13, que dizia `2 commits.`, foi corrigido.
5. **Branch nova sem commit:** só `Creates the branch on the remote.`. Com commits, a contagem vem antes.
6. **Nenhuma linha sobre a correção do rastreamento:** o `-u` do comando já o acerta.
7. **Merge em andamento:** o botão "Push" some, e o `↑` continua na linha.
8. **`no access`:** o botão "Push" continua, porque a rede pode ter voltado.
9. **Outras falhas:** `Push failed in {repo} ({shortKey}). {primeira linha do erro}`, com `Show output`, como o Pull.
10. **O Push não tem limite de tempo:** uma checagem longa antes do push não falha um envio que daria certo.
11. **Linha velha no clique:** o clique relê o worktree e, se o Push não vale mais, só atualiza a linha, sem confirmação nem aviso.
12. **Depois de um Push que deu certo:** nenhum aviso.
13. **O alpha vem só do `version` do `package.json` da raiz**, como está no último commit, e não do disco.
14. **"alpha" vale com qualquer combinação de maiúsculas**, e a versão vai para a linha como está escrita.
15. **Um `package.json` que não se lê** não dá linha de alpha, e o canal `Ticketree` recebe `{pasta do worktree}: package.json: {erro}`.
16. **`Push the branch first.`** é um aviso simples (`showInformationMessage`, sem modal e sem botão), da mesma peça de `Choose a folder inside the workspace.`.
17. **O botão "Create PR" volta ao C4** (item 3 de "Em aberto"), ligado ao tipo `pr.none`. Depois do clique, a primeira volta do foco à janela pergunta ao `gh` pelo PR daquele worktree, uma pergunta só, e a linha `no PR` passa a mostrar o PR criado no navegador, sem Sync.

Decisões técnicas, decorrentes das respostas:

- **Uma regra só para o botão:** `pushApplies`, a mesma dos pedaços `↑{n}` e `local only` dos indicadores, menos o merge. A marca `.push` é a última do tipo da linha, depois de `.install`, e o botão fica em `inline@10`.
- **A branch enviada é a que a confirmação mostrou**, escrita no comando; nenhuma chamada leva `--force`, `-f`, `--force-with-lease` nem refspec com `+`, e o manifesto não declara comando com "force" no nome.
- **O worktree é relido no fim do Push**, dando certo ou não, e a linha só sai de `pushing…` depois dessa releitura.
- **As marcas do "esperando o PR"** são uma regra do núcleo (`AwaitingPr`); a camada fina só liga o foco da janela a ela e ao `askPrs` do Sync. Recusa, erro e `Push the branch first.` não deixam marca.
- **O `env.openExternal` da imitação do `vscode`** passou a poder devolver `false` ou rejeitar, para os testes do Create PR.

## Notas

- **Entregue em quatro PRs:** o botão e a confirmação do Push (SOF-679, #285), o aviso de alpha (SOF-680, #286), o botão "Create PR" (SOF-681, #287) e a volta do foco que mostra o PR criado (SOF-682, #288, que também escreveu o roteiro de validação).
- **O que o dono confere:** `docs/validation/28-push-and-create-pr.md`. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono marcar.
- **Comando de git novo**, testado no sandbox e registrado em `docs/reference/git-commands.md`: `git push -u origin {branch}`. Comando novo do `gh`: `gh repo view --json url`, com a gravação `fixtures/gh/repo-view-shared-types.json`.
- **O sandbox não mudou:** o cenário `push-confirm-alpha` põe a versão `1.4.0-alpha.2` só no exemplo do simulador (`fixtures/README.md`).
- **Sem teste dentro de um VS Code de verdade** nesta feature. Só o dono confere, à mão (`docs/reference/manual-checks.md`): um Push real para um repo que o token alcança e para um que não alcança, o "Create PR" no Codespace (no desktop e no navegador, anotando se o VS Code perguntou antes de abrir o site) e o `gh repo view` num clone com mais de um remoto.

## Fora do escopo

- Force-push e qualquer reescrita de histórico.
- Branch que divergiu do próprio remoto: a extensão só mostra o erro do Push.
- Criar o PR sem passar pelo navegador, ou preencher título e descrição.
- Mesclar, fechar ou comentar o PR.
- Saber se o pacote alpha foi mesmo publicado.
- Mostrar o estado do PR e do CI (`16-pr-status`).

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `04-worktree-status`: `↑{n}` e `local only`.
- `16-pr-status`: a linha `pr` e o estado "sem PR".
- `27-commit` não é obrigatória, mas é de onde vêm os commits no fluxo normal.
