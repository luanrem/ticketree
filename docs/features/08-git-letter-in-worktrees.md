# 08: Git letter in worktrees

## O que é

A correção de um defeito que o dono achou em 2026-12-01, ao validar as features 04 a 06 com o pacote de teste: a letra do Git (`M`, `A`, `D`) não aparece nos arquivos de um worktree. As linhas de arquivo sob a Sub-task, a linha do arquivo na view `Where am I` e a aba do editor mostram só a sigla da Sub-task (`01`), onde o desenho pede `M, 01` e `A, 01`.

O planejamento da feature 05 já previa o caso (decisão 1 de `05-changed-files`): confiar que o VS Code põe a letra e, se ela não aparecer, abrir um ticket de correção que pede ao Git do VS Code para abrir cada worktree. Esta feature é essa correção.

Depois desta feature, a letra aparece nos arquivos alterados de todo worktree que a árvore mostra, logo que a janela abre, sem o usuário precisar abrir um arquivo dele antes, e do mesmo jeito no computador do dono e num Codespace.

### O que foi visto

Fatos de 2026-12-01, no VS Code 1.146.0 de desktop do dono (macOS), com o pacote gerado do commit `e35e666`, no workspace de exemplo (`.sandbox/workspace`). Vêm das capturas de tela dele, do log do Git do VS Code e do código da extensão de Git que vem nessa versão.

Na tela:

- Sob `101 billing-api`, as linhas `src/late-fee.test.ts` (novo, staged) e `src/late-fee.ts` (alterado, staged) mostram só `01` à direita. Depois de `rm README.md`, a linha `README.md` entrou, também só com `01`.
- A linha do arquivo na view `Where am I` e a aba `late-fee.ts · 101` também mostram só `01`.
- O rótulo dessas linhas está no azul da Story `100`. Sem a letra, não dá para dizer qual cor vence quando o Git também marca o arquivo.
- O resto do que o dono percorreu do roteiro da 05 apareceu como esperado: as duas linhas, `●3` depois do `rm`, e o diff com o título `late-fee.test.ts · 101 (last commit ↔ disk)`, em itálico, com o lado esquerdo vazio.

No log do Git do VS Code, dessa janela:

- A varredura inicial abriu 7 repositórios: o repo `ticketree`, que é pai da pasta do workspace de exemplo, e as seis pastas do primeiro nível (`admin-tools`, `billing-api`, `docs-site`, `legacy-reports`, `shared-types`, `web-app`).
- Nenhum worktree foi aberto, nem depois de o dono abrir arquivos de `ACME-101` no editor e no diff.

Por quê, pelo código e pelas configurações da extensão de Git da 1.146:

- A varredura só desce um nível (`git.repositoryScanMaxDepth`, padrão `1`). O worktree fica quatro níveis abaixo: `z-tickets/ACME-100/ACME-101/billing-api`.
- A detecção de worktrees vem desligada (`git.detectWorktrees`, padrão `false`).
- Ao abrir um arquivo no editor, o Git abre o repositório dele, a menos que um repositório já aberto contenha o arquivo. No computador do dono, o repo `ticketree` está aberto e contém a pasta `.sandbox`, então essa abertura nunca acontece no workspace de exemplo.
- Num workspace cuja pasta não está dentro de outro repositório, como o de um Codespace, o esperado por esse código é a letra aparecer só depois que um arquivo daquele worktree foi aberto no editor. Ninguém viu isso acontecer.

O dono tem `git.openRepositoryInParentFolders` em `never` e `git.autofetch` ligado. Por que o repo pai foi aberto mesmo com `never` não foi apurado.

## Como deve ser

Supõe as recomendações dos itens 1, 3 e 7 de "Em aberto".

- Para cada worktree que a árvore `Stories` mostra, a extensão pede ao Git do VS Code para abrir o repositório daquela pasta.
- Com o repositório aberto, quem põe a letra é o VS Code, como já faz nos arquivos da Reference: nas linhas de arquivo alterado, na linha do arquivo de `Where am I`, na aba e no Explorer.
- O pedido é feito uma vez por worktree. Um worktree que aparece depois recebe o pedido na leitura seguinte da árvore.
- A extensão não pede a abertura de pasta de Reference, de Sub-task sem worktree nem das pastas de "Other folders".
- A extensão continua lendo o estado de cada worktree pelo `git` de linha de comando (ADR 0008). Do Git do VS Code ela só pede a abertura: não lê nada dele e não roda comando por ele.
- A extensão não grava nenhuma configuração do Git do usuário.
- Sem a extensão de Git do VS Code, ou com o pedido recusado, nada mais muda: as views têm as mesmas linhas, sem a letra, e nenhum aviso sai.
- Em Restricted Mode (feature 07) nenhum pedido é feito. Quando a pasta passa a ser confiável, os pedidos saem junto com a primeira leitura.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério diz onde é verificado. A letra na tela só o dono confere.

- [ ] Depois da primeira leitura da árvore do sandbox, a extensão pediu ao Git do VS Code para abrir a pasta de cada worktree: `z-tickets/ACME-100/ACME-101/billing-api`, `z-tickets/ACME-200/ACME-201/web-app` e `z-tickets/ACME-200/ACME-202/shared-types`. Um pedido por pasta. (teste da camada fina, com a imitação do `vscode`)
- [ ] Nenhum pedido é feito para pasta de Reference, para Sub-task sem worktree (`102` e `301`) nem para as pastas de "Other folders". (teste da camada fina)
- [ ] Uma releitura da árvore com os mesmos worktrees não repete pedido. Um worktree que aparece depois recebe o pedido na leitura seguinte. (teste da camada fina)
- [ ] Sem a extensão de Git do VS Code, ou com o pedido recusado, a ativação termina, as views têm as mesmas linhas e nenhum aviso sai. O canal de saída recebe uma linha por worktree, uma vez. (teste da camada fina)
- [ ] A extensão não usa a API do Git do VS Code para mais nada, e os testes das features 04 a 06 continuam passando sem alteração de resultado. (teste da camada fina; os testes que já existem)
- [ ] A extensão não grava nenhuma configuração `git.*`. (teste da camada fina)
- [ ] Com o workspace não confiável, nenhum pedido é feito. Quando a imitação dispara o evento de confiança concedida, os pedidos saem. (teste da camada fina)
- [ ] No VS Code de verdade, com o sandbox numa pasta temporária, depois da ativação o Git do VS Code tem um repositório aberto na pasta de cada um dos três worktrees. (teste dentro do VS Code, na verificação do GitHub)

## Decisões já tomadas

- O caminho da correção é o que o planejamento da feature 05 escolheu com o dono em 2026-11-30: pedir ao Git do VS Code para abrir cada worktree (decisão 1 de `05-changed-files`). O item 1 de "Em aberto" pergunta se ele continua valendo, com o que se soube depois.
- A letra do Git é do VS Code, e a extensão não reinventa essa marca (feature 05).
- A extensão lê o estado dos repos pelo `git` de linha de comando (ADR 0008).
- O defeito entra numa feature própria, a pedido do dono em 2026-12-01.

## Testing Decisions

- **Imitação:** `sim/vscode` ganha a peça que o pedido usa, com teste, antes do produto (regra 8 do `CLAUDE.md`). A imitação guarda os pedidos recebidos e sabe recusar um.
- **Pedidos (camada fina):** os testes ligam a extensão no sandbox e conferem a lista de pedidos: quais pastas, quantas vezes, e o que acontece sem a extensão de Git.
- **Teste dentro do VS Code:** depois da ativação no sandbox, confere que o Git do VS Code abriu um repositório em cada worktree. O sandbox desse teste fica numa pasta temporária, fora de qualquer repositório. Depende do fato do item 8 de "Em aberto".
- **Simulador:** não muda. A captura continua desenhando só a sigla, porque a letra é do VS Code.
- **Não se testa:** o desenho da letra e a cor que vence, que são do VS Code.
- **Só o dono testa à mão:** abrir o workspace de exemplo e ver, sem abrir arquivo nenhum antes, `A, 01` e `M, 01` nas linhas de `101 billing-api`; apagar `README.md` no terminal e ver `D, 01`; ver a letra na linha do arquivo de `Where am I`, na aba e no Explorer; anotar qual cor vence na linha, nos dois temas; ver como os worktrees aparecem no Source Control nativo e quantos repositórios a lista ganha; com `git.autofetch` ligado, ver se o Git do VS Code busca em cada worktree; repetir num Codespace, onde a pasta do workspace não está dentro de outro repositório.

## Em aberto (para o grill)

1. **O caminho continua sendo pedir ao Git do VS Code para abrir cada worktree?** Soube-se depois que todo repositório que o Git do VS Code abre entra na lista do Source Control nativo, é lido por ele (`git status`) e, com `git.autofetch` ligado, é buscado por ele de tempos em tempos. As outras saídas: (b) a extensão desenha a letra nas próprias linhas, porque já sabe o estado de cada arquivo; a aba e o Explorer continuam sem a letra, e a linha fica com duas letras quando o Git tiver o repositório aberto; (c) a extensão liga `git.detectWorktrees` ou aumenta `git.repositoryScanMaxDepth` nas configurações do workspace, o que é mexer numa configuração do Git do usuário. Recomendação: manter o caminho já decidido. É o único que põe a letra também na aba e no Explorer, e o Git do VS Code já abre esses repositórios sozinho quando o usuário abre um arquivo deles.
2. **O ADR 0008 diz que a extensão não usa a API do Git embutido.** O pedido passa por ela. Recomendação: emendar o ADR no mesmo pull request. A API serve só para pedir a abertura de um repositório; nenhuma leitura de estado e nenhum comando passam por ela.
3. **Por onde pedir: pela API ou por comando?** No código da 1.146 há os dois: `openRepository(uri)` na API que a extensão `vscode.git` exporta (`getAPI(1)`), e o comando `git.openRepository`, que aceita o caminho como argumento e, sem argumento, abre a caixa de escolher pasta. Recomendação: a API, que é a interface declarada; o argumento do comando não está na documentação. Fato a verificar: desde que versão a API tem `openRepository`, já que a mínima da extensão é a 1.90.
4. **Fato a verificar: o que o Source Control nativo mostra.** Quantas linhas a lista de repositórios ganha e como um worktree aparece nela (`docs/reference/vscode-api.md` traz isso como não confirmado). Só o dono confere. Ele pode ver antes de qualquer código: na paleta, `Git: Open Repository`, escolhendo a pasta `z-tickets/ACME-100/ACME-101/billing-api`. Se o resultado incomodar, a recomendação do item 1 muda para (b).
5. **Busca automática.** O Git do VS Code tem um buscador por repositório aberto, ligado por `git.autofetch`. Com o pedido, cada worktree ganha um. A feature 04 promete indicadores sem usar a rede, e o ADR 0008 promete no máximo uma busca por repo, em fila; as duas regras falam da extensão, e essa busca é do VS Code, a mando de uma configuração do usuário. As Reference do mesmo clone já são abertas e buscadas por ele hoje. Recomendação: aceitar e não mexer na configuração do usuário. O que o dono vir vai para `docs/reference/manual-checks.md`.
6. **Quais pastas e quando.** Recomendação: todos os worktrees que a árvore mostra, a cada leitura, só os que ainda não receberam pedido naquela janela. Sem limite de quantidade. A extensão não fecha repositório nenhum.
7. **Quando o pedido falha.** Sem a extensão de Git, com `git.enabled` desligado ou com o pedido recusado. Recomendação: nenhum aviso na tela, porque nada que a extensão faz deixa de funcionar; uma linha no canal de saída por worktree, uma vez.
8. **Fato a verificar: o teste dentro do VS Code enxerga a extensão de Git?** Ele abre um VS Code baixado na verificação do GitHub. Se a extensão de Git embutida não estiver ligada ali, o último critério sai, e a conferência fica só com o dono.
9. **O workspace de exemplo do dono fica dentro do repo `ticketree`.** Por isso o Git do VS Code se comporta ali de um jeito que não é o de um Codespace: o repo pai conta como dono de todo arquivo do exemplo. Com o pedido, a letra deve aparecer nos dois lugares, mas o "antes" e qualquer outra conferência que dependa do Git do VS Code saem diferentes. Recomendação: o roteiro de validação desta feature monta o exemplo numa pasta fora do repositório (`node scripts/sandbox.ts <pasta>` já aceita o destino), e `docs/validation/README.md` ganha esse jeito de preparar. O `pnpm sandbox` continua gravando em `.sandbox/`.
10. **A cor da linha.** Só uma cor vence quando duas decorações marcam o mesmo arquivo, e a extensão não escolhe qual (`docs/reference/vscode-api.md`). Com a letra, a cor do Git pode tomar o lugar do azul da Story nas linhas de arquivo. Recomendação: aceitar a que o VS Code escolher e registrar qual foi, nos dois temas.

## Fora do escopo

- Desenhar uma letra própria da extensão, a não ser que o item 1 mude.
- Mudar configuração do Git do usuário.
- Organizar ou esconder o que o Source Control nativo mostra para cada worktree.
- Abrir no Git do VS Code as pastas de "Other folders".
- As outras duas conferências que ficaram sem resposta em 2026-12-01: a linha mudar sozinha depois de um commit no terminal (feature 04) e o lado em que o cursor cai no `Compare with Reference` (feature 06). Continuam em `docs/reference/manual-checks.md`.

## Depende de

- `01-stories-tree`: a lista de worktrees.
- `02-file-identity`: a sigla na aba e no Explorer, ao lado da qual a letra aparece.
- `05-changed-files`: as linhas de arquivo alterado.
- `06-where-am-i`: a linha do arquivo.
- `07-restricted-mode-and-settings-save`: em Restricted Mode nenhum pedido é feito.
