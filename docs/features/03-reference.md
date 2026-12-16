# 03: Reference

## O que é

O clone original de cada repo vira a Reference: fica sempre na default branch, serve para ler e buscar, e o editor não deixa digitar nele. Você passa a ter uma resposta fixa para "isso é da default?", e fica sabendo em segundos se alguma Reference saiu do lugar.

## Como deve ser

- A lista de Reference é explícita: os repos nomeados em `ticketree.referenceRepos`, que são pastas do workspace root. O que não está na lista não é Reference.
- A view `Reference` mostra, no topo, as que precisam de você: a que está fora da default e a que tem alteração local (linha `referenceAlert`).
- As demais ficam dentro de um grupo `up to date`, fechado, cada uma com a default branch dela na descrição. Clone raso mostra também `shallow`.
- O cabeçalho da view traz o resumo: quantas em dia e quantas precisam de ação (C2).
- Os arquivos das Reference são somente leitura no editor: a aba ganha o cadeado do VS Code e não aceita digitação. A lista de pastas travadas acompanha a configuração.
- A aba de um arquivo de Reference mostra o nome do arquivo, o ponto médio e `REF/{repo}` (C7), sem cor e sem sigla.
- Com um arquivo de Reference ativo, o item Arquivo da status bar diz que é a Reference, de qual repo, em qual branch, e que é somente leitura (C8).
- A default branch de cada Reference é lida do próprio repo. Quando o repo não diz qual é, vale `main`, se existir no remoto; senão `master`. Sem nenhuma das duas, a Reference entra em alerta.
- A view se atualiza sozinha quando uma Reference troca de branch ou ganha alteração, e quando a janela volta a ter foco.
- O contador do ícone na activity bar (C1) conta as Reference em alerta.
- Com a lista vazia, a view mostra o texto de view vazia, com o botão que abre a configuração (C10).
- Nada aqui usa a rede: `no access` só é descoberto por uma busca, que é de outra feature.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [x] O manifesto declara a view de id `ticketree.reference` e nome `Reference`, depois de `ticketree.stories`, e a configuração `ticketree.referenceRepos`, uma lista de textos com padrão vazio. (teste da camada fina)
- [x] Com os seis repos do sandbox na lista, a view tem duas linhas no primeiro nível: `admin-tools` e o grupo `up to date`. (teste da camada fina, com o sandbox)
- [x] A linha de `admin-tools` tem o tipo `referenceAlert`, o ícone `warning` na cor `list.errorForeground`, a descrição `on a Sub-task branch` e o rótulo na cor `list.errorForeground`. (teste da camada fina)
- [x] O grupo tem o tipo `referenceGroup`, o ícone `lock`, o rótulo `up to date`, a descrição `(5)`, começa fechado, e os filhos dele são `billing-api`, `docs-site`, `legacy-reports`, `shared-types` e `web-app`, nessa ordem. (teste da camada fina)
- [x] A linha de `billing-api` tem o tipo `referenceRepo`, o ícone `lock` e a descrição `main`. A de `docs-site` tem a descrição `main · shallow`. (teste da camada fina)
- [x] O cabeçalho da view traz `5 up to date, 1 needs action`. Com todas em dia, traz só `6 up to date`. (teste da camada fina)
- [x] Uma Reference na default com um arquivo alterado entra no topo com a descrição `local changes`. (teste do adaptador, alterando um arquivo no sandbox)
- [x] Uma Reference fora da default e com alteração local aparece uma vez só, com a descrição da branch, e o tooltip traz os dois motivos, um por linha. (teste do núcleo)
- [x] A default branch de cada Reference é lida do próprio repo: `admin-tools` tem `master`, os outros têm `main`. Nenhum teste passa com o nome da default fixo. (teste do adaptador, com o sandbox)
- [x] Num clone que não diz qual é a default do remoto, a default é `main` quando o remoto tem essa branch, e `master` quando só tem essa. Sem nenhuma das duas, a Reference aparece no topo como alerta, com a descrição `default branch unknown`. (teste do adaptador, apagando essa indicação num repo do sandbox)
- [x] Depois da ativação, a configuração de somente leitura do workspace trava todos os arquivos de cada pasta da lista, e só delas. Uma entrada do usuário nessa configuração continua lá. (teste da camada fina)
- [x] Ao tirar um repo de `ticketree.referenceRepos`, a entrada de somente leitura dele sai e a linha dele some da view. (teste da camada fina)
- [x] A configuração de rótulos de aba ganha uma entrada por Reference, que produz, para `src/late-fee.ts` de `billing-api`, o rótulo `late-fee.ts · REF/billing-api`. As entradas da feature 02 continuam lá. (teste da camada fina)
- [x] Um arquivo de Reference não tem sigla nem cor da extensão. (teste da camada fina)
- [x] Com um arquivo da Reference `billing-api` ativo, o item Arquivo tem o texto `$(lock) REF · billing-api · main · read-only` e nenhuma cor. (teste da camada fina)
- [x] Depois que o vigia de arquivos avisa de mudança numa Reference, a view anuncia a mudança e a leitura seguinte já traz o estado novo, sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [x] O contador da view é `1` com os dados do sandbox, com o tooltip `1 needs action`, e não existe quando nenhuma Reference está em alerta. (teste da camada fina)
- [x] Com `ticketree.referenceRepos` vazia, a view não tem linhas, e o manifesto declara para ela o texto `No Reference repos configured.` e o botão `Open settings`. (teste da camada fina) Registro da decisão da época: desde a feature 23 o botão é `Choose repos…`, que chama o comando `ticketree.chooseReferenceRepos` e abre o seletor `Choose Reference repos`.
- [x] Um nome da lista que não é pasta do workspace root, ou não é um repo git, não derruba a view: ele aparece no topo como alerta, com a descrição `not a git repo`. (teste do adaptador)
- [x] O simulador tem o cenário `reference-basic`, e `pnpm shot` grava as duas imagens dele, com o alerta, o grupo aberto e uma aba de Reference. (captura do simulador)

## Decisões já tomadas

- A Reference não se edita: é o clone original, sempre na default. Assim "isso é da default?" tem resposta fixa (ADR 0001).
- A lista é explícita, porque no workspace pode haver repo que não deve ser travado. O que não está na lista não ganha cadeado.
- O cadeado vale para o editor e o Explorer. Terminal, git e agente continuam conseguindo escrever, e por isso existe a vigia.
- A aba da Reference diz `REF/{repo}`, porque o mesmo nome de arquivo existe em vários repos.
- Em dia fica recolhido: por desenho, a Reference não tem novidade. Só as exceções aparecem abertas.
- O contador do ícone só conta o que precisa de você. Estar atrás não conta, senão o número nunca zera.
- A default branch é lida de cada repo, nunca fixa no código. Quando o repo não diz, tenta `main` e depois `master`; sem nenhuma, alerta. Assim um clone incompleto não vira uma Reference silenciosamente errada.
- A extensão grava só nas configurações do workspace e na state folder (ADR 0006). (Trocada pelo ADR 0009: são quatro lugares; o quarto é o armazenamento interno do VS Code.)

## Decisões do planejamento

O documento não dizia estes pontos. O planejamento (SOF-55) propôs uma opção para cada um e o dono decidiu num cartão de perguntas em 2026-11-28: confirmou 15 e trocou 1 (o item 13 abaixo).

1. **Quando a extensão liga:** ao abrir a janela, sem precisar abrir a barra lateral. Muda a decisão 1 da feature 02: a sigla, a cor e o item Arquivo também aparecem desde o começo.
2. **Nome da lista que não é repo git, ou que não existe:** a linha aparece em alerta com `not a git repo`, e a pasta fica sem cadeado, sem `REF/` na aba e sem item na status bar.
3. **A default quando o clone não diz:** só pelo que a última busca guardou no clone, sem rede.
4. **Arquivo novo que o git não acompanha:** conta como `local changes`. Arquivo ignorado pelo projeto, nunca.
5. **Status bar de uma Reference fora da default:** a branch em que ela está de fato, `REF · admin-tools · ACME-104-audit-log · read-only`; sem branch, `detached HEAD`.
6. **Tooltips:** só nas linhas em alerta, com os motivos, um por linha, mesmo quando é um só; o item da status bar de uma Reference em alerta, os mesmos motivos. Em dia e no grupo, sem tooltip.
7. **Ordem:** alfabética, no topo e no grupo, sem contar maiúsculas e minúsculas.
8. **Cabeçalho com nenhuma em dia:** só `{m} need action`.
9. **Grupo com nenhuma em dia:** some.
10. **Limpeza da lista:** espaços nas pontas tirados, vazio e repetido ignorados; nome com `/`, `\` ou `..` aparece no topo com `not a git repo`.
11. **Cadeado editado ou apagado à mão:** a mesma regra do rótulo de aba (decisão 10 da feature 02): editado vira do usuário; apagado volta.
12. **Clique na linha:** não faz nada; só seleciona.
13. **Falha do git ao ler uma Reference:** a linha em alerta com `not a git repo`, o tooltip e o canal de saída com a primeira linha do erro, o cadeado e o rótulo como estavam, e também um aviso de erro `Could not read the Reference {repo}.` com o botão `Show output`, a cada leitura enquanto a falha durar. (trocado; o planejamento tinha proposto só o alerta e o canal de saída)
14. **Workspace sem a pasta das Stories:** a extensão cria `z-tickets/.ticketree` para guardar o registro, e as Reference ganham cadeado e rótulo antes da primeira Story.
15. **Cena da captura:** a aba de `late-fee.ts` da Reference ativa, com a do 101 ao lado, a status bar da Reference e a view `Stories` como na captura da feature 01.
16. **Onde testar:** um teste dentro do VS Code de verdade confere as entradas de cadeado e os rótulos `REF/` gravados no workspace de exemplo. Digitar, o cadeado e o vigia ficam com o dono.

Outras escolhas do planejamento, que o dono pode pedir para trocar:

- **Decisão 13, cadeado e rótulo "como estavam":** a leitura que falhou não cria nem tira entrada.
- **Decisão 13, item Arquivo:** uma Reference cuja leitura falhou não mostra o item, como um nome que não é repo (decisão 2), porque não há branch para mostrar.
- **Decisão 13, tooltip da linha que falhou:** `not a git repo` e, na linha de baixo, a primeira linha do erro.
- **Decisão 10, `.` também:** além de `/`, `\` e `..`, o nome `.` (o próprio workspace root) vira `not a git repo`. Repetido é o igual letra por letra depois de tirar os espaços; conta a primeira vez.
- **Os avisos do registro dos cadeados:** `Could not read the Reference locks.` e `Could not save the Reference locks.`, no molde dos avisos de cores e de rótulos da feature 02. O registro dos dois fica no mesmo arquivo (`vscode-settings.json`), então um arquivo ilegível dá os dois avisos de leitura.
- **Decisão 1, o evento:** `onStartupFinished`, que liga depois que o VS Code termina de abrir, sem atrasar a abertura da janela.
- **Sem default e branch com issue key:** `on a Sub-task branch` continua valendo, porque a regra do `DESIGN.md` só olha o nome da branch; `not on {defaultBranch}` não existe sem default.
- **O botão `Open settings`:** abre a tela de configurações do VS Code na configuração `ticketree.referenceRepos`, pelo comando de configurações do próprio VS Code, sem comando novo da extensão. Registro da decisão da época: desde a feature 23 o botão é `Choose repos…`, que chama o comando `ticketree.chooseReferenceRepos` (`DESIGN.md`, C10).
- **O vigia:** tudo dentro das pastas da lista, refeito quando a lista muda; a mesma espera de 300 ms do vigia da Stories folder. A leitura não escreve no repo, para não acordar o próprio vigia.
- **Cabeçalho e contador com a lista vazia:** nenhum dos dois.
- **Forma do cadeado e do rótulo:** a entrada de cadeado é `{repo}/**`, relativa à pasta do workspace, com `true`, em `files.readonlyInclude`; a de rótulo é `{pasta do workspace}/{repo}/**`, com `${filename}.${extname} · REF/{repo}`. As duas ficam no nível do workspace e no mesmo registro da state folder (campos em `docs/reference/file-formats.md`).

## Testing Decisions

- **Estado de uma Reference (núcleo):** função pura que recebe a branch atual, a default, se há alteração e se é raso, e devolve em dia ou alerta, com o motivo. Teste de tabela.
- **Resumo e linhas (núcleo):** função pura que recebe os estados e devolve as linhas e o texto do cabeçalho, no singular e no plural.
- **Leitura do repo (adaptador):** testada contra o sandbox: branch atual, default branch, alteração local, clone raso, pasta que não é repo. Os comandos confirmados estão em `docs/reference/git-commands.md`.
- **View, configurações, status bar e contador (camada fina):** testadas com a imitação do `vscode`.
- **Simulador:** passa a mostrar o cadeado na aba de um arquivo coberto pela configuração de somente leitura.
- **Não se testa:** o travamento em si, que é do VS Code.
- **Só o dono testa à mão:** tentar digitar num arquivo de Reference no VS Code de verdade; trocar a branch de uma Reference pelo terminal e ver o alerta aparecer; conferir o cadeado no Explorer.

## Em aberto (para o grill)

Nada.

## Fora do escopo

- O Sync, o avanço automático da Reference e o `no access` (`09-sync`).
- Os botões de linha: "Adopt" e "View diff" (`31-adopt-reference`), "Unshallow" (`17-unshallow`) e "Diagnose" (`09-sync`).
- Sugerir a lista de Reference a partir das pastas do workspace (`23-first-run`).
- Reference na default com commit local.
- A cerca das sessões (`fence.md`).
- A view `Where am I` e as linhas `copyReference` (`06-where-am-i`).
- O clique na linha da view `Reference` e no item Arquivo.
- O comando do VS Code que destrava um arquivo na hora: a extensão não o vê nem o desfaz.
- As sessões em `needs permission` no contador do ícone (`session-attention.md`).

## Depende de

- `01-stories-tree`.
- `02-file-identity`.
