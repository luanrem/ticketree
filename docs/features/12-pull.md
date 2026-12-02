# 12: Pull

## O que é

Quando você enviou commits daquela branch de outro lugar, a Sub-task aparece atrás do próprio remoto. O Pull avança a branch até lá, sem merge e sem chance de conflito. É o jeito seguro de alcançar o que você mesmo já enviou.

## Como deve ser

- O botão `repo-pull` "Pull" aparece na linha `subtask` só quando ela tem `⇣`, ou seja, quando está atrás do próprio remoto.
- O Pull só avança por fast-forward. Nunca cria commit de merge e nunca faz rebase.
- Alteração local que não toca nos arquivos que vão mudar continua lá, intacta.
- Se uma alteração local está no caminho, o Pull recusa: nada muda, e um aviso de erro (C11) explica, com o botão `Show output`.
- Se a branch local tem commit que o remoto não tem, o fast-forward é impossível e o Pull recusa do mesmo jeito.
- O Pull não pede confirmação.
- Enquanto roda, a linha mostra o estado Carregando do C3: ícone `loading~spin` e descrição `pulling…`.
- Depois de um Pull que deu certo, o `⇣` some e os indicadores da linha são recalculados.
- O Pull só acontece com o seu clique. Nada em segundo plano faz Pull.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] A linha da Sub-task `ACME-202`, com `⇣4 from remote`, tem o botão `repo-pull` com o tooltip `Pull`. A linha da Sub-task `ACME-101`, sem `⇣`, não tem esse botão. (teste da camada fina)
- [ ] Depois do Pull em `ACME-202`, a branch local está no mesmo commit da branch dela no remoto, e a descrição da linha fica vazia. (teste do adaptador, com o sandbox)
- [ ] Depois desse Pull, o último commit da branch é o último commit do remoto: nenhum commit novo foi criado. (teste do adaptador, com o sandbox)
- [ ] O Pull não abre nenhuma confirmação. (teste da camada fina)
- [ ] Com uma alteração local num arquivo que os 4 commits não tocam, o Pull dá certo, a alteração continua igual e a descrição passa a ser `●1`. (teste do adaptador, com o sandbox)
- [ ] Com uma alteração local num arquivo que os 4 commits tocam, o Pull recusa: a branch fica no mesmo commit, a alteração continua igual, e aparece um aviso de erro com o botão `Show output`. (teste do adaptador, com o sandbox)
- [ ] Com um commit local que o remoto não tem, o Pull recusa: a branch fica no mesmo commit, sem merge e sem rebase, e aparece o aviso de erro. (teste do adaptador, com o sandbox)
- [ ] Enquanto o Pull roda, a linha tem o ícone `loading~spin` e a descrição `pulling…`. Ao terminar, volta ao ícone `repo`. (teste da camada fina)
- [ ] Um worktree de repo raso não tem o botão "Pull", porque não tem `⇣`. (teste do núcleo)
- [ ] O simulador tem o cenário `pull-available`, e `pnpm shot` grava as duas imagens dele, com o botão visível na linha de `ACME-202`. (captura do simulador)

## Decisões já tomadas

- O Pull é o terceiro verbo, separado do Sync e do Update. Ele entrou depois do grill, que achou uma branch 23 commits atrás do próprio remoto sendo mostrada como atraso da default.
- Só fast-forward. O Pull mexe nos seus arquivos, mas sem merge e sem conflito.
- Só aparece com `⇣`. Acontece quando você enviou commits de outro ambiente.
- Recusa quando há alteração local no caminho. O fluxo do autor deixa trabalho staged, e esse trabalho não pode ser atropelado.
- Não pede confirmação. A lista de ações que pedem (commit, push, Update, Adopt, Remove worktree) não inclui o Pull.
- Só com clique: em segundo plano a extensão só muda o que ninguém edita.
- Nunca rebase e nunca force-push (ADR 0007). O git é chamado por linha de comando (ADR 0008), e os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **Quando o botão vale (núcleo):** função pura sobre o estado do worktree. Testada por tabela.
- **O avanço e as duas recusas (adaptador):** testados contra o sandbox, com `ACME-202`, que nasce 4 commits atrás do próprio remoto. As alterações locais e o commit local de cada caso são criados pelo teste.
- **Botão, estado Carregando e aviso (camada fina):** testados com a imitação do `vscode`.
- **Não se testa:** a rede. O remoto do sandbox é uma pasta local.
- **Só o dono testa à mão:** enviar commits de um Codespace, abrir o outro e conferir que o `⇣` aparece depois do Sync e que o Pull alcança o remoto.

## Em aberto (para o grill)

1. **O Pull busca no remoto antes de avançar?** Recomendação: não. Avança até o ponto da última busca, que é o que o `⇣{n}` da tela mostra. Assim o número que você viu é o que acontece.
2. **Com uma sessão trabalhando naquela Sub-task, o Pull fica disponível?** A conversa só fixou isso para o Update. Recomendação: a mesma regra do Update, desabilitado enquanto houver sessão em `working` ali.
3. **Com a branch divergente, o botão aparece?** Recomendação: aparece e recusa com a explicação, sem oferecer merge nem rebase.
4. **Texto da recusa.** O C11 manda mostrar a primeira linha do erro do git. Recomendação: manter, sem redação própria.

## Fora do escopo

- Trazer a default para a branch (`update.md`).
- Buscar no remoto (`09-sync`).
- Resolver divergência entre a branch local e a do remoto.
- Enviar commits (`push-and-create-pr.md`).

## Depende de

- `04-worktree-status`: o indicador `⇣` e o recálculo.
- `09-sync`: para o `⇣` refletir o remoto de agora.
