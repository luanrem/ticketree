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

A parte de Restricted Mode supõe a recomendação do item 1 de "Em aberto".

- O manifesto declara `capabilities.untrustedWorkspaces`, com o motivo de a extensão precisar de confiança.
- Em Restricted Mode, o ícone do Ticketree aparece na activity bar. As views `Stories` e `Reference` não têm linhas: mostram o texto de view vazia de Restricted Mode e o botão que leva à tela de confiança do VS Code (C10 do `DESIGN.md`).
- Em Restricted Mode a extensão não lê a Stories folder, não roda `git`, não grava arquivo nem configuração, não cria vigia, e não mostra item de status bar, contador nem aviso.
- Quando a pasta passa a ser confiável, a extensão liga inteira na mesma janela, sem recarregar: as views ganham as linhas e o texto de Restricted Mode some.
- Numa pasta confiável desde o começo, nada muda.
- A extensão nunca deixa, por conta própria, o arquivo de configurações do workspace com alteração não salva. A segunda gravação só começa quando a primeira terminou de fato.
- Quando o VS Code recusa a gravação porque o arquivo de configurações do workspace tem alteração não salva, o aviso diz o que fazer.
- Esse aviso sai uma vez, e não a cada leitura, enquanto a causa durar. O canal de saída recebe uma linha, e não uma por leitura.
- A extensão tenta de novo sozinha quando o arquivo de configurações do workspace é salvo, sem esperar a próxima leitura da árvore.
- A extensão nunca salva nem descarta um arquivo que o usuário está editando.
- As outras falhas de leitura e de gravação continuam como o C11 descreve hoje.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério diz onde é verificado. A captura do simulador serve de apoio a quem revisa.

- [ ] O manifesto declara `capabilities.untrustedWorkspaces` com `supported` igual a `limited` e uma `description` não vazia. (teste da camada fina, no manifesto)
- [ ] O manifesto declara, para as views `ticketree.stories` e `ticketree.reference`, o texto de Restricted Mode e o botão, condicionados à chave de contexto `isWorkspaceTrusted`. O texto `No Reference repos configured.` passa a valer só com o workspace confiável. (teste da camada fina, no manifesto)
- [ ] Com o workspace não confiável, a ativação não chama nenhuma porta de disco nem de `git`, não cria vigia, item de status bar nem contador, não grava configuração e não mostra aviso. (teste da camada fina, com a imitação do `vscode` dizendo que o workspace não é confiável)
- [ ] Com o workspace não confiável, as views `Stories` e `Reference` não têm linhas e não têm `TreeView.message`. (teste da camada fina)
- [ ] Quando a imitação dispara o evento de confiança concedida, a extensão faz a primeira leitura e as views passam a ter as linhas do sandbox, sem nova ativação. (teste da camada fina)
- [ ] Com o workspace confiável desde o começo, os testes das features 01 a 03 continuam passando sem alteração de resultado. (os testes que já existem)
- [ ] O simulador tem o cenário `restricted-mode`, e `pnpm shot` grava as duas imagens dele, com as duas views mostrando o texto e o botão. (captura do simulador)
- [ ] Com a gravação das duas configurações recusada por arquivo com alteração não salva em três leituras seguidas, sai um aviso só, com o texto desse caso, e o canal de saída recebe uma linha só. (teste da camada fina)
- [ ] Depois dessa recusa, quando a imitação avisa que o arquivo de configurações do workspace foi salvo, a extensão grava as duas configurações sem nova leitura da árvore. Um aviso novo só sai se a gravação for recusada de novo. (teste da camada fina)
- [ ] Uma falha de gravação por outro motivo continua dando `Could not save the tab labels.` ou `Could not save the Reference locks.` a cada leitura, com o botão `Show output`. (teste da camada fina)
- [ ] A extensão não pede para salvar nem para reverter nenhum documento. (teste da camada fina)
- [ ] No VS Code de verdade, com o sandbox e `editor.formatOnSave` ligado, depois da ativação o `.vscode/settings.json` do workspace tem as duas configurações e nenhum documento aberto está com alteração não salva. (teste dentro do VS Code, na verificação do GitHub)

## Decisões já tomadas

- Os dois defeitos entram numa feature só, própria, a pedido do dono em 2026-11-30.
- A interface é só nativa (ADR 0002): o texto de Restricted Mode usa a peça de view vazia, e não uma tela própria.
- A extensão lê e grava só o nível do workspace das duas configurações, e grava uma de cada vez (features 02 e 03).
- A extensão só toca nas entradas que ela mesma registrou em `vscode-settings.json` (features 02 e 03).

## Testing Decisions

- **Manifesto (camada fina):** o teste do manifesto confere a declaração de confiança e os textos de view vazia com a condição de cada um.
- **Confiança (camada fina):** a imitação do `vscode` ganha `workspace.isTrusted` e `workspace.onDidGrantWorkspaceTrust`, com teste, antes do produto (regra 8 do `CLAUDE.md`). Os testes ligam a extensão com o workspace não confiável e depois disparam o evento.
- **Recusa por arquivo não salvo (camada fina):** a imitação ganha um jeito de recusar a gravação de uma configuração, de dizer que um documento tem alteração não salva e de avisar que ele foi salvo.
- **Reprodução (teste dentro do VS Code):** o teste que já grava as configurações no sandbox passa a rodar com `editor.formatOnSave` ligado e a conferir que nenhum documento fica com alteração não salva. Se o defeito não aparecer lá, o que vale é o roteiro do dono.
- **Simulador:** passa a desenhar o texto de view vazia com condição, no cenário `restricted-mode`.
- **Não se testa:** a tela de confiança do VS Code e o formatador de terceiros.
- **Só o dono testa à mão:** abrir o workspace de exemplo numa pasta ainda não confiável e ver o ícone, o texto e o botão; confiar e ver as views encherem sem recarregar; repetir a primeira abertura com `editor.formatOnSave` ligado e conferir que não sai aviso de gravação e que nenhuma aba `settings.json` aparece sozinha; abrir o `.vscode/settings.json` do workspace, digitar sem salvar, e ver um aviso só, com a gravação acontecendo ao salvar.

## Em aberto (para o grill)

1. **Em Restricted Mode, a extensão fica desligada com explicação ou ligada com limite?** O VS Code aceita `supported: false` com uma `description`, e `supported: 'limited'`. Com `false` a extensão continua desligada e sem ícone, e a explicação só aparece na lista de extensões. Recomendação: `'limited'`, com o ícone, o texto e o botão nas views, e nada mais funcionando. Os critérios acima supõem isso.
2. **Em Restricted Mode a árvore de Stories aparece, já que só lê pastas?** Recomendação: não. Nada é lido até a pasta ser confiável: uma regra só é mais fácil de explicar, e a cor e os rótulos dependem de gravar configuração.
3. **Textos que faltam no `DESIGN.md`.** Recomendação: nas duas views, `Ticketree is off in Restricted Mode.` e, na linha de baixo, o botão `Manage Workspace Trust`. Na `description` do manifesto: `Ticketree runs git in the repos of this workspace and writes workspace settings.` No aviso da recusa por arquivo não salvo: `Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.`, com o botão `Show output`.
4. **Fato a verificar: o comando que abre a tela de confiança.** A documentação só traz o nome na paleta, `Workspaces: Manage Workspace Trust`. O id `workbench.trust.manage` não foi confirmado. Se não houver um id estável, a recomendação é o texto mandar clicar em `Restricted Mode` na status bar, sem botão.
5. **Fato a verificar: com `'limited'`, o ícone e o texto de view vazia aparecem em Restricted Mode, e a condição por `isWorkspaceTrusted` funciona em `viewsWelcome`.** A documentação diz que a chave existe e que serve para condicionar peças de interface, mas não mostra esse uso. Só o dono confere. Se não funcionar, recomendação: `TreeView.message`, posto pela extensão, sem botão.
6. **O aviso da recusa por arquivo não salvo sai uma vez, e não a cada leitura?** O C11 hoje manda um aviso por leitura enquanto a falha durar. Recomendação: para esta causa, um aviso até a gravação passar, porque quem resolve é o usuário e ele já foi avisado. Os outros avisos não mudam.
7. **Como a extensão reconhece essa causa?** O texto do erro muda com o idioma do VS Code. Recomendação: reconhecer pelo documento de configurações do workspace aberto com alteração não salva, e não pelo texto do erro.
8. **A extensão pode salvar o arquivo de configurações sozinha quando a alteração não salva é a dela?** Recomendação: não, nunca. Ela não tem como saber de quem é a alteração.
9. **E se a reprodução mostrar que a causa é de fora da extensão, como o formatador ao salvar ou o reinício do host?** Recomendação: ficam o aviso que diz o que fazer e a nova tentativa ao salvar, e a causa vai para `docs/reference/manual-checks.md` como pendência conhecida.

## Fora do escopo

- O primeiro uso guiado: achar a Stories folder, sugerir a lista de Reference e detectar o CLI (`first-run.md`).
- Mudar a regra dos outros avisos do C11: branch, cores das Stories, leitura da Reference.
- Confiar na pasta pelo usuário. A decisão é dele, na tela do VS Code.
- O aviso do próprio VS Code de que há extensões desligadas em Restricted Mode.
- Workspace com mais de uma pasta.

## Depende de

- `01-stories-tree`.
- `02-file-identity`: a gravação dos rótulos de aba.
- `03-reference`: a gravação dos cadeados e o texto de view vazia da `Reference`.
