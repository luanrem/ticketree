# 20: Start Sub-task

## O que é

Você clica em "Start" numa Sub-task que ainda não tem código. A extensão propõe o repo e a branch, você confirma ou troca, e a cópia editável do repo nasce dentro da pasta da Sub-task, já na branch certa. Você não digita caminho nem comando de git.

## Como deve ser

- A linha `subtask` sem worktree tem o botão `play`, com o tooltip `Start` (C4). Com worktree, o botão não aparece.
- Primeiro passo, o repo: um seletor (C12) com os repos da lista de Reference. O proposto vem marcado: o que foi guardado de um PR, senão o repo escrito no primeiro plan ticket. Sem nenhum dos dois, nada vem marcado.
- Segundo passo, a branch. A extensão procura no remoto as branches que contêm a chave da Sub-task. A procura consulta o remoto, não o que o clone já conhece.
- Se existe branch com a chave, ela é a primeira opção, e a segunda é criar uma nova. Se não existe, o passo vai direto para o nome da branch nova.
- O nome da branch nova vem preenchido no padrão configurável, com a chave e um slug, e é editável.
- Branch nova nasce do ponto mais novo conhecido da default do remoto e não rastreia a default. Até o primeiro push, a linha mostra `local only`.
- Branch existente é trazida do remoto e passa a rastrear o próprio remoto.
- O worktree nasce dentro da pasta da Sub-task, numa pasta com o nome do repo.
- Em clone raso, a opção de branch existente fica indisponível, com o motivo escrito. Criar branch nova continua valendo.
- Enquanto cria, a linha fica no estado carregando de C3.
- Se algo falha, aparece o aviso de erro (C11) e a pasta da Sub-task fica como estava, sem worktree pela metade.
- Não há confirmação modal: os dois passos já são a confirmação.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] A linha de `ACME-102` tem um botão de ícone `play` com o tooltip `Start`; a de `ACME-101`, que tem worktree, não tem. (teste da camada fina)
- [ ] O primeiro passo tem o título `Start 102`, o texto de ajuda `Pick the repo`, lista os seis repos do sandbox em ordem alfabética e traz `web-app` marcado. (teste da camada fina)
- [ ] Para `ACME-301`, que não tem plano nem PR guardado, nenhum repo vem marcado. (teste do núcleo)
- [ ] Com o título de Sub-task `Show late fee`, o nome proposto para a branch nova é `ACME-102-show-late-fee`. (teste do núcleo)
- [ ] Depois do Start de `ACME-102` com branch nova, existe um worktree de `web-app` dentro da pasta de `ACME-102`, na branch escolhida, no mesmo commit da `main` do remoto. (teste do adaptador, com o sandbox)
- [ ] Essa branch nova não tem remoto rastreado, e a linha passa a `102 web-app`, com uma linha filha `branch`. (teste do adaptador, com o sandbox)
- [ ] Com uma branch `ACME-301-export-csv` criada antes no remoto de `billing-api`, o segundo passo de `ACME-301` oferece `ACME-301-export-csv` como primeira opção e `Create a new branch` como segunda. (teste da camada fina)
- [ ] Escolhida a branch existente, o worktree fica nela, rastreando a branch de mesmo nome no remoto, com zero commits de diferença. (teste do adaptador, com o sandbox)
- [ ] Num clone que só conhece a default, a branch existente no remoto é achada mesmo assim. (teste do adaptador, com um clone de uma branch só criado pelo teste)
- [ ] Para uma Sub-task cujo repo é `docs-site`, a opção de branch existente aparece com a descrição `not available: shallow clone`, e escolhê-la não cria worktree nem branch. (teste da camada fina)
- [ ] No mesmo repo raso, criar branch nova funciona. (teste do adaptador, com o sandbox)
- [ ] Um nome de branch que já existe no clone mostra `Branch {nome} already exists.` e nada é criado. (teste da camada fina)
- [ ] Quando a criação falha, a pasta da Sub-task tem os mesmos arquivos de antes, a lista de worktrees do repo não ganha entrada e aparece um aviso de erro com o botão `Show output`. (teste do adaptador, com o sandbox)
- [ ] Durante a criação, a linha tem o ícone `loading~spin` e a descrição `starting…`. (teste da camada fina)
- [ ] O simulador tem os cenários `start-pick-repo` e `start-pick-branch`, um por passo. (captura do simulador)

## Decisões já tomadas

- Um worktree por Sub-task, dentro da pasta dela. O plano e o código ficam sob a pasta em que a sessão nasce (ADR 0001).
- O repo proposto é o do plano. A skill de tickets já escreve o repo em cada plan ticket (ADR 0006).
- A branch existente é procurada no remoto. Em clone de uma branch só, o clone não enxerga as outras.
- Branch nova não rastreia a default. No inventário, uma branch que rastreava a default mandaria o push para o lugar errado.
- Em clone raso, Start em branch existente fica desabilitado. O teste em sandbox mostrou que ele falha.
- O padrão do nome de branch é configuração, porque é convenção do autor (ver `docs/reference/settings.md`).
- Start não pede confirmação modal. O desenho lista quem pede: commit, push, Update, Adopt e Remove worktree.
- O git é chamado por linha de comando. Os comandos confirmados estão em `docs/reference/git-commands.md` (ADR 0008).

## Testing Decisions

- **Proposta de repo e de branch (núcleo):** funções puras: plano e dado guardado para repo; chave, título e padrão para nome de branch. Testadas por tabela.
- **Procura no remoto e criação do worktree (adaptador):** testadas contra o sandbox, que tem remotos locais. Os casos de branch existente e de clone de uma branch só são montados pelo próprio teste.
- **Os dois passos (camada fina):** testados com a imitação do `vscode` e as respostas roteirizadas: títulos, opções, ordem, item marcado e o estado carregando.
- **Falha no meio:** o teste força o erro com um nome de branch inválido e confere que nada ficou pela metade.
- **Não se testa:** a instalação das dependências, que é de `21-install-and-hooks`.
- **Só o dono testa à mão:** o Start num repo real com clone parcial, onde criar o worktree baixa arquivos pela rede e pede credencial.

## Em aberto (para o grill)

1. **De onde vem o slug da branch nova?** A conversa fixou o padrão chave e slug, não a origem do slug. Recomendação: do título do issue file da Sub-task, em minúsculas, com hífen no lugar do que não é letra nem número, até quatro palavras. Sem título, o campo vem só com a chave e o hífen.
2. **Mais de uma branch no remoto com a mesma chave.** Recomendação: listar todas, em ordem alfabética, antes de `Create a new branch`.
3. **Remoto sem acesso na hora da procura.** Recomendação: oferecer só a branch nova, com a descrição `no access: cannot check the remote` no passo.

## Fora do escopo

- Instalar as dependências e conferir os hooks de commit (`21-install-and-hooks`).
- Um segundo repo na mesma Sub-task (`22-extra-repo`).
- Completar o clone raso (`17-unshallow`).
- Abrir uma sessão depois do Start.
- Criar a branch no remoto ou o PR.

## Depende de

- `01-stories-tree`: a linha `subtask` e a leitura do plano.
- `03-reference`: a lista de Reference, de onde saem os repos.
- `04-worktree-status`: o `local only` depois de uma branch nova.
- `19-add-existing-subtask` é opcional: fornece o repo e a branch vindos de um PR.
