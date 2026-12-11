# Taverneiro — versão 3.5.0

Bot em português do Brasil para a Taverna do Norte. Inclui funções de participação, XP com títulos, promoções Steam e Epic Games, música, recepção, despedidas, moderação e auditoria. Biblioteca de Guias não foi incluída.

Os dados agora ficam em SQLite. O token e o Client Secret são criptografados pelo Windows dentro desse banco. O painel exige login no Discord e a permissão **Administrador na Taverna do Norte**, independentemente do nome do cargo. O dono do servidor também tem acesso. Gerenciar servidor sozinho não libera o painel.

As alterações estão organizadas da versão mais recente para a mais antiga. As instruções de instalação, permissões, painel, backups e migração estão reunidas em **Orientações gerais**, ao final.

## Versão 3.5.0 — Aventuras Esquecidas

Uma função para escolher, em comunidade, jogos que os membros já possuem e deixaram na biblioteca. Cadastro manual: não solicita login Steam, lista privada da biblioteca nem credenciais. Uma rodada aberta por vez. O card público é editado ao longo das etapas, sem uma nova mensagem para cada participação.

### Ativar e preparar

1. Instale a atualização com bot/painel parados e backup externo, preservando **data, runtime.json e config.json**. Use `atualizacao-completa-2.x-para-3.5.0.zip`; do zero, `taverneiro-v3.5.0-completo.zip`.
2. No painel → **Aventuras Esquecidas**, selecione um canal público de texto e habilite a função. Ela começa pausada em instalações existentes até a equipe configurar o destino. Se quiser criar os canais pelo bot, um responsável com Gerenciar servidor usa `/taverna preparar`; o novo destino é **📜・aventuras-esquecidas**. Também pode selecionar `/taverna canal modulo:aventuras canal:...`.
3. Configure prazo de indicações e de votação, cada um entre **1 e 336 horas**. Padrões: **72 horas** e **48 horas**. Cada membro pode indicar de **1 a 5 jogos** (padrão **2**), com até **10 jogos diferentes por rodada**. Os prazos e o limite por membro são registrados na abertura e valem para essa rodada; editar o painel muda as próximas.
4. Escolha, opcionalmente, cargos responsáveis que já tenham poderes de moderação. Gerenciar servidor e os cargos da equipe geral também gerem rodadas. Administrador continua necessário para acessar o painel. Membros comuns podem indicar, retirar suas indicações, consultar e participar dos seletores, mas não abrir, organizar ou encerrar rodadas.
5. Ative/configure também **Formar Grupo** e **Agenda** se quiser transformar o resultado em uma jogatina. Salve e reinicie quando indicado para registrar `/aventura`.

### Comandos e participação

Todos os comandos ficam na central do bot; respostas pessoais são privadas. Os botões e seletores funcionam no card público vinculado ao registro, mesmo fora da central.

| Quem | Comando | O que faz |
| --- | --- | --- |
| Membro | `/aventura indicar jogo:Terraria` | Indica um jogo que possui; marca automaticamente Tenho, sem marcar interesse |
| Membro | `/aventura lista` | Consulta jogos, etapa, prazo e contagens |
| Membro | `/aventura retirar [jogo:...]` | Retira sua indicação enquanto as indicações estiverem abertas; informe jogo se indicou mais de um |
| Membro | `/aventura resultado` | Consulta o resultado e os links da jogatina |
| Equipe | `/aventura abrir` | Inicia uma rodada com os prazos do painel |
| Equipe | `/aventura votar` | Encerra indicações e abre a votação; após empate ou nenhum voto, abre outra votação |
| Equipe | `/aventura organizar [organizador:@membro]` | Abre formulário de horário de Brasília, vagas, duração e detalhes |
| Equipe | `/aventura encerrar motivo:...` | Encerra a rodada e mantém o resultado no mesmo card |

O card oferece **Jogos que tenho** e **Jogos que quero jogar**, com seleção de vários jogos; limpar a seleção remove suas escolhas. **Escolher meu voto** aparece na votação: um voto por pessoa, substituível até o prazo. **Indicar jogo** abre um formulário. **Retirar meu interesse** remove somente o interesse em jogar, preservando Tenho e o voto. Jogos repetidos são rejeitados, inclusive variações simples de maiúsculas/acentos. Retirar uma indicação elimina suas referências, sem reutilizar o identificador do jogo.

### Prazos, resultados e jogatina

O bot confere as etapas a cada ciclo de aproximadamente **30 segundos** enquanto conectado e com a função ativa. No prazo, passa de indicações para votação e, depois, para resultado. Um comando recebido depois do prazo também confere a transição. Sem indicações, cancela a rodada com motivo. Com apenas um jogo, escolhe esse jogo sem inventar votos. Empate ou nenhum voto não gera escolha aleatória: a equipe abre nova votação; no empate, participam somente os empatados.

**Interesse não reserva vaga.** Ao organizar, o formulário recebe data/hora `AAAA-MM-DD HH:MM` em Brasília, entre um minuto e 365 dias no futuro, **2–32 vagas**, **1–24 horas** na agenda e detalhes opcionais. O organizador precisa ser um membro humano que concluiu a triagem e não esteja em tempo de espera. Se não informado no comando, quem organiza assume essa função.

São criados um **grupo**, com somente o organizador confirmado inicialmente, e uma **atividade na agenda**, sem confirmações herdadas. Os interessados entram pelo card do grupo e confirmam presença na agenda. Esta conversão cria cartões; não cria evento nativo do Discord, palco ou sala de voz diretamente. As regras de voz, lista de espera e lembretes do grupo continuam sendo as existentes.

Repetir a organização ou retomar após falha de publicação reutiliza os registros vinculados, sem duplicar nem reagendar o que já foi criado. Se um deles foi removido/expurgado, não o recria: use os comandos próprios para preparar outra partida. Encerrar a rodada não encerra ou cancela automaticamente o grupo e a agenda. Abra uma nova rodada quando a anterior estiver encerrada.

### Persistência, pausa e aparência

Rodadas, escolhas, votos, prazos, vínculos e contadores numéricos próprios são salvos no store `atividades` do SQLite. Códigos de Aventuras Esquecidas são independentes das demais funções. Rodadas encerradas entram no expurgo de históricos após dez dias, respeitando registros pendentes de publicação; contadores continuam sem reutilizar números.

Formulários são pessoais, expiram em **15 minutos**, são consumidos uma vez e deixam de valer após reinício. Abrir um novo formulário invalida o anterior do mesmo usuário. Alteração de etapa/resultado ou substituição do card pode exigir abrir outro. Não são salvos como formulário pendente no banco.

Desativar a função ou o comando interrompe participação, publicações e transições automáticas, preservando os dados. Ao reativar, prazos vencidos são conferidos; uma votação iniciada nessa retomada recebe seu prazo completo. Configurações das funções exigem reinício como nas demais seções do painel.

Em **Mensagens e aparência → Aventuras Esquecidas**, edite título, texto e rodapé usando `{conteudo}` para manter os dados da rodada, ou substituições literais. A prévia usa dados fictícios. Seletores, IDs, votos e permissões continuam controlados pelo bot.

**Compatibilidade:** 42 comandos principais. Os 41 anteriores foram preservados, com a nova opção `aventuras` em `/taverna canal`. Dependências e configuração privada preservadas. Nenhum bot real ou canal do servidor foi alterado durante a manutenção.

## Versão 3.4.0 — Atualizador pelo GitHub

O menu **Atualizações** verifica Releases estáveis, prepara o pacote e permite instalar após revisão. Consultas automáticas apenas avisam; **nunca instalam sozinhas**. O acesso continua exclusivo de administradores, com login Discord, confirmação de permissão, origem e CSRF. Nenhum comando do Discord foi acrescentado ou modificado.

### Primeira instalação desta versão

1. Pare o bot e a execução do painel. Faça um backup externo da instalação e da pasta de dados.
2. Extraia **atualizacao-completa-2.x-para-3.4.0.zip** na pasta atual. Preserve **data, runtime.json e config.json**. Esse ZIP contém todos os arquivos públicos necessários, inclusive o manifesto de atualização. Primeira instalação do zero: use **taverneiro-v3.4.0-completo.zip** e siga as Orientações gerais.
3. Reabra o painel pelo atalho oficial. Mantenha **Node.js 24** e a mesma conta do Windows que consegue abrir o cofre; o usuário precisa gravar na pasta da instalação, inclusive se estiver em Program Files.
4. Entre com Discord e abra **Atualizações**. Informe `usuario/repositorio` ou o endereço desse repositório no GitHub. Não foi criado, configurado ou publicado nenhum repositório automaticamente.
5. Em repositórios públicos o token é opcional. Para um privado, crie um [token de acesso refinado](https://github.com/settings/personal-access-tokens/new), restrito ao repositório, com **Contents: Read-only**. Cole somente no campo privado do painel; ele fica criptografado no cofre SQLite do Windows. Campo vazio mantém o token existente. Não envie credenciais pelo chat nem as coloque em Releases.
6. Salve a fonte. Configure as consultas automáticas entre 1 e 168 horas (padrão 6), ou use **Verificar agora**. A consulta manual tem intervalo mínimo de um minuto e respeita limites do GitHub. Consultas automáticas exigem que o painel esteja em execução.

### Como instalar as próximas versões pelo painel

- A tela mostra a versão instalada, a versão estável mais recente, notas e histórico. A visão geral avisa quando houver atualização disponível e avisos estiverem habilitados.
- Clique **Preparar atualização**. O bot continua funcionando enquanto o pacote é baixado e verificado: tamanho, SHA-256 fornecido pelo GitHub, manifesto, hashes dos arquivos, caminhos permitidos, versão e compatibilidade com Node. São aceitos ZIPs de até 25 MiB, com expansão limitada. Pacotes incompletos ou que tentem substituir dados privados são rejeitados.
- Revise os arquivos, a necessidade de reinstalar dependências e eventuais arquivos locais personalizados. Estes exigem confirmação adicional de substituição. O plano expira após 30 minutos; alterações posteriores nos arquivos ou na Release exigem nova preparação.
- Digite **ATUALIZAR** e confirme. Alterações ainda não salvas no painel serão descartadas. O bot é parado, um backup verificado do banco e uma cópia dos arquivos anteriores são criados, e um auxiliar independente assume a instalação. A música é interrompida.
- O auxiliar substitui os arquivos públicos e, se o lockfile mudou ou faltam dependências, executa `npm ci --omit=dev --no-audit --no-fund`. Nessa situação é necessária conexão com a internet. A versão não executa instruções de instalação enviadas pelo navegador ou por notas da Release.
- O painel é reaberto; entre novamente com Discord. Se o bot estava em execução, a retomada é solicitada e conferida por heartbeat da nova versão; se estava parado, permanece parado. Quando estava online, o auxiliar também espera confirmar a conexão. Falha ou demora acima do prazo pode causar recuperação automática.

**Preservação e recuperação:** a atualização normal mantém `config.json`, `runtime.json`, `data`, cofre, preferências e progresso. As cópias ficam em `data/atualizacoes` (ou na pasta de dados configurada) e não são apagadas automaticamente. Elas podem ocupar espaço; mantenha um backup externo antes de qualquer limpeza. Nunca apague `data` para atualizar.

Se a instalação falhar, o auxiliar tenta restaurar os arquivos e **o banco inteiro do backup anterior à atualização**. Registros criados depois desse backup podem ser perdidos; ações feitas no Discord não são desfeitas. Uma cópia do banco encontrado antes da recuperação é preservada. Não há garantia de sucesso se faltarem permissões, espaço, Node ou dependências.

Se o painel não voltar, **pare todas as instâncias do bot e do painel** e execute `atalhos/manutencao/Recuperar atualizacao.cmd`. Esse atalho usa a cópia independente do auxiliar e não depende de `node_modules`. O histórico também oferece **Recuperar versão anterior**, com o botão **Confirmar recuperação** a partir da versão 3.6.3, quando a última atualização concluída ainda é elegível. Recuperações iniciadas pelo painel também preservam uma cópia atual. Depois, confira os dados e o estado do bot.

### Publicar os pacotes para o seu bot

1. Crie ou escolha um repositório GitHub que você controla. Use somente um repositório confiável: seus pacotes contêm código executado na hospedagem.
2. Para cada versão, prepare o pacote oficial completo de atualização com `atualizacao-manifesto.json` na raiz. O manifesto declara schema 1, versão, atualizador mínimo, Node 24 e caminho/tamanho/SHA-256 de **todos** os arquivos públicos, exceto o próprio manifesto. O pacote de atualização não inclui `config.json`, `runtime.json`, `data`, tokens, dependências instaladas ou testes. Alterar um arquivo exige regerar seus hashes e empacotar novamente.
3. Siga [Criar uma Release no GitHub](https://docs.github.com/pt/repositories/releasing-projects-on-github/managing-releases-in-a-repository). Use a tag estável `v3.4.0` (nas futuras versões, o número correspondente), acrescente notas e anexe **atualizacao-completa-2.x-para-3.4.0.zip**, sem renomear o arquivo. Publique como a versão mais recente, sem marcar rascunho ou pré-lançamento. Não use os ZIPs automáticos de código-fonte.
4. O GitHub deve informar o digest SHA-256 do anexo na [API de Releases](https://docs.github.com/en/rest/releases/releases). O painel confere esse digest antes de instalar. Repositórios privados exigem acesso ao repositório tanto para consultar quanto baixar o anexo.
5. A versão 3.4.0 instalada só oferecerá versões **superiores**, como 3.4.1. Não publica versões, não sobe arquivos nem atualiza Node automaticamente. Pacotes que exijam um atualizador mais recente, outra versão principal de Node ou remoção de arquivos devem ser instalados manualmente conforme as instruções da versão.

O mecanismo não cria repositórios nem configura credenciais GitHub do usuário. A instalação na hospedagem e a publicação das Releases continuam sob responsabilidade do administrador.

## Versão 3.3.0 — Painel completo, textos editáveis e perfil do bot

### Administração pelo Balcão

- **Visão geral:** versão instalada e versão em execução (se confirmada pela nova versão do bot), estado da conexão, tempo de execução online confirmado, funções de participação ativas, último backup e últimas falhas operacionais. Sem comunicação recente, a tela não inventa tempo online nem versão remota. Falhas exibem orientação e códigos seguros, sem conteúdo privado.
- **Busca:** pesquise opções por nome ou identificador, incluindo “quiz”, “cargo” e “tempo da mesa”. O resultado abre a seção e destaca o campo.
- **Revisão:** a barra informa alterações pendentes. Revisar e salvar lista os valores anteriores e novos; é possível voltar ou descartar. Alterações das funções exigem reinício e avisam que a música será interrompida. A gravação mantém validação de revisão para impedir sobrescrita por formulário antigo.
- **Diagnóstico por função:** use o botão na seção ou o menu próprio. A conferência lê as permissões atuais do Discord e também pode analisar o rascunho do formulário. Aponta canais/cargos inacessíveis, visibilidade e permissões de publicação; o ranking exige Anexar arquivos. Não publica testes nem altera o servidor.
- **Ajuda:** campos mostram limites e orientações; cada função conserva a explicação de funcionamento e destinos.
- **Celular:** menu recolhível, campos legíveis, barra de salvar acessível e revisão em janela adaptada.
- **Histórico:** últimas 200 operações do painel, com ID do administrador, data, ação e antes/depois das configurações. Textos de modelos, imagens e credenciais são registrados como alteração, sem copiar valores privados. Valores extensos são resumidos; o histórico começa nesta versão e não registra alterações externas feitas diretamente no Discord.
- **Backups:** criar, listar, conferir e restaurar cópias verificadas da pasta de backups desta instalação. A confirmação exige digitar RESTAURAR. Antes de restaurar, o painel para o bot e cria uma cópia do estado atual. Dados, mídias e vínculos são restaurados em transação; cofre, parâmetros de instalação e histórico administrativo atual são preservados. O bot fica parado para conferência. Canais, cargos e mensagens já alterados no Discord não são revertidos. Não aceita caminhos arbitrários nem arquivos enviados pelo navegador.

### Mensagens e aparência — sem editar código

Abra **Mensagens e aparência**. O catálogo inclui cards de grupos, agenda, campeonatos, votações, destaques, quiz, conquistas, mentores, aniversários, atendimento, playlists, boas-vindas, despedidas, balcão, promoções, streamers, aprovações, auditoria, avisos musicais, anúncios e notificações. Textos dos quadros de XP/quiz e rótulos das imagens também podem ser ajustados.

Os campos padrão são `{titulo}`, `{conteudo}` e `{rodape}`: preservam o texto gerado pela função. Para acrescentar uma introdução, por exemplo, escreva `Preparem suas canecas!` e mantenha `{conteudo}` na linha seguinte. Para mudar somente uma frase do texto padrão, use **Substituições de textos e rótulos**: `Sobre a partida` → `Nossa aventura`. Copie a frase da prévia. As substituições são literais, sem executar código. Não substitua números, nomes ou dados dos participantes.

Variáveis disponíveis: `{titulo}`, `{conteudo}`, `{rodape}`, `{bot}`, `{servidor}`, `{usuario}`, `{username}`, `{jogo}`, `{horario}`, `{codigo}`. Nem toda publicação tem todas as informações; a ausência aparece como “Não informado”. Use a prévia para conferir. O limite é 200 caracteres no título, 3000 no modelo de texto e 500 no rodapé, com até 30 substituições por publicação. O limite total dos modelos é 100 KB. Os textos finais respeitam os limites de mensagem/embed do Discord. Não é permitido HTML executável ou expressão de código. Novas menções literais são neutralizadas e a política de menções da função permanece.

**Prévia:** cards principais usam a função real com dados fictícios e controles demonstrativos; imagens de XP/quiz são desenhadas localmente, sem consultar avatares externos. As prévias não publicam nada. Os demais avisos têm exemplos demonstrativos. Use Restaurar texto padrão para remover uma personalização e revisar/aplicar para salvar. Nas imagens, edite as frases/rótulos pela lista de substituições; o layout e as pontuações continuam sendo gerados pelo bot.

A edição não altera IDs, protocolos, botões, permissões, anexos, evidências de auditoria ou o conteúdo privado dos relatos dos tickets. Promoções preservam a validade técnica e auditoria conserva sua identificação para a limpeza automática. O título/texto de apresentação pode ser personalizado; os dados operacionais continuam vindo da função.

**Aplicação sem reinício:** mensagens e aparência ficam em um store SQLite próprio, `apresentacao`, separado da configuração operacional. O bot lê alterações em até cinco segundos. Valem para novos envios e próximas atualizações elegíveis dos cards/quadros. Pausas e controles de ativação permanecem; não há reescrita em massa do histórico nem recriação de posts apagados para aplicar uma edição. Mudanças de configuração das funções, intents e credenciais continuam usando o reinício necessário.

### Nome e foto do bot

Na mesma seção, escolha um nome de 2 a 32 caracteres e envie foto **PNG ou JPEG de até 256 KB**, entre 32 e 2048 pixels por lado; prefira imagem quadrada. A imagem é validada e salva no SQLite; não se usa URL remota nem caminho de arquivo enviado pelo navegador. Usar foto padrão restaura a imagem distribuída com o bot.

O bot solicita a alteração do nome global, do apelido existente que esconda esse nome e da foto do perfil/ícone da aplicação. As solicitações dependem da conexão, permissões e limites do Discord; salvar no painel não garante aceitação imediata. Nome/foto não são reenviados a cada consulta; mudanças sucessivas têm intervalo mínimo de um minuto e uma recusa pode exigir aguardar e reiniciar para tentar novamente. A visão geral informa o resultado. O nome administrativo da aplicação no Developer Portal, IDs, credenciais, tarefa do Windows e caminhos de instalação são preservados. O produto continua identificado como Taverneiro no painel e nos atalhos.

### Atualizar

Pare bot e execução do painel, faça backup externo e preserve **data, runtime.json e config.json**. Extraia **atualizacao-completa-2.x-para-3.3.0.zip** na pasta atual e reinicie o painel e o bot. Primeira instalação: **taverneiro-v3.3.0-completo.zip**. Mantidos 41 comandos principais, sem alterações das definições de comandos nesta versão. A solicitação de mover usuários automaticamente para a música foi cancelada e não foi incluída. O bot remoto não foi instalado/atualizado durante esta manutenção.

## Versão 3.2.0 — Metas, votação musical, atendimento por categoria e perfil do quiz

### XP e Ranking

`/nivel` mostra quanto falta para o próximo título, mantendo os títulos e a curva de XP existentes. Use `/nivel meta:30` para salvar sua meta pessoal e `/nivel meta:0` para removê-la. A meta precisa estar acima do nível atual, com limite de nível 1000; somente o próprio membro pode alterá-la. Ao alcançar a meta, o cartão informa a conclusão. Não concede pontos, não altera cargos nem muda os limites contra spam. O painel **XP e Ranking** permite ocultar as metas e o progresso até o título, preservando a preferência salva. Metas e progresso permanecem no SQLite após reinícios e migrações.

### Música

`/musica pular` e o botão **Pular** do aviso atual passam a votar. Cada ouvinte humano, presente e com escuta habilitada tem um voto por faixa. Por padrão, são necessários 50% dos ouvintes, arredondando para cima, com mínimo de dois votos limitado ao número de ouvintes: uma pessoa sozinha consegue pular. Bots, membros pendentes, em tempo de espera ou ensurdecidos não contam. Sair da sala remove o voto e recalcula o necessário. A equipe com Gerenciar servidor, Gerenciar mensagens, Moderar membros ou um cargo de equipe configurado pode pular diretamente. Todos precisam estar na sala do bot.

No painel **Música**, ajuste percentual (1–100%), mínimo (1–20) e prazo (10–600 segundos; padrão 60). Desativar a votação restaura o controle direto. A votação expira sem pular se não houver votos suficientes e reinicia a cada faixa. O aviso continua sendo a mesma mensagem, editada com a contagem; é apagado quando a reprodução termina. Botões de outra mensagem ou faixa não votam na música nova. A votação é transitória e não retoma após reiniciar o bot, assim como o áudio.

### Chamar a Guarda

Use o botão **Abrir atendimento** do painel já publicado, ou `/atendimento abrir` sem argumentos na central. O membro recebe um seletor privado e um formulário de Dúvida, Denúncia, Problema técnico ou Recurso de punição. Em **Chamar a Guarda**, o administrador pode editar até dez categorias com uma a três perguntas de até 45 caracteres por pergunta, além de desativar os formulários. A primeira resposta é obrigatória; cada resposta aceita até 700 caracteres. Arquivos e detalhes adicionais podem ser enviados no canal privado após a abertura.

As respostas são enviadas somente ao canal privado do ticket, visível ao solicitante, à equipe e aos administradores. O banco salva o protocolo e a categoria, sem copiar as respostas. Os formulários abertos expiram em 15 minutos ou quando o bot reinicia; reabrir substitui o formulário anterior do mesmo usuário. Perguntas alteradas exigem um novo formulário. Se já houver atendimento aberto, o membro é orientado a continuar nele. Mantidos protocolos por função, privacidade e limite de um atendimento aberto. Os campos antigos `assunto` e `descricao` continuam disponíveis para abertura direta; com formulários desativados, o botão abre o canal como antes.

### Desafio do Bardo

As 60 perguntas existentes receberam uma explicação curta, revelada no mesmo cartão somente após encerrar a rodada. O painel **Desafio do Bardo** permite desligar explicações e registro de estatísticas separadamente. A dificuldade e as categorias continuam configuráveis como antes.

Novo subcomando `/quiz perfil`: consulta privada de perguntas respondidas, acertos, aproveitamento, pontos da temporada, melhor sequência de acertos nas respostas contabilizadas e resultados por categoria. As estatísticas começam nas rodadas encerradas após esta atualização com o registro habilitado; não reconstrói rodadas antigas nem concede XP. Os totais agregados ficam no SQLite e sobrevivem ao expurgo de perguntas antigas. Desativar o registro preserva o histórico, sem contabilizar rodadas encerradas durante a pausa. O ranking e a troca de temporada continuam independentes dessas estatísticas.

### Instalar a atualização

Pare o bot e a execução do painel. Faça backup externo e preserve **data, runtime.json e config.json**. Extraia **atualizacao-completa-2.x-para-3.2.0.zip** na pasta atual e reinicie. Para instalar do zero, use **taverneiro-v3.2.0-completo.zip**. Não precisa instalar versões intermediárias nem cadastrar novos comandos principais: permanecem 41. Ao conectar, o bot registra a opção `meta`, o subcomando `quiz perfil` e os campos opcionais de atendimento. As novas opções do painel recebem padrões aditivos, sem sobrescrever configurações existentes. Nenhuma hospedagem ou canal real foi atualizado durante a preparação deste pacote.

## Versão 3.1.0 — Códigos numéricos por função e tickets a partir de 1

Cada função que gera registros tem sua própria sequência numérica: **1, 2, 3…**. Um grupo 1, uma agenda 1, uma playlist 1 e um atendimento 1 podem existir ao mesmo tempo; o comando determina em qual função procurar. Painéis e quadros automáticos não consomem a sequência dos tickets. Os códigos permanecem numéricos, sem prefixos.

### Migração dos registros existentes

Os registros que ainda existem no banco são renumerados por função, em ordem de criação. Isso inclui tickets antigos, abertos ou concluídos: atendimento 1, atendimento 2 etc. Dados já expurgados não são recriados. A migração ocorre uma única vez e, antes da primeira gravação na inicialização normal, o bot faz backup do banco; se o backup falhar, não prossegue. Reiniciar ou expurgar históricos não reinicia os contadores nem reutiliza números.

Os IDs internos não mudam: mensagens, botões existentes, canais, participantes, anexos e vínculos SQLite continuam associados aos mesmos registros. Somente o código mostrado ao membro e usado nos comandos é renumerado. Não use os números antigos digitados em comandos como se fossem aliases: eles podem agora corresponder a outro registro. Consulte o código atual no card, na fila de atendimento ou na listagem da função. Botões antigos válidos continuam apontando para o registro original.

### Tickets e nomes dos canais

Novos tickets começam em **atendimento-1** e seguem a sequência própria. Tickets antigos com nome automático atendimento-N recebem o nome correspondente ao protocolo novo quando o card é atualizado. Nomes personalizados são mantidos. A renomeação exige Gerenciar canais e continua validando a privacidade do atendimento. Se falhar, o card ainda pode mostrar o protocolo novo; a renomeação fica pendente para nova tentativa. Canais não são recriados e os tópicos internos de identificação são preservados.

### Funções e consultas

Grupos, agenda, campeonatos, votações, tickets, playlists, pedidos de mentoria, lembretes, alertas e envios de destaque apresentam seus códigos próprios nas consultas e mensagens geradas. A mesa vinculada a grupo/agenda/campeonato aceita o código público, preservando a referência interna da origem. Permissões de autor/equipe, privacidade e serialização de comandos com botões continuam obrigatórias. Avaliações guardam o protocolo visível e o vínculo canônico; notificações ainda pendentes apresentam referências atualizadas ao enviar, sem alterar os tokens/IDs de ação. Mensagens privadas já entregues e registros de auditoria históricos não são reescritos em massa.

Os cards elegíveis são atualizados em lotes no ciclo normal, respeitando pausas. Mensagens apagadas manualmente não são recriadas nessa renovação. A ordem dos números exibidos pode mudar com relação à versão anterior; use os códigos atualizados.

**Atualização:** pare bot e execução do painel e faça backup externo de **data, runtime.json e config.json**. Extraia **atualizacao-completa-2.x-para-3.1.0.zip** na pasta atual, preservando esses itens, e reinicie. O pacote inclui todas as versões anteriores; não é necessário aplicar etapas intermediárias. Para primeira instalação, use **taverneiro-v3.1.0-completo.zip**. A hospedagem só fará a migração e atualizará cards/canais depois de receber e iniciar a nova versão.

## Versão 3.0.9 — Agenda no palco

A Agenda aceita canais públicos de **voz e palco** no campo existente `voz`, mantendo compatibilidade com os comandos anteriores. Exemplo (substitua data e canal):

`/agenda criar titulo:Histórias da Taverna horario:2026-12-05 20:00 descricao:Conversa da comunidade voz:#palco-da-taverna discord:true`

A data é no horário de Brasília. Com discord:true, um palco gera evento nativo do tipo StageInstance e uma sala comum gera evento de voz. Sem canal, continua como evento externo. Com discord:false, publica apenas o card da agenda com o link do palco. O card identifica Palco, mantém os botões de confirmação e os lembretes privados. Recorrências mantêm esse destino e cada edição começa com confirmações próprias.

O organizador inicia o palco no Discord no horário combinado e conduz os participantes como oradores ou ouvintes. O agendamento não move pessoas nem inicia uma transmissão automaticamente. O cancelamento/encerramento continua atualizando o evento nativo vinculado. O canal de palco existente é preservado.

**Permissões do Taverneiro no palco para evento nativo:** Ver canal, Criar eventos, Gerenciar canais, Silenciar membros e Mover membros. Se faltar alguma, o comando informa o destino e as permissões antes de criar o registro. Eventos de voz exigem Ver canal, Conectar e Criar eventos; eventos externos exigem Criar eventos no servidor. A sala/palco precisa pertencer ao servidor, ser pública e ser visível ao organizador. A edição recorrente revalida destino e permissões; retomada só adota evento do próprio bot com mesmo tipo, canal, nome, início e descrição.

Requisitos oficiais: https://docs.discord.com/developers/resources/guild-scheduled-event#guild-scheduled-event-permissions-requirements

**Atualização:** pare bot e execução do painel, faça backup e extraia **atualizacao-completa-2.x-para-3.0.9.zip** na pasta atual. Preserve **data, runtime.json e config.json** e reinicie para registrar a opção de palco no comando. Sem necessidade de aplicar versões intermediárias. Para primeira instalação, use **taverneiro-v3.0.9-completo.zip**. Nenhum palco, cargo ou evento da hospedagem é alterado pela preparação local deste pacote.

## Versão 3.0.8 — Atividade ao redor da fogueira

A presença do Taverneiro agora é **Ouvindo Histórias ao redor da fogueira**, com estado **Limpando as canecas** e disponibilidade online. A biblioteca envia o texto principal no campo name e o texto secundário em state. Ela não transmite um campo separado details na presença de bots; por isso, o texto pedido como detalhes é utilizado no nome da atividade. A apresentação visual depende do cliente Discord. A configuração é aplicada ao conectar a versão nova, sem alterar comandos, filas, dados ou permissões.

**Atualização:** pare bot e execução do painel, faça backup e extraia **atualizacao-completa-2.x-para-3.0.8.zip** na pasta atual, preservando **data, runtime.json e config.json**. Reinicie. As correções anteriores estão incluídas. Para primeira instalação, use **taverneiro-v3.0.8-completo.zip**. A hospedagem precisa receber o pacote pelo administrador.

## Versão 3.0.7 — Apagar aviso quando a música terminar

Durante a reprodução, o Taverneiro continua atualizando um único aviso a cada faixa. Quando a fila termina, ou ao usar `/musica parar` ou `/musica sair`, o aviso é **apagado**, sem publicar mensagem de encerramento ou de fila vazia. Pausar temporariamente mantém o aviso. Uma nova fila cria outro aviso e volta a reutilizá-lo enquanto estiver tocando.

A remoção é vinculada à mensagem do próprio bot no destino configurado. Não limpa conversas nem respostas pessoais de comandos. Mensagem já removida é tratada como sucesso. Em falhas de acesso/rede, o vínculo e a intenção ficam no SQLite e a manutenção tenta novamente a cada minuto, respeitando a ativação da função. Aviso de uma faixa nova não é apagado por uma remoção atrasada de sessão anterior. Trabalhos são serializados por servidor/canal. O bot ainda aguarda o intervalo configurado para sair da voz quando a fila termina; não aguarda esse intervalo para apagar o aviso.

**Atualização:** pare bot e execução do painel, faça backup externo e extraia **atualizacao-completa-2.x-para-3.0.7.zip** na pasta atual. Preserve **data, runtime.json e config.json** e reinicie. Não é necessário aplicar versões intermediárias. Para primeira instalação, use **taverneiro-v3.0.7-completo.zip**. A hospedagem precisa receber o pacote pelo administrador.

## Versão 3.0.6 — O bot agora se chama Taverneiro

Atualiza o nome público do bot para **Taverneiro** nos cards, ajuda, mensagens, painel, instalação e diagnóstico. A comunidade continua **Taverna do Norte** e o painel passa a se chamar **O Balcão do Taverneiro**. A identidade visual fornecida anteriormente é preservada. Quadros automáticos elegíveis recebem os textos novos no ciclo normal, respeitando pausas; mensagens históricas não são reescritas em massa.

Ao iniciar na hospedagem, o bot confere o próprio nome no Discord e solicita a mudança para Taverneiro somente se necessário. Atualiza também a descrição da aplicação, independentemente da logo. Se houver apelido no servidor que esconda o nome novo, tenta alterá-lo para Taverneiro; sem apelido, utiliza o nome global. Recusa ou limite do Discord é registrada e não impede as demais funções. O apelido pode exigir Alterar apelido. O nome administrativo da aplicação no Developer Portal é um campo separado e não é alterado pela API usada aqui.

A configuração no SQLite migra apenas os nomes padrão antigos, preservando nomes personalizados. IDs da aplicação/servidor, cofre, dados, permissões e pastas continuam os mesmos. Identificadores técnicos de criptografia e da tarefa de início automático do Windows foram preservados para manter compatibilidade. Não crie outra aplicação nem gere outro token por causa da mudança de nome.

**Atualização:** pare o bot e feche a execução do painel, faça backup externo e extraia **atualizacao-completa-2.x-para-3.0.6.zip** na pasta atual, preservando **data, runtime.json e config.json**. Reinicie bot e painel. O novo nome do Discord será solicitado nesse início; a hospedagem não é atualizada automaticamente. A atualização inclui todas as correções anteriores. Para primeira instalação, use **taverneiro-v3.0.6-completo.zip**.

## Versão 3.0.5 — Limpeza preserva mensagens fixadas

`/moderar limpar` consulta as mensagens recentes no Discord antes de excluir e preserva todas as que estiverem fixadas. A quantidade define a janela consultada: ao pedir 10 mensagens e encontrar 2 fixadas, remove até 8; não busca mensagens mais antigas para completar a quantidade. Mensagens com mais de 14 dias continuam protegidas pelo filtro de exclusão em lote. Se todas estiverem fixadas, o comando informa que não houve exclusão, sem criar um caso de limpeza vazio.

Permissões do moderador e do bot, canal escolhido, respostas privadas e registro do total efetivamente removido são preservados. Esta mudança se aplica ao comando manual de limpeza; não altera as regras automáticas de promoções e auditoria.

**Atualização:** pare o bot e feche a execução do painel, faça backup externo e extraia **atualizacao-completa-2.x-para-3.0.5.zip** na pasta atual. Preserve **data, runtime.json e config.json** e reinicie. Todas as correções anteriores estão incluídas; não é necessário aplicar pacotes intermediários. Para primeira instalação, use **guardiao-da-taverna-v3.0.5-completo.zip**. A hospedagem precisa receber a atualização pelo administrador.

## Versão 3.0.4 — Promoções sem validade: 24 horas

Cards de promoção sem data de validade agora são removidos ao completar **24 horas desde a publicação original**. A data de criação da mensagem do Discord é usada como referência, inclusive para posts anteriores à atualização encontrados pela varredura. Novos envios também guardam esse prazo no SQLite. Reiniciar o bot, descobrir um card antigo ou tentar uma exclusão novamente não reinicia a contagem. Se houver data explícita na oferta, ela continua prevalecendo, mesmo que seja superior a 24 horas.

A conferência continua a cada minuto, em lotes de até 25 exclusões por função/ciclo, somente nos cards do Taverneiro no canal de promoções atual. Um histórico grande demora vários ciclos. Pausas, validação de autor/servidor/destino e retomada em falhas são preservadas. A remoção do aviso por idade não significa que a loja encerrou a oferta. Música e auditoria mantêm as regras da 3.0.3.

**Atualização:** pare o bot e feche a execução do painel; faça backup externo e extraia **atualizacao-completa-2.x-para-3.0.4.zip** na pasta atual, preservando **data, runtime.json e config.json**. Reinicie o bot e o painel. O pacote inclui as correções anteriores, sem necessidade de aplicar etapas intermediárias. Para primeira instalação, use **guardiao-da-taverna-v3.0.4-completo.zip**. Posts sem data com mais de 24 horas entram na limpeza após conectar a versão nova. A instalação na hospedagem é feita pelo administrador.

## Versão 3.0.3 — Música com mensagem única e limpeza de publicações

### Música

O aviso público da Mesa do Bardo passa a editar a mesma mensagem ao trocar de faixa, inclusive ao tocar playlists. Fim da fila e encerramento atualizam esse aviso e removem os controles antigos. Respostas pessoais aos comandos continuam privadas. O vínculo é salvo no SQLite para reaproveitar o aviso após reiniciar; o áudio e a fila não passam a ser restaurados. Na primeira utilização, o bot procura o aviso de música mais recente entre as últimas 100 mensagens do canal. Mensagens antigas duplicadas não são excluídas em massa. Se o aviso foi removido, cria uma substituta. Falha de permissão ou rede não autoriza criar avisos repetidos.

### Promoções vencidas

Cards publicados no canal de promoções são apagados quando o prazo explícito termina. Vale para Steam, Epic Games e resgates GamerPower com data informada. Novos envios guardam mensagem, canal, servidor, autor e vencimento no SQLite; uma busca paginada também reconhece cards de versões anteriores. Jogos seguidos reutilizam a validade quando a mesma oferta aparece no catálogo consultado. Sem prazo confiável da fonte, o card é mantido: desaparecer dos destaques da loja não comprova que a oferta terminou. Consultas privadas e mensagens de menção a cargos não são cards de promoção e não entram nessa limpeza.

### Auditoria: últimas 48 horas no canal

Os registros publicados pelo próprio Taverneiro no canal de auditoria configurado são apagados ao completar 48 horas desde a publicação. Conversas de membros, outros bots, outros tipos de card e o registro administrativo nativo do Discord são preservados. O conteúdo de fotos/vídeos anexado ao post é removido com a mensagem. O prazo das cópias temporárias recebidas para auditoria continua separado, conforme o painel; casos no SQLite e backups seguem sua retenção existente, sem alteração para 48 horas.

### Funcionamento e instalação

A conferência começa ao conectar e repete a cada minuto, independentemente do intervalo de consulta das lojas. A limpeza percorre o histórico em páginas e remove até 25 mensagens por função e por ciclo; um histórico grande demora vários ciclos. Referências e progresso acompanham o banco. Falhas de acesso são registradas e tentadas novamente, sem esquecer exclusões pendentes. Pausar os avisos automáticos da função também pausa sua limpeza; desativar o comando no painel bloqueia toda a função. Somente os canais atualmente configurados são tratados; trocar o destino não autoriza apagar o canal anterior.

O Taverneiro precisa de **Ver canal** e **Ler histórico de mensagens** nos destinos. Música também precisa de **Enviar mensagens**, além das permissões de voz existentes. Editar ou excluir mensagens do próprio bot não exige Administrador nem Gerenciar mensagens.

**Atualização:** pare o bot e feche a execução do painel; faça backup externo e extraia **atualizacao-completa-2.x-para-3.0.3.zip** na pasta atual. Preserve **data, runtime.json e config.json** e reinicie. Não é necessário recriar canais, credenciais ou aplicar pacotes intermediários. A limpeza das mensagens reconhecidas começa após instalar e conectar o bot, por isso faça backup antes de atualizar. Para primeira instalação, use **guardiao-da-taverna-v3.0.3-completo.zip**.

## Versão 3.0.2 — Taverna do Norte

Atualiza o nome da comunidade nas mensagens, painel, presença, descrição do aplicativo e imagens dos rankings. A imagem fornecida pelo administrador substitui as logos institucionais, preservando fotos pessoais dos membros e imagens de jogos e transmissões. Os títulos de XP e os dados cadastrados são preservados.

Os quadros automáticos elegíveis recebem a nova identidade no ciclo normal, respeitando funções pausadas. Mensagens históricas não são reescritas em massa. Ao iniciar, o Taverneiro tenta atualizar a foto e a identidade do aplicativo usando a logo incluída, sujeito à disponibilidade do Discord.

**Atualização:** pare o bot e feche a execução do painel, faça backup externo e extraia **atualizacao-completa-2.x-para-3.0.2.zip** na pasta atual. Preserve **data, runtime.json e config.json**. Não renomeie a pasta da instalação nem refaça credenciais. Reinicie bot e painel e recarregue a página. Para primeira instalação, use **guardiao-da-taverna-v3.0.2-completo.zip**. Não é necessário aplicar pacotes intermediários. A instalação na hospedagem é feita pelo administrador.

## Versão 3.0.1 — Correção do salvamento no painel

Corrige o erro “Não foi possível concluir a operação. Confira a configuração da hospedagem.” ao salvar o formulário da versão 3.0.0. O formulário já enviava categorias do quiz, modelos de mesas e conquistas personalizadas, mas a rota de salvamento ainda não aceitava esses tipos de campo. A validação HTTP agora reconhece e valida essas listas, usando os mesmos limites e regras do catálogo do painel. Modelos são salvos com os campos autorizados; categorias desconhecidas ou repetidas recebem uma orientação legível.

A revisão do formulário passou a considerar todos os campos editáveis, incluindo as novas listas, cargos e canais. Um formulário antigo não pode sobrescrever uma alteração recente feita por outro administrador. Mantidos login Discord, permissão Administrador, CSRF/origem local, validação de acesso aos destinos, parada antes da gravação, transação SQLite e proteção do cofre.

O limite do formulário completo passou de 20.000 bytes para 128 KiB, ainda conferido antes da interpretação do JSON, para comportar os modelos dentro dos limites permitidos. Textos com acentos e emojis são preservados mesmo quando chegam divididos em blocos HTTP. Excesso de tamanho recebe HTTP 413 com orientação legível. As preferências novas também são inicializadas ao abrir o painel, preservando valores já salvos.

**Como instalar:** pare o bot e feche o painel, faça backup externo e extraia `atualizacao-completa-2.x-para-3.0.1.zip` na pasta atual. Preserve **data, runtime.json e config.json**. Reabra o painel, entre com o Discord e recarregue o formulário antes de salvar. Não é necessário apagar dados, refazer canais ou recadastrar token. O módulo funcional corrigido é **src/panel-server.js**; o pacote de atualização inclui todos os módulos públicos para evitar instalações incompletas. Para primeira instalação, use `guardiao-da-taverna-v3.0.1-completo.zip`.

As 14 melhorias da versão 3.0.0, os 41 comandos, as dependências e a revisão dos cards permanecem iguais. Validação com servidor HTTP local de teste, APIs Discord simuladas e SQLite temporário; nenhum bot real foi iniciado ou instalação remota alterada.

## Versão 3.0.0 — Grupos com confirmação e as 14 melhorias de participação

### Atualizar uma instalação existente

1. Pare o Taverneiro e feche o painel, inclusive a execução em segundo plano.
2. Faça um backup externo da pasta **data**, de **runtime.json** e de **config.json**. Não exclua esses itens.
3. Extraia **atualizacao-completa-2.x-para-3.0.0.zip** diretamente na pasta atual do bot, substituindo código e mantendo as subpastas. Esse pacote inclui todos os módulos públicos e não inclui configuração, banco, cofre ou dependências.
4. Inicie normalmente. O bot registra as novas opções dos comandos; preferências novas são acrescentadas sem substituir as existentes. Dependências e requisito Node.js 24 permanecem iguais.
5. Entre no painel como Administrador, revise os novos campos de cada função e salve. Para uma primeira instalação, use o pacote completo e as orientações de instalação ao final deste documento.

A manutenção foi validada com Discord simulado e bancos fictícios. Aplicar o ZIP na hospedagem é uma etapa feita pelo administrador. Não é necessário aplicar versões intermediárias. Não substitua o config.json existente pelo padrão de primeira instalação.

### 1. Mentorias com sessão confirmada

Depois de aceitar um pedido, o mentor usa `/mentor agendar codigo horario minutos`. O aprendiz recebe proposta privada com **Confirmar sessão** e **Combinar outro horário**. Também pode consultar `/mentor sessao`, `/mentor confirmar_sessao` ou `/mentor outro_horario` na central. Sessão confirmada recebe lembretes para os dois, por padrão 60 e 15 minutos antes, ajustáveis no painel. `/mentor concluir` só conclui uma sessão agendada depois de confirmada e iniciada. A disponibilidade pública continua independente do compromisso.

### 2. Formar grupo: confirmação, reagendamento e fila

- Uma hora antes, o organizador recebe **Manter grupo**, **Reagendar** e **Encerrar grupo**. O aviso de trinta minutos só é enviado quando nenhuma resposta foi concluída. Abrir um formulário sem enviá-lo, ou preencher dados inválidos, não cancela esse aviso.
- Há **um único reagendamento por grupo**, preservado após reinício e transferência. Use o botão ou `/grupo reagendar codigo horario motivo`. Os confirmados recebem o novo horário, motivo e prioridade para reconfirmar a vaga; o prazo padrão é uma hora. A fila também é avisada e pode desistir. Os lembretes anteriores ficam inválidos e os próximos usam a nova data.
- Ao surgir vaga, o primeiro da fila recebe uma reserva pessoal: uma hora para responder antes da partida, cinco minutos durante. O início reduz os prazos restantes para no máximo cinco minutos. Expirar ou desistir oferece a vaga ao próximo. **Reservado não significa confirmado.** Sem DM, use `/grupo confirmar codigo` na central.
- **Aberto → Em jogo → Encerrado.** O horário de início muda a situação para Em jogo; não encerra inscrições nem a conversa. `/grupo iniciar` permite antecipar o início. O encerramento exige organizador ou equipe e motivo, compartilhado com confirmados e fila. `/grupo encerrar` ou `/grupo cancelar` cancela reservas e avisos futuros.
- O organizador não pode simplesmente sair da lista: use `/grupo transferir codigo membro` ou encerre com motivo. Ao sair da voz, recebe **O grupo continua**, **Volto em breve** e **Encerrar grupo**. Sem resposta por quinze minutos, a equipe é avisada; não há encerramento automático. Se sair do servidor, a equipe recebe orientação para transferir ou encerrar.
- As salas de grupo são criadas com acesso para confirmados, organizador, Taverneiro e cargos de equipe. Administradores sempre podem acessar. Pessoas na fila ou com convite ainda pendente não recebem acesso. Aceitar move somente quem já está conectado em voz; os demais recebem instruções. Se o membro participar de vários grupos, a sala de espera não escolhe um destino por ele.
- Encerrar preserva a sala enquanto houver pessoas. Ela é removida depois de vazia, somente se ID, servidor e categoria ainda corresponderem ao registro. As mesas temporárias comuns mantêm suas permissões anteriores.
- No painel **Formar Grupo**, escolha categoria, sala de espera opcional, prazos e canal de divulgação. Sem categoria, o bot cria uma categoria própria. Precisa de **Gerenciar canais, Gerenciar cargos/permissões e Mover membros**, além de Ver canal, Conectar e Falar nos destinos. Falhas não apagam o grupo; corrija o acesso e publique/consulte novamente.
- A divulgação é opcional. Escolha canal, menção e intervalo mínimo (30 minutos por padrão). Só anuncia vagas livres sem fila ou reserva; sala em jogo que ficou vazia pausa a divulgação. Grupo completo orienta entrar na fila. Avisos anteriores são atualizados ao encerrar ou lotar. Permita Mencionar todos os cargos para @here/@everyone e cargos não mencionáveis.

Respostas, gerações, reservas e vínculos das mensagens ficam no SQLite. Botões antigos, de outro membro ou de outra mensagem não podem alterar o grupo. O agendador confere prazos aproximadamente a cada trinta segundos. DMs bloqueadas ou falhas definitivas geram acompanhamento privado para a equipe ou o proprietário do servidor. O canal de acompanhamento opcional precisa ser reservado à equipe; nunca se usa um canal público como alternativa.

### 3. Perfis compatíveis

`/perfil disponibilidade dias:1,3,5 inicio:20:00 fim:23:00` cadastra horários de Brasília, de 1 segunda a 7 domingo. Aceita períodos que passam da meia-noite. `/perfil compativeis jogo:Terraria` mostra somente perfis públicos com horários em comum, mesmo estilo declarado ou mesma preferência de microfone, explicando cada correspondência. Horários antigos em texto continuam disponíveis, mas não são convertidos em compatibilidade por suposição.

### 4. Categorias do Desafio do Bardo

O painel combina dificuldade com Conhecimentos gerais, RPG, Sobrevivência, Estratégia e Clássicos. Vazio seleciona todas. `/quiz iniciar categoria:rpg` escolhe o tema de uma rodada manual. As perguntas existentes foram classificadas pelo assunto; respostas, dificuldades e pontuação de dez pontos foram preservadas. Combinações sem perguntas recebem orientação, sem buscar perguntas fora do filtro. Card e rankings continuam reutilizando as mensagens anteriores.

### 5. Confrontos com prazo e divergência

Cada confronto pendente recebe prazo padrão de 24 horas, com lembrete uma hora antes. Ajuste no painel ou com `/campeonato prazo codigo confronto horas`. Ao vencer o prazo, a equipe é avisada; não há vitória automática. Relatos divergentes ficam em disputa até organizador/equipe confirmar o resultado. `/campeonato chave` mostra prazo e relatos conflitantes.

### 6. Agenda recorrente

`/agenda recorrencia codigo intervalo:semanal` aceita também quinzenal ou mensal. Cada edição recebe confirmações novas e é preparada dentro da antecedência configurada, padrão sete dias. Se o evento original usa integração nativa, a edição tenta criar/reutilizar seu evento Discord e repete falhas de permissão sem duplicar o card. Períodos perdidos enquanto o bot estava desligado não geram uma sequência de avisos atrasados. Cancelar uma edição não encerra a série. `/agenda parar_recorrencia codigo` interrompe futuras gerações e preserva as edições já publicadas; cancele-as separadamente quando necessário.

### 7. Bônus de XP por presença real

A equipe usa `/agenda bonus codigo participantes pontos` ou `/campeonato bonus` e recebe revisão privada com botão de confirmação. Selecione apenas inscritos que realmente participaram, após o início da atividade. Não há bônus automático por inscrição. Padrões: 100 XP solicitados, máximo de 300 por pessoa/evento e 500 por pessoa/dia. Recibo e pontos são gravados juntos no armazenamento XP: repetir não duplica o prêmio, mesmo após reinício. Limite diário pode reduzir o bônus. Se já houve concessão parcial, não se completa novamente o mesmo evento. Títulos e ranking passam a considerar os pontos concedidos.

### 8. Conquistas personalizadas

No painel **Livro de Conquistas**, adicione identificador, nome, descrição, símbolo e critério. Critérios automáticos correspondem a fatos já registrados pelo bot: vaga confirmada, confirmação de agenda, acerto de quiz, vitória, mentoria concluída, destaque vencedor ou presença real confirmada no bônus. Para reconhecer outra ajuda, selecione Manual e use `/conquista personalizada membro titulo`. Esses reconhecimentos não concedem cargos com poderes. O texto recebido fica salvo mesmo se o modelo for removido do painel.

### 9. Playlists colaborativas

O autor usa `/playlist colaborar codigo membro adicionar reorganizar remover`, escolhendo permissões individuais. O convidado precisa aceitar a mensagem privada; sem aceite não ganha acesso. Colaboradores podem consultar a lista pessoal e executar somente as operações autorizadas. `/playlist revogar_colaborador` também invalida convites pendentes. Excluir a playlist inteira ou mudar seu compartilhamento continua exclusivo do autor. A exclusão mantém a validação da publicação do próprio bot.

### 10. Modelos de mesas temporárias

No painel **Mesas temporárias**, crie modelos com identificador, nome e vagas. `{membro}` insere o nome do criador. `/mesa criar modelo` oferece os modelos por autocompletar; nome e vagas informados no pedido podem substituir os valores do modelo. A entrada Criar mesa continua usando o padrão geral. Grupos da versão nova já têm sala própria e não criam uma segunda sala por `/mesa criar origem:grupo`.

### 11. Prévia e teste dos streamers

`/streamer previa` mostra ao membro um card privado dos seus cadastros, sem divulgar, aprovar ou mexer em cargos. `/streamer testar plataforma` exige Gerenciar servidor e valida a conexão usando um canal já cadastrado; não aprova ninguém. Credenciais continuam sendo cadastradas somente no painel administrativo.

### 12. Fila e avaliações dos atendimentos

`/atendimento fila` mostra à equipe ordem, solicitante, abertura e responsável. `/atendimento situacao` alterna Aguardando equipe, Em atendimento e Aguardando membro. Ao encerrar, somente o solicitante recebe uma avaliação opcional de 1 a 5 com comentário. A equipe consulta `/atendimento avaliacoes`; a fila mostra a média. Essas informações não são publicadas na recepção ou auditoria. Comentários/avaliações seguem a limpeza de dez dias. O botão expira em sete dias.

### 13. Auditoria por tipo de evento

Somente no painel **Auditoria**, filtre exclusões, edições, cópias de anexos, cargos, moderação, configurações/membros e integrações. Esses filtros se somam aos canais/categorias e à chave de eventos gerais. Desativar cópias de anexos impede novos downloads e reenvios; desativar edição e exclusão impede a captura de conteúdo. Voz, palco, mesas, auditoria e atendimentos privados continuam excluídos conforme as proteções existentes. Message Content Intent ainda exige habilitação no Portal e confirmação no painel.

### 14. Avisos voluntários de promoções

A equipe usa `/promocoes preparar_avisos` para preparar quatro cargos comuns, ou os seleciona no painel: Steam grátis, Steam descontos, Epic grátis e Epic descontos. Cada membro escolhe `/promocoes avisos categoria receber`. Só novas ofertas efetivamente publicadas geram menção agregada por categoria, com intervalo mínimo padrão de trinta minutos. Sem permissão de menção, as ofertas continuam sendo publicadas sem chamar o cargo. O feed da Epic continua limitado às promoções selecionadas dessa fonte, não a toda a loja.

### Persistência, segurança e pausas

Os 41 comandos principais permanecem em arquivos individuais de `src/comando`. Desativar um comando no painel continua retirando-o da lista e pausando seus botões/rotinas; não apaga dados. Novas preferências ficam em `config.melhorias` dentro do armazenamento de configuração. Mensagens e ações ficam em `atividades.melhorias`; bônus e recibos ficam no armazenamento XP. Os novos históricos expiram após dez dias, com preservação de séries ativas, salas ainda vinculadas e progresso permanente. Backups podem conter dados antigos até sua própria expiração. Nunca apague a pasta data para atualizar.

## Versão 2.7.0 — Mentoria, cards sem códigos de suporte e limpeza de dez dias

Aplicadas as três pendências registradas em 19/11/2026. As funções, credenciais, cargos e permissões existentes continuam sendo usados; não é necessário recriar canais.

### Mentoria com informações mais claras

O quadro do canal de mentores e `/mentor buscar` apresentam cada oferta assim:

- **Game:** jogo informado pelo mentor.
- **Mentor:** membro responsável pela oferta.
- **Data:** data/dias informados, ou **A combinar** quando não houver definição.
- **Horário:** disponibilidade informada pelo mentor.
- **Como posso ajudar:** assuntos em que oferece ajuda.

`/mentor oferecer` ganhou a opção **data**, que é opcional e pode receber uma data ou os dias disponíveis. Exemplo: `/mentor oferecer jogo:Terraria horarios:20h às 22h descricao:Ensino os primeiros chefes data:Sábados`. A data é uma disponibilidade declarada; não significa que uma sessão foi confirmada. Ofertas antigas continuam válidas e mostram A combinar. O mentor continua decidindo quais pedidos aceita.

### Códigos de suporte retirados dos cards

Removida a referência técnica que aparecia ao final de todos os cards e a frase Referência do cartão para suporte nas playlists. Respostas de erro continuam explicando ação, destino e como corrigir, sem exibir o número técnico de suporte; esse detalhe continua no diagnóstico interno. Códigos necessários para operar comandos (grupo, evento, playlist, pedido etc.) e IDs de mensagens/usuários usados na análise da auditoria são preservados.

A exclusão de playlist usa um **vínculo interno persistido no SQLite**, incluindo servidor, publicação, playlist, criador, canal, mensagem e bot autor. Cards antigos só migram após conferir o marcador legado completo; um vínculo conflitante não aceita esse marcador como alternativa. Os botões continuam com seus identificadores internos. Cards existentes elegíveis são editados aos poucos, em lotes de até três por ciclo; a renovação visual não recria posts apagados manualmente. Quadros automáticos de mentores/conquistas, rankings e streamers também renovam sua apresentação no ciclo normal. Funções pausadas continuam respeitando sua pausa.

### Expurgo automático do SQLite

O bot limpa **históricos encerrados com mais de dez dias**, ao iniciar e depois aproximadamente uma vez por hora, entre tarefas. Se houver backup, publicação, atendimento de comandos de participação ou sincronização de streamers em andamento, a tentativa é adiada. Não é necessário executar um comando de limpeza.

O expurgo inclui históricos concluídos de grupos, eventos, campeonatos, rodadas/votações, atendimentos, pedidos de mentoria, lembretes, alertas encerrados, cadastros de streamer retirados/recusados, falhas antigas, casos antigos de moderação e referências de envio que já não estão em uso. Limpa também anexos e vínculos órfãos. No histórico de moderação, o número dos novos casos continua crescente mesmo após remover os antigos. Temporadas antigas do quiz são removidas dez dias após o fim do mês; o acumulado de toda a temporada atual permanece.

**Preservados:** configurações, cofre/credenciais, XP e conquistas acumulados, perfis, aniversários, playlists existentes, ofertas de mentoria, streamers aprovados/pendentes, preferências, salas temporárias e atividades abertas. Permanecem também pendências de publicação/exclusão, vínculos de mensagens permanentes, referências usadas por mesas e controles necessários para evitar entregas duplicadas. Uma oferta de promoção ainda encontrada nas consultas mantém seu marcador recente para não repetir avisos por causa da limpeza. Cadastros e referências ativos podem continuar no banco por mais de dez dias.

Registros legados sem uma data confiável de encerramento recebem uma carência única de dez dias a partir da primeira limpeza que os identifica. Novos encerramentos registram sua própria data. Isso evita excluir como antigo um registro que acabou de ser concluído. Retenções menores do cache de auditoria continuam valendo: o limite de dez dias não amplia as cópias temporárias já configuradas para 24 horas, por exemplo.

A gravação usa transação e controle de revisão para manter SQLite e memória consistentes. Configurações alteradas por outro processo adiam o expurgo; uma falha reverte a transação. Antes da primeira limpeza, o bot cria um backup verificado. A preparação para recuperar espaço é feita antes de conectar o bot; durante a execução, a recuperação é incremental e limitada. O tamanho físico pode diminuir gradualmente; páginas livres também são reutilizadas pelo SQLite. Veja [documentação de compactação do SQLite](https://www.sqlite.org/lang_vacuum.html).

Backups automáticos reconhecidos na pasta de backups passam a expirar com mais de **dez dias**, mantendo no máximo **14 cópias** dentro desse prazo. O arquivo retornado por um novo pedido de backup é preservado. Arquivos com outros nomes, links e pastas não são removidos por essa rotina. Backups anteriores à limpeza podem conservar dados mais antigos até o próprio backup expirar. Cópias externas continuam sob seu controle.

O expurgo é local: **não apaga posts históricos, canais, punições ou mensagens de auditoria no Discord**. Os comandos deixam de consultar históricos já expurgados; os cards publicados anteriormente podem continuar visíveis no servidor.

### Atualizar a hospedagem

1. Guarde um backup fora da pasta do bot.
2. Pare o Taverneiro e feche o painel.
3. Extraia **atualizacao-completa-2.6.x-para-2.7.0.zip** diretamente na pasta atual, substituindo os arquivos públicos. Preserve **data, runtime.json e config.json**.
4. Inicie novamente. A primeira preparação do banco pode levar mais tempo; depois o expurgo funciona automaticamente. A nova opção data de `/mentor oferecer` aparece após a sincronização dos comandos.

Para primeira instalação, use **guardiao-da-taverna-v2.7.0-completo.zip**. Os ZIPs não têm pasta externa e incluem todos os módulos necessários. Não é preciso aplicar os pacotes intermediários nem reinstalar dependências por causa desta versão.

## Versão 2.6.7 — Auditoria com conteúdo e anexos excluídos

Os registros de mensagens excluídas agora mostram o **texto disponível, autor/username/ID, canal, ID da mensagem, horário de envio e momento em que o Taverneiro observou a exclusão**. Fotos e vídeos preservados são reenviados como anexos no canal privado da auditoria; imagens compatíveis também aparecem na prévia do card. Cada anexo informa nome, tipo, tamanho e situação da cópia. Texto longo acompanha o registro em um arquivo TXT, evitando perder o restante por causa do limite visual do Discord.

Edições mostram **antes e depois** e encaminham cópias de anexos removidos quando disponíveis. Exclusões em lote geram um resumo e os detalhes de cada mensagem. O evento de exclusão não informa quem apagou; o Taverneiro não adivinha esse responsável. Os registros administrativos nativos, quando emitidos, continuam separados e identificam o executor confirmado pelo Discord.

### Ativar conteúdo e cópias de fotos/vídeos

1. Atualize usando **atualizacao-completa-2.6.x-para-2.6.7.zip**, com bot parado e painel fechado. Extraia dentro da pasta atual, substituindo os arquivos públicos e preservando **data, runtime.json e config.json**. Para primeira instalação, use **guardiao-da-taverna-v2.6.7-completo.zip**.
2. Acesse [Discord Developer Portal](https://discord.com/developers/applications), selecione a aplicação do Taverneiro e entre em **Bot → Privileged Gateway Intents**. Habilite **Message Content Intent** e salve. Mantenha Server Members Intent conforme a configuração já usada. Acesso a conteúdo é uma exigência do Discord para texto e anexos: [documentação oficial](https://docs.discord.com/developers/events/gateway#message-content-intent).
3. No painel **O Balcão do Taverneiro → Auditoria**, mantenha **Registrar conteúdo de mensagens excluídas e editadas** e **Preservar fotos e vídeos antes da exclusão** marcados. Marque **Habilitei Message Content Intent no Portal do Discord (reiniciar)** somente após cumprir o passo anterior. Essa confirmação vem desmarcada por padrão para não solicitar uma intenção ainda não autorizada e impedir a conexão do bot.
4. Escolha canais/categorias de origem e o canal privado de auditoria. Confirme que somente a equipe e o Taverneiro têm acesso ao destino. O bot precisa de **Ver canal, Enviar mensagens, Inserir links, Anexar arquivos e Ver histórico**; para os registros administrativos nativos também precisa de **Ver registro de auditoria**. Nas origens, precisa poder receber mensagens e ver os canais.
5. Clique **Salvar e reiniciar o Taverneiro**. Faça um teste com uma nova mensagem e uma nova imagem em um canal selecionado e depois apague-as. A opção do Portal sozinha não muda a intenção solicitada pela versão anterior: precisa atualizar o código e confirmar no painel.

### Alcance, retenção e situações sem cópia

- A cópia temporária começa **quando o Taverneiro recebe a mensagem**, sem buscar o histórico dos canais. Não recupera exclusões anteriores à atualização/habilitação, mensagens enviadas enquanto estava offline ou arquivos cujo download falhou antes de desaparecerem. O evento de exclusão do Discord contém IDs, sem o texto/arquivo: [referência oficial](https://docs.discord.com/developers/events/gateway-events#message-delete).
- São copiados **PNG, JPG/JPEG, GIF, WEBP, MP4 e WEBM até 8 MiB por arquivo**, recebidos pela CDN do Discord. Outros tipos, vídeos maiores, links externos/prévias e falhas de download recebem identificação e explicação no card; não se promete uma imagem recuperada quando ela não existe. Não há download de endereços externos arbitrários. Um vídeo pode ser aberto pelo anexo; a reprodução embutida depende do formato e do cliente do Discord.
- O SQLite mantém até **2500 mensagens e 256 MiB de mídia temporária**. Retenção padrão: **24 horas**, configurável no painel entre **1 e 168 horas**. Limpeza de vencidos a cada cinco minutos e durante a operação. Limites de fila e duas cópias simultâneas evitam sobrecarregar o computador. Arquivos já copiados não dependem de links CDN assinados que podem expirar.
- Após entregar o registro de exclusão com os anexos, a cópia temporária correspondente sai do banco; **o post no Discord permanece**. Falhas de envio e falta de Anexar arquivos mantêm a pendência e permitem novas tentativas automáticas: conferência a cada minuto, com espera crescente de um a quinze minutos entre tentativas, até expirar a cópia. O prazo sobrevive ao reinício e não é ampliado pelas tentativas. O canal privado e a seleção são conferidos novamente a cada entrega. Se só faltar Anexar arquivos, o texto é registrado com um aviso, e uma entrega posterior inclui a mídia.
- A seleção do painel é respeitada; **voz, palco, mesas temporárias, canal de auditoria, bots e atendimentos privados (incluindo tópicos vinculados)** ficam fora da cópia de conteúdo. Pausar a auditoria ou o conteúdo impede uso do cache e remove suas cópias temporárias atuais na próxima limpeza/reinício. Desmarcar apenas a preservação de anexos impede novos downloads e reenvios de mídia, mantendo os textos ativados.
- Backups criados antes da limpeza podem conter cópias antigas e seguem a retenção já existente dos backups. A retenção do cache não apaga esses backups nem mensagens de auditoria já publicadas no Discord. Não há alteração de canais/cargos/permissões reais nesta manutenção.

## Versão 2.6.6 — Prints e vídeos anexados aos Destaques

`/destaque enviar` agora aceita **anexo diretamente pelo Discord**, além da opção de link. Informe a descrição e selecione **anexo** para enviar seu print, imagem ou vídeo. Use apenas uma origem: anexo **ou** url. Não é necessário publicar o print antes em outro canal ou copiar um link de arquivo.

- Exemplo: `/destaque enviar descricao:Minha melhor jogada anexo:[selecione o arquivo]`.
- Formatos: PNG, JPG/JPEG, GIF, WEBP, MP4 e WEBM; até **8 MiB por envio**. Para vídeos maiores, use um link aceito pelo comando. Prints da área de transferência podem ser salvos como imagem e selecionados no campo anexo.
- O arquivo é baixado imediatamente da CDN do Discord, com limite de tamanho, prazo e verificação do formato, e guardado como BLOB em uma tabela própria do **SQLite**. Não depende da validade do link temporário de upload. Os backups do banco feitos após o envio incluem o arquivo; preserve a pasta data nas migrações. Anexos antigos enviados pelo campo url continuam sendo apenas links, sem cópia retroativa.
- O envio fica privado até a revisão. A equipe usa `/destaque pendentes` para listar e `/destaque pendentes codigo:12` para ver o arquivo em resposta privada. Os demais membros não recebem acesso a essa consulta.
- `/destaque aprovar codigo:12` publica uma mensagem com o anexo no canal configurado de destaques, com autor e descrição. A votação usa **ver anexo** para abrir essa mensagem, evitando links CDN expirados e reenvios do arquivo a cada voto. O canal precisa permitir **Anexar arquivos** ao Taverneiro, além das permissões anteriores. Falhas de acesso mantêm o envio pendente para nova tentativa.
- `/destaque recusar codigo:12 motivo:...` não publica o envio e remove a cópia privada do arquivo do banco atual. Backups anteriores seguem sua retenção normal. Limite de três envios pendentes/aprovados por pessoa e aprovação pela equipe preservados; o armazenamento total próprio de anexos é limitado a 512 MiB.

**Atualização:** pare o bot e feche o painel; extraia **atualizacao-completa-2.6.x-para-2.6.6.zip** dentro da pasta atual e substitua os arquivos, preservando **data, runtime.json e config.json**. Reinicie para registrar o novo campo anexo no Discord. Se o cliente ainda mostrar as opções antigas, recarregue o Discord depois da atualização dos comandos. Não é necessário recriar os canais ou cadastrar o token. Para primeira instalação use **guardiao-da-taverna-v2.6.6-completo.zip**. Os pacotes incluem todos os módulos públicos e não precisam das atualizações intermediárias.

## Versão 2.6.5 — Pacote final completo e consolidado

Esta entrega reúne as funções e correções das versões anteriores em uma instalação completa. Não é necessário aplicar os pacotes incrementais intermediários para atualizar uma instalação da série **2.6.x**. Todos os módulos, inclusive `src/playlist-publications.js`, `src/card-text.js`, `src/configuracao` e `src/seguranca`, fazem parte dos novos pacotes.

Inclui Steam e Epic Games, os textos profissionais dos cartões/consultas sem as indicações de faixa etária, exclusão da playlist com seu cartão, streamers e aprovações por botões, XP, Desafio do Bardo, mesas temporárias, auditoria configurável e os demais recursos já existentes. Mantém o SQLite, o cofre criptografado, o acesso de administradores ao painel, a execução em segundo plano no Windows e o código comentado. Regras funcionais, dependências e a revisão visual dos cartões foram preservadas; esta versão consolida a entrega e atualiza a identificação para **2.6.5**.

### Atualizar a instalação existente — recomendado

1. Faça um backup pelo bot/painel e guarde uma cópia fora da pasta de execução.
2. Pare o bot em **atalhos/execucao/Parar segundo plano.cmd** e feche o painel.
3. Extraia **atualizacao-completa-2.6.x-para-2.6.5.zip** diretamente na pasta atual do bot, substituindo os arquivos. Esse pacote contém todo o código e os recursos públicos, não apenas a diferença da última versão.
4. Preserve **data**, **runtime.json**, **config.json** e as credenciais existentes. O pacote de atualização não inclui esses arquivos privados/configuração local, nem dependências instaladas.
5. Confira se `package.json` e a pasta `src` estão lado a lado. Por exemplo, na instalação `C:\Program Files\bot`, o módulo deve estar em `C:\Program Files\bot\src\playlist-publications.js`. Os ZIPs desta versão não têm uma pasta extra envolvendo o conteúdo.
6. Inicie novamente o bot. A versão no painel/login será **2.6.5**. Não é necessário cadastrar o token novamente nem recriar canais para esta atualização.

### Instalação nova

Use **guardiao-da-taverna-v2.6.5-completo.zip**, que também contém o `config.json` público de primeira instalação. Extraia em uma pasta vazia, execute **atalhos/instalacao/Instalar.cmd** e depois **atalhos/instalacao/Configurar.cmd**. Cadastre suas credenciais somente no configurador/painel local. Siga as Orientações gerais deste manual para o acesso ao painel, as integrações e o segundo plano.

Para uma instalação que já possui dados, prefira o pacote de atualização: assim, o arquivo de configuração existente é preservado. Nenhum ZIP inclui token, cofre, banco da comunidade, `.env`, logs ou `node_modules`. A hospedagem continua sendo atualizada por você; o bot real não foi iniciado nesta manutenção.

## Versão 2.6.4 — Cartões e consultas com textos mais claros

### Corrigir atualização incompleta

O pacote `atualizacao-2.6.3-para-2.6.4.zip` é incremental: exige que a versão 2.6.3 esteja completa. O arquivo `src/playlist-publications.js` foi acrescentado na 2.6.3 e não faz parte das mudanças exclusivas da 2.6.4. Se uma atualização anterior foi pulada ou copiada parcialmente, o Node pode informar `ERR_MODULE_NOT_FOUND` ao carregar esse arquivo ou outro módulo.

Para reparar uma instalação da série **2.6.x**, use **atualizacao-cumulativa-2.6.x-para-2.6.4.zip**. Esse pacote reúne todos os arquivos alterados/acrescentados desde a 2.6.0, incluindo os módulos de playlists, apresentação, configuração e segurança.

1. Pare o bot pelo atalho **atalhos/execucao/Parar segundo plano.cmd** e feche o painel.
2. Extraia o pacote cumulativo **dentro da pasta atual do bot**, substituindo os arquivos e mantendo a estrutura das subpastas. Na instalação mostrada no diagnóstico, o módulo deve ficar em `C:\Program Files\bot\src\playlist-publications.js`, e não em `src\comando` nem em uma segunda pasta `bot`.
3. Preserve **data**, **runtime.json**, **config.json** e suas credenciais. Esses arquivos privados não estão no pacote cumulativo.
4. Inicie novamente o bot. Não é necessário reinstalar o Node, recriar o aplicativo no Discord ou cadastrar o token novamente para corrigir a falta desse módulo.

A versão continua 2.6.4: esta correção reúne os arquivos de código já existentes em um pacote cumulativo, sem alterar as regras das funções. O pacote completo também contém todos os módulos.

Revisados os textos dos cartões publicados e das consultas aos comandos. Informações como responsável, data, participação, prazo e situação agora aparecem em seções identificadas, com instruções diretas e mensagens claras quando a consulta não tem resultados.

- Participação: grupos, campeonatos, agenda, votações, quiz, conquistas, mentores, atendimentos e playlists. Status técnicos são apresentados com rótulos em português, mantendo os valores originais gravados. Uma votação cancelada não é apresentada como resultado oficial.
- Consultas: perfis, playlists, mentoria, alertas, lembretes, dados, equipes, Steam, jogos acompanhados, streamers, ajuda, diagnóstico e status do bot. Os comandos mantêm os mesmos nomes, opções, permissões e locais de uso.
- Divulgação e recepção: ofertas distinguem loja, preço/resgate e validade; transmissões explicam estados ao vivo, encerrado, pausado ou sem confirmação; solicitações de streamer orientam a análise pelos botões; boas-vindas e o balcão do Taverneiro mostram os próximos passos. A fila de música e os controles de mesa usam o nome Mesa do Bardo e orientações consistentes.
- Playlists mostram seu código próprio para reproduzir/consultar e distinguem a referência do cartão para suporte. O marcador de identificação usado pelo bot foi preservado, assim como os botões e a privacidade dos atendimentos. Cartões longos reservam espaço para a referência, mantendo a exclusão segura da playlist mesmo quando o conteúdo precisa ser abreviado.
- A revisão visual dos textos é identificada por `CARD_TEXT_VERSION`, em `src/card-text.js`. XP, ranking do quiz, streamers e quadros de mentores/conquistas incorporam essa revisão ao controle de atualização. Assim, as mensagens automáticas existentes recebem a nova redação no próximo ciclo normal, mesmo sem novos pontos ou transmissões, respeitando a ativação da função.

Novas consultas e publicações usam o novo padrão. Outros cartões existentes recebem o texto ao serem atualizados pelo fluxo da função; mensagens históricas não são editadas em massa. As imagens e os cálculos dos rankings não foram redesenhados, e nenhum conteúdo escrito pelos membros foi substituído nos dados.

Para atualizar a **2.6.3**, faça backup, pare o bot e feche o painel. Extraia `atualizacao-2.6.3-para-2.6.4.zip` na pasta atual e substitua os arquivos. Preserve **data**, **runtime.json** e **config.json**, e reinicie. Sem dependência nova, sem necessidade de recadastrar o token ou recriar os canais. Esta manutenção não iniciou o bot real nem alterou mensagens diretamente no Discord.

## Versão 2.6.3 — Excluir a playlist e sua publicação

`/playlist excluir codigo:12`, executado pelo autor, agora também apaga o cartão da playlist publicado no canal. Antes, a mensagem permanecia com o compartilhamento encerrado. O comando `/playlist compartilhar publico:false` continua apenas encerrando o compartilhamento; sua publicação é removida caso o autor depois exclua a playlist.

- Confere o vínculo salvo, o servidor, o canal, o autor Taverneiro e o código do cartão antes de apagar. Não procura mensagens pelo nome nem apaga publicações de membros, outros bots ou outras funções. Se houver mais de um cartão registrado para a mesma playlist, remove somente esses vínculos validados.
- Playlist sem publicação é excluída normalmente. Mensagem ou canal já removido são tratados como publicação inexistente, sem recriar o cartão.
- A intenção de exclusão fica salva no SQLite antes de consultar o Discord. Falha de acesso/rede preserva os dados e os IDs para repetir o comando; a lista fica privada e marcada como exclusão pendente. A resposta informa a causa, e o autor deve corrigir o acesso e tentar novamente com o mesmo código.
- O publicador ignora cartões com exclusão pendente ou concluída. Uma publicação já em andamento termina antes da remoção; tarefas atrasadas, reinício ou resposta perdida não recriam o cartão. A remoção não exige conceder Administrador nem Gerenciar mensagens para apagar a própria publicação do Taverneiro.
- Continua restrito ao autor. A limpeza é permitida quando a participação está pausada, mas desativar o comando Playlist no painel impede novas operações. Não altera música, XP, outras atividades nem suas publicações.

Para atualizar a **2.6.2**, faça backup, pare o bot e feche o painel. Extraia `atualizacao-2.6.2-para-2.6.3.zip` na pasta atual e substitua os arquivos. Preserve **data**, **runtime.json** e **config.json**, e reinicie. Sem dependência nova, sem necessidade de cadastrar o token novamente e sem exclusões retroativas automáticas.

## Versão 2.6.2 — Textos da comunidade

Removidas as indicações de faixa etária dos textos de boas-vindas e do rodapé compartilhado pelos cartões do bot. O rótulo da auditoria foi simplificado para "Restrição de idade", mantendo o registro da configuração nativa do Discord.

As funções, permissões, canais, dados e configurações do servidor não foram alterados. Novas publicações e mensagens que o bot atualizar passam a usar os textos atuais. Mensagens antigas já enviadas ao Discord não são reescritas automaticamente por esta atualização; os cartões fixos devem ser atualizados pelo fluxo da própria função quando necessário. Não apague dados ou referências de envio para forçar essa renovação.

Para atualizar a **2.6.1**, faça backup, pare o bot e feche o painel. Extraia `atualizacao-2.6.1-para-2.6.2.zip` na pasta atual e substitua os arquivos. Preserve **data**, **runtime.json** e **config.json**, e reinicie. Sem dependência nova ou necessidade de recadastrar credenciais.

## Versão 2.6.1 — Código organizado, comentado e logs protegidos

Os arquivos JavaScript do bot, dos comandos e dos scripts Windows foram formatados com indentação consistente, blocos separados e comentários em português. Os comentários explicam o papel de cada módulo, os ajustes comuns e as verificações de segurança que devem ser preservadas. Um comando principal continua em cada arquivo de `src/comando`.

- `src/configuracao/operacao.js` reúne os parâmetros técnicos de backup, encerramento e controle de pedidos, com unidades explicadas e os mesmos valores anteriores. Canais, cargos, horários, lojas, XP e preferências das funções continuam sendo configurados pelo painel e salvos no SQLite.
- `src/configuracao/migracoes.js` reúne a inclusão de padrões sem substituir preferências existentes. A inicialização salva a configuração após concluir as migrações, mantendo os IDs, os dados e o cofre existentes.
- `src/seguranca/logs.js` centraliza a ocultação de credenciais e URLs nos registros do bot e do supervisor em segundo plano. Não imprime objetos ou stack completos; também remove caracteres de controle para impedir linhas falsas de log.
- CSS e scripts embutidos do painel estão em linhas legíveis. Aparência, autenticação, CSRF, permissões, origem dos cartões e regras das funções foram preservados.
- O novo **MANUTENCAO.md** mostra o mapa dos arquivos, exemplos de ajuste e os cuidados com banco, credenciais e permissões. `.prettierrc.json` registra o padrão de formatação. Nenhuma ferramenta de desenvolvimento foi acrescentada às dependências de execução.

Para atualizar a **2.6.0**, faça backup, pare o bot e feche o painel. Extraia `atualizacao-2.6.0-para-2.6.1.zip` na pasta atual e substitua os arquivos. Preserve **data**, **runtime.json** e **config.json**, e reinicie. Não é necessário recadastrar credenciais ou recriar canais. A atualização não inicia nem altera automaticamente a instalação remota.

## Versão 2.6.0 — Promoções e jogos gratuitos da Epic Games

A função de promoções consulta também a Epic Games Store, usando a fonte pública brasileira de [promoções selecionadas](https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=pt-BR&country=BR&allowCountries=BR). Não exige chave, login ou token da Epic. Essa fonte destaca resgates semanais e pode conter descontos selecionados; **não representa todas as promoções da Epic**. Não é usado o catálogo protegido por verificação de navegador.

- No painel, abra **Promoções Steam e Epic**, marque **Consultar Epic Games** e **Incluir jogos gratuitos das lojas ativadas**. Salve e reinicie pelo painel. Steam e Epic ficam habilitadas por padrão quando a opção da loja ainda não foi configurada; as preferências já existentes de gratuitos, intervalo, desconto, canal e limite são preservadas.
- Pela central, com Gerenciar servidor: `/promocoes configurar epic:True gratuitos:True`. As opções `steam` e `epic` permitem consultar cada loja separadamente. Ambas desativadas produzem uma lista vazia, sem consultar fontes.
- `/promocoes ver` mostra até cinco ofertas, priorizando gratuitas. `/promocoes verificar` publica novidades no canal já configurado. As consultas automáticas respeitam o intervalo e o limite atual de **até 15 avisos no total por rodada**, compartilhado entre lojas.
- Os cartões identificam Steam ou Epic Games, preço em reais, desconto, prazo disponível e link. As ofertas da Epic levam diretamente à loja oficial em português. O mesmo jogo em lojas diferentes é uma oferta diferente.
- Resgates da Epic exigem preço zero e uma janela gratuita ativa. Próximos resgates, promoções vencidas, jogos permanentemente gratuitos, DLCs e pacotes não são anunciados como resgate gratuito. Descontos pagos respeitam o percentual mínimo; a gratuidade pode alcançar 100% independentemente desse filtro.
- Falha de uma fonte não impede as outras. A consulta manual informa quando o resultado está parcial, e o serviço registra a indisponibilidade sem publicar mensagens de erro no canal. As referências de ofertas enviadas continuam no SQLite para evitar repetição após reiniciar.
- Desativar `/promocoes` no menu Comandos e funções continua pausando consultas e publicações. `/steam`, jogos seguidos e alertas pessoais de preço continuam exclusivos da Steam.

Para atualizar a **2.5.3**, faça backup, pare o bot e feche o painel. Extraia `atualizacao-2.5.3-para-2.6.0.zip` na pasta atual, substituindo os arquivos. Preserve **data**, **runtime.json**, **config.json** e as credenciais existentes. Reinicie o bot/painel; os comandos são atualizados na conexão. Não há dependência nova nem necessidade de cadastrar novamente o token. Esta manutenção não altera os canais do Discord nem a instalação remota automaticamente.

## Versão 2.5.3 — Botão de atendimento antigo

Se clicar em **Abrir atendimento** e o bot orientar usar a central de comandos, o cartão pode não estar mais vinculado aos registros desta instalação. Para corrigir agora, use a central com Gerenciar servidor:

1. Execute `/taverna canal modulo:atendimento canal:#chamar-a-guarda`, escolhendo o canal de atendimento real do servidor.
2. Execute `/atendimento painel`.
3. Abra o link retornado e teste **Abrir atendimento** no cartão indicado. Após confirmar o funcionamento, a equipe pode remover manualmente um cartão antigo que não será mais usado.

O botão do cartão registrado funciona no canal de atendimento e abre um espaço privado para o solicitante/equipe. Não é necessário transferir esse cartão para a central. Os comandos de configuração continuam sendo executados na central.

Nesta versão, cartões antigos de atendimento publicados pelo próprio Taverneiro recebem uma orientação privada para a equipe conferir o destino e executar `/atendimento painel`, sem abrir atendimento pelo botão antigo. Se a função estiver desativada, a resposta informa a pausa. Mensagens de outros bots/servidores e ações inválidas continuam sem autorização.

Ao publicar o painel, registros sem servidor, destino ou identidade válidos são preservados como históricos e um registro correto é criado. Duas publicações simultâneas reutilizam o mesmo registro e mensagem. Mensagens atuais e atendimentos privados existentes são preservados; não há importação automática de cartões desconhecidos nem relaxamento da conferência de origem.

Atualize a partir da 2.5.2 com `atualizacao-2.5.2-para-2.5.3.zip`, com bot e painel parados. Preserve `data`, `runtime.json` e `config.json`. Depois execute os passos acima se estiver usando um cartão antigo. Sem dependência nova.

## Versão 2.5.2 — Aprovar ou rejeitar streamers pelo Discord

O aviso único no canal `📋・aprovacoes-de-streamers` agora tem botões **Aprovar #n** (verde) e **Rejeitar #n** (vermelho). Cada número corresponde ao pedido exibido na mensagem, com nome, plataforma, link e data. Continua mostrando até dez pedidos; após uma decisão, o mesmo aviso é atualizado com os pedidos restantes e a numeração pode mudar. O botão fica vinculado ao pedido original, mesmo que a numeração mude. Sem pendências, os botões são removidos.

Somente membros com **Administrador** ou o dono do servidor podem decidir. O bot confere os cargos e a permissão atual no Discord antes da análise e novamente antes de salvar. Gerenciar servidor sozinho não basta. Apenas botões publicados pelo próprio Taverneiro no aviso atual do canal privado são aceitos. É uma exceção específica à central de comandos; os outros controles mantêm seus locais anteriores.

A aprovação valida a existência do canal pela plataforma, como no painel, e encaminha a conferência dos cargos do streamer. Confira a propriedade do canal antes de aprovar. Rejeitar registra a recusa sem consultar a plataforma. A confirmação é privada para quem clicou. Não é enviada DM ao solicitante. O painel continua oferecendo aprovação, recusa, revogação e pausa.

Decisão, responsável, data e referência da mensagem ficam no SQLite. Cliques simultâneos no mesmo pedido não gravam decisões duplicadas; pedidos já analisados ou retirados não são aprovados por botões antigos. Pausa da função, perda de Administrador, alteração do pedido ou do acesso privado durante a análise impede a gravação. Se a plataforma falhar, o pedido continua pendente. Se a atualização da mensagem falhar após salvar, a resposta informa que a decisão foi salva e o aviso será atualizado no próximo ciclo.

Atualize a partir da 2.5.1 com `atualizacao-2.5.1-para-2.5.2.zip`, com bot e painel parados. Preserve `data`, `runtime.json` e `config.json`. Ao iniciar o bot com Streamers habilitado, o aviso existente recebe os botões no primeiro ciclo; não precisa recriar o canal. Sem dependência ou comando novo.

## Versão 2.5.1 — Erros dos comandos com ação e destino

O tratamento central dos 41 comandos e dos botões substitui os avisos genéricos por mensagens privadas com a operação que falhou, o canal/cargo/membro identificado na requisição e a referência do erro. As orientações distinguem falta de acesso ou permissão, hierarquia, destino apagado, DMs bloqueadas, limites de canais/cargos, campos recusados, interação expirada, limite de consultas, rede e acesso ao banco/arquivos.

As etapas de preparação dos canais de participação, títulos de XP, criação/encerramento de atendimento e publicação de cartões incluem contexto próprio. A verificação de permissão do solicitante informa o poder necessário; validações de cargos indicam se o cargo foi apagado, é gerenciado, possui privilégios/acesso protegido ou está acima do Taverneiro. Erros técnicos na consulta de membros não são apresentados como se a pessoa tivesse saído do servidor.

Quando o Discord não informa a causa exata, a mensagem deixa essa limitação clara e mostra o comando/referência. Não exibe token, URL de autenticação, corpo da API, texto privado nem caminhos locais. Não atribui Administrador ao bot, não muda permissões automaticamente e não repete ações após falhas. Confira o resultado antes de repetir uma operação que possa ter sido parcialmente concluída. As mensagens específicas já existentes de `/streamer preparar` e `/mesa` são preservadas.

Para atualizar a versão 2.5.0, faça backup, pare o bot, feche o painel e aplique `atualizacao-2.5.0-para-2.5.1.zip` na pasta atual. Preserve `data`, `runtime.json` e `config.json`. Não há dependência nova. O pacote completo 2.5.1 inclui todas as correções anteriores.

## Versão 2.5.0 — Solicitações de streamer em canal privado

**Correção incluída no pacote completo:** `/streamer preparar` prepara o canal usando permissões compatíveis com o cargo do bot, aplica o bloqueio de tópicos após configurar o acesso no destino e informa a etapa em caso de recusa. Não exige Administrador para o Taverneiro.

1. Faça backup, pare o bot, feche o painel e aplique `atualizacao-2.4.x-para-2.5.0.zip` na pasta atual da versão 2.4.0 ou 2.4.1. Preserve `data` e `config.json`. Sem dependência nova.
2. No painel, entre em Streamers, escolha **Categoria do canal privado de solicitações** e clique **Criar ou ajustar canal privado**. A seleção pode estar ainda sem salvar; o botão salva a categoria aplicada e recarrega o painel. Salve outras alterações do formulário antes de usar o botão.
3. Cria ou reutiliza `📋・aprovacoes-de-streamers`, movendo o canal existente para a categoria escolhida. O canal nega Ver canal ao @everyone e libera somente o próprio bot; administradores e dono mantêm acesso. Não copia as permissões da categoria nem libera cargos de moderador ou streamer. O botão também reaplica essa configuração caso ela tenha sido alterada manualmente.
4. O bot precisa de Gerenciar canais, Gerenciar permissões (Gerenciar cargos), Ver canal, Enviar mensagens, Inserir links e Ler histórico no servidor e categoria. Não precisa receber Administrador. Qualquer cargo com Administrador terá acesso ao canal, independentemente do nome.
5. Uma mensagem única exibe o total pendente e os 10 pedidos mais recentes, com nome, usuário, ID do membro, plataforma, link e data em Brasília. Todos os cadastros continuam no painel. Novas solicitações e retiradas atualizam imediatamente; aprovação/recusa pelo painel também. Se houver falha temporária, o bot tenta novamente no próximo ciclo configurado de Streamers.
6. Nenhum pedido é aprovado pelo canal: analise em **Streamers → Cadastros e aprovação**. Editar o aviso fixo não produz nova notificação do Discord nem sobe a mensagem. Sem pedidos, o mesmo aviso mostra a fila vazia.
7. A referência da mensagem é salva no SQLite. Reiniciar não cria outra. Uma mensagem apagada pode ser recriada; falhas temporárias e mensagens de terceiros não geram cópias. Antes de publicar dados, o bot verifica se o destino continua privado; se alguém liberar outro cargo/membro, a publicação é bloqueada até usar Criar ou ajustar canal privado. Desativar a função/comando Streamers interrompe também esses avisos.

## Versão 2.4.1 — Correção do visual do ranking do Bardo

Pare o bot e feche o painel antes de aplicar `correcao-ranking-bardo-v2.4.1.zip` na pasta atual da versão 2.4.0. Preserve `data` e `config.json`. O pacote inclui os três módulos de imagem/publicação envolvidos, inclusive o desenho exclusivo do Bardo, para corrigir uma substituição incompleta desses arquivos. Não há dependência nova.

Ao iniciar, o ranking automático habilitado verifica a migração visual no primeiro ciclo (normalmente até 30 segundos após conectar) e edita a mensagem cuja referência já está salva. Não exige novos acertos. O novo desenho é violeta e verde com pódio; o XP mantém seu próprio desenho. Falhas temporárias preservam a referência e respeitam o intervalo configurado antes de tentar novamente. Mensagens históricas sem referência no banco não são apagadas. Se não atualizar, confira no painel se o ranking automático do quiz está habilitado, o canal de ranking está correto e o bot pode visualizar o canal, ler histórico, enviar mensagens e anexar arquivos. Não apague a pasta `data` para forçar a atualização.

## Versão 2.4.0 — Palco dos Streamers

### Ativação

1. Faça backup pelo painel, pare o bot, feche o painel e aplique `atualizacao-2.3.0-para-2.4.0.zip` na pasta atual. Preserve `data` e `config.json`. Não há dependência nova.
2. Reabra/inicie pelos atalhos habituais. Na central do bot, um membro com Gerenciar servidor usa `/streamer preparar`. O Taverneiro precisa de Gerenciar canais e Gerenciar cargos e estar acima dos cargos que vai atribuir.
3. A preparação cria ou reutiliza `🔴・ao-vivo-na-taverna` e os cargos comuns `🎥 Criadores da Taverna`, `📡 Transmitindo da Taverna` e `🔔 Avisos de lives`. O canal é público para leitura; o Taverneiro e a equipe publicam. Os cargos permanente e ao vivo aparecem separados na lista de membros. Pelo painel é possível escolher outros destinos e cargos comuns, diferentes entre si, abaixo do bot e sem acessos privados ou poderes de equipe.
4. No painel, menu Streamers, configure as conexões. Cadastre as credenciais **somente nesses campos privados**, nunca no Discord/chat. São guardadas no cofre criptografado do Windows dentro do SQLite. Campos vazios mantêm os valores. Ao migrar de computador/usuário Windows, cadastre as credenciais novamente.
5. Os membros usam `/streamer cadastrar plataforma:twitch canal:https://www.twitch.tv/seu-canal`, e repetem para YouTube e Kick. A equipe confere os links e a propriedade e aprova cada plataforma em Cadastros e aprovação no painel. A API verifica a existência do canal; isso não comprova propriedade. Se necessário, peça ao solicitante uma confirmação no próprio canal.

### Credenciais das plataformas

O passo a passo completo, com os links e os campos do painel, está em [Configurar as conexões dos streamers](#configurar-as-conexões-dos-streamers), nas orientações gerais ao final.

- **Twitch:** registre um aplicativo de servidor/confidencial em https://dev.twitch.tv/console/apps e preencha Client ID e Client Secret. O bot usa o fluxo de credenciais do aplicativo, sem pedir acesso à conta de cada streamer: https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/ . Consulta de estado: https://dev.twitch.tv/docs/api/reference/streams .
- **YouTube:** crie um projeto no Google Cloud, ative YouTube Data API v3 e gere uma API Key. A chave deve permitir chamadas do servidor à YouTube Data API. Use restrição de API e, se aplicável, IP da hospedagem; uma chave restrita a navegador não serve para este bot. https://developers.google.com/youtube/data/getting-started . Aceita @handle ou ID /channel/UC…; descobre apenas lives públicas.
- **Kick:** crie um aplicativo no portal de desenvolvedores da sua conta Kick e preencha Client ID e Client Secret. Fluxo usado: https://github.com/KickEngineering/KickDevDocs/blob/main/getting-started/generating-tokens-oauth2-flow.md . A consulta usa a API pública oficial de canais, sem raspagem da página: https://github.com/KickEngineering/KickDevDocs/blob/main/apis/channels.md .

Não são necessárias senhas, chaves de transmissão ou acesso privado aos canais. As consultas são feitas a partir da hospedagem; o bot não abre um servidor público nem exige webhook para esta versão.

### Cadastros, cargos e publicações

- Uma conta por plataforma para cada membro, com aprovação individual e sem duplicar o mesmo canal aprovado entre pessoas. Trocar de canal exige retirar o cadastro atual e solicitar outro. `/streamer meus` consulta o andamento; `/streamer remover plataforma:…` retira o próprio cadastro. `/streamer listar` mostra os links aprovados da comunidade em resposta privada na central.
- O primeiro canal aprovado concede o cargo permanente, mesmo offline. O cargo é removido quando não resta nenhum canal aprovado. Pausar os anúncios pelo painel mantém o cargo permanente. O cargo ao vivo existe apenas enquanto alguma transmissão aprovada e recente está confirmada; é retirado ao encerrar, pausar os anúncios, expirar a confirmação ou parar normalmente o bot. Se houver falha de rede/permissão no encerramento, confira o cargo e o diagnóstico.
- O bot cria **um card por membro**, com botões das plataformas ativas. Se transmitir nas três, reúne os três links no mesmo card. Ao encerrar todas, atualiza para Transmissão encerrada; numa próxima live, inclusive dias depois, reutiliza a mensagem. Cada plataforma pode exibir título/jogo próprio. Uma indisponibilidade prolongada é sinalizada sem afirmar falsamente que a transmissão terminou.
- Cadastros, aprovação, pausas, cargos concedidos, estados e IDs dos cards ficam no SQLite. Mensagem apagada ou troca de canal pode exigir outro card. Erros temporários não provocam cópias; há recuperação de envio cuja resposta se perdeu, procurando o card recente do próprio Taverneiro.
- `/streamer avisos receber:true` concede voluntariamente o cargo de avisos; `false` o remove. A opção de menção no painel vale somente para a primeira publicação do card. **Editar um card fixo não o leva ao final do canal nem envia outra notificação.** Não são criados avisos novos em cada live. Para mencionar um cargo não mencionável em um canal escolhido manualmente, permita Mencionar @everyone/@here e todos os cargos ao bot apenas nesse destino; a preparação concede essa capacidade ao Taverneiro no canal das lives.
- Os comandos ficam na central do bot. Aprovar, recusar, revogar e pausar anúncios é exclusivo do painel autenticado por Administrador/propriedade do servidor. Desativar `/streamer` ou a função no painel interrompe as consultas e publicações e preserva os cadastros.

### Intervalos, cotas e falhas

Twitch e Kick são consultados em lotes, a cada 120 segundos por padrão (configurável entre 60 e 3600). Lives do YouTube já identificadas são conferidas no mesmo ciclo. A descoberta de **novas** lives do YouTube usa buscas por canal e está sujeita à cota do projeto Google; o padrão é no mínimo 30 minutos por canal e orçamento de 80 buscas/dia para toda a comunidade, distribuídas ao longo do dia. Mais streamers podem aumentar o atraso. O limite local é conservador e não garante uma cota adicional do Google; confira seu projeto. Não prometa aviso instantâneo no YouTube. Referência: https://developers.google.com/youtube/data/reference/rest/v3/search/list .

Erros de rede, credencial ou limite não são tratados como encerramento imediato. O estado recente permanece por até 15 minutos por padrão, depois o card informa falta de confirmação e o cargo ao vivo é retirado. As últimas falhas são guardadas somente com plataforma, código e data, sem credenciais. Campos de conexão indicam que as credenciais foram cadastradas; a aprovação valida a conexão e a existência do canal. A disponibilidade real das APIs precisa ser conferida na hospedagem com suas credenciais.

## Versão 2.3.0 — Quiz com mensagem única e dificuldades

As perguntas do Desafio do Bardo passam a reutilizar a mensagem anterior do próprio Taverneiro no canal de quiz. Ao encerrar, a resposta e o resultado aparecem nessa mensagem; na próxima rodada, o conteúdo e os botões são substituídos pela pergunta nova. Os registros das rodadas, tentativas e pontos continuam separados. A referência por canal fica no SQLite e é retomada após reiniciar. O bot aproveita a última mensagem de quiz conhecida da versão anterior; mensagens históricas antigas não são apagadas.

Uma nova mensagem só é criada no primeiro uso daquele canal ou quando a anterior foi apagada. Falha temporária, falta de acesso ou mensagem que não pertença ao Taverneiro não provoca cópias. Cada canal configurado mantém sua própria referência. Publicações atrasadas de rodadas antigas não substituem a pergunta atual.

No painel, abra **Desafio do Bardo → Dificuldade das perguntas**:

- **Fácil:** conceitos gerais e introdutórios de jogos.
- **Médio (padrão):** progressão e mecânicas específicas de Terraria, Factorio e Stardew Valley.
- **Difícil:** condições de obtenção, sistemas avançados, cálculos e desafios desses jogos.
- **Misto:** sorteia entre as três dificuldades.

A seleção vale para as próximas rodadas manuais e automáticas. A pergunta exibe sua dificuldade. Há 60 perguntas: 20 fáceis, 20 médias e 20 difíceis. As alternativas são embaralhadas; o sorteio evita as perguntas recentes dentro do conjunto selecionado. Cada acerto continua valendo 10 pontos. Alterar a dificuldade não muda o ranking, o XP, o intervalo ou o prazo já configurados. Perguntas personalizadas antigas sem classificação são tratadas como médias.

Para atualizar de 2.2.2: faça backup, pare o bot, feche o painel, extraia `atualizacao-2.2.2-para-2.3.0.zip` na pasta atual e reabra o painel. Escolha a dificuldade e clique em Salvar e reiniciar o Taverneiro. Preserve `data` e `config.json`. Não há dependência nova. A autenticação do painel continua exclusiva para administradores do servidor.

## Versão 2.2.2 — Pódio dos rankings de XP

Os cards de XP geral e mensal agora têm um pódio para os três primeiros: segundo à esquerda, primeiro ao centro e terceiro à direita, com avatar, nome, nível e XP. O visual mantém as cores quentes da Taverna. O ranking mensal exibe os pontos do mês e o nível acumulado. O ranking geral exibe o XP total e o nível acumulado. Os demais membros aparecem em sequência abaixo do pódio.

O pódio aparece somente na primeira página, pois representa os três primeiros do servidor. As páginas seguintes preservam as posições corretas (11º em diante). A imagem individual de `/nivel` e o visual exclusivo do Desafio do Bardo continuam iguais.

Após instalar a atualização e iniciar o bot, o quadro existente recebe os novos cards no próximo ciclo automático, mesmo sem novos pontos. Pontuação, cargos, regras de XP, canal e intervalo são preservados.

Para atualizar de 2.2.1: faça backup, pare o bot, feche o painel, extraia `atualizacao-2.2.1-para-2.2.2.zip` diretamente na pasta atual e reabra/inicie pelos atalhos habituais. Preserve `data` e `config.json`. Não há dependência nova. A atualização contém `src/xp-images.js`, `src/xp-service.js`, os manifestos de versão e este guia.

## Versão 2.2.1 — Visual do Desafio do Bardo

O ranking do quiz agora possui um card próprio: paleta violeta e verde, lira, pódio dos três primeiros e classificação dos demais em duas colunas. Os cards de XP mantêm o visual anterior. Avatares dos participantes continuam sendo usados; sem foto disponível, o card mostra a inicial do nome.

Após instalar a atualização, o Taverneiro troca a imagem da mesma mensagem no próximo ciclo de atualização do quiz, mesmo sem novos pontos. A frequência, o canal, a pontuação e os dados salvos permanecem iguais. O bot precisa estar online e o ranking automático do quiz ativado.

Para atualizar da versão 2.2.0: faça backup, pare o bot, feche o painel, extraia `atualizacao-2.2.0-para-2.2.1.zip` diretamente na pasta existente do bot e reabra/inicie pelos atalhos habituais. Preserve `data` e `config.json`. Não há dependência nova. A atualização contém o novo `src/quiz-images.js`, o publicador `src/quiz-ranking.js`, os manifestos de versão e este guia.

## Versão 2.2.0 — Ranking do Bardo, auditoria, painel e informações do servidor

- **Ranking mensal do Desafio do Bardo:** quadro em imagem no mesmo canal do XP (`canais.ranking`), com os dez maiores e pontos próprios. Uma mensagem é atualizada; o mês vira pelo horário de Brasília. Dados e referência do quadro ficam no SQLite. O painel permite ativar o quadro e definir intervalo de 1 a 60 minutos (padrão: 5). Configure no menu Desafio do Bardo; escolha o destino em XP e Ranking. O bot precisa de Ver canal, Enviar mensagens, Inserir links, Anexar arquivos e Ver histórico. `/quiz ranking` continua disponível.
- **Auditoria pelo painel:** menu Auditoria com destino privado, modo Todos os canais de texto ou Somente selecionados, seleção de canais e categorias e controle independente dos eventos gerais de membros, cargos e servidor. Categorias incluem canais de texto futuros; tópicos herdam a seleção do canal/fórum. Seleção vazia em Somente selecionados não acompanha canais. Não é necessário permitir publicação nas origens: apenas visualização pelo bot; o destino deve permitir publicar registros.
- **Voz fora da auditoria do Taverneiro:** mesas temporárias, entradas/saídas/movimentações, estado de voz, criação/edição/exclusão de canais de voz e palco, suas permissões e eventos vinculados a voz/palco deixam de gerar registros no canal. A auditoria nativa do Discord continua sendo mantida pelo próprio Discord. As mesas e seus controles continuam funcionando com as permissões padrão já existentes.
- **Painel por menus:** configurações gerais, cada função, comandos e funções, auditoria, informações do servidor e credenciais. O acesso continua exigindo Administrador ou propriedade do servidor. Configurações de auditoria são alteradas exclusivamente no painel: `/auditoria testar` apenas verifica a entrega; `/auditoria configurar` e a opção auditoria de `/configurar` foram removidas.
- **`/servidor`:** informações gerais da comunidade — responsável, criação, membros (incluindo bots), contagens de canais/cargos e impulsos. Funciona na central de comandos, respeita a chave de ativação no painel e não enumera nomes de canais privados.

### Atualizar a hospedagem de 2.1.5 para 2.2.0

1. No painel, crie um backup. Pare o bot e feche o painel para substituir os arquivos.
2. Extraia `atualizacao-2.1.5-para-2.2.0.zip` diretamente na pasta existente do bot, substituindo os arquivos indicados. O pacote incremental não inclui `config.json`, credenciais ou dados: os padrões novos são adicionados automaticamente sem apagar suas preferências.
3. Preserve integralmente a pasta `data` da hospedagem, incluindo o SQLite, o cofre e os backups. Não copie dados ou credenciais de outra pessoa.
4. Abra o painel pelo atalho habitual. Confira a versão 2.2.0, ajuste Auditoria e Desafio do Bardo e clique em Salvar e reiniciar o Taverneiro. A inicialização registra `/servidor` e atualiza as opções dos comandos no Discord.
5. O quadro do quiz é publicado ou atualizado no ciclo automático, normalmente em até cinco minutos. Mensagens antigas de auditoria não são apagadas; a exclusão de voz vale para novos registros.

Não há dependência nova nesta versão. O ZIP essencial completo também está disponível para instalações novas; numa atualização manual com ele, preserve seu `config.json` e sua pasta `data`.

## Versão 2.1.5 — Mesas: recusa de permissão na criação

As novas mesas herdam as regras da categoria na criação. Depois, o bot aplica apenas as diferenças necessárias para responsável, equipe e participantes. Isso evita reenviar ao criar o canal regras protegidas da categoria que a API do Discord pode recusar com código 50013, como Gerenciar permissões ou permissões ausentes no cargo do bot. As regras herdadas continuam preservadas; não é necessário conceder Administrador ao bot.

Se uma operação for recusada, a resposta indica se falhou ao criar a sala, ajustar os acessos ou mover o membro. A sala criada fica registrada para retomada ou limpeza quando vazia, evitando duplicações e exclusão de canais manuais.

Na central, use `/mesa diagnostico` com Gerenciar servidor para conferir a ativação, o serviço de voz, os destinos configurados, as permissões necessárias e a última recusa registrada nesta execução. A consulta não cria nem move salas. Regras básicas ausentes são identificadas pelo nome e pelo local (cargo, categoria ou entrada).

Depois de atualizar preservando `data` e `runtime.json`, reinicie o Taverneiro para registrar o novo subcomando. Saia do canal Criar mesa e entre novamente. Se continuar falhando, execute `/mesa diagnostico` e copie somente o resultado; não compartilhe token, cofre ou banco.

## Versão 2.1.3 — Painel: identificação da versão

O cabeçalho da tela de login e do painel mostra **O Balcão do Taverneiro** e a versão do bot, lida automaticamente do `package.json`. Reinicie o painel após atualizar os arquivos para carregar a identificação da versão instalada.

## Versão 2.1.2 — Promoções: até 15 avisos por consulta

O limite padrão das promoções gerais passou de 5 para 15 por consulta automática ou por `/promocoes verificar`. No painel, **Steam → Avisos por consulta** aceita de 1 a 15. O intervalo de consulta e os filtros continuam configuráveis.

Ao iniciar esta versão pela primeira vez, o limite antigo de 5 é atualizado para 15 no SQLite, preservando histórico de ofertas, filtros e demais dados. Limites menores já personalizados são mantidos. Depois dessa atualização inicial, escolher 5 novamente pelo painel é respeitado nos próximos reinícios. Uma consulta envia até o limite configurado, conforme a quantidade de ofertas novas; o histórico continua evitando repetições.

## Versão 2.1.1 — Limite de consultas no painel

A identificação da conta continua sendo feita pelo login oficial do Discord com PKCE. A participação e os cargos atuais são conferidos pelo próprio bot na comunidade, sem consultar repetidamente o endpoint OAuth de membro. Administrador continua obrigatório; cada alteração revalida o acesso, e falhas de consulta bloqueiam a operação.

Consultas simultâneas iguais são reunidas. O painel respeita os limites por rota, grupo de rotas e credencial informados pelo Discord, incluindo Retry-After. A atualização de status preserva a sessão em erros temporários e espera o prazo recebido antes de consultar novamente. Apenas expiração ou recusa de acesso leva de volta ao login.

Se a versão anterior mostrar `USUARIO_MEMBRO_429`, aguarde o prazo exibido sem repetir autorizações. Feche o painel antigo, atualize os arquivos preservando `data`, `runtime.json` e o `.env` legado, e abra `atalhos/painel/Painel.cmd` novamente. Não é preciso gerar outro token nem mudar seus cargos para resolver um limite de consultas. A correção não elimina limites do Discord nem dispensa aguardar um bloqueio vigente.

## Versão 2.1.0 — Mesas Temporárias da Taverna

A função cria salas de voz por entrada em **➕・Criar mesa** ou pelo comando `/mesa criar`. O bot move o solicitante para sua mesa. Quando a última conta sair, inclusive bots, começa o prazo de exclusão. Se alguém entrar antes de terminar, a contagem é cancelada. Só são removidas salas cujo ID foi registrado por essa função e que continuam na categoria em que foram criadas.

### Preparar e configurar

1. Atualize os arquivos preservando `data` e `runtime.json` e reinicie o bot para registrar `/mesa`.
2. No cargo do Taverneiro, confira **Ver canais, Conectar, Gerenciar canais, Gerenciar cargos/permissões e Mover membros**. Na categoria das mesas e na sala de entrada, o bot também precisa desses acessos. Administrador não é exigido. Para publicar os cartões de controle dentro da voz, permita ainda Enviar mensagens e Inserir links; sem isso, os controles continuam disponíveis por `/mesa ver` na central.
3. Na central do bot, um membro da equipe com **Gerenciar servidor** usa `/mesa preparar`. A função cria uma categoria pública e a sala de entrada, salva os IDs e ativa as mesas. Repetir reutiliza os destinos configurados.
4. Para definir um minuto de espera: `/mesa configurar segundos:60`. O prazo aceita **0 a 86400 segundos**, sempre inteiro. **0 apaga imediatamente** depois de confirmar que a sala está vazia. O padrão é **120 segundos**.

No **atalhos/painel/Painel.cmd → Mesas temporárias**, escolha categoria, entrada, prazo em segundos, vagas e limites. Clique em **Salvar e reiniciar o Taverneiro**. Mantenha **Ativar /mesa** habilitado em Comandos e funções. Os destinos precisam ser públicos e permitir Ver canal, Conectar e Falar aos membros. A categoria é do tipo Categoria; a entrada é um canal de voz fixo.

O comando `/mesa configurar` aplica as alterações em execução, sem reiniciar. Exemplo completo: `/mesa configurar ativo:True segundos:90 limite:15 por_membro:2 vagas:4`. Categoria e entrada podem ser escolhidas nas opções `categoria` e `entrada`. Mudar o prazo ou reiniciar o bot reinicia a contagem das salas que já estão vazias, dando o prazo completo novamente.

### Controles dos membros

Entre em uma sala de voz e use `/mesa criar nome:Terraria vagas:4`, ou entre diretamente em Criar mesa. Entrar novamente na entrada reutiliza sua mesa pessoal existente. O limite padrão é dez mesas simultâneas e uma por membro; a equipe pode organizar mais salas respeitando o limite total.

| Comando | Ação |
| --- | --- |
| `/mesa ver` | Mostra a mesa e os botões Trancar, Liberar e Atualizar |
| `/mesa nome nome:Terraria` | Altera o nome da própria mesa |
| `/mesa vagas quantidade:4` | Ajusta de 0 a 99 vagas; 0 significa sem limite |
| `/mesa trancar` / `/mesa liberar` | Controla novas entradas; a sala continua visível |
| `/mesa permitir membro:@pessoa` | Autoriza uma pessoa a entrar, mesmo com entrada trancada |
| `/mesa transferir membro:@pessoa` | Transfere a responsabilidade a alguém conectado à mesa |
| `/mesa retirar membro:@pessoa` | Desconecta um participante daquela mesa, sem punição no servidor; gera registro administrativo |

Informe a opção `canal` se tiver mais de uma mesa. Somente o responsável ou a equipe pode alterar uma mesa; ninguém recebe Gerenciar canais no servidor. Responsáveis não podem retirar o próprio responsável, a si mesmos ou integrantes da equipe. Se o responsável sair e houver outro membro elegível, a responsabilidade passa para uma pessoa que continua na sala. A moderação mantém acesso às mesas trancadas.

Os comandos ficam na central. Os botões podem ser usados também no cartão original publicado dentro da mesa de voz, sempre conferindo quem é o responsável.

### Grupos, agenda e campeonatos

Use `/mesa criar origem:grupo codigo:12` para criar uma sala vinculada a um grupo; `origem:agenda` para uma atividade da agenda; e `/mesa criar origem:campeonato codigo:15 confronto:R1M1` para um confronto pendente. Organizador, equipe ou participantes confirmados podem solicitar a sala. A entrada começa reservada aos participantes e ao organizador; a equipe continua com acesso. Pessoas novas podem ser liberadas por `/mesa permitir`.

Uma mesma origem ou confronto reutiliza a mesa já criada. Os cartões exibem o vínculo, e um campeonato pode ter uma mesa por confronto. A ligação à agenda não troca automaticamente a sala de um evento nativo do Discord já existente.

### Dados, pausa e recuperação

IDs das salas, responsáveis, vínculos e estado de limpeza ficam no armazenamento `mesas` do SQLite e acompanham os backups. Reiniciar recupera somente os IDs registrados, confere a ocupação e reinicia o prazo das vazias. Canais manuais, a categoria e a entrada não são alvos da limpeza. Uma mesa movida para outra categoria pela equipe sai do controle automático; ela não é apagada por esta função. Falhas de acesso ou rede adiam a limpeza, preservando o registro.

Desativar **Ativar /mesa** ou **Ativar mesas temporárias** interrompe criação, controles e limpeza, preservando as salas existentes. Também é possível pausar com `/mesa configurar ativo:False`. Reativar retoma a conferência e o prazo completo das salas vazias. Para usar a configuração por comandos, `/mesa` precisa continuar habilitado.

## Versão 2.0.6 — Ativar ou desativar comandos e funções

Abra `atalhos/painel/Painel.cmd`, entre com uma conta Administrador da comunidade e vá à seção **Comandos e funções**. Cada comando principal tem uma opção **Ativar /nome**. Ao desmarcar, o comando e seus subcomandos saem da lista, tentativas em listas antigas são bloqueadas, os botões vinculados deixam de funcionar e as publicações automáticas correspondentes param. Clique em **Salvar e reiniciar o Taverneiro** e aguarde o estado Online para aplicar. As mensagens que já estavam no Discord não são apagadas.

As escolhas antigas de `comandos.visibilidade` são preservadas no SQLite e passam a controlar também a execução. Portanto, um comando que estava oculto na 2.0.5 ficará com a função parada ao atualizar para 2.0.6. Instalações sem preferência continuam com os comandos ativados.

| Chave geral | Efeito ao desativar |
| --- | --- |
| `/quiz`, `/aniversario`, `/destaque`, `/agenda`, `/lembrar`, `/alerta` | Pausa as respectivas publicações, resultados automáticos e mensagens diretas |
| `/grupo`, `/campeonato`, `/votacao`, `/atendimento`, `/playlist` | Bloqueia comandos, cartões antigos e atualizações automáticas correspondentes |
| `/conquista`, `/mentor` | Pausa os quadros públicos; conquistas desativadas não são concedidas automaticamente |
| `/promocoes` | Interrompe as ofertas automáticas, incluindo os jogos seguidos |
| `/seguir` | Pausa o acompanhamento automático dos jogos seguidos; as ofertas gerais continuam se `/promocoes` estiver ativo |
| `/xp` | Pausa ganho de XP, concessão de títulos e o quadro; `/nivel` e `/ranking` também ficam indisponíveis |
| `/ranking` | Pausa somente a consulta e a publicação do ranking; o ganho de XP continua se `/xp` estiver ativo |
| `/musica` | Bloqueia reprodução, fila e controles, inclusive reprodução por playlist; o reinício encerra a sessão anterior |
| `/boas_vindas`, `/despedidas` | Pausa os avisos correspondentes; boas-vindas desativadas também pausam o cargo de entrada |
| `/auditoria`, `/protecao` | Pausa os respectivos registros do bot e a proteção automática. O registro nativo do Discord continua independente |
| `/cargo_botao` | Bloqueia também os botões de cargos já publicados |

Os dados de XP, perfis, listas e atividades ficam preservados. Reative a chave geral e mantenha a função habilitada nas demais opções para retomar. Lembretes vencidos podem ser entregues ao reativar; atividades vencidas são encerradas na retomada; aniversários são publicados somente se ainda for a data cadastrada. Não se concede XP pelo período desativado. Para corrigir um cadastro ou encerrar um atendimento enquanto sua função estiver desativada, a equipe deve reativá-la primeiro pelo painel.

O painel local permanece disponível mesmo com todos os comandos desativados. A ajuda lista somente comandos ativados. Para atualizar, pare bot e painel, copie o pacote novo preservando `data` e `runtime.json`, abra `atalhos/painel/Painel.cmd` e salve as preferências. Não é necessário recadastrar credenciais somente por esta atualização.

## Versão 2.0.4 — Organização dos comandos

Os 40 comandos ficam em `src/comando`, com um arquivo por comando. Exemplos: `quiz.js`, `perfil.js`, `musica.js`, `ranking.js` e `moderar.js`. Cada arquivo contém a definição (`data`), as opções e a execução (`execute`) daquele comando. Os subcomandos permanecem no mesmo arquivo: `/quiz iniciar`, `/quiz ranking` e `/quiz configurar` ficam em `quiz.js`.

`src/command-registry.js` carrega automaticamente os arquivos `.js` da pasta, confere seus nomes e encaminha as execuções. `src/commands.js` reúne as definições para o registro no Discord; `src/handlers.js` mantém a conferência de servidor, canal, intervalo entre pedidos, botões e tratamento de erros. `src/activities-service.js` mantém as validações, bloqueios contra operações simultâneas e os serviços compartilhados de participação.

Para acrescentar um comando, crie `src/comando/nome.js`, exportando `data`, `execute(i, context)` e `activity`. Use `export const activity = false` para o contexto dos serviços principais ou `export const activity = true` para o serviço de participação. O nome do arquivo deve corresponder ao comando. Reinicie o bot para carregar e registrar a alteração. Mantenha as verificações de permissões necessárias dentro da execução.

Esta versão reorganiza o código sem mudar os comandos, opções, permissões ou os dados salvos. Para atualizar uma instalação da versão 2.0.3, pare o bot e o painel, copie os arquivos novos incluindo toda a pasta `src/comando`, preserve `data` e `runtime.json` e inicie novamente. Não é necessário recadastrar credenciais apenas por esta reorganização. Os arquivos antigos `src/activities-social.js` e `src/activities-personal.js` deixaram de ser usados; as execuções passaram para os respectivos arquivos em `src/comando`.

## Versão 2.0.3 — Erro depois de autorizar no Discord

As consultas HTTP agora enviam User-Agent no formato exigido pelo Discord, inclusive no OAuth, na verificação de token e nas consultas de canais/cargos. A versão anterior deixava essa identificação ausente. A documentação do Discord informa que isso pode provocar bloqueio: https://docs.discord.com/developers/reference#user-agent

A autorização continua exigindo Administrador na Taverna. O painel diferencia falha de token, falta de acesso do bot à comunidade, conta pessoal sem participação, escopo insuficiente, bloqueio de conexão, falha de rede e limitação temporária. As referências mostram somente etapa e códigos, sem reproduzir respostas privadas da API.

Para atualizar, pare o bot e feche o painel, extraia os arquivos novos preservando data e runtime.json e abra atalhos/painel/Painel.cmd novamente. Não apague o banco para corrigir um erro de acesso.

Se a entrada continuar falhando, execute **atalhos/diagnostico/Diagnosticar painel.cmd** na hospedagem. Ele não inicia o bot e não exibe token ou Client Secret. Confere abertura do cofre, identidade do bot e acesso à comunidade que o painel usa. A conta pessoal e Administrador são verificados somente no login, pois esse diagnóstico não pede sua senha nem sua autorização pessoal.

| Referência ou orientação | O que conferir |
| --- | --- |
| BOT_IDENTIDADE_HTTP401 | Token atual do Taverneiro em atalhos/instalacao/Configurar.cmd |
| BOT_SERVIDOR_HTTP403 ou HTTP404 | Bot instalado na comunidade correta; identificador do servidor em config.json |
| USUARIO_IDENTIDADE_HTTP401 | Autorize uma nova entrada pelo Discord |
| USUARIO_MEMBRO_HTTP403 ou HTTP404 | Conta usada pertence à comunidade configurada; permissão de consulta de membro autorizada |
| D50026 | Autorize identify e guilds.members.read no fluxo do painel |
| D40333 | Bloqueio da conexão pelo Discord; use esta versão com identificação e confira a hospedagem |
| 429 | Aguarde o prazo mostrado, sem repetir o login continuamente |
| REDE ou HTTP5xx | Confira a conexão ou aguarde a disponibilidade do Discord |

O programa respeita Retry-After; uma espera curta admite somente uma repetição automática. Falhas temporárias não apagam a sessão em memória, mas não liberam alterações sem uma nova verificação bem-sucedida. A perda de Administrador continua encerrando o acesso. Consultas simultâneas da mesma sessão compartilham a verificação em andamento.

A falha na hospedagem precisa ser confirmada com a referência apresentada ou com atalhos/diagnostico/Diagnosticar painel.cmd. Os testes dessa entrega usam Discord simulado; não foi usado token real nem efetuado login no computador de hospedagem.

## Versão 2.0.2 — Dependências e recuperação da pasta data

atalhos/instalacao/Configurar.cmd agora verifica Node e dependências antes de abrir o cofre. Se faltarem pacotes como dotenv, ele executa a instalação e confere novamente. A reinstalação é bloqueada se houver bot, painel ou supervisor ativo. Uma falha na instalação interrompe o processo antes da migração, sem apresentar o erro de dependência como perda de dados.

Se a pasta data foi apagada no destino e ainda existe na origem:

1. Pare o bot e o segundo plano nos dois computadores e feche os painéis.
2. No destino, se uma nova pasta data já tiver sido criada, preserve-a com outro nome, como data-antes-da-recuperacao. Não misture uma base SQLite nova com os JSON antigos esperando que substituam o banco.
3. Copie a pasta data inteira da origem para a pasta do bot no destino. Ela deve ficar diretamente na pasta do bot, sem criar data/data. Se runtime.json ou DATA_DIR indicarem outro local, use essa pasta de dados configurada.
4. Execute atalhos/instalacao/Instalar.cmd e depois atalhos/instalacao/Configurar.cmd. Recadastre token e Client Secret no Windows de destino. Se o conteúdo for da versão antiga em JSON, a configuração fará a migração para SQLite.
5. Confira as informações no painel antes de iniciar o bot. Preserve a cópia da origem até confirmar a recuperação.

Uma cópia antiga recupera o estado que estava salvo nela. Registros posteriores podem não ser recuperados. Apagar a pasta local não apaga automaticamente os canais, cargos e mensagens já criados no Discord.

## Versão 2.0.1 — Correções das funções de participação

As 17 funções e o painel administrativo da versão 2.0 foram mantidos. A pausa global ou individual agora preserva remoção dos próprios dados, saída de listas, retirada de compartilhamento e encerramentos autorizados. Esses pedidos continuam conferindo proprietário, equipe, acesso e cartão original. Votações pausadas encerram sem criar nova rodada de desempate.

## Orientações gerais

### Atalhos organizados por finalidade

Os arquivos `.cmd` ficam na pasta `atalhos`. Abra a pasta correspondente e execute com dois cliques:

| Pasta | Finalidade |
| --- | --- |
| `atalhos/instalacao` | Instalar dependências e configurar o cofre |
| `atalhos/painel` | Abrir o painel de administração |
| `atalhos/execucao` | Iniciar, parar, consultar estado e ativar/desativar início automático |
| `atalhos/diagnostico` | Investigar problemas do programa, do painel ou do segundo plano |
| `atalhos/backup` | Fazer backup e restaurar o banco |

Os atalhos localizam a raiz do bot automaticamente, inclusive em caminhos com espaços. Mantenha a estrutura das pastas ao copiar para outra máquina. `scripts` continua contendo os componentes internos. Ao atualizar uma instalação antiga, os `.cmd` antigos da raiz podem ser removidos depois de extrair a nova pasta `atalhos`; eles não contêm dados ou credenciais. Preserve `data`, `runtime.json` e as credenciais legadas enquanto necessárias à migração. O registro de início automático continua apontando para o mesmo componente interno em `scripts`.

### Atualizar a instalação que já funciona

Faça estes passos **no computador que hospeda o bot**, usando a mesma conta do Windows que o executará.

1. Execute `atalhos/execucao/Parar segundo plano.cmd`, feche o painel e encerre uma eventual instância aberta em terminal. Confira o status. Não mantenha duas cópias conectadas.
2. Guarde uma cópia privada da pasta antiga inteira, especialmente `data`, `runtime.json` (se existir) e o `.env` antigo. Essa cópia pode conter credenciais; não compartilhe.
3. Extraia o ZIP e copie os arquivos novos para a pasta da instalação. **Preserve a pasta data existente, o runtime.json e o .env legado**. O ZIP não inclui esses dados particulares. Se a pasta mudou, desative o início automático na pasta antiga antes de ativá-lo na nova.
4. Instale **Node.js 24 LTS ou superior** e reabra o terminal. Esta versão com SQLite não usa mais Node 22. O Node 24.22.1 é compatível. Para músicas do YouTube, mantenha Python 3.10 ou superior.
5. Execute `atalhos/instalacao/Instalar.cmd`. Ele instala as dependências, o FFmpeg e o yt-dlp, e faz um diagnóstico local.
6. Execute `atalhos/instalacao/Configurar.cmd`. Os JSON antigos são importados uma única vez. O token legado é transferido ao cofre e retirado do `.env` somente depois de a leitura criptografada funcionar. Pressione Enter no campo do token para manter o valor migrado. Confirme corretamente o Server Members Intent.
7. Configure o login do painel como descrito abaixo. Abra `atalhos/painel/Painel.cmd` e entre com uma conta Administrador da Taverna.
8. Para funcionar com o painel fechado, execute `atalhos/execucao/Ativar segundo plano.cmd`. Use a mesma conta do Windows do cofre. Aguarde a confirmação **online**, depois feche as janelas. O painel permite controlar essa instalação quando for aberto novamente.
9. Na central de comandos do Discord, defina a equipe com `/taverna equipe cargo:Guarda da Taverna`, depois use `/taverna preparar` e `/diagnostico`. Escolha um cargo real da sua equipe. Confira os destinos no painel e salve.

Em instalação nova, extraia para uma pasta gravável, por exemplo `C:\Bots\Taverneiro`, e siga a partir do passo 4. O pacote já contém os identificadores da Taverna e do Taverneiro existentes. Não crie outro aplicativo para substituir o atual sem adaptar essa identidade.

### Preparar a entrada no painel

No [Portal de Desenvolvedores do Discord](https://discord.com/developers/applications), abra a aplicação **Taverneiro**:

1. Em **OAuth2 → Redirects**, cadastre exatamente `http://127.0.0.1:8765/oauth/callback` e salve.
2. Copie o **Client Secret do OAuth2** e preencha-o somente no campo oculto de `atalhos/instalacao/Configurar.cmd`. Aplicativos confidenciais precisam desse segredo para concluir o login. Ele é diferente do token do bot. O fluxo também usa PKCE; um aplicativo público compatível pode trabalhar sem Client Secret.
3. Em **Bot**, confira o **Server Members Intent** para recepção, despedidas e membros. Não é necessário habilitar Message Content Intent para o XP implementado.
4. Abra `atalhos/painel/Painel.cmd` na hospedagem. O endereço é `http://127.0.0.1:8765`. Entre com Discord; sua senha é digitada somente no Discord.

O painel funciona **somente no próprio computador**. Para administrá-lo de longe, use o acesso remoto que você já utiliza à hospedagem. Ele não está publicado na internet nem aberto para a rede local.

A sessão dura até 20 minutos. O servidor verifica novamente Administrador em cada alteração e periodicamente durante as leituras. Remover esse poder ou sair da comunidade bloqueia novas ações. O formulário também recusa alterações feitas a partir de páginas externas e avisa se outro administrador salvou uma versão mais recente.

O painel tem configurações para XP, Steam, música, boas-vindas, despedidas, auditoria, proteção, módulos de participação, canais e equipe de atendimento. **Salvar e reiniciar** aplica os ajustes sem apagar os dados. Os campos de credenciais ficam vazios e nunca mostram valores salvos. `/painel` no Discord continua sendo o cartão de atalhos para membros; `atalhos/painel/Painel.cmd` é o painel de administração da hospedagem.

### Configurar as conexões dos streamers

Esta configuração é feita **uma única vez pelo responsável pelo bot**, no computador que o hospeda. As credenciais do aplicativo atendem a todos os streamers aprovados da respectiva plataforma. Os membros apenas usam `/streamer cadastrar` e aguardam a decisão da equipe; não precisam criar aplicativos nem fornecer senhas, chaves de API ou segredos.

No painel do Taverneiro, entre com uma conta Administrador ou do dono do servidor e abra **Streamers → Conexões protegidas**. Configure as plataformas que pretende usar seguindo os passos abaixo.

#### Twitch — Client ID e Client Secret

1. Entre no [console de desenvolvedores da Twitch](https://dev.twitch.tv/console/apps) com sua conta. Confirme o e-mail e habilite a autenticação em duas etapas se a Twitch solicitar.
2. Abra **Applications/Aplicativos → Register Your Application/Registrar aplicativo**.
3. Preencha o cadastro:

   | Campo | Preenchimento |
   | --- | --- |
   | Nome | `Taverneiro` ou outro nome disponível |
   | URLs de redirecionamento OAuth | `http://localhost:3000` |
   | Categoria | `Chat Bot` / `Bot de chat` |
   | Tipo de cliente | **Confidencial / Confidential** |

4. Confirme a verificação solicitada pela Twitch e clique em **Criar/Create**.
5. Na lista de aplicativos, abra **Gerenciar/Manage**. Copie o **Client ID** e clique em **Novo segredo/New Secret** para gerar o **Client Secret**.
6. No painel do Taverneiro, preencha **Twitch · Client ID** e **Twitch · Client Secret**.

A Twitch aceita `http://localhost:3000` para cadastro local. A conexão atual do Taverneiro usa credenciais do aplicativo diretamente; essa URL não será acessada pelo bot e não é necessário abrir um serviço nela. Consulte [Registrar aplicativo na Twitch](https://dev.twitch.tv/docs/authentication/register-app/) e [autenticação da Twitch](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/).

#### YouTube — API Key

1. Entre no [Google Cloud Console](https://console.cloud.google.com/) com sua conta Google.
2. Crie um projeto chamado **Taverneiro**, ou selecione um projeto existente destinado ao bot.
3. Abra **APIs e serviços → Biblioteca**.
4. Pesquise **YouTube Data API v3**, abra o resultado e clique em **Ativar**.
5. Vá a **APIs e serviços → Credenciais → Criar credenciais → Chave de API**.
6. Nas configurações da chave, em **Restrições de API**, selecione **Restringir chave → YouTube Data API v3** e salve.
7. Copie a chave para **YouTube · API Key**, no painel do Taverneiro.

O bot usa a chave para consultar canais, vídeos e transmissões públicas. Para esta função, basta a chave de API; não é necessário criar um cliente OAuth ou uma conta de serviço. As consultas partem da hospedagem: uma chave restrita a sites/referenciadores HTTP não serve para este bot. Se configurar restrição por IP, use o IP público de saída da hospedagem. Veja [Configuração inicial da YouTube Data API](https://developers.google.com/youtube/data/getting-started) e [credenciais para dados públicos](https://developers.google.com/youtube/data/guides/authentication).

#### Kick — Client ID e Client Secret

1. Entre na [Kick](https://kick.com/) com sua conta.
2. Habilite a **autenticação em duas etapas (2FA)** nas configurações da conta para liberar as ferramentas de desenvolvedor.
3. Abra **Configurações/Settings → Desenvolvedor/Developer**.
4. Clique em **Criar aplicativo/Create App** e preencha:

   | Campo | Preenchimento |
   | --- | --- |
   | Nome | `Taverneiro` |
   | Descrição | `Divulgação de transmissões da comunidade Taverna do Norte no Discord.` |
   | URL de redirecionamento, se obrigatória | `http://localhost/auth/callback` |
   | Webhooks, se houver essa opção | Deixe desativado; o Taverneiro consulta a API periodicamente |

5. Conclua o cadastro e copie o **Client ID** e o **Client Secret** do aplicativo.
6. No painel do Taverneiro, preencha **Kick · Client ID** e **Kick · Client Secret**.

A conexão usa credenciais do aplicativo para obter acesso aos dados públicos. A URL de redirecionamento do cadastro não participa desse fluxo. Consulte [Criar aplicativo na Kick](https://github.com/KickEngineering/KickDevDocs/blob/main/getting-started/kick-apps-setup.md) e [autenticação e uso de localhost na Kick](https://github.com/KickEngineering/KickDevDocs/blob/main/getting-started/generating-tokens-oauth2-flow.md).

#### Salvar e conferir no Taverneiro

1. Confira os campos preenchidos em **Streamers → Conexões protegidas** e clique em **Salvar conexões e reiniciar**.
2. Aguarde o bot voltar a ficar online. Os campos privados ficam vazios após salvar; isso é normal e não significa que a conexão foi apagada. Deixá-los vazios mantém as credenciais salvas.
3. Volte a **Cadastros e aprovação** no painel ou ao aviso em `📋・aprovacoes-de-streamers` e analise o pedido pendente. A aprovação confere a conexão e a existência do canal na plataforma; confira a propriedade do canal antes de aprovar.

Se aparecer **“Configure a conexão twitch no painel antes de aprovar este canal”**, confira se preencheu os dois campos da Twitch e salvou na hospedagem que executa o bot. Para Kick, confira também os dois campos; para YouTube, a API Key. A indicação de conexão configurada significa que as credenciais foram cadastradas; o teste de acesso à plataforma acontece na aprovação/consulta.

Cole chaves e segredos **somente nos campos privados do painel**. Não envie pelo Discord/chat nem inclua em capturas de tela. O Taverneiro guarda essas credenciais no cofre criptografado do Windows, dentro do SQLite. Ao mudar de computador ou usuário do Windows, cadastre-as novamente no destino.

### Permissões do Taverneiro no Discord

O bot não precisa de Administrador. Conceda somente as permissões das funções usadas:

| Finalidade | Permissões necessárias |
| --- | --- |
| Cartões e mensagens | Ver canal, Enviar mensagens, Inserir links, Ver histórico |
| Imagens de XP | Anexar arquivos; Fixar mensagens para fixar o quadro |
| Títulos e botões de cargos | Gerenciar cargos; cargo do Taverneiro acima dos títulos que concede |
| Música | Conectar e Falar na Mesa do Bardo |
| Auditoria administrativa | Ver registro de auditoria; publicar no canal privado |
| Preparação dos canais e atendimentos | Gerenciar canais |
| Mesas temporárias | Ver canais, Conectar, Gerenciar canais, Gerenciar cargos/permissões e Mover membros |
| Agenda nativa opcional | Criar eventos |
| Moderação | Gerenciar mensagens, Moderar membros, Expulsar/Banir conforme as ações desejadas |

Membros precisam de Usar comandos de aplicativos na central. Os comandos permanecem restritos a ela. Somente botões de participação vinculados ao cartão original funcionam nos demais destinos. Os controles de música continuam na central e exigem a mesma sala de voz.

Os títulos de XP não dão poderes administrativos. O bot confere permissões e hierarquia antes de conceder cargos ou moderar. A auditoria continua sem registrar entrada, saída e transferência de canais de voz.

### SQLite, credenciais e backups

O arquivo principal é `data/taverna.sqlite`, salvo na pasta de dados escolhida em `runtime.json`. Ele guarda XP, títulos e preferências, histórico operacional, jogos acompanhados, atividades, inscrições, votos, perfis, conquistas, aniversários, recados, alertas, playlists e credenciais cifradas. Os arquivos `-wal` e `-shm` pertencem ao funcionamento do SQLite: não os apague durante o uso.

Os JSON anteriores ficam preservados, com uma cópia em `data/antes-do-sqlite`. Depois da migração, eles são históricos: editar esses arquivos não altera o banco. Use o painel e os comandos. `config.json` fornece valores iniciais; o SQLite preserva as preferências já existentes.

No Windows, o cofre usa **DPAPI CurrentUser**. Só o mesmo usuário no Windows de origem consegue abrir a credencial normalmente. O token não é salvo em um novo `.env`, em argumentos de processo ou devolvido pela interface. Os outros dados do banco não são todos criptografados; a pasta de dados tem acesso restrito ao usuário configurado. Proteja os backups como dados privados da comunidade.

O bot verifica a necessidade de backup ao iniciar e a cada hora, mantendo uma cópia diária e até **14 cópias locais**. Ajustes pelo painel e a configuração do cofre também criam cópias. Para uma cópia imediata, use **Criar backup agora** no painel ou `atalhos/backup/Backup do banco.cmd`.

Para restaurar, pare o segundo plano, feche o painel e execute `atalhos/backup/Restaurar backup.cmd`, escolhendo um `.sqlite` gerado pelo bot. A ferramenta verifica o arquivo e preserva a versão anterior em `data/backups/antes-da-restauracao-...`. Ela recusa a restauração enquanto bot, painel ou supervisor estiverem ativos.

Copie regularmente os backups verificados para outro disco ou outra hospedagem. Backups no mesmo disco não protegem contra falha física. Quedas, falhas de disco e problemas externos ainda podem causar perda; SQLite e backups reduzem o risco, sem garantir perda zero.

### Mudar para outro computador

1. Pare o bot na origem e gere um backup verificado. Leve o pacote novo e esse backup, ou a pasta de dados inteira com o programa completamente parado.
2. Instale as dependências na nova hospedagem. Restaure o backup com a ferramenta, ou coloque a pasta de dados preservada no mesmo caminho relativo. Se usava caminho absoluto em `runtime.json`, ajuste esse caminho antes de iniciar.
3. Execute `atalhos/instalacao/Configurar.cmd` na nova máquina e **cadastre novamente token e Client Secret**, pois a proteção DPAPI da origem não é portátil. Use a conta do Windows que executará o segundo plano.
4. Confira login e permissões, ative o segundo plano na nova pasta e confirme que a origem ficou parada.

XP, conquistas, listas e configurações acompanham o banco. Não é necessário exportar comandos nem recriar os títulos de XP.

### Segundo plano e solução de problemas

- `atalhos/execucao/Ativar segundo plano.cmd`: configura início ao entrar no Windows e inicia sem janelas permanentes.
- `atalhos/execucao/Iniciar em segundo plano.cmd` / `atalhos/execucao/Parar segundo plano.cmd`: controla a execução.
- `atalhos/execucao/Status segundo plano.cmd`: mostra conexão, início automático e caminho do log.
- `atalhos/diagnostico/Diagnosticar segundo plano.cmd`: investiga falhas do Windows e do supervisor.
- `atalhos/execucao/Desativar inicio automatico.cmd`: para e remove o início automático, preservando os dados.
- `atalhos/diagnostico/Diagnostico.cmd`: testa dependências sem conectar o bot ao Discord.

O início automático ocorre **no login da conta do Windows**; não é um serviço que inicia antes do login. Mantenha o computador ligado, com internet e sem suspensão. O supervisor tenta recuperar o programa após falhas; isso não corrige credencial inválida ou permissão ausente no Discord.

Se scripts estiverem desabilitados, use os arquivos `.cmd` do pacote: eles aplicam Bypass somente à execução necessária, sem mudar a política permanente do Windows. Para reparar o acesso à pasta de dados sem trocar credenciais, execute na pasta do bot: `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Configurar.ps1 -RepararPermissoes`.

Se o cofre não abrir, confirme a mesma conta/máquina ou recadastre as credenciais na hospedagem. Se o login falhar, confira a URL de retorno, o Client Secret e Administrador na Taverna. Se o bot já estiver em outra janela, encerre aquela instância antes de salvar pelo painel. Não compartilhe token, `.env` antigo, banco ou backups no chat.

O áudio depende das fontes: vídeos removidos, privados ou bloqueados podem falhar; anexos do Discord podem expirar. Alertas Steam usam preços em reais disponíveis na consulta, não reservam ofertas. O agendamento depende de o programa estar online.

### Conteúdo deste pacote

Este é o pacote essencial para Windows. Inclui o programa, painel, imagens/fontes e suas licenças, configuração inicial, instalador, segundo plano, diagnóstico, backup e restauração. Veja `GUIA-DE-FUNCOES.md` para comandos e canais. Dependências são instaladas por `atalhos/instalacao/Instalar.cmd`. A pasta de dados é criada automaticamente; preserve a existente ao atualizar.

Em uma instalação já preparada, mantenha `node_modules` e `.venv`: são dependências do programa e da música. Preserve também `data`, `runtime.json` e o `.env` legado enquanto a migração para o cofre não estiver concluída. Esses arquivos particulares não são incluídos no ZIP de distribuição.