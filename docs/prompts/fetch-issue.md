# Prompt: buscar uma issue e gravar o issue file

Isto não é uma feature e não entra na fila. A extensão não busca issues e não vai buscar: não há busca automática de issue nem credencial de rastreador dentro dela (ADR 0006). Quem busca é o Claude Code, quando o usuário pede, com este prompt ou com uma skill própria. O resultado é um arquivo Markdown na pasta da Story ou da Sub-task. Ele serve de documentação, e a extensão o lê se existir.

## Quando usar

A pasta já existe, criada pela extensão ou à mão. Sem o issue file, a árvore mostra só a short key. Com ele, mostra o título e o status, e sabe o tipo da issue.

## O que a extensão espera do arquivo

O formato está em `docs/reference/file-formats.md`, na seção "Issue file". A extensão usa a data da primeira linha e os campos `Key`, `Type`, `Parent`, `Status` e `Summary`. O resto é para quem lê.

## O prompt

Rascunho, ainda não testado. Troque o que está entre `<` e `>`.

```text
Fetch the issue <ISSUE LINK OR KEY> from the issue tracker, using the tracker connector available in this session. Read only: never create, edit or comment on anything in the tracker.

Save what you fetched as `ticket.md`:
- a Story, or any other parent issue: `<STORIES FOLDER>/<KEY>/ticket.md`
- a Sub-task: `<STORIES FOLDER>/<PARENT KEY>/<KEY>/ticket.md`. If the parent has no `ticket.md` yet, fetch the parent the same way.

Create the folders if they do not exist. Never write inside a repo folder or a worktree.

Write the file in this order, in English, with the values as fetched:
1. First line: `Fetched from Jira on <YYYY-MM-DD>`
2. One line per field: `**Key:**`, `**Type:**`, `**Parent:**`, `**Status:**`, `**Assignee:**`, `**Sprint:**`, `**Summary:**`. Write `None` for an empty field.
3. The sections `## Description`, `## Acceptance criteria`, `## Comments`, `## Sub-tasks`, `## Links` and `## Attachments` (names only).

If `ticket.md` already exists, replace it and tell me what changed in Status and in Summary.
If you cannot reach the tracker, say so and write nothing. Do not rebuild the issue from memory.
```

## Limites

- Depende de o conector do rastreador existir na sessão do Claude Code. Isso não foi verificado para sessões do CLI em terminal (ver `docs/reference/manual-checks.md`).
- O autor já tem skills que fazem isso no fluxo dele. Este prompt é para quando elas não estiverem à mão, e para quem usar a extensão sem elas.
- Se um dia isto virar uma skill, ela continua fora da extensão.
