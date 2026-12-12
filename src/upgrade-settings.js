/** Preferências da versão 3.0.0. Padrões são aditivos; configuração existente sempre prevalece. */
export const QUIZ_CATEGORIES = {
  geral: 'Conhecimentos gerais',
  rpg: 'RPG',
  sobrevivencia: 'Sobrevivência',
  estrategia: 'Estratégia',
  classicos: 'Clássicos',
};
export const UPGRADE_DEFAULTS = {
  grupos: {
    salas: true,
    salaAntecedenciaMinutos: 30,
    salaEsperaAutomatica: true,
    confirmarParticipacao: true,
    categoriaId: '',
    canalEquipeId: '',
    antesSegundos: 3600,
    duranteSegundos: 300,
    reconfirmarSegundos: 3600,
    canalDivulgacaoId: '',
    canaisDivulgacao: [],
    divulgarAntecedenciaMinutos: 120,
    divulgarAntesIntervaloMinutos: 60,
    divulgarDuranteIntervaloMinutos: 30,
    divulgarAteMinutos: 60,
    mencao: 'nenhuma',
    cargoVagas: '',
    divulgarIntervaloMinutos: 30,
    salaEsperaId: '',
  },
  mentor: { primeiroLembrete: 60, segundoLembrete: 15 },
  quiz: { categorias: [], explicacoes: true, estatisticas: true },
  musica: { votacaoPular: true, percentual: 50, minimo: 2, expiraSegundos: 60 },
  campeonatos: { prazoHoras: 24, lembreteMinutos: 60 },
  agenda: { antecedenciaDias: 7 },
  xp: { bonusEvento: 100, maximoEvento: 300, limiteDiario: 500, metas: true },
  conquistas: { modelos: [] },
  mesas: {
    modelos: [
      { id: 'esquadrao', nome: '🎯 Esquadrão de {membro}', vagas: 4 },
      { id: 'rpg', nome: '🎲 RPG de {membro}', vagas: 6 },
    ],
  },
  atendimento: {
    avaliacoes: true,
    formularios: true,
    categorias: [
      { id: 'duvida', nome: 'Dúvida', perguntas: 'Qual é a sua dúvida?\nO que você já tentou?' },
      {
        id: 'denuncia',
        nome: 'Denúncia',
        perguntas: 'O que aconteceu?\nQuem esteve envolvido?\nLinks ou referências das evidências',
      },
      {
        id: 'tecnico',
        nome: 'Problema técnico',
        perguntas: 'Qual problema ocorreu?\nQual mensagem de erro aparece?\nO que você já tentou?',
      },
      {
        id: 'recurso',
        nome: 'Recurso de punição',
        perguntas: 'Qual punição deseja revisar?\nPor que solicita uma revisão?',
      },
    ],
  },
  promocoes: {
    intervaloAvisosMinutos: 30,
    steam_gratis: '',
    steam_descontos: '',
    epic_gratis: '',
    epic_descontos: '',
  },
};
export function migrateUpgrades(config) {
  const old = (config.melhorias ??= {});
  if (old.grupos && old.grupos.canaisDivulgacao === undefined)
    old.grupos.canaisDivulgacao = old.grupos.canalDivulgacaoId ? [old.grupos.canalDivulgacaoId] : [];
  for (const [key, value] of Object.entries(UPGRADE_DEFAULTS))
    config.melhorias[key] = { ...structuredClone(value), ...old[key] };
}
export function groupAdvertisementChannels(config) {
  const ids = config.canaisDivulgacao ?? (config.canalDivulgacaoId ? [config.canalDivulgacaoId] : []);
  return Array.isArray(ids) ? [...new Set(ids.filter(id => typeof id === 'string' && /^\d{17,20}$/.test(id)))].slice(0, 50) : [];
}
export const newUpgradeData = () => ({
  acoes: {},
  formularios: {},
  entregas: {},
  series: {},
  avaliacoes: {},
});
export function validateRows(path, value) {
  if (!Array.isArray(value) || value.length > 30) throw Error('Cadastre até 30 itens.');
  const ids = new Set();
  return value.map((row) => {
    if (
      !row ||
      typeof row !== 'object' ||
      Array.isArray(row) ||
      !/^[a-z][a-z0-9_]{1,29}$/.test(row.id) ||
      ['constructor', 'prototype', '__proto__'].includes(row.id) ||
      ids.has(row.id)
    )
      throw Error('Use identificadores únicos, com letras minúsculas, números e sublinhado.');
    ids.add(row.id);
    if (typeof row.nome !== 'string' || !row.nome.trim() || row.nome.length > 70)
      throw Error('Informe um nome de até 70 caracteres.');
    if (path === 'melhorias.atendimento.categorias') {
      if (value.length > 10 || typeof row.perguntas !== 'string')
        throw Error('Cadastre até 10 categorias com perguntas.');
      const labels = row.perguntas
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!labels.length || labels.length > 3 || labels.some((s) => s.length > 45))
        throw Error(
          'Cada categoria deve ter de 1 a 3 perguntas, uma por linha, com até 45 caracteres.',
        );
      return { id: row.id, nome: row.nome.trim(), perguntas: labels.join('\n') };
    }
    if (path === 'melhorias.mesas.modelos') {
      if (!Number.isInteger(row.vagas) || row.vagas < 0 || row.vagas > 99)
        throw Error('Vagas: de zero a 99.');
      return { id: row.id, nome: row.nome.trim(), vagas: row.vagas };
    }
    if (path === 'melhorias.conquistas.modelos') {
      if (
        typeof row.descricao !== 'string' ||
        row.descricao.length > 300 ||
        typeof row.emoji !== 'string' ||
        row.emoji.length > 40 ||
        ![
          'manual',
          'grupo',
          'presenca',
          'quiz',
          'campeonato',
          'mentor',
          'destaque',
          'evento',
        ].includes(row.criterio)
      )
        throw Error('Confira descrição, símbolo e critério da conquista.');
      return {
        id: row.id,
        nome: row.nome.trim(),
        descricao: row.descricao,
        emoji: row.emoji,
        criterio: row.criterio,
      };
    }
    throw Error('Lista não autorizada.');
  });
}
