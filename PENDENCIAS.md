# Pendências do Taverneiro — Discloud

## Reduzir a necessidade de importar cookies do YouTube novamente

- **Situação:** pendente, registrada em 11/12/2026. Implementar somente após nova solicitação.
- **Objetivo:** diminuir o trabalho manual de configurar o acesso ao YouTube, mantendo yt-dlp, a hospedagem na Discloud e a reprodução direta no canal de voz pelos comandos `/musica tocar` e `/playlist tocar`.
- **Diagnóstico atual:** os cookies ficam criptografados no cofre. Cada operação cria um arquivo temporário para o extrator e o remove ao terminar. Possíveis alterações nesse arquivo não são salvas novamente no cofre. Isso é uma oportunidade de melhoria; não comprova a causa de uma sessão ser recusada.

### Trabalho previsto

1. Avaliar a persistência de alterações válidas nos cookies após o encerramento normal e validado do extrator, antes de remover o arquivo temporário. Manter os limites, a validação dos domínios permitidos do YouTube e o armazenamento criptografado.
2. Proteger operações simultâneas: um processo antigo não poderá sobrescrever uma sessão importada mais recentemente, restaurar uma sessão removida ou substituir alterações mais novas. Definir um controle de versão ou equivalente.
3. Preservar a sessão existente quando o arquivo recebido estiver inválido, incompleto, expirado ou contiver domínios não permitidos. Manter permissões restritas e a limpeza dos arquivos temporários, inclusive nas falhas.
4. Diferenciar erros temporários de rede e de extração de uma recusa de autenticação, evitando tentativas excessivas e pedidos desnecessários de novos cookies.
5. Validar com cookies sintéticos e extrator simulado: persistência de alterações válidas, concorrência, substituição e remoção manual da sessão, falhas e limpeza. Não usar credenciais reais nem conectar outra instância do bot para testes.

### Critérios de conclusão

- Os testes demonstram persistência segura e proteção contra sobrescritas por operações antigas.
- Cookies não aparecem em logs, respostas do navegador, Git ou pacotes de atualização.
- A configuração existente continua preservada nas atualizações normais.
- O benefício é avaliado antes de afirmar que haverá menos importações manuais. Salvar alterações não garante renovação da autenticação nem recupera uma sessão revogada pelo Google.

Esta pendência não inclui Lavalink, outro serviço de áudio ou mudanças na hospedagem. Nenhuma alteração no funcionamento do bot foi feita ao registrar a atividade.
