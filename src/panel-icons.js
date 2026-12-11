/** Ícones locais de navegação: geometria fixa, sem fontes, scripts ou recursos externos. */
const paths = Object.freeze({
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  updates: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 6.2A8 8 0 0 1 20 12M4 12a8 8 0 0 0 13.9 5.8"/>',
  appearance: '<path d="m14 4 6 6-8 8-6-6 8-8ZM6 12l-2 7 7-2M16 2l6 6M3 21h18"/>',
  server: '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6"/>',
  settings: '<path d="M4 6h6M14 6h6M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="12" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  commands: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 7h.01M17 7h.01M12 12h.01M7 17h.01M17 17h.01"/>',
  trophy: '<path d="M8 3h8v6a4 4 0 0 1-8 0V3ZM8 5H4v3a4 4 0 0 0 4 4M16 5h4v3a4 4 0 0 1-4 4M12 13v5M8 21v-3h8v3H8Z"/>',
  shuffle: '<path d="M3 6h3c4 0 8 12 12 12h3M18 15l3 3-3 3M3 18h3c1.5 0 3-1.7 4.5-4M13.5 10C15 7.7 16.5 6 18 6h3M18 3l3 3-3 3"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .6-1.5 1.2-1.5 2M12 17h.01"/>',
  award: '<circle cx="12" cy="8" r="5"/><path d="m8 12-2 9 6-3 6 3-2-9"/>',
  mentor: '<path d="m2 8 10-5 10 5-10 5L2 8ZM6 10v6c3 3 9 3 12 0v-6M22 8v8"/>',
  birthday: '<rect x="4" y="12" width="16" height="9" rx="2"/><path d="M4 16c2 2 3-2 5 0s3-2 5 0 4-2 6 0M8 12V8M12 12V8M16 12V8M8 4v1M12 3v2M16 4v1"/>',
  message: '<path d="M20 15a3 3 0 0 1-3 3H9l-5 3V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v9ZM8 8h8M8 12h5"/>',
  highlight: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3L7.5 14 3 9.6l6.2-.9L12 3Z"/>',
  group: '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6M18 13a5 5 0 0 1 3 5v3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 11h18M7 15h3M14 15h3M7 18h3"/>',
  support: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M20 17v1a3 3 0 0 1-3 3h-3"/><rect x="3" y="12" width="4" height="7" rx="2"/><rect x="17" y="12" width="4" height="7" rx="2"/>',
  profile: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M5 17a4 4 0 0 1 8 0M15 9h3M15 13h3"/>',
  tag: '<path d="M3 4v7l10 10 8-8L11 3H4a1 1 0 0 0-1 1Z"/><circle cx="7.5" cy="7.5" r="1"/>',
  playlist: '<path d="M3 5h11M3 10h11M3 15h6M17 17V6l4 1v4l-4-1"/><ellipse cx="14.5" cy="18" rx="2.5" ry="2"/>',
  vote: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m6 10 2 2 4-4M14 9h4M14 13h4M6 16h12"/>',
  book: '<path d="M12 5v16M12 5C9 2 5 3 3 4v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-2-1-6-2-9 1Z"/>',
  ranking: '<path d="M4 21V11h4v10M10 21V4h4v17M16 21v-7h4v7M2 21h20"/>',
  promotions: '<path d="M4 7h16l1 14H3L4 7ZM8 7V6a4 4 0 0 1 8 0v1M8 11h.01M16 11h.01"/>',
  music: '<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="16" rx="3" ry="2.5"/>',
  welcome: '<path d="M13 3h7v18h-7M3 12h12M10 7l5 5-5 5"/>',
  farewell: '<path d="M11 3H4v18h7M9 12h12M16 7l5 5-5 5"/>',
  audit: '<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><path d="M9 10h6M9 14h6M9 18h3"/>',
  shield: '<path d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  voice: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3M8 22h8"/>',
  broadcast: '<circle cx="12" cy="12" r="2"/><path d="M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M12 14v7"/>',
  diagnostic: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  history: '<path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6M12 7v5l3 2"/>',
  backup: '<path d="m4 4-2 12v4h20v-4L20 4H4ZM2 16h20M7 20h.01M17 20h.01M12 7v6M9 10l3 3 3-3"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
});
const groups = Object.freeze({
  'Geral':'settings','Comandos e funções':'commands','🎲 Dados do Destino':'dice',
  '🏆 Campeonatos':'trophy','🔀 Sorteador de Equipes':'shuffle','🧩 Desafio do Bardo':'quiz',
  '📜 Livro de Conquistas':'award','🤝 Mentores':'mentor','🎂 Aniversários':'birthday',
  '💬 Recados':'message','🌟 Destaques da Semana':'highlight','⚔️ Formar Grupo':'group',
  '📅 Agenda da Taverna':'calendar','🛎️ Chamar a Guarda':'support','🎮 Perfil do Aventureiro':'profile',
  '🏷️ Alertas de Preço':'tag','🎶 Playlists':'playlist','🗳️ Próxima Partida':'vote',
  '📜 Aventuras Esquecidas':'book','✨ XP e Ranking':'ranking','🏷️ Promoções Steam e Epic':'promotions',
  '🎶 Música':'music','👋 Boas-vindas':'welcome','🚪 Despedidas':'farewell','🧾 Auditoria':'audit',
  '🛡️ Proteção':'shield','🍻 Mesas temporárias':'voice','📡 Streamers':'broadcast',
});
export function panelIcon(name) {
  const key = Object.hasOwn(paths,name) ? name : 'settings';
  return `<svg class="portal-icon" data-icon="${key}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[key]}</svg>`;
}
export const navIcon = name => `<span class="nav-symbol" aria-hidden="true">${panelIcon(name)}</span>`;
export const groupIcon = group => navIcon(Object.hasOwn(groups,group) ? groups[group] : 'settings');
