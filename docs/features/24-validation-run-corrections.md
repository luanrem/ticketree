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

Depois desta feature, a cor do rótulo acompanha a gravidade sem recarregar a janela, a busca da abertura roda como os roteiros dizem (ou os roteiros dizem quando ela não roda), e os quatro trechos de roteiro pedem o que o produto faz.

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

Supõe as recomendações de "Em aberto".

- Uma linha da view `Stories` que muda de gravidade muda de cor na hora, nos dois sentidos, sem recarregar a janela: de Atenção a Erro quando surge o conflito, de Erro a Atenção quando a alteração local esconde a prévia, e de volta.
- Uma troca de cor que o VS Code de verdade não mostraria também não sai certa no simulador nem nos testes: o defeito deste tipo deixa de passar.
- A busca da abertura roda numa janela aberta num exemplo recém-montado, e `legacy-reports` aparece com `no access` na `Reference` e no seletor do Start, com ou sem o `settings.json` pendente. Se a investigação mostrar que ela não devia rodar naquele caso, os roteiros 09, 11 e 20 passam a dizer quando roda e o que fazer antes do primeiro passo.
- O roteiro 05 separa duas esperas: a da linha e do contador (cerca de 1 segundo) e a da letra do Git (até dez segundos, com a janela em foco).
- O binário do roteiro 05 tem um byte zero no começo, na versão do commit e na do disco.
- Os roteiros que leem a descrição inteira de uma linha dizem para alargar a sidebar antes.
- O `docs/validation/README.md` diz que o exemplo só é montado de novo com a janela dele fechada, e que uma aba `settings.json` pendente se salva antes de começar.
- O texto das linhas, dos avisos e dos botões não muda.

## Critérios de aceitação

Cada critério diz onde é verificado.

- [ ] `changedLabelColors` devolve o endereço de uma linha cuja cor mudou de Atenção para Erro, e o de uma que mudou de Erro para Atenção, além dos que ganharam ou perderam cor. (teste do núcleo)
- [ ] Na camada fina, com o exemplo: depois de um commit novo na default que conflita com `ACME-101` e de um Sync, o evento de troca de decoração traz o endereço da linha `101`, e a decoração pedida para ele tem a cor de Erro. (teste da camada fina, com o sandbox)
- [ ] O mesmo no sentido contrário: uma alteração local em `ACME-201` faz o evento trazer o endereço da linha `201`, e a decoração pedida tem a cor de Atenção. (teste da camada fina, com o sandbox)
- [ ] O simulador só pede de novo a decoração dos endereços que o evento trouxe. Um cenário que troca `101` de Atenção para Erro mostra o rótulo na cor de Erro. Com a correção de `changedLabelColors` desfeita, esse teste falha. (teste do simulador)
- [ ] Numa janela aberta no exemplo recém-montado, a busca da abertura roda: o canal de saída recebe a linha do erro de `legacy-reports`, a `Reference` ganha a linha `legacy-reports` com `no access`, e o seletor de repo do Start mostra `no access` ao lado dele. (teste da camada fina, com o sandbox)
- [ ] O mesmo com a gravação das configurações do workspace recusada pelo VS Code. (teste da camada fina)
- [ ] `docs/validation/05-changed-files.md`: os passos 12, 14, 16, 18 e 20 separam a espera da linha da espera da letra, e o "Preparar" diz que a letra pede a janela em foco. (revisão do documento)
- [ ] `docs/validation/05-changed-files.md`: os comandos do passo 20 criam e alteram um arquivo com um byte zero nos primeiros 512 bytes. (revisão do documento, e o comando conferido no sandbox)
- [ ] `docs/validation/04-worktree-status.md`, `11-conflict-preview.md` e `20-start-subtask.md`: o "Preparar" manda alargar a sidebar até a descrição de `201 web-app` aparecer inteira. (revisão do documento)
- [ ] `docs/validation/README.md` diz que o exemplo só é montado de novo com a janela fechada, e o que fazer com a aba `settings.json` pendente. (revisão do documento)
- [ ] `pnpm test`, `pnpm lint` e `pnpm shot` passam, e nenhuma captura do simulador muda. (verificação do GitHub)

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

## Em aberto (para o grill)

1. **Como avisar a troca de cor.** `changedLabelColors` passa a comparar a cor de cada endereço, ou o endereço da linha passa a levar a cor. Recomendação: comparar a cor. Mudar o endereço muda o id que o VS Code usa para lembrar a linha aberta e selecionada.
2. **O simulador guarda a decoração.** Hoje ele pede tudo de novo a cada captura, e por isso este defeito passou em todos os testes. Recomendação: guardar por endereço e só pedir de novo o que o evento trouxe. Fato a verificar: quantos cenários dependem de pedir tudo de novo.
3. **Por que a busca da abertura não rodou.** Três suspeitas, nenhuma confirmada: a gravação das configurações que falhou vem antes e interrompe a abertura; os três repos "nunca buscados" do exemplo não contam como tal; ou a busca espera a janela ter o foco. Recomendação: reproduzir num teste com o exemplo recém-montado, com e sem a gravação recusada, e só então decidir se muda o código ou os roteiros.
4. **A busca da abertura depende da gravação das configurações?** Se a suspeita 1 se confirmar. Recomendação: não depende. Uma gravação recusada avisa, como hoje, e o resto da abertura segue.
5. **A descrição cortada.** Mandar alargar a sidebar nos roteiros, ou encurtar o texto da prévia. Recomendação: só os roteiros. O tooltip e a status bar já trazem o texto inteiro, e a ordem dos pedaços é decisão das features 04 e 11.
6. **O comando do binário.** Recomendação: `{ printf '\0'; head -c 599 /dev/urandom; }` para criar e `{ printf '\0'; head -c 79 /dev/urandom; }` para alterar. Fato a verificar no sandbox: o VS Code abre os dois como binário.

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
