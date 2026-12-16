# 31: Adopt reference

## O que é

Às vezes a Reference de um repo fica numa branch de Sub-task, porque alguém trocou de branch ali. O Adopt leva essa branch, com as alterações que estiverem nela, para um worktree na pasta da Sub-task e devolve a Reference para a default. Para a Reference que só tem alteração local, "View diff" mostra o que mudou.

## Como deve ser

- A linha `referenceAlert` com o motivo `on a Sub-task branch` tem o botão `arrow-swap` "Adopt".
- A Sub-task dona é a que tem a issue key que aparece no nome da branch. `ACME-104-audit-log` é da `ACME-104`.
- O clique abre a confirmação C13, que diz qual branch vai para qual Sub-task, para qual branch a Reference volta e quantos arquivos com alteração vão junto.
- Depois do Adopt, a Sub-task tem um worktree daquele repo, na mesma branch e no mesmo commit, e a Reference está na default.
- As alterações locais vão junto: o que estava staged continua staged, o que não estava continua não estando, e arquivo novo continua novo. Na Reference não sobra nada.
- A extensão só reaplica o que ela mesma guardou nesta operação, identificado pelo próprio identificador. Um stash antigo do repo nunca é tocado. Com a Reference limpa, nada é guardado.
- Arquivo ignorado, como as dependências instaladas, não vai junto. O worktree novo precisa do install.
- Se a Sub-task já tem worktree daquele repo, o Adopt recusa e explica.
- Se algo falhar no meio, a Reference fica como estava, na branch e com as alterações.
- Depois do Adopt, o alerta some, o resumo da view `Reference` muda e o contador do ícone (C1) diminui.
- A linha `referenceAlert` com o motivo `local changes` tem o botão `diff` "View diff", e não tem "Adopt". Ele mostra as alterações daquela Reference, sem mudar nada.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. Nos testes de Adopt, a Sub-task `ACME-104` é registrada antes, dentro da Story `ACME-100`. A captura do simulador serve de apoio a quem revisa.

- [ ] A linha `referenceAlert` de `admin-tools`, com a descrição `on a Sub-task branch`, tem um botão só, de ícone `arrow-swap` e tooltip `Adopt`. (teste da camada fina, com o sandbox)
- [ ] A confirmação aparece antes de qualquer mudança e tem o botão principal `Adopt`. Cancelar deixa `admin-tools` na branch `ACME-104-audit-log` e não cria worktree. (teste da camada fina, com o sandbox)
- [ ] Depois do Adopt, existe um worktree de nome `admin-tools` na pasta da Sub-task `ACME-104`, na branch `ACME-104-audit-log` e no mesmo commit de antes, e a Reference de `admin-tools` está na `master`. (teste do adaptador, com o sandbox)
- [ ] Com um arquivo staged, um modificado fora do stage e um novo na Reference, os três estão no worktree depois do Adopt, no mesmo estado, e a Reference não tem alteração local. (teste do adaptador, com o sandbox)
- [ ] Com um stash antigo criado pelo teste, depois do Adopt ele continua na lista, com o mesmo conteúdo, e nada dele foi aplicado. (teste do adaptador, com o sandbox)
- [ ] Com a Reference limpa, a lista de stashes tem o mesmo tamanho antes e depois do Adopt. (teste do adaptador, com o sandbox)
- [ ] Depois do Adopt, não há linha `referenceAlert` de `admin-tools`, o resumo da view `Reference` mostra um repo a mais em dia e um a menos pedindo ação, e a árvore mostra a Sub-task `104 admin-tools` com a linha `branch` dela. (teste da camada fina, com o sandbox)
- [ ] Se a Sub-task `ACME-104` já tem um worktree de `admin-tools`, o Adopt recusa com um aviso de erro e nada muda. (teste do núcleo)
- [ ] Quando o port de git imitado falha ao criar o worktree, a Reference termina na branch `ACME-104-audit-log`, com as alterações que tinha. (teste do núcleo)
- [ ] Uma Reference em que o teste alterou um arquivo, na default, tem a linha `referenceAlert` com a descrição `local changes` e um botão só, `diff` "View diff". (teste da camada fina, com o sandbox)
- [ ] "View diff" pede ao VS Code o diff das alterações daquela Reference e não muda nenhum arquivo dela. (teste da camada fina)
- [ ] O simulador tem o cenário `reference-alerts`, e `pnpm shot` grava as duas imagens dele, com os dois alertas e os botões. (captura do simulador)

## Decisões já tomadas

- A Reference fica sempre na default e não se edita (ADR 0001). Fora da default ela é um erro, no topo da view, e conta no ícone.
- O Adopt transforma a Reference fora do lugar em worktree da Sub-task. Nada é jogado fora.
- O Adopt pede confirmação com resumo: está na lista de ações que pedem.
- Cuidado achado no grill: com a Reference limpa, guardar não cria nada, e reaplicar "o último" aplicaria um stash antigo. Por isso só se reaplica o que foi criado nesta operação, pelo identificador.
- A extensão nunca conserta a Reference sozinha, em segundo plano. Ela vigia e mostra.
- O worktree fica dentro da pasta da Sub-task (ADR 0001). Os comandos confirmados estão em `docs/reference/git-commands.md` (ADR 0008).

## Testing Decisions

- **Dona da branch e quando o Adopt vale (núcleo):** funções puras sobre o nome da branch, o modelo das Stories e o estado da Reference. Testadas por tabela.
- **A ordem dos passos e o que acontece na falha (núcleo):** testada com o port de git imitado, que falha em cada passo, um por vez.
- **A operação inteira (adaptador):** testada contra o sandbox, com `admin-tools`, que nasce na branch `ACME-104-audit-log` e usa `master` como default. As alterações e o stash antigo são criados pelo teste.
- **Botões, confirmação e alerta (camada fina):** testados com a imitação do `vscode`.
- **Não se testa:** o editor de diff do VS Code.
- **Só o dono testa à mão:** fazer o Adopt numa Reference de verdade, com dependências instaladas, e conferir que o worktree funciona depois do install.

## Em aberto (para o grill)

1. **E se a Sub-task dona da branch não estiver na árvore?** Recomendação: o Adopt explica o que falta e oferece "Add existing Sub-task…". Só depois o Adopt fica disponível.
2. **O que o "View diff" abre quando há vários arquivos?** Recomendação: uma aba só, somente leitura, com todos os arquivos alterados daquela Reference.
3. **Texto da confirmação.** Não está no `DESIGN.md`. Recomendação: título `Adopt admin-tools into 104?` e, no detalhe, `Moves ACME-104-audit-log to a worktree in ACME-104.`, `admin-tools goes back to master.` e `1 file with local changes moves with it.`
4. **Reference fora da default e com alteração local: qual motivo a linha mostra?** Recomendação: `on a Sub-task branch`, porque o Adopt resolve os dois de uma vez.

## Fora do escopo

- Detectar que a Reference saiu do lugar e listar o alerta (feature 03).
- Descartar as alterações de uma Reference.
- Reference numa branch sem issue key no nome.
- Instalar as dependências do worktree novo (`21-install-and-hooks`).

## Depende de

- `03-reference`: a view `Reference`, a linha `referenceAlert` e a vigia.
- `01-stories-tree`: a Sub-task na árvore.
- `19-add-existing-subtask`: registrar a Sub-task dona, quando ela ainda não existe.
