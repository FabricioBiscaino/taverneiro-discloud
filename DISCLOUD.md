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

Envie `work/taverneiro-discloud-v3.5.4.zip` como site, usando `Dockerfile` e 1024 MB. O pacote contém somente código e exemplos. Não contém `config.json`, `runtime.json`, banco, backups, credenciais ou dependências do Windows.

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

### Banco MySQL (3.6.0 ou superior)

**Instalações antigas em `/app`:** se uma reinicialização da Discloud voltar à versão da imagem, instale primeiro a 3.6.1+ pelo atualizador. Após concluir a ativação, o serviço prepara uma cópia verificada do código em `/home/discloud/taverneiro/programa`, com dependências próprias e venv criado no destino definitivo. Aguarde nos logs a mensagem `Programa persistente pronto`. Nas configurações da aplicação, defina o comando de início `node /home/discloud/taverneiro/programa/scripts/discloud/start.js` e reinicie ainda em SQLite. Esse ponto de entrada ajusta o diretório de execução e o caminho do extrator. Somente após conferir a versão persistente, ative o MySQL. A preparação não copia `config.json`, `runtime.json`, credenciais ou bancos da pasta de código; os dados continuam no volume atual. As próximas atualizações modificam a instalação persistente diretamente pelo portal, sem reenvio de ZIP.

**Imagem Docker antiga:** na implantação Docker validada, o rebuild ignorou o comando de início do painel e executou o `CMD` da imagem antiga. Nesse caso, após preparar o volume pela 3.6.1, é necessária **uma implantação de base** pelo Commit da Discloud com o pacote 3.6.2+. O `CMD` novo chama `image-entry.js`, que prioriza a instalação pronta no volume e recusa uma pasta persistente incompleta; não depende de o painel substituir o comando Docker. Essa implantação inicial não transfere bancos ou credenciais no pacote. Depois dela, os próximos rebuilds carregam a versão instalada no volume e as atualizações rotineiras continuam pelo portal/GitHub. Para aplicar novas variáveis na Discloud, use rebuild/deploy quando o painel indicar que estão pendentes; reiniciar o processo sozinho pode não aplicá-las.

A migração exige MySQL 8.0.19 ou superior (validada em MySQL 9.0.1), conexão privada e banco vazio dedicado ao Taverneiro. Configure `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER` e `MYSQL_PASSWORD` nas variáveis privadas. Confira o nome exato fornecido pela Discloud; o nome exibido na implantação atual é **Taverneiro**. Ative VLAN na aplicação, no mesmo cluster do banco. Não publique a conexão nem as credenciais no Git.

1. Instale a versão 3.6.0+ pelo atualizador do portal enquanto o banco principal ainda é SQLite. Guarde externamente um backup consistente e a chave do cofre. Preencher `MYSQL_*` sozinho não muda o banco.
2. Reinicie a aplicação na Discloud para carregar o supervisor compatível. Confira o funcionamento da versão ainda em SQLite.
3. Configure `TAVERNA_DATABASE=mysql` e reinicie a aplicação durante a manutenção. Bot e painel anteriores precisam estar encerrados. O inicializador faz uma cópia consistente em `backups/antes-mysql-*.sqlite`, verifica integridade, esquema e relacionamentos, importa todas as tabelas em uma transação e confere cada registro, incluindo BLOBs e o cofre criptografado.
4. Apenas depois da verificação, um recibo privado `banco-mysql.json` fixa o destino. O arquivo SQLite original fica preservado, sem receber novas gravações. Uma falha de conexão não cria banco vazio nem reativa esse SQLite antigo. Não remova o recibo para tentar reverter a migração.
5. Confira XP, playlists, histórico, configurações e estado do bot pelo portal. `/api/saude-painel` informa `banco: "mysql"` sem expor os dados da conexão. Não conecte uma segunda instância real para testar.

O cofre mantém a mesma chave AES do volume/ambiente; mudar o motor não exige recadastrar tokens ou cookies. A importação preserva o formato dos registros existentes, inclusive os documentos JSON legados, sem redesenhar as entidades nesta mudança.

Backups do MySQL usam uma transação de leitura consistente em conexão separada e geram arquivos SQLite portáveis, restritos e verificados. Esse formato serve para backup, não como banco ativo. A restauração pelo painel aplica os dados no MySQL transacionalmente, preservando as credenciais e a identidade atuais, como no fluxo existente. O atalho de restauração de arquivos SQLite recusa substituir o SQLite antigo quando MySQL está ativo.

O atualizador cria o backup a partir do MySQL e valida os registros remotos antes de liberar o bot. Se uma atualização falhar antes da liberação, o supervisor compatível restaura o snapshot no próprio MySQL, depois de preservar também uma cópia da situação atual. Recuperações para versões anteriores à 3.6.0 e trabalhos preparados em SQLite são bloqueados enquanto MySQL estiver ativo. Depois da liberação, continua proibida a restauração automática do banco.

A API síncrona do aplicativo legado é mantida por um driver `mysql2` isolado em worker, com consultas parametrizadas, revisões e bloqueio de escrita compartilhado. As chamadas aguardam a resposta; por isso, mantenha banco e aplicação próximos na rede privada. Falhas de transporte encerram a conexão sem repetir gravações de resultado incerto. Uma evolução futura para acesso inteiramente assíncrono deve preservar esses controles.

Testes de integração opcionais: com um MySQL 9.0.1 **local descartável** em `127.0.0.1:33316`, administrador `root` sem senha e acesso apenas local, execute `$env:TAVERNA_TEST_MYSQL='1'; npm.cmd run test:discloud`. A suíte cria usuários/bancos com nomes aleatórios `taverneiro_test_*`, usa somente dados sintéticos e os remove ao terminar. Ela não usa as variáveis privadas do banco de produção. Sem a opção, esses testes são pulados e as verificações unitárias continuam ativas.

O repositório desta distribuição é `FabricioBiscaino/taverneiro-discloud`; suas Releases são independentes da versão original. A fonte padrão do painel aponta para este repositório. Na primeira abertura, configurações vazias ou vindas de `FabricioBiscaino/taverneiro` ou `FabricioDBA/taverneiro` são migradas uma única vez, preservando preferências e histórico e descartando a consulta antiga em cache. Outras fontes personalizadas são mantidas.

O supervisor principal continua ativo enquanto troca o painel e o bot. O painel aceita somente pacotes `taverneiro-discloud-vX.Y.Z.zip`, de uma Release estável, com digest SHA-256 e manifesto `distribuicao=discloud`. Pacotes comuns do Windows não são instalados nesta cópia.

Prepare, revise e confirme pelo menu Atualizações. O bot é encerrado, um backup SQLite consistente é criado e os arquivos são verificados. Dependências usam ambiente sem credenciais. A nova instância abre em manutenção, verifica a versão, integridade e preservação dos dados antes de liberar gravações e reconectar o bot. Uma falha anterior à liberação usa o retorno de código e banco do atualizador. Após a liberação, não há restauração automática do banco.

Atualização pela aplicação não substitui a imagem original da hospedagem. Rebuild ou troca da imagem base exige uma manutenção própria com pacote atual, backup externo de dados/chave e validação do volume. Não exclua a aplicação para atualizar.

## Publicar uma versão estável

1. Desenvolva na branch permanente `FabricioBiscaino` e abra uma PR para `principal` em `FabricioBiscaino/taverneiro-discloud`, usando a conta `FabricioBiscaino`.
2. Atualize a versão em `package.json` e `package-lock.json`, execute os testes e gere o pacote com `npm.cmd run package:discloud`. O comando também atualiza o manifesto e a cópia do lockfile usada pelo Docker. Inclua essas alterações na PR e incorpore-a após a revisão.
3. Crie a tag `vX.Y.Z` no commit aprovado da branch `principal` e publique uma Release estável neste repositório, anexando `work/taverneiro-discloud-vX.Y.Z.zip` e as notas da versão. O GitHub precisa disponibilizar o digest SHA-256 do anexo. Os ZIPs automáticos de código-fonte não substituem o pacote do atualizador.
4. Confira no painel a fonte `FabricioBiscaino/taverneiro-discloud`. Uma Release com versão superior à instalada será oferecida para revisão e instalação. A publicação da Release não instala a versão automaticamente.

As Releases da versão original continuam no repositório original. Nenhuma Release foi publicada como parte da criação deste repositório separado.

## Portal e avisos automáticos (3.5.6)

Os menus ficam agrupados em Configuração, Participação, Música e integrações,
Proteção e suporte e Sistema. A busca encontra menus e campos; navegar para uma
função abre seu grupo automaticamente. A visão geral reúne indicadores de operação
e atalhos, e as explicações extensas ficam em guias recolhidos.

Com os avisos habilitados, acessar o portal consulta as Releases estáveis sem exigir
o botão **Verificar agora**. O resultado é compartilhado entre administradores e
reutilizado por até cinco minutos. Enquanto uma aba estiver visível, o portal
acompanha o resultado a cada minuto e solicita nova consulta quando o cache vence;
voltar à aba também confere a disponibilidade. Sem acesso ao portal, continua
valendo o intervalo em horas salvo nas preferências.

Uma nova versão aparece em um aviso no topo de qualquer menu e em um indicador na
navegação. O link leva à página de Atualizações para revisão. Após instalar, a
disponibilidade é recalculada em relação à versão em execução, evitando avisos
antigos para a mesma versão. Consultas simultâneas compartilham o cache; limites do
GitHub são respeitados, falhas permitem nova tentativa e a manutenção suspende as
consultas. Desativar os avisos suspende as consultas automáticas. A instalação não
acontece sozinha: preparação, revisão e confirmação continuam obrigatórias.

A partir da versão 3.5.9, a instalação é autorizada pelo botão **Confirmar
instalação**, sem digitar ATUALIZAR. A autorização continua vinculada ao pacote e
ao hash do plano revisado, com administrador revalidado, origem e CSRF conferidos,
backup e histórico preservados. A partir da 3.6.3, a recuperação usa somente o
botão **Confirmar recuperação**, mantendo a revisão dos efeitos e a cópia do estado
atual, sem digitar RECUPERAR. Ao atualizar uma
instalação mais antiga para 3.5.9, a primeira confirmação ainda segue a interface
antiga; o novo botão passa a valer depois que a versão for instalada.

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

## Acesso privado ao YouTube (3.5.3)

O áudio continua no canal de voz, pelos mesmos `/musica tocar` e `/playlist tocar`.
Se a conexão da hospedagem receber “Sign in to confirm you're not a bot”, abra
**Música → Acesso ao YouTube → Configurar acesso ao YouTube**. O status fica visível;
os campos de cadastro, teste e remoção ficam em **Configurações avançadas**, recolhidas
por padrão. Cadastre pelo próprio portal o arquivo Netscape de
cookies de **youtube.com**, de uma conta dedicada. O limite é de 64 KB; cookies de
outros domínios e sessões sem autenticação válida são recusados. Não envie o arquivo
pelo chat, GitHub, Releases ou formulário de variáveis da Discloud.

Siga o guia oficial de exportação: https://github.com/yt-dlp/yt-dlp/wiki/Extractors#exporting-youtube-cookies.
Use a sessão de uma janela privada e encerre essa janela após a exportação, conforme
as instruções do extrator. O uso de conta com extratores pode causar restrições no
YouTube. Cookies têm validade e podem precisar ser renovados; o cadastro não garante
a liberação caso a plataforma continue recusando a conexão.

A sessão permite somente vídeos públicos ou não listados; conteúdo privado da conta é filtrado.
A sessão persiste criptografada no cofre SQLite, sem retornar ao navegador, histórico
ou logs. O extrator recebe um arquivo temporário com acesso restrito, removido ao
terminar, falhar, parar ou trocar de faixa. Seus processos não herdam os tokens do
Discord nem a chave do cofre. Em uma interrupção abrupta do processo/sistema, arquivos
temporários podem exigir limpeza privada; nunca distribua `data/youtube-sessoes`.

No mesmo formulário, informe o código da playlist e a posição para **Testar acesso ao
YouTube**. O teste baixa somente um pequeno trecho, sem conectar outro bot ou publicar
no Discord, e informa uma categoria segura. Depois de confirmar o acesso, use
`/musica continuar` para retomar uma fila interrompida ou solicite a playlist novamente.
O botão de remover apaga a sessão do cofre, mas não encerra sessões na conta Google;
revogação no Google e remoção em backups são operações independentes.

A distribuição atualiza yt-dlp para 2026.12.6 por `requirements.txt`. O atualizador
reconhece essa mudança e instala as dependências da versão publicada no GitHub,
sem exigir Commit manual ou novo envio à Discloud. Bancos, configurações e credenciais
continuam excluídos do pacote público. Não cadastre cookies em `config.json` ou `.env`.

## Compatibilidade do primeiro ciclo de atualização (3.5.4)

Os instaladores 3.5.1–3.5.3 gravavam a autorização no histórico depois de gerar o
backup usado pela validação. Isso alterava o contador e podia retirar o evento mais
antigo do limite de 200 registros, causando um retorno automático mesmo com a nova
versão funcionando. Novas instalações gravam a autorização antes do backup.

Para atualizar uma instalação antiga pelo próprio portal, a nova instância em
manutenção confere que a única diferença de auditoria é exatamente a autorização do
trabalho validado. Mantém essa autorização em um registro privado pendente e apresenta
a auditoria do backup ao validador antigo. Após a validação, restaura a autorização
antes de reabrir o painel e o bot. Não altera o arquivo de backup e mantém a verificação
de XP, contas, configurações, playlists, atendimentos e demais dados. Diferenças de
auditoria não reconhecidas continuam bloqueando a ativação. A 3.5.3 foi retirada da
lista de Releases estáveis após esse diagnóstico; a distribuição passa para 3.5.4.

## Acompanhamento de atualizações (3.6.3)

A barra mostra progresso por etapas confirmadas: backup, encerramento, cópia, instalação, dependências e validação. Os percentuais representam etapas, não bytes transferidos ou uma previsão de duração. Na falta de conexão durante o reinício, mantém a última etapa e aguarda o portal; não anuncia sucesso enquanto o serviço ainda está em manutenção.

O acompanhamento pode ser retomado ao recarregar a mesma aba, inclusive na tela de login. Uma autorização temporária, emitida apenas após validar administrador, origem e CSRF, permite somente ler o progresso daquele trabalho por uma hora. Ela não permite instalar, recuperar, ler o cofre ou acessar configurações. O cabeçalho de consulta não usa o nonce de controle do instalador.

A partir da 3.6.5, a barra fecha automaticamente após uma atualização ou recuperação solicitada concluir com sucesso e o portal sair da manutenção. A autorização de acompanhamento é removida da aba para que a barra não reapareça ao recarregar. Falhas e retornos automáticos à versão anterior continuam visíveis para revisão; os resultados permanecem no histórico.

Ao recuperar uma versão anterior à 3.6.3, o acompanhamento retorna ao histórico quando identifica o portal na versão esperada. Como essa versão antiga não oferece a consulta por etapas, a barra não anuncia conclusão: confirme o resultado no histórico.

Os novos controles passam a valer depois de instalar a 3.6.3. A instalação dessa versão iniciada em uma interface anterior ainda usa o acompanhamento antigo. O aviso técnico sobre credenciais e callback foi removido da tela de login; a configuração continua documentada aqui. A confirmação RESTAURAR do menu de backups do banco não faz parte da recuperação de versão e permanece inalterada.

## Ambiente de áudio persistente (3.6.4)

Se `yt-dlp` retornar `cannot execute: required file not found`, confira também o interpretador do ambiente virtual. Na instalação analisada, o arquivo `bin/yt-dlp` existia, mas os arquivos `bin/python*` estavam ausentes. O teste de áudio conseguia ler a playlist e abrir os cookies no MySQL antes de falhar ao iniciar o extrator.

A partir da 3.6.4, o serviço verifica o módulo `yt_dlp` antes de abrir o portal e o bot. Se necessário, repara o ambiente com `python3 -m venv --copies`, preserva os pacotes existentes e valida novamente o extrator. Links de interpretadores antigos são preservados com sufixo `.antes-...`; os novos executáveis são arquivos reais para sobreviver à cópia dos arquivos da hospedagem. Somente se o módulo continuar indisponível as dependências de `requirements.txt` são reinstaladas nesse ambiente privado. As operações não abrem nem alteram banco, playlists ou cofre.

O reparo fica no pacote do atualizador e funciona ao instalar a versão pelo portal, sem enviar outro ZIP pela página Commit. Instalações novas também criam o ambiente com `--copies`. O teste de acesso ao YouTube passa a informar componente de áudio indisponível em erros de execução como `ENOENT`, em vez de atribuir a falha à fonte. Bloqueios e expiração de sessões do YouTube continuam sendo falhas distintas e não são corrigidos pela troca de banco.

## Áudio isolado das consultas ao banco (3.6.9)

A conexão de voz, yt-dlp, FFmpeg, volume e codificação agora executam em um worker
dedicado a cada sessão de voz. O processo principal continua responsável pelo
Discord, pelas permissões, pela fila, pelo painel e pelas consultas ao MySQL.
Somente eventos de conexão e controles atravessam a ponte entre os processos;
os pacotes de áudio são preparados e enviados inteiramente pelo worker.
Uma espera síncrona pelo banco deixa de bloquear o relógio do áudio em reprodução.
Os comandos `/musica tocar` e `/playlist tocar` permanecem iguais.

Não há migração de tabelas, alteração no formato dos registros ou mudança das
credenciais do banco. O worker não abre MySQL nem cofre e não recebe suas senhas,
a chave do cofre ou o token do bot. Ele utiliza os eventos de voz do cliente Discord
existente, sem iniciar outro bot. A sessão privada do YouTube continua temporária,
com os mesmos filtros e limpeza; encerrar o bot aguarda o encerramento do áudio.

Os testes usam áudio sintético, player e codificador reais, FFmpeg e um MySQL local
isolado com consulta lenta. Também verificam fila de 31 faixas, pausa, volume,
gerações antigas, falhas e encerramento. Não conectam ao Discord real. A correção
isola o áudio das esperas do banco; bloqueios do YouTube, sessão expirada, saturação
de CPU e falhas de rede ainda exigem diagnóstico próprio. O preparo de uma nova
faixa e a resposta aos comandos podem aguardar o processo principal.

Instale a versão pelo atualizador do portal. Não é necessário reenviar arquivos
pela opção Commit da Discloud, alterar tabelas ou cadastrar novamente o bot.

## Divulgação dos grupos pelo portal (3.6.10)

Em **Formar Grupo**, o administrador escolhe vários canais públicos de texto,
o tipo de menção e os intervalos relativos ao início de cada partida. O padrão
começa 120 minutos antes, com intervalo de 60 minutos antes do início, e avisa
a cada 30 minutos durante a primeira hora de jogo. Não há novo aviso exatamente
no início. Para uma partida às 19h, o exemplo é 17h, 18h, 19h30 e 20h; para outros
horários, os mesmos deslocamentos são calculados automaticamente, inclusive
quando atravessam a meia-noite. Os controles existem somente no portal.

Cada grupo mantém um aviso ativo por canal. No próximo horário devido, o bot apaga
seu próprio aviso anterior e publica o novo com a menção permitida. Editar uma mensagem
não gera outra notificação no Discord, por isso apenas atualizações de situação são
feitas por edição silenciosa. Se a exclusão falhar, o envio naquele canal é adiado
para evitar duplicação; os demais canais continuam. Um identificador de envio ajuda
o Discord a reconhecer novas tentativas recentes da mesma publicação.

O aviso usa o mesmo card da criação do grupo, incluindo detalhes, participantes,
fila, reservas, sala e os botões de participar, sair e encerrar. As permissões originais
continuam válidas; encerrar exige organizador ou equipe. Apenas mensagens registradas
como aviso atual naquele canal aceitam os botões, e mensagens substituídas são recusadas.

O agendamento é conferido a cada 30 segundos. O último aviso aceita até um minuto
de atraso desse ciclo. Horários perdidos não são reproduzidos em sequência após
reinício, e os horários já enviados são preservados nos registros existentes.
Grupos encerrados, lotados, com reservas, fila ou sala vazia não recebem divulgação.
Ao retirar um canal da seleção, seu aviso antigo perde os botões; limpar a seleção
desativa todos os destinos. O canal único de versões anteriores é preservado na
primeira leitura, sem substituir escolhas posteriores. Não há alteração de tabelas.

## Fila de voz e confirmação pessoal (3.6.11)

A validação do código anterior encontrou sala privada do grupo, fila com reservas,
convites privados de vaga e movimento ao aceitar, além de uma sala de entrada fixa.
Faltavam uma sala temporária por fila e a confirmação pessoal perto do início.
Os novos controles ficam em **Formar Grupo**, somente no portal administrativo.

Quando há fila, o bot cria uma sala privada na categoria do grupo. Acesso é limitado
à fila, reservas/reconfirmações pendentes, equipe e bot. Aceitar a vaga concede acesso
à sala principal e move quem já está em voz. Sem ninguém aguardando, a sala da fila
é removida; a reserva ainda não aceita mantém a sala. Só salas criadas e registradas
por este grupo, no mesmo servidor e categoria, podem ser alteradas ou removidas.
O Discord limita permissões individuais por canal: filas que excedam esse limite
continuam registradas, com falha de voz informada à equipe. Não amplia a sala a todos
para contornar esse limite. Salas de outros grupos e canais externos ficam preservados.

Cinco minutos antes do início, confirmados e pessoas aguardando recebem uma pergunta
privada com **Vou participar** e **Não vou participar**. Quem recusa sai da participação
e de suas reservas. Quem confirma na fila mantém a posição, sem ganhar vaga por isso.
No início, apenas confirmados que ficaram sem resposta recebem uma segunda pergunta.
A vaga fica reservada até dez minutos após o início; sem resposta, é liberada para a
fila. Aceitar a segunda pergunta mantém a vaga. Quem respondeu sim à primeira não
recebe a segunda. Recusar não transfere nem cancela a organização automaticamente.

Depois do início, cada convite de vaga tem cinco minutos para ser aceito. Recusa ou
vencimento remove a reserva e chama o próximo, na ordem. Quem não respondeu à primeira
pergunta enquanto estava na fila permanece aguardando seu convite. Os prazos são
conferidos no ciclo de 30 segundos. Tokens pessoais, mensagem original, geração,
início e prazo são validados; reagendar ou encerrar invalida perguntas anteriores.
O estado e as respostas usam os registros atuais, sem criar ou modificar tabelas.

As DMs continuam sujeitas às configurações de cada membro; falhas são informadas à
equipe pelo fluxo existente. Isso não confirma presença automaticamente. Se o serviço
não chegou a iniciar a segunda etapa antes de seu prazo, não presume que essa segunda
pergunta foi feita para retirar a vaga. Grupos antigos que já começaram sem este fluxo
também não têm seus participantes removidos na instalação da versão.

Quem está offline não pode ser conectado pelo bot: recebe o link da sala. Ao entrar
em voz, participantes vinculados a um único grupo são movidos à sala correspondente;
com múltiplos grupos, o bot evita escolher por eles. A sala da fila e a confirmação
pessoal podem ser desativadas separadamente pelo administrador. O pacote é instalado
pelo atualizador do portal; não exige novo envio à Discloud.

## Abertura programada da sala principal (3.6.12)

Em **Formar Grupo**, o administrador configura **Criar a sala de voz antes do início**.
O padrão é 30 minutos, com valores de zero (no início) até 1440 minutos. O grupo,
o card e as inscrições continuam sendo criados normalmente; antes da abertura,
o card informa a data/hora programada. Se o grupo for criado depois desse prazo,
a sala principal é criada imediatamente. O ciclo automático de 30 segundos verifica
o início de cada grupo, sem depender do fuso da hospedagem nem de um temporizador
em memória. Iniciar manualmente uma partida também permite abrir sua sala.

Reagendar ou mudar a antecedência recalcula a abertura de salas ainda não criadas.
Salas existentes são preservadas, inclusive quando ocupadas. O controle de ativar
salas e as verificações de servidor/categoria/autoria permanecem válidos. A criação
agenda a transferência dos confirmados que já estão em voz; offline recebe orientação
e pessoas vinculadas a vários grupos não são movidas automaticamente para um deles.
Falhas de movimento ficam para nova tentativa no ciclo de manutenção.

A sala da fila continua independente, sem antecipar a criação da principal.
Quem for promovido antes da abertura pode continuar fisicamente na sala da fila
enquanto aguarda a principal, mesmo sendo o último: o bot evita desconectá-lo.
Ao abrir a principal, ele é transferido e a sala de espera é removida se ninguém
mais aguarda. Avisos, confirmações privadas e prazos de reserva continuam iguais.

O pacote preserva tabelas, dados e credenciais e é instalado pelo atualizador do portal.
Os testes usam clientes sintéticos, sem conectar o bot real ao Discord; cobrem
limites de horário, criação de grupo/inscrição, fila independente, promoção antecipada,
reagendamento, reinício, configuração do portal e preservação de salas existentes.

## Entrada manual nas salas do grupo e da fila (3.6.13)

A partir desta versão, Formar Grupo não transporta pessoas entre canais. Inscrição,
aceite de reserva e confirmação privada concedem acesso e informam o link da sala.
Criar a sala no horário programado, entrar em voz ou fazer manutenção da fila também
não causa movimentação. A fila de transferências pendentes de versões anteriores
é descartada para impedir que um reinício reative esse comportamento.

O horário de abertura, as confirmações de participação, os convites da fila e seus
prazos permanecem ativos. Cada pessoa escolhe quando entrar ou trocar de sala.
Se alguém for promovido enquanto está fisicamente na sala da fila, pode permanecer
ali até sair por conta própria. Sem fila, a sala temporária é removida após a saída
dos confirmados. Revogar acesso de quem perdeu a participação e encerrar uma fila
continuam podendo desconectar membros; isso não transporta pessoas para outro canal.

O portal explica a entrada manual e os resultados não anunciam uma transferência.
As tabelas são preservadas. Instale pelo atualizador do portal. A validação usa
clientes sintéticos e verifica ausência de transporte ao participar, aceitar reserva,
confirmar presença, abrir a sala, entrar em voz e processar pendências antigas.
