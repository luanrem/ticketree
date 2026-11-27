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

- [ ] O manifesto declara a view de id `ticketree.reference` e nome `Reference`, depois de `ticketree.stories`, e a configuração `ticketree.referenceRepos`, uma lista de textos com padrão vazio. (teste da camada fina)
- [ ] Com os seis repos do sandbox na lista, a view tem duas linhas no primeiro nível: `admin-tools` e o grupo `up to date`. (teste da camada fina, com o sandbox)
- [ ] A linha de `admin-tools` tem o tipo `referenceAlert`, o ícone `warning` na cor `list.errorForeground`, a descrição `on a Sub-task branch` e o rótulo na cor `list.errorForeground`. (teste da camada fina)
- [ ] O grupo tem o tipo `referenceGroup`, o ícone `lock`, o rótulo `up to date`, a descrição `(5)`, começa fechado, e os filhos dele são `billing-api`, `docs-site`, `legacy-reports`, `shared-types` e `web-app`, nessa ordem. (teste da camada fina)
- [ ] A linha de `billing-api` tem o tipo `referenceRepo`, o ícone `lock` e a descrição `main`. A de `docs-site` tem a descrição `main · shallow`. (teste da camada fina)
- [ ] O cabeçalho da view traz `5 up to date, 1 needs action`. Com todas em dia, traz só `6 up to date`. (teste da camada fina)
- [ ] Uma Reference na default com um arquivo alterado entra no topo com a descrição `local changes`. (teste do adaptador, alterando um arquivo no sandbox)
- [ ] Uma Reference fora da default e com alteração local aparece uma vez só, com a descrição da branch, e o tooltip traz os dois motivos, um por linha. (teste do núcleo)
- [ ] A default branch de cada Reference é lida do próprio repo: `admin-tools` tem `master`, os outros têm `main`. Nenhum teste passa com o nome da default fixo. (teste do adaptador, com o sandbox)
- [ ] Num clone que não diz qual é a default do remoto, a default é `main` quando o remoto tem essa branch, e `master` quando só tem essa. Sem nenhuma das duas, a Reference aparece no topo como alerta, com a descrição `default branch unknown`. (teste do adaptador, apagando essa indicação num repo do sandbox)
- [ ] Depois da ativação, a configuração de somente leitura do workspace trava todos os arquivos de cada pasta da lista, e só delas. Uma entrada do usuário nessa configuração continua lá. (teste da camada fina)
- [ ] Ao tirar um repo de `ticketree.referenceRepos`, a entrada de somente leitura dele sai e a linha dele some da view. (teste da camada fina)
- [ ] A configuração de rótulos de aba ganha uma entrada por Reference, que produz, para `src/late-fee.ts` de `billing-api`, o rótulo `late-fee.ts · REF/billing-api`. As entradas da feature 02 continuam lá. (teste da camada fina)
- [ ] Um arquivo de Reference não tem sigla nem cor da extensão. (teste da camada fina)
- [ ] Com um arquivo da Reference `billing-api` ativo, o item Arquivo tem o texto `$(lock) REF · billing-api · main · read-only` e nenhuma cor. (teste da camada fina)
- [ ] Depois que o vigia de arquivos avisa de mudança numa Reference, a view anuncia a mudança e a leitura seguinte já traz o estado novo, sem comando do usuário. (teste da camada fina, com o vigia imitado)
- [ ] O contador da view é `1` com os dados do sandbox, com o tooltip `1 needs action`, e não existe quando nenhuma Reference está em alerta. (teste da camada fina)
- [ ] Com `ticketree.referenceRepos` vazia, a view não tem linhas, e o manifesto declara para ela o texto `No Reference repos configured.` e o botão `Open settings`. (teste da camada fina)
- [ ] Um nome da lista que não é pasta do workspace root, ou não é um repo git, não derruba a view: ele aparece no topo como alerta, com a descrição `not a git repo`. (teste do adaptador)
- [ ] O simulador tem o cenário `reference-basic`, e `pnpm shot` grava as duas imagens dele, com o alerta, o grupo aberto e uma aba de Reference. (captura do simulador)

## Decisões já tomadas

- A Reference não se edita: é o clone original, sempre na default. Assim "isso é da default?" tem resposta fixa (ADR 0001).
- A lista é explícita, porque no workspace pode haver repo que não deve ser travado. O que não está na lista não ganha cadeado.
- O cadeado vale para o editor e o Explorer. Terminal, git e agente continuam conseguindo escrever, e por isso existe a vigia.
- A aba da Reference diz `REF/{repo}`, porque o mesmo nome de arquivo existe em vários repos.
- Em dia fica recolhido: por desenho, a Reference não tem novidade. Só as exceções aparecem abertas.
- O contador do ícone só conta o que precisa de você. Estar atrás não conta, senão o número nunca zera.
- A default branch é lida de cada repo, nunca fixa no código. Quando o repo não diz, tenta `main` e depois `master`; sem nenhuma, alerta. Assim um clone incompleto não vira uma Reference silenciosamente errada.
- A extensão grava só nas configurações do workspace e na state folder (ADR 0006).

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

- O Sync, o avanço automático da Reference e o `no access` (`sync.md`).
- Os botões de linha: "Adopt" e "View diff" (`adopt-reference.md`), "Unshallow" (`unshallow.md`) e "Diagnose" (`sync.md`).
- Sugerir a lista de Reference a partir das pastas do workspace (`first-run.md`).
- Reference na default com commit local.
- A cerca das sessões (`fence.md`).

## Depende de

- `01-stories-tree`.
- `02-file-identity`.
