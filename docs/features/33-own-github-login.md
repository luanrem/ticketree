# 33: Own GitHub login

## O que é

O token que o ambiente entrega pode enxergar só um repo. Onde ele não alcança, a sidebar mostra `no access`. Com uma configuração ligada, as chamadas que a própria extensão faz ao `git` e ao `gh` passam a usar o login que você fez no `gh`, e essas linhas voltam a ter dados. As sessões do Claude não mudam: continuam com o token limitado.

## Como deve ser

- Há uma configuração de ligar e desligar, desligada por padrão (ver `docs/reference/settings.md`).
- Desligada: a extensão chama o `git` e o `gh` com o ambiente como ele vem, token incluído. É o comportamento de todas as outras features.
- Ligada: a extensão chama o `git` e o `gh` sem as variáveis de token do ambiente. Sem elas, as duas ferramentas usam o login que o usuário já fez no `gh`.
- Isso vale só para as chamadas da própria extensão: a busca do Sync, a leitura de PR e a procura de branch no remoto.
- Os terminais das sessões são criados com o ambiente intacto, nos dois casos.
- A extensão nunca lê, guarda nem escreve o valor de um token. Ela só deixa de repassar a variável.
- Se o usuário não tem login no `gh`, as chamadas falham e a linha mostra `no access`, como antes. A extensão não pede credencial.
- Mudar a configuração vale a partir da chamada seguinte, sem recarregar a janela.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo, do adaptador ou da camada fina, com os dados de exemplo. Esta feature não muda nenhuma tela além do que `09-sync` e `16-pr-status` já mostram, então não há captura.

- [ ] O manifesto declara a configuração `ticketree.useOwnGitHubLogin`, booleana, com padrão `false` e a descrição `Use your own gh login for Ticketree's git and gh calls instead of the environment token. Sessions keep the environment token.` (teste da camada fina)
- [ ] Desligada: o `git` e o `gh` de mentira recebem as variáveis de token com o mesmo valor que a extensão tem no ambiente. (teste do adaptador, com executáveis de mentira que gravam o ambiente que receberam)
- [ ] Ligada: os mesmos executáveis recebem o ambiente sem nenhuma das variáveis de token, e com todas as outras variáveis iguais. (teste do adaptador, com executáveis de mentira)
- [ ] A escolha do ambiente é uma função de duas entradas, o ambiente e a configuração, e devolve o ambiente da chamada sem alterar o original. (teste do núcleo)
- [ ] Com um `gh` de mentira que falha quando recebe token e responde com o PR #220 gravado quando não recebe: desligada, a linha `pr` de `ACME-101` tem a descrição `no access`; ligada, tem `open · CI passing`. (teste da camada fina)
- [ ] Ligar a configuração com a extensão já ativa muda a chamada seguinte, sem nova ativação. (teste da camada fina)
- [ ] Com a configuração ligada, o terminal de uma sessão nova é criado sem nenhuma troca de variável de ambiente. (teste da camada fina)
- [ ] Ligada, com um `gh` de mentira que responde "sem login": a linha mostra `no access`, a primeira linha do erro vai para o tooltip, e nenhum campo de senha ou de token é aberto. (teste da camada fina)
- [ ] Depois de rodar a busca e a leitura de PR com a configuração desligada e ligada, usando o token de mentira `ghs_fake_token_for_tests`, esse valor não aparece em nenhum arquivo da state folder, nas configurações do workspace nem no canal de saída da extensão. (teste do adaptador, com o sandbox)

## Decisões já tomadas

- Por padrão, a extensão e as sessões usam o token do GitHub que o ambiente entrega, e onde ele não alcança a linha mostra `no access` (ADR 0008).
- As sessões ficam com o token limitado mesmo com a configuração ligada. É o padrão mais seguro: a cerca não cobre comandos que escrevem no GitHub ou publicam pacote, e o token limitado não consegue escrever nos outros repos.
- A configuração troca só as chamadas da própria extensão, para os dados da sidebar.
- Nenhum token entra no repositório, nas configurações nem na state folder.
- O `git` e o `gh` são chamados por linha de comando (ADR 0008), então trocar a credencial é trocar o ambiente da chamada.

## Testing Decisions

- **Escolha do ambiente (núcleo):** função pura de ambiente e configuração para ambiente da chamada. Testada por tabela.
- **Repasse (adaptador):** os adaptadores de `git` e de `gh` são testados com executáveis de mentira que gravam o ambiente recebido. Nenhum teste usa a rede nem um token de verdade.
- **Efeito na árvore e nas sessões (camada fina):** testado com a imitação do `vscode` e os ports imitados.
- **Vazamento (adaptador):** um teste procura o token de mentira em tudo o que a extensão gravou.
- **Não se testa:** o login de verdade no `gh`, e o que o GitHub devolve.
- **Só o dono testa à mão:** no Codespace, com o login feito no `gh`, ligar a configuração, rodar o Sync e ver um repo que estava `no access` passar a ter dados; e conferir, numa sessão, que ela continua sem alcançar esse repo.

## Em aberto (para o grill)

1. **Com a configuração ligada, o Push e o "Create PR" também usam o login do usuário?** São ações do usuário, não chamadas de segundo plano. Recomendação: sim, com a mesma confirmação de sempre; sem isso o Push falha em todo repo que o token não alcança.
2. **Fato a verificar: sem a variável de token, o `git` do Codespace passa a usar o login do `gh`.** O `gh` sozinho deve trocar; o `git` depende de como a credencial dele está configurada no ambiente. Se trocar, vale o descrito. Se não, a configuração vale só para a leitura de PR, e a busca continua limitada até o usuário configurar a credencial do `git` à mão; registrar em `docs/reference/manual-checks.md`.

## Fora do escopo

- Fazer o login no `gh` pelo usuário, ou guiar esse login.
- Dar o login completo às sessões.
- Guardar qualquer token, inclusive no armazenamento de segredos do VS Code.
- Escolher entre várias contas do `gh`.
- O botão "Diagnose" da linha `no access` (é do `09-sync`).

## Depende de

- `09-sync`.
- `16-pr-status`.
- `sessions-open.md`, para o critério dos terminais.
