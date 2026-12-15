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

- [x] No sandbox, onde a pasta `z-tickets` existe, o primeiro uso não pergunta pela Stories folder e não altera `ticketree.storiesFolder`. (teste da camada fina)
- [x] Num workspace sem a pasta configurada, aparece o aviso `No Stories folder found in this workspace.` com o botão `Choose folder…`. (teste da camada fina)
- [x] Escolhida uma pasta `work-items` dentro do workspace root, `ticketree.storiesFolder` passa a valer `work-items` nas configurações do workspace, e a view `Stories` lê dela. (teste da camada fina)
- [x] Com a lista de Reference vazia, o seletor tem o título `Choose Reference repos`, o texto de ajuda `Checked repos get a lock and follow their default branch`, e exatamente seis itens em ordem alfabética: `admin-tools`, `billing-api`, `docs-site`, `legacy-reports`, `shared-types`, `web-app`. (teste da camada fina, com o sandbox)
- [x] `z-tickets` não está na sugestão, nem uma pasta comum criada pelo teste no workspace root, nem um worktree que está dentro da Stories folder. (teste do núcleo)
- [x] Confirmado com `legacy-reports` desmarcado, a lista de Reference nas configurações do workspace tem os outros cinco, em ordem alfabética. (teste da camada fina)
- [x] Antes da confirmação, nenhuma configuração de somente leitura e nenhum padrão de rótulo de aba de Reference foi gravado. (teste da camada fina)
- [x] Cancelado o seletor, a lista continua vazia e a view `Reference` mostra `No Reference repos configured.` (teste da camada fina)
- [x] Com a lista de Reference já preenchida, o seletor não aparece. (teste da camada fina)
- [x] Com o CLI disponível, o aviso final é `Ticketree is ready: 3 Stories, 5 Reference repos.` (teste da camada fina, com o port de procura do CLI imitado)
- [x] Sem o CLI, o aviso final é `Ticketree is ready: 3 Stories, 5 Reference repos. Claude CLI not found: sessions need it.` (teste da camada fina, com o port imitado)
- [x] Numa segunda ativação no mesmo workspace, nenhuma pergunta e nenhum aviso do primeiro uso aparecem. (teste da camada fina)
- [x] O comando `Ticketree: Run setup again` refaz as perguntas mesmo depois de o primeiro uso ter rodado. (teste da camada fina)
- [x] O primeiro uso não grava nada fora das configurações do workspace e da memória do workspace: nenhum arquivo novo na Stories folder, na pasta do usuário ou nos repos. (teste do adaptador, com o sandbox)
- [x] O simulador tem o cenário `first-run-reference-pick`, com o seletor de repos aberto. (captura do simulador)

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

## Decisões do planejamento

O planejamento (SOF-392) respondeu os itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em 2026-12-12, em dois cartões: o primeiro com 20 perguntas, o segundo com 10 (uma contradição entre duas respostas do primeiro e os casos que ele não cobria). A spec (SOF-378) tem o texto completo, com 37 critérios; os critérios deste documento são os mesmos, em resumo.

1. **Quando começa:** na primeira vez que uma das três views do Ticketree fica visível na janela, num workspace confiável com pasta aberta. Uma view já visível quando a extensão liga conta.
2. **A sugestão vem toda marcada.** (Item 1 de "Em aberto".) Lista vazia: todos os sugeridos marcados; lista preenchida: os da lista. A regra vale para o primeiro uso, o Run setup again e o `Choose repos…`.
3. **Sem a Stories folder, dois botões:** `Create z-tickets` e `Choose folder…`, nessa ordem. (Item 2 de "Em aberto".) O nome do primeiro é o valor de `ticketree.storiesFolder`. A view `Stories` vazia continua sem botão, como o dono decidiu na 18. (Item 5 de "Em aberto".)
4. **O padrão de `ticketree.storiesFolder`** é `z-tickets`, decidido na feature 01. (Item 3 de "Em aberto".)
5. **O botão da view `Reference` vazia:** `Choose repos…` no lugar de `Open settings`, abrindo o mesmo seletor. (Item 4 de "Em aberto".) Confirmado, só grava a lista: sem resumo, e o primeiro uso não passa a contar como feito.
6. **A pasta escolhida:** qualquer pasta dentro do workspace root, em qualquer nível (`work/items`, com `/` em qualquer sistema). O root ou uma pasta fora dele dão o aviso `Choose a folder inside the workspace.`, sem botão, e a janela abre de novo na hora, sem esperar o aviso fechar.
7. **A janela de pasta:** título `Choose the Stories folder`, botão `Use as Stories folder`, só pastas, uma só, aberta no workspace root.
8. **Parou, parou:** aviso da pasta fechado sem botão, janela cancelada, Esc no seletor, falha ao criar a pasta ou ao gravar: o fluxo para ali, sem resumo. Fechar e reabrir a barra na mesma janela não pergunta de novo; uma nova ativação do workspace pergunta de novo, desde o começo. O texto `no Stories folder` do resumo saiu do plano (segundo cartão).
9. **Quando conta como feito:** quando o resumo aparece, antes de ele ser fechado, e só então se grava `ticketree.firstRunDone` no `workspaceState`. O resumo aparece com a pasta das Stories existindo (achada, criada ou escolhida) e a lista respondida (já preenchida, confirmada, mesmo vazia, ou sem clone para sugerir).
10. **O resumo:** `Ticketree is ready: {n} {Story|Stories}, {n} {Reference repo|Reference repos}.`, no singular quando é 1 e `0 Stories`, `0 Reference repos` no zero, com ` Claude CLI not found: sessions need it.` quando falta o CLI e o botão `Open settings`, que abre as configurações filtradas em `@ext:luanrem.ticketree`. As Stories são as que a view `Stories` mostra depois das respostas, sem `Other folders`; os repos são os nomes da lista depois das respostas, e um nome ausente do disco conta.
11. **Workspace já configurado:** mostra o resumo uma vez, sem perguntas.
12. **A procura do CLI:** o PATH do processo e, depois, os lugares comuns do instalador: `~/.local/bin/claude` e `~/.claude/local/claude` (no Windows, `%USERPROFILE%\.local\bin\claude.exe`, e o PATH com as extensões de `PATHEXT`). Só confere que há um arquivo ali; não roda o CLI. Um port de procura do CLI no núcleo, o adaptador em `src/node`.
13. **O que conta como repo:** a regra da view `Reference` (o `isWorktreeRoot` do git diz que a pasta é a raiz de um repositório; um worktree solto no primeiro nível entra). Ficam fora a pasta das Stories e a do primeiro nível que a contém, uma pasta comum e um arquivo. Sem nenhum clone, o seletor não abre e o resumo diz `0 Reference repos`.
14. **O item do seletor** é só o nome do repo, e clicar fora dele não o fecha (`ignoreFocusOut`). Confirmado vazio, a lista fica vazia e conta como resposta.
15. **Um repo da lista ausente do disco** não aparece no seletor e continua na lista quando o seletor é confirmado. A lista gravada é alfabética, sem repetidos.
16. **Run setup again:** `Ticketree: Run setup again` na paleta, escondido no Restricted Mode (`when: isWorkspaceTrusted`). Pergunta a pasta só se faltar, abre o seletor sempre que há clones, com a lista como está, e termina com o resumo. Não apaga o `ticketree.firstRunDone`. O `Choose repos…` fica fora da paleta (`when: false`).
17. **Um fluxo por vez:** enquanto o primeiro uso, o Run setup again ou o `Choose repos…` está com uma pergunta aberta, chamar qualquer um dos três de novo não faz nada.
18. **Restricted Mode:** espera a confiança; quando o workspace passa a ser confiável, começa pela regra do item 1.
19. **Falhas:** `Could not create z-tickets.` (com `Show output`; o canal recebe `{caminho da pasta}: {primeira linha do erro}`) e `Could not save the workspace settings.` (com `Show output`; o canal recebe `Could not update the settings of the workspace: {primeira linha do erro}`). Este último texto é derivado do padrão de C11, não foi perguntado ao dono.
20. **O que grava:** só as configurações do workspace (`ticketree.storiesFolder`, `ticketree.referenceRepos`) e o `ticketree.firstRunDone` no `workspaceState`, mais a pasta que o `Create z-tickets` cria. O registro `z-tickets/.ticketree/vscode-settings.json`, que a extensão já grava com qualquer lista de Reference preenchida, pode aparecer; não é do primeiro uso. Nada de cadeado ou rótulo de aba é gravado antes de o seletor ser confirmado.
21. **Onde testar:** sem teste no VS Code de verdade, decisão do dono. O que só ele confere está em `docs/reference/manual-checks.md` e em `docs/validation/23-first-run.md`.

Decisões técnicas, decorrentes das respostas:

- **Onde guarda o "já rodou":** `ticketree.firstRunDone` no `workspaceState`, por workspace, como a hora da última busca. O ADR 0009 ganhou uma emenda: o quarto lugar guarda também essa chave, e o `Create {pasta}` cria a Stories folder vazia a pedido do usuário, sem ser um quinto lugar de dados.
- **O núcleo decide, a camada fina converte:** o fluxo é uma função do núcleo que recebe os ports (disco, git, procura do CLI) e um "perguntador" que a camada fina implementa com o VS Code; a sugestão, as marcações, a lista nova, a pasta escolhida e o texto do resumo são funções puras.
- **A imitação do `vscode` e o simulador** ganharam só o que a feature usa: a visibilidade da view (`TreeView.visible` e `onDidChangeVisibility`), a escolha múltipla do `createQuickPick` (`canSelectMany`, `selectedItems`, `ignoreFocusOut`) e `window.showOpenDialog` roteirizado; o simulador desenha o seletor de escolha múltipla e tem o cenário `first-run-reference-pick`.
- **O hook de sessão** nunca é instalado pelo primeiro uso (ADR 0005).
- **Nenhum comando de git novo:** a sugestão usa o `isWorktreeRoot` que já existe; `docs/reference/git-commands.md` não mudou.
- **Quatro tickets**, nesta ordem: o resumo com a procura do CLI (SOF-428, PR #237), o seletor de Reference (SOF-429, PR #238), a pergunta da pasta das Stories (SOF-430, PR #239) e o Run setup again com o `Choose repos…` e o roteiro de validação (SOF-431, PR #240).

## Notas

- **O que o dono confere:** `docs/validation/23-first-run.md`, partes 1 a 6 em exemplos novos fora do repositório e parte 7 num Codespace, com os repos de verdade do time. A feature só passa a "validada" na tabela de `docs/validation/README.md` quando o dono marcar.
- **O sandbox não mudou:** ele começa com os seis repos em `ticketree.referenceRepos`; os testes do seletor esvaziam a lista, e o cenário `first-run-reference-pick` também (`fixtures/README.md`).
- **O que só o dono confere** (`docs/reference/manual-checks.md`): o aviso e a janela de pasta de verdade, o seletor de verdade (clicar fora não o fecha), a visibilidade da barra, a paleta e o primeiro uso no Codespace.
- **O caminho do instalador do CLI:** `~/.local/bin/claude` e `~/.claude/local/claude` são a decisão do dono; que o instalador de hoje use exatamente esses caminhos não foi conferido (`docs/reference/claude-code.md`).

## Fora do escopo

- Instalar o CLI do Claude ou dizer como.
- Pedir o consentimento do hook de sessão.
- Conferir se o token do ambiente alcança cada repo: isso aparece como `no access` depois do primeiro Sync.
- Clonar repos ou criar Stories.
- Workspace com mais de uma pasta raiz.

## Depende de

- `01-stories-tree`: a Stories folder e a contagem de Stories.
- `03-reference`: a lista de Reference e a view `Reference`.
