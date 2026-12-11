# Ticketree

Uma extensão do VS Code para trabalhar em várias Sub-tasks ao mesmo tempo, num workspace com vários repos: um worktree por Sub-task, o clone original como Reference somente leitura, e sessões do Claude Code organizadas por Story.

Você não tem acesso à conversa que deu origem a este projeto. O que não está escrito neste repositório não existe. Não invente feature, texto de tela nem decisão: se o documento não diz, a resposta é registrar a dúvida, não escolher calado.

## Como o trabalho anda

1. `docs/README.md` é o índice. Só o que está em "Features" entra na fila, na ordem em que aparece.
2. Para cada feature: uma spec e os tickets, que vivem nas issues do Paperclip e não em arquivos deste repositório. A spec é o documento da issue da feature; cada ticket é uma issue filha dela. Antes de escrever a spec, quem planeja sempre pergunta ao dono: os itens de "Em aberto (para o grill)" e toda escolha que o documento não faz. Nenhuma decisão de planejamento é tomada sem o dono.
3. Cada ticket é implementado com TDD, numa branch, e vira um pull request.
4. Outro agente revisa contra o `CODING_STANDARDS.md`, a spec e o `DESIGN.md`, e faz o merge.
5. O estado da feature no índice acompanha: rascunho, em grill, com spec, em implementação, entregue.

## Onde fica cada coisa

| Caminho | O que é |
|---|---|
| `docs/README.md` | O índice de tudo, com o estado de cada feature |
| `docs/features/NN-nome.md` | Uma feature da fila: o que é, critérios, decisões, o que está em aberto |
| `docs/backlog/nome.md` | Feature que ainda não entrou na fila. Mesmo formato |
| Issues do Paperclip (fora do repositório) | A spec de uma feature da fila, como documento da issue dela, e os tickets, como issues filhas. Não há pasta de specs nem de tickets aqui |
| `docs/adr/` | Decisões difíceis de reverter. Leia antes de propor outra arquitetura |
| `docs/validation/` | Como o dono roda e valida cada feature entregue, e o roteiro de cada uma |
| `docs/prompts/` | Prompts que o dono roda no Claude Code. Não são features |
| `docs/reference/` | Fatos verificados: comandos de git, API do VS Code, Claude Code, formatos de arquivo, configurações, e o que só o dono testa |
| `GLOSSARY.md` | Os termos do domínio e o nome de cada um no código |
| `DESIGN.md` | Toda a tela: cores, textos, ícones, componentes |
| `CODING_STANDARDS.md` | O que o lint e o TypeScript não barram |
| `src/core/` | Núcleo: regras e modelos, sem `vscode` e sem Node |
| `src/node/` | Adaptadores: disco, `git`, `gh` |
| `src/vscode/` | Camada fina: o único lugar que importa `vscode` |
| `src/extension.ts` | A entrada da extensão: monta os adaptadores e chama a camada fina |
| `sim/` | O simulador: a imitação do `vscode` (`sim/vscode`), a página que desenha (`sim/host`) e os cenários (`sim/scenarios`). Ver `sim/README.md` |
| `fixtures/` | Os dados de exemplo. Ver `fixtures/README.md` |
| `test-in-vscode/` | O teste que roda dentro de um VS Code de verdade (Mocha, `@vscode/test-cli`). Fora do `pnpm test` |
| `scripts/` | `build.ts`, `shot.ts`, `sandbox.ts`, `test-in-vscode.ts` |
| `media/` | O ícone da extensão |
| `shots/`, `dist/`, `.sandbox/` | Gerados. Ficam fora do git |

## Comandos

A máquina tem Node 24 e pnpm. Os scripts são TypeScript rodado direto pelo Node.

| Comando | O que faz |
|---|---|
| `pnpm install` | Instala as dependências |
| `pnpm typecheck` | Confere os tipos |
| `pnpm lint` | Roda o lint, que também impõe a direção dos imports entre as camadas |
| `pnpm test` | Roda todos os testes. Um arquivo só: `pnpm test src/core/arquivo.test.ts`. Os testes tiram do PATH a pasta do atalho do Paperclip (`paperclip-github-runtime`) e chamam o git de verdade; commit, push e `gh` continuam pelo atalho |
| `pnpm test:vscode` | Roda o teste dentro de um VS Code de verdade: monta o sandbox numa pasta temporária, baixa o VS Code e abre a extensão nele. Só roda na verificação do GitHub (`xvfb-run -a pnpm test:vscode`); aqui não há VS Code nem rede para os testes |
| `pnpm build` | Gera `dist/extension.cjs` e a página do simulador em `dist/sim/` |
| `pnpm shot` | Captura de tela: gera a página, abre num Chromium da máquina e grava uma imagem por cenário e por tema em `shots/`. O navegador vem de `CHROME_PATH`; sem ela, `/usr/bin/chromium-headless-shell` |
| `pnpm sandbox` | Monta o workspace de exemplo em `.sandbox/`, com repos e worktrees de verdade |
| `pnpm package` | Gera o pacote de teste `dist/ticketree.vsix`, que o dono instala para validar |

`typecheck`, `lint`, `test`, `build` e `package` rodam em todo pull request, no GitHub, e a execução guarda o pacote de teste para download. Um pull request só entra com tudo passando.

## Regras

1. **Idioma.** Documentos em português. Código, nomes de arquivo, identificadores, comentários, mensagens de commit e toda a interface da extensão em inglês.
2. **Nunca commit nem push na `main`.** Todo trabalho vai numa branch com pull request. Um ticket, que é uma issue do Paperclip, um pull request.
3. **Commits.** Uma frase no imperativo, em inglês, com até 72 caracteres. Nenhuma linha de coautor e nenhum "Generated with", nem em commit nem em pull request.
4. **Regra de negócio em módulo puro.** Tudo o que decide alguma coisa fica em `src/core` e é testado sem interface. A camada fina converte dados em chamadas do VS Code e não decide nada (ADR 0003).
5. **Teste primeiro.** Escreva o teste que falha, depois o código. Os critérios de aceitação da feature dizem onde cada um é verificado.
6. **Mexeu em tela, rode a captura.** Depois de mudar o que qualquer view, aba, item ou aviso mostra, rode `pnpm shot`, abra as duas imagens do cenário e confira contra o `DESIGN.md`. A feature que mostra algo novo acrescenta um cenário em `sim/scenarios`.
7. **O `DESIGN.md` vem antes.** A tela usa só o que está nele. Texto, ícone, cor ou medida nova entra primeiro lá, no mesmo pull request.
8. **Peça nova da API do VS Code entra primeiro na imitação.** `sim/vscode` ganha só o que o ticket usa, com teste.
9. **Comando de git, só os confirmados.** Use os de `docs/reference/git-commands.md`. Um comando novo é testado no sandbox e registrado lá.
10. **Dados fictícios.** Nada de nome, chave ou número de projeto real em código, teste, cenário ou documento. Use os de `fixtures/README.md`.
11. **Nenhum segredo no repositório.** Token e senha nunca em arquivo, nem em teste. Se a extensão precisar guardar um, usa o armazenamento de segredos do VS Code.
12. **Não use a rede nos testes.** Remoto é o remoto local do sandbox; `gh` e CLI do Claude são imitados com as saídas de `fixtures/`.
13. **O que você não consegue verificar, diga.** Você não tem VS Code. O que depende dele fica como teste da camada fina, e o que só o dono confere está em `docs/reference/manual-checks.md`. Não escreva que algo "funciona no VS Code" sem um teste que rode nele.
14. **Publicar não é trabalho seu.** Nem mexer nas skills do autor, nem proteger branch no GitHub. O pacote de teste é gerado pela verificação do GitHub, para o dono validar; não mude como ele é feito sem pedido.
15. **O que está em `docs/prompts/` não é feature.** Buscar uma issue no rastreador é trabalho do Claude Code, a pedido do usuário. A extensão só lê o arquivo que resulta disso, e funciona sem ele. Não implemente busca de issue na extensão.
16. **Feature entregue tem roteiro de validação.** O último ticket de uma feature escreve `docs/validation/NN-nome.md`, no modelo de `docs/validation/README.md`, e acrescenta a linha na tabela de lá.

## Não confunda o produto com o repositório

O Ticketree, como produto, impede que uma sessão do Claude Code comite, envie ou mescle no workspace do usuário (ADR 0007). Isso é uma regra do que a extensão faz. Neste repositório, você comita na sua branch, envia e abre o pull request normalmente; quem revisa faz o merge.

## Pronto é

- Os critérios de aceitação que o ticket cobre passam, cada um pelo meio que o documento da feature diz.
- `pnpm typecheck`, `pnpm lint`, `pnpm test` e `pnpm build` passam.
- Se mexeu em tela: `pnpm shot` passa e as imagens conferem com o `DESIGN.md`.
- Documentos que a mudança tocou estão atualizados: `DESIGN.md`, `GLOSSARY.md`, `docs/reference/`, `fixtures/README.md`.
- O estado da feature em `docs/README.md` está certo.
- Se é o último ticket da feature: o roteiro de validação do dono existe.
