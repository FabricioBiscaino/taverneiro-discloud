# Taverneiro Discloud

Distribuição Linux do bot da **Taverna do Norte**, com painel HTTPS e login Discord para administradores. Mantém os comandos de XP, quiz, música, eventos, atendimento, promoções Steam/Epic e divulgação de streamers.

**Versão: 3.5.1** · Node.js 24 · Docker · SQLite em volume persistente.

Este repositório tem seu próprio histórico de publicações e [Releases](https://github.com/FabricioBiscaino/taverneiro-discloud/releases). A versão original permanece em [FabricioBiscaino/taverneiro](https://github.com/FabricioBiscaino/taverneiro).

## Instalação e migração

Consulte [DISCLOUD.md](DISCLOUD.md) para preparar o pacote, importar o backup consistente, configurar as credenciais privadas e concluir a troca da instalação atual. A primeira implantação aguarda os dados antes de conectar o bot.

```powershell
npm.cmd ci
npm.cmd run test:discloud
npm.cmd run package:discloud
```

O pacote é gerado em `work/taverneiro-discloud-v3.5.1.zip`. Banco, backups, configurações privadas e credenciais ficam fora do Git e do pacote público.

## Atualizações pelo painel

Em **Atualizações**, a fonte desta distribuição é `FabricioBiscaino/taverneiro-discloud`. Na primeira abertura, uma fonte vazia ou vinculada ao repositório original é migrada para este endereço, preservando o histórico e as preferências de consulta. Outras fontes personalizadas permanecem configuradas.

As consultas automáticas avisam sobre versões disponíveis. O administrador prepara, revisa e confirma a instalação pelo painel. Cada Release estável deve ter tag `vX.Y.Z` e o pacote `taverneiro-discloud-vX.Y.Z.zip`, com manifesto e digest SHA-256. O procedimento de publicação está em [DISCLOUD.md](DISCLOUD.md).

O desenvolvimento usa PRs para a branch `principal` deste repositório. Publicar código no GitHub e instalar uma versão na hospedagem são etapas separadas.

## Funções

Consulte o [guia de funções](GUIA-DE-FUNCOES.md). Aventuras Esquecidas mantém indicações de jogos, votação com prazo e organização de partidas; sua ativação depende das configurações da comunidade.
