# 19: Add existing Sub-task

## O que é

Depois de criar as Sub-tasks no rastreador à mão, você registra cada uma na Story dela: digita a chave, ou cola a URL de um PR que já existe. A Sub-task aparece na árvore com `no worktree`, pronta para o Start. Vinda de um PR, o repo e a branch já chegam preenchidos.

## Como deve ser

- A linha `story` tem o botão `add`, com o tooltip `Add existing Sub-task…` (C4).
- O botão abre uma caixa de texto (C12) que aceita uma issue key ou a URL de um PR.
- Com uma chave, a extensão cria a pasta da Sub-task dentro da pasta da Story, vazia. A linha `subtask` aparece com a short key, a descrição `no worktree` e o ícone apagado.
- Com a URL de um PR, a extensão lê do PR o repo, a branch e o título, e tira a chave da Sub-task do nome da branch. Cria a mesma pasta e guarda o repo e a branch na state folder, para o Start propor os dois.
- Sub-task vinda de um PR mostra o repo na linha, mesmo sem plano: `{shortKey} {repo}`.
- O plano não nasce aqui. Ele aparece quando o usuário roda a skill de tickets numa sessão da Story.
- Chave que já é Sub-task desta Story, ou de outra, é recusada com o motivo. A chave da própria Story também.
- PR que o token do ambiente não alcança mostra um aviso de erro (C11) e não cria nada.
- A extensão não escreve no rastreador nem no PR. Só lê.
- Cancelar a caixa não cria nada.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] A linha da Story 300 tem um botão de ícone `add` com o tooltip `Add existing Sub-task…`. (teste da camada fina)
- [ ] O botão abre uma caixa de texto com o título `Add existing Sub-task to 300` e o texto de ajuda `Sub-task key or pull request URL`. (teste da camada fina)
- [ ] Com `ACME-302` digitado, passa a existir a pasta `ACME-302` dentro da pasta de `ACME-300`, sem nenhum arquivo dentro. (teste do adaptador, com o sandbox)
- [ ] Depois disso a Story 300 tem duas linhas `subtask`, na ordem 301, 302; a nova tem o rótulo `302`, a descrição `no worktree` e o ícone `repo` na cor `disabledForeground`. (teste da camada fina)
- [ ] Numa Story 200 sem a Sub-task 201, colar a URL do PR #58 gravado em `fixtures/gh` cria a pasta `ACME-201`, e a linha tem o rótulo `201 web-app` e a descrição `no worktree`. (teste da camada fina, com a saída gravada do `gh`)
- [ ] Depois do critério anterior, a state folder guarda para `ACME-201` o repo `web-app` e a branch `ACME-201-invoice-filters`, e os dois continuam lá depois de reler a state folder do zero. (teste do núcleo)
- [ ] A leitura do PR usa só a saída gravada: o teste passa sem rede e sem credencial. (teste do núcleo, com o port do `gh` imitado)
- [ ] Um texto que não é chave nem URL de PR mostra `Type an issue key or a pull request URL.` e nada é criado. (teste do núcleo)
- [ ] `ACME-101` na Story 100 mostra `ACME-101 is already in this Story.`; `ACME-201` na Story 100 mostra `ACME-201 is already in Story 200.`; `ACME-100` na Story 100 mostra `ACME-100 is the Story itself.` (teste da camada fina)
- [ ] Quando a leitura do PR falha por falta de acesso, aparece o aviso de erro `Cannot read that pull request: no access.` e nenhuma pasta é criada. (teste da camada fina, com o port do `gh` imitado)
- [ ] Nenhum caminho desta feature chama uma operação de escrita do `gh`. (teste do núcleo, com o port imitado registrando as chamadas)
- [ ] Cancelar a caixa deixa a Stories folder e a state folder como estavam. (teste da camada fina)
- [ ] O simulador tem o cenário `add-subtask-from-pr`, e a captura mostra a linha `201 web-app` com `no worktree` dentro da Story 200. (captura do simulador)

## Decisões já tomadas

- As Sub-tasks são criadas no rastreador à mão, pelo usuário. A extensão só registra o que já existe: por isso o nome é "Add existing Sub-task…".
- A entrada aceita a URL de um PR que já existe. O usuário pediu para entrar num trabalho em andamento sem redigitar repo e branch.
- A extensão não escreve no rastreador (ADR 0006).
- A pasta da Sub-task fica dentro da pasta da Story (ADR 0001).
- O PR é lido pelo `gh`, com o token do ambiente. Onde ele não alcança, vale `no access` (ADR 0008).
- O repo e a branch vindos do PR ficam na state folder, um dos lugares em que a extensão grava (ADR 0009).

## Testing Decisions

- **Interpretar a entrada (núcleo):** função pura que separa chave, URL de PR e texto inválido. Testada por tabela.
- **Tirar a chave do PR (núcleo):** função pura sobre o nome da branch e o título, testada com os PRs gravados em `fixtures/gh`.
- **Ler o PR (núcleo e adaptador):** o núcleo fala com um port do `gh`. Os testes usam o port imitado com as saídas gravadas. O adaptador de verdade não é exercitado nos testes automáticos, porque precisa de rede e de credencial.
- **Criar a pasta (adaptador):** testado contra o sandbox.
- **O botão e a caixa (camada fina):** testados com a imitação do `vscode` e a resposta roteirizada.
- **Não se testa:** se a chave digitada é mesmo filha daquela Story no rastreador.
- **Só o dono testa à mão:** colar a URL de um PR real de um repo que o token alcança, e a de um que ele não alcança.

## Em aberto (para o grill)

1. **De onde sai a chave da Sub-task quando a entrada é um PR?** A conversa disse que repo e branch chegam preenchidos, não como se acha a chave. Recomendação: a primeira issue key no nome da branch; se não houver, a primeira no título do PR; se não houver nenhuma, a caixa pede a chave numa segunda pergunta.
2. **PR de um repo que não está na lista de Reference.** Recomendação: recusar com `{repo} is not a Reference repo.`, porque o Start precisa do clone para criar o worktree.
3. **O que reaproveitar da feature 18.** A 18 deixou no núcleo (`src/core/add-story.ts`) a leitura da chave digitada e a recusa da chave que já é Sub-task, e no port do disco a criação de pasta que falha quando o caminho já existe. A spec da 18 previu aqui outras mensagens: `Type an issue key or a pull request URL.` para o que não é chave, e `is already in this Story.` e `is already in Story 200.` para a Sub-task. A spec da 19 confere o que existe quando chegar a vez.

## Fora do escopo

- Criar a Sub-task no rastreador.
- Criar o worktree (`20-start-subtask`).
- Gravar o issue file ou o plano da Sub-task.
- Mostrar o PR na árvore (`16-pr-status`).
- Entrar por um PR de outra pessoa só para revisar.

## Depende de

- `01-stories-tree`: a árvore e as linhas `story` e `subtask`.
- `20-start-subtask` usa o repo e a branch que esta feature guarda, mas funciona sem ela.
