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

Vale o que o dono decidiu no planejamento (ver "Decisões do planejamento").

- Para cada worktree que a árvore `Stories` mostra, a extensão pede ao Git do VS Code para abrir o repositório daquela pasta.
- Com o repositório aberto, quem põe a letra é o VS Code, como já faz nos arquivos da Reference: nas linhas de arquivo alterado, na linha do arquivo de `Where am I`, na aba e no Explorer.
- O pedido é feito uma vez por worktree. Um worktree que aparece depois recebe o pedido na leitura seguinte da árvore. Um que some e volta na mesma pasta recebe um pedido novo, a não ser que o anterior tenha falhado.
- A extensão não pede a abertura de pasta de Reference, de Sub-task sem worktree nem das pastas de "Other folders".
- A extensão continua lendo o estado de cada worktree pelo `git` de linha de comando (ADR 0008). Do Git do VS Code ela só pede a abertura: não lê nada dele e não roda comando por ele.
- A extensão não grava nenhuma configuração do Git do usuário.
- Sem a extensão de Git do VS Code, ou com o pedido recusado, nada mais muda: as views têm as mesmas linhas, sem a letra, e nenhum aviso sai. O canal de saída `Ticketree` recebe uma linha por worktree, uma vez por janela (C11 do `DESIGN.md`).
- Se a extensão de Git ainda está ligando, o pedido espera por ela, sem segurar a árvore.
- Em Restricted Mode (feature 07) nenhum pedido é feito. Quando a pasta passa a ser confiável, os pedidos saem junto com a primeira leitura.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério diz onde é verificado. A letra na tela só o dono confere.

- [x] Depois da primeira leitura da árvore do sandbox, a extensão pediu ao Git do VS Code para abrir a pasta de cada worktree: `z-tickets/ACME-100/ACME-101/billing-api`, `z-tickets/ACME-200/ACME-201/web-app` e `z-tickets/ACME-200/ACME-202/shared-types`. Um pedido por pasta. (teste da camada fina, com a imitação do `vscode`)
- [x] Nenhum pedido é feito para pasta de Reference, para Sub-task sem worktree (`102` e `301`) nem para as pastas de "Other folders". (teste da camada fina)
- [x] Uma releitura da árvore com os mesmos worktrees não repete pedido. Um worktree que aparece depois recebe o pedido na leitura seguinte. (teste da camada fina)
- [x] Sem a extensão de Git do VS Code, ou com o pedido recusado, a ativação termina, as views têm as mesmas linhas e nenhum aviso sai. O canal de saída recebe uma linha por worktree, uma vez. (teste da camada fina)
- [x] A extensão não usa a API do Git do VS Code para mais nada, e os testes das features 04 a 06 continuam passando sem alteração de resultado. (teste da camada fina; os testes que já existem)
- [x] A extensão não grava nenhuma configuração `git.*`. (teste da camada fina)
- [x] Com o workspace não confiável, nenhum pedido é feito. Quando a imitação dispara o evento de confiança concedida, os pedidos saem. (teste da camada fina)
- [x] No VS Code de verdade, com o sandbox numa pasta temporária, depois da ativação o Git do VS Code tem um repositório aberto na pasta de cada um dos três worktrees. (teste dentro do VS Code, na verificação do GitHub)

## Decisões já tomadas

- O caminho da correção é o que o planejamento da feature 05 escolheu com o dono em 2026-11-30: pedir ao Git do VS Code para abrir cada worktree (decisão 1 de `05-changed-files`). O dono confirmou que ele continua valendo (decisão 1 do planejamento).
- A letra do Git é do VS Code, e a extensão não reinventa essa marca (feature 05).
- A extensão lê o estado dos repos pelo `git` de linha de comando (ADR 0008).
- O defeito entra numa feature própria, a pedido do dono em 2026-12-01.

## Testing Decisions

- **Imitação:** `sim/vscode` ganhou `extensions.getExtension`, só para `vscode.git`, com teste, antes do produto (regra 8 do `CLAUDE.md`). Por padrão a extensão de Git imitada está presente, ativa, ligada, com a API `initialized`, e atende todo pedido; um teste a tira, a desliga, a deixa ainda não ativa ou com a API `uninitialized`, e faz `openRepository` devolver `null` ou lançar erro por caminho. A imitação guarda cada pedido recebido, na ordem.
- **Regra dos pedidos (núcleo):** `src/core/git-open-requests.ts`, testada com listas sucessivas e com o texto da linha de cada motivo, como `worktree-watch` e `stories-watch`.
- **Pedidos (camada fina):** `src/vscode/git-open-requests.ts`, com a imitação no sandbox. Os testes conferem o que se vê de fora: quais pastas, quantas vezes, as linhas do canal de saída, que nenhum aviso saiu e que nenhuma configuração `git.*` foi gravada.
- **A espera dos testes:** a ativação devolve `gitRequestsAnswered()`, que resolve quando todo pedido feito até ali foi respondido. Não é comando nem tela; serve ao teste dentro do VS Code.
- **Teste dentro do VS Code:** depois da ativação no sandbox, confere que o Git do VS Code abriu um repositório em cada um dos três worktrees, comparando pelo caminho real. O sandbox desse teste fica numa pasta temporária, fora de qualquer repositório. Na verificação do GitHub (VS Code 1.149) o teste passou: o Git embutido está ligado no VS Code do teste.
- **Simulador:** não muda. A captura continua desenhando só a sigla, porque a letra é do VS Code.
- **Não se testa:** o desenho da letra e a cor que vence, que são do VS Code.
- **Só o dono testa à mão:** o roteiro está em `docs/validation/08-git-letter-in-worktrees.md` e as pendências em `docs/reference/manual-checks.md`: com o exemplo montado fora do repositório `ticketree`, sem abrir arquivo antes, ver `A, 01` e `M, 01` nas linhas de `101 billing-api`; apagar `README.md` no terminal e ver `D, 01`; ver a letra na linha de `Where am I`, na aba e no Explorer; anotar qual cor vence na linha, nos dois temas; ver como os worktrees aparecem no Source Control nativo e quantas linhas a lista ganha; com `git.autofetch` ligado, ver se o Git do VS Code busca em cada um; com o Git do VS Code desligado, ver as linhas sem a letra, sem aviso, e a linha de cada worktree no canal de saída; repetir num Codespace.

## Decisões do planejamento

O planejamento (SOF-96) respondeu os dez itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu num cartão de perguntas em 2026-12-02 e seguiu a recomendação em todas as respostas. Nada da feature tinha sido implementado antes do cartão, então nenhuma resposta gerou ticket de correção.

1. **O caminho continua**: o Ticketree pede ao VS Code Git que abra o repositório de cada worktree. Nem letra própria, nem mudar configuração do Git.
2. **O Source Control nativo**: segue-se sem o dono ver antes como um worktree aparece nele; ele confere na validação, e o que vir fica registrado.
3. **O ADR 0008 é emendado**, no mesmo pull request do primeiro ticket: a API do VS Code Git serve só para pedir a abertura de um repositório; leitura de estado e comandos continuam pela linha de comando.
4. **Pela API, não pelo comando**: `openRepository` de `getAPI(1)`, e não o comando `git.openRepository`.
5. **Busca automática**: com `git.autofetch` ligado, o VS Code Git busca também em cada worktree aberto. Aceito, sem mexer na configuração; o que o dono vir fica em `docs/reference/manual-checks.md`.
6. **Todos os worktrees** que a árvore mostra recebem o pedido, sem limite de quantidade, a cada leitura, só os que ainda não receberam.
7. **Some e volta:** um worktree que some e volta na mesma pasta recebe um pedido novo.
8. **Falhou, não repete:** um pedido que falhou não é repetido até a janela recarregar, mesmo que o worktree suma e volte.
9. **Sem aviso na tela**: quando o pedido falha, só uma linha no canal de saída `Ticketree`.
10. **A linha:** `Could not open {pasta do worktree} in the Git of VS Code: {motivo}`, com os motivos `the Git extension is off`, `it did not open the repository` e a primeira linha do erro. Sem ponto no fim, como as outras linhas do canal.
11. **Espera e pede:** se a extensão de Git ainda não terminou de ligar, o Ticketree espera a ativação e a API chegar a `initialized`, sem limite de tempo, sem segurar nada. Ele não declara a extensão de Git como dependência (`extensionDependencies`, `extensionPack`).
12. **O exemplo fora do repositório**: o roteiro monta o workspace de exemplo numa pasta fora do repositório (`node scripts/sandbox.ts ~/ticketree-sandbox`), e `docs/validation/README.md` ganhou esse jeito de preparar. O F5 e o `pnpm sandbox` continuam em `.sandbox/`.
13. **A cor**: se a cor do Git tomar o lugar da cor da Story nos arquivos alterados, tudo bem; o dono registra qual venceu, nos dois temas.
14. **Glossário:** entra o termo `VS Code Git`.
15. **Onde testar**: a camada fina com a imitação do VS Code, um teste dentro de um VS Code de verdade na verificação do GitHub, e o resto com o dono.

Consequências diretas das respostas:

- Com 7 e 8 juntas: o pedido atendido é esquecido quando o worktree sai da lista, e a falha não é esquecida. Um worktree que falhou, sumiu e voltou continua sem pedido até recarregar.
- Com 8: se dois pedidos do mesmo worktree falham (um ficou esperando enquanto o worktree sumiu e voltou), a linha sai uma vez só. O segundo pedido ainda sai, porque o 7 manda pedir de novo; o que não se repete é a linha (`openRequestFailed` diz se a falha é nova).
- Com 11: a extensão de Git é procurada a cada pedido novo, então um worktree que aparece depois que o usuário religou o Git recebe o pedido normalmente.
- O resultado que chega depois de o Ticketree ser desligado (descarte de `context.subscriptions`) é ignorado.
- A camada fina lê do VS Code Git só o que diz se ele está pronto para o pedido: `isActive` e `activate()`, `exports.enabled`, `getAPI(1).state` e `onDidChangeState`. Não lê repositório nem evento de repositório, não roda comando, não fecha repositório e não grava configuração `git.*` (ADR 0008, emendado).
- A imitação traz a extensão de Git funcionando por padrão, para os testes das features 01 a 07 não mudarem de resultado.
- Os textos de tela entraram no `DESIGN.md` (C11, o erro do pedido ao Git do VS Code), e os fatos de versão e de comportamento em `docs/reference/vscode-api.md`. O termo novo entrou no `GLOSSARY.md`: VS Code Git.

Escolhas que o dono pode pedir para trocar:

- O que o Source Control nativo mostra para cada worktree e a busca automática do VS Code Git são aceitos sem ele ter visto. Se incomodar, a recomendação do item 1 muda para desenhar a letra nas próprias linhas, sem pedir nada ao Git do VS Code.

## Correções da rodada de 2026-12 (SOF-196)

Os achados da revisão da feature 08 (SOF-91) viraram uma parte da feature de correções SOF-196, que não tem documento próprio: o que ela mudou fica aqui. O dono decidiu em 2026-12-08, no grill da SOF-204. Esta rodada não tem roteiro de validação nem linha nova no índice: o roteiro de `docs/validation/08-git-letter-in-worktrees.md` continua como está. Nada muda na tela.

1. **A extensão de Git é procurada a cada pedido, e agora um teste prova** (SOF-103, SOF-226, PR #92). A imitação do VS Code ganhou, em `host`, o jeito de tirar a extensão `vscode.git` e de devolver outra (`removeGitExtension` e `returnGitExtension`): a devolvida é um objeto diferente do de antes, que abre os repositórios como hoje, e o de antes não abre mais nada. A peça só existe para o teste. O teste da camada fina pede um worktree com a extensão presente, tira a extensão e confere a linha `the Git extension is off` para um worktree novo, devolve outra e confere que o worktree novo abre nela e que o que falhou com a extensão fora não é pedido de novo. Um código que guardasse o resultado da primeira procura quebra o teste.
2. **O teste da espera pelos pedidos ao Git ficou mais rigoroso** (SOF-105, SOF-226, PR #92). Confere que as duas promessas ainda não resolveram antes de o Git terminar de iniciar e que resolvem depois; um caso novo prova que um pedido feito depois de uma chamada da espera não segura a promessa dessa chamada. Com o corpo da espera trocado por um retorno imediato, os dois falham.
3. **Os tempos limite dos testes ficam num lugar só** (SOF-102, SOF-225, PR #91). Os testes que montam o workspace de exemplo estouravam o tempo numa máquina lenta, e `pnpm test` terminava com erro sem o resumo. Os tempos agora estão só em `vitest.config.ts`: 300 s por teste e 900 s por preparação, com o comentário do porquê (montar o exemplo leva perto de 85 s numa máquina de 2 núcleos com carga, e mais com arquivos lado a lado). Nenhum arquivo de teste tem tempo limite próprio; as esperas por um resultado dentro de um teste (`vi.waitFor` com `timeout`) ficam. Montar o exemplo uma vez por execução ficou de fora, porque mexeria em vinte arquivos de teste.

   Depois, a SOF-297 (SOF-313, PR #135) baixou os dois para 60 s: os testes deixaram de passar pelo atalho do git do Paperclip, que deixava cada chamada ao git lenta, e cada limite virou 5 vezes o maior tempo medido, arredondado para cima ao minuto. O comentário do `vitest.config.ts` traz os tempos medidos e onde; os 85 s não valem mais. Continua o único lugar dos limites.

   As correções da SOF-297 (SOF-321, SOF-326, PR #140) acertaram as esperas: um `vi.waitFor` dentro de um teste espera menos que os limites da configuração, para que a falha mostre o último erro do `expect` e não o "timed out" do limite. Três esperas, escritas para os limites antigos, esperavam 60 s ou mais (a busca periódica na preparação de `background-refresh.test.ts`, a prévia de conflito em `conflict-preview.test.ts` e o desligar no meio da prévia em `turn-off.test.ts`); hoje desistem aos 30 s, com o número escrito em cada teste, sem nome compartilhado. O comentário dos limites no `vitest.config.ts` avisa disso. Não há teste de guarda que compare as esperas com os limites: a revisão confere.

## Em aberto

Os dez itens do grill foram respondidos (ver "Decisões do planejamento"). Sobram só as conferências que dependem do VS Code de verdade e do dono, em `docs/reference/manual-checks.md` e no roteiro de validação: o que o Source Control nativo mostra, qual cor vence, a busca automática, e a mensagem do erro de `getAPI(1)` com `enabled` falso, que não foi confirmada.

## Fora do escopo

- Desenhar uma letra própria da extensão.
- Mudar configuração do Git do usuário (`git.detectWorktrees`, `git.repositoryScanMaxDepth`, `git.autofetch` ou outra).
- Organizar ou esconder o que o Source Control nativo mostra para cada worktree.
- Fechar repositório no Git do VS Code, inclusive o de um worktree removido.
- Abrir no Git do VS Code as pastas de "Other folders" e as Reference.
- Ler qualquer coisa do Git do VS Code além de saber se ele está pronto, ou rodar comando por ele.
- Mudar o F5 ou o `pnpm sandbox`: continuam em `.sandbox/`.
- As outras duas conferências que ficaram sem resposta em 2026-12-01: a linha mudar sozinha depois de um commit no terminal (feature 04) e o lado em que o cursor cai no `Compare with Reference` (feature 06). Continuam em `docs/reference/manual-checks.md`.

## Depende de

- `01-stories-tree`: a lista de worktrees.
- `02-file-identity`: a sigla na aba e no Explorer, ao lado da qual a letra aparece.
- `05-changed-files`: as linhas de arquivo alterado.
- `06-where-am-i`: a linha do arquivo.
- `07-restricted-mode-and-settings-save`: em Restricted Mode nenhum pedido é feito.
