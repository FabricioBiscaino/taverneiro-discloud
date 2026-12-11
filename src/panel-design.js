/** Paleta 60/30/10 e hierarquia visual do portal. */
export const PORTAL_STYLE = `
:root {
  color-scheme: dark;
  /* 60% Grafite de Pista, 30% Branco Largada, 10% Turquesa Cronômetro. */
  --graphite: #20262d;
  --white: #f9fbfc;
  --accent: #31d3cf;
  --bg: var(--graphite);
  --panel: var(--white);
  --surface: #2c343d;
  --line: #46535f;
  --text: #f5f8fa;
  --muted: #bbc8d1;
  --gold: var(--accent);
  --success: #7be3d1;
  --danger: #ffb0aa;
  --control-bg: #1a2229;
  --control-line: #647783;
  --border-hover: #99b4bf;
  --placeholder: #a8b9c3;
  --secondary-bg: #34434d;
  --secondary-hover: #415662;
  --status-bg: #173f43;
  --focus: var(--accent);
}
.card,.state-summary>div,dialog,.search-results {
  color-scheme: light;
  --text: #22313d;
  --muted: #516571;
  --surface: #eef3f6;
  --line: #d2dce3;
  --gold: #087980;
  --success: #096b63;
  --danger: #b72f2a;
  --control-bg: #fff;
  --control-line: #aabec8;
  --border-hover: #6b949f;
  --placeholder: #667e8c;
  --secondary-bg: #edf3f6;
  --secondary-hover: #deebef;
  --status-bg: #e2f6f3;
  --focus: #087980;
  color: var(--text);
}
body{background:var(--bg);line-height:1.55}
button,.button{border-radius:10px;min-height:42px;font-weight:650;color:#103437;background:var(--accent);box-shadow:none;transition:background .15s,border-color .15s}
button:hover,.button:hover{background:#74ebe7}
button.secondary,.button.secondary{background:var(--secondary-bg);border-color:var(--control-line);color:var(--text)}
button.secondary:hover,.button.secondary:hover{background:var(--secondary-hover);border-color:var(--border-hover)}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--focus);outline-offset:4px}
.sidebar{width:270px;padding:28px 16px 16px;background:#242b32;z-index:25;border-color:#414d57}
.sidebar-brand{letter-spacing:.04em;padding:0 10px 20px;font-size:15px}
.sidebar-brand img{border:1px solid var(--line);box-shadow:0 5px 18px #0002}
.search-panel{padding:4px 8px 20px}
.search-panel label{font-size:11px;color:var(--muted);display:block;margin-bottom:8px}
.search-panel input{font-size:12px;background:var(--graphite);border-color:#596872;padding:11px}
.search-results{background:var(--panel);border:1px solid var(--line);border-radius:10px;max-height:35vh;overflow:auto;margin-top:6px}
.search-results a{text-decoration:none;border-bottom:1px solid var(--line)}
.search-results a:hover{background:#e6f4f5}
.sidebar nav{scrollbar-color:#526572 transparent;scrollbar-width:thin}
nav a{display:flex;align-items:center;gap:12px;min-height:42px;padding:10px 12px;border-radius:10px;font-size:13px;font-weight:500;color:#d8e0e7;transition:background .15s,color .15s}
nav a:hover{background:#34424b;color:var(--text)}
nav a[aria-current='page']{background:#30464e;color:var(--text);box-shadow:inset 3px 0 var(--accent)}
.portal-icon{display:block;width:20px;height:20px;flex-shrink:0}
.nav-symbol{display:grid;place-items:center;width:20px;height:22px;color:#9eb2bf;flex:0 0 20px}
.nav-symbol .portal-icon{width:18px;height:18px}
.nav-link-label{flex:1;min-width:0;line-height:1.45;overflow-wrap:anywhere}
nav a:hover .nav-symbol,nav a[aria-current="page"] .nav-symbol{color:var(--accent)}
.search-control{position:relative}
.search-icon{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#95aab6;pointer-events:none}
.search-icon .portal-icon{width:16px;height:16px}
.search-control input{padding-left:38px}
.nav-section{border-top:1px solid #414d57;padding-top:10px;margin-top:14px}
.nav-section summary{cursor:pointer;min-height:36px;padding:8px 12px;color:#aebfca;font-size:10px;letter-spacing:.1em;font-weight:700;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px;border-radius:8px}
.nav-section summary:hover{color:var(--text);background:#2c3943}
.nav-chevron{display:grid;place-items:center;flex:0 0 14px;color:#8da5b4;transform:rotate(-90deg);transition:transform .18s}
.nav-chevron .portal-icon{width:14px;height:14px}
.nav-section[open]>summary .nav-chevron{transform:rotate(0)}
.nav-section summary::-webkit-details-marker{display:none}
.nav-section a{margin-left:0}
.nav-badge{margin-left:auto;border:1px solid #337e80;border-radius:6px;background:var(--status-bg);color:var(--accent);padding:1px 6px;font-size:10px;letter-spacing:0;white-space:nowrap}
.sidebar-version{font-size:11px;margin-top:14px;padding-top:14px}
.workspace{margin-left:270px;padding:0 38px 120px;max-width:1740px;min-width:0}
.portal-header{min-height:108px;margin-bottom:24px;justify-content:space-between;gap:24px}
.portal-header h1{font-size:22px;margin:3px 0}
.portal-header p{font-size:12px;color:var(--muted);margin:4px 0}
.brand,.eyebrow,.nav-label{color:#bacbd4}
.account-menu{display:flex;align-items:center;gap:12px;min-width:0}
.account-avatar{display:grid;place-items:center;width:38px;height:38px;border:1px solid #557c86;border-radius:12px;background:#30464e;color:#a8efeb;font-weight:750;flex-shrink:0}
.account-name{font-size:13px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.account-role{display:block;font-size:11px;color:var(--muted)}
.account-menu button{padding:8px 14px;min-height:36px}
.portal-location{display:inline-block;font-size:11px;color:var(--muted);margin-left:12px;padding-left:12px;border-left:1px solid var(--line)}
.page-heading{margin:28px 0 22px;max-width:1050px}
.page-heading h2{font-size:29px;font-weight:700;letter-spacing:-.035em;margin:5px 0 8px}
.page-heading p{font-size:14px;max-width:820px}
.page-heading>button{margin-top:16px;font-size:12px;padding:8px 12px}
.card{border-radius:16px;padding:30px;margin:20px 0;background:var(--panel);box-shadow:0 4px 18px #0002;min-width:0}
.card h3{font-size:17px;letter-spacing:-.015em;margin-bottom:18px}
.card h4{margin:24px 0 14px}
.card p{color:var(--muted);line-height:1.75;margin:16px 0}
.card .note{font-size:12px;color:var(--muted);line-height:1.75;background:var(--surface);border-radius:0 8px 8px 0;padding:12px 16px;margin:24px 0}
.grid{gap:26px 30px;align-items:start}
.field{font-size:13px;gap:10px;line-height:1.45;color:var(--text)}
.field small{font-size:11px;line-height:1.7;color:var(--muted)}
input,select,textarea{border-color:var(--control-line);border-radius:9px;background:var(--control-bg);min-height:43px;color:var(--text)}
input:hover,select:hover,textarea:hover{border-color:var(--border-hover)}
input::placeholder,textarea::placeholder{color:var(--placeholder)}
input[type='checkbox']{min-height:0;width:19px;height:19px;accent-color:var(--accent)}
.check{border:1px solid var(--line);border-radius:10px;padding:14px;min-height:70px;background:var(--surface)}
.check+small{font-size:11px;color:var(--muted)}
.field:has(>.check){gap:10px}
.note{border-left-color:var(--border-hover)}
.note:empty{display:none}
.card>.field+.field,#message-text-fields>.field+.field{margin-top:22px}
.card>p+.grid,.card>p+.field,.card>.grid+.field{margin-top:24px}
.card>.grid+button,.card>.field+button{margin-top:24px}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:24px 0 0}
.actions h3{margin:0 auto 0 0}
.card>.actions:first-child{margin-top:0}
.card>.actions+div:not(:empty){margin-top:24px}
.card>button+.actions{margin-top:18px}
.actions button,.actions .button{max-width:100%;white-space:normal;text-align:center}
.profile-actions{display:flex;align-items:center;flex-wrap:wrap;gap:24px;margin:26px 0 0}
.profile-actions .avatar-preview{margin:0;width:80px;height:80px;border:1px solid var(--line)}
#identity-state:empty,#message-type-note:empty,#message-preview-result:empty,#diagnostic-results:empty{display:none}
#history-results,#backup-results,#diagnostic-results,#streamer-list{margin-top:24px}
#streamer-list+.actions{margin-top:24px}
.function-guide{border:1px solid var(--line);border-radius:12px;background:var(--surface);margin:0 0 18px;padding:14px 18px;font-size:13px;color:var(--muted)}
.function-guide summary{color:var(--text);cursor:pointer;font-weight:600}
.function-guide p{margin:14px 0 0;line-height:1.8;max-width:1000px}
.state-summary{gap:14px;margin:0 0 24px;grid-template-columns:repeat(5,minmax(0,1fr))}
.state-summary>div{padding:22px;background:var(--panel);border-radius:13px;min-width:0}
.state-summary small{font-size:11px;display:block;margin-bottom:9px}
.state-summary strong{font-size:20px;font-weight:650;line-height:1.35;overflow-wrap:anywhere}
.state-summary>div:last-child strong{font-size:14px;line-height:1.8}
.overview-grid{gap:22px;align-items:stretch}
.overview-grid .card{margin:0}
.overview-grid .actions{margin-top:24px;gap:12px}
.overview-grid .actions button{padding:10px 13px;font-size:12px}
.overview-grid .card>.card-kicker+.actions{margin-top:10px}
.card-kicker{font-size:10px;letter-spacing:.12em;color:var(--muted);font-weight:650}
.status{font-size:11px;white-space:nowrap;background:var(--status-bg);color:var(--success);border-color:#337e80}
.status[data-state='offline']{border-color:var(--control-line);background:var(--surface);color:var(--muted)}
.status[data-state='connecting']{border-color:#9f865d;background:#443b2c;color:#f3d39d}
#feedback{color:var(--text)}
.quick-links{display:grid;gap:4px;margin-top:14px}
.quick-links a{display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid var(--line);text-decoration:none;color:var(--text);font-size:13px}
.quick-links a:last-child{border:0}
.quick-links a:hover{color:var(--gold)}
.quick-links small{display:block;font-size:11px;color:var(--muted);margin-top:2px}
.quick-links a::after{content:'→';margin-left:auto;color:var(--border-hover)}
.overview-footnote{margin:22px 0 0;border:1px solid var(--line);border-radius:12px;padding:16px 20px;font-size:12px;color:var(--muted);line-height:1.7}
#overview-errors:empty{display:none}
#overview-errors{border:1px solid #9f865d;background:#443b2c;color:#f3d39d;border-radius:12px;padding:12px 18px;font-size:13px;overflow-wrap:anywhere}
.update-banner{display:flex;align-items:center;gap:16px;border:1px solid #437c83;background:#1c383f;border-radius:13px;padding:17px 20px;margin:0 0 24px}
.update-banner-icon{display:grid;place-items:center;border-radius:10px;background:var(--status-bg);color:var(--accent);width:38px;height:38px;font-size:22px;flex-shrink:0}
.update-banner-copy{flex:1;min-width:0}
.update-banner strong{display:block;font-size:14px;color:var(--accent)}
.update-banner p{margin:4px 0 0;color:var(--muted);font-size:12px;line-height:1.6}
.update-banner a{flex-shrink:0;font-size:12px;font-weight:650;text-decoration:none;padding:8px 12px;border:1px solid #5c8990;border-radius:8px;color:var(--text);background:var(--secondary-bg)}
.update-banner a:hover{background:var(--secondary-hover)}
.update-layout{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:1fr;gap:22px;align-items:stretch;margin-bottom:20px}
.update-layout>.card{margin:0;min-width:0;display:flex;flex-direction:column}
.update-layout>.card>.note:last-child{margin-top:auto;margin-bottom:0}
#update-history{min-width:0;margin-bottom:24px}
.update-history-summary{font-size:12px}
#update-history .management-row{padding:14px 0;border-bottom:1px solid var(--line)}
#update-history .management-row:first-child{padding-top:0}
#update-history .management-row:last-child{border-bottom:0}
#update-history .management-row p{margin:8px 0;overflow-wrap:anywhere}
#update-history .update-job-date{margin-top:8px}
#update-history .update-job-actions{margin-top:12px}
.update-release-notes{white-space:pre-wrap;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:22px;margin:20px 0;font-family:inherit;font-size:13px;line-height:1.8;overflow-wrap:anywhere}
.update-source{margin:20px 0}
.update-source>summary{cursor:pointer;font-weight:650;color:var(--text);font-size:15px}
.update-source .grid{margin:24px 0}
.update-source>.field{margin-top:18px}
.update-source>.check,.update-source>.actions{margin-top:24px}
.update-empty{padding:24px;border:1px dashed var(--line);border-radius:12px;font-size:13px;color:var(--muted)}
#update-prepare{margin:8px 0 24px}
.management-row{padding:18px 0}
.management-row:first-child{padding-top:8px}
.management-row p{font-size:13px;margin:12px 0}
.management-row>summary{cursor:pointer}
.management-row:last-child{border-bottom:0}
.management-row>button{margin-top:18px}
.update-job-date{display:block;margin-top:14px;line-height:1.7}
.update-job-actions{margin-top:20px}
.management-label{gap:14px;margin:18px 0}
.management-label button{align-self:start}
.job-state{display:inline-block;font-size:11px;padding:3px 8px;border:1px solid var(--line);border-radius:6px;margin:8px 0}
.job-state[data-state='concluida']{color:var(--success);border-color:#337e80;background:var(--status-bg)}
.check-ok{color:var(--success)}
.check-erro,.error{color:var(--danger)!important}
.custom-row{background:var(--surface);padding:22px;gap:18px}
.card-preview{background:var(--surface);color:var(--text)}
.sticky{left:270px;background:#202830f5;padding:16px 38px;box-shadow:0 -8px 24px #0002;border-color:var(--line);gap:16px}
.sticky button{min-width:150px;box-shadow:none}
.sticky .secondary{min-width:auto}
.toast{background:#30464e;color:var(--text);border-color:var(--border-hover);border-radius:12px;font-size:13px;box-shadow:0 10px 30px #0005}
dialog{padding:30px;box-shadow:0 20px 70px #0007}
dialog::backdrop{background:#111820aa;backdrop-filter:blur(3px)}
dialog .field{margin-top:24px}
dialog .note{color:var(--muted);line-height:1.75}
dialog .actions{padding-top:20px;border-top:1px solid var(--line);margin-top:26px}
#youtube-advanced{margin-top:22px;padding:26px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
#youtube-advanced>.field{margin-top:24px}
#youtube-advanced .grid{margin:24px 0}
#youtube-advanced .actions{margin:24px 0 0}
#youtube-state{margin:14px 0 18px}
.login{max-width:650px}
.login header{border:0;margin-bottom:16px}
.login header img{display:block;border-color:var(--line)}
.login .card{padding:36px}
.login .card .button{margin-top:12px}
@media(min-width:1600px){.workspace{padding-left:50px;padding-right:50px}}
@media(max-width:1150px) and (min-width:851px){
  .sidebar{width:240px}.workspace{margin-left:240px;padding:0 26px 120px}
  .sticky{left:240px;padding-left:26px;padding-right:26px}
  .state-summary{grid-template-columns:repeat(3,minmax(0,1fr))}
  .update-layout{grid-template-columns:1fr}.account-name{max-width:130px}
}
@media(max-width:850px){
  #mobile-menu{display:flex;margin:0;padding:11px 18px;width:100%;gap:10px;border-radius:0;justify-content:flex-start;background:#242b32;color:var(--text);border-bottom:1px solid var(--line);box-shadow:0 4px 16px #0002}
  .sidebar{top:45px!important;height:calc(100dvh - 45px)!important;padding:20px 14px;box-shadow:15px 0 50px #0008}
  .sidebar-version{display:block}.sidebar .nav-section summary{font-size:11px;padding:10px}
  .sidebar nav a{font-size:13px;white-space:normal;padding:11px}
  .workspace{padding:0 20px 125px!important}
  .portal-header{min-height:125px;gap:12px;margin-bottom:22px;padding:18px 0;align-items:flex-start}
  .portal-header h1{font-size:21px}.portal-header p{display:none}
  .portal-location{display:block;margin:4px 0 0;padding:0;border:0}
  .account-avatar{display:none}.account-name{max-width:150px;font-size:12px}
  .account-menu{margin-left:auto;gap:10px}.account-menu button{font-size:12px;padding:8px 12px}
  .state-summary{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  .state-summary>div{padding:16px}.state-summary>div:last-child{grid-column:1/-1}
  .state-summary strong{font-size:19px}.overview-grid,.update-layout{grid-template-columns:1fr}
  .overview-grid .card{margin:0}.page-heading{margin-top:22px}
  .page-heading h2{font-size:25px}.page-heading p{font-size:13px}
  .update-banner{align-items:flex-start;gap:12px;flex-wrap:wrap;padding:16px}
  .update-banner-copy{flex-basis:calc(100% - 60px)}.update-banner a{margin-left:50px}
  .card{padding:24px 20px;border-radius:13px}.card p{line-height:1.8}
  .grid{grid-template-columns:1fr;gap:24px}
  .actions{gap:12px;margin-top:24px;align-items:stretch}
  .actions>button,.actions>.button{flex:1 1 160px;padding:12px 16px}
  .actions>h3{flex-basis:100%;margin-bottom:4px}
  .overview-grid .card .actions{gap:12px;margin-top:24px}
  .overview-grid .card>.card-kicker+.actions{margin-top:10px;align-items:center}
  .overview-grid .card>.card-kicker+.actions>h3{flex-basis:auto;margin-bottom:0}
  .profile-actions{gap:20px;margin-top:24px}.profile-actions button{flex:1 1 180px}
  .management-label{gap:12px}.management-label button{width:100%}
  .sticky{left:0;right:0;padding:12px 20px!important;flex-wrap:nowrap;gap:12px}
  .sticky button{width:auto;flex:1;min-width:0}.sticky .secondary{flex:0 0 auto}.sticky span{display:none}
  .function-guide{padding:14px}#youtube-advanced{padding:22px 16px}
  .update-layout>.card{margin-bottom:0}.update-source{margin:20px 0}
  .update-layout{margin-bottom:20px}.update-release-notes{padding:18px}
  dialog{padding:24px 20px}
}
.update-progress{position:fixed;right:24px;bottom:24px;z-index:100;width:min(420px,calc(100vw - 32px));margin:0;padding:24px;box-shadow:0 16px 48px #07101750;border:1px solid var(--line)}
.update-progress[hidden]{display:none!important}.update-progress-heading{display:flex;align-items:center;justify-content:space-between;gap:20px}.update-progress-heading h3{margin:0;font-size:18px}.update-progress-heading strong{font-variant-numeric:tabular-nums;color:#087980}.update-progress p{margin:14px 0;line-height:1.65}.update-progress .muted{font-size:13px}.update-progress .actions{margin-top:18px}.update-progress progress{display:block;width:100%;height:12px;border:0;border-radius:999px;overflow:hidden;background:#deeaed;accent-color:#087980}.update-progress progress::-webkit-progress-bar{background:#deeaed;border-radius:999px}.update-progress progress::-webkit-progress-value{background:linear-gradient(90deg,#087980,#31d3cf);border-radius:999px}.update-progress progress::-moz-progress-bar{background:#087980;border-radius:999px}.update-progress.is-error{border-color:var(--danger)}.update-progress.is-error progress{accent-color:var(--danger)}.update-progress.is-error progress::-webkit-progress-value{background:var(--danger)}
@media(max-width:600px){.update-progress{right:16px;bottom:16px;padding:20px}.update-progress-heading h3{font-size:16px}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
`;
