# 10: Background refresh

## O que é

Sem você pedir, a extensão busca as novidades dos repos a cada 15 minutos e mostra, no canto da status bar, há quanto tempo foi a última busca. Os atrasos da árvore ficam atuais sozinhos, e um olhar diz se dá para confiar neles.

## Como deve ser

- A cada 15 minutos começa um ciclo: uma busca em cada repo de Reference, um por vez, pela mesma fila do Sync.
- Depois de cada repo acontece o mesmo que no Sync: a Reference avança se estiver limpa e na default, e os worktrees daquele repo são recalculados.
- O ciclo só muda o que ninguém edita. Nunca faz Pull nem Update, e nunca troca o commit de um worktree.
- Os 15 minutos contam a partir do fim da última busca completa, manual ou automática.
- Uma falha num repo não interrompe o ciclo e não gera aviso. O repo fica `no access`, como no Sync, e é tentado de novo no ciclo seguinte.
- O item Busca (C8) fica no lado direito da status bar, sem cor. Em repouso mostra `fetched {n} min ago`. Se nunca houve busca, mostra `not fetched yet`. Durante um ciclo, mostra `$(sync~spin) Syncing {i} of {n}`.
- O texto de repouso é atualizado a cada minuto.
- O clique no item roda o Sync de todos os repos.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Com o relógio imitado, nenhuma busca acontece antes de 15 minutos. Aos 15 minutos começa um ciclo que busca cada um dos 6 repos do sandbox uma vez, um por vez. (teste do núcleo)
- [ ] Sem nada no meio, o segundo ciclo começa 15 minutos depois do fim do primeiro. (teste do núcleo)
- [ ] Um Sync manual de todos os repos terminado no minuto 10 adia o ciclo seguinte para o minuto 25. (teste do núcleo)
- [ ] Com um Sync manual em andamento, o ciclo automático não inicia uma segunda busca: em nenhum momento há duas rodando. (teste do núcleo)
- [ ] Antes de qualquer busca, o item Busca tem o texto `not fetched yet`. Quatro minutos depois do fim de uma busca, tem `fetched 4 min ago`. (teste da camada fina, com o relógio imitado)
- [ ] O texto passa de `fetched 4 min ago` para `fetched 5 min ago` um minuto depois, sem nenhum evento além do relógio. (teste da camada fina)
- [ ] Durante um ciclo de 6 repos, o item mostra de `$(sync~spin) Syncing 1 of 6` a `$(sync~spin) Syncing 6 of 6`. (teste da camada fina)
- [ ] O item fica do lado direito, não tem cor, e o clique dele executa o Sync de todos os repos. (teste da camada fina)
- [ ] Depois que o teste acrescenta um commit à `main` do remoto de `billing-api` e um ciclo roda, a descrição de `ACME-101` passa de `↓3 ●2` para `↓4 ●2`, e os dois arquivos staged dela continuam iguais. (teste do adaptador, com o sandbox)
- [ ] Depois de um ciclo, a branch de `ACME-202` está no mesmo commit de antes e a descrição dela continua `⇣4 from remote`. (teste do adaptador, com o sandbox)
- [ ] A falha em `legacy-reports` não impede a busca dos outros 5 repos e não mostra nenhum aviso. (teste da camada fina, com o sandbox)
- [ ] O simulador tem o cenário `status-bar-fetched`, e `pnpm shot` grava as duas imagens dele, com `fetched 4 min ago` no canto direito. (captura do simulador)

## Decisões já tomadas

- Busca a cada 15 minutos, um repo por vez. É o que o desenho fixou em "o que roda sozinho".
- O critério é um só: em segundo plano, a extensão só muda o que ninguém edita. Pull e Update esperam o seu clique (ADR 0007).
- A busca automática usa a mesma fila do Sync, porque buscas paralelas no mesmo repo falham.
- O texto fica no canto direito da status bar, como no desenho da tela inteira.
- A extensão usa o token do ambiente, e falha de acesso vira `no access` sem interromper o resto (ADR 0008).

## Testing Decisions

- **O agendador (núcleo):** recebe um port de relógio e a fila do Sync, e decide quando começa um ciclo. Testado com relógio imitado, sem esperar tempo de verdade.
- **Tempo para texto (núcleo):** função pura que recebe a hora da última busca e a hora atual e devolve o texto do item. Testada por tabela.
- **O item da status bar (camada fina):** testado com a imitação do `vscode`: lado, texto em cada estado e o comando do clique.
- **Um ciclo de verdade (adaptador):** um teste contra o sandbox, com os remotos locais, conferindo que só a Reference e as contas mudam.
- **Não se testa:** 15 minutos de relógio de verdade.
- **Só o dono testa à mão:** deixar o Codespace aberto por uma hora e conferir que os ciclos rodam, que o token aguenta e que nenhuma sessão do Claude foi atrapalhada.

## Em aberto (para o grill)

1. **Texto com menos de um minuto e com uma hora ou mais.** O `DESIGN.md` só traz `fetched {n} min ago`. Recomendação: `fetched just now` e `fetched {h} h ago`.
2. **Quando acontece a primeira busca depois de abrir a janela?** Recomendação: a regra é uma só, "começa um ciclo quando a última busca tem 15 minutos ou mais". Ao abrir com uma busca velha, o ciclo começa logo.
3. **De onde vem a hora da última busca?** Recomendação: do próprio repo, que guarda a hora da última busca. Assim a busca feita no terminal também conta, e reabrir a janela não volta para `not fetched yet`.
4. **Dá para desligar ou mudar o intervalo?** A conversa fixou 15 minutos. Recomendação: fixo na primeira versão.

## Fora do escopo

- O estado de PR e de CI a cada 5 minutos (`pr-status.md`).
- O recálculo do estado local quando um arquivo muda (`04-worktree-status`).
- Aviso do sistema ou no celular.
- Qualquer mudança em worktree.

## Depende de

- `09-sync`: a fila, a busca, o avanço da Reference e o `no access`.
- `03-reference`: a lista de repos de Reference.
- `04-worktree-status`: o recálculo dos indicadores.
