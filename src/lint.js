// `wf lint`: keeps screens inside the wireframe style rules (see STYLE.md).
import fs from 'node:fs';
import path from 'node:path';
import { paths } from './project.js';
import { checkSpec, walk } from './spec.js';
import { checkSeeds } from './schema.js';

const ALLOWED_HEX = new Set(['#1c1c1a', '#3a3a36', '#55554f', '#8a887f', '#c9c7bf', '#d6d4cc', '#e3e1da', '#efede6', '#f2f1ec', '#f7f6f2', '#ffffff', '#fff', '#000', '#000000']);
const KNOWN_TAGS = new Set(`app sidebar nav-item nav-group topbar page page-header stack row grid card section divider split spacer
text-ph image icon avatar avatar-group field switch segmented stepper upload tags combobox search
tabs tab-panel breadcrumbs pagination steps menu menu-item command
table stat chart badge tag timeline timeline-item kanban kanban-column calendar map video file thread message list list-item
modal drawer popover toast alert banner progress spinner skeleton empty checklist note callout gate`.split(/\s+/));

// Every problem has a level: 'error' fails `wf lint`, 'warn' is reported but passes.
export function lint(root) {
  return [...lintStyle(root), ...checkSpec(root), ...checkSeeds(root)];
}

// Components the prototype defines itself (STYLE.md: screens/components.js).
function localTags(dir) {
  const tags = new Set();
  for (const file of walk(dir)) {
    if (!/\.(html|js)$/.test(file)) continue;
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/(?:customElements\.)?define\(\s*['"`]wf-([a-z-]+)['"`]/g)) tags.add(m[1]);
  }
  return tags;
}

export function lintStyle(root) {
  const dir = paths(root).screens;
  const out = [];
  const local = localTags(dir);
  for (const file of walk(dir)) {
    if (!/\.(html|css|js)$/.test(file)) continue;
    const rel = path.relative(root, file);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      const at = (rule, message) => out.push({ file: rel, line: i + 1, level: 'error', rule, message });
      for (const m of line.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
        if (/&#|href="#|href='#|url\(#/.test(line.slice(Math.max(0, m.index - 6), m.index + 1))) continue;
        if (!ALLOWED_HEX.has(m[0].toLowerCase())) at('raw-colour', `${m[0]} is not a wf colour; use var(--wf-…) tokens`);
      }
      if (/\b(rgb|hsl)a?\(/.test(line) && !/var\(--wf/.test(line)) at('raw-colour', 'rgb()/hsl() colour; use var(--wf-…) tokens');
      if (/(linear|radial|conic)-gradient/.test(line)) at('gradient', 'gradients are not part of the wireframe style');
      for (const m of line.matchAll(/box-shadow\s*:\s*([^;"']+)/g)) {
        const parts = m[1].trim().split(/\s+/);
        if (parts[0] !== 'none' && !parts[0].startsWith('var(') && parts.length >= 3 && parseFloat(parts[2]) > 0) at('blur-shadow', 'shadows are flat offsets only (blur 0): use var(--wf-shadow-1|2)');
      }
      if (/font-family\s*:/.test(line) && !/var\(--wf-font/.test(line)) at('font', 'use var(--wf-font), var(--wf-font-display) or var(--wf-font-mono)');
      if (/<img[^>]+src=["']https?:/i.test(line)) at('real-image', 'use <wf-image> placeholders instead of real images');
      if (/\p{Extended_Pictographic}/u.test(line) && !/<!--/.test(line)) at('emoji', 'no emoji; use <wf-icon name="…">');
      for (const m of line.matchAll(/<wf-([a-z-]+)/g)) {
        if (!KNOWN_TAGS.has(m[1]) && !local.has(m[1])) at('unknown-component', `<wf-${m[1]}> is not in the library (wf docs components) or defined in screens/`);
      }
    });
  }
  return out;
}
