# Entradas de hook do Claude Code

Cada arquivo é o JSON que um hook recebe na entrada padrão. Os campos `session_id`, `transcript_path`, `cwd`, `permission_mode`, `hook_event_name`, `tool_name` e `tool_input` estão na documentação (ver `docs/reference/claude-code.md`).

Dois campos daqui **não foram confirmados** e existem só para os testes terem com o que trabalhar:

- `prompt`, em `user-prompt-submit.json`: ninguém verificou se o evento entrega o texto do pedido.
- `notification_type` e `message`, nos arquivos `notification-*.json`: a documentação fala em tipos `permission_prompt` e `idle_prompt`; o nome exato do campo não foi conferido.

Código que dependa desses campos precisa funcionar quando eles não vierem.

A sessão dos exemplos nasceu na pasta da Sub-task `ACME-101`. Os dois arquivos `pre-tool-use-edit-*` são o par da cerca: editar o worktree é permitido, editar a Reference não.
