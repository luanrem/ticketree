# 27: Commit

## O que é

Quando uma sessão termina um plan ticket, ela deixa as alterações staged e uma mensagem sugerida no plano. Você clica em "Commit" na Sub-task, vê o que vai entrar e a mensagem, ajusta se quiser e confirma. Se preferir rodar você mesmo, "Copy command" põe o mesmo comando na área de transferência.

## Como deve ser

- A linha `subtask` tem os botões `git-commit` "Commit" e `copy` "Copy command" quando há pelo menos um arquivo staged no worktree (C4). Sem nada staged, os dois somem.
- A mensagem sugerida vem do plano: é o texto da linha de feito mais recente, depois da data. Sem nenhuma linha de feito, a sugestão é só a chave da Sub-task no padrão configurável, para o usuário completar.
- "Commit" abre uma caixa de texto (C12) com a mensagem sugerida, editável. Mensagem vazia não passa.
- Depois vem a confirmação (C13), com o que vai entrar: a mensagem, os arquivos staged e, se houver, quantos arquivos alterados ficam de fora por não estarem staged.
- Antes de comitar, a extensão confere se os hooks de commit existem naquele worktree. Se o repo tem hooks e eles estão ausentes, o commit não acontece e o aviso oferece instalar.
- O commit roda com os hooks do repo. A extensão nunca os pula. Se um hook recusa, aparece o aviso de erro (C11) e o que estava staged continua staged.
- "Copy command" não roda nada: copia o comando de commit daquele worktree, com a mensagem sugerida, e avisa que copiou.
- A extensão não faz stage e não altera o plano. Quem faz o stage é a sessão; quem comita é o usuário.
- Com um merge em andamento naquele worktree, os dois botões somem: quem conclui é o Update.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] A linha de `ACME-101`, com 2 arquivos staged, tem os botões `git-commit` "Commit" e `copy` "Copy command", nessa ordem; a de `ACME-202`, sem nada staged, não tem nenhum dos dois. (teste da camada fina)
- [ ] Num worktree só com alterações fora do stage, nenhum dos dois botões aparece. (teste do núcleo)
- [ ] Com a linha de feito `**Done:** 2026-11-21, ACME-201: add status filter to the invoice list`, a mensagem sugerida é `ACME-201: add status filter to the invoice list`. (teste do núcleo)
- [ ] Para `ACME-101`, cujo plano não tem linha de feito, a mensagem sugerida é `ACME-101: `, com o espaço no fim. (teste do núcleo)
- [ ] A caixa tem o título `Commit 101 in billing-api` e o texto de ajuda `Commit message`, e vem preenchida com a sugestão. (teste da camada fina)
- [ ] Mensagem vazia, ou só com espaços, mostra `Type a commit message.` e não segue. (teste da camada fina)
- [ ] A confirmação tem o título `Commit 2 files in billing-api?`, o botão `Commit` e, no detalhe, a mensagem e uma linha por arquivo: `src/late-fee.ts` e `src/late-fee.test.ts`. (teste da camada fina)
- [ ] Com mais um arquivo alterado fora do stage, o detalhe ganha a linha `1 file with unstaged changes is not included.` (teste do núcleo)
- [ ] Confirmado, o worktree de `ACME-101` ganha um commit com exatamente os 2 arquivos staged e a mensagem digitada, e fica sem nada staged. (teste do adaptador, com o sandbox)
- [ ] Cancelar a caixa ou a confirmação não cria commit e deixa o stage como estava. (teste do adaptador, com o sandbox)
- [ ] Num worktree com `hooks missing`, confirmar não cria commit e mostra `Commit hooks are missing in billing-api (101). Install them first.` com o botão `Install`. (teste da camada fina)
- [ ] Com um hook de commit que recusa, nenhum commit é criado, os 2 arquivos continuam staged e aparece um aviso de erro com o botão `Show output`. (teste do adaptador, com o sandbox)
- [ ] Nenhuma chamada de commit feita pela extensão leva a opção de pular hooks. (teste do núcleo, com o port do git imitado registrando as chamadas)
- [ ] "Copy command" põe na área de transferência o comando de commit de `docs/reference/git-commands.md`, apontando para a pasta do worktree e com a mensagem sugerida entre aspas, mostra `Commit command copied.` e não cria commit. (teste da camada fina)
- [ ] Uma mensagem com aspas duplas é copiada de modo que o comando continue válido num shell. (teste do núcleo)
- [ ] O simulador tem o cenário `commit-confirm`, com a confirmação aberta. (captura do simulador)

## Decisões já tomadas

- O agente nunca comita. Commit é ação do usuário, por botão ou por comando copiado (ADR 0007).
- A mensagem sugerida vem da linha de feito do plano, que a skill de implementação já grava. A extensão lê, não escreve (ADR 0006).
- O padrão da mensagem é configuração, porque é convenção do autor (ver `docs/reference/settings.md`).
- Commit pede confirmação com resumo. O desenho lista commit entre as ações que pedem.
- O botão confere os hooks antes. Sem a parte gerada, o commit passaria sem checagem e sem aviso.
- A extensão nunca pula os hooks do repo.
- "Copy command" existe porque o usuário aceita comitar à mão e quer o comando pronto.

## Testing Decisions

- **Mensagem sugerida (núcleo):** função pura sobre os plan tickets e o padrão configurado. Testada com os planos de `fixtures/` e com variações.
- **Resumo da confirmação e texto do comando copiado (núcleo):** funções puras, testadas por tabela, incluindo mensagem com aspas.
- **O commit (adaptador):** testado contra o sandbox, no worktree de `ACME-101`. O caso do hook que recusa usa um hook de mentira criado pelo teste.
- **Botões, caixa e confirmação (camada fina):** testados com a imitação do `vscode`, as respostas roteirizadas e a área de transferência imitada.
- **Não se testa:** os hooks reais de nenhum repo.
- **Só o dono testa à mão:** um commit num repo real com Husky, conferindo que os hooks rodaram, e colar o comando copiado num terminal.

## Em aberto (para o grill)

1. **Qual é "a última linha de feito" quando há várias?** Recomendação: a de data mais recente; em empate, a do plan ticket de maior número.
2. **Commit com uma sessão `working` naquela Sub-task.** O desenho desabilita o Update nesse caso e não fala do commit. Recomendação: permitir, com a linha `1 session is working here.` no detalhe da confirmação.
3. **Mensagem sugerida que já foi usada.** Se o último commit tem a mesma mensagem da linha de feito, o staged é trabalho novo sem linha de feito. Recomendação: nesse caso sugerir só a chave, como se não houvesse linha de feito.

## Fora do escopo

- Fazer stage ou tirar arquivos do stage.
- Push e criação do PR (`28-push-and-create-pr`).
- Instalar os hooks: o botão do aviso chama `21-install-and-hooks`.
- Concluir um merge em andamento (`25-update`).
- Emendar ou desfazer um commit.
- Escrever ou alterar a linha de feito do plano.

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `04-worktree-status`: saber o que está staged.
- `15-plan-progress`: a leitura das linhas de feito do plano.
- `21-install-and-hooks`: a detecção de hooks ausentes e o botão `Install`.
