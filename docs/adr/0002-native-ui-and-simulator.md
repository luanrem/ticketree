# 0002: Interface nativa do VS Code, com um simulador para as capturas

## Contexto

O desenho pede uma árvore lateral com botões por linha, rótulos de aba, sigla e cor nos arquivos, itens na status bar, terminais e avisos. Tudo isso existe na API do VS Code. Uma tela própria em HTML daria liberdade de desenho, mas pareceria outro produto dentro do editor e custaria mais para manter.

Quem implementa são agentes numa máquina sem VS Code e sem tela. Eles precisam de um jeito de ver o que construíram.

## Decisão

1. A primeira versão não tem webview. Toda a interface é peça nativa.
2. O `DESIGN.md` descreve cada peça pelo que a API recebe: rótulo, descrição, ícone, cor de tema, botões.
3. Existe um simulador (`sim/`): uma página web que roda a camada fina de verdade contra uma imitação do módulo `vscode` e desenha o que foi registrado. `pnpm shot` fotografa essa página.
4. A imitação do `vscode` é a mesma nos testes e no simulador. O que o teste confere é o que a captura mostra.
5. Se um dia entrar uma webview, ela será uma página que também abre num navegador comum, com imitação da ponte de mensagens e das variáveis de tema.

## Por quê

- Nativo fica igual ao resto do editor, segue o tema do usuário e funciona no Codespace pelo navegador.
- O simulador dá uma verificação visual sem VS Code, e não exige um segundo mapa de dados: ele lê o que a camada fina entregou.

## Consequências

- A árvore nativa não pinta pedaços de texto nem aceita texto em botão de linha. O `DESIGN.md` traduz o desenho original para o que ela permite.
- A captura prova o que foi entregue à API, não como o VS Code desenha. Critério de peça nativa é verificado por teste, e os documentos dizem "não verificável por captura".
- A imitação cresce a cada feature que usa um pedaço novo da API. Esse custo é assumido.
- O simulador pode divergir do VS Code de verdade. Poucos testes dentro do VS Code, só na verificação do GitHub, cobrem o caminho principal.
