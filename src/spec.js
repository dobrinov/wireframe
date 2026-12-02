// The spec register in WIREFRAME.md: rules, flows, decisions and open questions
// with stable ids (R-1, F-1, D-1, Q-1), plus the Permissions table. Screens point
// at the rules they show with data-rule="R-1", so a spec can cite both.
import fs from 'node:fs';
import path from 'node:path';
import { paths, loadUsers, loadComments } from './project.js';

const KINDS = { R: 'rule', F: 'flow', D: 'decision', Q: 'question' };
const SECTION_KIND = { rules: 'R', flows: 'F', decisions: 'D', 'open questions': 'Q' };
// A rule that no screen can show (an email, a nightly job) says so, and is not expected in screens.
const NO_SCREEN = /\((no screen|not on screen|server only)\)/i;

// Split WIREFRAME.md into its `## ` sections, keeping line numbers.
export function sections(md) {
  const out = [];
  let cur = { title: '', start: 1, lines: [] };
  md.split('\n').forEach((line, i) => {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) { out.push(cur); cur = { title: h[1].trim(), start: i + 1, lines: [] }; }
    else cur.lines.push({ n: i + 1, text: line });
  });
  out.push(cur);
  return out;
}

// Everything the register holds, read from WIREFRAME.md.
export function readRegister(root) {
  const file = paths(root).brief;
  const md = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const items = [];
  const problems = [];
  let permissions = null;
  for (const s of sections(md)) {
    const expect = SECTION_KIND[s.title.toLowerCase()];
    if (s.title.toLowerCase() === 'permissions') permissions = readTable(s);
    let last = null;
    for (const { n, text } of s.lines) {
      const m = /^\s*[-*]\s+\*\*([RFDQ])-(\d+)\*\*\s*[:.–—-]?\s*(.*)$/.exec(text);
      if (m) {
        const id = `${m[1]}-${Number(m[2])}`;
        if (expect && m[1] !== expect) problems.push({ line: n, level: 'error', rule: 'spec-section', message: `${id} is a ${KINDS[m[1]]} but sits under "${s.title}"` });
        last = { id, kind: KINDS[m[1]], text: m[3].trim(), line: n, section: s.title };
        items.push(last);
      } else if (last && /^\s{2,}\S/.test(text)) {
        last.text += ' ' + text.trim(); // indented continuation (e.g. flow steps)
      } else if (/^\s*[-*]\s+\S/.test(text)) {
        last = null;
        if (expect && !/^\s*[-*]\s*$/.test(text)) problems.push({ line: n, level: 'warn', rule: 'spec-no-id', message: `"${s.title}" items need an id, e.g. - **${expect}-1** …` });
      }
    }
  }
  const seen = new Map();
  for (const it of items) {
    if (seen.has(it.id)) problems.push({ line: it.line, level: 'error', rule: 'spec-duplicate', message: `${it.id} is defined twice (also line ${seen.get(it.id)})` });
    else seen.set(it.id, it.line);
    it.screens = [...new Set([...it.text.matchAll(/([\w-]+\.html)\b/g)].map((x) => x[1]))];
    it.comments = [...new Set([...it.text.matchAll(/comment\s+#(\d+)/gi)].map((x) => Number(x[1])))];
    if (it.kind === 'rule') it.noScreen = NO_SCREEN.test(it.text);
  }
  return { items, permissions, problems, exists: !!md };
}

function readTable(section) {
  const rows = section.lines.filter((l) => /^\s*\|/.test(l.text));
  if (rows.length < 2) return null;
  const cells = (t) => t.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const [head, , ...body] = rows;
  const roles = cells(head.text).slice(1);
  return {
    line: head.n,
    roles,
    rows: body.map((r) => {
      const c = cells(r.text);
      const key = /^`([^`]+)`/.exec(c[0])?.[1] || null;
      return { line: r.n, action: c[0].replace(/`/g, ''), key, allowed: Object.fromEntries(roles.map((role, i) => [role, yes(c[i + 1])])) };
    }),
  };
}

const yes = (cell = '') => {
  const t = cell.trim().toLowerCase();
  if (/^(✓|✔|yes|y|x|allowed)$/.test(t)) return true;
  if (/^(–|-|—|no|n|✗|✕|)$/.test(t)) return false;
  return t; // a condition such as "own only": kept as text, not checked
};

// Rule ids screens point at with data-rule="R-1 R-4" (static HTML and template strings alike).
export function screenRefs(root) {
  const dir = paths(root).screens;
  const refs = [];
  for (const file of walk(dir)) {
    if (!/\.(html|js)$/.test(file)) continue;
    const rel = path.relative(root, file);
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      // data-rule="R-1" in markup, setAttribute('data-rule', 'R-1') and dataset.rule = 'R-1' in scripts.
      for (const m of line.matchAll(/(?:data-rule\s*=\s*|setAttribute\(\s*['"`]data-rule['"`]\s*,\s*|dataset\.rule\s*=\s*)["'`]([^"'`]*)["'`]/g)) {
        for (const id of m[1].split(/[\s,]+/).filter(Boolean)) refs.push({ id: id.replace(/^([A-Z])-0*(\d+)$/, '$1-$2'), file: rel, line: i + 1 });
      }
    });
  }
  return refs;
}

// Problems with the register itself and with how screens and users line up with it.
export function checkSpec(root) {
  const brief = path.relative(root, paths(root).brief);
  const reg = readRegister(root);
  const out = reg.problems.map((p) => ({ file: brief, ...p }));
  if (!reg.exists) return out;
  const at = (level, file, line, rule, message) => out.push({ file, line, level, rule, message });
  const defined = new Map(reg.items.map((it) => [it.id, it]));
  const refs = screenRefs(root);
  const shown = new Set();
  for (const r of refs) {
    const it = defined.get(r.id);
    if (!/^R-\d+$/.test(r.id)) at('error', r.file, r.line, 'spec-ref', `data-rule takes rule ids (R-1), not "${r.id}"`);
    else if (!it) at('error', r.file, r.line, 'spec-undefined', `${r.id} is not defined under Rules in WIREFRAME.md`);
    else shown.add(r.id);
  }
  const screens = new Set([...walk(paths(root).screens)].map((f) => path.basename(f)));
  let commentIds = null;
  try { commentIds = new Set(loadComments(root).map((c) => c.id)); } catch {}
  for (const it of reg.items) {
    if (it.kind === 'rule' && !it.noScreen && !shown.has(it.id)) {
      at('warn', brief, it.line, 'spec-unshown', `${it.id} is not marked on any screen: add data-rule="${it.id}" to the element that shows it, or end the rule with (no screen)`);
    }
    for (const s of it.screens) if (!screens.has(s)) at('error', brief, it.line, 'spec-screen', `${it.id} names ${s}, which is not in screens/`);
    if (commentIds) for (const c of it.comments) if (!commentIds.has(c)) at('warn', brief, it.line, 'spec-comment', `${it.id} cites comment #${c}, which no longer exists`);
  }
  if (reg.permissions) out.push(...checkPermissions(root, reg.permissions, brief));
  return out;
}

// Each seeded user follows the Permissions column named by their flags.Role, and every
// row whose action is a `permission` key must agree with that user's permissions.
function checkPermissions(root, table, brief) {
  const out = [];
  let users = [];
  try { users = loadUsers(root); } catch { return out; }
  const col = (u) => table.roles.find((r) => r.toLowerCase() === String(u.flags?.Role || '').toLowerCase());
  for (const u of users) {
    const role = col(u);
    if (!role) {
      if (u.permissions) out.push({ file: brief, line: table.line, level: 'warn', rule: 'spec-role', message: `user "${u.id}" has flags.Role "${u.flags?.Role ?? ''}", which is not a column in the Permissions table` });
      continue;
    }
    for (const row of table.rows) {
      if (!row.key || typeof row.allowed[role] !== 'boolean') continue;
      const has = !!u.permissions?.includes(row.key);
      if (has !== row.allowed[role]) {
        out.push({ file: brief, line: row.line, level: 'error', rule: 'spec-permission', message: `${role} ${row.allowed[role] ? 'may' : 'may not'} \`${row.key}\`, but user "${u.id}" ${has ? 'has' : 'lacks'} it in seed/users.json` });
      }
    }
  }
  return out;
}

export function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p); else yield p;
  }
}
