# 0003: Núcleo puro, adaptadores e camada fina

## Contexto

Os agentes não conseguem abrir o VS Code. Quase tudo precisa ser verificável sem ele. A extensão mistura três coisas de naturezas diferentes: regras (o que mostrar, o que habilitar), efeitos (disco, `git`, `gh`) e a API do VS Code.

## Decisão

Três pastas, com a direção dos imports imposta pelo lint:

| Pasta | O que tem | Pode importar | Como se testa |
|---|---|---|---|
| `src/core` | Modelos, regras, leitura de texto, e as linhas como dados | Só o próprio núcleo | Vitest, sem nada de fora |
| `src/node` | Disco, `git`, `gh`: implementa os ports do núcleo | O núcleo e o Node | Vitest, contra o sandbox |
| `src/vscode` | Views, comandos, itens: o único lugar que importa `vscode` | O núcleo e `vscode` | Vitest, com a imitação do `vscode` |

- O núcleo pede o que precisa do mundo por um port: um `interface` declarado no próprio núcleo.
- `src/extension.ts` é o único arquivo que monta os adaptadores de verdade e os entrega à camada fina.
- A camada fina não importa Node nem os adaptadores: ela também roda no simulador, num navegador, com ports de exemplo.
- Regra de negócio fica no núcleo. A camada fina converte dados em chamadas da API e nada decide.

## Por quê

- O que mais muda e mais quebra são as regras. Elas ficam onde o teste é mais barato.
- A camada fina rodar no navegador é o que torna a captura possível.

## Consequências

- Toda leitura de disco ou de `git` passa por um port, mesmo quando seria uma linha direta.
- O núcleo não usa nem caminhos do Node: trabalha com texto e com o que o port devolve.
- Os testes da camada fina dependem de a imitação do `vscode` ser fiel. O que ela não tem, falha no teste, e a correção é completar a imitação.
