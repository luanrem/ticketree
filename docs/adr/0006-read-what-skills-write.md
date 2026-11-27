# 0006: A extensão lê o que as skills gravam e grava em três lugares

## Contexto

O autor já tem um fluxo com skills que buscam a issue no rastreador, escrevem a spec, quebram em plan tickets e implementam. Essas skills gravam arquivos na Stories folder. A extensão poderia consultar o rastreador por conta própria, ou manter fichas próprias de cada Story.

## Decisão

1. Título, status e pai vêm do issue file. Progresso vem dos plan tickets. Mensagem de commit vem da linha de feito. Nada disso é copiado para um arquivo da extensão.
2. A extensão não consulta nem escreve no rastreador de issues. Buscar uma issue é trabalho do Claude Code, a pedido do usuário, por uma skill ou pelo prompt de `docs/prompts/fetch-issue.md`. Não existe busca automática de issue, e o issue file é documentação que pode não existir.
3. A extensão não altera as skills. Ela se adapta a elas pelo contexto que entrega a cada sessão.
4. A extensão grava em três lugares e mais nenhum:
   - a state folder, dentro da Stories folder;
   - as configurações do VS Code do workspace;
   - o hook de sessão, na configuração do usuário do Claude Code.
5. Tudo o que é convenção do autor (nome da Stories folder, marcadores do plano, padrão de branch e de commit, endereço da issue) é configuração, com o valor dele como padrão.

## Por quê

- Uma fonte só para cada informação: o arquivo que a skill grava.
- Sem credencial de rastreador, sem API a manter.
- A extensão pode ser usada por quem tem outro fluxo, trocando as configurações.

## Consequências

- Os formatos desses arquivos viram interface de máquina sem terem sido feitos para isso. A leitura é tolerante e o que não é achado fica em branco.
- O status mostrado é o da última busca feita pela skill, e a tela diz a data.
- "Feito" no plano significa staged, não publicado.
- Se a state folder for apagada, perdem-se as cores e os links, não o trabalho.
