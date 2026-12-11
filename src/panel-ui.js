/**
 * Estilo visual e navegação dos menus do painel.
 * Pode ajustar cores, espaçamento e tipografia; não altere autenticação neste arquivo.
 * Consulte MANUTENCAO.md para localizar configurações e pontos de segurança.
 */
export const PANEL_STYLE = `
:root {
  color-scheme: dark;
  --bg: #101319;
  --panel: #181d26;
  --line: #303846;
  --text: #eef0f4;
  --muted: #a1aaba;
  --gold: #e0b273;
}
.rows-control{grid-column:1/-1}.custom-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;padding:18px;margin:12px 0;border:1px solid var(--line);border-radius:12px}.custom-row label{display:flex;flex-direction:column;gap:8px}.custom-row button{align-self:end}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font:
    15px/1.6 system-ui,
    -apple-system,
    Segoe UI,
    sans-serif;
}
a {
  color: var(--gold);
}
button,
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--gold);
  color: #201a13;
  font: 600 14px/1.4 system-ui;
  padding: 12px 18px;
  text-decoration: none;
  cursor: pointer;
  transition: background 0.15s;
}
button:hover,
.button:hover {
  background: #efc78f;
}
button.secondary {
  background: #262f3c;
  color: var(--text);
  border-color: #424d5d;
}
button:disabled {
  opacity: 0.5;
  cursor: wait;
}
button:focus-visible,
a:focus-visible,
input:focus-visible,
select:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 3px;
}
.sidebar {
  position: fixed;
  inset: 0 auto 0 0;
  width: 258px;
  background: #141820;
  border-right: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  padding: 26px 16px 14px;
}
.sidebar-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 10px 22px;
  text-decoration: none;
  color: var(--text);
  font-size: 14px;
  font-weight: 750;
  letter-spacing: 0.08em;
}
.sidebar-brand img {
  height: 44px;
  width: 44px;
  border-radius: 12px;
}
.sidebar-brand .muted {
  display: block;
  font-weight: 400;
  font-size: 11px;
  letter-spacing: 0.02em;
}
.nav-label,
.eyebrow {
  font-size: 10px;
  letter-spacing: 0.14em;
  font-weight: 700;
  color: var(--gold);
}
.nav-label {
  padding: 12px 14px;
}
nav {
  overflow: auto;
  min-height: 0;
  scrollbar-width: thin;
  scrollbar-color: #414958 transparent;
  flex: 1;
}
nav a {
  display: block;
  padding: 9px 12px;
  border-radius: 7px;
  margin: 2px 0;
  color: #b7bfcd;
  font-size: 13px;
  text-decoration: none;
}
nav a:hover {
  color: #fff;
  background: #222a36;
}
nav a[aria-current='page'] {
  color: #f1c78e;
  background: #3c3024;
  box-shadow: inset 2px 0 var(--gold);
}
.sidebar-version {
  font-size: 11px;
  color: var(--muted);
  padding: 14px 12px 0;
  border-top: 1px solid var(--line);
}
.workspace {
  margin-left: 258px;
  padding: 0 42px 130px;
  max-width: 1600px;
}
header {
  min-height: 128px;
  display: flex;
  align-items: center;
  gap: 16px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 28px;
}
header img {
  width: 58px;
  height: 58px;
  border: 1px solid #8b704b;
  border-radius: 15px;
}
.brand {
  font-size: 10px;
  letter-spacing: 0.17em;
  color: var(--gold);
}
h1 {
  font-size: 25px;
  letter-spacing: -0.025em;
  margin: 3px 0;
  line-height: 1.3;
}
header .muted {
  font-size: 12px;
}
small,
.muted {
  color: var(--muted);
}
.version {
  font-size: 11px;
}
.header-actions {
  margin-left: auto;
  text-align: right;
  font-size: 12px;
}
.header-actions button {
  margin-top: 8px;
  padding: 7px 14px;
}
.page-heading {
  margin: 32px 0 24px;
  max-width: 920px;
}
.page-heading h2 {
  font-size: 30px;
  letter-spacing: -0.025em;
  margin: 4px 0 9px;
  line-height: 1.3;
}
.page-heading p {
  color: var(--muted);
  margin: 0;
}
.card {
  border: 1px solid var(--line);
  border-radius: 13px;
  background: var(--panel);
  padding: 26px;
  margin: 18px 0;
}
.card h3 {
  font-size: 18px;
  font-weight: 650;
  margin: 3px 0 10px;
}
.card p {
  color: #b5becb;
}
.card .note {
  color: #bfc6d1;
  font-size: 13px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}
.overview-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}
.overview-grid .card {
  margin-top: 0;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  color: #dbe0e8;
  min-width: 0;
}
.field small {
  font-size: 11px;
}
.check {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 12px 0;
  min-height: 56px;
  border-bottom: 1px solid #2b3340;
}
.check span {
  flex: 1;
}
input,
select {
  width: 100%;
  background: #10151d;
  color: #edf0f6;
  border: 1px solid #414c5e;
  padding: 11px 12px;
  border-radius: 7px;
  font: 14px system-ui;
}
select[multiple] {
  min-height: 172px;
  padding: 8px;
}
select[multiple] option {
  padding: 5px;
  border-radius: 4px;
}
input[type='checkbox'] {
  width: 19px;
  height: 19px;
  flex-shrink: 0;
  accent-color: var(--gold);
}
input[type='password'] {
  font-family: system-ui;
}
.actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.actions h3 {
  margin-right: auto;
}
.status {
  font-size: 12px;
  border: 1px solid #576344;
  padding: 5px 12px;
  border-radius: 30px;
  color: #c6daa6;
  background: #293222;
}
#feedback {
  white-space: pre-wrap;
  color: #d8deea;
  line-height: 1.7;
}
.note {
  border-left: 2px solid #a77c45;
  padding-left: 14px;
  margin-top: 24px;
}
hr {
  border: 0;
  border-top: 1px solid var(--line);
  margin: 28px 0;
}
.sticky {
  position: fixed;
  bottom: 0;
  left: 258px;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 24px;
  padding: 18px 42px;
  background: #151a22f5;
  border-top: 1px solid var(--line);
  backdrop-filter: blur(12px);
  z-index: 10;
}
.sticky span {
  font-size: 12px;
  color: var(--muted);
}
.toast {
  position: fixed;
  bottom: 94px;
  right: 30px;
  max-width: min(620px, 90vw);
  background: #293343;
  border: 1px solid #71839d;
  box-shadow: 0 10px 50px #0008;
  padding: 16px 20px;
  border-radius: 10px;
  z-index: 20;
  white-space: pre-wrap;
}
.login {
  max-width: 720px;
  margin: 7vh auto;
  padding: 0 26px;
}
.login header {
  margin-bottom: 26px;
}
.login .card {
  padding: 34px;
}
.login h2 {
  font-size: 24px;
  margin-top: 0;
}
.login p {
  font-size: 14px;
}
.error {
  color: #f5a5a5 !important;
}
[hidden] {
  display: none !important;
}
@media (min-width: 1500px) {
  .workspace {
    padding-left: 60px;
    padding-right: 60px;
  }
}
@media (max-width: 1050px) {
  .sidebar {
    width: 222px;
  }
  .workspace {
    margin-left: 222px;
    padding: 0 25px 125px;
  }
  .sticky {
    left: 222px;
    padding: 16px 25px;
  }
  .grid {
    gap: 18px;
  }
  header img {
    display: none;
  }
  h1 {
    font-size: 22px;
  }
}
@media (max-width: 760px) {
  .sidebar {
    position: relative;
    width: auto;
    max-height: 235px;
    padding: 12px;
  }
  .sidebar-brand {
    padding: 0 8px 10px;
  }
  .sidebar-brand img {
    height: 34px;
    width: 34px;
  }
  .nav-label,
  .sidebar-version {
    display: none;
  }
  nav {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
    overflow: auto;
  }
  nav a {
    white-space: nowrap;
    padding: 6px 9px;
    font-size: 12px;
  }
  .workspace {
    margin-left: 0;
    padding: 0 18px 130px;
  }
  header {
    min-height: 130px;
    gap: 8px;
  }
  .header-actions {
    max-width: 130px;
  }
  .header-actions small {
    font-size: 10px;
  }
  .page-heading h2 {
    font-size: 25px;
  }
  .grid,
  .overview-grid {
    grid-template-columns: 1fr;
  }
  .sticky {
    left: 0;
    padding: 14px 18px;
    gap: 12px;
  }
  .sticky span {
    display: none;
  }
  .sticky button {
    width: 100%;
  }
  .card {
    padding: 20px;
  }
  .toast {
    right: 18px;
    bottom: 88px;
  }
  .login {
    margin: 3vh auto;
  }
  .login header img {
    display: block;
  }
}
`;

export const navigationScript = `
const panes = [...document.querySelectorAll('[data-pane]')];
const links = [...document.querySelectorAll('[data-nav]')];
function navigate() {
  const requested = location.hash.slice(1) || 'estado';
  const key = panes.some((p) => p.dataset.pane === requested) ? requested : 'estado';
  panes.forEach((p) => (p.hidden = p.dataset.pane !== key));
  links.forEach((a) => {
    if (a.dataset.nav === key) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const currentLink = links.find(a => a.dataset.nav === key);
  const section = currentLink?.closest('.nav-section');
  if (section) section.open = true;
  const title = panes.find(p => p.dataset.pane === key)?.querySelector('.page-heading h2');
  const locationLabel = document.querySelector('#portal-location');
  if (locationLabel) locationLabel.textContent = key === 'estado' ? 'Visão geral' : (title?.textContent ?? 'Configurações');
  document.querySelector('.sticky').hidden = ['estado', 'cofre', 'servidor','mensagens','historico','backups','diagnostico','atualizacoes'].includes(key);
  window.scrollTo({ top: 0, behavior: 'instant' });
}
window.addEventListener('hashchange', navigate);
navigate();
let toastTimer;
new MutationObserver(() => {
  const toast = document.querySelector('#toast');
  const message = document.querySelector('#feedback').textContent;
  toast.textContent = message.length>160 ? message.slice(0,157)+'…' : message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), 12000);
}).observe(document.querySelector('#feedback'), {
  childList: true,
  characterData: true,
  subtree: true,
});
document.querySelector('#settings').addEventListener('input', () => {
  document.querySelector('#save-hint').textContent = 'Você tem alterações para salvar.';
});
`;
