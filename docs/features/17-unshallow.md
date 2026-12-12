# 17: Unshallow

## O que é

Um clone raso mostra contagens erradas e não deixa atualizar. O Unshallow completa o histórico daquele repo e libera as outras branches do remoto. Depois dele, o que estava desabilitado volta a funcionar.

## Como deve ser

- A linha `referenceRepo` de um repo raso mostra `{defaultBranch} · shallow` e tem o botão `cloud-download` "Unshallow". Repo completo não tem o botão.
- O clique completa o histórico do clone e passa a enxergar todas as branches do remoto, não só a default.
- O Unshallow não pede confirmação: ele só muda o que ninguém edita.
- Enquanto roda, a linha mostra o estado Carregando do C3: ícone `loading~spin` e descrição `unshallowing…`.
- Ele entra na mesma fila do Sync, para nunca rodar junto com outra busca no mesmo repo.
- Depois dele, o `shallow` some da linha da Reference e de todos os worktrees daquele repo. Os atrasos voltam a ser contados, o `↑` e o `local only` voltam a aparecer, e o Update e o Start em branch existente deixam de estar desabilitados por esse motivo.
- A Reference continua no mesmo commit, e nenhum arquivo de worktree muda.
- Se falhar, aparece um aviso de erro (C11) com o botão `Show output`, e a linha continua como estava.

## Critérios de aceitação

Tudo aqui é peça nativa do VS Code: não verificável por captura. Cada critério é verificado por teste, do núcleo ou da camada fina, com os dados de exemplo. A captura do simulador serve de apoio a quem revisa.

- [ ] A linha de `docs-site` é do tipo `referenceRepo`, tem a descrição `main · shallow` e um botão só, de ícone `cloud-download` e tooltip `Unshallow`. (teste da camada fina, com o sandbox)
- [ ] A linha de `billing-api` tem a descrição `main` e nenhum botão. (teste da camada fina, com o sandbox)
- [ ] Depois do Unshallow em `docs-site`, o git informa que o repo não é mais raso, e o número de commits alcançáveis a partir da `main` é igual ao do remoto. (teste do adaptador, com o sandbox)
- [ ] Depois do Unshallow, uma branch que o teste criou no remoto de `docs-site` é enxergada pelo clone. Antes, não era. (teste do adaptador, com o sandbox)
- [ ] Depois do Unshallow, a linha de `docs-site` tem a descrição `main` e não tem mais o botão. (teste da camada fina, com o sandbox)
- [ ] Um worktree criado em `docs-site` antes do Unshallow mostra `shallow`. Depois, não mostra, e o Update dele não está desabilitado por clone raso. (teste do adaptador, com o sandbox)
- [ ] O Unshallow não abre nenhuma confirmação. (teste da camada fina)
- [ ] Enquanto roda, a linha tem o ícone `loading~spin` e a descrição `unshallowing…`. (teste da camada fina)
- [ ] Um pedido de Unshallow feito durante uma busca do Sync no mesmo repo só começa quando a busca termina. (teste do núcleo, com o port de git imitado)
- [ ] Antes e depois do Unshallow, a Reference de `docs-site` está no mesmo commit e não tem alteração local. (teste do adaptador, com o sandbox)
- [ ] Com o remoto de `docs-site` apagado do disco, o Unshallow falha: aparece um aviso de erro com o botão `Show output`, e a linha continua com `main · shallow` e com o botão. (teste do adaptador, com o sandbox)
- [ ] O simulador tem o cenário `reference-shallow`, e `pnpm shot` grava as duas imagens dele, com a linha de `docs-site` e o botão visíveis. (captura do simulador)

## Decisões já tomadas

- Clone raso é marcado com `shallow`, e Update e Start em branch existente ficam desabilitados nele. A contagem sai errada sem erro e o merge falha (confirmado em sandbox).
- Um clone raso também traz uma branch só. O Unshallow completa o histórico e libera as outras branches, senão o Start em branch existente continuaria falhando.
- A marca fica na linha da Reference, porque o clone é um só para todos os worktrees daquele repo (ADR 0001).
- Não pede confirmação: só muda o que ninguém edita.
- Usa o token do ambiente. Sem acesso, falha e avisa (ADR 0008). Os comandos confirmados estão em `docs/reference/git-commands.md`.

## Testing Decisions

- **Quando o botão vale (núcleo):** função pura sobre o estado da Reference. Testada por tabela.
- **A fila (núcleo):** a mesma do Sync. Testada com port imitado, para garantir que não roda junto com outra busca no mesmo repo.
- **Completar o histórico (adaptador):** testado contra o sandbox, com `docs-site`, que nasce raso e tem remoto local. O teste cria uma segunda branch no remoto e um worktree no repo antes de rodar.
- **Linha, botão, estado Carregando e aviso (camada fina):** testados com a imitação do `vscode`.
- **Não se testa:** o tempo e o tamanho de um histórico de verdade.
- **Só o dono testa à mão:** rodar o Unshallow num repo grande de verdade, com o token do Codespace, e anotar o tempo e o quanto o disco cresce.

## Em aberto (para o grill)

1. **O Unshallow também aparece na Sub-task que mostra `shallow`?** O desenho original punha o botão na linha que mostra o estado. O `DESIGN.md` só o põe na `referenceRepo`. Recomendação: também no menu de contexto da linha `subtask` com `shallow`, levando à mesma ação.
2. **Avisar do espaço em disco antes?** O disco do Codespace do autor estava em 82%. Recomendação: não na primeira versão; o estado Carregando basta.

## Fora do escopo

- Trocar o jeito de clonar. Clonar com filtro de arquivos sob demanda é recomendação para o ambiente novo, não função da extensão.
- Fazer Unshallow em segundo plano ou em todos os repos de uma vez.
- O Start em branch existente (`20-start-subtask`) e o Update (`update.md`), que só deixam de estar bloqueados.

## Depende de

- `03-reference`: a view `Reference` e a linha `referenceRepo`.
- `04-worktree-status`: o indicador `shallow` nos worktrees.
- `09-sync`: a fila de buscas.
