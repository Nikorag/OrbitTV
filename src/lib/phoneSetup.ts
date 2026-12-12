import type { Settings } from './storage';

/** The settings a phone can fill in. Passwords stay on the TV (signing in needs the server), so they are not offered. */
export type SetupField = { key: keyof Settings & string; label: string; placeholder?: string; secret?: boolean };

export const SETUP_FIELDS: SetupField[] = [
  { key: 'jfUrl', label: 'Media server address', placeholder: 'http://192.168.1.10:8096' },
  { key: 'jfUser', label: 'Media server username' },
  { key: 'm3uUrl', label: 'Playlist URL (M3U)', placeholder: 'https://example.com/playlist.m3u' },
  { key: 'epgUrl', label: 'Guide URL (XMLTV)', placeholder: 'https://example.com/guide.xml' },
  { key: 'xtreamUrl', label: 'Xtream server', placeholder: 'http://provider.example.com:8080' },
  { key: 'xtreamUser', label: 'Xtream username' },
  { key: 'xtreamPass', label: 'Xtream password', secret: true },
  { key: 'tmdbKey', label: 'TMDB API key', secret: true },
  { key: 'radarrUrl', label: 'Radarr address', placeholder: 'http://192.168.1.10:7878' },
  { key: 'radarrKey', label: 'Radarr API key', secret: true },
  { key: 'sonarrUrl', label: 'Sonarr address', placeholder: 'http://192.168.1.10:8989' },
  { key: 'sonarrKey', label: 'Sonarr API key', secret: true },
  { key: 'seerrUrl', label: 'Seerr address', placeholder: 'http://192.168.1.10:5055' },
  { key: 'seerrKey', label: 'Seerr API key', secret: true },
];

const MAX_VALUE = 2000;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * The page the TV serves to the phone: a plain form (no scripts from anywhere else). Addresses and names are filled in
 * from the current settings; keys and passwords are left blank and only replaced when something is typed.
 */
export function buildSetupPage(current: Partial<Settings>): string {
  const rows = SETUP_FIELDS.map((f) => {
    const value = f.secret ? '' : String(current[f.key] ?? '');
    const note = f.secret ? (current[f.key] ? 'Set. Leave empty to keep it.' : 'Not set.') : '';
    return `<label>${esc(f.label)}<input name="${f.key}" value="${esc(value)}" placeholder="${esc(f.placeholder ?? '')}" type="${f.secret ? 'password' : 'text'}" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off">${note ? `<small>${esc(note)}</small>` : ''}</label>`;
  }).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orbit TV setup</title>
<style>body{margin:0;padding:20px;background:#0c1a6b;color:#fff;font:16px system-ui,sans-serif}main{max-width:560px;margin:0 auto}h1{font-size:24px;margin:0 0 4px}p{margin:0 0 18px;opacity:.8}label{display:block;margin:0 0 14px;font-weight:600}input{display:block;box-sizing:border-box;width:100%;margin-top:6px;padding:12px;font-size:16px;border:1px solid #8fb0ff;border-radius:8px;background:rgba(255,255,255,.12);color:#fff}small{display:block;margin-top:4px;font-weight:400;opacity:.7}button{width:100%;padding:14px;font-size:17px;font-weight:700;border:0;border-radius:24px;background:#fff;color:#0c1a6b}#msg{margin-top:14px;min-height:22px;text-align:center}</style></head>
<body><main><h1>Orbit TV setup</h1><p>Fill in what you want to change and press Save. Anything left empty (or a key left blank) stays as it is on the TV.</p>
<form id="f">${rows}<button type="submit">Save to TV</button><div id="msg"></div></form></main>
<script>document.getElementById('f').addEventListener('submit',function(e){e.preventDefault();var o={};new FormData(e.target).forEach(function(v,k){o[k]=v});var m=document.getElementById('msg');m.textContent='Saving…';fetch('/save'+location.search,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)}).then(function(r){if(!r.ok)throw 0;m.textContent='Saved. You can close this page.'}).catch(function(){m.textContent='Could not reach the TV. Scan the code again.'})});</script></body></html>`;
}

/**
 * Turn what the phone posted into settings changes. Only known fields are taken, only strings, and empty values are
 * ignored, so a blank key field never wipes the saved key.
 */
export function parseSetup(json: string): Partial<Settings> {
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return {}; }
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const f of SETUP_FIELDS) {
    const v = (raw as Record<string, unknown>)[f.key];
    if (typeof v !== 'string') continue;
    const t = v.trim();
    if (t && t.length <= MAX_VALUE) out[f.key] = t;
  }
  return out as Partial<Settings>;
}
