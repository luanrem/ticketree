# 0009: A extensão grava em quatro lugares

Substitui o item 4 do ADR 0006. O resto do 0006 continua valendo.

## Contexto

O ADR 0006 diz que a extensão grava em três lugares e mais nenhum: a state folder, as configurações do workspace e o hook de sessão. A feature 10 precisou guardar a hora da última busca que contou, para o item Busca mostrá-la quando nenhum repo alcança o remoto e para ela sobreviver a reabrir a janela. Essa hora não existe em arquivo nenhum do usuário nem do repo: o `FETCH_HEAD` de uma busca que falha é vazio. Ela foi para o `workspaceState`, que é um quarto lugar, e o ADR e a regra 20 do `CODING_STANDARDS.md` não o previam. Sem o ADR dizendo isso, o próximo agente ou desfaz uma gravação legítima ou barra outra.

## Decisão

A extensão grava em quatro lugares e mais nenhum:

1. a state folder, dentro da Stories folder;
2. as configurações do VS Code do workspace;
3. o hook de sessão, na configuração do usuário do Claude Code;
4. o armazenamento interno que o VS Code dá à extensão: o de dados (`workspaceState` e `globalState`) e o de segredos (`secrets`).

O quarto guarda só o que a extensão mesma calcula, ou um segredo. Nunca algo que o usuário edita: o que o usuário edita fica num arquivo que ele vê (o primeiro e o segundo lugar). Hoje só a hora da última busca vai nele, no `workspaceState`.

## Por quê

- O `workspaceState` é por workspace, não aparece em arquivo nenhum e o VS Code o apaga junto com o workspace: serve ao que é só da extensão e que não vale um arquivo na Stories folder.
- O `secrets` é o lugar que o ADR 0008 já aponta para o dia em que a extensão precisar guardar um segredo.
- Deixar de fora o que o usuário edita mantém uma fonte só para cada informação (ADR 0006): nada que ele muda à mão fica escondido num armazenamento que ele não abre.

## Consequências

- Quem acrescentar uma chave no armazenamento interno confere antes se ela é calculada pela extensão. Se o usuário pode editá-la, ela vai para a state folder ou para as configurações.
- Perder o armazenamento interno não perde trabalho: a extensão volta a calcular o que guardava. No caso da hora da última busca, perdê-la só pesa quando nenhum repo alcança o remoto: se algum repo conta, a hora vem do `FETCH_HEAD` e o item mostra `fetched {n} min ago` sem precisar do que estava guardado. Quando nenhum repo conta, o item mostra `not fetched yet` até uma busca dar certo.
- A regra 20 do `CODING_STANDARDS.md` fala em quatro lugares e cita este ADR. O arquivo do ADR 0006 não muda, como manda o índice.
