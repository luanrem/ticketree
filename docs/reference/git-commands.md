# Comandos de git

Os comandos que a extensão usa, como um teste em sandbox confirmou (git 2.56.1, remoto local, clones completo, raso e com filtro de blobs). `<default>` é a default branch do repo, lida do próprio repo. Não troque um comando daqui por outro "equivalente" sem testar no sandbox: vários equivalentes falham nos casos da segunda tabela.

Marcas: **testado** = rodado no sandbox; **refeito** = além disso, conferido por teste neste repositório (`scripts/sandbox.test.ts`, `src/node/git.test.ts`); **documentado** = está na documentação do git e não foi rodado aqui.

## Ações

| Ação | Comando | Marca |
|---|---|---|
| Default branch do repo | `git symbolic-ref -q --short refs/remotes/origin/HEAD`; a saída é `origin/<default>`. Saída 1, sem mensagem, = o clone não diz qual é (sem `origin/HEAD`), o que não é falha | refeito |
| Default branch, quando o clone não diz | `git show-ref --verify --quiet refs/remotes/origin/main`, e depois o mesmo com `master`; saída 0 = o clone guardou essa branch na última busca (vale `main`, senão `master`); saída 1 = não guardou. Não consulta o remoto: funciona com o remoto apagado | refeito |
| Branch atual | `git branch --show-current` (vazio com HEAD solto) | refeito |
| A pasta é a raiz de um worktree? | `git rev-parse --show-toplevel`, rodado na pasta; saída 0 com o caminho real da própria pasta = raiz de um worktree (ou de um clone completo); outro caminho (a pasta está dentro de um repo), ou saída diferente de 0, = não | refeito |
| Clone raso? | `git rev-parse --is-shallow-repository` | refeito |
| Estado local, sem disputar o índice | `git --no-optional-locks status --porcelain`; saída vazia = limpo; qualquer linha = alteração local, inclusive arquivo novo que o git não acompanha. Arquivo ignorado não aparece | refeito |
| Atrás da default | primeiro número de `git rev-list --left-right --count origin/<default>...HEAD` | refeito |
| Atrás do próprio remoto | `git rev-list --count HEAD..origin/<branch>` | refeito |
| Não enviados | `git rev-list --count HEAD --not --remotes=origin` | refeito |
| Branch existe no remoto? | `git ls-remote --heads origin '<padrão>'` | testado |
| Prévia de conflito | `git merge-tree --write-tree --name-only --no-messages HEAD origin/<default>`; saída 0 = limpo; saída 1 = conflito, com os arquivos listados depois da primeira linha | refeito |
| Buscar | `git fetch --prune origin`, um por repo, em fila | testado |
| Avançar a Reference | `git merge --ff-only origin/<default>` | refeito |
| Start, branch nova | `git worktree add --no-track -b <branch> <pasta> origin/<default>` | testado |
| Start, branch existente | `git remote set-branches --add origin <branch>`, `git fetch origin <branch>`, `git worktree add <pasta> <branch>` | testado |
| Pull | `git merge --ff-only origin/<branch>` | documentado |
| Update | `git merge --no-edit origin/<default>` | testado |
| Abortar um Update em conflito | `git merge --abort` | testado |
| Desfazer um Update concluído | `git reset --merge <sha de antes>` | testado |
| Push | `git push -u origin <branch>`, sempre para o mesmo nome | testado |
| Mover a pasta de uma Sub-task | `git worktree move`, ou mover a pasta e rodar `git worktree repair <caminho>` | testado |
| Remover o worktree | `git worktree remove <pasta>`, depois `git branch -d <branch>` | testado |
| Completar um clone raso | `git fetch --unshallow`, `git remote set-branches origin '*'`, `git fetch origin` | testado |

## Armadilhas confirmadas

| Situação | O que acontece | O que fazer |
|---|---|---|
| `git rev-parse --show-prefix` para saber se a pasta é a raiz de um worktree | Sai 0 com a linha vazia também num repo bare e dentro de uma pasta `.git`, que não têm work tree. | Usar `--show-toplevel`, que sai com 128 nos dois casos. |
| Pasta com uma entrada `.git` que não é de um repo | Fora de qualquer repo, o git sai com 128. Dentro de um repo, ele procura mais acima e devolve a raiz do repo de cima. Um `.git` arquivo com `gitdir:` para um lugar que não existe também sai com 128. | Nunca olhar a entrada `.git`: só vale o que o comando acima confirma. Numa subpasta de um repo, `--show-toplevel` devolve o caminho de cima, que difere da pasta. |
| Saída 128 do git | Serve para "não é um repo" e para "falhou". Só o git que não inicia (não instalado) não tem código de saída. | Código de saída numérico é "não é worktree", sem aviso. Git que não inicia vai para o canal de saída, e a pasta também conta como "não é worktree". |
| `git symbolic-ref --short refs/remotes/origin/HEAD` num clone sem `origin/HEAD` | Sai 128 com `fatal: ref refs/remotes/origin/HEAD is not a symbolic ref`, o mesmo código de uma falha de verdade. | Usar `-q`: a falta sai 1 e sem mensagem, e qualquer outra saída é falha. |
| `git status --porcelain` num clone com o índice corrompido | Sai 128 (`fatal: .git/index: index file smaller than expected`), com `rev-parse --show-toplevel` e `branch --show-current` ainda funcionando. | Falha da leitura da Reference: mostrar a primeira linha do erro. |
| `git status --porcelain` com `status.showUntrackedFiles=no` na configuração do usuário | Deixa de listar arquivo novo; só as alterações em arquivos acompanhados contam. O teste isola a configuração do usuário, então não cobre este caso. | Limite conhecido da leitura de `local changes`; a spec prescreve este comando. |
| Rodar o git numa pasta que não existe | Falha ao iniciar (`ENOENT`, sem código numérico), igual a um git que não está instalado. | Conferir antes, no disco, que o caminho é uma pasta; só então perguntar ao git. |
| `git branch --show-current` num worktree que o git não consegue ler | Sai 128 e a mensagem vem em `stderr` (`fatal: not a git repository ...`). | Mostrar a primeira linha do erro. Saída vazia com código 0 é HEAD solto, não falha. |
| Clone `--depth=1` | É raso e também traz uma branch só. | Marcar `shallow` e desabilitar Update e Start em branch existente. |
| Contagem de atraso em clone raso | Sai errada **sem erro**. | Não mostrar contagem de atraso em clone raso. |
| Prévia de conflito e merge em clone raso | Falham com "refusing to merge unrelated histories". | Não calcular prévia nem oferecer Update. |
| `git worktree add` numa branch que só existe no remoto, em clone de uma branch só | Falha com "invalid reference", mesmo depois de `git fetch origin <branch>`. | Usar a sequência de "Start, branch existente". |
| `git branch -r` em clone de uma branch só | Não enxerga as outras branches. | Perguntar ao remoto com `git ls-remote --heads`. |
| `@{u}` numa branch criada com `--no-track` e nunca enviada | Dá erro. | Contar não enviados com `--not --remotes=origin`. |
| Seis buscas ao mesmo tempo no mesmo repo | Cinco falham com "cannot lock ref". | Uma busca por repo, em fila. |
| Prévia de conflito com alteração local | A prévia só compara o que está comitado; o merge de verdade recusa com "Your local changes would be overwritten". | Não oferecer Update com alteração local. |
| `git reset --hard ORIG_HEAD` para desfazer | Apaga alteração não comitada. | Guardar o sha de antes e usar `git reset --merge`. |
| `git worktree remove` | Apaga calado o que está ignorado (como dependências instaladas) e remove worktree limpo com commits não enviados. | A extensão lista o que se perde antes. |
| Mover a pasta com um mover comum e depois rodar `git worktree prune` | Apaga a ligação do worktree; os arquivos ficam, o índice se perde. | Nunca rodar `prune`. Mover com `git worktree move`. |
| `git stash push -u` com a pasta limpa | Não cria stash, e um `stash pop` em seguida aplica um stash antigo. | Só reaplicar um stash criado na própria operação, pelo sha, com `--index`. |
| `git merge --ff-only` na Reference com commit local na default | Falha. | Tratar como Reference que precisa de ação. |
| Clone local com `--depth` | Um caminho de pasta ignora `--depth`. | Para um clone raso de teste, usar `file://`. |
| Clone com `--filter=blob:none` | Histórico completo e todas as branches, mas `worktree add`, `merge-tree` e `merge` precisam de rede e credencial. | É o clone recomendado no lugar do raso. |

## O que não foi testado

- `gh`, em qualquer comando.
- Hooks de commit de verdade, e se algum barra a mensagem padrão do merge.
- A instalação de dependências de um repo real.
- Qualquer coisa dentro do VS Code.
