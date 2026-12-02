<img src="site/logo.svg" width="56" alt="Wireframe logo: a screen layout of header, sidebar and content blocks">

# Wireframe: agentic LoFi wireframing for Claude Code

**Don’t write the spec. Wireframe it.** A clickable LoFi prototype communicates an idea better than pages of requirements, and it is cheap to change. When everyone agrees, use it as the input for your spec, in whatever format or tool you use (a plain document, Spec Kit, OpenSpec, a team template), and as the brief for HiFi screens.

Type `/sketch` and a one-line brief. Claude plans the screens, data and a cast of seeded test users, then builds a **working** LoFi prototype from the `wf` component library and opens it in your browser. Iterate by prompting in Claude Code, or by clicking anything in the prototype and leaving a comment. Tick **Send to coding agent** and the comment reaches the running Claude Code session, along with the user you were signed in as.

```
/sketch an expense approval tool for small finance teams
```

**Website:** https://dobrinov.github.io/tools/wireframe/ · **Live component library:** https://dobrinov.github.io/wireframe/library/

## What's inside

| Part | Where | What it does |
|---|---|---|
| `/sketch` skill (`/wireframe:sketch`) | `skills/sketch/` | The workflow Claude follows: setup, plan, seed users, build, run, listen for comments, iterate, revise users |
| Component library | `lib/wf.css`, `lib/wf.js` | ~70 greyscale components as plain web components, plus a mock data store and helpers. No build step |
| Style rules | `skills/sketch/reference/STYLE.md` | Tokens, states, anatomy, and a recipe so new components match the existing ones |
| Harness | `lib/harness.js` | Injected into every prototype: user switcher (U), comment mode (C), threads panel (T), pins, live agent activity, live reload |
| `wf` helper | `bin/wf.js`, `src/` | Zero-dependency Node CLI: local server, comment inbox, agent bridge, lint, doctor, setup |
| Installer | `install/bootstrap.sh`, `install/bootstrap.ps1` | For computers without Node: installs a private runtime in `~/.wireframe/runtime`, no admin rights needed |
| Example | `examples/expense-approvals/` | Six screens, six seeded users, the reference prototype |
| Website | `site/`, `scripts/build-site.js` | The marketing page plus the live library, published to GitHub Pages by `.github/workflows/pages.yml`. The page is a guided tour written as a Claude Design page (`site/page.dc.html`) and rendered by `site/dc.js`; the static page inside `<noscript>` in `site/index.html` shows without JavaScript. Preview with `node scripts/build-site.js && python3 -m http.server -d _site` |

## Install

1. In Claude Code:
   ```
   /plugin marketplace add dobrinov/wireframe
   /plugin install wireframe@dobrinov
   ```
   (Working on the kit itself? Use `/plugin marketplace add /path/to/this/folder` instead.)
2. Type `/sketch setup`. Claude checks the computer, installs what's missing (asking first), and creates `~/Wireframes`. Nobody needs to touch a terminal.

Already have Node 18+? `node bin/wf.js setup` does the same from a shell.

## Using it

- `/sketch <brief>`: new prototype in `~/Wireframes/<name>`, opened in the browser.
- `/sketch <brief>` inside a code repository: Claude reads the app first (pages, nav, data model, roles, copy), then wireframes the change on top of the real app. The prototype lives in the repository, in `wireframes/<name>/` by default, with its runtime files gitignored. The hand-over spec names the code each requirement touches.
- Talk to Claude to change it, or comment in the browser: press **C**, click anything, write, and tick *Send to coding agent*.
- Press **U** to switch seeded users. Each one shows a different state: empty, power user, each role, each plan, edge cases. Claude revises the cast as the prototype grows.
- `/sketch` inside a prototype folder resumes it. `/sketch open <name>` opens an older one.
- `/sketch spec` hands it over. Claude runs `wf export` and writes the spec from what it produces, in your format or spec tool.

### From wireframe to spec
A wireframe only works as a spec if two people (or two agent runs) read the same thing from it. So the facts a spec needs live in one place each, and `wf` checks them:

- **The spec register in `WIREFRAME.md`.** Rules, flows, decisions and open questions carry ids that never change (`R-1`, `F-1`, `D-1`, `Q-1`), plus a permissions table. Screens mark the element that shows a rule with `data-rule="R-1"`.
- **The data model in `seed/schema.json`.** Every seed file must follow it, and thresholds live in seed settings, not in screen code.
- **`wf lint`** fails on rules screens point to but nobody defined, screens that don't exist, permission rows that don't match the seeded users, and seed data that breaks the schema. It warns about rules no screen marks.
- **`wf export`** renders every screen as every seeded user in headless Chrome and writes `export/INVENTORY.md` and `inventory.json`. For each screen and user, it lists what's visible, which actions are allowed or disabled (with the reason), the fields and dialogs, the rules shown, and where the screen leads. The same wireframe always gives the same file, stamped with a content version the spec cites. It refuses to hand over while anything is open (questions, unresolved comments, lint errors, rules no user sees, placeholder copy), unless you agree to `--allow-open`.

### How comments reach the agent
```
browser ── POST /_wf/api/comments ──▶ wf server ── .wireframe/comments.json + inbox/
                                          │
                       SSE /agent/stream  ▼
Claude Code ◀── `wf watch --once` (background) ── prints the comment, with screen, element and user
      │
      └── edits screens/ → browser live-reloads ── `wf reply <id> "…" --resolve` → pin turns resolved
```
If no session is listening, sent comments wait in `.wireframe/inbox/`. After 20 seconds the server starts a headless `claude -p` run limited to edits and `wf` commands. Turn that off with `{"headless": false}` in `.wireframe/config.json`.

## Updates and changelog

When a new version is out, every prototype shows a banner with what changed and how to update: type `/wireframe:update` in Claude Code (or run `wf update`). After an update, prototypes show **What's new** once; it is also in the toolbar's **⋯** menu, and `wf changelog` prints it.

The `wf` server checks [`CHANGELOG.md`](CHANGELOG.md) on GitHub's `main` branch at most once an hour. Claude Code also shows a one-line notice when a session starts, if a newer version is out. It sends nothing about you or your prototypes. Turn it off with `WF_NO_UPDATE_CHECK=1` or `{"updateCheck": false}` in a prototype's `.wireframe/config.json`.

## Usage counts

To see how many people use Wireframe and which parts, `wf` sends anonymous events to [Plausible](https://plausible.io): first install, update (from/to version), prototype created, prototype or library opened, comment sent to the agent, and export run. Each carries only the `wf` version, the operating system and the Node.js major version. No IDs, names, paths, prototype contents or comment text. The first time, `wf` prints a one-line notice.

Turn it off with `wf telemetry off`, `WF_NO_TELEMETRY=1` or `DO_NOT_TRACK=1`, or for one prototype with `{"telemetry": false}` in its `.wireframe/config.json`. It is always off in CI. `wf telemetry` shows whether it is on.

**Releasing:** add a `## <version> · <date>` section at the top of `CHANGELOG.md`, set the same version in `package.json` and `.claude-plugin/plugin.json` (`npm test` checks they match), and push to `main`. Claude Code only offers an update when the version changes.

## `wf` commands
```
wf setup | doctor | new <name> [--dir d] | list | serve [dir] [--open] | library
wf watch [--once] | inbox | reply <id> "<text>" [--resolve] | lint | snapshot [label]
wf export [--screenshots] [--allow-open]
wf users | status | docs [style|components|patterns|personas]
wf version | changelog [--all] | update [--check] | telemetry [on|off]
```

## Try the example
```
node bin/wf.js serve examples/expense-approvals --open
node bin/wf.js library --open        # component gallery
```

## Design decisions
- **Lightweight by design.** Prototypes are plain HTML files with `<wf-*>` tags. There is no bundler, framework or npm install. The helper is one Node script with no dependencies, and it binds only to localhost.
- **Data per user.** Each seeded user has their own copy of the data in the browser (localStorage). It resets automatically when the agent edits the seed files, so create, edit and delete really work.
- **Colour is feedback.** Wireframes are greyscale. Teal means agent and indigo means comments, so feedback never blends into the design.
