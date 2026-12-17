# 24: Validation run corrections

## O que é

A correção do que uma rodada dos roteiros de validação achou em 2026-12-16, com as features 01 a 23 entregues. Um agente rodou os roteiros `04-worktree-status`, `05-changed-files`, `11-conflict-preview` e `20-start-subtask` no VS Code do dono, a pedido dele, com o pacote de teste instalado e o exemplo fora do repositório.

Sobraram um defeito de código, um comportamento a investigar e quatro trechos de roteiro que pedem o que o produto não promete ou que falham por acaso:

1. **Defeito.** O rótulo de uma Sub-task não troca de cor quando passa de Atenção a Erro, ou de Erro a Atenção. O texto da linha e a status bar mudam certo. A cor só acerta ao recarregar a janela.
2. **A investigar.** Em duas janelas abertas logo depois de montar o exemplo, a busca da abertura não rodou, e `legacy-reports` ficou sem `no access`. Os roteiros 09, 11 e 20 contam com essa busca.
3. **Roteiro.** O `05-changed-files` espera a letra do Git "em cerca de 1 segundo". A letra é do Git do VS Code, que demora mais e só relê com a janela em foco.
4. **Roteiro.** O binário do `05-changed-files` é feito com bytes ao acaso e, em cerca de uma rodada a cada dez, o VS Code o abre como texto.
5. **Roteiro.** Na largura padrão da sidebar, a descrição de `201 web-app` aparece cortada, e os roteiros esperam o texto inteiro.
6. **Roteiro.** O `docs/validation/README.md` não diz que o exemplo só pode ser montado de novo com a janela fechada, nem o que fazer quando o `settings.json` volta com alteração não salva.

Depois desta feature, a cor do rótulo acompanha a gravidade sem recarregar a janela, a busca da abertura roda como os roteiros dizem (e eles dizem o que fazer quando ela não roda), e os quatro trechos de roteiro pedem o que o produto faz.

### O que foi visto

Fatos de 2026-12-16, no Mac do dono, com VS Code 1.146.0, git e Node 24, e o pacote de teste montado do commit `88c30ce`. Cada fato diz de onde vem: da tela, do canal de saída, da leitura do código, ou da leitura que um agente fez e que não foi refeita.

O agente só podia clicar: sem teclado, sem passar o mouse e sem trocar de tema. Os comandos dos roteiros rodaram num terminal de fora do VS Code. Por isso os passos de tooltip, de caixa de texto e de tema não foram conferidos, e a janela do exemplo ficou quase sempre sem o foco.

Nenhum commit entre `88c30ce` e `c06f2cb` toca no que está aqui. Nenhuma issue aberta do Paperclip em 2026-12-16 trata destes pontos. A SOF-575 (trocar a pasta das Stories vale na hora) mexe no vigia das Stories, perto do item "A pasta do exemplo trocada com a janela aberta".

**A cor do rótulo.** Tela e leitura do código.

- Roteiro `11-conflict-preview`, passo 16: depois do Sync, a descrição de `101` virou `↓4 · conflict in 1 file ↑1` e a status bar `101 · billing-api · ↓4 · conflict in 1 file ↑1`. O rótulo `101 billing-api` continuou amarelo. O passo espera vermelho.
- Mesmo roteiro, passo 20: com uma alteração local, a descrição de `201` virou `↓5 ↑2 ●1`. O rótulo `201 web-app` continuou vermelho. O passo espera amarelo.
- Numa janela recém-aberta as duas cores estavam certas: `101` e `202` em amarelo, `201` em vermelho.
- `docs/features/11-conflict-preview.md:10`: "Com conflito, passa a Erro, e o rótulo da linha fica na cor de Erro".
- `src/core/row.ts:153` (`coloredAddresses`) guarda só se o endereço tem cor, e `src/core/row.ts:167` (`changedLabelColors`) devolve só os endereços que ganharam ou perderam cor. O endereço é `ticketree:/{id da linha}` (`src/core/row.ts:128`), sem a cor. Uma linha que troca de uma cor para outra não é avisada ao VS Code, que guarda a decoração antiga.
- Achado da leitura: só a view `Stories` tem linha com duas cores possíveis. Na `Reference` e na `Where Am I` a linha tem a cor de Erro ou nenhuma.
- Achado da leitura: `src/core/row.test.ts` cobre ganhar, perder e manter a cor, com linhas que só têm uma cor. `src/vscode/worktree-status.test.ts` vai de sem cor para Atenção. O simulador pede a decoração de novo a cada captura (`sim/host/snapshot.ts`), então nunca tem uma decoração velha guardada, e a captura sai certa.

**A busca da abertura.** Tela e canal de saída.

- `docs/validation/09-sync.md:10` e `docs/validation/20-start-subtask.md:17` dizem que a janela busca os seis repos assim que abre, porque três deles nunca foram buscados, e que é nessa busca que `legacy-reports` fica `no access`.
- Em três janelas abertas segundos depois de montar o exemplo, a view `Reference` mostrou `5 up to date, 1 needs action`, só com `admin-tools on a Sub-task branch`. Nenhuma linha `legacy-reports no access`. O item da status bar mostrava `fetched just now`.
- No seletor de repo do Start (roteiro 20, passos 4 e 17), `docs-site` veio com `shallow` e `legacy-reports` sem nada ao lado.
- Em duas dessas janelas o canal `Ticketree` foi lido depois, no registro que o VS Code guarda. Nenhuma tem a linha `{caminho do exemplo}/legacy-reports: fatal: … does not appear to be a git repository` na abertura. Numa delas a linha só aparece mais tarde, na procura do próprio Start (passo 24), como o passo 25 espera.
- No registro de uma terceira janela da mesma manhã a linha do erro de `legacy-reports` aparece uma vez, depois da linha do `settings.json`. Não deu para dizer de que ação ela veio, e a `Reference` dessa janela também não mostrou `no access` em nenhuma tela lida.
- As duas janelas tinham no canal `{caminho do exemplo}/.vscode/settings.json: unsaved changes` e o aviso `Could not save the workspace settings.` (ver "O `settings.json` com alteração não salva").
- Não se sabe por que a busca não rodou. Não foi vista uma janela aberta num exemplo novo sem o `settings.json` pendente.
- Achado da leitura: a busca da abertura roda quando algum repo que entra na conta nunca foi buscado ou quando a busca mais antiga tem 15 minutos ou mais (`src/core/background-refresh.ts`). Um repo cuja última busca falhou fica fora da conta (`src/core/last-fetch.ts`). O `no access` mora só na memória da janela (`src/vscode/no-access.ts`).

**A letra do Git nos arquivos alterados.** Tela e leitura.

- Roteiro `05-changed-files`, passo 12: com `README.md` apagado sem stage, a linha entrou em primeiro e a descrição virou `↓3 ●3`, mas a linha veio só com a sigla `01`, sem `D`. Depois do `git add` (passo 14), `D, 01`.
- Passo 16: depois do `git mv`, uma linha só, `package.renamed.json`, com `01` e sem `R`. Passo 18: depois do `mv` simples, duas linhas e `●4`, as duas só com `01`, sem `D` nem `U`.
- Roteiro `04-worktree-status`: três arquivos novos numa pasta nova sem versão vieram só com `01`; um arquivo novo na raiz do worktree veio com `U, 01`.
- As telas foram lidas de 3 a 10 segundos depois de cada comando, com a janela sem o foco.
- `docs/features/05-changed-files.md:11`: "A letra do Git (`M`, `A`, `D`) é o VS Code que põe". A extensão só põe a sigla e a cor (`src/vscode/file-decorations.ts`).
- Os passos 12, 16 e 18 do roteiro pedem a letra "em cerca de 1 segundo". O `docs/validation/08-git-letter-in-worktrees.md:15` já manda contar até dez.
- Achado da leitura, não refeito: o Git do VS Code 1.146 espera a janela ficar em foco para reler o estado e pausa 5 segundos depois de cada leitura. Ele dá letra aos quatro casos (apagado sem stage, renomeado, sem versão, arquivo dentro de pasta sem versão).
- Ninguém viu a letra faltar com a janela em foco e mais de dez segundos de espera.

**O binário do roteiro.** Tela, leitura e conta.

- Roteiro `05-changed-files`, passo 21: o clique em `logo.bin` abriu a aba `logo.bin · 101 (last commit ↔ disk)` com texto de caracteres embaralhados dos dois lados. O passo espera o aviso de binário, "**sem** texto de caracteres embaralhados".
- O passo 20 cria o arquivo com `head -c 600 /dev/urandom` e o altera com `head -c 80 /dev/urandom`.
- Achado da leitura, não refeito: o VS Code decide que um arquivo é binário por um byte zero nos primeiros 512 bytes, e abre o diff como binário se um dos lados for.
- Conta: 600 bytes ao acaso não têm byte zero nos primeiros 512 em cerca de 13% das vezes, e 80 bytes em cerca de 73%. Os dois lados saem sem byte zero em cerca de 10% das rodadas.
- A extensão entrega o lado do último commit byte a byte (`src/vscode/open-diff.ts`), como a feature 05 decidiu. Os bytes daquela rodada não foram guardados.

**A descrição cortada.** Tela.

- Na largura em que a sidebar abre, a linha `201 web-app` mostra `↓5 · conflict in 2 file…`, e o `↑2` não aparece. A linha `101` mostra `↓4 · conflict in 1 file…`. A status bar mostra o texto inteiro.
- Os roteiros 04 (passo 1), 11 (passos 1, 12, 16 e 21) e 20 esperam o texto inteiro na linha.

**O `settings.json` com alteração não salva.** Tela e canal de saída.

- O exemplo foi montado de novo com a janela dele aberta. A extensão passou a mostrar toda Sub-task com `no worktree` e a view `Reference` com `No Reference repos configured`, e não voltou sozinha em minutos. Fechar e abrir a janela resolveu.
- Depois disso, toda janela aberta no exemplo recém-montado trouxe a aba `settings.json` com alteração não salva e o aviso `Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.`. O arquivo em disco era o do exemplo novo; a aba trazia um conteúdo antigo, sem os três rótulos dos worktrees.
- O aviso é o que o `DESIGN.md` e a feature 07 descrevem para um `settings.json` aberto com alteração não salva: a extensão nunca salva nem reverte o arquivo.
- O `docs/validation/README.md` não fala de montar o exemplo de novo com a janela aberta, nem da aba que volta pendente.

## Como deve ser

Com as decisões do planejamento (abaixo).

- Uma linha da view `Stories` que muda de gravidade muda de cor na hora, nos dois sentidos, sem recarregar a janela: de Atenção a Erro quando surge o conflito, de Erro a Atenção quando a alteração local esconde a prévia, e de volta.
- Uma troca de cor que o VS Code de verdade não mostraria também não sai certa no simulador nem nos testes: o defeito deste tipo deixa de passar.
- A busca da abertura roda numa janela aberta num exemplo recém-montado, e `legacy-reports` aparece com `no access` na `Reference` e no seletor do Start, com ou sem o `settings.json` pendente. A investigação não reproduziu o problema numa janela sozinha; a segunda rodada de correções achou a causa: outra janela já ter buscado o exemplo há menos de 15 minutos (ver "O que valeu da busca da abertura"). Os roteiros 09, 11 e 20 dizem a causa e o que fazer quando ela não roda.
- O roteiro 05 separa duas esperas: a da linha e do contador (cerca de 1 segundo) e a da letra do Git (até dez segundos, com a janela em foco).
- O binário do roteiro 05 tem um byte zero no começo, na versão do commit e na do disco.
- Os roteiros que leem a descrição inteira de uma linha dizem para alargar a sidebar antes.
- O `docs/validation/README.md` diz que o exemplo só é montado de novo com a janela dele fechada, e que uma aba `settings.json` pendente se descarta antes de começar: fechar a aba com "Don't Save" e recarregar a janela (`Developer: Reload Window`). A aba traz um conteúdo antigo, e salvá-la trocaria o arquivo do exemplo novo, que está no disco, por ele.
- O texto das linhas, dos avisos e dos botões não muda.

## Critérios de aceitação

Cada critério diz onde é verificado.

- [x] `changedLabelColors` devolve o endereço de uma linha cuja cor mudou de Atenção para Erro, e o de uma que mudou de Erro para Atenção, além dos que ganharam ou perderam cor. (teste do núcleo)
- [x] Na camada fina, com o exemplo: depois de um commit novo na default que conflita com `ACME-101` e de um Sync, o evento de troca de decoração traz o endereço da linha `101`, e a decoração pedida para ele tem a cor de Erro. (teste da camada fina, com o sandbox)
- [x] O mesmo no sentido contrário: uma alteração local em `ACME-201` faz o evento trazer o endereço da linha `201`, e a decoração pedida tem a cor de Atenção. (teste da camada fina, com o sandbox)
- [x] O simulador só pede de novo a decoração dos endereços que o evento trouxe. Um cenário que troca `101` de Atenção para Erro mostra o rótulo na cor de Erro. Com a correção de `changedLabelColors` desfeita, esse teste falha. (teste do simulador)
- [x] Numa janela aberta no exemplo recém-montado, a busca da abertura roda: o canal de saída recebe a linha do erro de `legacy-reports`, a `Reference` ganha a linha `legacy-reports` com `no access`, e o seletor de repo do Start mostra `no access` ao lado dele. (teste da camada fina, com o sandbox)
- [x] O mesmo com a gravação das configurações do workspace recusada pelo VS Code. (teste da camada fina)
- [x] `docs/validation/05-changed-files.md`: os passos 12, 14, 16, 18 e 20 separam a espera da linha da espera da letra, e o "Preparar" diz que a letra pede a janela em foco. (revisão do documento)
- [x] `docs/validation/05-changed-files.md`: os comandos do passo 20 criam e alteram um arquivo com um byte zero nos primeiros 512 bytes. (revisão do documento, e o comando conferido no sandbox)
- [x] `docs/validation/04-worktree-status.md`, `11-conflict-preview.md` e `20-start-subtask.md`: o "Preparar" manda alargar a sidebar até a descrição de `201 web-app` aparecer inteira. (revisão do documento)
- [x] `docs/validation/README.md` diz que o exemplo só é montado de novo com a janela fechada, e que a aba `settings.json` pendente se fecha com "Don't Save", seguido de recarregar a janela, sem salvar a aba. (revisão do documento)
- [x] `pnpm test`, `pnpm lint` e `pnpm shot` passam, e nenhuma captura do simulador muda. (verificação do GitHub)

## Decisões já tomadas

- Os achados entram numa feature própria, a pedido do dono em 2026-12-16, como foi com a 07, a 08 e a 13. Ela entra na fila antes das features que ainda estão no backlog.
- A letra do Git é o VS Code que põe (features 05 e 08). Esta feature não desenha letra própria.
- O lado do último commit vai ao VS Code byte a byte (feature 05). Esta feature não decide o que é binário.
- A extensão nunca salva nem reverte o `settings.json` do usuário (feature 07).
- O `no access` não é gravado: recarregar a janela o esquece (feature 09).

## Testing Decisions

- **A troca de cor (núcleo):** linhas com duas cores possíveis, o que os testes de hoje não têm.
- **A troca de cor (camada fina, com o sandbox):** o teste confere o evento e a decoração pedida depois dele, e não só as linhas.
- **O simulador:** guarda a decoração por endereço como o VS Code guarda, para que uma troca não avisada apareça errada na captura.
- **A busca da abertura:** primeiro reproduzir o que foi visto, com o exemplo recém-montado, antes de mudar código.
- **Não se testa:** o desenho da letra do Git, o editor de diff do VS Code e a largura da sidebar.
- **Só o dono testa à mão:** no VS Code de verdade, com a janela em foco: os passos 16 e 20 do roteiro 11 (a cor troca sem recarregar), os passos 12, 16 e 18 do roteiro 05 (a letra aparece em até dez segundos) e o passo 21 (o aviso de binário).

## Decisões do planejamento

O dono decidiu num cartão do planejamento (SOF-580), em 2026-12-16. Onde o cartão contraria o documento, vale o cartão.

1. **Como avisar a troca de cor.** `changedLabelColors` compara a cor de cada endereço nas duas leituras e devolve todo endereço cuja cor não é a mesma. O endereço da linha (`ticketree:/{id da linha}`) não leva a cor: o VS Code usa o id para lembrar a linha aberta e selecionada.
2. **O simulador** guarda a decoração por endereço, como o VS Code, e só pergunta de novo o que o evento de troca trouxe (ou tudo, quando o evento vem sem endereço). Uma troca não avisada sai errada na captura e no teste.
3. **A busca da abertura com a gravação recusada** roda assim mesmo: a gravação recusada avisa, como hoje, e o resto da abertura segue.
4. **A busca da abertura começa por uma reprodução**, também num VS Code de verdade na verificação do GitHub (só o exemplo recém-montado; a gravação recusada fica na camada fina). Para cada resultado, o dono decidiu antes o que se faz:
   - defeito: corrige direto, e os roteiros 09, 11 e 20 não mudam;
   - comportamento previsto (a regra da feature 10 não devia buscar): os roteiros 09, 11 e 20 mandam clicar em `Sync all repos` na view `Stories` antes do primeiro passo, e a regra não muda;
   - não reproduzido: o teste fica como guarda, e os roteiros 09, 11 e 20 dizem "se `legacy-reports` não aparecer com `no access` em até um minuto depois de abrir a janela, anote e clique em `Sync all repos`". A conferência entra em `docs/reference/manual-checks.md`.
5. **A descrição cortada:** só os roteiros mudam, com a ordem de alargar a sidebar. A tela fica igual.
6. **O binário do roteiro 05:** um byte zero no começo das duas versões, com `{ printf '\0'; head -c 599 /dev/urandom; }` para criar e `{ printf '\0'; head -c 79 /dev/urandom; }` para alterar.
7. **A letra do Git que falta em dez segundos com a janela em foco** é falha do passo, anotada como qualquer outra. O roteiro 05 separa a espera da linha e do contador (cerca de 1 segundo) da espera da letra (até dez segundos).
8. **A aba `settings.json` pendente:** fechar com "Don't Save" e recarregar a janela. **Contraria o que este documento dizia** ("se salva antes de começar"): a aba traz o conteúdo antigo, e salvar troca o arquivo novo do disco por ele.
9. **Onde testar:** o núcleo sem interface, a camada fina com o sandbox, o simulador pela captura, e o VS Code de verdade só no teste que já existe na verificação do GitHub.

## O que valeu da busca da abertura (SOF-585 e SOF-588)

**Caso: não reproduzido numa janela sozinha; causa achada na segunda rodada de correções (SOF-608).** A busca da abertura roda nos três testes que o ticket 3 (SOF-585, PR #251) escreveu: na camada fina com o exemplo recém-montado (`src/vscode/opening-fetch.test.ts`), na camada fina com a gravação das configurações recusada, e num VS Code de verdade com o exemplo recém-montado (`test-in-vscode/stories.test.ts`). Eles conferem a linha do erro de `legacy-reports` no canal de saída, `legacy-reports` com `no access` na `Reference` e no seletor de repo do Start. As três suspeitas, descartadas: a gravação recusada não interrompe a abertura (o aviso sai e a busca roda); os repos "nunca buscados" do exemplo contam como tais; a busca não espera o foco da janela. O diagnóstico está no documento `diagnostico` da SOF-585.

Na primeira rodada, o que a rodada de 2026-12-16 viu ficou sem causa: os testes só cobriam uma janela sozinha num exemplo nunca buscado. A PR #254 (SOF-588) fez o que o caso "não reproduzido" pedia: os roteiros 09, 11 e 20 diziam o que fazer quando `legacy-reports` não aparecia com `no access` em até um minuto, a conferência entrou em `docs/reference/manual-checks.md`, e o roteiro da feature (`docs/validation/24-validation-run-corrections.md`) foi escrito.

**A hipótese das duas janelas: confirmada** (SOF-591, SOF-617, PR #262). O exemplo foi montado de novo com a janela anterior aberta, e ela buscou os repos. Na janela seguinte, os cinco repos que respondem foram buscados há segundos, `legacy-reports` fica fora da conta (a busca dele falhou, e o registro dela fica vazio), a última busca é `fetched just now`, a busca da abertura não roda (pela regra da feature 10), e o `no access`, que só vive na memória da janela, não aparece. O teste novo (`src/vscode/opening-fetch.test.ts`) abre uma primeira janela no exemplo recém-montado, espera o fim da busca dela e a desliga; abre uma segunda janela no mesmo exemplo, sem montar de novo, com o `workspaceState` da primeira. Resultado na segunda janela: o item da status bar nunca mostra `Syncing` e vai direto para `fetched just now`, o canal `Ticketree` não recebe a linha do erro de `legacy-reports`, e a `Reference` mostra `legacy-reports` sem `no access`. A guarda morde: com a regra mudada para buscar ao abrir mesmo com a última busca em dia (sem commitar), o teste falha com `Syncing 1 of 6` a `Syncing 6 of 6`. O resultado completo está numa seção nova do documento `diagnostico` da SOF-585.

O que o teste mostra e o que não mostra: o mecanismo explica tudo o que a rodada de 2026-12-16 viu, e é a regra da feature 10 com o registro de busca vazio, e não um defeito. Que havia outra janela que tinha buscado o exemplo naquela hora não foi provado. A regra da busca não mudou. A busca da abertura nos dois testes de antes passou a esperar também o item da status bar de volta ao repouso (`fetched just now`), como o comentário deles já prometia (SOF-592). Os roteiros 09, 11, 20 e 24 e `docs/reference/manual-checks.md` dizem a causa, sem pedir para anotar; o passo continua "clique em `Sync all repos` na view `Stories`". O `workspaceState` guarda o registro da busca mesmo depois de a janela fechar, então a causa vale com a outra janela aberta ou já fechada.

## Entregue

Cinco tickets, todos feitos com a verificação do GitHub verde:

- SOF-584 (PR #252): `changedLabelColors` devolve também a linha que trocou de uma cor para outra. Testes do núcleo (`src/core/row.test.ts`) e da camada fina com o sandbox (`src/vscode/label-color.test.ts`), nos dois sentidos.
- SOF-587 (PR #253): o simulador guarda a decoração por endereço (`sim/vscode/decorations.ts`), com teste e com o cenário da prévia de conflito que troca `101` de Atenção para Erro. `sim/README.md` diz o que a imitação guarda. Nenhuma captura mudou.
- SOF-585 (PR #251): a reprodução da busca da abertura, e a API de teste ganhou `noAccessRepos()` (`src/vscode/start.ts`).
- SOF-588 (PR #254): o caso "não reproduzido", como acima, e o roteiro da feature, com a linha em `docs/validation/README.md` (validado pelo dono: não).
- SOF-586 (PR #250): os roteiros 04, 05, 11 e 20 e o `docs/validation/README.md`: as duas esperas do 05, o binário com byte zero, a sidebar alargada e o exemplo montado de novo com a janela fechada.

Nenhum texto, ícone, cor ou medida de tela mudou, e o `DESIGN.md` e o `GLOSSARY.md` ficam como estão.

## Correções da feature 24 (SOF-608)

Cinco achados da entrega (SOF-594, SOF-591, SOF-590, SOF-593 e SOF-592), aprovados na triagem SOF-607, viraram a feature de correções SOF-608, que não tem documento próprio: o que ela mudou fica aqui. Spec e tickets estão nas issues SOF-608, SOF-609 (planejamento), SOF-616 (PR #261) e SOF-617 (PR #262); o fechamento é a SOF-618. O dono decidiu tudo em 2026-12-17, num cartão do planejamento (SOF-609).

Os achados:

- **SOF-594.** O simulador guardava a falha de uma provedora de decoração e a repetia em toda captura seguinte do endereço, até um aviso de troca. O VS Code não guarda um erro como decoração.
- **SOF-590.** Cinco testes da camada fina montavam, cada um, o mesmo sinal de "não cancelar" e a mesma volta pelas provedoras para pedir a decoração de um endereço; dois juntavam do mesmo jeito os endereços do aviso de troca.
- **SOF-593.** O teste do simulador da prévia de conflito fingia um commit novo na `main` de `billing-api` com um truque sem explicação, e dava `src/fees/rate.ts` como o arquivo em conflito de `ACME-101`, quando o catálogo diz `src/late-fee.ts`.
- **SOF-591.** A hipótese que o diagnóstico da SOF-585 não testou: outra janela ter buscado o exemplo antes (ver "O que valeu da busca da abertura").
- **SOF-592.** O teste da busca da abertura prometia esperar o item da status bar de volta ao repouso e só esperava o `no access`.

Do dono:

1. **A falha não fica guardada.** Quando a provedora lança erro ou rejeita, o simulador esquece a falha e pergunta de novo na captura seguinte (SOF-616).
2. **Uma peça comum substitui as cópias que o achado lista, e nada além.** Ela pergunta na hora, como os testes faziam, sem passar pelo que o simulador guarda, e mora na imitação, junto da decoração guardada.
3. **No teste da prévia de conflito**, o commit novo da `main` é um código fixo numa constante com nome, e o arquivo em conflito é `src/late-fee.ts`.
4. **A hipótese de outra janela ter buscado o exemplo é testada com duas janelas seguidas no mesmo exemplo** (SOF-617). Se confirmar, os roteiros e a lista do que só o dono testa explicam a causa, o passo continua "clique em `Sync all repos`", sem mandar anotar, e a regra da busca não muda. Se descartar, o teste ficaria como guarda e os roteiros não mudariam. Foi confirmada.
5. **O resultado vai para o diagnóstico da SOF-585**, para a lista do que só o dono testa e os roteiros, e, no fechamento, para este documento.
6. **O teste da busca da abertura espera de verdade o item da status bar voltar ao repouso.**
7. **Dois tickets, em paralelo; nada novo para o dono validar; cada correção é provada onde o problema está, sem rede e sem VS Code.**

Do planejamento, por ser fato ou consequência das respostas: a falha trata a provedora como "sem decoração" e segue para a próxima, e duas capturas ao mesmo tempo do mesmo endereço dividem a mesma pergunta; o aviso de troca sem endereço não acrescenta endereço na juntada; o roteiro 24 entrou entre os textos que mudam, porque também dizia que a causa não era conhecida; a segunda janela abre com o `workspaceState` da primeira, como o VS Code dá a uma janela nova no mesmo workspace; o fim da abertura da segunda janela é lido do trabalho dela terminado e do item em repouso, numa espera com limite, sem espera fixa.

Fora do escopo, por decisão do dono: mudar a regra da busca da abertura (por exemplo, buscar tudo ao abrir quando a última busca de um repo falhou); a peça comum nos testes das views Reference e Where Am I e no sinal de "não cancelar" da barra de progresso; fazer os testes da camada fina passarem pelo que o simulador guarda; juntar as decorações de várias provedoras de um endereço na imitação; o teste das duas janelas num VS Code de verdade; um roteiro de validação novo.

Mudou:

- **SOF-616 (PR #261):** `sim/vscode/decorations.ts` (a falha não fica guardada, e `askDecorations` e `listenToChangedAddresses`, com teste em `sim/vscode/decorations.test.ts`), `sim/README.md`, `sim/scenarios/conflict-preview.test.ts` (`MAIN_AFTER_SYNC` e `src/late-fee.ts`) e os cinco testes da camada fina que perderam a cópia. Nenhum teste mudou o que confere. As 56 imagens de `pnpm shot` ficaram idênticas às da `main`.
- **SOF-617 (PR #262):** `src/vscode/opening-fetch.test.ts` (a espera do repouso e o teste das duas janelas), os roteiros 09, 11, 20 e 24 e `docs/reference/manual-checks.md`, que dizem a causa, e o `diagnostico` da SOF-585, com a seção nova.

Nada na extensão (`src/core`, `src/node` e o código da camada fina fora dos testes) mudou. Nenhuma tela, texto, ícone, cor ou medida mudou: `DESIGN.md`, `GLOSSARY.md`, `fixtures/` e o `sim/scenarios` ficaram como estavam (só o teste do cenário da prévia de conflito mudou), e nenhum termo novo entrou no glossário. O roteiro `docs/validation/24-validation-run-corrections.md` continua com "Validado pelo dono: não" e sem passo novo.

## Fora do escopo

- A pasta do workspace apagada e recriada com a janela aberta. Só o exemplo passa por isso, e o roteiro passa a dizer para fechar a janela antes.
- A aba `settings.json` que o VS Code devolve com alteração não salva depois de o arquivo ser recriado. É o VS Code que guarda e devolve a aba.
- Desenhar uma letra própria nos arquivos alterados, ou apressar a do Git do VS Code.
- Decidir pela extensão o que é binário, ou abrir o diff de outro jeito.
- Encurtar ou reordenar os pedaços da descrição de uma linha.
- Os passos de tooltip, de caixa de texto, de paleta e de tema dos quatro roteiros, que a rodada não conferiu.
- As partes de Codespace dos roteiros.
- A validação do dono das features 04 a 23, que continua pendente em `docs/validation/README.md`.

## Depende de

- `04-worktree-status`: as gravidades e a cor do rótulo.
- `05-changed-files` e `08-git-letter-in-worktrees`: os arquivos alterados e a letra.
- `09-sync` e `10-background-refresh`: a busca da abertura e o `no access`.
- `11-conflict-preview`: a passagem de Atenção a Erro.
- `20-start-subtask`: o seletor de repo.
- `07-restricted-mode-and-settings-save`: o aviso da gravação das configurações.
