# Padrões de código

O que o lint e o TypeScript não barram. Quem revisa confere esta lista inteira. As regras de processo estão no `CLAUDE.md`.

## Camadas

1. Toda decisão fica no núcleo (`src/core`): o que mostrar, em que ordem, o que habilitar, que texto usar. Se um `if` da camada fina decide algo que o usuário vê, ele está no lugar errado.
2. O núcleo recebe dados e devolve dados. O que ele precisa do disco, do `git`, do `gh` ou do relógio, pede por um port. Nada de estado global nem de data lida direto do sistema.
3. As linhas da árvore, os itens da status bar e os avisos nascem no núcleo como dados puros, com os campos do `DESIGN.md`. A camada fina só os converte para a API.
4. A camada fina (`src/vscode`) não importa Node nem adaptadores: ela também roda no simulador. Só `src/extension.ts` monta os adaptadores de verdade.
5. O produto nunca importa nada de `sim/`, `fixtures/` ou `scripts/`.

## Tela

6. A tela usa só o que está no `DESIGN.md`. Texto, ícone, cor, ordem ou medida nova entra primeiro lá.
7. Cor, letra e espaçamento ficam em variáveis declaradas num lugar só:
   - cores próprias, em `contributes.colors` do `package.json`;
   - cores do tema no simulador, em `sim/theme.css`;
   - medidas e letras do simulador, no topo de `sim/workbench.css`.
8. Nenhum valor de cor em código do produto. O produto usa `ThemeColor` com um id do `DESIGN.md`.
9. Nenhum valor solto de cor ou de medida no simulador fora dos dois arquivos da regra 7.
10. Todo texto de interface é devolvido pelo núcleo, igual ao do `DESIGN.md`, incluindo singular e plural. A camada fina não monta texto.
11. Os nomes são os do `GLOSSARY.md`: um conceito, um nome, no código e na tela.

## Testes

12. Um teste por comportamento, pelo lado de fora do módulo. Não teste função interna nem a forma de uma estrutura intermediária.
13. O nome do teste diz o comportamento, em inglês: `gives a story without issue file only its short key`.
14. Teste da camada fina lê o que a view entregou pela imitação (`readView`, `host`), não pelos objetos internos da view.
15. Teste que precisa de repo usa o sandbox (`scripts/sandbox.ts`) numa pasta temporária, e a apaga no fim. Nunca usa a configuração de git da máquina, nem a rede.
16. Todo caso de borda que o documento da feature cita tem um teste com esse caso no nome.
17. Um teste não depende de outro, nem da ordem, nem da hora.

## Arquivos, git e erros

18. Arquivo escrito por skill é lido com tolerância: formato inesperado deixa o campo em branco, nunca lança.
19. Só os comandos de `docs/reference/git-commands.md`. Leitura de estado não disputa o índice; busca é uma por repo, em fila.
20. A extensão grava só em quatro lugares (ADR 0009), e nas configurações do VS Code só mexe nas entradas que ela mesma criou. A pasta vazia de uma Story, a de uma Sub-task e a Stories folder do primeiro uso, criadas a pedido do usuário, não são um quinto lugar (emendas das features 18, 19 e 23 do ADR 0009).
21. Operação que muda arquivo do usuário só acontece por clique, e as da lista do ADR 0007 pedem confirmação. A exceção é o "Finish update", que conclui um merge já decidido e comita num clique (emenda da feature 25 do ADR 0007).
22. Erro nunca é engolido. O usuário vê uma frase (C11 do `DESIGN.md`); o detalhe vai para o canal de saída. Nenhuma mensagem mostra token.
23. Toda promise é aguardada ou tem tratamento de erro explícito.

## Código

24. Imports relativos com a extensão `.ts`. Sem `enum` e sem propriedade declarada no parâmetro do construtor: os scripts rodam direto no Node.
25. Comentário explica o porquê, em inglês. O quê, o código já diz.
26. Dependência nova precisa de um motivo escrito no pull request. O produto não tem dependência em tempo de execução além do `vscode`.
27. A imitação do `vscode` ganha só o que o ticket usa, com teste, e se comporta como a documentação do VS Code diz, não como seria cômodo para o teste.
28. Um pull request faz um ticket. Limpeza e renomeação que não são do ticket ficam para outro.
