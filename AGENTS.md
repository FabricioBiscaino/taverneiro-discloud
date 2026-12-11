# Desenvolvimento da distribuição Discloud

- Trabalhe nesta cópia: `E:\Projetos\FabricioDBA\Taverneiro-Discloud`. Preserve a pasta original `E:\Projetos\FabricioDBA\Taverneiro`.
- O repositório de desenvolvimento e de Releases é `FabricioBiscaino/taverneiro-discloud`. As PRs devem ser abertas pela conta `FabricioBiscaino` e ter como base `principal` deste repositório.
- Use somente a branch permanente `FabricioBiscaino` para desenvolvimento e novas PRs. Não crie branches por tarefa; mantenha `principal` como base do código aprovado e sincronize `FabricioBiscaino` com ela antes de iniciar uma alteração.
- Após concluir as validações obrigatórias, abra e integre a PR e publique diretamente a Release estável com o pacote do atualizador, sem pedir nova confirmação. Use a conta `FabricioBiscaino` e o commit integrado à `principal`. A instalação na hospedagem continua pelo atualizador do portal.
- O repositório `FabricioBiscaino/taverneiro` é a referência original. Não envie adaptações ou Releases Discloud para ele.
- Credenciais, bancos, backups, `config.json`, `runtime.json` e a pasta `work` são privados. Preserve as exclusões do Git e do empacotador.
- Ao alterar o atualizador ou a migração, execute `npm.cmd run test:discloud`. Gere o pacote com `npm.cmd run package:discloud` após as alterações finais para atualizar também o manifesto e a cópia do lockfile.
- Publicação estável e ativação do bot real exigem concluir as etapas de migração e validação de `DISCLOUD.md`. Não use o bot real para testes nem conecte duas instâncias durante a migração.
