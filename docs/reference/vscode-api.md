# API do VS Code

O que a API de extensões permite para cada peça do Ticketree, e o limite que importa. Levantado na documentação e no código do VS Code em novembro de 2026.

Marcas: **doc** = está na documentação oficial; **código** = lido no fonte do VS Code, não na doc; **não confirmado** = ninguém verificou. A versão mínima da extensão é a 1.90.

| Assunto | O que vale | Limite que importa | Marca |
|---|---|---|---|
| Decoração de arquivo | `window.registerFileDecorationProvider`; `FileDecoration { badge, tooltip, color, propagate }`. Aparece nas abas e no Explorer. | Sigla de no máximo 2 caracteres. Cor só por `ThemeColor`; cor própria via `contributes.colors`. Sem prioridade: com o Git no mesmo arquivo, as siglas são concatenadas ("M, 01") e só uma cor vence. | doc; o limite da sigla, código |
| Decoração em linha de árvore | Uma linha com `resourceUri` recebe as decorações daquele endereço, inclusive com esquema próprio e um provedor nosso. | Com o caminho real de um arquivo, a linha herda também as decorações do Git. Com esquema próprio: não testado no VS Code de verdade. | código; esquema próprio, não confirmado |
| Rótulo de aba | Configuração `workbench.editor.customLabels.patterns`, desde a 1.88. Variáveis `${filename}`, `${extname}`, `${dirname}`, `${dirname(N)}`. | Padrão relativo precisa incluir o nome da pasta do workspace; absoluto começa com `/`. Vários casando: vence o mais longo. Rótulo com texto fixo exige um padrão por pasta. Arquivo sem extensão: não confirmado. | doc; o casamento exato, código, sem teste |
| Somente leitura | Configurações `files.readonlyInclude` e `files.readonlyExclude`, desde a 1.79. Mostra cadeado na aba. | Vale só para o editor e o Explorer: terminal, git e agentes continuam escrevendo. O usuário destrava por comando. | doc |
| Gravar configuração | `WorkspaceConfiguration.update(chave, valor, ConfigurationTarget.Workspace)`. | A extensão precisa lembrar quais entradas são dela, para não apagar as do usuário. | doc |
| Árvore | `TreeItem.description`; `TreeItemLabel.highlights`; botões de linha por `view/item/context` com `"group": "inline"`, filtrados por `viewItem`; botões de título por `view/title`; `TreeView.badge`, `.message`, `.description`; `contributes.viewsWelcome`; `new ThemeIcon(id, new ThemeColor(...))`. | O contador só aceita número. O texto de boas-vindas só aparece com a árvore vazia. Botão de linha é só ícone, com tooltip. Não há API para cor de um pedaço do texto. | doc |
| Vigia de arquivos | `workspace.createFileSystemWatcher(new RelativePattern(pastaDoWorkspace, glob))`, com `onDidCreate`, `onDidChange` e `onDidDelete`. O glob aceita `*`, `**`, `?` e `{a,b}`. | Uma string só vigia dentro do workspace; o `RelativePattern` é o jeito preferido. O que a configuração `files.watcherExclude` exclui não avisa. Os avisos chegam em rajada. A entrada `.git` de um worktree é um arquivo e não está nessa exclusão por padrão. | doc; o aviso de um worktree recém-criado, não confirmado |
| Status bar | `window.createStatusBarItem(alinhamento, prioridade)`; texto com `$(ícone)`; `.color`, `.backgroundColor`. | Fundo só em `statusBarItem.warningBackground` e `errorBackground`. A cor vale para o item inteiro. Do lado esquerdo, prioridade maior fica mais à esquerda; a extensão usa uma prioridade negativa para ficar depois dos itens do VS Code, e a posição exata entre eles ninguém conferiu. | doc; a posição, não confirmado |
| Arquivo ativo | `window.onDidChangeActiveTextEditor`; `window.tabGroups.activeTabGroup.activeTab.input`; `tabGroups.onDidChangeTabs`. | O primeiro só cobre editor de texto e dispara com `undefined`. Para diff, usar a entrada da aba: `TabInputTextDiff.modified` é o lado da direita. `TabInputText`, `TabInputCustom` (imagem) e `TabInputNotebook` têm `uri`; terminal e página web não têm arquivo. | doc |
| Pastas do workspace | `workspace.updateWorkspaceFolders`. | Reinicia o host de extensões; no navegador recarrega a janela. Não usar para trocar de contexto. | código |
| API do Git embutido | `extensions.getExtension('vscode.git')`. | Só traz os repositórios que o Git abriu; não acha worktree em pasta funda. Não é usada (ADR 0008). | doc |
| Terminal | `window.createTerminal({ name, cwd, color, iconPath, location })`; `Terminal.sendText`. | A cor pinta só o ícone. `sendText` não devolve resultado. `location` com coluna do editor: visto em espelhos da API, não na página oficial. Trocar o nome de um terminal aberto: não confirmado. | doc; `location`, não confirmado |
| Filtro da busca | Não há API. Só gravando `files.exclude` ou `search.exclude`. | Fica gravado mesmo se a extensão parar. O efeito na busca e na abertura rápida não foi confirmado. | não confirmado |
| Rodar em Codespace | `"extensionKind": ["workspace"]`. | Roda no desktop e no navegador. A instalação documentada é "Install from VSIX…", à mão. | doc |
| Teste dentro do VS Code | `@vscode/test-cli` sobre `@vscode/test-electron`. | Só Mocha. Em Linux sem tela, `xvfb-run -a`. Baixa o VS Code: só roda na verificação do GitHub. | doc |
| Worktree no Source Control nativo | Existe desde a 1.103. | Como os worktrees do Ticketree aparecem ali: não confirmado. | doc; o efeito, não confirmado |

## Regras que saem daqui

- A extensão declara `engines.vscode` na 1.90 e não usa API mais nova que isso.
- O que está como "não confirmado" não pode ser a única base de um critério de aceitação. O documento da feature diz o que só o dono confere à mão.
- Peça nova da API entra primeiro na imitação (`sim/vscode`), com teste, e só então no produto.
