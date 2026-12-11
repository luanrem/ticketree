# Validação: 14 story links and notes

Validado pelo dono: não

## Preparar

As partes 1 a 4 usam o jeito A ou o B de `docs/validation/README.md`, com o workspace de exemplo. A parte 5 precisa de algo de fora dele: o Codespace do dono, com o endereço do Jira de verdade e o endereço de um doc de verdade.

- **Terminal:** os comandos partem da raiz do workspace de exemplo (`.sandbox/workspace`, ou `~/ticketree-sandbox/workspace` no exemplo fora do repositório). Abra por Terminal, New Terminal. Nos comandos, `S` é a pasta da Story `ACME-100`; defina-a uma vez no terminal: `S=z-tickets/ACME-100`.
- **O que o exemplo tem:** na pasta da Story `ACME-100`, `ticket.md`, `spec.md`, `notes-kickoff.md` e `docs/adr/0001-round-late-fees-per-invoice.md`, além das pastas das Sub-tasks `ACME-101` e `ACME-102`; na `ACME-200`, `ticket.md` e `spec.md`; na `ACME-300`, só `ticket.md`. O exemplo começa sem `ticketree.issueUrlBase` e sem `z-tickets/.ticketree/doc-links.json`.
- **A configuração:** no Explorer, abra `.vscode/settings.json` do workspace de exemplo. Para pôr um valor, acrescente (ou troque) a linha `"ticketree.issueUrlBase": "{valor}",` logo depois da `{` do começo e salve com `Ctrl+S`. Cada gravação é uma mudança da configuração; a tela de configurações (`Ctrl+,`) grava enquanto se digita e daria uma mudança por pedaço do texto.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Ordem:** faça as partes na ordem. A parte 3 grava links que a parte 4 não usa. Para refazer, use **Ticketree on a fresh sandbox** (jeito A) ou monte o exemplo de novo (`node scripts/sandbox.ts ~/ticketree-sandbox`).
- **Temas:** a feature não traz cor nova; comece em `Dark Modern` e troque para `Light Modern` só no passo 42 (File, Preferences, Theme, Color Theme, ou `Ctrl+K Ctrl+T`).
- **O navegador:** os endereços do exemplo (`tracker.example`, `docs.example`) não existem. Nos passos que abrem o navegador, o que conta é o endereço na barra do navegador, não a página. Na primeira vez, o VS Code pode perguntar se abre o site de fora: escolha `Open`.

## Passos

### Parte 1: a linha `Jira` e o `Open in Jira`

O `Open in Jira` também aparece numa Sub-task enquanto o Pull dela roda. Isso é provado pelos testes, e o roteiro não tem passo para isso, porque o Pull do exemplo dura menos de um segundo.

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Clique no ícone do Ticketree na activity bar e abra as Stories `100`, `200` e `300` na view `Stories`. | Dentro de `100`, nesta ordem: `Doc  not set`, `Notes  spec.md · 2 more` (fechada), `101 billing-api` e `102 web-app`. Dentro de `200`: `Doc  not set`, `Notes  spec.md`, `201 web-app` e `202 shared-types`. Dentro de `300`: `Doc  not set` e `301  no worktree`, sem `Notes`. Nenhuma linha `Jira`. |
| 2 | Clique com o botão direito em `101 billing-api`. | Nenhum menu aparece, ou aparece sem `Open in Jira`. Se abriu, feche com `Esc`. |
| 3 | Em `.vscode/settings.json`, ponha `"ticketree.issueUrlBase": "tracker.example/browse/",` e salve. Olhe a view `Stories` e o canal `Ticketree`. | Nenhuma linha `Jira` aparece. No fim do canal, uma linha: `ticketree.issueUrlBase is not an http or https address: tracker.example/browse/`. Nenhum aviso no canto da tela. |
| 4 | Clique com o botão direito em `101 billing-api`. | Nenhum menu aparece, ou aparece sem `Open in Jira`. Se abriu, feche com `Esc`. |
| 5 | Troque o valor para `ftp://tracker.example/` e salve; depois para `https://` e salve. | Nenhuma linha `Jira`. O canal ganha duas linhas, uma por valor: `… is not an http or https address: ftp://tracker.example/` e `… is not an http or https address: https://`. |
| 6 | Troque o valor para `https://tracker.example/browse/` e salve. Olhe a view `Stories` sem clicar nela nem trocar de janela. | Logo, sem recarregar a janela: uma linha `Jira` no começo de cada Story, antes de `Doc`: `Jira  ACME-100`, `Jira  ACME-200` e `Jira  ACME-300`, com o ícone `link-external` (uma seta saindo de uma caixa). O canal não ganha linha nova. |
| 7 | Passe o mouse sobre `Jira  ACME-100` e espere o tooltip. | `https://tracker.example/browse/ACME-100`. Nenhum botão na linha. |
| 8 | Clique em `Jira  ACME-100`. | O navegador abre `https://tracker.example/browse/ACME-100`. |
| 9 | Troque o valor para `https://tracker.example/browse` (sem a barra no fim), salve e clique de novo em `Jira  ACME-100`. | O navegador abre o mesmo endereço do passo 8, com uma barra só antes de `ACME-100`. |
| 10 | Clique com o botão direito em `101 billing-api`. | O menu tem `Open in Jira`, como primeiro item. |
| 11 | Clique em `Open in Jira`. | O navegador abre `https://tracker.example/browse/ACME-101`, a issue da Sub-task, e não a da Story. |
| 12 | Clique com o botão direito em `102 web-app`, que não tem worktree, e clique em `Open in Jira`. | O item está no menu. O navegador abre `https://tracker.example/browse/ACME-102`. |
| 13 | Clique com o botão direito em `202 shared-types` (`⇣4 from remote`). | O menu tem `Open in Jira`. Feche o menu com `Esc`. |
| 14 | Abra a paleta (`Ctrl+Shift+P`) e digite `Jira`, depois `doc link`. | Nenhuma entrada `Ticketree: Open in Jira` nem `Ticketree: Set doc link…`. Feche a paleta com `Esc`. |
| 15 | Troque o valor para `""` (vazio) e salve. | As três linhas `Jira` somem na hora, e o canal não ganha linha nova. Com o botão direito em `101 billing-api`, o menu não tem `Open in Jira`. |
| 16 | Volte o valor para `https://tracker.example/browse/` e salve. | As linhas `Jira` voltam. Deixe assim até o fim. |

### Parte 2: a linha `Doc` e as caixas do "Set doc link…"

| # | Faça | Deve aparecer |
|---|---|---|
| 17 | Passe o mouse sobre `Doc  not set` da Story `100` e espere. | O botão `edit` (um lápis), com o tooltip `Set doc link…`. A linha não tem tooltip próprio. |
| 18 | Clique no lápis. | Uma caixa no alto da janela, com o título `Set doc link of 100`, o texto `Enter the address of the doc.` embaixo e, em cinza dentro da caixa vazia, `https://docs.example/late-fees`. |
| 19 | Digite `docs.example/late-fees`. | Embaixo da caixa: `Enter an http or https address.` |
| 20 | Aperte `Enter`. | A caixa não fecha, e a mensagem continua. |
| 21 | Apague tudo, digite `https://` e aperte `Enter`. | A mesma mensagem, e a caixa não fecha. |
| 22 | Apague tudo e digite `HTTPS://docs.example/late-fees`. | A mensagem some. |
| 23 | Aperte `Enter`. | Uma segunda caixa, com o mesmo título `Set doc link of 100`, o texto `Enter a name for the link, or leave it blank to use the host.` e nada em cinza. |
| 24 | Aperte `Esc`. | As caixas fecham. A linha continua `Doc  not set`, e não existe `z-tickets/.ticketree/doc-links.json` (no terminal: `ls z-tickets/.ticketree`). |
| 25 | Clique na linha `Doc  not set` da Story `100` (não no lápis). | A mesma primeira caixa do passo 18. |
| 26 | Digite `https://docs.example/late-fees`, `Enter`, depois `Late fees design`, `Enter`. | A linha passa a `Doc  Late fees design`. Na Story `200`, `Doc  not set` continua. |
| 27 | Passe o mouse sobre `Doc  Late fees design` e espere o tooltip. Depois clique na linha. | O tooltip `https://docs.example/late-fees`. O clique abre esse endereço no navegador, sem caixa. |
| 28 | No terminal: `cat z-tickets/.ticketree/doc-links.json`. | `{ "version": 1, "links": { "ACME-100": { "url": "https://docs.example/late-fees", "name": "Late fees design" } } }`, com ou sem quebras de linha. |
| 29 | Clique no lápis de `Doc  Late fees design`. | A primeira caixa já vem com `https://docs.example/late-fees`. |
| 30 | Aperte `Enter`. | A segunda caixa já vem com `Late fees design`. |
| 31 | Apague o nome, deixe a caixa vazia e aperte `Enter`. | A linha passa a `Doc  docs.example`, o site do endereço. |
| 32 | Clique no lápis de novo, aperte `Enter` na primeira caixa e olhe a segunda. Aperte `Esc`. | A segunda caixa vem vazia. Depois do `Esc`, a linha continua `Doc  docs.example`. |
| 33 | Clique no lápis, apague o endereço da primeira caixa e aperte `Enter`. | Nenhuma segunda caixa. A linha volta a `Doc  not set`. `cat z-tickets/.ticketree/doc-links.json` mostra o arquivo com `"links": {}`: ele não é apagado. |
| 34 | Grave de novo o link do passo 26 (`https://docs.example/late-fees`, `Late fees design`). Depois: Developer, Reload Window (`Ctrl+Shift+P`, `Reload Window`). | Depois de recarregar, a Story `100` mostra `Doc  Late fees design`, e a `200`, `Doc  not set`. |

### Parte 3: o arquivo dos links estragado

| # | Faça | Deve aparecer |
|---|---|---|
| 35 | No terminal: `cp z-tickets/.ticketree/doc-links.json /tmp/doc-links.json && printf '{ "version": 1, "links": ' > z-tickets/.ticketree/doc-links.json`. | Em cerca de 1 segundo, sem clicar em nada: o aviso de erro `Could not read the doc links.`, com o botão `Show output`. Toda Story mostra `Doc  not set`. |
| 36 | Clique em `Show output`. | O canal `Ticketree` abre. No fim, uma linha que começa com o caminho completo de `doc-links.json`, dois-pontos e o erro de leitura do JSON. |
| 37 | Clique no lápis de `Doc  not set` da Story `100`. | Nenhuma caixa abre. O aviso `Could not read the doc links.` aparece de novo. |
| 38 | No terminal: `cat z-tickets/.ticketree/doc-links.json`. | Ainda `{ "version": 1, "links": `: a extensão não reescreveu o arquivo. |
| 39 | No terminal: `cp /tmp/doc-links.json z-tickets/.ticketree/doc-links.json`. | Em cerca de 1 segundo, sem aviso: a Story `100` volta a `Doc  Late fees design`. |
| 40 | No terminal: `printf '{ "version": 1, "links": { "ACME-100": { "url": " https://docs.example/late-fees ", "name": "Late fees design" } } }\n' > z-tickets/.ticketree/doc-links.json`, com um espaço antes e outro depois do endereço. Espere cerca de 1 segundo, passe o mouse sobre `Doc  Late fees design` e espere o tooltip. Depois clique na linha. | Nenhum aviso. A linha continua `Doc  Late fees design`. O tooltip é `https://docs.example/late-fees`, sem espaços, e o clique abre esse endereço no navegador. |
| 41 | No terminal: `cp /tmp/doc-links.json z-tickets/.ticketree/doc-links.json`. | Nenhum aviso. A linha continua `Doc  Late fees design`. |

### Parte 4: as notas

| # | Faça | Deve aparecer |
|---|---|---|
| 42 | Troque o tema para `Light Modern` e olhe a Story `100`. Depois volte a `Dark Modern`. | Nos dois temas, as linhas `Jira  ACME-100`, `Doc  Late fees design` e `Notes  spec.md · 2 more` legíveis, com os ícones `link-external`, `link-external` e `note`, e sem cor própria. |
| 43 | Abra a linha `Notes` da Story `100`. | Três linhas, nesta ordem: `spec.md`, `docs/adr/0001-round-late-fees-per-invoice.md` e `notes-kickoff.md`, cada uma com o ícone do tipo do arquivo, sem descrição nem botão. `ticket.md` não está na lista. |
| 44 | Abra a linha `Notes  spec.md` da Story `200`. | Uma linha só: `spec.md`. |
| 45 | Clique uma vez em `notes-kickoff.md`. | O arquivo abre na coluna ativa, numa aba de prévia (o nome da aba em itálico). |
| 46 | Clique uma vez em `spec.md` da Story `100`. | `spec.md` abre na mesma aba de prévia, no lugar de `notes-kickoff.md`. |
| 47 | No terminal: `printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' \| base64 -d > $S/diagram.png`. | Em cerca de 1 segundo: a linha `Notes` da Story `100` passa a `spec.md · 3 more`, e `diagram.png` aparece logo depois de `spec.md`, antes de `docs/adr/…`, com o ícone de imagem. |
| 48 | Clique uma vez em `diagram.png`. | A imagem abre no visualizador de imagem do VS Code, numa aba de prévia, e não como texto. |
| 49 | No terminal: `mkdir -p $S/docs/adr/deep/deeper && printf '# Late fee cap\n' > $S/docs/adr/deep/deeper/0002-late-fee-cap.md`. Não clique na janela: o terminal é do próprio VS Code. | Em cerca de 1 segundo, sem a janela perder o foco: `docs/adr/deep/deeper/0002-late-fee-cap.md` aparece em `Notes`, logo depois de `docs/adr/0001-round-late-fees-per-invoice.md`, e a linha passa a `spec.md · 4 more`. |
| 50 | No terminal: `mkdir -p $S/tickets $S/.obsidian && printf 'draft\n' > $S/tickets/01-draft.md && printf '{}\n' > $S/.obsidian/app.json && printf 'x' > $S/.DS_Store`. | `tickets/01-draft.md` aparece no fim da lista, e a linha passa a `spec.md · 5 more`. Nem `.obsidian/app.json` nem `.DS_Store` aparecem. |
| 51 | No terminal: `cp $S/ACME-101/billing-api/src/late-fee.ts /tmp/late-fee.ts && printf '// draft\n' >> $S/ACME-101/billing-api/src/late-fee.ts && printf 'x\n' > $S/ACME-101/billing-api/scratch.md`. | Nada de `ACME-101` entra em `Notes`, que continua `spec.md · 5 more`. |
| 52 | No terminal: `rm -r $S/docs/adr/deep $S/tickets $S/diagram.png $S/.obsidian $S/.DS_Store $S/ACME-101/billing-api/scratch.md && cp /tmp/late-fee.ts $S/ACME-101/billing-api/src/late-fee.ts`. | Em cerca de 1 segundo: as três notas somem, e a linha volta a `spec.md · 2 more`. A Sub-task `101` volta à descrição que tinha antes do passo 51. |
| 53 | No terminal: `ln -s .. $S/docs/self`, um atalho de pasta que aponta para a própria Story. Olhe a `Notes` da Story `100` e o canal `Ticketree`. Depois: `rm $S/docs/self`. | Em cerca de 1 segundo, ou na próxima leitura, a `Notes` da Story `100` continua `spec.md · 2 more`, com as mesmas três notas do passo 43. Nada de `docs/self` aparece. O canal `Ticketree` não ganha linha, e nenhum aviso aparece. |

### Parte 5: no Codespace, com o Jira e o doc de verdade

| # | Faça | Deve aparecer |
|---|---|---|
| 54 | No Codespace, com o pacote de teste instalado, ponha na configuração `ticketree.issueUrlBase` do workspace o endereço-base das issues do seu Jira (o endereço de uma issue sem a chave no fim). | Cada Story ganha a linha `Jira` com a chave dela. |
| 55 | Clique em `Jira` de uma Story. | O navegador da sua máquina abre a issue certa no Jira. **Anote** se o VS Code perguntou antes de abrir, e se o Jira pediu login. |
| 56 | Clique com o botão direito numa Sub-task e clique em `Open in Jira`. | O navegador abre a issue da Sub-task. |
| 57 | Grave, com o lápis da linha `Doc` da mesma Story, o endereço do doc de verdade dela, e clique na linha. | O navegador abre o doc. |

## Só dá para conferir aqui

O que o simulador e os testes não provam. Tirado de "Decisões de teste" da spec da feature e de `docs/reference/manual-checks.md`:

- **Abrir a issue e o doc de verdade a partir do Codespace** (passos 54 a 57): os testes só conferem o endereço pedido; o navegador abrindo e o endereço existindo ficam aqui.
- **As duas caixas do "Set doc link…" no VS Code de verdade** (passos 18 a 33): o texto em cinza na caixa vazia, a mensagem de erro embaixo da caixa, a caixa que não fecha com a recusa e o `Esc` que cancela tudo. A imitação guarda o que cada caixa recebeu, não como o VS Code a desenha.
- **A nota abrindo em aba de prévia e a imagem no visualizador de imagem** (passos 45 a 48): os testes conferem o pedido `vscode.open` com `preview: true`; o editor que o VS Code escolhe para cada tipo de arquivo só se vê aqui.
- **O `Open in Jira` no botão direito** (passos 2, 4, 10 a 13 e 15): o simulador não desenha o menu de contexto, e o `when` com a chave `ticketree.issueUrlBaseValid` é avaliado pelo VS Code de verdade.
- **A nota nova numa subpasta funda aparecendo sem tirar o foco da janela** (passo 49): o vigia de arquivos de verdade, com o padrão `**` da pasta das Stories.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, o tema em uso, e uma captura da tela. Cole também as linhas do canal `Ticketree` (View, Output) e, nas partes 2 e 3, a saída de `cat z-tickets/.ticketree/doc-links.json`. Nos passos 6, 15, 35, 39, 40, 47, 49, 50, 52 e 53, anote se a árvore mudou sozinha ou só quando a janela voltou a ter foco.
