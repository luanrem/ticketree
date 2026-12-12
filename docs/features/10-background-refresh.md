# 10: Background refresh

## O que é

Sem você pedir, a extensão busca as novidades dos repos a cada 15 minutos e mostra, no canto da status bar, há quanto tempo foi a última busca. Os atrasos da árvore ficam atuais sozinhos, e um olhar diz se dá para confiar neles.

## Como deve ser

- A cada 15 minutos começa um ciclo: uma busca em cada repo que o "Sync all repos" busca, um por vez, pela mesma fila do Sync.
- Depois de cada repo acontece o mesmo que no Sync: a Reference avança se estiver limpa e na default, e os worktrees daquele repo são recalculados.
- O ciclo só muda o que ninguém edita. Nunca faz Pull nem Update, e nunca troca o commit de um worktree.
- Um ciclo começa quando a última busca tem 15 minutos ou mais (ou nunca houve busca), inclusive ao abrir a janela. A hora da última busca vem do próprio repo (`FETCH_HEAD`), então a busca manual, a do terminal e a do Git do VS Code também contam. Com repos buscados em horas diferentes, vale a mais antiga.
- Uma falha num repo não interrompe o ciclo e não gera aviso. O repo fica `no access`, como no Sync, e é tentado de novo no ciclo seguinte. Um repo `no access`, ou cuja última tentativa falhou, fica fora da hora.
- O item Busca (C8) fica no lado direito da status bar, sem cor. Em repouso mostra `fetched just now`, `fetched {n} min ago` ou `fetched {h} h ago`, e o tooltip `Sync all repos`. Se nunca houve busca, mostra `not fetched yet`. Durante um ciclo, mostra `$(sync~spin) Syncing {i} of {n}`, sem tooltip, mesmo antes da primeira leitura da hora. Quando o último repo da rodada termina, o item continua no último `Syncing {n} of {n}` até a hora nova ser lida (correção 1). Sem nenhum repo para buscar e sem rodada, o item some.
- Quando nenhum repo alcança o remoto, o item continua na hora da última busca que deu certo, que a extensão guarda no `workspaceState`, e a próxima tentativa vem 15 minutos depois.
- Quando algum repo que conta nunca foi buscado, o item mostra `not fetched yet`. A hora guardada é apagada (a chave `ticketree.lastFetch` do `workspaceState`): se depois todos os repos passarem a falhar, o item continua em `not fetched yet` até uma busca dar certo, também depois de reabrir a janela (correção 2).
- Depois de uma busca automática que deixa um repo que conta nunca buscado, a seguinte espera 15 minutos depois do fim dela. Depois de uma rodada que um clique começou, e ao ligar a extensão, um repo nunca buscado dispara o ciclo na hora (correção 3).
- O texto de repouso é atualizado a cada minuto.
- O clique no item roda o Sync de todos os repos.
- A busca automática sozinha não mostra a barra de progresso nas views. Um Sync pedido por clique, no meio dela ou não, mostra a barra a partir do clique.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] Com o relógio imitado e os 6 repos do sandbox buscados no minuto 0, nenhuma busca acontece antes do minuto 15. No minuto 15 começa um ciclo que busca cada um dos 6 uma vez, um por vez. (teste do núcleo)
- [x] Sem nada no meio, o segundo ciclo começa 15 minutos depois do primeiro. (teste do núcleo)
- [x] Ao ligar com a última busca de 10 horas atrás, ou com um repo que nunca foi buscado, o ciclo começa na hora. Ao ligar 5 minutos depois de uma busca, começa no minuto 15. (teste do núcleo)
- [x] Um "Sync all repos" terminado no minuto 10 adia o ciclo seguinte para o minuto 25. Um "Sync this Story" na Story 200 no minuto 10 não adia: o ciclo começa no minuto 15. (teste do núcleo)
- [x] Com `billing-api` buscado por fora no minuto 14 e os outros no minuto 0, o item mostra `fetched 14 min ago` no minuto 14 e o ciclo começa no minuto 15. (teste do núcleo)
- [x] Com `legacy-reports` em `no access`, ou com a leitura `failed`, a hora que vale é a mais antiga dos outros 5. (teste do núcleo)
- [x] Com um repo de fora da lista de Reference que tem worktree, o ciclo pede o alcance `all`, que o inclui, e a hora dele conta. (teste do núcleo)
- [x] Com um "Sync all repos" clicado no minuto 14 e terminado no minuto 16, nenhum ciclo começa no minuto 15 nem no 16, e cada repo é buscado uma vez. Com um "Sync this Story" na Story 200 do minuto 14 ao 16, o ciclo começa no minuto 16, quando a fila esvazia, e não antes. Em nenhum momento há duas buscas rodando. (teste do núcleo)
- [x] Com os 6 repos buscados no minuto 0 e todos falhando no ciclo do minuto 15, o item mostra `fetched 15 min ago` ao fim desse ciclo e continua andando a partir do minuto 0. A tentativa seguinte começa 15 minutos depois do fim do ciclo que falhou. Sem nenhuma hora guardada, o item mostra `not fetched yet`. (teste do núcleo)
- [x] O texto, por tabela: 0 s e 59 s dão `fetched just now`; 1 min, `fetched 1 min ago`; 4 min 50 s, `fetched 4 min ago`; 59 min 59 s, `fetched 59 min ago`; 60 min e 90 min, `fetched 1 h ago`; 26 h, `fetched 26 h ago`; "nunca buscou", `not fetched yet`; hora no futuro, `fetched just now`. (teste do núcleo)
- [x] Com um repo nunca buscado e a fila parada pelo teste, o item tem `not fetched yet`. Quatro minutos depois do fim de uma busca, tem `fetched 4 min ago`, com o tooltip `Sync all repos`. (teste da camada fina, com o relógio imitado)
- [x] O texto passa de `fetched 4 min ago` para `fetched 5 min ago` um minuto depois, sem nenhum evento além do relógio. (teste da camada fina)
- [x] Durante um ciclo de 6 repos, o item mostra de `$(sync~spin) Syncing 1 of 6` a `$(sync~spin) Syncing 6 of 6`, sem tooltip, e nenhuma view mostra a barra de progresso. (teste da camada fina)
- [x] Com o ciclo em `$(sync~spin) Syncing 2 of 6`, um "Sync this Story" na Story 200 faz a barra de progresso aparecer nas views `Stories` e `Reference` a partir dali, até a rodada acabar. (teste da camada fina)
- [x] O item fica do lado direito, não tem cor, e o clique dele executa `ticketree.syncAll`. (teste da camada fina)
- [x] Sem nenhum repo para buscar (lista de Reference vazia e nenhum worktree), o item não aparece; quando a lista ganha um repo, aparece. (teste da camada fina)
- [x] Com todos os repos falhando, a hora guardada fica no `workspaceState` e, numa extensão ligada de novo com o mesmo `workspaceState`, o item mostra a mesma hora, e não `not fetched yet`. (teste da camada fina)
- [x] Com a janela sem foco na imitação, o ciclo roda do mesmo jeito. (teste da camada fina)
- [x] A falha em `legacy-reports` não impede a busca dos outros 5 repos e não mostra nenhum aviso. (teste da camada fina, com o sandbox)
- [x] A leitura da última busca: um clone recém-feito dá `never`; depois de `git fetch --prune origin`, `fetched` com uma hora não anterior à do começo da busca; uma busca feita dentro de um worktree do repo muda a hora lida; uma busca que falha (`legacy-reports`) dá `failed`. (teste do adaptador, com o sandbox)
- [x] Depois que o teste acrescenta um commit à `main` do remoto de `billing-api` e um ciclo roda, a descrição de `ACME-101` passa de `↓3 ●2` para `↓4 ●2`, e os dois arquivos staged dela continuam iguais. (teste do adaptador, com o sandbox)
- [x] Depois de um ciclo, a branch de `ACME-202` está no mesmo commit de antes e a descrição dela continua `⇣4 from remote`. (teste do adaptador, com o sandbox)
- [x] O simulador tem o cenário `status-bar-fetched`, e `pnpm shot` grava as duas imagens dele, com `fetched 4 min ago` no canto direito. (captura do simulador)

## Decisões já tomadas

- Busca a cada 15 minutos, um repo por vez. É o que o desenho fixou em "o que roda sozinho".
- O critério é um só: em segundo plano, a extensão só muda o que ninguém edita. Pull e Update esperam o seu clique (ADR 0007).
- A busca automática usa a mesma fila do Sync, porque buscas paralelas no mesmo repo falham.
- O texto fica no canto direito da status bar, como no desenho da tela inteira.
- A extensão usa o token do ambiente, e falha de acesso vira `no access` sem interromper o resto (ADR 0008).

## Testing Decisions

- **O agendador (núcleo):** recebe um port de relógio e a fila do Sync, e decide quando começa um ciclo. Testado com relógio imitado e uma fila imitada, sem esperar tempo de verdade.
- **O texto do item e a última busca (núcleo):** funções puras, testadas por tabela, inclusive o caso em que nenhum repo conta.
- **A leitura da última busca (adaptador):** contra o sandbox, com os remotos locais: `never`, `fetched`, a hora que muda depois de uma busca num worktree, `failed` e `unreadable`.
- **O item da status bar (camada fina):** testado com a imitação do `vscode` e o relógio imitado: lado, cor, texto em cada estado, tooltip, comando do clique, a barra de progresso que só aparece com o clique, e a hora guardada no `workspaceState` da imitação.
- **Um ciclo de verdade (camada fina, com os adaptadores e o sandbox):** conferindo que só a Reference e as contas mudam.
- **Simulador:** o cenário `status-bar-fetched`, nas duas imagens de tema. É apoio a quem revisa.
- **Não se testa:** 15 minutos de relógio de verdade, e a barra de progresso nativa.
- **Só o dono testa à mão:** deixar o Codespace aberto por uma hora e conferir que os ciclos rodam, que o token aguenta e que nenhuma sessão do Claude foi atrapalhada. O roteiro está em `docs/validation/10-background-refresh.md` e a pendência em `docs/reference/manual-checks.md`.

## Decisões do planejamento

O planejamento (SOF-98) respondeu os quatro itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em três cartões em 2026-12-02: 13 respostas no primeiro, 5 no segundo e 4 no terceiro. Todas seguiram a recomendação, menos uma: quando nenhum repo alcança o remoto, o item mostra a hora da última busca que deu certo, e não `not fetched yet`.

1. **Texto com menos de um minuto e com uma hora ou mais:** `fetched just now` e `fetched {h} h ago`, arredondado para baixo e sem dias. Uma hora no futuro dá `fetched just now`.
2. **A primeira busca depois de abrir a janela:** a regra é uma só, "começa um ciclo quando a última busca tem 15 minutos ou mais". Ao abrir com uma busca velha, o ciclo começa logo.
3. **De onde vem a hora:** do próprio repo, do `FETCH_HEAD`, que o git regrava a cada busca. A busca feita no terminal, ou pelo Git do VS Code, também conta, e reabrir a janela não volta para `not fetched yet`.
4. **Intervalo:** fixo em 15 minutos, sem configuração.
5. **Vários repos em horas diferentes:** vale a mais antiga, para o texto e para a contagem.
6. **Repo `no access`:** fica fora da hora.
7. **Qual Sync recomeça a contagem:** só o "Sync all repos". Um "Sync this Story" ou "Sync this repo" deixa os outros repos com a hora antiga.
8. **A barra de progresso:** a busca automática não mostra a barra nas views; só o item da status bar gira.
9. **Tooltip:** `Sync all repos` em repouso, nenhum durante `Syncing`.
10. **Sem repo para buscar:** o item some.
11. **Janela sem foco ou minimizada:** a busca roda do mesmo jeito.
12. **Onde testar:** núcleo, adaptador contra o sandbox (com o teste extra de que a hora lida muda depois de uma busca) e camada fina. O teste dentro do VS Code de verdade não entra.
13. **Quando escrever:** a spec saiu primeiro e os tickets só quando a feature 09 terminou.
14. **Quais repos o ciclo busca:** os mesmos do "Sync all repos", inclusive o repo com worktree que não está na lista de Reference, buscado pelo worktree.
15. **Nenhum repo alcança o remoto:** o item mostra a hora da última busca que deu certo e a extensão tenta de novo 15 minutos depois do fim da rodada que falhou, sem aviso.
16. **O ciclo que vence durante um Sync que você pediu:** espera esse Sync acabar, relê a hora de cada repo e aplica a regra.
17. **Um clique em Sync durante a busca automática:** a barra de progresso aparece nas views a partir do clique, até a rodada acabar.
18. **Quando todos passam a falhar:** o item continua na hora que já mostrava e segue andando a partir dela, sem voltar para trás.
19. **Reabrir a janela:** essa hora sobrevive. A extensão a guarda no `workspaceState`. Só a hora; o `no access` continua só na memória, como a feature 09 decidiu.
20. **Onde se testam esses dois casos:** só no código, no núcleo e na camada fina, com o relógio e o VS Code imitados. Não entram no sandbox nem no roteiro do dono.

Consequências diretas das respostas:

- A hora é a data do `FETCH_HEAD` não vazio mais recente entre a pasta compartilhada do clone e as dos worktrees dele. Uma busca no terminal dentro de um worktree também conta, e o autofetch do Git do VS Code também.
- Uma busca que falha regrava o `FETCH_HEAD` vazio. Por isso um `FETCH_HEAD` vazio deixa o repo fora da hora, como o `no access`, mesmo depois de reabrir a janela, e a hora da última busca que deu certo precisa ser guardada pela extensão. Uma busca que esbarra na trava de outra busca deixa o `FETCH_HEAD` com conteúdo, e o repo não sai da hora por isso.
- A leitura que falha (`unreadable`) deixa o repo fora da hora, sem aviso na tela; o canal de saída `Ticketree` recebe `{caminho do repo}: {primeira linha do erro}` a cada leitura enquanto a falha durar.
- Só o relógio pede com a fila vazia, e por isso uma rodada que começou por um clique já tem a barra; só a rodada do relógio precisa saber se um clique entrou nela.
- Quando nenhum repo conta, a tentativa seguinte vem 15 minutos depois do fim da rodada que falhou; sem isso a regra única dispararia um ciclo atrás do outro com a hora mostrada já velha.
- Os 15 minutos contam a partir da busca mais antiga do "Sync all repos", não do fim dele; com o relógio imitado as duas coincidem.
- "Sem nenhum repo para buscar" quer dizer que o "Sync all repos" não buscaria nada: lista sem clone confirmado e nenhum worktree.
- Os textos de tela entraram no `DESIGN.md` (C2 "Carregando" e C8), os comandos e as armadilhas do `FETCH_HEAD` em `docs/reference/git-commands.md`, o `workspaceState` em `docs/reference/vscode-api.md` e os termos no `GLOSSARY.md`: Última busca, Item Busca, Busca automática e Relógio.

## Mudanças da correção da feature 10

Os achados da revisão da feature 10 viraram a feature de correções SOF-162, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-162 e SOF-169 a SOF-172. O dono decidiu em 2026-12-04, num cartão, com 10 respostas, todas na recomendação. Estão aqui as decisões que mudam o que a feature faz, com a numeração da spec; as outras (5, 8, 9 e 10) são de documento, de lugar de código, de teste e de andamento.

1. **Um repo que continua "nunca buscado" depois de uma busca automática:** a seguinte espera 15 minutos depois do fim da rodada. Só depois de uma busca automática, mesmo que um clique tenha entrado nela; depois de um Sync clicado, a busca automática vem na hora, como antes. Com o git 2.47.3, uma busca num repo com a pasta `.git` somente leitura falha e o repo vira `no access`, então o caso não leva a busca sem fim: a espera é um seguro (`docs/reference/git-commands.md`).
2. **A hora guardada quando o item mostra `not fetched yet` por um repo nunca buscado:** é apagada, na memória e no `workspaceState`. O item fica em `not fetched yet` até uma busca dar certo, também depois de reabrir a janela. Como a gravação, o apagar só acontece fora de uma rodada, porque a leitura no meio de uma rodada pode dizer o que o item nunca mostrou.
3. **"Sync this Story" numa Story sem repo (`ACME-300`), durante a busca automática ou fora dela:** continua sem barra, porque nada foi buscado. A exceção está escrita no C2 do `DESIGN.md`.
4. **O armazenamento interno do VS Code:** é o quarto lugar onde a extensão grava (ADR 0009, que substitui o item 4 do ADR 0006). Só para o que a extensão calcula, ou um segredo; nunca para algo que o usuário edita. Hoje só a hora da última busca vai nele.
6. **O fim de uma rodada:** o item continua em `Syncing {n} of {n}` até a primeira leitura da hora feita depois do fim da rodada, e então mostra o texto dela (`fetched just now`). Uma leitura que outra mais nova ultrapassou não conta. Se a leitura falha, o item sai do `Syncing` com o texto de antes da rodada e a leitura do minuto seguinte corrige. A regra mora no núcleo, e a camada fina só repassa.
7. **Uma rodada antes da primeira leitura da hora:** aparece no item como `Syncing {i} of {n}`, como qualquer outra. Um Sync pedido logo ao abrir a janela não fica mais sem o item.

Também mudaram, sem decisão nova: o aviso de que a lista de repos mudou, no meio de uma rodada, não faz releitura da hora (o fim da rodada relê), e a regra é do núcleo; e os roteiros de validação da 09 e da 10 foram corrigidos (`docs/validation/09-sync.md` conta com a busca que a janela faz ao abrir; o passo 19 do da 10 confere o fim do ciclo, no Codespace).

## Correções da rodada de 2026-12 (SOF-196)

O achado da revisão da feature 10 (SOF-93) virou uma parte da feature de correções SOF-196, que não tem documento próprio: o que ela mudou fica aqui. O dono decidiu em 2026-12-08, no grill da SOF-204. Esta rodada não tem roteiro de validação: o de `docs/validation/10-background-refresh.md` continua como está. Nada muda na tela.

1. **A regra da virada do minuto do item Busca mora num lugar só** (SOF-130, SOF-229, PR #94). Havia uma constante do minuto em cada um de dois módulos. Agora há uma só, `MINUTE_MS`, em `src/core/fetch-item.ts`, e a função que diz quanto falta para o texto do item poder mudar (`untilFetchTextChanges`) fica nesse módulo, ao lado da que faz o texto; a vigia da hora da última busca (`src/core/last-fetch-watch.ts`) a importa. O texto e a releitura nunca viram em minutos diferentes.
2. **O texto do item nunca muda antes do instante em que a vigia relê.** Teste do núcleo, por tabela: para idades de 0 s, 59 s, 4 min 50 s, 59 min 59 s, 90 min e 26 h, o texto no instante da espera menos 1 ms é igual ao de agora, e para as idades abaixo de uma hora o texto no instante da espera é outro. Sem hora lida, ou com uma hora no futuro, a espera é de um minuto.

## Correção da regra de espera (SOF-361)

Um achado da revisão da feature 16 (SOF-358) mudou a regra de espera da busca automática, dentro da feature de correções SOF-361, que não tem documento próprio. Spec e ticket estão nas issues SOF-361 e SOF-369 (PR #162). O dono decidiu em 2026-12-12, no planejamento SOF-362. Nada muda na tela com o git de verdade; esta correção não tem roteiro de validação.

5. **Seguro na busca automática** (decisão 5 da spec da SOF-361): depois de uma rodada que o relógio começou, se a primeira leitura feita depois do fim ainda diz que a busca está vencida (`never`, ou a hora mais antiga com 15 minutos ou mais), o ciclo seguinte espera 15 minutos depois do fim dessa rodada, em vez de começar na hora. Estende a decisão 1 da correção da feature 10 de `never` para qualquer leitura vencida. A espera acaba com a primeira leitura seguinte que não diz "vencido" (uma busca de fora que trouxe a hora para frente), e aí o ciclo vem 15 minutos depois da hora lida. Fica como era: a rodada conta como "do relógio" mesmo que um clique entre nela; depois de uma rodada que um clique começou, e ao ligar a extensão, a hora vencida (ou `never`) começa o ciclo na hora; e o caso "nenhum repo conta" tem a sua regra própria. A regra mora no núcleo (`src/core/background-refresh.ts`).

   Motivo: com o git de exemplo, que não grava a hora da busca, e o relógio imitado, um teste que passava do minuto 15 travava a suíte em silêncio, porque cada rodada terminava com a busca ainda atrasada e outra começava no mesmo instante. O dono escolheu o seguro no núcleo, no lugar de fazer o git de exemplo gravar a hora, porque resolve todo teste e protege o produto de um git que não registra a busca. O git de exemplo e os ports dos testes não mudaram; os comentários de `sim/ports` que justificavam o `fetchedAt` e o `recordingFetches` pela busca sem fim passaram a dizer o motivo que sobra (o teste ver só o que montou).

## Em aberto

Os quatro itens do grill foram respondidos (ver "Decisões do planejamento"). Sobram só as conferências que dependem do VS Code de verdade e do dono, em `docs/validation/10-background-refresh.md` e `docs/reference/manual-checks.md`: os ciclos rodando sozinhos por uma hora num Codespace, o token do ambiente aguentando, e nenhuma sessão do Claude Code atrapalhada.

## Fora do escopo

- O estado de PR e de CI a cada 5 minutos (`16-pr-status`).
- O recálculo do estado local quando um arquivo muda (`04-worktree-status`).
- Aviso do sistema ou no celular.
- Qualquer mudança em worktree.
- Configurar ou desligar o intervalo.
- Uma unidade de dias no texto.
- Gravar o `no access` entre janelas (continua como a feature 09 decidiu).
- Pular, no ciclo, um repo que um Sync parcial acabou de buscar: o ciclo é sempre o alcance `all`.

## Depende de

- `09-sync`: a fila, a busca, o avanço da Reference e o `no access`.
- `03-reference`: a lista de repos de Reference.
- `04-worktree-status`: o recálculo dos indicadores.
