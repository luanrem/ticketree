# Session state

## O que é

Cada linha de sessão passa a dizer em que pé o Claude está: trabalhando, esperando você aprovar algo, com a vez devolvida para você, ociosa ou encerrada. Com três sessões abertas, você sabe qual precisa de você sem abrir os terminais um por um.

## Como deve ser

- A extensão instala um hook de sessão, um só, nas configurações do Claude Code no nível do usuário. Instala com o consentimento do usuário, pedido uma vez, numa confirmação C13.
- O hook roda em toda sessão do Claude Code da máquina. Para sessões nascidas fora da Stories folder ele não faz nada.
- A cada evento de uma sessão nascida dentro da Stories folder, o hook grava um registro na state folder: qual sessão, em qual pasta, qual evento e quando. Os eventos e os campos estão em `docs/reference/claude-code.md`.
- O hook nunca atrapalha a sessão: entrada malformada ou erro interno terminam em sucesso, sem bloquear nada.
- A extensão lê os registros e mostra o estado de cada sessão que ela abriu, ligando o registro à sessão pelo identificador que ela mesma deu ao abrir.
- Os estados e como aparecem seguem o C6 do `DESIGN.md`:
  - a sessão nasce `idle`;
  - o usuário fez um pedido: `working`, com a duração desde o pedido a partir de 1 minuto;
  - ela parou esperando aprovação: `needs permission`; quando volta a usar uma ferramenta, `working` de novo;
  - ela devolveu a vez: `your turn`. Uma pergunta em texto e "terminou" são o mesmo evento, e os dois viram `your turn`;
  - o usuário abriu a sessão: `your turn` vira `idle`. Se a aba dela já é a aba ativa e a janela tem foco quando a vez é devolvida, vai direto para `idle`;
  - a sessão terminou ou o terminal fechou: `ended`. A linha continua na árvore.
- As linhas em `needs permission` e `your turn` têm o botão `terminal` "View session".
- Sem o hook instalado, as sessões funcionam e as linhas ficam sem estado, como em `sessions-open.md`.
- O Push com uma sessão `working` na Sub-task é permitido: a confirmação ganha, no detalhe, a linha `1 session is working here.` (C13, decisão 3 do grill da feature 28). Hoje a confirmação do Push não tem essa linha, como a do Commit, porque as sessões ainda não existem na árvore.
- A árvore se atualiza quando um registro novo chega, e a cada minuto enquanto houver sessão `working`.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Com a entrada de devolução da vez de `fixtures/hooks`, de uma sessão nascida na pasta de `ACME-101`, o hook grava um registro na state folder com a sessão, a pasta, o evento e a hora, e termina em sucesso. (teste do adaptador, com o sandbox)
- [ ] Com uma entrada cuja pasta fica fora da Stories folder, o hook não grava nada e termina em sucesso. (teste do núcleo)
- [ ] Com uma entrada que não é um objeto válido, o hook não grava nada e termina em sucesso. (teste do núcleo)
- [ ] A sequência de eventos início, pedido, pedido de permissão, uso de ferramenta, devolução da vez, sessão vista e fim de sessão dá, nessa ordem, os estados `idle`, `working`, `needsPermission`, `working`, `yourTurn`, `idle`, `ended`. (teste do núcleo)
- [ ] `working`: ícone `loading~spin` na cor `charts.blue` e descrição `working`; com o relógio 4 minutos depois do pedido, `working · 4 min`. (teste do núcleo)
- [ ] `needs permission`: ícone `bell-dot` na cor `list.warningForeground`, descrição `needs permission` e o botão `terminal` de tooltip `View session`. (teste da camada fina)
- [ ] `your turn`: ícone `check` na cor `testing.iconPassed`, descrição `your turn` e o mesmo botão. `idle`: ícone `circle-outline` sem cor, descrição `idle`, sem botão. `ended`: ícone `circle-slash` na cor `disabledForeground`, descrição `ended`. (teste da camada fina)
- [ ] Três sessões na mesma pasta de Sub-task, com registros intercalados, mostram cada uma o próprio estado. (teste do núcleo)
- [ ] Uma sessão em `your turn` passa a `idle` quando o terminal dela vira o terminal ativo. Se ela já é o terminal ativo, com a janela em foco, a devolução da vez dá `idle` direto. (teste da camada fina)
- [ ] Fechar o terminal de uma sessão deixa a linha na árvore, em `ended`. (teste da camada fina)
- [ ] Na primeira "New session" sem o hook instalado, aparece a confirmação de título `Install the Ticketree session hook?` e botão principal `Install`. Cancelar não altera as configurações do Claude Code, e a sessão abre do mesmo jeito. (teste da camada fina)
- [ ] `Install` acrescenta o hook do Ticketree às configurações do usuário e mantém intactos os hooks que já estavam lá. Instalar de novo não duplica. (teste do adaptador, numa pasta temporária no lugar das configurações reais)
- [ ] Depois de cancelar, a confirmação não aparece de novo sozinha. O comando `Ticketree: Install session hook` a reabre. (teste da camada fina)
- [ ] Um registro novo na state folder faz a view anunciar mudança sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [ ] O simulador tem o cenário `session-states`, e `pnpm shot` grava as duas imagens dele com cinco sessões, uma em cada estado. (captura do simulador)

## Decisões já tomadas

- O estado vem de um hook único no nível do usuário, que decide pela pasta em que a sessão nasceu. Evita um arquivo de configuração e um diálogo de confiança em cada pasta nova (ADR 0005).
- O hook só é instalado com o OK do usuário, uma vez.
- Os estados são os que os hooks conseguem saber: `working`, `needs permission`, `your turn`, `idle`, `ended`. "Precisa de você" e "terminou" não se distinguem, então viram um estado só.
- `your turn` fica marcado até o usuário abrir a sessão, como o estado "done" do Herdr.
- O estado das sessões fica só na state folder, um dos lugares em que a extensão grava (ADR 0009).
- O Pull segue a regra do Update: com uma sessão em `working` naquela Sub-task, o botão `repo-pull` some e o tooltip da linha ganha `Pull unavailable: a session is working here`, para os arquivos não mudarem debaixo do agente. Foi decidido na feature 12 (SOF-122), e o texto já está no C4 do `DESIGN.md`. A feature 12 não o implementa: entra com as sessões na árvore.

## Testing Decisions

- **O hook (núcleo):** uma função pura de entrada para registro, ou para nada. Testada com os arquivos de `fixtures/hooks` e com entradas quebradas.
- **Eventos para estado (núcleo):** uma função pura que recebe a lista de registros de uma sessão, o que a extensão sabe (terminal aberto, sessão vista) e a hora, e devolve o estado e a duração. Testada por tabela.
- **Instalação (adaptador):** recebe o lugar das configurações como parâmetro. Os testes usam uma pasta temporária com hooks de outra origem já presentes. Nenhum teste toca nas configurações reais de quem roda.
- **Linhas, confirmação e atualização (camada fina):** testadas com a imitação do `vscode`, o vigia e o relógio imitados.
- **Não se testa:** o Claude Code disparando os hooks de verdade.
- **Só o dono testa à mão:** instalar o hook no Codespace, abrir três sessões ao mesmo tempo e conferir que cada linha acompanha a sessão certa, inclusive no pedido de permissão.

## Em aberto (para o grill)

1. **Sessões abertas fora da extensão, numa pasta de Story, aparecem na árvore?** Recomendação: não na primeira versão. O hook grava, a árvore ignora.
2. **Precisa de um comando para remover o hook?** Ele roda em toda sessão da máquina. Recomendação: sim, `Ticketree: Remove session hook`, no mesmo ticket da instalação.
3. **Fato a verificar: o pedido de permissão chega na hora ou só pelo aviso de cerca de 6 segundos.** Se chegar na hora, nada muda. Se só pelo aviso, `needs permission` aparece com esse atraso, e isso é aceito.
4. **Fato a verificar: o hook único com três sessões ao mesmo tempo.** Se os registros se misturarem ou se perderem, o hook passa a gravar um arquivo por sessão.

## Fora do escopo

- A cerca, que usa o mesmo hook (`fence.md`).
- O aviso, o contador do ícone e o resumo na status bar (`session-attention.md`).
- "Resume", renomear e manter as sessões depois de reiniciar (`session-resume.md`).
- Os arquivos que cada sessão editou (`shared-file-marker.md`).
- Ler a tela do terminal para adivinhar o estado.

## Depende de

- `sessions-open.md`.
