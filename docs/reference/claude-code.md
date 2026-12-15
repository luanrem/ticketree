# Claude Code

O que o Claude Code oferece para as sessões, os hooks e as permissões, levantado na documentação dele em novembro de 2026. O que está como "não confirmado" ninguém verificou; não trate como certo.

## Sessões e pastas

- **Painel da extensão oficial:** a conversa é ligada à pasta aberta na janela. Escolher a pasta por conversa não é documentado. Por isso as sessões do Ticketree são o CLI (ADR 0004).
- **CLI em terminal integrado:** é o único caminho com pasta de trabalho explícita. Conecta-se ao editor sozinho. Instalar a extensão oficial não põe `claude` no PATH.
- **Opções do CLI (documentadas):** `--add-dir` (pastas adicionais); `--append-system-prompt` e `--append-system-prompt-file` (acrescentam ao prompt padrão); `--name`; `--resume` por id ou nome; `--session-id <uuid>`; `--continue`; texto posicional como primeira mensagem.
- **Onde a extensão procura o CLI (feature 23):** no PATH do processo da extensão (no Windows, com cada extensão de `PATHEXT`) e, depois, nos lugares em que o instalador costuma pô-lo, a partir da pasta pessoal: `~/.local/bin/claude` e `~/.claude/local/claude`; no Windows, `%USERPROFILE%\.local\bin\claude.exe`. Ela só confere que há um arquivo ali; não roda o CLI nem confere a versão. Os lugares comuns são a decisão do dono no grill da feature 23; que o instalador de hoje use exatamente esses caminhos não foi conferido aqui.
- **`--worktree`:** cria um worktree dentro de um repo só. Não serve ao layout de Story e Sub-task e não é usado.

## Instruções e skills

- **Arquivo de instruções:** carrega o da pasta de trabalho e o de todas as pastas acima. Os de subpastas carregam sob demanda. Pasta adicional só carrega com `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`.
- **Skills pessoais:** valem em qualquer pasta.
- **Configuração de projeto:** lida da pasta de trabalho. Em configuração de projeto, permitir e pastas adicionais só valem depois do diálogo de confiança; negar vale na hora.

## Permissões

- **Caminho numa regra:** `//` é absoluto; `/` é relativo à origem da regra; `~/` é a pasta do usuário; sem prefixo é relativo à pasta de trabalho.
- **Precedência:** negar, depois perguntar, depois permitir. Uma regra de permitir não abre exceção numa de negar.
- **Leitura:** não pede aprovação dentro da pasta de trabalho e das pastas adicionais.
- **Limite:** uma regra que nega edição não barra escrita feita pelo shell.

## Hooks

- **Entrada (JSON na entrada padrão):** `session_id`, `cwd`, `transcript_path`, `permission_mode`, `hook_event_name`; em `PreToolUse`, também `tool_name` e `tool_input`.
- **Eventos:** `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PostToolUse`, `Notification`, `Stop`, `SessionEnd`.
- **`Notification`:** cobre pedido de permissão (cerca de 6 segundos esperando aprovação) e ociosidade (cerca de 60 segundos depois de terminar).
- **Bloquear:** código de saída 2, com o motivo na saída de erro, ou JSON com a decisão de negar. Um hook que estoura o tempo não bloqueia.
- **Consequência para os estados:** uma pergunta em texto encerra o turno e dispara `Stop`, igual a "terminou". Não dá para distinguir os dois. Por isso o estado se chama `your turn`.

## De evento para estado

| Evento | Estado da sessão |
|---|---|
| `SessionStart` | `idle` |
| `UserPromptSubmit` | `working` |
| `Notification` de pedido de permissão | `needs permission` |
| `PreToolUse` ou `PostToolUse` depois de um pedido de permissão | `working` |
| `Stop` | `your turn` |
| O usuário traz o terminal da sessão para a frente | `idle` (regra da extensão, não é evento) |
| `SessionEnd`, ou o terminal fechado | `ended` |

## Não confirmado

1. Se os conectores da conta (rastreador de issues, documentos) existem numa sessão do CLI em terminal. Só foram vistos no painel.
2. Se `UserPromptSubmit` entrega o texto do pedido. Dois comportamentos dependem disso: o nome automático da sessão e o aviso de segunda sessão implementando a mesma Sub-task.
3. Se uma regra de edição por caminho, ou a recusa do hook, vale dentro de uma pasta adicional.
4. Se uma regra para `git commit` casa com `git -C <pasta> commit`.
5. Se uma variável passada ao iniciar o CLI chega aos hooks.
6. `--add-dir` com o workspace root, iniciando numa subpasta dele.
7. Se a conversa pode ser retomada depois que o ambiente dorme.
8. O nome exato do campo que diz o tipo de uma `Notification`.
9. Se uma skill que procura o código no clone do repo obedece ao contexto da sessão e usa o worktree.

Um critério de aceitação não pode depender de um item desta lista. A feature que esbarra num deles registra em "Em aberto" o que fazer em cada resultado.

## Referência de organização

O modelo das sessões na árvore veio do Herdr, um gerenciador de terminais para agentes: a Story faz o papel do workspace e cada sessão é um agente dentro dela, com estado visível. Lá os estados são trabalhando, bloqueado, feito e ocioso, o bloqueio sobe para o nível de cima, e o aviso nunca aparece para a aba que já está na frente. O Ticketree copia essas três ideias.
