# 0005: Um hook único, no nível do usuário, para estado e cerca

## Contexto

A extensão precisa saber o estado de cada sessão e limitar o que cada uma edita. O Claude Code oferece hooks, que recebem a pasta em que a sessão nasceu. Um arquivo de configuração por pasta de Sub-task exigiria um diálogo de confiança a cada pasta nova e espalharia arquivos pela Stories folder.

## Decisão

1. Um hook só, instalado uma vez na configuração do usuário do Claude Code, com o consentimento dele.
2. O hook decide tudo pela pasta em que a sessão nasceu. Sessão nascida fora da Stories folder é ignorada.
3. O mesmo hook grava os eventos de estado na state folder e aplica a cerca.
4. Os estados são os que os hooks permitem saber: `working`, `needs permission`, `your turn`, `idle`, `ended`. Uma pergunta em texto e "terminou" são o mesmo evento.
5. A cerca é por pasta e igual para todas as sessões daquela pasta.

## Por quê

- Um lugar só para instalar, atualizar e remover.
- A pasta de nascimento já diz a qual Story ou Sub-task a sessão pertence.

## Consequências

- A cerca confere caminhos e comandos. Não é um sandbox: um comando de shell bem montado escapa. Por isso a Reference é vigiada.
- O hook roda em toda sessão do usuário, mesmo fora do Ticketree, e precisa sair rápido e sem erro nesses casos.
- A extensão passa a gravar num terceiro lugar, fora do workspace: a configuração do usuário do Claude Code.
- Vários comportamentos dependem de fatos não verificados dos hooks (ver `docs/reference/claude-code.md`).
