# Taverneiro na Discloud

Esta cópia fica em `E:\Projetos\FabricioDBA\Taverneiro-Discloud`. O projeto original foi preservado. A aplicação continua atendendo a uma comunidade e mantém os 42 comandos e os recursos existentes.

## Ambiente

Docker com Node.js 24.17, Python, yt-dlp, FFmpeg, fontes e Opus. Código em `/app`; dados, banco, backups, chave do cofre e trabalhos de atualização em `/home/discloud/taverneiro`. O painel escuta em `0.0.0.0:8080`, com origem pública fixa e HTTPS terminado pela Discloud.

O endereço configurado é `https://taverneiro.discloud.app`. Cadastre no Discord Developer Portal a URL OAuth2 **`https://taverneiro.discloud.app/oauth/callback`**. Se o domínio mudar, ajuste também `PUBLIC_ORIGIN`. O acesso continua restrito ao proprietário ou a membros com permissão Administrador; manter sessão, PKCE, state, validação de origem e CSRF é obrigatório.

## Preparar o envio

```powershell
npm.cmd ci
npm.cmd run test:discloud
npm.cmd run package:discloud
```

Envie `work/taverneiro-discloud-v3.5.2.zip` como site, usando `Dockerfile` e 1024 MB. O pacote contém somente código e exemplos. Não contém `config.json`, `runtime.json`, banco, backups, credenciais ou dependências do Windows.

O empacotador também gera `assets/discloud/npm-lock.json`, cópia exata do lockfile, que o Docker restaura antes de executar `npm ci`. Isso mantém as versões fixadas mesmo quando o processamento inicial da hospedagem remove o `package-lock.json` da raiz. Gere o pacote sempre que alterar dependências.

## Migrar a instalação atual

1. Durante a preparação, mantenha o bot antigo funcionando. Gere um backup consistente pelo painel de origem; não copie um SQLite aberto e esqueça seus arquivos WAL.
2. Guarde o backup, `config.json` e `runtime.json` em `work/migracao` desta cópia. Esses arquivos são privados e ignorados pelo Git. Eles permitem identificar a comunidade e a aplicação em uso.
3. A primeira implantação inicia em espera, sem conectar o bot e sem criar um banco vazio. Envie o backup consistente separadamente para `/app/migracao/taverna.sqlite` pelo gerenciador privado de arquivos da hospedagem e configure `TAVERNA_IMPORT_FILE=migracao/taverna.sqlite`. O importador faz uma única cópia verificada para o volume. Nunca substitui automaticamente um banco existente.
4. Configure nas variáveis privadas `DISCORD_APPLICATION_ID`, `DISCORD_GUILD_ID`, `DISCORD_TOKEN` e `DISCORD_CLIENT_SECRET`. IDs precisam corresponder à instalação atual. Veja `.env.example` para Twitch, Kick e YouTube, se usados.
5. O cofre DPAPI pertence ao Windows/usuário de origem. Token e Client Secret do Discord precisam ser recadastrados no ambiente privado para conversão ao cofre Linux. Credenciais de integrações opcionais ainda não recadastradas permanecem criptografadas e inativas, sem impedir o início do bot. Cadastre-as depois para ativar suas respectivas integrações. Não compartilhe os valores pelo chat, Git ou Releases.
6. O primeiro cofre Linux gera `chave-cofre.key` no volume, com permissão restrita. Preserve essa chave em backup privado além do SQLite. Também é possível fornecer `TAVERNA_MASTER_KEY` pelo gerenciador de segredos. Se o banco já usar AES e a chave estiver ausente, a aplicação recusa gerar outra chave.
7. Antes da troca definitiva, pare o bot antigo pelo controle oficial e faça o backup final. Mantenha a execução antiga parada para não publicar mensagens/comandos duas vezes. Confira XP, históricos e configurações na cópia; depois inicie o bot pelo painel novo. O padrão `TAVERNA_AUTO_START=0` evita conexão antecipada. A escolha posterior de iniciar/parar fica persistida no volume.

Não mude a conta do Discord nem crie outro aplicativo durante esta migração. O painel web novo pode pedir um novo login.

## Atualizações

O repositório desta distribuição é `FabricioBiscaino/taverneiro-discloud`; suas Releases são independentes da versão original. A fonte padrão do painel aponta para este repositório. Na primeira abertura, configurações vazias ou vindas de `FabricioBiscaino/taverneiro` ou `FabricioDBA/taverneiro` são migradas uma única vez, preservando preferências e histórico e descartando a consulta antiga em cache. Outras fontes personalizadas são mantidas.

O supervisor principal continua ativo enquanto troca o painel e o bot. O painel aceita somente pacotes `taverneiro-discloud-vX.Y.Z.zip`, de uma Release estável, com digest SHA-256 e manifesto `distribuicao=discloud`. Pacotes comuns do Windows não são instalados nesta cópia.

Prepare, revise e confirme pelo menu Atualizações. O bot é encerrado, um backup SQLite consistente é criado e os arquivos são verificados. Dependências usam ambiente sem credenciais. A nova instância abre em manutenção, verifica a versão, integridade e preservação dos dados antes de liberar gravações e reconectar o bot. Uma falha anterior à liberação usa o retorno de código e banco do atualizador. Após a liberação, não há restauração automática do banco.

Atualização pela aplicação não substitui a imagem original da hospedagem. Rebuild ou troca da imagem base exige uma manutenção própria com pacote atual, backup externo de dados/chave e validação do volume. Não exclua a aplicação para atualizar.

## Publicar uma versão estável

1. Desenvolva em uma branch e abra uma PR para `principal` em `FabricioBiscaino/taverneiro-discloud`, usando a conta `FabricioBiscaino`.
2. Atualize a versão em `package.json` e `package-lock.json`, execute os testes e gere o pacote com `npm.cmd run package:discloud`. O comando também atualiza o manifesto e a cópia do lockfile usada pelo Docker. Inclua essas alterações na PR e incorpore-a após a revisão.
3. Crie a tag `vX.Y.Z` no commit aprovado da branch `principal` e publique uma Release estável neste repositório, anexando `work/taverneiro-discloud-vX.Y.Z.zip` e as notas da versão. O GitHub precisa disponibilizar o digest SHA-256 do anexo. Os ZIPs automáticos de código-fonte não substituem o pacote do atualizador.
4. Confira no painel a fonte `FabricioBiscaino/taverneiro-discloud`. Uma Release com versão superior à instalada será oferecida para revisão e instalação. A publicação da Release não instala a versão automaticamente.

As Releases da versão original continuam no repositório original. Nenhuma Release foi publicada como parte da criação deste repositório separado.

## Limites desta preparação

O backup de produção e as credenciais não fazem parte do repositório. A migração do bot real só pode ser concluída depois de recebê-los e parar a instância antiga. Os testes locais usam apenas dados fictícios, sem login nem publicações reais no Discord.

Referência: https://docs.discloud.com/configurations/dockerfile

## Reprodução de playlists

Na versão 3.5.2, cada reprodução possui uma geração própria: eventos atrasados de yt-dlp,
FFmpeg e recursos de áudio antigos não podem interromper a faixa seguinte, inclusive na repetição.
Uma falha de áudio interrompe a fila e devolve a faixa à primeira posição, evitando consumir
uma playlist inteira sem som. A preparação inicial tem limite de 60 segundos.

Use `/musica continuar` para tentar a mesma faixa novamente. A equipe pode usar
`/musica pular` para retirar a faixa com falha e seguir para a próxima; a configuração
que desativa a votação também se aplica à fila interrompida. `/musica parar` limpa a fila.
A fila permanece em memória na sessão de voz, respeitando o tempo de saída configurado.

O aviso de falha e a saúde do painel distinguem bloqueio/limite do YouTube, vídeo indisponível,
falha de decodificação, componente ausente e tempo esgotado. A saída bruta da fonte, URLs
assinadas e credenciais nunca são exibidas. Bloqueios do provedor exigem diagnóstico na
hospedagem; passar nos testes locais não comprova acesso ao YouTube pelo IP da Discloud.

Validação automatizada: registro e barreiras de acesso dos 42 comandos; encaminhamento de
atividades; cenários de ajuda, status, servidor, música, playlist, permissões e regras de
participação. O player e o encoder reais percorrem recursos PCM sintéticos sem conectar ao
Discord. Moderação, integrações externas e reprodução real no canal não são executadas pelos testes.
