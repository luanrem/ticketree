# 0008: `git` e `gh` por linha de comando, com o token do ambiente

## Contexto

O VS Code tem uma API do Git embutido. Ela só enxerga os repositórios que o Git do editor abriu, não acha sozinha worktrees em pastas fundas, e o suporte a worktree nela é recente. Os comandos que o desenho usa foram testados um a um num sandbox.

## Decisão

1. A extensão roda `git` e `gh` como processos, por um port do núcleo. Não usa a API do Git embutido, a não ser para pedir a abertura do repositório de cada worktree (feature 08): ela chama `openRepository` e lê só o que é preciso para saber se o Git está pronto para o pedido (a extensão ativa, `enabled`, o estado da API). Leitura de estado e comandos continuam pela linha de comando.
2. As leituras de estado não disputam o índice com quem está trabalhando.
3. Há no máximo uma busca por repo ao mesmo tempo, em fila.
4. A extensão e as sessões usam o token do GitHub que o ambiente entrega. Onde ele não alcança, a linha mostra `no access` e o resto segue.
   - **Exceção (feature 33):** com `ticketree.useOwnGitHubLogin` ligada, as chamadas da extensão ao `git` e ao `gh` usam o login que o usuário fez no `gh`: rodam sem as variáveis de token, e o `git` pede a credencial do `github.com` ao `gh`, pelo ambiente da chamada. A configuração vem desligada, vale só nas configurações do usuário (e nas do Codespace), é lida a cada chamada e nunca vale para as sessões, para a instalação das dependências nem para o CLI do Claude: as sessões continuam com o token do ambiente.
5. Nenhum token ou senha é gravado no repositório, na state folder ou nas configurações. Se um dia a extensão precisar guardar um segredo, usa o armazenamento de segredos do VS Code.

## Por quê

- Os comandos confirmados em `docs/reference/git-commands.md` são a única base testada.
- Funciona igual em qualquer versão do VS Code que a extensão aceite.

## Consequências

- A extensão depende do `git` e, para PR, do `gh` instalados no ambiente.
- A saída dos comandos precisa ser lida como texto, e esse é o código que mais merece teste.
- Com o token limitado de um Codespace, busca e leitura de PR só funcionam nos repos que ele enxerga, a não ser que o usuário ligue `ticketree.useOwnGitHubLogin`: aí valem os repos que o login dele alcança.
- Com `git.autofetch` ligado, o Git do VS Code busca também em cada worktree que a extensão pediu para abrir (feature 08). É o VS Code obedecendo uma configuração do usuário: a extensão não mexe nela, e a busca da extensão continua uma por repo, em fila.
