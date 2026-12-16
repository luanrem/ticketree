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

- [ ] A linha de `ACME-201`, com `↑2`, tem o botão `repo-push` "Push"; a de `ACME-101`, sem commits a enviar, não tem. (teste da camada fina)
- [ ] Uma linha com `local only` tem o botão "Push". (teste do núcleo)
- [ ] A confirmação de `ACME-201` tem o título `Push ACME-201-invoice-filters to origin?`, o botão `Push` e a linha de detalhe `2 commits not on the remote yet.` (teste da camada fina)
- [ ] Para uma branch `local only`, o detalhe tem a linha `Creates the branch on the remote.` (teste do núcleo)
- [ ] Com a versão comitada `1.4.0-alpha.2`, o detalhe tem a linha `Version 1.4.0-alpha.2 contains "alpha": this push may publish a package.`; com `1.4.0`, não tem. (teste do núcleo)
- [ ] O aviso de alpha lê a versão comitada: com `1.4.0` comitado e `1.4.0-alpha.2` só no disco, a linha não aparece. (teste do adaptador, com o sandbox)
- [ ] Num worktree sem manifesto de pacote na raiz, a confirmação não tem linha de alpha e não dá erro. (teste do núcleo)
- [ ] Confirmado, a branch `ACME-201-invoice-filters` do remoto local aponta para o mesmo commit do worktree, e a linha deixa de ter `↑2`. (teste do adaptador, com o sandbox)
- [ ] Uma branch local que rastreava a `main` do remoto passa, depois do Push, a rastrear a branch de mesmo nome, e a `main` do remoto não muda. (teste do adaptador, com o sandbox)
- [ ] Com o remoto à frente do worktree, o Push falha, o worktree fica no mesmo commit, e aparece `Push rejected: the remote has commits you do not have.` com o botão `Show output`. (teste do adaptador, com o sandbox)
- [ ] Nenhuma chamada de push feita pela extensão leva opção de forçar, e o manifesto não declara comando com "force" no nome. (teste do núcleo e teste da camada fina)
- [ ] Cancelar a confirmação não envia nada. (teste da camada fina)
- [ ] A linha `pr` com o rótulo `no PR` tem o botão `git-pull-request-create` "Create PR"; uma linha `pr` com PR não tem. (teste da camada fina)
- [ ] "Create PR" numa branch `local only` mostra `Push the branch first.` e não chama o `gh` nem abre endereço. (teste da camada fina)
- [ ] "Create PR" numa branch enviada pede a abertura da página de criação para aquela branch e não chama nenhuma operação de escrita do `gh`. (teste da camada fina, com o port do `gh` imitado)
- [ ] O simulador tem o cenário `push-confirm-alpha`, com a confirmação e a linha de alpha. (captura do simulador)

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

## Em aberto (para o grill)

1. **Fato a verificar: a página de criação do PR abre a partir do Codespace?** O desenho usa o `gh` com a opção de abrir no navegador, mas isso não foi testado no Codespace. Se abrir, fica assim. Se não abrir, a extensão monta o endereço de comparação da branch e o abre pelo próprio VS Code, que funciona no desktop e no navegador.
2. **Push com uma sessão `working` naquela Sub-task.** Recomendação: permitir, com a linha `1 session is working here.` no detalhe da confirmação.
3. **Fato da feature 16, para a spec: o botão "Create PR" não está mais no `DESIGN.md`.** A feature 16 tirou o `git-pull-request-create` "Create PR" da linha `pr` no C4: sem PR, a linha não tem botão. A linha sem PR é do tipo `pr.none` (com PR, `pr`; sem acesso, `pr.noAccess`), e é pelo tipo que o manifesto mostra um botão de linha. Esta feature devolve o botão ao C4 e o liga ao `pr.none`.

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
