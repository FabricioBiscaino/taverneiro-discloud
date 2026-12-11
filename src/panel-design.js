/** Hierarquia visual compartilhada; não altera permissões nem campos persistidos. */
export const PORTAL_STYLE = `
:root{color-scheme:light;--bg:#f4f7fa;--panel:#ffffff;--line:#dce4ec;--text:#1b2b40;--muted:#617287;--gold:#146c74;--success:#17734d}
body{background:var(--bg);line-height:1.55}
button,.button{border-radius:10px;min-height:42px;font-weight:650;color:#fff;background:var(--gold);box-shadow:none;transition:background .15s,box-shadow .15s}
button.secondary,.button.secondary{background:#f5f8fb;border-color:#d2dce7;color:var(--text)}
button.secondary:hover,.button.secondary:hover{background:#eaf0f5;border-color:#a0b1c2}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--gold);outline-offset:4px}
.sidebar{width:270px;padding:28px 16px 16px;background:#ffffff;z-index:25}
.sidebar-brand{letter-spacing:.04em;padding:0 10px 20px;font-size:15px}
.sidebar-brand img{border:1px solid #dce4ec;box-shadow:0 5px 18px #19324d0d}
.search-panel{padding:4px 8px 20px}.search-panel label{font-size:11px;color:var(--muted);display:block;margin-bottom:8px}
.search-panel input{font-size:12px;background:#f7f9fc;border-color:#dce4ec;padding:11px}
.search-results{background:var(--panel);border:1px solid var(--line);border-radius:10px;max-height:35vh;overflow:auto;margin-top:6px}
.search-results a{text-decoration:none;border-bottom:1px solid var(--line)}.search-results a:hover{background:#edf5f6}
nav a{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:9px;font-size:13px;color:#4b5e74}
nav a[aria-current='page']{background:#edf7f7;color:#125a62;box-shadow:inset 3px 0 var(--gold)}
.nav-symbol{width:20px;text-align:center;color:var(--muted);font-size:15px;flex-shrink:0}
.nav-section{border-top:1px solid #e5ebf1;padding-top:10px;margin-top:14px}
.nav-section summary{cursor:pointer;padding:6px 12px;color:#61758a;font-size:10px;letter-spacing:.12em;font-weight:750;list-style:none;display:flex;align-items:center;justify-content:space-between}
.nav-section summary::after{content:'+';font-size:16px;color:#7a8da1}.nav-section[open] summary::after{content:'−'}
.nav-section summary::-webkit-details-marker{display:none}.nav-section a{margin-left:2px}
.nav-badge{margin-left:auto;border:1px solid #b2d7d5;border-radius:6px;background:#edf7f6;color:#17646b;padding:1px 6px;font-size:10px;letter-spacing:0;white-space:nowrap}
.sidebar-version{font-size:11px;margin-top:14px;padding-top:14px}
.workspace{margin-left:270px;padding:0 38px 120px;max-width:1740px;min-width:0}
.portal-header{min-height:108px;margin-bottom:24px;justify-content:space-between;gap:24px}
.portal-header h1{font-size:22px;margin:3px 0}.portal-header p{font-size:12px;color:var(--muted);margin:4px 0}
.account-menu{display:flex;align-items:center;gap:12px;min-width:0}.account-avatar{display:grid;place-items:center;width:38px;height:38px;border:1px solid #cde2e3;border-radius:12px;background:#edf6f6;color:#146c74;font-weight:750;flex-shrink:0}
.account-name{font-size:13px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.account-role{display:block;font-size:11px;color:var(--muted)}
.account-menu button{padding:8px 14px;min-height:36px}.portal-location{display:inline-block;font-size:11px;color:var(--muted);margin-left:12px;padding-left:12px;border-left:1px solid var(--line)}
.page-heading{margin:28px 0 22px;max-width:1050px}.page-heading h2{font-size:29px;font-weight:700;letter-spacing:-.035em;margin:5px 0 8px}.page-heading p{font-size:14px;max-width:820px}
.page-heading>button{margin-top:16px;font-size:12px;padding:8px 12px}
.card{border-radius:16px;padding:26px;margin:20px 0;background:var(--panel);box-shadow:0 4px 18px #19324d08;min-width:0}
.card h3{font-size:17px;letter-spacing:-.015em}.card p{color:#52647a}.card .note{font-size:12px;color:var(--muted)}
.grid{gap:22px 26px;align-items:start}.field{font-size:13px;gap:9px;line-height:1.45}.field small{font-size:11px;line-height:1.6;color:var(--muted)}
input,select,textarea{border-color:#ced9e4;border-radius:9px;background:#ffffff;min-height:43px;color:var(--text)}input:hover,select:hover,textarea:hover{border-color:#91a9bd}input::placeholder,textarea::placeholder{color:#73869b}
input[type='checkbox']{min-height:0;width:19px;height:19px}.check{border:1px solid var(--line);border-radius:10px;padding:14px;min-height:70px;background:#f8fafc}.check+small{font-size:11px;color:var(--muted)}
.field:has(>.check){gap:10px}.note{border-left-color:#b5cdd3}.note:empty{display:none}
.function-guide{border:1px solid var(--line);border-radius:12px;background:#f8fafc;margin:0 0 18px;padding:14px 18px;font-size:13px;color:var(--muted)}
.function-guide summary{color:#34495f;cursor:pointer;font-weight:600}.function-guide p{margin:14px 0 0;line-height:1.8;max-width:1000px}
.state-summary{gap:14px;margin:0 0 24px;grid-template-columns:repeat(5,minmax(0,1fr))}.state-summary>div{padding:22px;background:#ffffff;border-radius:13px;min-width:0}.state-summary small{font-size:11px;display:block;margin-bottom:9px}.state-summary strong{font-size:20px;font-weight:650;line-height:1.35;overflow-wrap:anywhere}.state-summary>div:last-child strong{font-size:14px;line-height:1.8}
.overview-grid{gap:22px;align-items:stretch}.overview-grid .card{margin:0}.overview-grid .actions{margin-top:24px;gap:12px}.overview-grid .actions button{padding:10px 13px;font-size:12px}
.card-kicker{font-size:10px;letter-spacing:.12em;color:var(--muted);font-weight:650}.status{font-size:11px;white-space:nowrap}.status[data-state='offline']{border-color:#d6dfe8;background:#f1f5f9;color:#53667b}.status[data-state='connecting']{border-color:#e9d09b;background:#fffbef;color:#8d611c}
.quick-links{display:grid;gap:4px;margin-top:14px}.quick-links a{display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid #e4ebf2;text-decoration:none;color:var(--text);font-size:13px}.quick-links a:last-child{border:0}.quick-links a:hover{color:var(--gold)}.quick-links small{display:block;font-size:11px;color:var(--muted);margin-top:2px}.quick-links a::after{content:'→';margin-left:auto;color:#72869c}
.overview-footnote{margin:22px 0 0;border:1px solid var(--line);border-radius:12px;padding:16px 20px;font-size:12px;color:var(--muted);line-height:1.7}
#overview-errors:empty{display:none}#overview-errors{border:1px solid #e5d2a6;background:#fffaf0;border-radius:12px;padding:12px 18px;font-size:13px;overflow-wrap:anywhere}
.update-banner{display:flex;align-items:center;gap:16px;border:1px solid #c5dfdf;background:linear-gradient(110deg,#edf8f7,#f7fafc);border-radius:13px;padding:17px 20px;margin:0 0 24px}
.update-banner-icon{display:grid;place-items:center;border-radius:10px;background:#dcefee;color:var(--gold);width:38px;height:38px;font-size:22px;flex-shrink:0}.update-banner-copy{flex:1;min-width:0}.update-banner strong{display:block;font-size:14px;color:#215b63}.update-banner p{margin:3px 0 0;color:#526e78;font-size:12px}.update-banner a{flex-shrink:0;font-size:12px;font-weight:650;text-decoration:none;padding:8px 12px;border:1px solid #a8cece;border-radius:8px;color:#1a646c}.update-banner a:hover{background:#dcefee}
.update-layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,.85fr);gap:22px;align-items:start}.update-layout>.card{margin:0 0 20px}.update-release-notes{white-space:pre-wrap;max-height:320px;overflow:auto;background:#ffffff;border:1px solid var(--line);border-radius:10px;padding:18px;font-family:inherit;font-size:13px;line-height:1.8;overflow-wrap:anywhere}.update-source{margin:20px 0}.update-source>summary{cursor:pointer;font-weight:650;color:var(--text);font-size:15px}.update-source .grid{margin:18px 0}.update-source>.field{margin-top:18px}.update-empty{padding:24px;border:1px dashed #ccd8e3;border-radius:12px;font-size:13px;color:var(--muted)}
.management-row{padding:18px 0}.management-row:first-child{padding-top:8px}.management-row p{font-size:13px}.management-row>summary{cursor:pointer}.management-row:last-child{border-bottom:0}.job-state{display:inline-block;font-size:11px;padding:3px 8px;border:1px solid var(--line);border-radius:6px;margin:8px 0}.job-state[data-state='concluida']{color:var(--success);border-color:#b8dcca;background:#edf8f1}
.sticky{left:270px;background:#ffffffed;padding:16px 38px;box-shadow:0 -8px 24px #19324d0c}.sticky button{min-width:150px}.sticky .secondary{min-width:auto}.toast{background:#ffffff;border-color:#c1d4df;border-radius:12px;font-size:13px}
#youtube-advanced{margin-top:22px;padding:22px;border:1px solid var(--line);border-radius:12px;background:#f8fafc}#youtube-advanced>.field{margin-top:18px}#youtube-advanced .grid{margin:16px 0}#youtube-state{margin:14px 0 18px}
.login{max-width:650px}.login header{border:0;margin-bottom:16px}.login .card{padding:36px}.login .card .button{margin-top:12px}

/* Ritmo vertical: descrições, campos e ações têm áreas próprias. */
button:hover,.button:hover{background:#0f5961}
nav a:hover{background:#f1f6f8;color:#174e5c}
.sidebar nav{scrollbar-color:#c1cdd9 transparent}
.brand,.eyebrow,.nav-label{color:#45647a}
.card{padding:30px;box-shadow:0 3px 16px #19324d06}
.card h3{margin-bottom:18px}.card h4{margin:24px 0 14px}
.card p{line-height:1.75;margin:16px 0}
.card .note{line-height:1.75;background:#f6f9fc;border-radius:0 8px 8px 0;padding:12px 16px;margin:24px 0}
.grid{gap:26px 30px}.field{gap:10px;color:var(--text)}.field small{line-height:1.7}
.card>.field+.field,#message-text-fields>.field+.field{margin-top:22px}
.card>p+.grid,.card>p+.field,.card>.grid+.field{margin-top:24px}
.card>.grid+button,.card>.field+button{margin-top:24px}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:24px 0 0}
.actions h3{margin:0 auto 0 0}.card>.actions:first-child{margin-top:0}
.overview-grid .card>.card-kicker+.actions{margin-top:10px}
.card>.actions+div:not(:empty){margin-top:24px}
.card>button+.actions{margin-top:18px}
.actions button,.actions .button{max-width:100%;white-space:normal;text-align:center}
.profile-actions{display:flex;align-items:center;flex-wrap:wrap;gap:24px;margin:26px 0 0}
.profile-actions .avatar-preview{margin:0;width:80px;height:80px;border:1px solid var(--line)}
#identity-state:empty,#message-type-note:empty{display:none}
#message-preview-result:empty,#diagnostic-results:empty{display:none}
#history-results,#backup-results,#diagnostic-results,#streamer-list{margin-top:24px}
#streamer-list+.actions{margin-top:24px}
#feedback{color:var(--text)}
.status{background:#edf8f1;color:#24684b;border-color:#bfdecd}
.check-ok{color:#17734d}.check-erro,.error{color:#b42318!important}
.custom-row{background:#f8fafc;padding:22px;gap:18px}
.card-preview{background:#f8fafc;color:var(--text)}
.management-label{gap:14px;margin:18px 0}.management-label button{align-self:start}
.management-row>button{margin-top:18px}.management-row p{margin:12px 0}
.update-release-notes{background:#f8fafc;padding:22px;margin:20px 0}
#update-prepare{margin:8px 0 0}.update-source .grid{margin:24px 0}
.update-source>.check{margin-top:24px}.update-source>.actions{margin-top:24px}
.update-banner p{color:#526e78;margin:4px 0 0;line-height:1.6}
.update-banner strong{color:#215b63}.update-banner a{background:#fff}
.toast{color:var(--text);box-shadow:0 10px 30px #19324d20}
dialog{padding:30px;box-shadow:0 20px 70px #19324d30}dialog::backdrop{background:#23384f66;backdrop-filter:blur(3px)}
dialog .field{margin-top:24px}dialog .note{color:var(--muted);line-height:1.75}
dialog .actions{padding-top:20px;border-top:1px solid var(--line);margin-top:26px}
.sticky{border-color:var(--line);gap:16px}.sticky button{box-shadow:none}
#youtube-advanced{padding:26px}#youtube-advanced>.field{margin-top:24px}
#youtube-advanced .grid{margin:24px 0}#youtube-advanced .actions{margin:24px 0 0}
.login header img{display:block;border-color:var(--line)}

@media(min-width:1600px){.workspace{padding-left:50px;padding-right:50px}}
@media(max-width:1150px) and (min-width:851px){.sidebar{width:240px}.workspace{margin-left:240px;padding:0 26px 120px}.sticky{left:240px;padding-left:26px;padding-right:26px}.state-summary{grid-template-columns:repeat(3,minmax(0,1fr))}.update-layout{grid-template-columns:1fr}.account-name{max-width:130px}}
@media(max-width:850px){#mobile-menu{margin:0;padding:11px 18px;width:100%;border-radius:0;justify-content:flex-start;background:#ffffff;color:var(--text);border-bottom:1px solid var(--line);box-shadow:0 4px 16px #19324d0c}.sidebar{top:45px!important;height:calc(100dvh - 45px)!important;padding:20px 14px;box-shadow:15px 0 50px #19324d26}.sidebar-version{display:block}.sidebar .nav-section summary{font-size:11px;padding:10px}.sidebar nav a{font-size:13px;white-space:normal;padding:11px}.workspace{padding:0 20px 125px!important}.portal-header{min-height:125px;gap:12px;margin-bottom:22px;padding:18px 0;align-items:flex-start}.portal-header h1{font-size:21px}.portal-header p{display:none}.portal-location{display:block;margin:4px 0 0;padding:0;border:0}.account-avatar{display:none}.account-name{max-width:150px;font-size:12px}.account-menu{margin-left:auto;gap:10px}.account-menu button{font-size:12px;padding:8px 12px}.state-summary{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.state-summary>div{padding:16px}.state-summary>div:last-child{grid-column:1/-1}.state-summary strong{font-size:19px}.overview-grid,.update-layout{grid-template-columns:1fr}.overview-grid .card{margin:0}.page-heading{margin-top:22px}.page-heading h2{font-size:25px}.page-heading p{font-size:13px}.update-banner{align-items:flex-start;gap:12px;flex-wrap:wrap;padding:16px}.update-banner-copy{flex-basis:calc(100% - 60px)}.update-banner a{margin-left:50px}.card{padding:20px;border-radius:13px}.grid{grid-template-columns:1fr;gap:20px}.sticky{left:0;right:0;padding:12px 20px!important;flex-wrap:nowrap}.sticky button{width:auto;flex:1;min-width:0}.sticky .secondary{flex:0 0 auto}.sticky span{display:none}.function-guide{padding:14px}#youtube-advanced{padding:16px}.update-layout>.card{margin-bottom:0}.update-source{margin:20px 0}.update-layout{margin-bottom:20px}}

@media(max-width:850px){
  .card{padding:24px 20px}.card p{line-height:1.8}
  .actions{gap:12px;margin-top:24px;align-items:stretch}
  .actions>button,.actions>.button{flex:1 1 160px;padding:12px 16px}
  .actions>h3{flex-basis:100%;margin-bottom:4px}
  .overview-grid .card .actions{gap:12px;margin-top:24px}
  .overview-grid .card>.card-kicker+.actions{margin-top:10px;align-items:center}
  .overview-grid .card>.card-kicker+.actions>h3{flex-basis:auto;margin-bottom:0}
  .grid{gap:24px}.profile-actions{gap:20px;margin-top:24px}
  .profile-actions button{flex:1 1 180px}
  .management-label{gap:12px}.management-label button{width:100%}
  #youtube-advanced{padding:22px 16px}.update-release-notes{padding:18px}
  dialog{padding:24px 20px}.sticky{gap:12px}
}

@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
`;
