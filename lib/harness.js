// harness.js — the layer above every prototype: user switcher, comment mode,
// pins and threads, agent status, live reload. Injected by the wf server.
// Lives in a shadow root so it never inherits or leaks prototype styles.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (url, opts = {}) => {
  const res = await fetch(url, { ...opts, headers: { 'content-type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
};
const screenKey = (p = location.pathname) => (p.endsWith('/') ? `${p}index.html` : /\.[a-z]+$/i.test(p) ? p : `${p}.html`);
const dur = (from, to = Date.now()) => { const s = Math.max(0, Math.round((new Date(to) - new Date(from)) / 1000)); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`; };
const clock = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const hostOf = (c) => c.host || (/\(embedded in (\/[^)\s]*)\)/.exec(c.title || '') || [])[1] || null;
// The few bits of Markdown changelog lines use: **bold** and `code`. Escaped first.
const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
// localStorage that never throws (private windows, blocked storage).
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
// Speech-bubble cursor for comment mode (hotspot at the tail tip).
const BUBBLE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><path d="M3 25V7a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H9z" fill="#5850EC" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M9 10h12M9 14h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>')}") 3 25, crosshair`;
const ago = (d) => { const s = (Date.now() - new Date(d)) / 1000; if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`; return `${Math.floor(s / 86400)}d ago`; };
const STATUS = { open: 'Open', queued: 'Waiting for agent', working: 'Agent working', resolved: 'Resolved' };
const I = {
  x: 'M6 6l12 12M18 6L6 18', chev: 'M6 9l6 6 6-6', comment: 'M4 5h16v11H9l-5 4z', cursor: 'M5 3l14 7-6 2-2 6z', users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.8-3.5 3.3-5 6.5-5s5.7 1.5 6.5 5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 15c2 .6 3.2 2.2 3.5 5',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9.5h.01', copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', more: 'M5 12h.01M12 12h.01M19 12h.01', check: 'M5 12.5l4.5 4.5L19 7', agent: 'M5 8.5h14v10.5H5zM12 8.5V5M12 3.5h.01M9 13h.01M15 13h.01M9.5 16h5M3 12.5v3M21 12.5v3', send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z', refresh: 'M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4',
};
// Wireframe themes: each only swaps the --wf-* colour tokens in wf.css (see its themes block).
// The harness itself never follows them, so the tool always looks the same.
// sw: paper, fill, line, ink, for the swatch strip in the menu.
const THEMES = [
  { id: 'paper', name: 'Paper', note: 'Warm grey', sw: { light: ['#F7F6F2', '#EFEDE6', '#8A887F', '#1C1C1A'], dark: ['#1B1A18', '#2E2D29', '#75736B', '#ECEAE3'] } },
  { id: 'sage', name: 'Sage', note: 'Green-grey', sw: { light: ['#F3F7F3', '#E8EFE9', '#7E9184', '#1E2A22'], dark: ['#161E1A', '#26312B', '#66786C', '#E3EDE5'] } },
  { id: 'graphite', name: 'Graphite', note: 'Cool grey', sw: { light: ['#F5F6F8', '#ECEEF2', '#868D9B', '#1A1D24'], dark: ['#17191E', '#282C35', '#697080', '#E6E9EF'] } },
  { id: 'lilac', name: 'Lilac', note: 'Violet-grey', sw: { light: ['#F7F5FB', '#EFECF5', '#8D86A0', '#241D33'], dark: ['#1A1622', '#2D2739', '#756D89', '#ECE7F6'] } },
];
const MODES = [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']];
const DARK_MQ = matchMedia('(prefers-color-scheme: dark)');
const readTheme = (key) => { try { const t = JSON.parse(store.get(key) || 'null'); if (t && THEMES.some((x) => x.id === t.theme) && MODES.some(([m]) => m === t.mode)) return t; } catch {} return null; };
const resolveMode = (mode) => (mode === 'system' ? (DARK_MQ.matches ? 'dark' : 'light') : mode);
const applyTheme = (t) => {
  const el = document.documentElement;
  el.dataset.wfTheme = t.theme;
  el.dataset.wfMode = resolveMode(t.mode);
};
// Before the project loads, paint with the theme used last on this server so pages don't flash.
applyTheme(readTheme('wf:theme:last') || { theme: 'paper', mode: 'light' });
const SPOTS = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'];
const DOTS = '<svg class="dots" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01"/></svg>';
// The Wireframe mark for the toolbar: the logo’s header, sidebar and content blocks without its dark tile (site/logo-mark.svg).
const LOGO = (s = 22) => `<svg class="logo" viewBox="12 12 40 40" width="${s}" height="${s}" aria-hidden="true"><rect x="12" y="13" width="40" height="9" rx="4.5" fill="#4a6cff"/><rect x="12" y="26" width="13" height="25" rx="4.5" fill="#2a9ba3"/><rect x="29" y="26" width="23" height="25" rx="4.5" fill="#45c75b"/></svg>`;
const THEME_IC = (s = 15) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>`;
const ic = (n, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[n]}"/></svg>`;

const STYLES = `
/* The tool is deep, saturated indigo so it never reads as part of the greyscale wireframe under it.
   --bg toolbar, --surf popovers and panels, --fill raised and hover, --paper inset; --ink is text. */
:host { all: initial; --bg:#1B1F4B; --surf:#232860; --fill:#2E3474; --fill2:#383F86; --paper:#1B1F4B; --ink:#F1F2FF; --ink2:#CDD1F2; --muted:#A9AFE0; --line:#5A62A8; --div:#3D4488;
  --agent:#5EEAD4; --agent-bg:#0F766E; --agent-soft:rgba(94,234,212,.16); --agent-ink:#99F6E4; --cmt:#A5B4FC; --cmt-bg:#5850EC; --cmt-soft:rgba(165,180,252,.16); --cmt-ink:#C7D2FE;
  --shadow:0 12px 32px rgba(6,8,32,.5);
  font: 13px/1.45 Inter, system-ui, -apple-system, 'Segoe UI', sans-serif; color: var(--ink); }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; cursor: pointer; }
.mono { font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace; font-size: 11px; }
.bar { position: fixed; z-index: 2147483000; display: flex; align-items: center; gap: 4px; background: var(--bg); border: 1px solid var(--line); color: #fff; border-radius: 26px; padding: 5px; box-shadow: 0 6px 20px rgba(6,8,32,.35); max-width: calc(100vw - 24px); }
.pos-tl { left: 16px; top: 16px; } .pos-tc { left: 50%; top: 16px; transform: translateX(-50%); } .pos-tr { right: 16px; top: 16px; }
.pos-bl { left: 16px; bottom: 16px; } .pos-bc { left: 50%; bottom: 16px; transform: translateX(-50%); } .pos-br { right: 16px; bottom: 16px; }
.bar.dragging { box-shadow: 0 14px 36px rgba(0,0,0,.3); cursor: grabbing; }
.bar .grip { display: inline-flex; align-items: center; gap: 2px; padding: 0 6px 0 2px; color: #fff; cursor: grab; touch-action: none; user-select: none; }
.bar .grip .dots { color: rgba(255,255,255,.5); } .bar .grip:hover .dots { color: #fff; }
.bar.dragging .grip { cursor: grabbing; }
.bar button.mini { width: 30px; height: 30px; padding: 0; justify-content: center; background: rgba(255,255,255,.1); }
.bar button.expand { width: 38px; height: 38px; padding: 0; justify-content: center; }
.bar.min .grip { padding: 0 0 0 4px; height: 38px; }
.bar button { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; padding: 6px 12px; border-radius: 20px; font: 500 13px Inter, system-ui, sans-serif; white-space: nowrap; color: #fff; }
.bar button:hover { background: rgba(255,255,255,.12); }
.bar button:focus-visible { outline: 2px solid #5EEAD4; outline-offset: 1px; }
.bar button.on { background: var(--ink); color: var(--cmt-bg); } .bar button.on[data-a="browse"] { color: var(--bg); }
.bar .user { padding-left: 4px; border: 1.5px solid transparent; } .bar .user:hover, .bar .user:focus-visible { border-color: rgba(255,255,255,.35); }
/* Icon-only toolbar buttons name themselves in a tooltip on hover or keyboard focus; below the bar when it sits at the top. */
.bar button[data-tip] { position: relative; } .bar button.open[data-tip]::after { display: none; }
.bar button.ico { position: relative; width: 34px; height: 34px; padding: 0; justify-content: center; gap: 0; }
.bar button.ico .count { position: absolute; top: -3px; right: -5px; font-size: 10px; line-height: 16px; padding: 0 5px; }
.bar button[data-tip]:hover::after, .bar button[data-tip]:focus-visible::after { content: attr(data-tip); position: absolute; left: 50%; bottom: calc(100% + 10px); transform: translateX(-50%); background: var(--surf); color: var(--ink); border: 1px solid var(--line); box-shadow: var(--shadow); border-radius: 6px; padding: 5px 9px; font: 500 12px Inter, system-ui, sans-serif; white-space: pre; pointer-events: none; z-index: 1; }
.bar.top button[data-tip]:hover::after, .bar.top button[data-tip]:focus-visible::after { bottom: auto; top: calc(100% + 10px); }
.bar button.agent[data-tip]::after { white-space: normal; width: max-content; max-width: 260px; text-align: center; }
.bar .av { width: 24px; height: 24px; border-radius: 50%; background: var(--cmt-bg); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; }
.bar .mark { display: inline-flex; align-items: center; padding: 0 6px 0 8px; color: #fff; }
.uhead .logo { flex: none; }
.bar .sep { width: 1px; height: 20px; background: rgba(255,255,255,.2); margin: 0 2px; }
.bar .agent { font-size: 12px; opacity: .92; }
.dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex: none; }
/* The agent button: a robot head with its status as a dot at the corner. */
.agico { position: relative; display: inline-flex; } .agico .dot { position: absolute; right: -3px; bottom: -2px; box-shadow: 0 0 0 2px var(--bg); } .agico .dot.off { background: var(--bg); }
.dot.listen { background: #9BD3A4; } .dot.work { background: #5EEAD4; animation: pulse 1.2s infinite; } .dot.off { border: 1.5px solid #A8A69E; } .dot.wait { background: #A5B4FC; }
@keyframes pulse { 50% { opacity: .35; } }
.count { background: var(--cmt-bg); color: #fff; border-radius: 9px; font-size: 11px; font-weight: 700; padding: 0 6px; }
kbd { font: 10px 'JetBrains Mono', monospace; opacity: .6; }

.hl { position: fixed; z-index: 2147482990; pointer-events: none; border: 2px dashed var(--cmt-bg); border-radius: 4px; background: rgba(88,80,236,.06); display: none; }
.hl .tag { position: absolute; top: -20px; left: -2px; background: var(--cmt-bg); color: #fff; font: 10px 'JetBrains Mono', monospace; padding: 2px 6px; border-radius: 4px; white-space: nowrap; }
.pins { position: fixed; inset: 0; pointer-events: none; z-index: 2147482995; }
.pin { position: fixed; pointer-events: auto; width: 28px; height: 28px; border-radius: 50% 50% 50% 0; background: var(--cmt-bg); color: #fff; font-size: 12px; font-weight: 700; display: flex; align-items: center; justify-content: center; border: 2px solid #fff; box-shadow: 0 1px 0 rgba(0,0,0,.25); transform: translate(-4px, -24px); cursor: pointer; }
.pin.working, .pin.queued.watching { background: var(--agent-bg); }
.pin.working { animation: ring 1.6s ease-out infinite; } .pin.working svg { animation: spin 1.4s linear infinite; }
@keyframes ring { 0% { box-shadow: 0 0 0 0 rgba(74,111,232,.55); } 100% { box-shadow: 0 0 0 12px rgba(74,111,232,0); } }
@keyframes spin { to { transform: rotate(360deg); } }
.spin { width: 12px; height: 12px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: spin .9s linear infinite; flex: none; display: inline-block; }
.act { border: 1.5px solid var(--agent); background: var(--agent-soft); border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; color: var(--agent-ink); font-size: 13px; }
.act.wait { border-style: dashed; }
.act.done { border-color: var(--div); background: var(--paper); color: var(--ink2); }
.act .ahead { display: flex; align-items: center; gap: 8px; font-weight: 600; }
.act .ahead .t { margin-left: auto; font: 500 11px 'JetBrains Mono', monospace; }
.act .where { font-size: 12px; color: var(--ink2); line-height: 1.4; } .act .where code { font: 11px 'JetBrains Mono', monospace; background: rgba(255,255,255,.1); padding: 0 4px; border-radius: 3px; word-break: break-all; }
.act ol { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 2px; max-height: 132px; overflow: auto; font: 11.5px/1.45 'JetBrains Mono', monospace; color: var(--ink2); }
.act ol li { display: flex; gap: 8px; } .act ol li span { color: var(--muted); flex: none; } .act ol li:last-child { color: var(--agent-ink); font-weight: 600; }
.act.done ol li:last-child { color: var(--ink2); font-weight: 400; }
.act summary { cursor: pointer; font-size: 12px; }
.bar .agent.busy { background: var(--agent-bg); opacity: 1; }
.bar .agent.busy:hover { background: #0D9488; }
.pin.resolved { background: var(--surf); color: var(--muted); border-color: var(--line); }
.pin:focus-visible { outline: 2px solid var(--agent); }

.card { position: fixed; z-index: 2147483001; width: 380px; max-width: calc(100vw - 24px); background: var(--surf); border: 1.5px solid var(--cmt); border-radius: 12px; box-shadow: var(--shadow); padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.card.thread { border-color: var(--line); max-height: 70vh; overflow: auto; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { background: var(--fill); color: var(--ink2); border-radius: 4px; padding: 2px 6px; font: 11px 'JetBrains Mono', monospace; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chip.as { background: var(--agent-soft); color: var(--agent-ink); }
label.lbl { font-weight: 600; font-size: 13px; }
textarea { font: 14px/1.45 Inter, system-ui, sans-serif; width: 100%; min-height: 76px; resize: vertical; border: 1.5px solid var(--line); border-radius: 8px; padding: 10px; color: var(--ink); background: var(--paper); }
textarea::placeholder { color: var(--muted); }
textarea:focus { outline: none; border: 2px solid var(--cmt); }
.send { display: flex; align-items: center; gap: 10px; background: var(--agent-soft); border-radius: 8px; padding: 10px 12px; cursor: pointer; }
.send input { width: 18px; height: 18px; accent-color: var(--agent-bg); margin: 0; flex: none; }
.send b { color: var(--agent-ink); display: block; } .send span span { font-size: 12px; color: var(--ink2); }
.row { display: flex; align-items: center; gap: 8px; }
.row.end { justify-content: flex-end; } .row.between { justify-content: space-between; }
.btn { all: unset; cursor: pointer; border: 1.5px solid var(--line); border-radius: 6px; padding: 6px 12px; font: 500 13px Inter, system-ui, sans-serif; display: inline-flex; gap: 6px; align-items: center; }
.btn:hover { background: var(--fill); }
.btn.pri { background: var(--cmt); border-color: var(--cmt); color: #1B1F4B; font-weight: 600; } .btn.pri:hover { background: #B9C4FD; } .btn.agent { background: var(--agent-bg); border-color: var(--agent-bg); color: #fff; } .btn.agent:hover { background: #0D9488; } .btn.ghost:hover { background: none; } .btn.ghost { border-color: transparent; text-decoration: underline; padding: 6px 4px; }
.btn:focus-visible { outline: 2px solid var(--agent); outline-offset: 2px; }
.btn[disabled] { opacity: .5; cursor: default; }
.x { all: unset; cursor: pointer; width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; } .x:hover { background: var(--fill); }
.status { font: 11px 'JetBrains Mono', monospace; border-radius: 4px; padding: 1px 6px; background: var(--fill); }
.status.working, .status.queued { background: var(--agent-soft); color: var(--agent-ink); } .status.open { background: var(--cmt-soft); color: var(--cmt-ink); }
.msg { font-size: 14px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
.reply { border-radius: 8px; padding: 8px 10px; font-size: 13px; line-height: 1.45; background: var(--fill); white-space: pre-wrap; overflow-wrap: anywhere; }
.reply.agent { background: var(--agent-soft); } .reply b { color: var(--ink); } .reply.agent b { color: var(--agent-ink); }
.meta { font-size: 12px; color: var(--muted); }
.atts { display: flex; flex-wrap: wrap; gap: 8px; } .atts[hidden] { display: none; }
.att { position: relative; width: 64px; height: 64px; border: 1.5px solid var(--line); border-radius: 6px; background: var(--fill); display: flex; align-items: center; justify-content: center; }
.att img { width: 100%; height: 100%; object-fit: cover; border-radius: 4px; display: block; } .att.busy img { opacity: .45; } .att.busy .spin { position: absolute; color: var(--ink2); }
.att .rm { all: unset; cursor: pointer; position: absolute; top: -8px; right: -8px; width: 20px; height: 20px; border-radius: 50%; background: var(--ink); color: var(--bg); display: flex; align-items: center; justify-content: center; } .att .rm:focus-visible { outline: 2px solid var(--agent); }
textarea.drop { border: 2px dashed var(--cmt); background: var(--cmt-soft); }
.imgs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; } .imgs a { display: block; border: 1.5px solid var(--div); border-radius: 6px; overflow: hidden; line-height: 0; } .imgs a:hover { border-color: var(--line); } .imgs a:focus-visible { outline: 2px solid var(--agent); }
.imgs img { max-width: 100%; max-height: 180px; display: block; } .pc .imgs img { max-height: 72px; }

.scrim { position: fixed; inset: 0; z-index: 2147483002; background: rgba(10,12,40,.55); display: flex; align-items: center; justify-content: center; padding: 16px; }
.uhead { background: var(--agent-bg); color: #fff; padding: 10px 18px; display: flex; align-items: center; gap: 12px; font-size: 13px; }
.uhead b { font: 600 12px 'JetBrains Mono', monospace; letter-spacing: .04em; }
.uhead .x { color: #fff; margin-left: auto; } .uhead .x:hover { background: rgba(255,255,255,.15); }
.ulist h2 { font: 700 24px/1.1 'Space Grotesk', Inter, sans-serif; margin: 0 0 2px; } .ulist p { margin: 0 0 8px; color: var(--ink2); }
.cur { font: 10px 'JetBrains Mono', monospace; color: var(--agent-ink); background: var(--agent-soft); border-radius: 4px; padding: 1px 5px; }
.k { font: 500 10.5px 'JetBrains Mono', monospace; color: var(--muted); letter-spacing: .06em; text-transform: uppercase; }

.panel { position: fixed; width: min(440px, calc(100vw - 24px)); max-height: min(640px, calc(100vh - 96px)); z-index: 2147483001; background: var(--surf); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow); overflow: hidden; color: var(--ink); display: flex; flex-direction: column; }
.phead { padding: 16px 18px; border-bottom: 1px solid var(--div); display: flex; align-items: center; gap: 10px; } .phead h2 { margin: 0; font: 600 18px 'Space Grotesk', Inter, sans-serif; flex: 1; }
.pfilter { display: flex; gap: 6px; padding: 10px 18px; border-bottom: 1px solid var(--div); flex-wrap: wrap; }
.pfilter button { all: unset; cursor: pointer; font-size: 12px; padding: 3px 10px; border-radius: 12px; border: 1px solid var(--div); } .pfilter button.on { background: var(--ink); color: var(--bg); border-color: var(--ink); }
.plist { flex: 1; overflow: auto; padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; }
.pc .reply { font-size: 13px; } .pc .when { font: 10px 'JetBrains Mono', monospace; color: var(--muted); margin-left: 6px; font-weight: 400; }
.pc .acts { display: flex; gap: 12px; flex-wrap: wrap; } .pc .lnk { all: unset; cursor: pointer; font-size: 12px; text-decoration: underline; color: var(--ink2); } .pc .lnk:focus-visible { outline: 2px solid var(--agent); }
.psearch { padding: 10px 18px 0; } .psearch input { all: unset; box-sizing: border-box; width: 100%; border: 1.5px solid var(--div); border-radius: 8px; padding: 7px 10px; font-size: 13px; background: var(--paper); color: var(--ink); } .psearch input:focus { border-color: var(--ink); }
.pc { all: unset; box-sizing: border-box; cursor: pointer; border: 1.5px solid var(--div); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; } .pc:hover { border-color: var(--line); } .pc:focus-visible { outline: 2px solid var(--agent); }
.empty { color: var(--muted); text-align: center; padding: 40px 10px; }
.toast { position: fixed; z-index: 2147483003; left: 50%; top: 52px; transform: translateX(-50%); background: var(--surf); border: 1px solid var(--line); box-shadow: var(--shadow); color: #fff; padding: 10px 14px; border-radius: 8px; font-size: 13px; max-width: min(520px, 92vw); }
.menu { position: fixed; z-index: 2147483002; background: var(--surf); color: var(--ink); border: 1px solid var(--line); border-radius: 8px; padding: 4px 0; min-width: 220px; box-shadow: var(--shadow); }
.umenu { position: fixed; z-index: 2147483002; width: min(400px, calc(100vw - 24px)); background: var(--surf); color: var(--ink); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow); display: flex; flex-direction: column; }
.umenu .caret { position: absolute; width: 12px; height: 12px; background: var(--surf); transform: rotate(45deg); }
.umenu.up .caret { bottom: -7px; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); background: var(--paper); }
.umenu.down .caret { top: -7px; border-left: 1px solid var(--line); border-top: 1px solid var(--line); }
.umenu .uh { padding: 12px 14px 8px; display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; } .umenu .uh b { font-size: 13px; } .umenu .uh.first b { font-size: 15px; width: 100%; }
.umenu .uh span { font-size: 12px; color: var(--muted); } .umenu .uh .n { font: 11px 'JetBrains Mono', monospace; }
.umenu .ul { padding: 0 6px 6px; display: flex; flex-direction: column; gap: 2px; overflow-y: auto; min-height: 0; }
.urow { border-radius: 8px; } .urow:hover, .urow:focus-within { background: var(--fill); }
.urow .um { all: unset; box-sizing: border-box; cursor: pointer; width: 100%; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 8px; border-radius: 8px; }
.urow .um:focus-visible { outline: 2px solid var(--agent); outline-offset: -2px; }
.urow .av { width: 32px; height: 32px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; background: var(--fill); border: 1.5px solid var(--line); }
.urow.me .av { background: var(--agent-bg); border-color: var(--agent-bg); color: #fff; }
.urow .t { flex: 1; min-width: 0; display: flex; flex-direction: column; } .urow .t b { font-size: 14px; } .urow .t span { font-size: 12px; color: var(--muted); }
.urow .t b, .urow .t span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.utip { position: fixed; z-index: 2147483003; width: min(300px, calc(100vw - 24px)); padding: 12px 14px; background: var(--surf); color: var(--ink); border: 1px solid var(--line); border-radius: 10px; box-shadow: var(--shadow); display: flex; flex-direction: column; gap: 10px; font-size: 13px; line-height: 1.45; pointer-events: none; }
.utip .mono { color: var(--muted); }
.utip .tags { display: flex; flex-wrap: wrap; gap: 6px; }
.utip .tag { font-size: 12px; color: var(--ink2); border: 1px solid var(--div); background: var(--fill); border-radius: 12px; padding: 3px 9px; } .utip .tag b { font-weight: 600; color: var(--ink); }
.tmenu { position: fixed; z-index: 2147483002; width: min(340px, calc(100vw - 24px)); background: var(--surf); color: var(--ink); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow); display: flex; flex-direction: column; }
.tmenu .th { padding: 12px 14px 8px; display: flex; flex-direction: column; gap: 2px; } .tmenu .th b { font-size: 14px; } .tmenu .th span { font-size: 12px; color: var(--muted); }
.tmenu .tl { padding: 4px 8px; display: flex; flex-direction: column; gap: 2px; }
.trow { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px; border-radius: 8px; border: 1.5px solid transparent; }
.trow:hover, .trow[aria-checked="true"] { background: var(--fill); } .trow[aria-checked="true"] { border-color: var(--agent); } .trow:focus-visible { outline: 2px solid var(--agent); }
.trow .sw { display: inline-flex; border-radius: 6px; overflow: hidden; border: 1px solid var(--div); flex: none; } .trow .sw i { width: 16px; height: 28px; display: block; }
.trow .t { display: flex; flex-direction: column; min-width: 0; } .trow .t b { font-size: 13px; } .trow .t span { font-size: 12px; color: var(--muted); }
.trow .ck { margin-left: auto; display: none; } .trow[aria-checked="true"] .ck { display: inline-flex; }
.tmode { display: flex; align-items: center; gap: 10px; padding: 10px 14px 14px; border-top: 1px solid var(--div); margin-top: 6px; } .tmode .lbl { display: flex; flex-direction: column; } .tmode .lbl b { font-weight: 500; } .tmode .lbl span { font-size: 12px; color: var(--muted); }
.seg { margin-left: auto; display: inline-flex; border: 1.5px solid var(--line); border-radius: 6px; overflow: hidden; flex: none; }
.seg button { all: unset; cursor: pointer; height: 30px; padding: 0 12px; font: 500 12px Inter, system-ui, sans-serif; display: inline-flex; align-items: center; } .seg button + button { border-left: 1.5px solid var(--line); }
.seg button[aria-pressed="true"] { background: var(--ink); color: var(--bg); } .seg button:focus-visible { outline: 2px solid var(--agent); outline-offset: -3px; }
.bar .theme.open, .bar .threads.open { background: var(--ink); color: var(--bg); }
/* Only one thing looks selected: while a toolbar popover is open, Browse drops its highlight. */
.bar:has(.open) button[data-a="browse"].on { background: none; color: #fff; } .bar:has(.open) button[data-a="browse"].on:hover { background: rgba(255,255,255,.12); }
.umenu .uf { display: flex; gap: 14px; flex-wrap: wrap; padding: 8px 14px; border-top: 1px solid var(--div); background: var(--paper); border-radius: 0 0 11px 11px; font: 11px 'JetBrains Mono', monospace; color: var(--muted); }
.umenu .none { padding: 24px 14px; color: var(--muted); text-align: center; }
.bar .user.open { background: var(--ink); color: var(--bg); border-color: var(--ink); } .bar .user.open svg { transform: rotate(180deg); }
.menu button { all: unset; box-sizing: border-box; cursor: pointer; display: block; width: 100%; padding: 8px 12px; font-size: 13px; } .menu button:hover, .menu button:focus-visible { background: var(--fill); }
.upd { position: fixed; left: 50%; bottom: 64px; transform: translateX(-50%); z-index: 2147483000; display: flex; align-items: center; gap: 4px; background: var(--surf); color: var(--ink); border: 1px solid var(--line); border-radius: 22px; padding: 4px 4px 4px 12px; box-shadow: var(--shadow); max-width: calc(100vw - 24px); font-size: 13px; }
.upd .t { display: inline-flex; align-items: center; gap: 8px; min-width: 0; } .upd .t span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.upd .new { font: 700 10px 'JetBrains Mono', monospace; letter-spacing: .06em; background: var(--cmt); color: var(--bg); border-radius: 4px; padding: 2px 5px; flex: none; }
.upd .go { all: unset; cursor: pointer; font-weight: 600; padding: 5px 10px; border-radius: 16px; white-space: nowrap; text-decoration: underline; text-underline-offset: 2px; } .upd .go:hover { background: var(--fill); }
.upd .go:focus-visible, .upd .x:focus-visible { outline: 2px solid var(--agent); outline-offset: 1px; }
.upd .x { border-radius: 50%; flex: none; }
.news { width: min(620px, 100%); max-height: calc(100vh - 32px); background: var(--surf); color: var(--ink); border: 1px solid var(--line); box-shadow: var(--shadow); border-radius: 14px; display: flex; flex-direction: column; overflow: hidden; }
.news .uhead { background: var(--bg); border-bottom: 1px solid var(--div); }
.nbody { overflow: auto; padding: 22px 24px 26px; display: flex; flex-direction: column; gap: 18px; }
.nbody h2 { font: 700 24px/1.15 'Space Grotesk', Inter, sans-serif; margin: 0; } .nbody > p { margin: -8px 0 0; color: var(--ink2); font-size: 14px; }
.how { background: var(--fill); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }
.how .cmd { display: flex; align-items: center; gap: 8px; } .how code.big { flex: 1; font: 600 15px 'JetBrains Mono', monospace; background: var(--paper); border-radius: 8px; padding: 9px 12px; }
.how p { margin: 0; font-size: 13px; color: var(--ink2); } .how details { font-size: 12px; color: var(--ink2); } .how details summary { cursor: pointer; }
.how pre { margin: 8px 0 0; font: 11.5px/1.6 'JetBrains Mono', monospace; background: var(--fill); border-radius: 6px; padding: 8px 10px; white-space: pre-wrap; word-break: break-all; } .how pre, .how p code { background: var(--paper); }
.rel { display: flex; flex-direction: column; gap: 6px; } .rel h3 { margin: 0; font: 600 16px 'Space Grotesk', Inter, sans-serif; display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.rel h3 .k { font-weight: 400; } .rel .cur { font-size: 10px; }
.rel ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 5px; font-size: 13.5px; line-height: 1.5; }
.rel code, .how p code { font: 12px 'JetBrains Mono', monospace; background: var(--fill); padding: 0 4px; border-radius: 3px; }
.older summary { cursor: pointer; font-size: 13px; color: var(--ink2); } .older[open] summary { margin-bottom: 12px; } .older .rel + .rel { margin-top: 14px; }
.mode-hint { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 2147483000; background: var(--cmt-bg); color: #fff; padding: 6px 14px; border-radius: 16px; font-size: 12px; font-weight: 500; }
`;

class Harness {
  constructor() {
    this.host = document.createElement('wf-harness');
    this.host.style.cssText = 'position:static';
    this.root = this.host.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${STYLES}</style><div class="pins"></div><div class="hl"><span class="tag"></span></div><div class="layer"></div><div class="bar" role="toolbar" aria-label="Wireframe harness"></div>`;
    document.documentElement.appendChild(this.host);
    // The toolbar floats over the prototype; no space is reserved for it. It can be dragged to
    // one of six spots and minimised to a chip (H); both are remembered per project.
    // Inside an iframe (an embedded app) the top window owns the toolbar and user
    // switcher; this frame only follows its comment mode and shows its own pins.
    try { this.embedded = window.self !== window.top; } catch { this.embedded = true; }
    this.$ = (s) => this.root.querySelector(s);
    this.mode = 'browse';
    this.comments = [];
    this.users = [];
    this.agent = {};
    this.sendPref = localStorage.getItem('wf:sendToAgent') !== 'false';
    this.showResolved = false;
  }

  async start() {
    const [project, users, comments] = await Promise.all([api('/_wf/api/project'), api('/_wf/api/users'), api('/_wf/api/comments')]);
    this.project = project.name;
    this.version = project.version;
    this.isLibrary = !!project.library;
    this.users = users;
    this.comments = comments;
    this.userKey = `wf:${this.project}:user`;
    this.barKey = `wf:${this.project}:bar`;
    this.themeKey = `wf:${this.project}:theme`;
    this.setTheme(readTheme(this.themeKey) || readTheme('wf:theme:last') || { theme: 'paper', mode: 'light' }, { save: false, broadcast: false });
    DARK_MQ.addEventListener?.('change', () => { if (this.theme.mode === 'system') applyTheme(this.theme); });
    addEventListener('storage', (e) => { if (e.key === this.themeKey) { const t = readTheme(this.themeKey); if (t) this.setTheme(t, { save: false, broadcast: false }); } });
    try {
      const b = JSON.parse(store.get(this.barKey) || '{}'), p = b.pos;
      const free = p && /^[lr]$/.test(p.h) && /^[tb]$/.test(p.v) && Number.isFinite(p.dx) && Number.isFinite(p.dy);
      this.barPos = SPOTS.includes(p) || free ? p : 'bc';
      this.barMin = !!b.min;
    } catch { this.barPos = 'bc'; this.barMin = false; }
    addEventListener('resize', () => this.placeBar());
    this.channel = 'BroadcastChannel' in window ? new BroadcastChannel(`wf-harness:${this.project}`) : null;
    if (this.channel) this.channel.onmessage = (e) => this.onChannel(e.data || {});
    if (this.embedded) this.channel?.postMessage({ type: 'hello' });
    this.renderBar();
    this.renderPins();
    this.events();
    this.keys();
    this.track();
    if (!this.embedded && !this.isLibrary && users.length && !localStorage.getItem(this.userKey)) this.openUsers(true);
    const keep = sessionStorage.getItem(`wf:thread:${screenKey()}`);
    sessionStorage.removeItem(`wf:thread:${screenKey()}`);
    const open = Number(new URLSearchParams(location.hash.slice(1)).get('wf-comment') || keep);
    const oc = open && this.comments.find((x) => x.id === open);
    if (oc && oc.screen === screenKey()) setTimeout(() => this.openThread(open), 400);
    else if (oc && !this.embedded && hostOf(oc) === screenKey()) {
      // Wait for the embedded app to say hello, then ask it to open the thread.
      this.pendingOpen = open;
      setTimeout(() => { if (this.pendingOpen) { this.channel?.postMessage({ type: 'open-thread', id: open }); this.pendingOpen = null; } }, 1500);
    }
    setInterval(() => this.tick(), 1000);
    if (!this.embedded) this.checkUpdate();
  }

  // ---------- updates and release notes ----------
  async checkUpdate() {
    let u;
    try { u = await api('/_wf/api/update'); } catch { return; }
    this.update = u;
    const seen = store.get('wf:seen-version');
    store.set('wf:seen-version', u.current);
    if (u.available && store.get('wf:update-dismissed') !== u.latest) this.banner('update');
    else if (seen && seen !== u.current && u.changelog.some((r) => r.version === u.current)) this.banner('updated');
  }

  banner(kind) {
    this.$('.upd')?.remove();
    const u = this.update;
    const b = document.createElement('div');
    b.className = 'upd';
    b.setAttribute('role', 'status');
    b.innerHTML = kind === 'update'
      ? `<span class="t"><span class="new">NEW</span><span>Wireframe ${esc(u.latest)} is out · you have ${esc(u.current)}</span></span><button class="go">What’s new &amp; how to update</button><button class="x" aria-label="Dismiss">${ic('x', 14)}</button>`
      : `<span class="t"><span class="new">UPDATED</span><span>You’re on Wireframe ${esc(u.current)}</span></span><button class="go">See what’s new</button><button class="x" aria-label="Dismiss">${ic('x', 14)}</button>`;
    b.querySelector('.go').onclick = () => { b.remove(); if (kind === 'update') store.set('wf:update-dismissed', u.latest); this.openNews(); };
    b.querySelector('.x').onclick = () => { b.remove(); if (kind === 'update') store.set('wf:update-dismissed', u.latest); };
    this.root.appendChild(b);
  }

  async openNews() {
    if (!this.update) { try { this.update = await api('/_wf/api/update'); } catch (err) { this.flash(`Couldn’t load the changelog: ${err.message}`); return; } }
    const u = this.update;
    const rel = (r, tag) => `<section class="rel"><h3>${esc(r.version)}${r.date ? `<span class="k">${esc(r.date)}</span>` : ''}${tag ? `<span class="cur">${tag}</span>` : ''}</h3><ul>${r.changes.map((c) => `<li>${md(c)}</li>`).join('')}</ul></section>`;
    const older = u.changelog.filter((r) => r.version !== u.current);
    const mine = u.changelog.find((r) => r.version === u.current);
    const how = u.available ? `<div class="how"><b>How to update</b><p>In Claude Code, type:</p><div class="cmd"><code class="big">/wireframe:update</code><button class="btn" data-copy="/wireframe:update">${ic('copy', 14)}Copy</button></div>
      <p>Claude installs the new version and tells you when to restart Claude Code. This prototype switches over by itself the next time you open it with <code>/sketch</code>.</p>
      <details><summary>Prefer a terminal?</summary><pre>${esc(u.commands.join('\n'))}</pre><div class="row end" style="margin-top:6px"><button class="btn ghost" data-copy="${esc(u.commands.join('\n'))}">Copy commands</button></div></details></div>` : '';
    const s = document.createElement('div');
    s.className = 'scrim';
    s.innerHTML = `<div class="news" role="dialog" aria-modal="true" aria-label="What’s new in Wireframe"><div class="uhead">${LOGO(20)}<b>WIREFRAME ${esc(u.current)}</b><button class="x" aria-label="Close">${ic('x')}</button></div><div class="nbody">
      ${u.available ? `<h2>Wireframe ${esc(u.latest)} is available</h2><p>You have ${esc(u.current)}. Here’s what you get by updating.</p>${how}${u.news.map((r) => rel(r)).join('')}`
        : `<h2>What’s new</h2><p>${u.checked ? 'You have the latest version.' : u.disabled ? 'Update checks are turned off.' : 'Couldn’t check for a newer version right now.'}</p>${mine ? rel(mine, 'installed') : ''}`}
      ${older.length && !u.available ? `<details class="older"><summary>Earlier versions</summary>${older.map((r) => rel(r)).join('')}</details>` : ''}
      ${u.available && mine ? `<details class="older"><summary>What’s in your version (${esc(u.current)})</summary>${rel(mine)}</details>` : ''}
    </div></div>`;
    this.clearLayer();
    this.$('.layer').appendChild(s);
    const close = () => s.remove();
    s.querySelector('.uhead .x').onclick = close;
    s.onclick = (e) => { if (e.target === s) close(); };
    s.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    s.querySelectorAll('[data-copy]').forEach((b) => { const label = b.innerHTML; let reset; b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; clearTimeout(reset); reset = setTimeout(() => { b.innerHTML = label; }, 1500); } catch { this.flash('Couldn’t copy. Select the text and copy it instead.'); }
    }; });
    s.querySelector('.uhead .x').focus();
  }

  get user() {
    const id = localStorage.getItem(this.userKey);
    return this.users.find((u) => u.id === id) || this.users[0] || null;
  }

  // ---------- toolbar ----------
  // Messages between the top window and embedded frames of the same prototype.
  onChannel(msg) {
    if (msg.type === 'mode' && msg.mode !== this.mode) this.setMode(msg.mode, true);
    if (msg.type === 'open-thread' && this.embedded) {
      const c = this.comments.find((x) => x.id === msg.id);
      if (c && c.screen === screenKey()) { window.frameElement?.scrollIntoView({ block: 'center' }); setTimeout(() => this.openThread(msg.id), 250); }
    }
    if (this.embedded) return;
    if (msg.type === 'hello' && this.pendingOpen) { this.channel.postMessage({ type: 'open-thread', id: this.pendingOpen }); this.pendingOpen = null; }
    if (msg.type === 'threads') this.openPanel();
    if (msg.type === 'hello') this.channel.postMessage({ type: 'mode', mode: this.mode });
    if (msg.type === 'users') this.openUsers();
    if (msg.type === 'theme' && msg.theme) this.setTheme(msg.theme, { save: false, broadcast: false });
    if (msg.type === 'toggle-comment') this.setMode(this.mode === 'comment' ? 'browse' : 'comment');
  }

  renderBar() {
    if (this.embedded) { this.$('.bar')?.remove(); return; }
    const bar = this.$('.bar');
    bar.className = `bar${this.barMin && !this.isLibrary ? ' min' : ''}`;
    if (this.isLibrary) {
      this.$('.bar').innerHTML = `<span class="mark" title="Wireframe">${LOGO()}</span><button disabled style="cursor:default">Component library</button>${this.themeButton()}`;
      this.$('.bar .theme').onclick = (e) => this.action('theme', e, e.currentTarget);
      this.placeBar();
      return;
    }
    const u = this.user;
    const open = this.comments.filter((c) => c.status !== 'resolved');
    const [dot, label, tip, run] = this.agentLabel();
    if (this.barMin) {
      bar.innerHTML = `<span class="grip" title="Drag to move">${DOTS}</span><button class="expand" data-a="expand" aria-label="Show Wireframe toolbar (H)" data-tip="Show toolbar   H">${LOGO(20)}</button>`;
      const b = bar.querySelector('button');
      b.onclick = (e) => this.action('expand', e, b);
      bar.querySelector('.grip').onpointerdown = (e) => this.dragBar(e);
      this.placeBar();
      return;
    }
    bar.innerHTML = `<span class="grip" title="Drag to move">${DOTS}${LOGO()}</span>` + (this.isLibrary ? '' : `<button class="user${this.$('.umenu') ? ' open' : ''}" data-a="users" aria-haspopup="menu" aria-keyshortcuts="U" data-tip="Switch user   U"><span class="av">${esc(u?.initials || '?')}</span>${esc(u ? `${u.name.split(' ')[0]} · ${u.label || u.role || u.id}` : 'No users')}${ic('chev', 14)}</button><span class="sep"></span>`)
      + `<button data-a="browse" class="ico${this.mode === 'browse' ? ' on' : ''}" aria-label="Browse (B)" data-tip="Browse   B">${ic('cursor', 16)}</button>`
      + `<button data-a="comment" class="ico${this.mode === 'comment' ? ' on' : ''}" aria-label="Comment (C)" data-tip="Comment   C">${ic('comment', 16)}</button>`
      + `<button class="ico threads${this.$('.panel') ? ' open' : ''}" data-a="panel" aria-haspopup="dialog" aria-label="Threads (T)${open.length ? `, ${open.length} open` : ''}" data-tip="Threads   T">${ic('list', 16)}${open.length ? `<span class="count">${open.length}</span>` : ''}</button><span class="sep"></span>`
      + `<button class="agent${run ? ' busy' : ' ico'}" data-a="agent" aria-label="${esc(label)}" data-tip="${esc(`${label}. ${tip}`)}">${run ? `<span class="spin"></span><span class="albl">${esc(label)}</span>` : `<span class="agico">${ic('agent', 17)}<span class="dot ${dot}"></span></span>`}</button>`
      + this.themeButton()
      + `<button class="ico" data-a="more" aria-label="More" data-tip="More">${ic('more', 16)}</button>`
      + `<button class="mini" data-a="min" aria-label="Minimise toolbar (H)" data-tip="Minimise   H">${ic('x', 16)}</button>`;
    bar.querySelectorAll('button').forEach((b) => b.onclick = (e) => this.action(b.dataset.a, e, b));
    bar.querySelector('.grip').onpointerdown = (e) => this.dragBar(e);
    this.placeBar();
  }

  // The toolbar sits in one of six usual spots (a class) or wherever it was dropped, kept as a
  // distance from the nearest corner so it grows away from that edge when expanded.
  placeBar() {
    const bar = this.$('.bar'), p = this.barPos || 'bc';
    if (!bar || bar.classList.contains('dragging')) return;
    SPOTS.forEach((s) => bar.classList.remove(`pos-${s}`));
    bar.style.cssText = '';
    bar.classList.toggle('top', this.barAtTop());
    if (typeof p === 'string') { bar.classList.add(`pos-${p}`); return; }
    const r = bar.getBoundingClientRect();
    const dx = Math.max(0, Math.min(p.dx, innerWidth - r.width)), dy = Math.max(0, Math.min(p.dy, innerHeight - r.height));
    bar.style.cssText = `${p.h === 'l' ? 'left' : 'right'}:${dx}px;${p.v === 't' ? 'top' : 'bottom'}:${dy}px`;
  }

  barAtTop() { const p = this.barPos || 'bc'; return typeof p === 'string' ? p[0] === 't' : p.v === 't'; }

  saveBar() { store.set(this.barKey, JSON.stringify({ pos: this.barPos, min: this.barMin })); }
  setBarMin(min) { this.barMin = min; this.saveBar(); this.clearLayer(); this.renderBar(); }

  // Drag the toolbar by its grip, anywhere on screen. Near one of the six usual spots it snaps there.
  dragBar(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const bar = this.$('.bar'), r = bar.getBoundingClientRect();
    const ox = e.clientX - r.left, oy = e.clientY - r.top, M = 16, SNAP = 36;
    let moved = false, x = r.left, y = r.top, snapped = null;
    const spots = () => {
      const l = M, c = (innerWidth - r.width) / 2, rt = innerWidth - r.width - M, t = M, b = innerHeight - r.height - M;
      return { tl: [l, t], tc: [c, t], tr: [rt, t], bl: [l, b], bc: [c, b], br: [rt, b] };
    };
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
      if (!moved) { moved = true; this.clearLayer(); bar.classList.add('dragging'); SPOTS.forEach((s) => bar.classList.remove(`pos-${s}`)); }
      x = Math.min(Math.max(0, ev.clientX - ox), innerWidth - r.width);
      y = Math.min(Math.max(0, ev.clientY - oy), innerHeight - r.height);
      snapped = null;
      for (const [s, [sx, sy]] of Object.entries(spots())) if (Math.hypot(x - sx, y - sy) < SNAP) { snapped = s; x = sx; y = sy; break; }
      bar.style.cssText = `left:${x}px;top:${y}px`;
    };
    const end = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      if (!moved) return;
      bar.classList.remove('dragging');
      const left = x + r.width / 2 < innerWidth / 2, top = y + r.height / 2 < innerHeight / 2;
      this.barPos = snapped || { h: left ? 'l' : 'r', v: top ? 't' : 'b', dx: Math.round(left ? x : innerWidth - x - r.width), dy: Math.round(top ? y : innerHeight - y - r.height) };
      this.saveBar();
      this.placeBar();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }

  agentLabel() {
    const a = this.agent, run = a.run;
    const working = a.working || 0, queued = a.queued || 0;
    const [dot, label] = run ? ['work', `${run.kind === 'headless' ? 'Background agent' : 'Agent'} working on #${run.ids.join(', #')} · ${dur(run.startedAt)}`]
      : working ? ['work', `Agent working on ${working}`]
      : queued && a.headlessAt ? ['wait', `${queued} waiting · background agent starts in ${dur(Date.now(), a.headlessAt)}`]
      : a.watching ? ['listen', 'Agent listening'] : queued ? ['wait', `${queued} waiting for agent`] : ['off', 'Agent offline'];
    const tip = run ? 'See what the agent is doing' : a.watching || working ? 'Comments you send reach Claude Code right away.' : 'Run /sketch in Claude Code to connect. Sent comments wait in the inbox until then.';
    return [dot, label, tip, run];
  }

  // Once a second while an agent is busy or about to start: refresh timers in place.
  tick() {
    if (!(this.agent.run || this.agent.headlessAt)) return;
    const [, label, tip] = this.agentLabel(), b = this.$('.bar .agent'), l = this.$('.bar .albl');
    if (l) l.textContent = label;
    if (b) { b.dataset.tip = `${label}. ${tip}`; b.setAttribute('aria-label', label); }
    this.root.querySelectorAll('[data-since]').forEach((el) => { el.textContent = dur(el.dataset.since); });
    this.root.querySelectorAll('[data-until]').forEach((el) => { el.textContent = dur(Date.now(), el.dataset.until); });
  }

  // What the agent is doing (or did) for one comment.
  activityHTML(c) {
    const a = this.agent, run = a.run && a.run.ids.includes(c.id) ? a.run : null;
    const where = (r) => r?.where || r;
    const whereHTML = (w) => w ? `<div class="where"><b>${esc(w.label || 'Coding agent')}</b>${w.detail ? ` · ${esc(w.detail)}` : ''}${w.cwd ? `<br>in <code>${esc(w.cwd.replace(/^\/Users\/[^/]+/, '~'))}</code>` : ''}</div>` : '';
    const steps = (list) => list?.length ? `<ol>${list.slice(-8).map((x) => `<li><span>${esc(clock(x.at))}</span>${esc(x.text)}</li>`).join('')}</ol>` : '';
    if (c.status === 'working') {
      if (!run) return `<div class="act"><div class="ahead"><span class="spin"></span>With the agent</div><div class="where">Claude Code has this comment and is working on it. It will reply here when done.</div></div>`;
      return `<div class="act" aria-live="polite"><div class="ahead"><span class="spin"></span>${run.kind === 'headless' ? 'Background agent is working on this' : 'Claude Code is working on this'}<span class="t" data-since="${esc(run.startedAt)}">${dur(run.startedAt)}</span></div>
        ${whereHTML(where(run))}${steps(run.steps)}</div>`;
    }
    if (c.status === 'queued') {
      const msg = a.watching ? 'Handing it to Claude Code…'
        : a.headlessAt ? `No Claude Code session is listening, so a background run starts in <b data-until="${esc(a.headlessAt)}">${dur(Date.now(), a.headlessAt)}</b>.`
        : `No agent is listening. In Claude Code, run <code>/sketch open ${esc(this.project)}</code> and it picks this up.`;
      return `<div class="act wait"><div class="ahead">${a.watching || a.headlessAt ? '<span class="spin"></span>' : ''}Waiting for the agent</div><div class="where">${msg}</div></div>`;
    }
    const last = c.agentRuns?.[c.agentRuns.length - 1];
    if (last) return `<details class="act done"><summary>Handled by ${esc(last.label || 'the agent')} · took ${dur(last.startedAt, last.endedAt)}</summary>${whereHTML(last)}${steps(last.steps)}</details>`;
    return '';
  }

  action(a, e, btn) {
    if (a === 'users') this.openUsers();
    if (a === 'browse') this.setMode('browse');
    if (a === 'comment') this.setMode(this.mode === 'comment' ? 'browse' : 'comment');
    if (a === 'panel') this.togglePanel();
    if (a === 'agent' && this.agent.run) { this.openThread(this.agent.run.ids[0]); return; }
    if (a === 'agent' && (this.agent.queued || this.agent.working)) { this.openPanel('agent'); return; }
    if (a === 'agent') this.flash(this.agent.watching ? 'Claude Code is listening. Tick “Send to coding agent” on a comment and it gets it within seconds.' : 'No agent connected. In Claude Code, run /sketch in this project and it starts listening. Comments you send now wait in the inbox.');
    if (a === 'more') this.moreMenu(btn);
    if (a === 'theme') this.openTheme(btn);
    if (a === 'min') this.setBarMin(true);
    if (a === 'expand') this.setBarMin(false);
  }

  moreMenu(btn) {
    const r = btn.getBoundingClientRect();
    const m = document.createElement('div');
    m.className = 'menu';
    m.style.left = `${Math.min(r.left, innerWidth - 240)}px`;
    if (r.top < innerHeight / 2) m.style.top = `${r.bottom + 8}px`;
    else m.style.bottom = `${innerHeight - r.top + 8}px`;
    m.innerHTML = `<button data-m="reset">Reset this user’s data</button><button data-m="resolved">${this.showResolved ? 'Hide' : 'Show'} resolved pins</button><button data-m="library">Open component library</button><button data-m="news">What’s new${this.update?.available ? ` · ${esc(this.update.latest)} available` : ''}</button><button data-m="hide">Minimise toolbar (H)</button><button data-m="reset-pos">Move toolbar back to the bottom</button>`;
    this.clearLayer();
    this.$('.layer').appendChild(m);
    m.querySelector('button').focus();
    m.onclick = (e) => {
      const k = e.target.dataset.m;
      this.clearLayer();
      if (k === 'reset') { localStorage.removeItem(`wf:${this.project}:data:${this.user?.id}`); localStorage.removeItem(`wf:${this.project}:data:_world`); location.reload(); }
      if (k === 'resolved') { this.showResolved = !this.showResolved; this.renderPins(); }
      if (k === 'library') window.open('/_wf/library', '_blank');
      if (k === 'news') this.openNews();
      if (k === 'hide') this.setBarMin(true);
      if (k === 'reset-pos') { this.barPos = 'bc'; this.saveBar(); this.renderBar(); }
    };
    setTimeout(() => document.addEventListener('mousedown', (ev) => { if (!ev.composedPath().includes(m)) m.remove(); }, { once: true }));
  }

  setMode(m, fromChannel = false) {
    if (!fromChannel) this.channel?.postMessage({ type: 'mode', mode: m });
    this.mode = m;
    this.clearLayer();
    this.$('.hl').style.display = 'none';
    let cs = document.getElementById('wf-comment-cursor');
    if (!cs) { cs = document.createElement('style'); cs.id = 'wf-comment-cursor'; document.head.appendChild(cs); }
    cs.textContent = m === 'comment' ? `html, html * { cursor: ${BUBBLE_CURSOR} !important; }` : '';
    this.root.querySelector('.mode-hint')?.remove();
    if (m === 'comment' && !this.embedded) {
      const hint = document.createElement('div');
      hint.className = 'mode-hint';
      hint.textContent = 'Click anything to comment · Esc to stop';
      if (this.barAtTop()) hint.style.top = '68px';
      this.root.appendChild(hint);
    }
    this.renderBar();
  }

  clearLayer() { this.$('.layer').innerHTML = ''; this.root.querySelectorAll('.bar .open').forEach((el) => el.classList.remove('open')); }

  flash(text, ms = 4500) {
    this.root.querySelector('.toast')?.remove();
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.textContent = text;
    this.root.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  // ---------- wireframe theme ----------
  // Per project, remembered in this browser. Only the prototype's --wf-* tokens change.
  themeButton() {
    const t = THEMES.find((x) => x.id === this.theme?.theme) || THEMES[0];
    return `<button class="ico theme${this.$('.tmenu') ? ' open' : ''}" data-a="theme" aria-haspopup="dialog" data-tip="Theme · ${esc(t.name)}, ${esc(this.theme?.mode || 'light')}" aria-label="Wireframe theme">${THEME_IC()}</button>`;
  }

  setTheme(t, { save = true, broadcast = true } = {}) {
    this.theme = { theme: t.theme, mode: t.mode };
    applyTheme(this.theme);
    if (save) { store.set(this.themeKey, JSON.stringify(this.theme)); store.set('wf:theme:last', JSON.stringify(this.theme)); }
    if (broadcast) this.channel?.postMessage({ type: 'theme', theme: this.theme });
  }

  openTheme(btn) {
    if (this.$('.tmenu')) { this.clearLayer(); return; }
    this.clearLayer();
    const m = document.createElement('div');
    m.className = 'tmenu';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-label', 'Wireframe theme');
    const draw = () => {
      const mode = resolveMode(this.theme.mode);
      m.innerHTML = `<div class="th"><b>Wireframe theme</b><span>Changes the wireframe only. The toolbar, pins and comments stay as they are.</span></div>
        <div class="tl" role="radiogroup" aria-label="Theme">${THEMES.map((x) => `<button class="trow" role="radio" data-t="${x.id}" aria-checked="${x.id === this.theme.theme}" tabindex="${x.id === this.theme.theme ? 0 : -1}">
          <span class="sw">${x.sw[mode].map((c) => `<i style="background:${c}"></i>`).join('')}</span>
          <span class="t"><b>${esc(x.name)}</b><span>${esc(x.note)}</span></span><span class="ck">${ic('check', 16)}</span></button>`).join('')}</div>
        <div class="tmode"><span class="lbl"><b>Mode</b>${this.theme.mode === 'system' ? `<span>Follows your computer · ${mode}</span>` : ''}</span>
          <div class="seg" role="group" aria-label="Mode">${MODES.map(([id, label]) => `<button data-m="${id}" aria-pressed="${id === this.theme.mode}">${label}</button>`).join('')}</div></div>`;
      m.querySelectorAll('.trow').forEach((b) => b.onclick = () => { this.setTheme({ ...this.theme, theme: b.dataset.t }); draw(); m.querySelector(`[data-t="${b.dataset.t}"]`).focus(); });
      m.querySelectorAll('.seg button').forEach((b) => b.onclick = () => { this.setTheme({ ...this.theme, mode: b.dataset.m }); draw(); m.querySelector(`[data-m="${b.dataset.m}"]`).focus(); });
      const tip = this.$('.bar .theme');
      if (tip) tip.dataset.tip = `Theme · ${THEMES.find((x) => x.id === this.theme.theme).name}, ${this.theme.mode}`;
    };
    draw();
    this.$('.layer').appendChild(m);
    btn?.classList.add('open');
    const r = (btn || this.$('.bar')).getBoundingClientRect();
    const w = m.offsetWidth, left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
    m.style.left = `${left}px`;
    if (r.top > innerHeight - r.bottom) m.style.bottom = `${innerHeight - r.top + 10}px`; else m.style.top = `${r.bottom + 10}px`;
    m.addEventListener('keydown', (e) => {
      const rows = [...m.querySelectorAll('.trow')], i = rows.indexOf(e.target);
      if (i >= 0 && ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) {
        e.preventDefault();
        const next = rows[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + rows.length) % rows.length];
        next.click();
      }
      e.stopPropagation();
      if (e.key === 'Escape') { this.clearLayer(); btn?.focus(); }
    });
    m.querySelector('.trow[aria-checked="true"]')?.focus();
    const outside = (ev) => {
      const path = ev.composedPath();
      if (!m.isConnected) { document.removeEventListener('mousedown', outside); return; }
      if (path.includes(m) || path.includes(btn)) return;
      document.removeEventListener('mousedown', outside);
      this.clearLayer();
    };
    setTimeout(() => document.addEventListener('mousedown', outside));
  }

  // ---------- users ----------
  // The user switcher: a menu that drops out of the toolbar's user button (or the minimised chip).
  // Each row signs in on click; hovering (or focusing) a row shows why the user exists and what to test
  // in a tooltip beside the menu.
  openUsers(first = false) {
    if (this.$('.umenu')) { this.clearLayer(); return; }
    this.clearLayer();
    const layer = this.$('.layer');
    const anchor = this.$('.bar .user') || this.$('.bar');
    const m = document.createElement('div');
    m.className = 'umenu';
    m.setAttribute('role', 'menu');
    m.setAttribute('aria-label', first ? 'Who do you want to be?' : 'Sign in as');
    const chips = (entries) => entries.map(([k, v]) => `<span class="tag">${esc(k)} <b>${esc(v)}</b></span>`).join('');
    const row = (x) => {
      const me = x.id === this.user?.id && !first;
      return `<div class="urow${me ? ' me' : ''}" data-u="${esc(x.id)}">
          <button class="um" role="menuitem" aria-label="Sign in as ${esc(x.name)}" aria-describedby="wf-utip"><span class="av">${esc(x.initials)}</span><span class="t"><b>${esc(x.name)}</b><span>${esc(x.tagline || x.role || '')}</span></span>${me ? '<span class="cur">current</span>' : ''}</button></div>`;
    };
    const details = (x) => {
      const facts = [...Object.entries(x.stats || {}), ...Object.entries(x.flags || {})];
      return [
        x.role || x.email ? `<div class="mono">${esc([x.role, x.email].filter(Boolean).join(' · '))}</div>` : '',
        x.why ? `<div>${esc(x.why)}</div>` : '',
        facts.length ? `<div class="tags">${chips(facts)}</div>` : '',
        (x.tests || []).length ? `<div><div class="k" style="margin-bottom:6px">Good for testing</div><div class="tags">${x.tests.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div></div>` : '',
      ].join('');
    };
    m.innerHTML = `<span class="caret"></span>`
      + (first ? `<div class="uh first"><b>Who do you want to be?</b><span>Each user shows a different state of the product.</span></div>`
        : `<div class="uh"><b>Sign in as</b><span class="n">${this.users.length} seeded user${this.users.length === 1 ? '' : 's'}</span></div>`)
      + `<div class="ul">${this.users.length ? this.users.map(row).join('') : '<div class="none">No users in seed/users.json yet.</div>'}</div>`
      + `<div class="uf"><span>↑↓ move</span><span>↵ sign in</span><span>esc close</span></div>`;
    layer.appendChild(m);
    anchor?.classList.add('open');

    // Place it above or below the anchor, whichever side has more room, and point the caret at it.
    const r = anchor ? anchor.getBoundingClientRect() : { left: 12, right: 12, top: innerHeight - 12, bottom: innerHeight - 12, width: 0 };
    const up = r.top > innerHeight - r.bottom;
    const w = m.offsetWidth;
    const left = Math.min(Math.max(12, r.left - 12), innerWidth - w - 12);
    m.classList.add(up ? 'up' : 'down');
    m.style.left = `${left}px`;
    if (up) m.style.bottom = `${innerHeight - r.top + 10}px`; else m.style.top = `${r.bottom + 10}px`;
    m.style.maxHeight = `${(up ? r.top : innerHeight - r.bottom) - 22}px`;
    m.querySelector('.caret').style.left = `${Math.min(Math.max(14, r.left + Math.min(r.width, 40) / 2 - left - 6), w - 26)}px`;

    const items = () => [...m.querySelectorAll('.um')];
    // The details tooltip: beside the menu (right, else left), level with the row; over the menu
    // below the row when the screen is too narrow for either side.
    const tip = document.createElement('div');
    tip.className = 'utip';
    tip.id = 'wf-utip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    layer.appendChild(tip);
    const showTip = (rowEl) => {
      const x = this.users.find((u) => u.id === rowEl.dataset.u);
      const html = x && details(x);
      if (!html) { tip.hidden = true; return; }
      tip.innerHTML = html;
      tip.hidden = false;
      const mr = m.getBoundingClientRect(), rr = rowEl.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      const side = mr.right + 10 + tw <= innerWidth - 12 ? mr.right + 10 : mr.left - 10 - tw >= 12 ? mr.left - 10 - tw : null;
      const top = side == null ? rr.bottom + 4 : rr.top;
      tip.style.left = `${side ?? Math.min(Math.max(12, rr.left + 8), innerWidth - tw - 12)}px`;
      tip.style.top = `${Math.min(Math.max(12, top), innerHeight - th - 12)}px`;
    };
    const hideTip = () => { tip.hidden = true; };
    m.querySelectorAll('.urow').forEach((rowEl) => {
      rowEl.querySelector('.um').onclick = () => this.signIn(rowEl.dataset.u);
      rowEl.addEventListener('mouseenter', () => showTip(rowEl));
      // Keyboard focus shows it too, but not the focus a mouse click on the toolbar puts on the menu.
      rowEl.querySelector('.um').addEventListener('focus', (e) => { if (e.target.matches(':focus-visible')) showTip(rowEl); });
    });
    m.querySelector('.ul').addEventListener('mouseleave', () => {
      const f = m.querySelector('.um:focus-visible');
      if (f) showTip(f.closest('.urow')); else hideTip();
    });
    m.querySelector('.ul').addEventListener('scroll', hideTip);
    m.addEventListener('keydown', (e) => {
      const list = items(), rowEl = e.target.closest?.('.urow'), i = list.indexOf(rowEl?.querySelector('.um'));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus(); }
      e.stopPropagation();
      if (e.key === 'Escape' || e.key === 'u' || e.key === 'U') this.closeUsers(first);
    });
    (m.querySelector('.urow.me .um') || items()[0])?.focus();
    // Click outside closes it. A click on the anchor is left to the button, which toggles.
    const outside = (ev) => {
      const path = ev.composedPath();
      if (!m.isConnected) { document.removeEventListener('mousedown', outside); return; }
      if (path.includes(m) || path.includes(this.$('.bar .user') || anchor)) return;
      document.removeEventListener('mousedown', outside);
      this.closeUsers(first);
    };
    setTimeout(() => document.addEventListener('mousedown', outside));
  }

  // On the first visit someone must be signed in, so closing the menu picks the first user.
  closeUsers(first) {
    this.clearLayer();
    if (first && !localStorage.getItem(this.userKey) && this.users[0]) this.signIn(this.users[0].id);
  }

  signIn(id) {
    localStorage.setItem(this.userKey, id);
    sessionStorage.setItem('wf:flash', `Signed in as ${this.users.find((u) => u.id === id)?.name}. Comments now carry this user.`);
    location.reload();
  }

  // ---------- comment mode ----------
  track() {
    const hl = this.$('.hl');
    const inHarness = (e) => e.composedPath().includes(this.host);
    document.addEventListener('mousemove', (e) => {
      if (this.mode !== 'comment' || this.composing || inHarness(e)) { if (!this.composing) hl.style.display = 'none'; return; }
      const el = e.target;
      if (!el || el === document.documentElement) return;
      const r = el.getBoundingClientRect();
      Object.assign(hl.style, { display: 'block', left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
      hl.querySelector('.tag').textContent = describe(el);
    }, true);
    const block = (e) => { if (this.mode === 'comment' && !inHarness(e)) { e.preventDefault(); e.stopPropagation(); } };
    ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'submit'].forEach((t) => document.addEventListener(t, block, true));
    document.addEventListener('click', (e) => {
      if (this.mode !== 'comment' || inHarness(e)) return;
      e.preventDefault(); e.stopPropagation();
      if (this.composing) return;
      const el = e.target;
      const r = el.getBoundingClientRect();
      const rel = { x: (e.clientX - r.left) / Math.max(1, r.width), y: (e.clientY - r.top) / Math.max(1, r.height) };
      const top = this.embedded && topHarness();
      if (top) {
        const [tx, ty] = toTop(e.clientX, e.clientY);
        top.compose(el, rel, tx, ty, { screen: screenKey(), host: screenKey(parentPath()), title: `${document.title} (embedded in ${screenKey(parentPath())})`, viewport: `${innerWidth}x${innerHeight}`, onDone: () => { this.$('.hl').style.display = 'none'; } });
      } else this.compose(el, rel, e.clientX, e.clientY);
    }, true);
    const reposition = () => this.positionPins();
    addEventListener('scroll', reposition, true);
    addEventListener('resize', reposition);
    setInterval(reposition, 700);
    const flash = sessionStorage.getItem('wf:flash');
    if (flash) { sessionStorage.removeItem('wf:flash'); setTimeout(() => this.flash(flash), 300); }
  }

  compose(el, rel, cx, cy, from = null) {
    this.composing = true;
    const ctx = from || { screen: screenKey(), host: this.embedded ? screenKey(parentPath()) : undefined, title: this.embedded ? `${document.title} (embedded in ${screenKey(parentPath())})` : document.title, viewport: `${innerWidth}x${innerHeight}` };
    const u = this.user;
    const selector = selectorFor(el);
    const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'New comment');
    card.innerHTML = `<div class="chips">${u ? `<span class="chip as">as ${esc(u.name)} · ${esc(u.role || u.id)}</span>` : ''}<span class="chip">${esc(ctx.screen)}</span><span class="chip" title="${esc(selector)}">${esc(describe(el))}</span></div>
      <label class="lbl" for="wf-c-text">Comment${text ? ` on “${esc(text.slice(0, 40))}”` : ''}</label>
      <textarea id="wf-c-text" placeholder="What should change here? Paste a screenshot with ⌘V"></textarea>
      <div class="atts" hidden></div>
      <label class="send"><input type="checkbox" ${this.sendPref ? 'checked' : ''}><span><b>Send to coding agent</b><span>Claude Code on this computer picks it up${this.agent.watching ? ' now' : ' when it connects'}</span></span></label>
      <div class="row between"><span class="mono" style="color:var(--muted)">⌘↵ to post</span><div class="row"><button class="btn" data-cancel>Cancel</button><button class="btn pri" data-post>Post</button></div></div>`;
    this.clearLayer();
    this.$('.layer').appendChild(card);
    placeCard(card, cx, cy);
    const ta = card.querySelector('textarea');
    const att = attacher((m) => this.flash(m));
    att.bind(ta, card.querySelector('.atts'));
    const cb = card.querySelector('input');
    const post = card.querySelector('[data-post]');
    const label = () => { post.innerHTML = cb.checked ? `${ic('send', 14)}Post &amp; send to agent` : 'Post comment'; post.className = `btn ${cb.checked ? 'agent' : 'pri'}`; };
    label();
    cb.onchange = () => { this.sendPref = cb.checked; localStorage.setItem('wf:sendToAgent', String(cb.checked)); label(); };
    const done = () => { att.clear(); this.composing = false; this.clearLayer(); this.$('.hl').style.display = 'none'; ctx.onDone?.(); };
    card.querySelector('[data-cancel]').onclick = done;
    const submit = async () => {
      const body = ta.value.trim();
      if (!body && !att.count()) { ta.focus(); return; }
      post.disabled = true;
      try {
        const images = await att.names();
        if (!body && !images.length) { post.disabled = false; ta.focus(); return; }
        const c = await api('/_wf/api/comments', { method: 'POST', body: {
          body, images, screen: ctx.screen, host: ctx.host, title: ctx.title, viewport: ctx.viewport, sendToAgent: cb.checked,
          anchor: { selector, text, tag: el.tagName.toLowerCase(), x: rel.x, y: rel.y },
          as: u ? { id: u.id, name: u.name, role: u.role || '' } : null,
        } });
        this.upsert(c);
        done();
        this.flash(cb.checked ? (this.agent.watching ? `Comment #${c.id} sent to the agent.` : `Comment #${c.id} saved. It goes to the agent as soon as one connects.`) : `Comment #${c.id} saved.`);
      } catch (err) { post.disabled = false; this.flash(`Couldn’t save: ${err.message}`); }
    };
    post.onclick = submit;
    ta.onkeydown = (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(); if (e.key === 'Escape') done(); };
    ta.focus();
  }

  // ---------- pins & threads ----------
  visible() {
    return this.comments.filter((c) => c.screen === screenKey() && (this.showResolved || c.status !== 'resolved'));
  }
  renderPins() {
    const box = this.$('.pins');
    box.innerHTML = this.visible().map((c) => `<button class="pin ${c.status}${this.agent.watching ? ' watching' : ''}" data-id="${c.id}" aria-label="Comment ${c.id}: ${esc(STATUS[c.status])}">${c.status === 'working' ? ic('refresh', 13) : c.status === 'resolved' ? ic('check', 13) : c.id}</button>`).join('');
    box.querySelectorAll('.pin').forEach((p) => p.onclick = () => this.openThread(Number(p.dataset.id)));
    this.positionPins();
  }
  positionPins() {
    for (const p of this.$('.pins').children) {
      const c = this.comments.find((x) => x.id === Number(p.dataset.id));
      let el = null;
      try { el = c?.anchor?.selector ? document.querySelector(c.anchor.selector) : null; } catch {}
      if (!el) { p.style.display = 'none'; continue; }
      const r = el.getBoundingClientRect();
      const visible = r.width || r.height;
      p.style.display = visible ? 'flex' : 'none';
      p.style.left = `${r.left + Math.min(1, Math.max(0, c.anchor.x || 0)) * r.width}px`;
      p.style.top = `${r.top + Math.min(1, Math.max(0, c.anchor.y || 0)) * r.height}px`;
    }
  }

  openThread(id, at = null) {
    const c = this.comments.find((x) => x.id === id);
    if (!c) return;
    const top = this.embedded && topHarness();
    if (top && c.screen === screenKey()) {
      const pr = this.$(`.pin[data-id="${id}"]`)?.getBoundingClientRect();
      const [tx, ty] = pr ? toTop(pr.right, pr.top) : toTop(innerWidth / 2, 40);
      top.openThread(id, { x: tx, y: ty });
      return;
    }
    if (!at && c.screen !== screenKey()) {
      if (this.embedded) return;
      const host = hostOf(c);
      // A comment left inside an embedded app opens in that app's frame on its host page.
      if (host === screenKey()) { this.clearLayer(); this.channel?.postMessage({ type: 'open-thread', id }); return; }
      location.href = `${host || c.screen}#wf-comment=${id}`;
      return;
    }
    this.clearLayer();
    const card = document.createElement('div');
    card.className = 'card thread';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', `Comment ${id}`);
    const att = attacher((m) => this.flash(m));
    const paint = () => {
      const cur = this.comments.find((x) => x.id === id) || c;
      const draft = card.querySelector('textarea')?.value || '';
      const openDetails = !!card.querySelector('details[open]');
      const hadFocus = this.root.activeElement?.tagName === 'TEXTAREA';
      const withAgent = cur.status === 'queued' || cur.status === 'working';
      card.innerHTML = `<div class="row between"><div class="row"><b>#${cur.id}</b><span class="status ${cur.status}">${STATUS[cur.status]}</span></div><button class="x" data-close aria-label="Close">${ic('x')}</button></div>
        <div class="chips">${cur.as ? `<span class="chip as">as ${esc(cur.as.name)} · ${esc(cur.as.role || cur.as.id)}</span>` : ''}<span class="chip">${esc(cur.anchor?.tag || '')}${cur.anchor?.text ? ` “${esc(cur.anchor.text.slice(0, 30))}”` : ''}</span><span class="chip">${esc(ago(cur.createdAt))}</span></div>
        ${cur.body ? `<div class="msg">${esc(cur.body)}</div>` : ''}${imgsHTML(cur.images)}
        ${(cur.replies || []).map((r) => `<div class="reply ${r.by}"><b>${r.by === 'agent' ? 'Agent' : esc(r.name || 'You')}:</b> ${esc(r.body)}${imgsHTML(r.images)}</div>`).join('')}
        <div data-act>${this.activityHTML(cur)}</div>
        <textarea placeholder="${withAgent ? 'Add a note…' : 'Reply…'} (⌘V pastes images)" style="min-height:56px" aria-label="Reply"></textarea>
        <div class="atts" hidden></div>
        <div class="row between" style="flex-wrap:wrap">
          <button class="btn ghost" data-del>Delete</button>
          <div class="row" style="flex-wrap:wrap;justify-content:flex-end">
            ${cur.status === 'resolved' ? '<button class="btn" data-reopen>Reopen</button>' : '<button class="btn" data-resolve>Resolve</button>'}
            ${withAgent ? '' : `<button class="btn agent" data-send>${ic('send', 13)}${cur.status === 'resolved' ? 'Send to agent again' : 'Send to agent'}</button>`}
            <button class="btn pri" data-reply>Reply</button>
          </div></div>`;
      const ta = card.querySelector('textarea');
      const open = openDetails ? card.querySelector('details') : null;
      att.bind(ta, card.querySelector('.atts'));
      const patch = async (body) => {
        const b = await body;
        try { const n = await api(`/_wf/api/comments/${id}`, { method: 'PATCH', body: b }); if (b.reply) { ta.value = ''; att.clear(); } this.upsert(n); paint(); } catch (err) { this.flash(`Couldn’t save: ${err.message}`); }
      };
      const replyBody = async () => {
        const images = await att.names();
        return ta.value.trim() || images.length ? { reply: { by: 'user', name: this.user?.name || 'You', body: ta.value.trim(), images } } : {};
      };
      card.querySelector('[data-close]').onclick = () => { att.clear(); this.clearLayer(); };
      card.querySelector('[data-reply]').onclick = () => { if (ta.value.trim() || att.count()) patch(replyBody()); };
      card.querySelector('[data-send]')?.addEventListener('click', () => patch(replyBody().then((r) => ({ ...r, sendToAgent: true, ...(cur.status === 'resolved' ? { status: 'queued' } : {}) }))));
      if (draft) ta.value = draft;
      if (hadFocus) ta.focus();
      if (open) open.open = true;
      card.querySelector('[data-resolve]')?.addEventListener('click', () => patch(replyBody().then((r) => ({ ...r, status: 'resolved' }))));
      card.querySelector('[data-reopen]')?.addEventListener('click', () => patch(replyBody().then((r) => ({ ...r, status: 'open' }))));
      card.querySelector('[data-del]').onclick = async () => { await api(`/_wf/api/comments/${id}`, { method: 'DELETE' }); this.comments = this.comments.filter((x) => x.id !== id); this.clearLayer(); this.renderPins(); this.renderBar(); };
      ta.onkeydown = (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) card.querySelector('[data-reply]').click(); };
    };
    paint();
    this.$('.layer').appendChild(card);
    const pin = this.$(`.pin[data-id="${id}"]`);
    const r = pin?.getBoundingClientRect();
    if (at) placeCard(card, at.x, at.y);
    else placeCard(card, r ? r.right : innerWidth / 2, r ? r.top : 120);
    this.threadPaint = { id, paint, card };
  }

  // Agent progress arrives often; only swap the activity box so typing is not disturbed.
  paintActivity() {
    const t = this.threadPaint;
    const box = t && this.$('.thread') && t.card.querySelector('[data-act]');
    if (!box) return;
    const c = this.comments.find((x) => x.id === t.id);
    if (!c) return;
    const wasOpen = !!box.querySelector('details[open]');
    box.innerHTML = this.activityHTML(c);
    if (wasOpen) box.querySelector('details')?.setAttribute('open', '');
    const ol = box.querySelector('ol'); if (ol) ol.scrollTop = ol.scrollHeight;
  }

  togglePanel() { if (this.$('.panel')) this.clearLayer(); else this.openPanel(); }

  // The threads list: a popover out of the toolbar's Threads button, above or below it.
  openPanel(initial) {
    // One mode at a time: opening the threads leaves comment mode.
    if (this.mode === 'comment') this.setMode('browse');
    this.clearLayer();
    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Comment threads');
    let filter = initial || 'all', q = '';
    const where = (c) => { const h = hostOf(c); return h ? `${c.screen} inside ${h}` : c.screen; };
    const match = (c) => (filter === 'all' || (filter === 'active' ? c.status !== 'resolved' : filter === 'screen' ? c.screen === screenKey() || hostOf(c) === screenKey() : filter === 'agent' ? c.status === 'queued' || c.status === 'working' : c.status === filter))
      && (!q || [c.body, c.as?.name, c.screen, ...(c.replies || []).map((r) => r.body)].join(' ').toLowerCase().includes(q));
    const paintList = () => {
      const items = this.comments.filter(match).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
      panel.querySelector('.plist').innerHTML = items.length ? items.map((c) => `<div class="pc" data-id="${c.id}">
          <div class="row between"><span class="row"><b>#${c.id}</b><span class="mono" style="color:var(--muted)">${esc(where(c))}</span></span><span class="status ${c.status}">${STATUS[c.status]}</span></div>
          <div style="font-size:14px"><b>${esc(c.as?.name || 'Someone')}</b><span class="when">${esc(ago(c.createdAt))}</span><br>${esc(c.body)}${imgsHTML(c.images)}</div>
          ${(c.replies || []).map((r) => `<div class="reply ${r.by}"><b>${r.by === 'agent' ? 'Agent' : esc(r.name || 'You')}</b><span class="when">${esc(ago(r.at))}</span><br>${esc(r.body)}${imgsHTML(r.images)}</div>`).join('')}
          ${this.activityHTML(c)}
          <div class="acts"><button class="lnk" data-go="${c.id}">Show on screen</button>${c.status === 'resolved' ? `<button class="lnk" data-reopen="${c.id}">Reopen</button>` : `<button class="lnk" data-resolve="${c.id}">Resolve</button>`}</div>
        </div>`).join('') : `<div class="empty">${this.comments.length ? 'No threads match.' : 'No comments yet. Press C and click anything to leave one.'}</div>`;
      panel.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => {
        const id = Number(b.dataset.go); const c = this.comments.find((x) => x.id === id);
        if (c.status === 'resolved' && !this.showResolved) { this.showResolved = true; this.renderPins(); }
        this.openThread(id);
      });
      const set = (id, status) => api(`/_wf/api/comments/${id}`, { method: 'PATCH', body: { status } }).then((n) => { this.upsert(n); paintList(); });
      panel.querySelectorAll('[data-resolve]').forEach((b) => b.onclick = () => set(b.dataset.resolve, 'resolved'));
      panel.querySelectorAll('[data-reopen]').forEach((b) => b.onclick = () => set(b.dataset.reopen, 'open'));
    };
    const paint = () => {
      const counts = { all: this.comments.length, active: this.comments.filter((c) => c.status !== 'resolved').length, agent: this.comments.filter((c) => c.status === 'queued' || c.status === 'working').length, resolved: this.comments.filter((c) => c.status === 'resolved').length };
      panel.innerHTML = `<div class="phead"><h2>Threads</h2><span class="meta">${counts.all} total · ${counts.active} active</span><button class="x" data-close aria-label="Close">${ic('x')}</button></div>
        <div class="psearch"><input type="search" placeholder="Search comments and replies" aria-label="Search threads" value="${esc(q)}"></div>
        <div class="pfilter">${[['all', 'All', counts.all], ['active', 'Active', counts.active], ['agent', 'With agent', counts.agent], ['resolved', 'Resolved', counts.resolved], ['screen', 'This screen']].map(([k, l, n]) => `<button data-f="${k}" class="${filter === k ? 'on' : ''}">${l}${n !== undefined ? ` · ${n}` : ''}</button>`).join('')}</div>
        <div class="plist"></div>`;
      panel.querySelector('[data-close]').onclick = () => this.clearLayer();
      panel.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { filter = b.dataset.f; paint(); });
      const input = panel.querySelector('input');
      input.oninput = () => { q = input.value.trim().toLowerCase(); paintList(); };
      paintList();
    };
    paint();
    this.$('.layer').appendChild(panel);
    const btn = this.$('.bar .threads');
    btn?.classList.add('open');
    const r = (btn || this.$('.bar')).getBoundingClientRect();
    const w = panel.offsetWidth;
    panel.style.left = `${Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12)}px`;
    if (r.top > innerHeight - r.bottom) { panel.style.bottom = `${innerHeight - r.top + 10}px`; panel.style.maxHeight = `min(640px, ${r.top - 22}px)`; }
    else { panel.style.top = `${r.bottom + 10}px`; panel.style.maxHeight = `min(640px, ${innerHeight - r.bottom - 22}px)`; }
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.clearLayer(); this.$('.bar .threads')?.focus(); } });
    const outside = (ev) => {
      const path = ev.composedPath();
      if (!panel.isConnected) { document.removeEventListener('mousedown', outside); return; }
      if (path.includes(panel) || path.includes(this.$('.bar .threads'))) return;
      document.removeEventListener('mousedown', outside);
      this.clearLayer();
    };
    setTimeout(() => document.addEventListener('mousedown', outside));
    this.panelPaint = () => { if (this.root.activeElement?.tagName === 'INPUT') paintList(); else paint(); };
  }

  upsert(c) {
    const i = this.comments.findIndex((x) => x.id === c.id);
    if (i >= 0) this.comments[i] = c; else this.comments.push(c);
    this.renderPins();
    this.renderBar();
  }

  // ---------- server events ----------
  // Reload the page, keeping the scroll position and the open thread, but never under someone
  // writing a comment or a reply: wait until they post, cancel or clear it.
  reloadWhenIdle() {
    const busy = () => this.composing || !!this.$('.thread textarea')?.value.trim() || !!this.$('.thread .atts')?.children.length;
    if (busy()) {
      this.pendingReload ||= setInterval(() => { if (!busy()) { clearInterval(this.pendingReload); this.pendingReload = null; this.reloadWhenIdle(); } }, 1000);
      return;
    }
    sessionStorage.setItem('wf:scroll', String(scrollY));
    if (this.threadPaint && this.$('.thread')) sessionStorage.setItem(`wf:thread:${screenKey()}`, String(this.threadPaint.id));
    location.reload();
  }

  events() {
    const es = new EventSource('/_wf/api/events');
    es.addEventListener('reload', (e) => {
      const d = JSON.parse(e.data);
      if (d.cssOnly) {
        document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => { const u = new URL(l.href); u.searchParams.set('v', Date.now()); l.href = u; });
        return;
      }
      this.reloadWhenIdle();
    });
    es.addEventListener('hello', (e) => {
      // The server was restarted on a different version (after an update): load the new harness.
      const v = JSON.parse(e.data).version;
      if (this.version && v && v !== this.version) this.reloadWhenIdle();
    });
    es.addEventListener('comments', (e) => {
      const next = JSON.parse(e.data);
      for (const n of next) {
        const old = this.comments.find((x) => x.id === n.id);
        const last = n.replies?.[n.replies.length - 1];
        if (!this.embedded && old && last?.by === 'agent' && (old.replies?.length || 0) < n.replies.length) this.flash(`Agent on #${n.id}: ${last.body.slice(0, 140)}`, 7000);
      }
      this.comments = next;
      this.renderPins();
      this.renderBar();
      this.threadPaint && this.$('.thread') && this.threadPaint.paint();
      this.panelPaint && this.$('.panel') && this.panelPaint();
    });
    es.addEventListener('agent', (e) => {
      this.agent = JSON.parse(e.data);
      this.renderBar();
      this.renderPins();
      this.paintActivity();
      if (this.panelPaint && this.$('.panel') && this.root.activeElement?.tagName !== 'INPUT') this.panelPaint();
    });
    const y = sessionStorage.getItem('wf:scroll');
    if (y) { sessionStorage.removeItem('wf:scroll'); addEventListener('load', () => scrollTo(0, Number(y))); setTimeout(() => scrollTo(0, Number(y)), 60); }
  }

  keys() {
    document.addEventListener('keydown', (e) => {
      const typing = e.composedPath().some((n) => n instanceof HTMLElement && (n.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName)));
      if (e.key === 'Escape') {
        if (this.$('.layer').children.length) { this.composing = false; this.clearLayer(); this.$('.hl').style.display = 'none'; return; }
        if (this.mode === 'comment') this.setMode('browse');
        return;
      }
      if (typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey || this.isLibrary) return;
      if (e.key === 'b' || e.key === 'B') this.setMode('browse');
      if (e.key === 'c' || e.key === 'C') this.setMode(this.mode === 'comment' ? 'browse' : 'comment');
      if (e.key === 'u' || e.key === 'U') { if (this.embedded) this.channel?.postMessage({ type: 'users' }); else this.openUsers(); }
      if (e.key === 't' || e.key === 'T') { if (this.embedded) this.channel?.postMessage({ type: 'threads' }); else this.togglePanel(); }
      if ((e.key === 'h' || e.key === 'H') && !this.embedded) this.setBarMin(!this.barMin);
    });
  }
}

// The top window's harness, when this frame is a same-origin embedded app. Cards opened from
// inside a frame are drawn there so they are never clipped by the frame's size.
function topHarness() {
  try { if (window.top !== window && window.top.__wfHarness && window.frameElement) return window.top.__wfHarness; } catch {}
  return null;
}
function toTop(x, y) {
  const r = window.frameElement.getBoundingClientRect();
  return [x + r.left + window.frameElement.clientLeft, y + r.top + window.frameElement.clientTop];
}

function parentPath() {
  try { return window.top.location.pathname; } catch { return '?'; }
}

function describe(el) {
  const tag = el.tagName.toLowerCase();
  const id = el.id ? `#${el.id}` : '';
  const cls = !id && el.classList.length ? `.${[...el.classList].filter((c) => !c.startsWith('wf-x')).slice(0, 2).join('.')}` : '';
  return `${tag}${id}${cls === '.' ? '' : cls}`;
}

// A selector that finds the same element after reloads and small edits.
function selectorFor(el) {
  const parts = [];
  let node = el;
  while (node && node.nodeType === 1 && node !== node.ownerDocument.body && parts.length < 8) {
    if (node.id && !/^(wf|f|help|dlg|cf)-\d+$/.test(node.id)) { parts.unshift(`#${CSS.escape(node.id)}`); break; }
    const stable = ['data-id', 'data-wf-id', 'data-tab', 'name', 'href'].find((a) => node.hasAttribute(a) && node.getAttribute(a).length < 80);
    let part = node.tagName.toLowerCase();
    if (stable) part += `[${stable}="${CSS.escape(node.getAttribute(stable))}"]`;
    else if (node.parentElement) {
      const same = [...node.parentElement.children].filter((c) => c.tagName === node.tagName);
      if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
    }
    parts.unshift(part);
    node = node.parentElement;
  }
  if (parts.length && !parts[0].startsWith('#')) parts.unshift('body');
  return parts.join(' > ');
}

// Images attached to a comment or reply, each opening full size in a new tab.
function imgsHTML(names) {
  if (!names?.length) return '';
  return `<div class="imgs">${names.map((n, i) => `<a href="/_wf/attachments/${encodeURIComponent(n)}" target="_blank" rel="noopener" title="Open full size"><img src="/_wf/attachments/${encodeURIComponent(n)}" alt="Attached image ${i + 1}" loading="lazy"></a>`).join('')}</div>`;
}

// Images pasted (or dropped) into a comment field. Each one uploads straight away and shows
// as a thumbnail under the field; names() waits for the uploads and returns the stored names.
// The list outlives repaints: call bind() again with the new field after re-rendering a card.
function attacher(flash) {
  const items = [];
  let strip = null, field = null;
  const paint = () => {
    if (!strip) return;
    strip.hidden = !items.length;
    strip.innerHTML = items.map((it, i) => `<span class="att${it.name ? '' : ' busy'}"><img src="${it.url}" alt="Pasted image ${i + 1}">${it.name ? '' : '<span class="spin"></span>'}<button class="rm" data-i="${i}" aria-label="Remove image ${i + 1}">${ic('x', 12)}</button></span>`).join('');
    strip.querySelectorAll('[data-i]').forEach((b) => b.onclick = () => { const [it] = items.splice(Number(b.dataset.i), 1); URL.revokeObjectURL(it.url); paint(); field?.focus(); });
  };
  const add = (files) => {
    for (const f of files) {
      if (items.length >= 8) { flash('Up to 8 images per comment.'); break; }
      const it = { url: URL.createObjectURL(f) };
      items.push(it);
      it.done = fetch('/_wf/api/attachments', { method: 'POST', headers: { 'content-type': f.type }, body: f })
        .then(async (res) => { const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j.error || res.statusText); it.name = j.name; })
        .catch((err) => { const i = items.indexOf(it); if (i >= 0) items.splice(i, 1); flash(`Couldn’t attach image: ${err.message}`); })
        .finally(paint);
    }
    paint();
  };
  const images = (list) => [...(list || [])].filter((f) => /^image\/(png|jpeg|gif|webp)$/.test(f.type));
  return {
    bind(ta, box) {
      field = ta; strip = box;
      // Paste text as text; attach images only when the clipboard holds no plain text
      // (spreadsheets put both a picture and the cells on the clipboard).
      ta.addEventListener('paste', (e) => {
        const files = images(e.clipboardData?.files);
        if (!files.length || e.clipboardData.getData('text/plain')) return;
        e.preventDefault();
        add(files);
      });
      ta.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); ta.classList.add('drop'); } });
      ta.addEventListener('dragleave', () => ta.classList.remove('drop'));
      ta.addEventListener('drop', (e) => { const files = images(e.dataTransfer?.files); ta.classList.remove('drop'); if (files.length) { e.preventDefault(); add(files); } });
      paint();
    },
    count: () => items.length,
    async names() { await Promise.all(items.map((it) => it.done)); return items.map((it) => it.name).filter(Boolean); },
    clear() { for (const it of items) URL.revokeObjectURL(it.url); items.length = 0; paint(); },
  };
}

function placeCard(card, x, y) {
  const w = card.offsetWidth || 380, h = card.offsetHeight || 300;
  card.style.left = `${Math.max(12, Math.min(x + 16, innerWidth - w - 12))}px`;
  card.style.top = `${Math.max(12, Math.min(y - 20, innerHeight - h - 80))}px`;
}

if (!window.__wfHarness) {
  window.__wfHarness = new Harness();
  const go = () => window.__wfHarness.start().catch((err) => console.warn('wf harness:', err));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
}
