// seed/schema.json: the data model the seed files must follow, so the data a spec
// describes is the data the screens really use.
//
// {
//   "collections": { "expenses": { "description": "…", "fields": {
//       "id": "id", "amount": "number", "status": ["draft", "pending"], "byId": "ref:team",
//       "reason": "string?", "managerId": { "type": "ref", "to": "team", "optional": true, "new": true } } } },
//   "values": { "settings": { "fields": { "policyLimit": "number" } } },
//   "user": { "plan": ["free", "pro"], "permissions": { "type": "array", "items": ["submit", "approve"] } }
// }
//
// Field types: id, string, number, integer, boolean, date (YYYY-MM-DD), datetime (ISO 8601), email,
// enum (a list of values), ref (an id in another collection), array (items: a type), object (fields).
// A field is required unless it ends in "?" or has "optional": true. "new": true marks schema that
// the host app doesn't have yet.
import fs from 'node:fs';
import path from 'node:path';
import { paths, readJSON, loadUsers, worldMode } from './project.js';

const TYPES = new Set(['id', 'string', 'number', 'integer', 'boolean', 'date', 'datetime', 'email', 'enum', 'ref', 'array', 'object', 'any']);
// Fields every seeded user has, whatever the project: they need no schema entry.
const USER_BASE = new Set(['id', 'name', 'role', 'email', 'tagline', 'why', 'tests', 'stats', 'flags', 'seed', 'addedIn', 'addedBecause', 'initials', 'avatar']);

export const schemaFile = (root) => path.join(paths(root).seed, 'schema.json');

export function loadSchema(root) {
  const raw = readJSON(schemaFile(root), null);
  if (!raw) return null;
  const norm = (block) => Object.fromEntries(Object.entries(block || {}).map(([name, def]) => [name, { ...def, fields: normFields(def?.fields || {}) }]));
  return { collections: norm(raw.collections), values: norm(raw.values), user: normFields(raw.user || {}) };
}

// Shorthand ("number", "string?", "ref:team", ["a", "b"]) to { type, optional, … }.
export function normField(def) {
  if (Array.isArray(def)) return { type: 'enum', values: def };
  if (typeof def === 'string') {
    const optional = def.endsWith('?');
    const t = def.replace(/\?$/, '');
    if (t.startsWith('ref:')) return { type: 'ref', to: t.slice(4), optional };
    if (t.endsWith('[]')) return { type: 'array', items: normField(t.slice(0, -2)), optional };
    return { type: t, optional };
  }
  const f = { ...def };
  if (f.items) f.items = normField(f.items);
  if (f.fields) f.fields = normFields(f.fields);
  if (Array.isArray(f.values) && !f.type) f.type = 'enum';
  return f;
}
const normFields = (fields) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, normField(v)]));

// Problems in the schema file itself.
function checkSchemaShape(schema, rel) {
  const out = [];
  const visit = (where, fields) => {
    for (const [k, f] of Object.entries(fields)) {
      if (!TYPES.has(f.type)) out.push({ file: rel, line: 1, level: 'error', rule: 'schema-type', message: `${where}.${k}: unknown type "${f.type}" (use ${[...TYPES].join(', ')})` });
      if (f.type === 'enum' && !(Array.isArray(f.values) && f.values.length)) out.push({ file: rel, line: 1, level: 'error', rule: 'schema-type', message: `${where}.${k}: an enum needs "values"` });
      if (f.type === 'ref' && !schema.collections[f.to]) out.push({ file: rel, line: 1, level: 'error', rule: 'schema-type', message: `${where}.${k}: ref to "${f.to}", which is not a collection` });
      if (f.fields) visit(`${where}.${k}`, f.fields);
    }
  };
  for (const [n, c] of Object.entries(schema.collections)) visit(n, c.fields);
  for (const [n, c] of Object.entries(schema.values)) visit(n, c.fields);
  visit('user', schema.user);
  return out;
}

// Check one value against a field definition; returns a message or null.
function checkValue(v, f, data) {
  if (v === undefined || v === null) return f.optional ? null : 'is missing';
  const bad = (what) => `should be ${what}, got ${JSON.stringify(v).slice(0, 60)}`;
  switch (f.type) {
    case 'any': return null;
    case 'id': case 'string': return typeof v === 'string' || (f.type === 'id' && typeof v === 'number') ? null : bad('a string');
    case 'number': return typeof v === 'number' && Number.isFinite(v) ? null : bad('a number');
    case 'integer': return Number.isInteger(v) ? null : bad('a whole number');
    case 'boolean': return typeof v === 'boolean' ? null : bad('true or false');
    case 'date': return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? null : bad('a date (YYYY-MM-DD)');
    case 'datetime': return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v)) ? null : bad('an ISO date and time');
    case 'email': return typeof v === 'string' && /^[^@\s]+@[^@\s]+$/.test(v) ? null : bad('an email');
    case 'enum': return f.values.includes(v) ? null : `is ${JSON.stringify(v)}, not one of ${f.values.map((x) => JSON.stringify(x)).join(', ')}`;
    case 'ref': {
      const target = data?.[f.to];
      if (!Array.isArray(target)) return null; // nothing seeded to point at in this world
      return target.some((x) => String(x.id) === String(v)) ? null : `points to "${v}", which is not in ${f.to}`;
    }
    case 'array': {
      if (!Array.isArray(v)) return bad('a list');
      if (!f.items) return null;
      for (const [i, x] of v.entries()) { const m = checkValue(x, f.items, data); if (m) return `[${i}] ${m}`; }
      return null;
    }
    case 'object': {
      if (typeof v !== 'object' || Array.isArray(v)) return bad('an object');
      return f.fields ? checkFields(v, f.fields, data, { strict: true })[0] || null : null;
    }
    default: return null;
  }
}

// Messages for one record: missing, wrong and unknown fields.
function checkFields(rec, fields, data, { strict = true, skip = null } = {}) {
  const out = [];
  for (const [k, f] of Object.entries(fields)) {
    const m = checkValue(rec[k], f, data);
    if (m) out.push(`${k} ${m}`);
  }
  if (strict) for (const k of Object.keys(rec)) if (!fields[k] && !skip?.has(k)) out.push(`${k} is not in seed/schema.json`);
  return out;
}

// Each seed file is checked as each user sees it (shared data merged in), so refs resolve the same way.
export function checkSeeds(root) {
  const p = paths(root);
  const rel = (f) => path.relative(root, f);
  const schema = (() => {
    try { return loadSchema(root); } catch (err) { return { error: err.message }; }
  })();
  if (!schema) return [{ file: 'seed', line: 0, level: 'warn', rule: 'schema-missing', message: 'no seed/schema.json, so the data model is not checked (wf docs patterns → "Data model")' }];
  if (schema.error) return [{ file: rel(schemaFile(root)), line: 1, level: 'error', rule: 'schema-json', message: schema.error }];
  const out = checkSchemaShape(schema, rel(schemaFile(root)));
  const seen = new Set();
  const push = (file, line, rule, message) => {
    const k = `${file}|${message}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ file, line, level: 'error', rule, message });
  };
  let users = [];
  try { users = loadUsers(root); } catch (err) { return [...out, { file: rel(p.users), line: 1, level: 'error', rule: 'schema-json', message: err.message }]; }
  const sharedFile = path.join(p.seed, 'shared.json');
  const unwrap = (j) => (j && j.data) || j || {};
  const shared = unwrap(readJSON(sharedFile, {}));
  const shareWorld = worldMode(root) === 'shared';
  const texts = new Map();
  const lineOf = (file, id) => {
    if (!texts.has(file)) texts.set(file, fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : []);
    const re = new RegExp(`"id"\\s*:\\s*"?${String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"?\\s*[,}]`);
    const i = texts.get(file).findIndex((l) => re.test(l));
    return i + 1 || 1;
  };
  const worlds = shareWorld ? [{ who: null, own: {}, file: sharedFile }] : users.map((u) => {
    const file = u.seed ? path.resolve(root, u.seed) : path.join(p.seed, `${u.id}.json`);
    let own = {};
    try { own = unwrap(readJSON(file, {})); } catch (err) { push(rel(file), 1, 'schema-json', err.message); }
    return { who: u, own, file };
  });
  for (const w of worlds) {
    const data = { ...shared, ...w.own };
    for (const [name, v] of Object.entries(data)) {
      const from = name in w.own ? w.file : sharedFile;
      if (Array.isArray(v)) {
        const def = schema.collections[name];
        if (!def) { push(rel(from), 1, 'schema-collection', `"${name}" is not a collection in seed/schema.json`); continue; }
        const ids = new Set();
        for (const rec of v) {
          if (!rec || typeof rec !== 'object') { push(rel(from), 1, 'schema-field', `${name}: every item must be an object`); continue; }
          if (rec.id !== undefined && ids.has(String(rec.id))) push(rel(from), lineOf(from, rec.id), 'schema-field', `${name} ${rec.id}: id is used twice`);
          ids.add(String(rec.id));
          for (const m of checkFields(rec, def.fields, data)) push(rel(from), lineOf(from, rec.id), 'schema-field', `${name} ${rec.id ?? '(no id)'}: ${m}`);
        }
      } else {
        const def = schema.values[name];
        if (!def) { push(rel(from), 1, 'schema-collection', `"${name}" is not in seed/schema.json (put single values under "values")`); continue; }
        for (const m of checkFields(v || {}, def.fields, data)) push(rel(from), 1, 'schema-field', `${name}: ${m}`);
      }
    }
    if (w.who) {
      const extra = Object.fromEntries(Object.entries(w.who).filter(([k]) => !USER_BASE.has(k)));
      const fields = Object.fromEntries(Object.entries(schema.user).filter(([k]) => k !== 'id'));
      for (const m of checkFields(extra, fields, data)) push(rel(p.users), lineOf(p.users, w.who.id), 'schema-user', `user ${w.who.id}: ${m}`);
    }
  }
  if (shareWorld) {
    for (const u of users) {
      const extra = Object.fromEntries(Object.entries(u).filter(([k]) => !USER_BASE.has(k)));
      for (const m of checkFields(extra, schema.user, shared)) push(rel(p.users), lineOf(p.users, u.id), 'schema-user', `user ${u.id}: ${m}`);
    }
  }
  return out;
}

// The schema as Markdown, for the export.
export function schemaMarkdown(schema) {
  if (!schema) return '_No seed/schema.json._\n';
  const desc = (f) => {
    const t = f.type === 'enum' ? `one of ${f.values.map((v) => `\`${v}\``).join(', ')}`
      : f.type === 'ref' ? `ref → ${f.to}` : f.type === 'array' ? `list of ${f.items ? desc(f.items) : 'any'}` : f.type;
    return t;
  };
  const block = (kind, name, def) => [
    `### ${name} (${kind})${def.new ? ' — **new**' : ''}`,
    def.description ? `${def.description}\n` : '',
    '| Field | Type | Required | Notes |', '|---|---|---|---|',
    ...Object.entries(def.fields).map(([k, f]) => `| ${k} | ${desc(f)} | ${f.optional ? 'no' : 'yes'} | ${[f.new ? '**new**' : '', f.description || ''].filter(Boolean).join(' ')} |`),
    '',
  ].filter((l) => l !== '').join('\n');
  const parts = [
    ...Object.entries(schema.collections).map(([n, d]) => block('collection', n, d)),
    ...Object.entries(schema.values).map(([n, d]) => block('value', n, d)),
  ];
  if (Object.keys(schema.user).length) parts.push(block('signed-in user', 'user', { fields: schema.user }));
  return parts.join('\n\n') + '\n';
}
