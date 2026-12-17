# Validação: 24 validation-run-corrections

Validado pelo dono: não

## Preparar

Use o jeito B de `docs/validation/README.md`, com o exemplo fora do repositório (`docs/validation/README.md`, "Exemplo fora do repositório"): é como a rodada de 2026-12-16 rodou. Fora do exemplo, só o passo 19 usa uma pasta, `/tmp/ticketree-owner-push`, como os roteiros 04 e 11. Faça as partes na ordem, no mesmo exemplo.

- **O exemplo recém-montado:** a parte 1 monta o exemplo e abre a janela logo depois. Feche antes toda janela aberta no exemplo. Se a aba `settings.json` vier com alteração não salva, o passo 3 diz o que fazer com ela, como "Montar o exemplo de novo" de `docs/validation/README.md`.
- **Terminal:** o passo 1 roda na raiz do repositório `ticketree`. Os outros partem da raiz do workspace de exemplo (`~/ticketree-sandbox/workspace`), no terminal **integrado do VS Code** (Terminal, New Terminal). Os remotos ficam em `../remotes`.
- **A janela em foco:** a letra do Git e o redesenho da cor são do VS Code de verdade, e ele relê com a janela do exemplo em foco. Rode os comandos no terminal integrado, que mantém a janela em foco, e não troque de janela durante um passo.
- **Quanto esperar:** a linha e o contador, em cerca de 1 segundo; conte até três antes de dar o passo por errado. A letra do Git, em até dez segundos com a janela em foco. A busca da abertura, em até um minuto depois de abrir a janela.
- **Largura da sidebar:** na largura em que ela abre, a descrição de uma linha pode aparecer cortada no fim, com `…`. Antes da parte 3, alargue a sidebar, arrastando a borda dela, até a descrição de `201 web-app` aparecer inteira: `↓5 · conflict in 2 files ↑2`.
- **O primeiro uso:** a pasta `~/ticketree-sandbox/workspace` pode nunca ter sido aberta, e então o aviso `Ticketree is ready: …` aparece ao abrir a barra do Ticketree (`docs/validation/23-first-run.md`). Feche o aviso e siga.
- **Temas:** a parte 3 pede os dois. Troque em File, Preferences, Theme, Color Theme (ou `Ctrl+K Ctrl+T`). Comece em `Dark Modern`.
- **O canal de saída:** View, Output, e escolha `Ticketree` na lista do canto.
- **Para refazer:** feche a janela do exemplo e comece de novo pelo passo 1.

## Passos

### Parte 1: a busca da abertura no exemplo recém-montado (tema `Dark Modern`)

| # | Faça | Deve aparecer |
|---|---|---|
| 1 | Com toda janela do exemplo fechada, na raiz do repositório `ticketree`: `node scripts/sandbox.ts ~/ticketree-sandbox`. Espere o comando terminar. | O comando termina sem linha de erro. |
| 2 | Logo depois, abra `~/ticketree-sandbox/workspace` numa janela nova e confie na pasta. Clique no ícone do Ticketree na activity bar. Não clique em `Sync all repos`. | A view `Stories` com as Stories `100`, `200` e `300`. |
| 3 | Espere até um minuto e olhe a view `Reference`. | O resumo `4 up to date, 2 need action`. No alto: `admin-tools` com `on a Sub-task branch` e `legacy-reports` com `no access`, as duas em vermelho. Se a aba `settings.json` veio com alteração não salva, feche a aba com "Don't Save", recarregue a janela (`Developer: Reload Window`, na paleta de comandos) e espere de novo até um minuto. Se aparecer `5 up to date, 1 needs action`, sem `legacy-reports`, a busca da abertura não rodou: isso acontece quando outra janela já buscou o exemplo há menos de 15 minutos, esteja ela aberta ou já fechada, por exemplo a que ficou aberta enquanto o exemplo era montado de novo. Os outros cinco repos estão em dia, `legacy-reports` fica fora da conta porque a busca dele falhou, e o `no access` só existe na janela que fez a busca. Não é defeito: é a regra da feature 10. Se `legacy-reports` não aparecer com `no access`, e só nesse caso, clique em `Sync all repos` na view `Stories`. |
| 4 | Olhe o canal `Ticketree`. | Uma linha `{caminho do exemplo}/legacy-reports: fatal: '…/remotes/missing.git' does not appear to be a git repository`, uma vez. |
| 5 | Abra a Story `100` e clique no `play` da `102`. | O seletor `Start 102`, com os seis repos: `docs-site` com `shallow` ao lado e `legacy-reports` com `no access` ao lado. |
| 6 | Aperte Esc. | O seletor fecha, sem aviso. Nada foi criado. |

### Parte 2: a letra do Git e o binário (tema `Dark Modern`)

Retoma, sem todos eles, os passos 12 a 22 de `docs/validation/05-changed-files.md`, com a janela em foco.

| # | Faça | Deve aparecer |
|---|---|---|
| 7 | Abra a Sub-task `101 billing-api`. | Dentro dela, `src/late-fee.test.ts` com `A, 01` e `src/late-fee.ts` com `M, 01`. A descrição de `101` é `↓3 ●2`. |
| 8 | No terminal: `rm z-tickets/ACME-100/ACME-101/billing-api/README.md`. | Em cerca de 1 segundo, sem clicar em nada: a descrição de `101` passa para `↓3 ●3`, e entra a linha `README.md`, com a sigla `01`, antes das outras duas. Em até dez segundos: a letra `D` do Git ao lado da sigla, `D, 01`. |
| 9 | Para desfazer: `git -C z-tickets/ACME-100/ACME-101/billing-api checkout -- README.md`. | Em cerca de 1 segundo: a linha `README.md` some e a descrição volta a `↓3 ●2`. |
| 10 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api mv package.json package.renamed.json`. | Em cerca de 1 segundo: `●3`, e uma linha nova, `package.renamed.json`, com a sigla `01`. Nenhuma linha `package.json`. Em até dez segundos: a letra `R` do Git na linha nova, `R, 01`. |
| 11 | Para desfazer: `git -C z-tickets/ACME-100/ACME-101/billing-api mv package.renamed.json package.json`. Depois renomeie **sem** o git: `mv z-tickets/ACME-100/ACME-101/billing-api/package.json z-tickets/ACME-100/ACME-101/billing-api/package.renamed.json`. | Em cerca de 1 segundo, duas linhas: `package.json` e `package.renamed.json`, e `●4`. Em até dez segundos: a letra `D` do Git em `package.json` e a `U` em `package.renamed.json`. |
| 12 | Para desfazer: `mv z-tickets/ACME-100/ACME-101/billing-api/package.renamed.json z-tickets/ACME-100/ACME-101/billing-api/package.json`. | Em cerca de 1 segundo: as duas linhas somem, e a descrição volta a `↓3 ●2`. |
| 13 | No terminal, crie e comite um binário, e depois altere o do disco: `{ printf '\0'; head -c 599 /dev/urandom; } > z-tickets/ACME-100/ACME-101/billing-api/logo.bin`, `git -C z-tickets/ACME-100/ACME-101/billing-api add logo.bin`, `git -C z-tickets/ACME-100/ACME-101/billing-api -c user.name=Ana -c user.email=ana@example.com commit -q -m "Add the logo" -- logo.bin` e `{ printf '\0'; head -c 79 /dev/urandom; } > z-tickets/ACME-100/ACME-101/billing-api/logo.bin`. | Em cerca de 1 segundo: a linha `logo.bin` entra, e a descrição de `101` é `↓3 ↑1 ●3`. Em até dez segundos: a letra `M` do Git na linha, `M, 01`. |
| 14 | No terminal: `head -c 1 z-tickets/ACME-100/ACME-101/billing-api/logo.bin \| od -An -tx1` e `git -C z-tickets/ACME-100/ACME-101/billing-api show HEAD:logo.bin \| head -c 1 \| od -An -tx1`. | ` 00` nas duas: os dois lados começam com um byte zero. |
| 15 | Clique em `logo.bin`. | Uma aba `logo.bin · 101 (last commit ↔ disk)`. O VS Code mostra o diff como mostra o de qualquer binário (um aviso de que o arquivo é binário, ou o visualizador dele), **sem** texto de caracteres embaralhados. |
| 16 | Para desfazer: `git -C z-tickets/ACME-100/ACME-101/billing-api reset -q --soft HEAD~1` e `git -C z-tickets/ACME-100/ACME-101/billing-api rm -qf logo.bin`. Feche a aba do diff. | Em cerca de 1 segundo: a linha `logo.bin` some e a descrição volta a `↓3 ●2`. |

### Parte 3: a cor do rótulo troca sem recarregar a janela (tema `Dark Modern`, depois `Light Modern`)

Retoma, sem todos eles, os passos 11 a 21 de `docs/validation/11-conflict-preview.md`. Em nenhum passo desta parte recarregue a janela.

| # | Faça | Deve aparecer |
|---|---|---|
| 17 | Feche a Sub-task `101` e abra a Story `200`. | `101 billing-api` com `↓3 ●2` e o rótulo em amarelo (a cor de Atenção). `201 web-app` com `↓5 · conflict in 2 files ↑2` e o rótulo em vermelho (a cor de Erro). `202 shared-types` com `⇣4 from remote`, em amarelo. |
| 18 | No terminal: `git -C z-tickets/ACME-100/ACME-101/billing-api -c user.name=Ana -c user.email=ana@example.com commit -q -m "Note the late fee"`. | Em cerca de 1 segundo: a descrição de `101` vira `↓3 · no conflicts ↑1`. O rótulo continua amarelo. |
| 19 | No terminal: `rm -rf /tmp/ticketree-owner-push && git clone -q ../remotes/billing-api.git /tmp/ticketree-owner-push && cd /tmp/ticketree-owner-push && printf 'export function lateFee(): number {\n  return 1;\n}\n' > src/late-fee.ts && git -c user.name=Owner -c user.email=owner@example.test commit -qam "Charge a flat fee" && git push -q origin HEAD:main && cd -`. | O caminho do workspace de exemplo, do `cd -`. `101 billing-api` continua `↓3 · no conflicts ↑1`, em amarelo: ninguém buscou ainda. |
| 20 | Passe o mouse sobre `101 billing-api` e clique no botão `sync` ("Sync this repo"). Espere a rodada acabar. | Em cerca de 1 segundo depois do fim: a descrição de `101` vira `↓4 · conflict in 1 file ↑1`, e o rótulo `101 billing-api` passa de amarelo a vermelho. **Anote** se o rótulo ficou amarelo com a descrição nova: é o defeito que a feature corrige. Não recarregue a janela aqui; "Se algo estiver errado" diz quando. |
| 21 | No terminal: `echo "// draft" >> z-tickets/ACME-200/ACME-201/web-app/src/invoices/page.tsx`. | Em cerca de 1 segundo, sem clicar em nada: a descrição de `201` passa para `↓5 ↑2 ●1`, e o rótulo `201 web-app` passa de vermelho a amarelo. **Anote** se ficou vermelho. |
| 22 | No terminal: `git -C z-tickets/ACME-200/ACME-201/web-app checkout -- src/invoices/page.tsx`. | Em cerca de 1 segundo: `↓5 · conflict in 2 files ↑2` de novo, e o rótulo volta a vermelho. |
| 23 | Troque para `Light Modern`. Olhe a view `Stories`. | `101` e `201` no vermelho de Erro do tema claro, `202` no amarelo de Atenção, todos legíveis sobre o fundo claro. |
| 24 | Repita o passo 21 e depois o 22. | O rótulo de `201` passa a amarelo com `↓5 ↑2 ●1`, e volta a vermelho com `↓5 · conflict in 2 files ↑2`, no tema claro. |

## Só dá para conferir aqui

O simulador e os testes não provam, e só o VS Code de verdade com a janela em foco mostra (`docs/features/24-validation-run-corrections.md`, "Testing Decisions"):

- A cor do rótulo trocando sem recarregar a janela, nos dois sentidos (passos 20 a 24; passos 16 e 20 de `docs/validation/11-conflict-preview.md`). Os testes conferem o evento de troca de decoração e a cor pedida depois dele; que o VS Code redesenha o rótulo com esse evento só se vê nele.
- A letra do Git em até dez segundos num arquivo apagado, num renomeado com `git mv` e num renomeado sem o git (passos 8, 10 e 11; passos 12, 16 e 18 de `docs/validation/05-changed-files.md`). A letra é do Git do VS Code.
- O aviso de binário no diff de `logo.bin` (passo 15; passo 21 de `docs/validation/05-changed-files.md`). Quem decide o que é binário é o VS Code.
- A busca da abertura numa janela aberta no exemplo recém-montado, com `legacy-reports` em `no access` (passos 1 a 5). Em 2026-12-16 ela não rodou na janela do dono porque outra janela já tinha buscado o exemplo há menos de 15 minutos: os outros cinco repos estavam em dia, `legacy-reports` fica fora da conta porque a busca dele falhou, e o `no access` só existe na janela que fez a busca. Os roteiros 09, 11 e 20 dizem o que fazer se ela não rodar.

## Se algo estiver errado

Anote o número do passo, o que apareceu no lugar do que devia aparecer, e uma captura da tela inteira, com a view `Stories` ou `Reference` visível e a status bar. Se no passo 20 o rótulo ficou amarelo, depois do passo 24 recarregue a janela (`Developer: Reload Window`) e anote se o rótulo de `101` fica vermelho. Num passo de cor, diga o tema e se a janela estava em foco. Se o canal `Ticketree` tiver alguma linha, copie-a.
