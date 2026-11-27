# 0004: As sessões são o CLI do Claude Code em terminais

## Contexto

O usuário roda vários Claudes ao mesmo tempo e quer cada um ligado a uma Story ou Sub-task, com o estado visível. O painel da extensão oficial do Claude Code liga a conversa à pasta aberta na janela, e não há jeito documentado de escolher a pasta por conversa. O CLI aceita pasta de trabalho, pastas adicionais, nome e um contexto extra.

## Decisão

1. Uma sessão é o CLI `claude` rodando num terminal integrado.
2. O terminal abre como aba numa coluna à direita do editor, não no painel de baixo.
3. A sessão nasce na pasta da Story ou da Sub-task, com leitura liberada no workspace root, um nome e o contexto da sessão.
4. As sessões de uma Sub-task dividem o mesmo worktree. Não há cópia isolada por sessão.
5. A sessão abre sem comando inicial. A extensão não tem botão para skills: o usuário digita.
6. As sessões usam o token do GitHub que o ambiente entrega.

## Por quê

- É o único caminho com pasta de trabalho explícita.
- Nascer na pasta da Sub-task faz o plano e o código ficarem ao alcance sem configuração.
- Dividir o worktree foi escolha do usuário: ele quer vários agentes olhando o mesmo código.

## Consequências

- Só uma sessão por Sub-task deve implementar; duas misturariam o stage. A extensão marca o arquivo tocado por duas sessões, não impede.
- Sessão nascida fora de um repo não recebe os hooks daquele repo.
- Depende de o CLI estar instalado. Sem ele, a extensão explica o que falta.
- Se os conectores que as skills usam não existirem no CLI, parte das conversas continua no painel oficial. Isso não foi verificado (ver `docs/reference/manual-checks.md`).
