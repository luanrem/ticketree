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
| Alterações locais, arquivo por arquivo | `git --no-optional-locks status --porcelain -z --untracked-files=all`. Cada entrada é `XY caminho` e termina em `\0`; o renomeado e posto no stage é `R  {novo}\0{antigo}\0`, uma entrada só, com o nome novo primeiro. Nome com espaço ou acento sai como é, sem aspas. `XY` são as duas letras do `status` (`A ` novo no stage, `M ` e ` M` alterado, ` D` apagado, `??` novo que o git não acompanha), e dizem se o arquivo está no último commit e no disco. O número de entradas, contando o renomeado como uma, é o `●`: conta arquivo alterado, staged ou não, arquivo novo que o git não acompanha, e cada arquivo de uma pasta nova (sem a opção, a pasta nova sai como uma entrada só). Arquivo ignorado não aparece. Renomear sem stage sai como duas entradas: ` D {antigo}` e `?? {novo}`. A opção também vale mais que `status.showUntrackedFiles=no` gravado no repo. Não grava o índice nem toma a trava dele | refeito |
| Um arquivo no último commit | `git cat-file blob HEAD:{caminho}`, rodado na raiz do worktree; o caminho é relativo à raiz do repo, com `/`. A saída é o conteúdo do arquivo como o commit o guarda, byte a byte, sem conversão de fim de linha nem filtro (nem com `core.autocrlf` ligado), e por isso lida como bytes, sem decodificar e sem limite de tamanho. Não lê nem grava o índice e não grava na pasta do git. Caminho que o último commit não tem sai 128, com a primeira linha `fatal: path '{caminho}' does not exist in 'HEAD'`, ou `fatal: path '{caminho}' exists on disk, but not in 'HEAD'` quando o arquivo está no disco (um arquivo novo no stage cai aqui); uma pasta sai 128 com `fatal: git cat-file HEAD:{pasta}: bad file`. Conferido no sandbox: um arquivo apagado (staged ou não) ainda sai do último commit pelo caminho que tinha, e um renomeado com `git mv` sai pelo caminho antigo, enquanto o caminho novo sai 128 (`exists on disk, but not in 'HEAD'`) | refeito |
| Atrás da default | primeiro número de `git rev-list --left-right --count origin/<default>...HEAD` | refeito |
| Commits locais da Reference | segundo número de `git rev-list --left-right --count origin/<default>...HEAD`, rodado na Reference, só quando ela está na default e a default é conhecida; fora disso o número é 0 e o comando não roda. Conta os commits do clone que o `origin/<default>` guardado pela última busca não tem: não fala com o remoto e funciona com ele apagado. Saída: dois números separados por tab (`0\t1`). Conferido no sandbox: `0` nas seis Reference; `1` depois de um commit na `main` de `billing-api`, `2` depois de dois, e `0` de novo depois de `git reset --hard origin/main` | testado |
| Atrás do próprio remoto | `git rev-list --count HEAD..origin/<branch>` | refeito |
| Não enviados | `git rev-list --count HEAD --not --remotes=origin` | refeito |
| Branch existe no remoto? | `git ls-remote --heads origin '<padrão>'`. Fala com o remoto: serve para o Start e não para ler estado | testado |
| As pastas do git de um worktree | `git rev-parse --path-format=absolute --git-dir --git-common-dir`, rodado no worktree ou numa pasta dentro dele; duas linhas: a pasta própria do worktree (`<clone>/.git/worktrees/<nome>`, onde ficam o `HEAD`, o `index` e o `logs/` dele) e a que o clone compartilha (`<clone>/.git`, com `refs/`, `packed-refs` e `objects/`). As duas saem com caminho absoluto e o caminho real, sem link simbólico. Rodado na pasta de um clone, as duas são `<clone>/.git`. Fora de um repo sai 128 | refeito |
| Branch existe no remoto, sem rede? | `git show-ref --verify --quiet refs/remotes/origin/<branch>`; saída 0 = a última busca deixou a branch no clone; saída 1 = não deixou (`local only`). Funciona com o remoto apagado | refeito |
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
| `git cat-file blob HEAD:{caminho}` com um caminho fora do último commit | Sai 128, como uma falha de verdade: o código de saída não diz se o arquivo é novo ou se o git quebrou. | Quem diz que o arquivo é novo é o código do `status` (`??`, `A`), nunca esta saída: um arquivo novo nem pergunta ao git. Saída 128 daqui, para um arquivo que o `status` diz estar no último commit, é falha da leitura, com a primeira linha do erro. |
| `git cat-file blob HEAD:{caminho}` rodado numa subpasta, com um caminho relativo a ela | O caminho depois de `HEAD:` vale sempre a partir da raiz do repo: `HEAD:late-fee.ts` dentro de `src/` sai 128. Com `HEAD:./src/late-fee.ts` o git conta a partir da pasta. | Rodar na raiz do worktree, com o caminho que o `status` dá (relativo à raiz). |
| `git cat-file blob` lido como texto | O Node decodifica como UTF-8 e troca por `�` os bytes que não são texto; um binário volta alterado. O limite padrão de saída do `execFile` é 1 MB e corta um arquivo maior. | Ler como bytes (`encoding: 'buffer'`) e sem limite de saída. |
| Saída 128 do git | Serve para "não é um repo" e para "falhou". Só o git que não inicia (não instalado) não tem código de saída. | Código de saída numérico é "não é worktree", sem aviso. Git que não inicia vai para o canal de saída, e a pasta também conta como "não é worktree". |
| `git symbolic-ref --short refs/remotes/origin/HEAD` num clone sem `origin/HEAD` | Sai 128 com `fatal: ref refs/remotes/origin/HEAD is not a symbolic ref`, o mesmo código de uma falha de verdade. | Usar `-q`: a falta sai 1 e sem mensagem, e qualquer outra saída é falha. |
| `git status --porcelain` num clone com o índice corrompido | Sai 128 (`fatal: .git/index: index file smaller than expected`), com `rev-parse --show-toplevel` e `branch --show-current` ainda funcionando. | Falha da leitura da Reference: mostrar a primeira linha do erro. |
| `git status --porcelain` com `status.showUntrackedFiles=no` na configuração do usuário ou do repo | Deixa de listar arquivo novo; só as alterações em arquivos acompanhados contam. | A leitura de worktree usa `--untracked-files=all`, que passa por cima da configuração (refeito, com a configuração gravada no repo). A leitura da Reference ainda usa `status --porcelain` simples e tem este limite. |
| `git status --porcelain` sem `-z`, com nome de arquivo que tem espaço ou acento | Põe o nome entre aspas e troca o acento por código octal (`"relat\303\263rio final.md"`); o renomeado sai numa linha só, `R  {antigo} -> {novo}`, com o `->` no meio. | Usar `-z`: os nomes saem como são, e o renomeado sai como `R  {novo}\0{antigo}\0` (conferido com git 2.47). |
| `git status --porcelain` sem `--untracked-files=all` numa pasta nova | Lista a pasta como uma linha só, mesmo com vários arquivos dentro. | Usar `--untracked-files=all` quando o número de arquivos importa. |
| `git status` sem `--no-optional-locks` num worktree em que um arquivo foi tocado sem mudar de conteúdo | Atualiza e regrava o arquivo de índice (muda a data de modificação), e toma a trava dele. | Sempre `git --no-optional-locks status`: o teste confere que o índice fica com o mesmo conteúdo e a mesma data. |
| `git rev-parse --git-dir --git-common-dir` sem `--path-format=absolute` | Num worktree ligado a resposta é absoluta, mas na pasta de um clone sai só `.git`, relativo à pasta onde o git rodou. | Sempre `--path-format=absolute` (git 2.31 ou mais novo; o teste roda com o git 2.47). |
| O que um commit e uma busca escrevem na pasta do git | Um commit no worktree escreve, na pasta própria, `index`, `logs/HEAD` e `COMMIT_EDITMSG`, e, na compartilhada, `refs/heads/<branch>` e `logs/refs/heads/<branch>`. Uma busca escreve `refs/remotes/origin/<branch>`, `logs/refs/remotes/...` e `FETCH_HEAD`; depois de `pack-refs` ou `gc`, as refs ficam em `packed-refs`. Nada disso muda `objects/` de um jeito que a leitura precise ouvir. | O vigia ouve `HEAD`, `index` e `logs/**` da pasta própria, e `refs/**` e `packed-refs` da compartilhada. O teste do adaptador confere, no sandbox, que o que um commit muda leva ao worktree pela função de `src/core/worktree-watch.ts`. |
| Rodar o git numa pasta que não existe | Falha ao iniciar (`ENOENT`, sem código numérico), igual a um git que não está instalado. | Conferir antes, no disco, que o caminho é uma pasta; só então perguntar ao git. |
| `git branch --show-current` num worktree que o git não consegue ler | Sai 128 e a mensagem vem em `stderr` (`fatal: not a git repository ...`). | Mostrar a primeira linha do erro. Saída vazia com código 0 é HEAD solto, não falha. |
| Clone `--depth=1` | É raso e também traz uma branch só. | Marcar `shallow` e desabilitar Update e Start em branch existente. |
| Contagem de atraso em clone raso | Sai errada **sem erro**. | Não mostrar contagem de atraso em clone raso. Pela decisão do dono (SOF-68), o `↑` e o `local only` também não aparecem: o worktree de um clone raso mostra só `●{n}` e `shallow`. |
| `git --no-optional-locks status` num worktree com o índice corrompido | Sai 128 com `fatal: .git/index: index file smaller than expected` (a primeira linha de `stderr`). Nesse caso `branch --show-current` e `rev-list --count` saem 0: só o `status` acusa. | Qualquer comando da leitura que saia diferente de 0 faz a leitura inteira falhar, com a primeira linha do erro. As únicas saídas que querem dizer "não" são a 1 de `show-ref --verify --quiet` e a de `symbolic-ref -q`: é leitura, não falha. Saída 1 de `status` ou de `rev-list` é falha. |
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
