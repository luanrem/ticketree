# 32: Search filter

## O que é

Com worktrees, o mesmo arquivo existe na Reference e em cada Sub-task que usa aquele repo, e a busca do editor devolve todas as cópias. Com o filtro ligado numa Story, a busca passa a olhar só para aquela Story e para a Reference. É opcional, vem desligado, e você liga e desliga pelo menu da Story.

## Como deve ser

- O menu "More…" da linha `story` tem o item que liga o filtro para aquela Story. Com o filtro ligado nela, o item passa a ser o que desliga.
- Ligado, a busca do editor deixa de devolver arquivos das outras Stories e das pastas de "Other folders". A Story escolhida, com notas, planos e worktrees, e os repos de Reference continuam na busca.
- Só uma Story tem o filtro por vez. Ligar em outra troca.
- O filtro vale por gravar exclusões de busca nas configurações do workspace, que é um dos lugares em que a extensão grava (ADR 0009).
- A extensão só remove o que ela mesma gravou. Exclusão que o usuário já tinha fica como está, ligando ou desligando.
- Enquanto o filtro está ligado, o cabeçalho da view `Stories` diz em qual Story, para ninguém esquecer que a busca está restrita. O lugar é a recomendação do item 2 de "Em aberto".
- Uma Story ou pasta que aparece depois, com o filtro ligado, entra nas exclusões sozinha.
- Se a Story do filtro deixa de existir, o filtro se desliga e as exclusões saem.
- Ao ativar, a extensão confere as exclusões contra o que está gravado na state folder e conserta a diferença. Assim nada fica preso se a extensão parou no meio.
- O filtro não esconde nada no Explorer e não muda o que as sessões enxergam.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Com o filtro desligado, o menu "More…" da Story 100 tem o item `Search only in this Story`. (teste da camada fina)
- [ ] Sem nunca ter ligado o filtro, a extensão não grava nenhuma exclusão de busca nas configurações do workspace. (teste da camada fina)
- [ ] Ligado na Story 100 com os dados de exemplo, as exclusões gravadas são exatamente cinco: as pastas de `ACME-200` e `ACME-300` e as três de "Other folders". (teste do núcleo)
- [ ] Nenhuma exclusão cita a pasta de `ACME-100`, a state folder, nem nenhum dos seis repos de Reference. (teste do núcleo)
- [ ] Com o filtro ligado na Story 100, o item do menu dela passa a `Stop filtering search`, e o das Stories 200 e 300 continua `Search only in this Story`. (teste da camada fina)
- [ ] Com o filtro ligado na Story 100, a descrição do cabeçalho da view `Stories` é `search: 100`; desligado, é vazia. (teste da camada fina)
- [ ] Ligar na Story 200 com o filtro já ligado na 100 deixa exatamente cinco exclusões: `ACME-100`, `ACME-300` e as três de "Other folders". (teste do núcleo)
- [ ] Uma exclusão `**/dist` que já estava nas configurações continua lá depois de ligar e depois de desligar. (teste da camada fina)
- [ ] Desligar remove as cinco exclusões e mais nenhuma. (teste da camada fina)
- [ ] Com o filtro ligado na Story 100, quando a pasta de uma Story 400 aparece e o vigia avisa, as exclusões passam a ser seis. (teste da camada fina, com o vigia imitado)
- [ ] Quando a pasta de `ACME-100` deixa de existir com o filtro ligado nela, as exclusões gravadas pela extensão saem todas e a descrição do cabeçalho fica vazia. (teste da camada fina)
- [ ] Com a state folder dizendo "filtro na 100" e as configurações sem as exclusões, ativar a extensão grava as cinco de novo. (teste da camada fina)
- [ ] Com a state folder dizendo "sem filtro" e as configurações com exclusões gravadas pela extensão, ativar as remove. (teste da camada fina)
- [ ] O simulador tem o cenário `search-filter-on`, com `search: 100` no cabeçalho de `Stories`. (captura do simulador)

## Decisões já tomadas

- O filtro é opcional e vem desligado. O usuário pediu o filtro, mas achou estranho um modo de foco ligado por padrão.
- Fica no menu da Story, junto de "Update…" e "Close Story", como no desenho.
- A Reference continua na busca. Ela existe para ler e buscar (ADR 0001).
- A extensão grava só em quatro lugares; as configurações do workspace são um deles (ADR 0009).
- Não há API para filtrar o Explorer nem a busca. O único caminho é gravar exclusões, e elas ficam persistidas mesmo se a extensão parar: por isso a conferência ao ativar.
- Abas não são fechadas nem reabertas por Story. Ficou fora da primeira versão.

## Testing Decisions

- **Quais exclusões (núcleo):** função pura que recebe o modelo da Stories folder e a Story do filtro e devolve a lista. Testada com os dados de exemplo e com casos de borda.
- **Juntar com o que o usuário já tinha (núcleo):** função pura que aplica e retira as exclusões da extensão sem tocar nas outras. Testada por tabela.
- **Gravar, trocar, desligar e conferir ao ativar (camada fina):** testados com a imitação do `vscode`, que guarda as configurações em memória.
- **Não se testa:** o efeito das exclusões na busca do VS Code. A imitação não tem busca.
- **Só o dono testa à mão:** ligar o filtro no VS Code de verdade e buscar um nome de arquivo que existe na Reference e em dois worktrees, na busca de texto e na de arquivo por nome.

## Em aberto (para o grill)

1. **Fato a verificar: as exclusões de busca do workspace valem para a busca de texto e para a busca de arquivo por nome?** Ninguém confirmou. Se valem para as duas, a feature fica como está. Se só para a busca de texto, o texto do item deixa isso claro. Se para nenhuma, a única saída conhecida é esconder as pastas também do Explorer, e aí a recomendação é não fazer a feature.
2. **Onde aparece o aviso de filtro ligado?** O `DESIGN.md` não tem lugar para isso. Recomendação: a descrição do cabeçalho de `Stories`, `search: {shortKey}`, como nos critérios.
3. **Os nomes dos itens de menu.** Recomendação: `Search only in this Story` e `Stop filtering search`.

## Fora do escopo

- Esconder pastas no Explorer.
- Fechar e reabrir abas por Story.
- Filtrar o que as sessões do Claude leem ou buscam.
- Filtrar por Sub-task, ou por mais de uma Story ao mesmo tempo.
- Tirar a Reference da busca.

## Depende de

- `01-stories-tree`: o modelo da Stories folder e a linha `story`.
- `03-reference`: a lista de Reference, que nunca entra nas exclusões.
- O menu "More…" da Story, que nasce com a primeira feature que puser um item nele (`26-update-picker` ou `29-remove-worktree`).
