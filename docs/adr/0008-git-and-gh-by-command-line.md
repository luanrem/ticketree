# 0008: `git` e `gh` por linha de comando, com o token do ambiente

## Contexto

O VS Code tem uma API do Git embutido. Ela só enxerga os repositórios que o Git do editor abriu, não acha sozinha worktrees em pastas fundas, e o suporte a worktree nela é recente. Os comandos que o desenho usa foram testados um a um num sandbox.

## Decisão

1. A extensão roda `git` e `gh` como processos, por um port do núcleo. Não usa a API do Git embutido.
2. As leituras de estado não disputam o índice com quem está trabalhando.
3. Há no máximo uma busca por repo ao mesmo tempo, em fila.
4. A extensão e as sessões usam o token do GitHub que o ambiente entrega. Onde ele não alcança, a linha mostra `no access` e o resto segue.
5. Nenhum token ou senha é gravado no repositório, na state folder ou nas configurações. Se um dia a extensão precisar guardar um segredo, usa o armazenamento de segredos do VS Code.

## Por quê

- Os comandos confirmados em `docs/reference/git-commands.md` são a única base testada.
- Funciona igual em qualquer versão do VS Code que a extensão aceite.

## Consequências

- A extensão depende do `git` e, para PR, do `gh` instalados no ambiente.
- A saída dos comandos precisa ser lida como texto, e esse é o código que mais merece teste.
- Com o token limitado de um Codespace, busca e leitura de PR só funcionam nos repos que ele enxerga.
