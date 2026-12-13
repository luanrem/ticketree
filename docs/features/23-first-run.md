# 23: First run

## O que é

Na primeira vez que o Ticketree abre num workspace, ele se arruma com duas perguntas: onde ficam as Stories, se não achar sozinho, e quais repos são Reference. No fim diz o que encontrou e se o CLI do Claude está instalado. Depois disso não pergunta mais.

## Como deve ser

- O primeiro uso roda uma vez por workspace. A extensão lembra que já rodou.
- Stories folder: se a pasta com o nome configurado existe no workspace root, a extensão usa e não pergunta. Se não existe, um aviso (C11) oferece escolher a pasta.
- Lista de Reference: se a lista está vazia, a extensão sugere os repos que estão no primeiro nível do workspace root, num seletor de várias escolhas (C12).
- A sugestão traz só pastas que são clones de git. A Stories folder e as pastas comuns ficam de fora.
- A lista é explícita: só o que o usuário confirmar vira Reference. Repo fora da lista não ganha cadeado, não é avançado e não aparece na view `Reference`.
- Nada é travado nem alterado antes de o usuário confirmar a lista. Cancelar deixa a lista vazia, e a view `Reference` mostra o texto de view vazia (C10).
- O CLI do Claude: a extensão confere se ele está disponível. O resultado entra no aviso final.
- No fim, um aviso (C11) resume: quantas Stories, quantos repos de Reference e, se for o caso, que o CLI não foi achado.
- Tudo o que o primeiro uso grava vai para as configurações do workspace.
- Um comando na paleta roda o primeiro uso de novo, a qualquer momento.
- O primeiro uso não instala o hook de sessão. O consentimento do hook é de `session-state.md`.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] No sandbox, onde a pasta `z-tickets` existe, o primeiro uso não pergunta pela Stories folder e não altera `ticketree.storiesFolder`. (teste da camada fina)
- [ ] Num workspace sem a pasta configurada, aparece o aviso `No Stories folder found in this workspace.` com o botão `Choose folder…`. (teste da camada fina)
- [ ] Escolhida uma pasta `work-items` dentro do workspace root, `ticketree.storiesFolder` passa a valer `work-items` nas configurações do workspace, e a view `Stories` lê dela. (teste da camada fina)
- [ ] Com a lista de Reference vazia, o seletor tem o título `Choose Reference repos`, o texto de ajuda `Checked repos get a lock and follow their default branch`, e exatamente seis itens em ordem alfabética: `admin-tools`, `billing-api`, `docs-site`, `legacy-reports`, `shared-types`, `web-app`. (teste da camada fina, com o sandbox)
- [ ] `z-tickets` não está na sugestão, nem uma pasta comum criada pelo teste no workspace root, nem um worktree que está dentro da Stories folder. (teste do núcleo)
- [ ] Confirmado com `legacy-reports` desmarcado, a lista de Reference nas configurações do workspace tem os outros cinco, em ordem alfabética. (teste da camada fina)
- [ ] Antes da confirmação, nenhuma configuração de somente leitura e nenhum padrão de rótulo de aba de Reference foi gravado. (teste da camada fina)
- [ ] Cancelado o seletor, a lista continua vazia e a view `Reference` mostra `No Reference repos configured.` (teste da camada fina)
- [ ] Com a lista de Reference já preenchida, o seletor não aparece. (teste da camada fina)
- [ ] Com o CLI disponível, o aviso final é `Ticketree is ready: 3 Stories, 5 Reference repos.` (teste da camada fina, com o port de procura do CLI imitado)
- [ ] Sem o CLI, o aviso final é `Ticketree is ready: 3 Stories, 5 Reference repos. Claude CLI not found: sessions need it.` (teste da camada fina, com o port imitado)
- [ ] Numa segunda ativação no mesmo workspace, nenhuma pergunta e nenhum aviso do primeiro uso aparecem. (teste da camada fina)
- [ ] O comando `Ticketree: Run setup again` refaz as perguntas mesmo depois de o primeiro uso ter rodado. (teste da camada fina)
- [ ] O primeiro uso não grava nada fora das configurações do workspace e da memória do workspace: nenhum arquivo novo na Stories folder, na pasta do usuário ou nos repos. (teste do adaptador, com o sandbox)
- [ ] O simulador tem o cenário `first-run-reference-pick`, com o seletor de repos aberto. (captura do simulador)

## Decisões já tomadas

- A lista de Reference é explícita. No ambiente do autor há um repo no workspace root que não é do time, e travá-lo quebraria uma skill.
- A Stories folder e a lista de Reference são configuração, porque são convenção de quem usa (ver `docs/reference/settings.md`).
- A extensão diz se o CLI existe. No ambiente do autor ele não estava instalado, e sem ele não há sessão.
- As sessões são o CLI em terminais; a extensão não instala o CLI (ADR 0004).
- O que o primeiro uso grava vai para as configurações do workspace, um dos lugares permitidos (ADR 0009).
- O hook de sessão só é instalado com consentimento, e esse pedido não é daqui (ADR 0005).
- O workspace root é a pasta aberta no VS Code, onde os repos ficam lado a lado (ADR 0001).

## Testing Decisions

- **Sugestão de repos (núcleo):** função que recebe um port de sistema de arquivos e devolve os clones do primeiro nível. Testada em memória e contra o sandbox.
- **Texto do aviso final (núcleo):** função pura sobre as contagens e a presença do CLI, testada por tabela.
- **Procura do CLI:** é um port. Os testes usam o port imitado, nos dois resultados; o adaptador de verdade é exercitado só com um nome de comando que o teste sabe que existe e outro que não existe.
- **Perguntas, gravação e "só uma vez" (camada fina):** testadas com a imitação do `vscode`, respostas roteirizadas e configurações em memória.
- **Não se testa:** o seletor de pasta do sistema operacional.
- **Só o dono testa à mão:** abrir a extensão pela primeira vez no Codespace dele, conferir a sugestão contra os repos reais e desmarcar o repo que não é do time.

## Em aberto (para o grill)

1. **A sugestão de Reference vem toda marcada ou toda desmarcada?** Recomendação: toda marcada. O caso comum é quase todos os repos serem Reference, e desmarcar um é mais rápido que marcar treze.
2. **Sem a Stories folder, a extensão oferece criar?** A conversa disse achar ou perguntar. Recomendação: dois botões no aviso, `Create z-tickets` e `Choose folder…`, porque num workspace novo a pasta ainda não existe.
3. **Depende do item 2 de "Em aberto" da feature 01**, o valor padrão de `ticketree.storiesFolder`. Os critérios daqui usam `z-tickets`.
4. **O botão da view `Reference` vazia.** O `DESIGN.md` põe `Open settings`. Recomendação: com esta feature, trocar por `Choose repos…`, que abre o mesmo seletor.
5. **O "Add a Story…" já cria a pasta das Stories (feature 18).** Sem a pasta, o botão `+` do título da view `Stories` cria `z-tickets` junto com a pasta da Story. E o dono decidiu, na 18, que a view `Stories` vazia continua só com o texto, sem botão no meio, até esta feature decidir o que ela oferece. O item 2 acima precisa levar isso em conta.

## Fora do escopo

- Instalar o CLI do Claude ou dizer como.
- Pedir o consentimento do hook de sessão.
- Conferir se o token do ambiente alcança cada repo: isso aparece como `no access` depois do primeiro Sync.
- Clonar repos ou criar Stories.
- Workspace com mais de uma pasta raiz.

## Depende de

- `01-stories-tree`: a Stories folder e a contagem de Stories.
- `03-reference`: a lista de Reference e a view `Reference`.
