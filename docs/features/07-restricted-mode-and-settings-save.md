# 07: Restricted Mode and settings save

## O que é

A correção de dois defeitos que o dono achou em 2026-11-30, ao instalar o pacote de teste e abrir o workspace de exemplo pela primeira vez. Os dois acontecem no primeiro contato da extensão com um workspace, e os dois deixam o usuário sem saber o que fazer.

1. **A extensão some em Restricted Mode.** O VS Code abriu a pasta em Restricted Mode. O ícone do Ticketree não apareceu na activity bar e nada explicou por quê. O dono perguntou onde estava o ícone.
2. **A gravação das configurações falha com o arquivo não salvo.** Logo depois de o dono confiar na pasta, saiu o aviso `Could not save the tab labels.` e o canal de saída encheu de linhas iguais. Duas abas `settings.json` estavam abertas com a marca de alteração não salva. Os rótulos e os cadeados só foram gravados depois que o dono salvou o arquivo.

Depois desta feature, quem abre uma pasta não confiável vê o Ticketree dizer que está desligado e como ligar. Quem tem o arquivo de configurações do workspace com alteração não salva recebe um aviso que diz o que fazer, e a gravação acontece sozinha quando o arquivo é salvo.

### O que foi visto

Fatos de 2026-11-30, no VS Code 1.146.0 de desktop do dono (macOS), com o pacote gerado do commit `95343f6`. Vêm das capturas de tela dele e do log do VS Code.

Restricted Mode:

- O manifesto não declara `capabilities.untrustedWorkspaces`. Pela documentação, uma extensão assim é tratada como sem suporte e fica desligada em Restricted Mode (`docs/reference/vscode-api.md`).
- Na janela em Restricted Mode, o log do host de extensões não tem ativação do Ticketree, nem do Git do próprio VS Code.
- Depois do `Trust`, o Ticketree foi ativado por `onStartupFinished`, na mesma janela, sem recarregar.

Gravação:

- A primeira linha do canal `Ticketree` foi a de `files.readonlyInclude`: `Unable to write into workspace settings because the file has unsaved changes. Please save the workspace settings file first and then try again.` A gravação de `workbench.editor.customLabels.patterns`, que vem antes dela, não deixou linha de erro. Logo depois da primeira gravação da própria extensão, o arquivo de configurações do workspace já estava com alteração não salva.
- Daí em diante, cada leitura repetiu as duas linhas, a dos rótulos e a dos cadeados: 21 linhas em cerca de um minuto.
- Duas abas `settings.json` apareceram no editor com a marca de alteração não salva. O dono não relatou tê-las aberto.
- O host de extensões reiniciou duas vezes nesse minuto. O motivo não foi apurado.
- O dono tem `editor.formatOnSave` ligado e um formatador de JSON instalado.
- Depois que o dono salvou o `settings.json`, não houve mais linha de erro, e o arquivo ficou com as duas configurações.

A causa do arquivo não salvo não foi achada. Não se sabe se foi a primeira gravação da extensão que o deixou assim, nem que papel tiveram o formatador ao salvar e o reinício do host. O teste que roda dentro do VS Code, na verificação do GitHub, grava as duas configurações sem erro: lá o defeito não aparece.

## Como deve ser

- O manifesto declara `capabilities.untrustedWorkspaces` com `supported: 'limited'` e o motivo de a extensão precisar de confiança.
- Em Restricted Mode, o ícone do Ticketree aparece na activity bar. As três views, `Where am I`, `Stories` e `Reference`, não têm linhas: mostram o texto de view vazia de Restricted Mode e o botão que leva à tela de confiança do VS Code (C10 do `DESIGN.md`).
- Em Restricted Mode a extensão não lê a Stories folder, não roda `git`, não grava arquivo nem configuração, não cria vigia, e não mostra item de status bar, contador nem aviso. Exceção, desde as correções da feature 18 (SOF-452): o clique nas setas `sync` do título da view `Stories`, ou em `Ticketree: Sync all repos` na paleta, mostra o aviso do Restricted Mode (C11 do `DESIGN.md`); sem clique, nenhum aviso.
- Quando a pasta passa a ser confiável, a extensão liga inteira na mesma janela, sem recarregar: as views ganham as linhas e o texto de Restricted Mode some.
- Numa pasta confiável desde o começo, nada muda.
- A extensão nunca deixa, por conta própria, o arquivo de configurações do workspace com alteração não salva. A segunda gravação só começa quando a primeira terminou de fato.
- Quando o VS Code recusa a gravação porque o arquivo de configurações do workspace tem alteração não salva, o aviso diz o que fazer. Um aviso só serve às duas configurações, e a extensão não tenta a segunda na mesma passada.
- Esse aviso sai uma vez, e não a cada leitura, enquanto a causa durar. O canal de saída recebe uma linha, e não uma por leitura.
- Enquanto o arquivo segue sem salvar, a extensão não grava as configurações nem o registro da state folder. As leituras continuam e guardam a última leitura de cada lado.
- A extensão tenta de novo sozinha quando o arquivo de configurações do workspace é salvo, sem esperar a próxima leitura da árvore, e grava com a última leitura de cada lado. Se o arquivo deixa de estar não salvo sem ser salvo (fechado sem salvar, alteração desfeita), a leitura seguinte grava como hoje.
- A extensão nunca salva nem descarta um arquivo que o usuário está editando.
- As outras falhas de leitura e de gravação continuam como o C11 descreve hoje.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério diz onde é verificado. A captura do simulador serve de apoio a quem revisa.

- [x] O manifesto declara `capabilities.untrustedWorkspaces` com `supported` igual a `limited` e uma `description` não vazia. (teste da camada fina, no manifesto)
- [x] O manifesto declara, para as views `ticketree.whereAmI`, `ticketree.stories` e `ticketree.reference`, o texto de Restricted Mode e o botão, condicionados à chave de contexto `isWorkspaceTrusted`. O texto `No Reference repos configured.` passa a valer só com o workspace confiável. (teste da camada fina, no manifesto)
- [x] Com o workspace não confiável, a ativação não chama nenhuma porta de disco nem de `git`, não cria vigia, item de status bar nem contador, não grava configuração e não mostra aviso. (teste da camada fina, com a imitação do `vscode` dizendo que o workspace não é confiável)
- [x] Com o workspace não confiável, as três views não têm linhas e não têm `TreeView.message`. (teste da camada fina)
- [x] Quando a imitação dispara o evento de confiança concedida, a extensão faz a primeira leitura e as views passam a ter as linhas do sandbox, sem nova ativação. (teste da camada fina)
- [x] Com o workspace confiável desde o começo, os testes das features 01 a 03 continuam passando sem alteração de resultado. (os testes que já existem)
- [x] O simulador tem o cenário `restricted-mode`, e `pnpm shot` grava as duas imagens dele, com as três views mostrando o texto e o botão. (captura do simulador)
- [x] Com a gravação das duas configurações recusada por arquivo com alteração não salva em três leituras seguidas, sai um aviso só, com o texto desse caso, e o canal de saída recebe uma linha só. (teste da camada fina)
- [x] Depois dessa recusa, quando a imitação avisa que o arquivo de configurações do workspace foi salvo, a extensão grava as duas configurações sem nova leitura da árvore. Um aviso novo só sai se a gravação for recusada de novo. (teste da camada fina)
- [x] Uma falha de gravação por outro motivo continua dando `Could not save the tab labels.` ou `Could not save the Reference locks.` a cada leitura, com o botão `Show output`. (teste da camada fina)
- [x] A extensão não pede para salvar nem para reverter nenhum documento. (teste da camada fina)
- [x] No VS Code de verdade, com o sandbox e `editor.formatOnSave` ligado, depois da ativação o `.vscode/settings.json` do workspace tem as duas configurações e nenhum documento aberto está com alteração não salva. (teste dentro do VS Code, na verificação do GitHub)

## Decisões já tomadas

- Os dois defeitos entram numa feature só, própria, a pedido do dono em 2026-11-30.
- A interface é só nativa (ADR 0002): o texto de Restricted Mode usa a peça de view vazia, e não uma tela própria.
- A extensão lê e grava só o nível do workspace das duas configurações, e grava uma de cada vez (features 02 e 03).
- A extensão só toca nas entradas que ela mesma registrou em `vscode-settings.json` (features 02 e 03).

## Testing Decisions

- **Manifesto (camada fina):** o teste do manifesto confere a declaração de confiança (`supported: 'limited'`, a `description` exata, sem `restrictedConfigurations`) e os textos de view vazia das três views, com a condição de cada um.
- **Confiança (camada fina):** a imitação do `vscode` ganhou `workspace.isTrusted`, `workspace.onDidGrantWorkspaceTrust` e a chave de contexto `isWorkspaceTrusted`, com teste, antes do produto (regra 8 do `CLAUDE.md`). Os testes ligam a extensão com o workspace não confiável e depois disparam o evento. O portão está em `src/vscode/start.ts`.
- **Recusa por arquivo não salvo (núcleo):** a decisão de gravar ou esperar (`shouldWriteSettings`) e o aviso novo, testados por tabela em `src/core/workspace-settings.test.ts`.
- **Recusa por arquivo não salvo (camada fina):** a imitação ganhou `workspace.textDocuments` com `isDirty`, `workspace.onDidSaveTextDocument`, a recusa do `update` de uma configuração combinada com o documento não salvo, e o registro de qualquer pedido de salvar ou reverter, para o teste conferir que não houve.
- **Reprodução (teste dentro do VS Code):** o teste que já grava as configurações no sandbox roda com `editor.formatOnSave` ligado, numa pasta de usuário própria do teste (`scripts/test-in-vscode.ts` e `.vscode-test.mjs`), sem mudar o sandbox que o dono usa, e confere que nenhum documento fica com alteração não salva, na hora e 2 segundos depois. O defeito de 2026-11-30 não apareceu lá, no VS Code 1.148: o que vale é o roteiro do dono.
- **Simulador:** desenha o texto de view vazia com condição e uma view declarada sem provedor, no cenário `restricted-mode`.
- **Não se testa:** a tela de confiança do VS Code e o formatador de terceiros.
- **Só o dono testa à mão:** o roteiro está em `docs/validation/07-restricted-mode-and-settings-save.md` e as pendências em `docs/reference/manual-checks.md`: abrir o workspace de exemplo numa pasta ainda não confiável e ver o ícone, o texto e o botão nas três views; clicar no botão e ver a tela de confiança; confiar e ver as views encherem sem recarregar; ver a frase na tela de Extensions; repetir a primeira abertura com `editor.formatOnSave` ligado e conferir que não sai aviso de gravação e que nenhuma aba `settings.json` aparece sozinha; abrir o `.vscode/settings.json` do workspace, digitar sem salvar, provocar uma leitura e ver um aviso só, com a gravação acontecendo ao salvar.

## Decisões do planejamento

O planejamento (SOF-85) respondeu os nove itens que estavam em aberto e as escolhas que o documento não fazia. O dono decidiu em dois cartões de perguntas em 2026-12-01 e seguiu a recomendação em todas as respostas. Nada da feature tinha sido implementado antes dos cartões, então nenhuma resposta gerou ticket de correção.

Restricted Mode:

1. **Ligada com limite (era o item 1):** `supported: 'limited'`. O ícone aparece, as views explicam, e nada mais funciona.
2. **A árvore de Stories fica vazia** até a pasta ser confiável (item 2): nada é lido antes.
3. **A view `Where am I`,** que o documento não citava, mostra o mesmo texto e o mesmo botão que `Stories` e `Reference`.
4. **Textos (item 3):** `Ticketree is off in Restricted Mode.` nas três views e, na linha de baixo, o botão `Manage Workspace Trust`, que abre a tela de confiança do VS Code com o comando `workbench.trust.manage` (item 4: o id é o que o próprio VS Code usa no texto de view vazia do Source Control). Na `description` do manifesto: `Ticketree runs git in the repos of this workspace and writes workspace settings.`
5. **Plano B (item 5):** se, na conferência do dono, o texto não aparecer nas views pelo `viewsWelcome` com `!isWorkspaceTrusted`, a correção é `TreeView.message`, posto pela extensão, sem botão, num ticket de correção.
6. **Nenhuma configuração do Ticketree fica marcada como restrita** (`restrictedConfigurations` ausente).
7. **O portão da ativação:** com o workspace confiável a ativação é a de hoje; sem confiança ela só espera `workspace.onDidGrantWorkspaceTrust` e então liga inteira, uma vez. Até lá não cria canal de saída, provedor de view, vigia, decoração, item de status bar nem comando, e não chama porta de disco nem de `git`. Com `security.workspace.trust.enabled` em `false`, o VS Code diz confiável e a extensão liga. Emenda das correções da feature 18 (SOF-452): antes da confiança, a extensão registra só os comandos que o VS Code ainda mostra (hoje, `ticketree.syncAll`), e só para mostrar o aviso do Restricted Mode; na confiança, eles saem antes de o resto ligar. Ver `docs/features/18-add-story.md`.
8. **As views sem provedor:** sem provedor registrado e sem `TreeView.message`, o VS Code mostra o `viewsWelcome` da view.
9. **`No Reference repos configured.`** ganha o `when` `isWorkspaceTrusted`, para os dois textos não aparecerem juntos.

Gravação das configurações:

10. **Um aviso só (item 6):** com a gravação recusada pelo arquivo não salvo, sai um aviso para as duas configurações, uma vez, até a gravação passar, e a extensão não tenta a outra configuração na mesma passada.
11. **Como reconhece (item 7):** pelo `.vscode/settings.json` da primeira pasta do workspace aberto com alteração não salva (`workspace.textDocuments`, `isDirty`), e não pelo texto do erro, que muda com o idioma do VS Code.
12. **Para de tentar e tenta ao salvar:** enquanto o arquivo segue sem salvar, a extensão não grava as configurações nem o registro da state folder; ao receber `onDidSaveTextDocument` daquele arquivo, grava com a última leitura de cada lado, na mesma fila das outras gravações. Se o arquivo deixa de estar não salvo sem ser salvo, a leitura seguinte grava como hoje.
13. **O texto do aviso:** `Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.`, com o botão `Show output`. A linha do canal de saída é `{caminho do .vscode/settings.json}: unsaved changes`, com o caminho absoluto.
14. **Nunca salvar nem descartar (item 8):** a extensão não pede para salvar nem para reverter documento nenhum, mesmo quando a alteração não salva parece ser dela.
15. **Causa não achada (item 9):** a feature é entregue com o aviso e a nova tentativa ao salvar, e a causa fica em `docs/reference/manual-checks.md` como pendência conhecida. É o que aconteceu: o teste dentro do VS Code, com `editor.formatOnSave` ligado, não reproduziu o defeito.
16. **Onde testar:** o manifesto e a camada fina com a imitação do VS Code, a tela no cenário `restricted-mode`, a reprodução no teste dentro do VS Code, e o que só o dono confere no roteiro.

Consequências diretas das respostas:

- A decisão de gravar ou esperar é do núcleo (`shouldWriteSettings`, e `waitsForSave` no resultado de `syncWorkspaceSettings`); a camada fina só guarda o valor que o núcleo devolve e diz a ele se o arquivo está não salvo, no momento da recusa.
- Os textos de tela entraram no `DESIGN.md`: o C10 (Restricted Mode e a condição da `Reference`) e o C11 (o erro das configurações do workspace com o arquivo não salvo).
- Os termos novos entraram no `GLOSSARY.md`: Restricted Mode, Workspace trust e Workspace settings file.

Escolhas que o dono pode pedir para trocar:

- O botão `Manage Workspace Trust` e o texto nas três views dependem de o `isWorkspaceTrusted` valer num `viewsWelcome` de extensão, que a documentação do VS Code não mostra. Só o dono confere; se não valer, vale o plano B (decisão 5).

## Em aberto (para o grill)

Os nove itens do grill foram respondidos (ver "Decisões do planejamento"). Sobraram duas dúvidas, achadas na revisão dos tickets. Nenhuma foi decidida; só o dono decide, e só viram ticket se ele pedir.

1. **O caminho do `.vscode/settings.json` no Windows, ou com outra combinação de maiúsculas e minúsculas.** O caminho é montado como `{pasta}/.vscode/settings.json` e comparado por igualdade com o `fsPath` do documento. Se o VS Code der o `fsPath` de outro jeito, o documento não é reconhecido, e voltam os avisos de cada configuração, a cada leitura. O documento não decide este caso, e `docs/reference/manual-checks.md` não o cobre.
2. **A causa de o arquivo ficar sem salvar em 2026-11-30.** Não foi achada, e o teste dentro do VS Code não a reproduz. Se o dono repetir a primeira abertura com a extensão desta feature e o aviso aparecer sem ele ter aberto o arquivo, o dono decide se vira ticket. Está em `docs/reference/manual-checks.md`.

## Fora do escopo

- O primeiro uso guiado: achar a Stories folder, sugerir a lista de Reference e detectar o CLI (`23-first-run`).
- Mudar a regra dos outros avisos do C11: branch, cores das Stories, leitura da Reference, e as outras falhas dos rótulos e dos cadeados.
- Confiar na pasta pelo usuário. A decisão é dele, na tela do VS Code.
- O aviso do próprio VS Code de que há extensões desligadas em Restricted Mode.
- Workspace com mais de uma pasta.
- Achar e corrigir a causa de o arquivo ficar sem salvar, se ela for de fora da extensão (o formatador ao salvar, o reinício do host): fica como pendência.
- Desligar a extensão quando a confiança é retirada: o VS Code pede para recarregar a janela.

## Depende de

- `01-stories-tree`.
- `02-file-identity`: a gravação dos rótulos de aba.
- `03-reference`: a gravação dos cadeados e o texto de view vazia da `Reference`.
