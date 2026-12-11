/** Hierarquia visual compartilhada; não altera permissões nem campos persistidos. */
export const PORTAL_STYLE = `
:root{--bg:#0c1119;--panel:#141d29;--line:#293548;--text:#eef3fa;--muted:#99a9be;--gold:#e9b778;--success:#8dd6b0}
body{background:radial-gradient(ellipse at 85% 0,#1c293d55,transparent 50%),var(--bg);line-height:1.55}
button,.button{border-radius:10px;min-height:42px;font-weight:650;box-shadow:0 2px 4px #0002;transition:background .15s,box-shadow .15s}
button.secondary,.button.secondary{background:#1c293a;border-color:#35455d;color:var(--text)}
button.secondary:hover,.button.secondary:hover{background:#28394f;border-color:#64758b}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--gold);outline-offset:4px}
.sidebar{width:270px;padding:28px 16px 16px;background:#101722;z-index:25}
.sidebar-brand{letter-spacing:.04em;padding:0 10px 20px;font-size:15px}
.sidebar-brand img{border:1px solid #665235;box-shadow:0 5px 18px #0004}
.search-panel{padding:4px 8px 20px}.search-panel label{font-size:11px;color:var(--muted);display:block;margin-bottom:8px}
.search-panel input{font-size:12px;background:#0b121d;border-color:#29374b;padding:11px}
.search-results{background:var(--panel);border:1px solid var(--line);border-radius:10px;max-height:35vh;overflow:auto;margin-top:6px}
.search-results a{text-decoration:none;border-bottom:1px solid var(--line)}.search-results a:hover{background:#26364b}
nav a{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:9px;font-size:13px;color:#b6c3d5}
nav a[aria-current='page']{background:#e9b77814;color:#f4cb96;box-shadow:inset 3px 0 var(--gold)}
.nav-symbol{width:20px;text-align:center;color:var(--muted);font-size:15px;flex-shrink:0}
.nav-section{border-top:1px solid #263246;padding-top:10px;margin-top:14px}
.nav-section summary{cursor:pointer;padding:6px 12px;color:#93a6bf;font-size:10px;letter-spacing:.12em;font-weight:750;list-style:none;display:flex;align-items:center;justify-content:space-between}
.nav-section summary::after{content:'+';font-size:16px;color:#71869f}.nav-section[open] summary::after{content:'−'}
.nav-section summary::-webkit-details-marker{display:none}.nav-section a{margin-left:2px}
.nav-badge{margin-left:auto;border:1px solid #b78b51;border-radius:6px;background:#e9b77820;color:#f4cc97;padding:1px 6px;font-size:10px;letter-spacing:0;white-space:nowrap}
.sidebar-version{font-size:11px;margin-top:14px;padding-top:14px}
.workspace{margin-left:270px;padding:0 38px 120px;max-width:1740px;min-width:0}
.portal-header{min-height:108px;margin-bottom:24px;justify-content:space-between;gap:24px}
.portal-header h1{font-size:22px;margin:3px 0}.portal-header p{font-size:12px;color:var(--muted);margin:4px 0}
.account-menu{display:flex;align-items:center;gap:12px;min-width:0}.account-avatar{display:grid;place-items:center;width:38px;height:38px;border:1px solid #495773;border-radius:12px;background:#243249;color:#e2bc86;font-weight:750;flex-shrink:0}
.account-name{font-size:13px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.account-role{display:block;font-size:11px;color:var(--muted)}
.account-menu button{padding:8px 14px;min-height:36px}.portal-location{display:inline-block;font-size:11px;color:var(--muted);margin-left:12px;padding-left:12px;border-left:1px solid var(--line)}
.page-heading{margin:28px 0 22px;max-width:1050px}.page-heading h2{font-size:29px;font-weight:700;letter-spacing:-.035em;margin:5px 0 8px}.page-heading p{font-size:14px;max-width:820px}
.page-heading>button{margin-top:16px;font-size:12px;padding:8px 12px}
.card{border-radius:16px;padding:26px;margin:20px 0;background:linear-gradient(140deg,#19243366,transparent 65%),var(--panel);box-shadow:0 4px 18px #0002;min-width:0}
.card h3{font-size:17px;letter-spacing:-.015em}.card p{color:#acbcd0}.card .note{font-size:12px;color:var(--muted)}
.grid{gap:22px 26px;align-items:start}.field{font-size:13px;gap:9px;line-height:1.45}.field small{font-size:11px;line-height:1.6;color:var(--muted)}
input,select,textarea{border-color:#33445c;border-radius:9px;background:#0d1622;min-height:43px;color:var(--text)}input:hover,select:hover,textarea:hover{border-color:#62738b}input::placeholder,textarea::placeholder{color:#788ba5}
input[type='checkbox']{min-height:0;width:19px;height:19px}.check{border:1px solid var(--line);border-radius:10px;padding:14px;min-height:70px;background:#101a27}.check+small{font-size:11px;color:var(--muted)}
.field:has(>.check){gap:10px}.note{border-left-color:#806442}.note:empty{display:none}
.function-guide{border:1px solid var(--line);border-radius:12px;background:#111b28;margin:0 0 18px;padding:14px 18px;font-size:13px;color:var(--muted)}
.function-guide summary{color:#d1dbea;cursor:pointer;font-weight:600}.function-guide p{margin:14px 0 0;line-height:1.8;max-width:1000px}
.state-summary{gap:14px;margin:0 0 24px;grid-template-columns:repeat(5,minmax(0,1fr))}.state-summary>div{padding:20px;background:#151f2c;border-radius:13px;min-width:0}.state-summary small{font-size:11px;display:block;margin-bottom:9px}.state-summary strong{font-size:20px;font-weight:650;line-height:1.35;overflow-wrap:anywhere}.state-summary>div:last-child strong{font-size:14px;line-height:1.8}
.overview-grid{gap:22px;align-items:stretch}.overview-grid .card{margin:0}.overview-grid .actions{margin-top:20px;gap:9px}.overview-grid .actions button{padding:10px 13px;font-size:12px}
.card-kicker{font-size:10px;letter-spacing:.12em;color:var(--muted);font-weight:650}.status{font-size:11px;white-space:nowrap}.status[data-state='offline']{border-color:#596378;background:#273044;color:#c3ccda}.status[data-state='connecting']{border-color:#8a704b;background:#3b3021;color:#edc88e}
.quick-links{display:grid;gap:4px;margin-top:14px}.quick-links a{display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid #273449;text-decoration:none;color:var(--text);font-size:13px}.quick-links a:last-child{border:0}.quick-links a:hover{color:var(--gold)}.quick-links small{display:block;font-size:11px;color:var(--muted);margin-top:2px}.quick-links a::after{content:'→';margin-left:auto;color:#aabcce}
.overview-footnote{margin:22px 0 0;border:1px solid var(--line);border-radius:12px;padding:16px 20px;font-size:12px;color:var(--muted);line-height:1.7}
#overview-errors:empty{display:none}#overview-errors{border:1px solid #795e36;background:#352c1e;border-radius:12px;padding:12px 18px;font-size:13px;overflow-wrap:anywhere}
.update-banner{display:flex;align-items:center;gap:16px;border:1px solid #81633d;background:linear-gradient(110deg,#3b3021,#211f22);border-radius:13px;padding:17px 20px;margin:0 0 24px}
.update-banner-icon{display:grid;place-items:center;border-radius:10px;background:#e9b7781c;color:var(--gold);width:38px;height:38px;font-size:22px;flex-shrink:0}.update-banner-copy{flex:1;min-width:0}.update-banner strong{display:block;font-size:14px;color:#f0cf9f}.update-banner p{margin:3px 0 0;color:#c6bcae;font-size:12px}.update-banner a{flex-shrink:0;font-size:12px;font-weight:650;text-decoration:none;padding:8px 12px;border:1px solid #8c704b;border-radius:8px;color:#f6d6a9}.update-banner a:hover{background:#e9b77819}
.update-layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,.85fr);gap:22px;align-items:start}.update-layout>.card{margin:0 0 20px}.update-release-notes{white-space:pre-wrap;max-height:320px;overflow:auto;background:#0d1622;border:1px solid var(--line);border-radius:10px;padding:18px;font-family:inherit;font-size:13px;line-height:1.8;overflow-wrap:anywhere}.update-source{margin:20px 0}.update-source>summary{cursor:pointer;font-weight:650;color:var(--text);font-size:15px}.update-source .grid{margin:18px 0}.update-source>.field{margin-top:18px}.update-empty{padding:24px;border:1px dashed #3d4c63;border-radius:12px;font-size:13px;color:var(--muted)}
.management-row{padding:18px 0}.management-row:first-child{padding-top:8px}.management-row p{font-size:13px}.management-row>summary{cursor:pointer}.management-row:last-child{border-bottom:0}.job-state{display:inline-block;font-size:11px;padding:3px 8px;border:1px solid var(--line);border-radius:6px;margin:8px 0}.job-state[data-state='concluida']{color:var(--success);border-color:#416c55;background:#143222}
.sticky{left:270px;background:#111a27ed;padding:16px 38px;box-shadow:0 -8px 24px #0003}.sticky button{min-width:150px}.sticky .secondary{min-width:auto}.toast{background:#1d2d42;border-color:#5b7493;border-radius:12px;font-size:13px}
#youtube-advanced{margin-top:22px;padding:22px;border:1px solid var(--line);border-radius:12px;background:#0e1825}#youtube-advanced>.field{margin-top:18px}#youtube-advanced .grid{margin:16px 0}#youtube-state{margin:14px 0 18px}
.login{max-width:650px}.login header{border:0;margin-bottom:16px}.login .card{padding:36px}.login .card .button{margin-top:12px}
@media(min-width:1600px){.workspace{padding-left:50px;padding-right:50px}}
@media(max-width:1150px) and (min-width:851px){.sidebar{width:240px}.workspace{margin-left:240px;padding:0 26px 120px}.sticky{left:240px;padding-left:26px;padding-right:26px}.state-summary{grid-template-columns:repeat(3,minmax(0,1fr))}.update-layout{grid-template-columns:1fr}.account-name{max-width:130px}}
@media(max-width:850px){#mobile-menu{margin:0;padding:11px 18px;width:100%;border-radius:0;justify-content:flex-start;background:#141e2c;color:var(--text);border-bottom:1px solid var(--line);box-shadow:0 4px 16px #0003}.sidebar{top:45px!important;height:calc(100dvh - 45px)!important;padding:20px 14px;box-shadow:15px 0 50px #0009}.sidebar-version{display:block}.sidebar .nav-section summary{font-size:11px;padding:10px}.sidebar nav a{font-size:13px;white-space:normal;padding:11px}.workspace{padding:0 20px 125px!important}.portal-header{min-height:125px;gap:12px;margin-bottom:22px;padding:18px 0;align-items:flex-start}.portal-header h1{font-size:21px}.portal-header p{display:none}.portal-location{display:block;margin:4px 0 0;padding:0;border:0}.account-avatar{display:none}.account-name{max-width:150px;font-size:12px}.account-menu{margin-left:auto;gap:10px}.account-menu button{font-size:12px;padding:8px 12px}.state-summary{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.state-summary>div{padding:16px}.state-summary>div:last-child{grid-column:1/-1}.state-summary strong{font-size:19px}.overview-grid,.update-layout{grid-template-columns:1fr}.overview-grid .card{margin:0}.page-heading{margin-top:22px}.page-heading h2{font-size:25px}.page-heading p{font-size:13px}.update-banner{align-items:flex-start;gap:12px;flex-wrap:wrap;padding:16px}.update-banner-copy{flex-basis:calc(100% - 60px)}.update-banner a{margin-left:50px}.card{padding:20px;border-radius:13px}.grid{grid-template-columns:1fr;gap:20px}.sticky{left:0;right:0;padding:12px 20px!important;flex-wrap:nowrap}.sticky button{width:auto;flex:1;min-width:0}.sticky .secondary{flex:0 0 auto}.sticky span{display:none}.function-guide{padding:14px}#youtube-advanced{padding:16px}.update-layout>.card{margin-bottom:0}.update-source{margin:20px 0}.update-layout{margin-bottom:20px}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
`;
