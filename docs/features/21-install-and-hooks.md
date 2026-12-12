# 21: Install and hooks

## O que é

Logo depois do Start, a extensão instala as dependências do worktree novo, para a sessão conseguir rodar os testes ali. E a linha da Sub-task avisa quando os hooks de commit do repo não estão instalados naquele worktree, porque sem eles um commit passaria sem nenhuma checagem.

## Como deve ser

- Quando um Start termina, a instalação das dependências começa sozinha naquele worktree. Ela faz parte do clique no Start: a extensão nunca instala em segundo plano por conta própria.
- Enquanto instala, a linha `subtask` fica no estado carregando de C3, com a descrição `installing…`.
- A saída da instalação vai para o canal de saída da extensão.
- Se a instalação falha, aparece o aviso de erro (C11) e a linha volta ao estado normal.
- Repo que versiona as próprias dependências não instala nada e não mostra `installing…`.
- Repo em que nenhum comando de instalação é reconhecido também não instala, sem erro.
- Um repo tem hooks de commit quando traz a pasta de hooks do Husky versionada. Eles só rodam naquele worktree se a parte gerada pela instalação existir ali.
- Quando o repo tem hooks e a parte gerada não existe no worktree, a linha mostra o indicador `hooks missing`, na posição e com a gravidade de C5.
- Com `hooks missing`, a linha ganha o botão "Install", que roda a mesma instalação. Quando ela termina e os hooks passam a existir, o indicador some sozinho.
- Repo sem hooks versionados nunca mostra `hooks missing`.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] Um repo com hooks do Husky versionados e sem a parte gerada no worktree tem `hooks missing` nos indicadores; com a parte gerada, não tem. (teste do núcleo)
- [ ] Um repo sem hooks versionados nunca tem `hooks missing`, com ou sem dependências instaladas. (teste do núcleo)
- [ ] Na descrição da linha, `hooks missing` vem depois de `shallow` e antes de `no access`, e sozinho pinta o rótulo com `list.warningForeground`. (teste do núcleo)
- [ ] Com `●2` e `hooks missing`, a descrição é exatamente `●2 hooks missing`. (teste do núcleo)
- [ ] A linha com `hooks missing` tem o botão `Install`; sem o indicador, não tem. (teste da camada fina)
- [ ] Depois de um Start bem-sucedido, o comando de instalação roda uma vez, com a pasta do worktree como pasta de trabalho. (teste da camada fina, com o port de instalação imitado)
- [ ] Enquanto a instalação roda, a linha tem o ícone `loading~spin` e a descrição `installing…`; quando termina, os dois voltam ao normal. (teste da camada fina)
- [ ] Num repo que versiona a pasta de dependências, o Start termina sem chamar a instalação e a linha nunca mostra `installing…`. (teste do núcleo)
- [ ] Num repo sem nenhum arquivo de trava reconhecido, a instalação não roda e nenhum aviso aparece. (teste do núcleo)
- [ ] Quando o comando de instalação termina com erro, aparece o aviso `Install failed in billing-api (101).` com o botão `Show output`, e a linha deixa o estado carregando. (teste da camada fina)
- [ ] Com um comando de instalação configurado para o repo que só cria a parte gerada dos hooks, clicar em `Install` faz o indicador `hooks missing` sumir sem outro comando do usuário. (teste do adaptador, com o sandbox)
- [ ] Nenhuma instalação começa sem um clique em `Start` ou em `Install`: abrir o workspace, ganhar foco e mudar arquivo não chamam o port de instalação. (teste da camada fina)
- [ ] O simulador tem os cenários `subtask-installing` e `subtask-hooks-missing`. (captura do simulador)

## Decisões já tomadas

- Instalar é ação de clique. O desenho põe a instalação em "só quando você manda"; depois do Start ela é parte daquele clique.
- A linha avisa de hooks ausentes. O teste em sandbox mostrou que, sem a parte gerada, o commit passa sem hook e sem aviso.
- A detecção é a do Husky, que é o que os repos do autor usam.
- Repo que versiona as dependências não instala. No inventário há um repo assim, e instalar ali sujaria o worktree.
- A extensão nunca contorna os hooks (ADR 0007).
- Os comandos rodam por linha de comando, no worktree (ADR 0008).

## Testing Decisions

- **Detectar hooks ausentes (núcleo):** função pura sobre o que existe no worktree, testada por tabela.
- **Escolher o comando de instalação (núcleo):** função pura sobre os arquivos da raiz do worktree e a configuração por repo, testada por tabela.
- **Rodar a instalação (adaptador):** nenhum teste roda um gerenciador de pacotes de verdade, porque precisaria de rede. O teste do adaptador usa a configuração de comando por repo para rodar um comando inofensivo no sandbox e confere pasta de trabalho, saída e código de retorno.
- **A linha e os botões (camada fina):** testados com a imitação do `vscode` e o port de instalação imitado, que o teste segura para observar o estado carregando.
- **Dado de exemplo novo:** um repo do sandbox passa a ter a pasta de hooks versionada. Entra primeiro em `fixtures/README.md`.
- **Não se testa:** o conteúdo dos hooks, nem se a instalação de um repo real funciona.
- **Só o dono testa à mão:** o Start num repo real com Husky, conferindo que os hooks rodam num commit feito no worktree, e o mesmo num repo que versiona as dependências.

## Em aberto (para o grill)

1. **Como descobrir o comando de instalação de cada repo?** A conversa só disse "o install do repo". Recomendação: pelo arquivo de trava na raiz do worktree (`yarn.lock`, `package-lock.json`, `pnpm-lock.yaml`), sempre na forma que não altera o arquivo de trava, com uma configuração por repo que troca o comando. Sem arquivo de trava e sem configuração, não instala.
2. **Como saber que um repo versiona as dependências?** Recomendação: quando a pasta de dependências tem arquivos rastreados pelo git naquele worktree.
3. **Fato a verificar: a parte gerada dos hooks nasce em todo worktree?** O teste em sandbox usou um repo de mentira. Se num repo real a instalação não criar os hooks no worktree, o botão `Install` não resolve: nesse caso o aviso passa a dizer o comando que falta, em vez de oferecer o botão.

## Fora do escopo

- Outros gerenciadores de hooks além do Husky.
- Atualizar dependências quando o arquivo de trava muda depois de um Update ou Pull.
- Conferir os hooks antes do commit: é de `commit.md`.
- Instalar na Reference.
- Mostrar o progresso da instalação em porcentagem.

## Depende de

- `01-stories-tree`: a linha `subtask`.
- `04-worktree-status`: a sequência de indicadores onde `hooks missing` entra.
- `20-start-subtask`: o momento em que a instalação começa.
