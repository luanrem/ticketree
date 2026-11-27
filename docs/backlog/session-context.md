# Session context

## O que é

Toda sessão que a extensão abre já nasce sabendo a qual Story e Sub-task pertence, onde está o código que ela pode alterar e o que é somente leitura. Você não precisa explicar isso a cada conversa, e as skills que falam do clone do repo passam a trabalhar no worktree.

## Como deve ser

- Ao abrir uma sessão, a extensão grava um texto de contexto para ela e o entrega ao CLI como acréscimo às instruções padrão (ver `docs/reference/claude-code.md`).
- O texto é gravado na state folder, um por sessão, e é regravado a cada abertura ou retomada. Ele não muda enquanto a sessão roda.
- O texto é em inglês e usa caminhos relativos à pasta da sessão, menos o da Reference, que é o caminho real do workspace root.
- Sessão de Sub-task, nesta ordem:

```text
This session belongs to Sub-task {subtaskKey} (Story {storyKey}).

Code to change: ./{repo}/ (worktree, branch {branch}).

{workspaceRoot}/<repo>/ is the Reference on its default branch: read and
search, never edit. Where a skill says {workspaceRoot}/<repo> for the code
being changed, use the worktree.

Family tickets: {lista}.

Other Sub-tasks' worktrees and any PR are read-only.

Never commit, push or merge: the user does that.
```

- Sem worktree, a linha do código vira `This Sub-task has no worktree yet: there is no code to change here.`
- A lista da família traz o issue file da Story, o da própria Sub-task e o de cada Sub-task irmã, nessa ordem, as irmãs em ordem de número. Issue file que não existe fica fora da lista.
- Sessão de Story, nesta ordem:

```text
This session belongs to Story {storyKey}.

Sub-tasks: {lista com chave, repo e worktree}.

Worktrees are read-only for this session: edit notes and plans only.

{workspaceRoot}/<repo>/ is the Reference on its default branch: read and
search, never edit.

Family tickets: {lista}.

Never commit, push or merge: the user does that.
```

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. Esta feature não tem tela, então não há captura.

- [ ] O contexto de uma sessão em `ACME-101` começa com `This session belongs to Sub-task ACME-101 (Story ACME-100).` e a linha do código é `Code to change: ./billing-api/ (worktree, branch ACME-101-late-fee).` (teste do núcleo)
- [ ] Nesse contexto, a linha da família é `Family tickets: ../ticket.md, ./ticket.md, ../ACME-102/ticket.md.` (teste do núcleo)
- [ ] Uma Sub-task irmã sem issue file não aparece na lista da família. (teste do núcleo)
- [ ] O contexto de uma sessão em `ACME-102`, sem worktree, traz `This Sub-task has no worktree yet: there is no code to change here.` e não cita nenhuma branch. (teste do núcleo)
- [ ] O contexto de uma sessão na Story `ACME-100` começa com `This session belongs to Story ACME-100.`, traz `Sub-tasks: ACME-101 (billing-api, worktree at ./ACME-101/billing-api/), ACME-102 (web-app, no worktree).` e a linha `Worktrees are read-only for this session: edit notes and plans only.` (teste do núcleo)
- [ ] Na sessão de Story, a linha da família é `Family tickets: ./ticket.md, ./ACME-101/ticket.md, ./ACME-102/ticket.md.` (teste do núcleo)
- [ ] Com o workspace root em `/tmp/ws`, o texto traz `/tmp/ws/<repo>/` e nenhum outro caminho absoluto. (teste do núcleo)
- [ ] Os dois textos terminam com `Never commit, push or merge: the user does that.` (teste do núcleo)
- [ ] Ao abrir uma sessão, existe na state folder um arquivo de contexto com o texto esperado, e a linha de comando enviada ao terminal aponta para esse arquivo. (teste da camada fina)
- [ ] Duas sessões abertas, uma em `ACME-101` e outra na Story `ACME-100`, têm arquivos de contexto diferentes, e abrir a segunda não altera o da primeira. (teste do adaptador, com o sandbox)
- [ ] Depois que uma Sub-task `ACME-103` com issue file passa a existir, uma sessão nova em `ACME-101` recebe a lista da família com `../ACME-103/ticket.md`, e o arquivo de contexto de uma sessão aberta antes continua como estava. (teste do adaptador, com o sandbox)
- [ ] Nenhum arquivo de contexto é gravado dentro de um worktree nem dentro da pasta de uma Story. (teste do adaptador, com o sandbox)

## Decisões já tomadas

- As skills do autor ficam como estão. É o contexto da sessão que faz a ponte: onde uma skill fala do clone do repo, o contexto manda usar o worktree.
- A sessão sabe em qual Sub-task está sem o usuário dizer: foi pedido do autor.
- A sessão lê a família inteira: a lista traz o issue file da Story e o de cada Sub-task que existe.
- A Reference, os worktrees das outras Sub-tasks e os PRs são somente leitura para a sessão (ADR 0001).
- A sessão nunca comita, dá push nem faz merge. Quem faz é o usuário (ADR 0007).
- O contexto fica na state folder, um dos três lugares em que a extensão grava (ADR 0006), e chega pelo CLI, não por um arquivo de instruções dentro das pastas das Stories.

## Testing Decisions

- **Texto do contexto (núcleo):** uma função pura que recebe o modelo da família, a pasta da sessão e o workspace root, e devolve o texto. Testada comparando o texto inteiro, um caso por variação: com worktree, sem worktree, sessão de Story, irmã sem issue file.
- **Gravação (adaptador):** testada contra o sandbox, conferindo onde o arquivo foi parar e que sessões não se sobrescrevem.
- **Entrega ao CLI (camada fina):** testada com a imitação do `vscode`, conferindo a linha enviada ao terminal.
- **Não se testa:** se o Claude obedece ao contexto. Isso não é teste automático.
- **Só o dono testa à mão:** rodar a skill de implementação sem alterá-la, numa sessão de Sub-task, e ver se ela trabalha no worktree e não na Reference.

## Em aberto (para o grill)

1. **O texto da sessão de Story.** A conversa escreveu só o da Sub-task. O de Story acima é proposta, derivada da regra da cerca. Recomendação: aceitar como está.
2. **Fato a verificar: a skill de implementação, sem alteração, obedece ao contexto.** Se obedecer, nada muda. Se ela ainda parar na Reference, a skill precisa mudar, o que fica fora da extensão; o contexto continua igual.
3. **A última frase do contexto diz como ler um PR?** O desenho trazia a dica do comando de leitura. Recomendação: acrescentar a dica depois de "read-only", com o texto fixado em `docs/reference/claude-code.md`.

## Fora do escopo

- Mudar as skills ou o arquivo de instruções pessoal do autor.
- A cerca, que é quem de fato impede a edição (`fence.md`).
- Carregar os arquivos de instruções dos repos na sessão.
- Uma linha de código por worktree quando a Sub-task tem mais de um repo (`extra-repo.md`).
- Atualizar o contexto de uma sessão que já está rodando.

## Depende de

- `sessions-open.md`.
