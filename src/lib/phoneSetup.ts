import type { Settings } from './storage';
import { IptvSource, nameFromUrl } from './sources';
import { SERVER_KINDS, SERVER_NAMES } from './mediaServer';
import { seal } from './setupSeal';
import { SETUP_SEAL_JS } from './setupSeal.generated';

/** The settings a phone can fill in. The media server password (or Plex token) is not a setting: it is sent separately and only used to sign in. */
export type SetupField = { key: keyof Settings & string; label: string; placeholder?: string; secret?: boolean };

/** The tabs of the phone form. IPTV is not here: playlists are sources, added as cards (see below), not settings. */
export type SetupTab = 'server' | 'iptv' | 'apps';
export const SETUP_TABS: { id: SetupTab; label: string; fields: SetupField[] }[] = [
  {
    id: 'server', label: 'Media server', fields: [
      { key: 'serverKind', label: 'Media server type' },
      { key: 'jfUrl', label: 'Server address (or M3U playlist URL)', placeholder: 'http://192.168.1.10:8096' },
      { key: 'jfUser', label: 'Media server username' },
    ],
  },
  { id: 'iptv', label: 'IPTV', fields: [] },
  {
    id: 'apps', label: 'Requests & artwork', fields: [
      { key: 'tmdbKey', label: 'TMDB API key', secret: true },
      { key: 'radarrUrl', label: 'Radarr address', placeholder: 'http://192.168.1.10:7878' },
      { key: 'radarrKey', label: 'Radarr API key', secret: true },
      { key: 'sonarrUrl', label: 'Sonarr address', placeholder: 'http://192.168.1.10:8989' },
      { key: 'sonarrKey', label: 'Sonarr API key', secret: true },
      { key: 'seerrUrl', label: 'Seerr address', placeholder: 'http://192.168.1.10:5055' },
      { key: 'seerrKey', label: 'Seerr API key', secret: true },
      { key: 'seerrLanguage', label: 'Seerr language', placeholder: 'en' },
    ],
  },
];
export const SETUP_FIELDS: SetupField[] = SETUP_TABS.flatMap((t) => t.fields);

const MAX_VALUE = 2000;
const MAX_SOURCES = 20;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const KIND_LABEL: Record<string, string> = { m3u: 'M3U playlist', xtream: 'Xtream provider', iptvorg: 'IPTV-org playlist' };

const field = (name: string, label: string, opts: { placeholder?: string; secret?: boolean; note?: string; cls?: string } = {}) =>
  `<label${opts.cls ? ` class="${opts.cls}"` : ''}>${esc(label)}<input name="${esc(name)}" placeholder="${esc(opts.placeholder ?? '')}" type="${opts.secret ? 'password' : 'text'}" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off">${opts.note ? `<small>${esc(opts.note)}</small>` : ''}</label>`;

const kindSelect = `<label>Media server type<select name="serverKind">${SERVER_KINDS.map((k) => `<option value="${k}">${SERVER_NAMES[k]}</option>`).join('')}</select></label>`;

/** One blank "add a source" card. The page script clones this template; kind switches which fields show. */
const SOURCE_CARD = `<div class="card src"><div class="row"><label>Type<select name="kind"><option value="m3u">M3U playlist</option><option value="xtream">Xtream provider</option></select></label><button type="button" class="x" aria-label="Remove this source">✕</button></div>
${field('name', 'Name (optional)', { placeholder: 'My playlist' })}
${field('m3uUrl', 'Playlist URL (M3U)', { placeholder: 'https://example.com/playlist.m3u', cls: 'm3u' })}
${field('epgUrl', 'Guide URL (XMLTV, optional)', { placeholder: 'https://example.com/guide.xml', cls: 'm3u' })}
${field('xtreamUrl', 'Xtream server', { placeholder: 'http://provider.example.com:8080', cls: 'xtream' })}
${field('xtreamUser', 'Xtream username', { cls: 'xtream' })}
${field('xtreamPass', 'Xtream password', { secret: true, cls: 'xtream' })}</div>`;

const CSS = 'body{margin:0;background:#0c1a6b;color:#fff;font:16px system-ui,sans-serif}main{max-width:560px;margin:0 auto;padding:20px 20px 110px}h1{font-size:24px;margin:0 0 4px}p{margin:0 0 16px;opacity:.8}'
  + '.tabs{display:flex;gap:8px;overflow-x:auto;margin:0 -20px 18px;padding:0 20px 4px;position:sticky;top:0;background:#0c1a6b;z-index:1}.tabs button{flex:none;padding:10px 16px;font-size:15px;font-weight:600;border:1px solid #8fb0ff;border-radius:20px;background:transparent;color:#fff}.tabs button[aria-selected=true]{background:#fff;color:#0c1a6b;border-color:#fff}'
  + 'label{display:block;margin:0 0 14px;font-weight:600}input,select{display:block;box-sizing:border-box;width:100%;margin-top:6px;padding:12px;font-size:16px;border:1px solid #8fb0ff;border-radius:8px;background:rgba(255,255,255,.12);color:#fff}select option{color:#000}small{display:block;margin-top:4px;font-weight:400;opacity:.7}[hidden]{display:none!important}'
  + '.card{border:1px solid rgba(143,176,255,.5);border-radius:12px;padding:14px 14px 2px;margin:0 0 14px}.row{display:flex;gap:10px;align-items:flex-start}.row label{flex:1}.x{margin-top:26px;width:44px;padding:10px;font-size:16px;border:1px solid #8fb0ff;border-radius:8px;background:transparent;color:#fff}'
  + '.have{margin:0 0 18px;padding:0;list-style:none}.have li{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.15)}.have span{opacity:.7;font-size:14px}'
  + '.add{width:100%;padding:12px;font-size:15px;font-weight:600;border:1px dashed #8fb0ff;border-radius:8px;background:transparent;color:#fff;margin-bottom:8px}'
  + '.bar{position:fixed;left:0;right:0;bottom:0;padding:12px 20px 18px;background:#0c1a6b;border-top:1px solid rgba(255,255,255,.2)}.bar>div{max-width:560px;margin:0 auto}.save{width:100%;padding:14px;font-size:17px;font-weight:700;border:0;border-radius:24px;background:#fff;color:#0c1a6b}.save:disabled{opacity:.5}#msg{margin-top:8px;min-height:20px;text-align:center}';

// The contents (addresses, user name, what is already set up) are sealed too: opened here with the key from the address.
const SCRIPT = `(function(){var $=function(s,r){return(r||document).querySelector(s)},all=function(s,r){return[].slice.call((r||document).querySelectorAll(s))};
var tabs=all('[role=tab]'),panels=all('[role=tabpanel]');
function show(id){tabs.forEach(function(t){t.setAttribute('aria-selected',String(t.dataset.tab===id))});panels.forEach(function(p){p.hidden=p.id!=='p-'+id})}
tabs.forEach(function(t){t.addEventListener('click',function(){show(t.dataset.tab)})});
var S=OrbitSeal,key=null,now=null;try{key=S.fromBase64Url(location.hash.slice(1));if(key.length===S.KEY_BYTES)now=JSON.parse(S.open(key,'tv',$('#state').textContent))}catch(e){}
if(!now){$('#f').hidden=true;$('#intro').textContent='This link is incomplete. Scan the code on the TV again.';return}
show(now.tab);all('[data-s] input,[data-s] select').forEach(function(i){if(i.type==='password'){if(i.name!=='password')i.nextElementSibling.textContent=now.set.indexOf(i.name)<0?'Not set.':'Set. Leave empty to keep it.'}else if(now.values[i.name])i.value=now.values[i.name]});
function have(name,what){var li=document.createElement('li');li.textContent=name;var sp=document.createElement('span');sp.textContent=what;li.appendChild(sp);$('#have').appendChild(li)}
now.sources.forEach(function(x){have(x[0],x[1])});
var list=$('#cards'),tpl=$('#tpl');
function kind(c){var k=$('[name=kind]',c).value;all('.m3u',c).forEach(function(e){e.hidden=k!=='m3u'});all('.xtream',c).forEach(function(e){e.hidden=k!=='xtream'})}
function card(){list.insertAdjacentHTML('beforeend',tpl.innerHTML);var c=list.lastElementChild;kind(c);$('[name=kind]',c).addEventListener('change',function(){kind(c)});$('.x',c).addEventListener('click',function(){c.remove()})}
$('#more').addEventListener('click',card);card();
function val(c,n){return $('[name='+n+']',c).value.trim()}
$('#f').addEventListener('submit',function(e){e.preventDefault();var s={};all('[data-s] input,[data-s] select').forEach(function(i){if(i.value&&i.value!==(now.values[i.name]||''))s[i.name]=i.value});
var srcs=all('.src',list).map(function(c){return{kind:val(c,'kind'),name:val(c,'name'),m3uUrl:val(c,'m3uUrl'),epgUrl:val(c,'epgUrl'),xtreamUrl:val(c,'xtreamUrl'),xtreamUser:val(c,'xtreamUser'),xtreamPass:$('[name=xtreamPass]',c).value.trim()}}).filter(function(x){return x.kind==='xtream'?x.xtreamUrl:x.m3uUrl});
var m=$('#msg'),b=$('.save'),web=/^https?:\\/\\/\\S+$/i;
if(srcs.some(function(x){return !web.test(x.kind==='xtream'?x.xtreamUrl:x.m3uUrl)})){show('iptv');m.textContent='A playlist or provider address starts with http:// or https://.';return}
if(srcs.some(function(x){return x.kind==='xtream'&&!(x.xtreamUser&&x.xtreamPass)})){show('iptv');m.textContent='An Xtream provider needs its username and password too.';return}
if(!srcs.length&&!Object.keys(s).length){m.textContent='Nothing has been changed yet.';return}
b.disabled=true;m.textContent='Sending…';
fetch('/save'+location.search,{method:'POST',headers:{'Content-Type':'text/plain'},body:S.seal(key,'phone',JSON.stringify({settings:s,sources:srcs}),crypto.getRandomValues(new Uint8Array(S.NONCE_BYTES)))}).then(function(r){if(!r.ok)throw 0;
$('#f').hidden=true;$('#intro').textContent='Sent. Your TV will say that it is saved. You can close this page; to change something else, ask the TV for a new code.'}).catch(function(){b.disabled=false;m.textContent='Could not reach the TV. The code works once and for ten minutes: if it has run out, choose New code on the TV and scan it.'})});})();`;

/** What the phone's page starts from: which tab to show, the addresses and names, which keys are set (never the keys), and the sources (names only). */
function setupState(current: Partial<Settings>, sources: Pick<IptvSource, 'name' | 'kind'>[], tab: SetupTab): string {
  const values: Record<string, string> = {}, set: string[] = [];
  for (const f of SETUP_FIELDS) {
    if (!f.secret) values[f.key] = String(current[f.key] ?? '');
    else if (current[f.key]) set.push(f.key);
  }
  return JSON.stringify({ tab, values: { ...values, serverKind: current.serverKind ?? 'jellyfin' }, set, sources: sources.map((x) => [x.name, KIND_LABEL[x.kind] ?? x.kind]) });
}

/**
 * The page the TV serves to the phone: a tabbed form (no scripts from anywhere else). Addresses and names are filled in
 * from the current settings; keys and passwords are left blank and only replaced when something is typed. IPTV
 * playlists are added as new sources; the ones already set up are listed (names only, never their addresses or logins).
 * All of that is sealed with `key`, so the page is an empty form to anyone without the QR code.
 */
export function buildSetupPage(current: Partial<Settings>, sources: Pick<IptvSource, 'name' | 'kind'>[], key: Uint8Array, nonce: Uint8Array, tab: SetupTab = 'server'): string {
  const panels = SETUP_TABS.map((t) => {
    if (t.id === 'iptv') return `<section role="tabpanel" id="p-iptv"><p>Each playlist becomes its own source on the TV. Add as many as you like.</p><ul class="have" id="have"></ul><div id="cards"></div><button type="button" class="add" id="more">+ Add another source</button></section>`;
    const rows = t.fields.map((f) => f.key === 'serverKind' ? kindSelect : field(f.key, f.label, { placeholder: f.placeholder, secret: f.secret, note: f.secret ? 'Not set.' : '' })).join('')
      + (t.id === 'server' ? field('password', 'Password (Plex: token)', { secret: true, note: 'Signs the TV in to the media server. Leave empty to stay as you are. Jellyfin, Emby and Plex keep only an access token; an Xtream password has to be kept on the TV.' }) : '');
    return `<section role="tabpanel" id="p-${t.id}" data-s>${rows}</section>`;
  }).join('');
  const bar = SETUP_TABS.map((t) => `<button type="button" role="tab" data-tab="${t.id}" aria-selected="false">${esc(t.label)}</button>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orbit TV setup</title><style>${CSS}</style></head>
<body><main><h1>Orbit TV setup</h1><p id="intro">Fill in what you want to change and press Save. Anything left empty (or a key left blank) stays as it is on the TV.</p>
<form id="f"><div class="tabs" role="tablist">${bar}</div>${panels}<div class="bar"><div><button type="submit" class="save">Save to TV</button><div id="msg"></div></div></div></form></main>
<template id="tpl">${SOURCE_CARD}</template>
<script type="text/plain" id="state">${seal(key, 'tv', setupState(current, sources, tab), nonce)}</script>
<script>${SETUP_SEAL_JS}</script>
<script>${SCRIPT}</script></body></html>`;
}

export type SetupSource = { kind: 'm3u' | 'xtream'; name: string; m3uUrl: string; epgUrl: string; xtreamUrl?: string; xtreamUser?: string; xtreamPass?: string };
export type SetupChanges = { settings: Partial<Settings>; sources: SetupSource[]; password?: string };

const str = (v: unknown) => (typeof v === 'string' && v.trim().length <= MAX_VALUE ? v.trim() : '');
const web = (v: string) => /^https?:\/\/\S+$/i.test(v);

/**
 * Turn what the phone posted into changes. Only known settings are taken, only strings, and empty values are ignored,
 * so a blank key field never wipes the saved key. A source is only taken if it has an address (and, for Xtream, a login).
 */
export function parseSetupChanges(json: string): SetupChanges {
  const none: SetupChanges = { settings: {}, sources: [] };
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return none; }
  if (!raw || typeof raw !== 'object') return none;
  const r = raw as Record<string, unknown>;
  const flat = (r.settings && typeof r.settings === 'object' ? r.settings : r) as Record<string, unknown>; // a bare object is the older, settings-only form
  const settings: Record<string, string> = {};
  for (const f of SETUP_FIELDS) {
    if (f.key === 'serverKind') continue; // validated below
    const t = str(flat[f.key]);
    if (t) settings[f.key] = t;
  }
  if (typeof flat.serverKind === 'string' && (SERVER_KINDS as string[]).includes(flat.serverKind)) settings.serverKind = flat.serverKind;
  // Left exactly as typed (a password may start or end with a space); empty means "do not sign in".
  const pw = flat.password;
  const password = typeof pw === 'string' && pw.length > 0 && pw.length <= MAX_VALUE ? pw : undefined;
  const sources: SetupSource[] = [];
  for (const x of Array.isArray(r.sources) ? r.sources.slice(0, MAX_SOURCES) : []) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const name = str(o.name);
    if (o.kind === 'xtream') {
      const url = str(o.xtreamUrl), user = str(o.xtreamUser), pass = str(o.xtreamPass);
      if (web(url) && user && pass) sources.push({ kind: 'xtream', name: name || 'Xtream provider', m3uUrl: '', epgUrl: '', xtreamUrl: url, xtreamUser: user, xtreamPass: pass });
    } else if (o.kind === 'm3u') {
      const url = str(o.m3uUrl), epg = str(o.epgUrl);
      if (web(url)) sources.push({ kind: 'm3u', name: name || nameFromUrl(url), m3uUrl: url, epgUrl: web(epg) ? epg : '' });
    }
  }
  return { settings: settings as Partial<Settings>, sources, ...(password ? { password } : {}) };
}

/** Just the settings part of what the phone posted. */
export const parseSetup = (json: string): Partial<Settings> => parseSetupChanges(json).settings;
