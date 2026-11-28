# API do VS Code

O que a API de extensões permite para cada peça do Ticketree, e o limite que importa. Levantado na documentação e no código do VS Code em novembro de 2026.

Marcas: **doc** = está na documentação oficial; **código** = lido no fonte do VS Code, não na doc; **não confirmado** = ninguém verificou. A versão mínima da extensão é a 1.90.

| Assunto | O que vale | Limite que importa | Marca |
|---|---|---|---|
| Decoração de arquivo | `window.registerFileDecorationProvider`; `FileDecoration { badge, tooltip, color, propagate }`. Aparece nas abas e no Explorer. | Sigla de no máximo 2 caracteres. Cor só por `ThemeColor`; cor própria via `contributes.colors`. Sem prioridade: com o Git no mesmo arquivo, as siglas são concatenadas ("M, 01") e só uma cor vence. | doc; o limite da sigla, código |
| Decoração em linha de árvore | Uma linha com `resourceUri` recebe as decorações daquele endereço, inclusive com esquema próprio e um provedor nosso. | Com o caminho real de um arquivo, a linha herda também as decorações do Git. Com esquema próprio: não testado no VS Code de verdade. | código; esquema próprio, não confirmado |
| Rótulo de aba | Configuração `workbench.editor.customLabels.patterns` (objeto de padrão para rótulo), desde a 1.88, ligada por `workbench.editor.customLabels.enabled` (padrão ligado). Variáveis `${filename}`, `${extname}`, `${dirname}`, `${dirname(N)}`. A regra completa está em "A regra do rótulo de aba", abaixo. | Padrão relativo precisa começar pelo nome da pasta do workspace; absoluto começa com `/`. Vários casando: vence o de maior peso, não o mais longo. Rótulo com texto fixo exige um padrão por pasta. Arquivo sem extensão: o `${extname}` fica escrito como está (`Makefile.${extname} · 101`). | doc; a regra exata, código, sem teste |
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

## A regra do rótulo de aba

Lida em `src/vs/workbench/services/editor/common/customEditorLabelService.ts`, em novembro de 2026. **Marca: código, sem teste**: nenhum teste roda no VS Code de verdade, e a imitação (`sim/vscode/tab-label.ts`) só copia o que foi lido. O dono confere o que depende dela (ver `manual-checks.md`).

- **Entram** só as entradas cujo valor é texto e tem pelo menos uma letra ou um dígito (`/[a-zA-Z0-9]/`); as outras são ignoradas.
- **Qual vence:** as entradas são ordenadas pelo peso do padrão, do maior para o menor, e a primeira que casa vale. O peso soma, por trecho entre `/`: `**` vale 1, `*` vale 10, um trecho com `*` ou `?` no meio vale 50, um trecho de texto fixo vale 100; trecho vazio vale 0. Padrões de mesmo peso ficam na ordem da configuração. Por isso `workspace/z-tickets/ACME-100/ACME-101/billing-api/**` vence `workspace/z-tickets/**`.
- **Contra o que casa:** um padrão que começa com `/` casa com o caminho inteiro do arquivo. Qualquer outro casa com `{nome da pasta do workspace}/{caminho dentro dela}` (o nome da pasta, não o caminho no disco), quando o arquivo está numa pasta do workspace; fora de todas, com o caminho do arquivo. O casamento ignora maiúsculas e minúsculas, e `a/**` casa com tudo abaixo de `a`.
- **`${filename}`:** o nome do arquivo até o primeiro ponto, mantendo os pontos do começo. `late-fee.ts` dá `late-fee`; `report.min.js` dá `report`; `.gitignore` dá `.gitignore`.
- **`${extname}`:** tudo o que vem depois do primeiro ponto do nome (tirando os pontos do começo), sem o ponto. `late-fee.ts` dá `ts`; `report.min.js` dá `min.js`.
- **Sem o que trocar:** quando a variável não tem valor (`${extname}` de `Makefile` ou de `.gitignore`), o texto `${extname}` fica no rótulo como está. Com o valor da extensão, `Makefile` sai `Makefile.${extname} · 101`, e não `Makefile. · 101` como a spec supôs. A decisão do dono (um padrão só por worktree) continua valendo; se ele vir isso na validação, vira um ticket de correção.
- Só a configuração do VS Code é lida: o valor mesclado de todos os níveis (para objetos, as chaves de usuário e de workspace se somam). A extensão lê e grava só o nível do workspace.

## Regras que saem daqui

- A extensão declara `engines.vscode` na 1.90 e não usa API mais nova que isso.
- O que está como "não confirmado" não pode ser a única base de um critério de aceitação. O documento da feature diz o que só o dono confere à mão.
- Peça nova da API entra primeiro na imitação (`sim/vscode`), com teste, e só então no produto.
