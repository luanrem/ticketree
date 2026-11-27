# Session resume

## O que é

Uma sessão que acabou não some. Se você fechou a aba, recarregou a janela ou o ambiente dormiu, ela continua na árvore como `ended`, com um botão que reabre a mesma conversa na mesma pasta. Você também pode dar um nome a cada sessão, para não depender de `1` e `2`.

## Como deve ser

- A lista de sessões de cada Story fica guardada na state folder: a pasta em que nasceu, o nome e o identificador da conversa.
- Ao ativar, a extensão mostra como `ended` toda sessão guardada que não tem terminal aberto. Isso cobre a aba fechada, a janela recarregada e o ambiente que dormiu.
- A linha `ended` segue o C6 do `DESIGN.md` e tem o botão `debug-restart` "Resume".
- "Resume" abre um terminal C9 na coluna do Claude, na mesma pasta e com o mesmo nome, e pede ao CLI que retome aquela conversa em vez de começar outra (ver `docs/reference/claude-code.md`). O contexto da sessão é regravado antes.
- Se a pasta da sessão não existe mais, "Resume" não abre terminal e mostra um aviso de erro C11.
- O menu de contexto de uma linha `session` tem `Rename session…`, que abre um campo C12 com o nome atual. O nome novo vale para a linha na hora, fica guardado e é o nome da aba na próxima vez que o terminal for criado.
- Nome vazio é recusado. Dois nomes iguais na mesma pasta são aceitos: quem distingue as sessões é o identificador.
- O nome de uma sessão nova começa como um número. Ele só muda quando o usuário renomeia.
- A descrição do grupo `sessions` conta as linhas que estão dentro dele, as `ended` também.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Uma sessão `ended` tem o ícone `circle-slash` na cor `disabledForeground`, a descrição `ended` e o botão `debug-restart` de tooltip `Resume`. (teste da camada fina)
- [ ] Depois de abrir as sessões `101 · 1` e `100 · 1` e ativar a extensão de novo, sem nenhum terminal, as duas aparecem na Story 100 como `ended`, com os mesmos nomes. (teste do adaptador, com o sandbox)
- [ ] Com uma sessão `ended` e uma aberta, a descrição de `sessions` é `(2)`. (teste do núcleo)
- [ ] "Resume" em `101 · 1` cria um terminal de nome `101 · 1` na pasta da Sub-task `ACME-101`, na coluna do Claude, e a linha de comando enviada pede a retomada da conversa pelo identificador guardado. (teste da camada fina)
- [ ] A linha de comando de uma sessão nova não pede retomada, e a de "Resume" não cria identificador novo. (teste do núcleo)
- [ ] Depois de "Resume", a linha deixa de estar `ended`. (teste da camada fina)
- [ ] Acionar "Resume" duas vezes seguidas cria um terminal só; a segunda vez mostra o que já existe. (teste da camada fina)
- [ ] "Resume" regrava o arquivo de contexto da sessão antes de enviar o comando. (teste da camada fina)
- [ ] "Resume" numa sessão cuja pasta foi removida não cria terminal e mostra o erro `Cannot resume: the session folder no longer exists.` (teste da camada fina)
- [ ] `Rename session…` na sessão `101 · 1` com o nome `review` muda o rótulo da linha para `101 · review`. Numa sessão de Story, de `1` para `grill`, o rótulo vira `grill`. (teste da camada fina, com o campo imitado)
- [ ] O nome novo sobrevive a uma nova ativação, e o terminal criado por "Resume" depois disso se chama `101 · review`. (teste do adaptador, com o sandbox)
- [ ] Um nome vazio ou só de espaços é recusado no campo, com a mensagem `Enter a name.`, e o nome antigo continua. (teste da camada fina)
- [ ] Duas sessões na mesma pasta com o mesmo nome continuam sendo duas linhas, e "Resume" em cada uma retoma a própria conversa. (teste do núcleo)
- [ ] O simulador tem o cenário `session-ended`, e `pnpm shot` grava as duas imagens dele com uma sessão `ended`, com o botão "Resume" visível, ao lado de uma sessão aberta e renomeada. (captura do simulador)

## Decisões já tomadas

- Fechar a aba encerra a sessão, e ela continua na árvore como `ended`, com "Resume". Está no desenho.
- `ended` cobre os dois casos, aba fechada e ambiente que dormiu, porque a extensão não consegue distingui-los e a saída é a mesma.
- O nome da sessão começa como um número e dá para renomear.
- A lista de sessões fica na state folder, um dos três lugares em que a extensão grava (ADR 0006).
- As sessões são o CLI em terminais (ADR 0004); retomar é reabrir o CLI na mesma pasta.

## Testing Decisions

- **Lista de sessões (núcleo):** funções puras para acrescentar, renomear e marcar como encerrada, e para decidir o que é `ended` a partir da lista guardada e dos terminais abertos.
- **Comando de retomada (núcleo):** a mesma montagem de comando de `sessions-open.md`, com a variação de retomar. Testada por comparação dos argumentos.
- **Guardar e reler (adaptador):** testado contra a state folder do sandbox, com duas ativações seguidas.
- **Botão, menu e campo (camada fina):** testados com a imitação do `vscode`.
- **Não se testa:** se o CLI de verdade acha a conversa antiga.
- **Só o dono testa à mão:** deixar o Codespace dormir com duas sessões abertas, acordar, usar "Resume" e conferir que a conversa volta de onde parou.

## Em aberto (para o grill)

1. **Como uma sessão `ended` sai da árvore?** Sem saída, a lista só cresce. Recomendação: um item `Forget session` no menu de contexto da linha `ended`, e as sessões de uma Story saem junto quando ela é fechada.
2. **Fato a verificar: a conversa sobrevive ao ambiente dormir.** Se sobreviver, vale o descrito. Se não, "Resume" abre uma conversa nova, na mesma pasta e com o mesmo nome, e um aviso diz que a anterior não foi encontrada.
3. **Fato a verificar: o hook recebe o texto do pedido.** Se receber, o nome de uma sessão que ainda é um número passa a ser a primeira palavra do primeiro pedido, sem a barra (`implement`), e a renomeação manual sempre vence. Se não receber, o nome fica como número até o usuário renomear.
4. **Fato a verificar: renomear a aba de um terminal já aberto.** Se a API deixar, a aba muda junto com a linha. Se não, a aba mantém o nome antigo até o próximo "Resume", como está descrito acima.

## Fora do escopo

- Reabrir sozinha as sessões ao ativar. Retomar é sempre um clique.
- Um histórico de conversas além das sessões guardadas.
- Mover uma sessão de uma pasta para outra.
- Sessões que a extensão não abriu.

## Depende de

- `session-state.md`.
- `session-context.md`.
