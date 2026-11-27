# Fence

## O que é

Com vários Claudes trabalhando ao mesmo tempo, cada um só consegue editar o que é da pasta em que nasceu. Uma sessão de Sub-task mexe no worktree e no plano dela; uma sessão de Story mexe em notas e planos. Nenhuma edita a Reference, e nenhuma comita, dá push ou faz merge. Quando uma tenta, a recusa diz qual é a regra, e o Claude segue pelo caminho certo.

## Como deve ser

- A cerca é aplicada pelo mesmo hook de sessão de `session-state.md`, antes de cada uso de ferramenta. Ela decide só pela pasta em que a sessão nasceu, e é igual para todas as sessões daquela pasta.
- Sessão nascida na pasta de uma Sub-task: pode editar tudo o que está dentro da pasta daquela Sub-task, ou seja, o worktree, o plano e as notas dela.
- Sessão nascida na pasta de uma Story: pode editar tudo o que está dentro da pasta da Story, menos o que está dentro de um worktree. Isso inclui notas, issue files e os planos das Sub-tasks.
- Dentro do workspace root, todo o resto é somente leitura para a sessão: a Reference, as outras Stories, os worktrees das outras Sub-tasks e a state folder.
- Ler nunca é recusado.
- Nenhuma sessão cercada roda `git commit`, `git push` nem `git merge` pela ferramenta de shell, em qualquer forma: com outra pasta indicada, ou no meio de um comando composto. Preparar o stage é permitido.
- A recusa volta para o Claude com uma frase em inglês que diz a regra e, quando existe, o caminho certo. Editar um arquivo da Reference devolve o caminho do mesmo arquivo no worktree da sessão.
- Sessão nascida fora da Stories folder, ou numa pasta de "Other folders", não tem cerca.
- A cerca não é um sandbox. Um comando de shell que escreve num arquivo passa por ela. Por isso a feature 03 vigia a Reference.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou do adaptador, com os dados de exemplo. Esta feature não tem tela, então não há captura.

- [ ] Para uma sessão nascida na pasta de `ACME-101`, editar um arquivo do worktree `billing-api` dela, um plan ticket dela e um arquivo solto na pasta dela é permitido. (teste do núcleo)
- [ ] Para a mesma sessão, editar um arquivo de `billing-api` na Reference é recusado com `Ticketree fence: {caminho} is in the Reference (read-only). Edit the worktree copy instead: {caminho no worktree}`. (teste do núcleo)
- [ ] Para a mesma sessão, editar um arquivo da pasta de `ACME-102`, do worktree de `ACME-201` ou a spec da Story `ACME-100` é recusado com `Ticketree fence: this session belongs to Sub-task ACME-101 and can only edit files inside its folder.` (teste do núcleo)
- [ ] Para uma sessão nascida na pasta da Story `ACME-100`, editar a spec, o issue file de `ACME-101` e um plan ticket de `ACME-102` é permitido. (teste do núcleo)
- [ ] Para a mesma sessão, editar um arquivo dentro do worktree de `ACME-101` é recusado com `Ticketree fence: sessions started in a Story folder edit notes and plans, not worktrees. Open a session in the Sub-task to change code.` (teste do núcleo)
- [ ] Um caminho com `..` que, resolvido, cai fora da área permitida é recusado; um que cai dentro é permitido. Caminho relativo é resolvido a partir da pasta da sessão. (teste do núcleo)
- [ ] Editar um arquivo da state folder é recusado para qualquer sessão cercada. (teste do núcleo)
- [ ] Ler ou buscar em qualquer caminho, inclusive na Reference, é permitido. (teste do núcleo)
- [ ] Pela ferramenta de shell, são recusados: um commit simples, um commit com outra pasta indicada antes do verbo, um push, um merge da default, e um comando composto que prepara o stage e depois comita. A frase é `Ticketree fence: sessions never commit, push or merge. Leave the changes staged; the user commits.` (teste do núcleo)
- [ ] Pela ferramenta de shell, são permitidos: consultar o estado, preparar o stage, ver o diff, e listar o histórico com a opção que filtra merges. (teste do núcleo)
- [ ] Uma sessão nascida fora da Stories folder, ou na pasta `OPS-7` de "Other folders", tem tudo permitido. (teste do núcleo)
- [ ] Três sessões, nascidas em `ACME-101`, em `ACME-201` e na Story `ACME-100`, recebem cada uma a decisão da própria pasta para o mesmo arquivo. (teste do núcleo)
- [ ] Com a entrada de edição de `fixtures/hooks` apontando para a Reference, o hook termina com o sinal de bloqueio e a frase da regra na saída de erro. Com a mesma entrada apontando para o worktree, termina em sucesso e sem saída. (teste do adaptador, com o sandbox)
- [ ] A cerca não muda o que `session-state.md` grava: o evento recusado também vira registro. (teste do adaptador, com o sandbox)

## Decisões já tomadas

- A cerca é por pasta e igual para todas as sessões da pasta. O grill mostrou que cerca por tipo de sessão não se sustenta: sessões diferentes nascem na mesma pasta.
- Ela mora no hook único do nível do usuário, junto com o estado (ADR 0005).
- A sessão nunca comita, dá push nem faz merge. Quem faz é o usuário, e um push pode publicar o que não devia (ADR 0007).
- Nenhuma sessão edita a Reference (ADR 0001).
- A cerca não é um sandbox, e isso é dito ao usuário. A vigia da Reference é a segunda barreira.
- As sessões de uma Sub-task dividem o worktree. Duas mexendo no mesmo arquivo são marcadas, não impedidas (`shared-file-marker.md`).

## Testing Decisions

- **Decisão de caminho (núcleo):** uma função pura que recebe a pasta da sessão, o caminho pedido e o modelo das pastas, e devolve permitido ou recusado com a frase. Testada por tabela, um caso por critério.
- **Decisão de comando (núcleo):** uma função pura de texto do comando para permitido ou recusado. Testada com uma lista de comandos de cada lado, incluindo os que só parecem proibidos.
- **O hook (adaptador):** testado com os arquivos de `fixtures/hooks` contra o sandbox, conferindo o sinal de saída e a saída de erro. O formato do bloqueio está em `docs/reference/claude-code.md`.
- **Não se testa:** o Claude Code chamando o hook de verdade, e o que o Claude faz depois da recusa.
- **Só o dono testa à mão:** numa sessão de verdade, pedir uma edição na Reference e um commit, e conferir que os dois são recusados com a frase certa, inclusive em caminhos que a sessão só alcança pela pasta adicional.

## Em aberto (para o grill)

1. **A sessão de Story pode editar arquivos soltos na raiz da Stories folder, como o glossário de domínio?** A skill de grill grava ali. Recomendação: sim, os arquivos soltos da raiz; as pastas das outras Stories continuam fechadas.
2. **Fora do workspace root, a cerca opina?** Recomendação: não. Ali valem as permissões normais do Claude Code.
3. **Se o hook falhar por erro interno, ele libera ou bloqueia?** Recomendação: libera. Um defeito não pode parar todas as sessões, e a vigia da Reference continua de pé.
4. **Fato a verificar: o hook recusa edição em caminhos alcançados pela pasta adicional.** Se recusar, vale o descrito. Se não, a cerca fica reduzida à pasta da sessão e a vigia da Reference passa a ser a barreira principal; registrar em `docs/reference/manual-checks.md`.

## Fora do escopo

- Impedir escrita feita por comando de shell.
- Barrar outros comandos que alteram o histórico ou publicam algo, como rebase ou publicação de pacote.
- Regras diferentes por tipo de sessão ou por comando digitado.
- Uma tela para ver ou editar as regras.
- A vigia da Reference, que é da feature 03.

## Depende de

- `session-state.md`, pelo hook instalado.
- `03-reference`, pela lista de Reference.
