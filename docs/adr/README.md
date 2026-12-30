# Decisões de arquitetura

Uma decisão por arquivo, só para o que é difícil de reverter. Cada uma diz o contexto, o que foi decidido e o que isso custa. Para mudar uma decisão, escreva uma nova que a substitui; não edite a antiga.

- `0001-worktree-per-subtask.md`: um worktree por Sub-task, dentro da pasta dela; o clone é a Reference, somente leitura.
- `0002-native-ui-and-simulator.md`: interface nativa do VS Code, sem tela própria; um simulador para as capturas.
- `0003-three-layers.md`: núcleo puro, adaptadores e camada fina.
- `0004-sessions-are-cli-terminals.md`: as sessões são o CLI do Claude Code em terminais, dividindo o worktree.
- `0005-one-user-level-hook.md`: um hook único, no nível do usuário, para o estado das sessões e para a cerca.
- `0006-read-what-skills-write.md`: a extensão lê o que as skills gravam, não fala com o rastreador e grava em três lugares. O item 4 (os lugares) foi substituído pelo 0009.
- `0007-merge-never-rebase.md`: atualizar com merge, sem force-push; commit e push só por ação do usuário. Emendado na feature 25: o "Finish update" comita sem confirmação, porque conclui um merge que o usuário já decidiu; a decisão não muda.
- `0008-git-and-gh-by-command-line.md`: `git` e `gh` por linha de comando, com o token do ambiente, e o login do `gh` se o usuário ligar.
- `0009-four-places-the-extension-writes.md`: a extensão grava em quatro lugares; o quarto é o armazenamento interno do VS Code, só para o que ela mesma calcula ou para um segredo. Substitui o item 4 do 0006. Emendado na feature 13: um parágrafo diz o que o git muda nos repos (busca, avanço, Pull e prévia de conflito); a decisão não muda.
