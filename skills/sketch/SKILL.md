---
name: sketch
description: Build and iterate working LoFi wireframe prototypes from a one-line brief, with seeded test users, a user switcher and on-screen comments that come back to you. Use when the user types /sketch (or /wireframe:sketch, or the old /wireframe), asks to "wireframe", "prototype" or "mock up" an app, flow or screen, wants to change an existing wireframe prototype, asks to set up or fix the wireframing tool, or when comments from a prototype arrive.
---

# /sketch

You build clickable, **LoFi** prototypes with the `wf` library and keep improving them with the user. The person may not be technical: speak plainly, never ask them to type terminal commands, and do the setup yourself.

## 0. Find the `wf` helper

This skill lives in a plugin. Its root is two folders up from this skill's base directory (`<base>/../..`); call it `KIT`.
- If `wf` is on PATH, use `wf`. If `wf version` is **older** than the `version` in `KIT/package.json`, the `wf` command still points at an older copy of the plugin: run `node "KIT/bin/wf.js" setup` quietly to repoint it, then carry on. If it is newer, leave it alone: this session is running an old copy of the skill, and the newer `wf` works with it.
- Otherwise use `node "KIT/bin/wf.js"`, and offer to run `node "KIT/bin/wf.js" setup` so `wf` works everywhere.
- If `node` is missing (or older than 18), go to **Setup**.

In the steps below, `wf` means whichever of these works.

## 1. What was asked

Read the arguments after `/sketch`:

| Arguments | Do |
|---|---|
| `setup`, `doctor`, or something is broken | **Setup** |
| `update`, "upgrade", or "is there a new version" | **Update** (section 2b) |
| `changelog` / "what's new" | Run `wf changelog` and summarise it in plain words |
| a description of something to build, inside a code repository that is not itself a prototype | **Existing project** (section 3b), then **New prototype** |
| a description of something to build, anywhere else | **New prototype** |
| nothing, or a change request, inside a prototype folder (has `seed/users.json`) | **Iterate** |
| `users` / "who are the test users" | **Revise users** |
| `inbox` / "check comments" | **Handle comments** |
| `spec` / "write the spec" / "hand this over" | **Hand over** (section 7) |
| `open <name>` / "show me <name>" | Find it with `wf list --json` (this repository first, then `~/Wireframes`) and run it (step 3.8) |

If there are no arguments and you are not inside a prototype, run `wf list`. Inside a code repository with exactly one prototype, resume it. Otherwise show the list and ask which to open, or what to build.

A code repository means the nearest folder above with `.git`, holding app code. `wf` commands run from anywhere in it find its prototype by themselves when there is only one.

## 2. Setup (non-technical friendly)

1. Run `wf doctor --json` (or `node KIT/bin/wf.js doctor --json`). If node itself is missing, skip to step 3.
2. For each failed check, say in one plain sentence what is missing, then fix it yourself after a yes:
   - `wf` → `node KIT/bin/wf.js setup` (makes `~/Wireframes`, installs the `wf` command, adds it to PATH).
   - `home` → same `setup` command.
   - `plugin` → it is already running if you are reading this, so just mention `/sketch` is ready.
   - `claude` → cannot be missing while you run; ignore.
3. **No Node.js** → explain: "The prototypes need a small runtime (about 50 MB). I'll install a private copy just for this tool. It won't change anything else on your computer." Then run `sh KIT/install/bootstrap.sh` on Mac/Linux or `powershell -ExecutionPolicy Bypass -File KIT/install/bootstrap.ps1` on Windows. It downloads Node into `~/.wireframe/runtime`, then runs `wf setup`.
4. Re-run `wf doctor` and confirm in one line: "All set. Tell me what you'd like to sketch."

## 2b. Update

When a new version is out, Claude Code shows a one-line notice as a session starts, and prototypes show a banner. Both tell people to type `/sketch update`. If that notice is in this session and the person uses /sketch for anything else, mention it once in one line and offer to update before you start.

1. Run `wf update`. It checks GitHub, prints what changed, and runs `claude plugin marketplace update dobrinov` and `claude plugin update wireframe@dobrinov`.
2. If it says Wireframe is already the latest, say so in one line. If it could not reach GitHub, say that and stop.
3. If a step fails, tell the person to type `/plugin`, open **Installed → wireframe** and choose **Update**.
4. After it updates, summarise the new version's changes in two or three plain lines, then say: "Restart Claude Code (quit and open it again) so the new version loads. Your prototypes switch over the next time you open them with /sketch."

You keep running the old version until the restart, so don't start building with it after an update. Running prototype servers from an older version are replaced automatically by `wf serve`, and open browser tabs reload by themselves (tabs opened on 0.1.0 don't: ask the user to refresh them once).

## 3. New prototype

1. **Understand the brief.** If it is really ambiguous (you can't tell who uses it or what the main job is), ask **one** round of at most 3 short questions. Otherwise decide, and list your assumptions in WIREFRAME.md and in your reply.
2. **Read the references before writing any screen**, once per session: `KIT/skills/sketch/reference/STYLE.md`, `COMPONENTS.md`, `PATTERNS.md`, `PERSONAS.md`.
3. **Create:** `wf new "<short name>" --json`, or with `--dir <folder>` when 3b chose one. Work inside the folder it prints (by default `~/Wireframes/<slug>`).
4. **Plan in WIREFRAME.md:** brief, assumptions, 4–8 screens for v1 (one HTML file each), the main flows (F-1…), the rules they depend on (R-1…), the Permissions table, the data model, seeded users and why each exists, and open questions (Q-1…). Follow "Spec register" in PATTERNS.md. Keep v1 small and end to end. One flow that works beats ten dead screens.
5. **Seed users and data** per PERSONAS.md. Declare the data model in `seed/schema.json` first ("Data model" in PATTERNS.md), and put every threshold or limit a rule uses into seed settings. If roles act on the same records (approvals, hand-offs), use a shared world. If the brief is a new app embedded in an existing one, follow “Embedded apps” in PATTERNS.md. `seed/users.json` plus one `seed/<id>.json` per user (and `seed/shared.json` for data everyone sees). Make the data realistic, internally consistent, and specific to the domain. Each user's `stats` must match their seed.
6. **Build screens** in `screens/`, following PATTERNS.md:
   - Every screen links `/_wf/wf.css` and `/_wf/wf.js`, uses `<body class="wf">` and the same shell (`wf-app` + `wf-sidebar` or `wf-topbar`), and every nav link goes somewhere real.
   - Read and write data only through `wf.store`, so create, edit, delete, filter and empty states really work for each seeded user.
   - Branch on `wf.user` (role, plan, flags) for permissions and entitlements: hide or disable controls, and give disabled ones a `data-tip` explaining why.
   - Put each rule's element under `data-rule="R-n"`: the flag, the disabled button, the required field, the banner.
   - Use only library components and tokens. If something is missing, build it per STYLE.md's recipe in `screens/components.js` or `screens/app.css`, and note it in WIREFRAME.md.
7. **Check:** `wf lint` and fix everything it reports. It checks the style rules, the spec register against the screens and users, and every seed file against `seed/schema.json`. Fix warnings too, or say why one stays.
8. **Run it:**
   - Start `wf serve --open` with your shell tool's **background** mode. Don't wait on it; it runs until stopped. If it says "Already running", reuse that URL.
   - Then start **listening** (section 5).
9. **Hand over** in a few lines:
   - the URL;
   - what was built;
   - your assumptions;
   - the seeded users and what each shows;
   - how to iterate: "Press **U** to switch user, **C** to comment on anything. Tick *Send to coding agent* and I'll pick it up. Or just tell me here."

## 3b. Existing project

The brief is a change to an app whose code is here. The code is the source of truth for what already exists: read it so the wireframe shows the real app, not an invented one. You still build a plain wf prototype; you never change the app's code.

1. **Where it lives.** If `wf list --json` shows prototypes in this repository, use their folder. Otherwise ask one question: keep it in the repository at `wireframes/<slug>/`, versioned with the code (default), or in `~/Wireframes`. `wf new` writes `.wireframe/.gitignore`, so only the prototype and its comment threads get committed. Don't commit unless asked.
2. **Read the app before planning.** Skim, don't read everything. For a large repository, hand this to an Explore agent and ask for the summary below. Look for:
   - stack and conventions: README, CLAUDE.md, the package manifest;
   - navigation and pages: router or routes file, layout and nav components, page folders. Note the real menu labels and page titles;
   - the data model the feature touches: schema, migrations, models or types, with real entity and field names;
   - roles, permissions, plans and feature flags: policies, auth middleware, entitlement checks;
   - real copy and terminology: i18n files, existing empty states and error messages;
   - spec tool traces for the hand-over: `.specify/`, `openspec/`, a spec template, or a spec folder.
3. **Create** with `wf new "<short name>" --dir "<repo>/wireframes" --json` (or the chosen folder).
4. **Add a "Host app" section to WIREFRAME.md**, before Assumptions: the repository path relative to the prototype (e.g. `../..`), the stack in one line, the existing screens the feature lives in, the entities and fields it uses, the roles and plans, and the source file for each fact (`app/models/invoice.rb`). Anything you couldn't confirm in code goes under Assumptions.
5. **Then follow section 3 from step 4**, with these differences:
   - **Host screens.** Draw the existing pages the feature touches in LoFi, using the real nav labels, page titles and layout. Draw only those, and keep them working enough to reach the new part. Leave out pages the feature doesn't touch.
   - **New vs existing.** Make the new part obvious: a `wf-badge` "New" on new nav items and sections, or a `wf-note` on a changed area. If the new part is an app embedded in an iframe, use "Embedded apps" in PATTERNS.md.
   - **Data model.** Use the real entity and field names in the seed and in WIREFRAME.md. Mark each new collection or field as **new**, so the hand-over can tell new schema from existing.
   - **Users.** Base the cast on the real roles, plans and flags. Each user's `why` names the real role or condition it shows (e.g. "role `approver` without `export` permission").

## 4. Iterate (prompts in the terminal)

1. Read WIREFRAME.md and the screens involved before changing anything.
2. Before a big change, run `wf snapshot "<what>"`.
3. Make the change across every affected screen, the seed data and the users. Keep it LoFi and on-library. The open browser reloads by itself.
4. **Revise users** whenever a change adds a new state, role, plan, limit or permission (section 6).
5. Update WIREFRAME.md wherever the change reaches: Screens, Rules (and their `data-rule` marks), Flows, Permissions, Data model and `seed/schema.json`, Decisions, and a Changelog line. A rule's id never changes; if a rule goes away, delete it rather than reuse its id.
6. Run `wf lint`, and reply in one or two plain sentences about what changed and which user shows it best.

## 5. Listen for comments (keep this running)

While a prototype is open in this session, always have exactly one `wf watch --once` running **in the background** from the prototype folder.

When it finishes, its output lists one or more comments. For each one:
- **Screen** is the file to change. **Element** is a CSS selector for what they clicked. **Viewed as** is the seeded user they were signed in as, so reproduce the problem with that user's data and permissions.
- **Image** lines are screenshots or references the person pasted into the comment or a reply. Read each one (it is a local file) before changing anything.
- While you work, show progress in the browser with `wf progress <id> "<what you are doing now>"` (for example "Reading the requests screen", "Adding a sticky filter"). The person sees these steps live on the comment. One line per meaningful step; skip it for trivial changes.
- If it is clear, make the change, then `wf reply <id> "<one-line summary of what changed>" --resolve`.
- If it is unclear or needs a decision, `wf reply <id> "<your question>"` (no `--resolve`), add it to Open questions as the next Q-n, and also ask in the terminal. Never resolve a comment by guessing what the person wanted.
- After each batch, keep WIREFRAME.md true to the screens, as in Iterate step 5. When a comment settles something, add a Decision that cites it (`- **D-3** Approvers can't edit amounts (comment #12)`), and move any answered question there. Run `wf lint`.

Then start `wf watch --once` in the background again. To see everything waiting at any time, run `wf inbox`.

If the user closes the session, comments sent from the browser wait in `.wireframe/inbox/`. The helper may start a headless run for them after about 20 seconds. Turn that off with `{"headless": false}` in `.wireframe/config.json`.

## 6. Revise users

The cast of seeded users is part of the design and must evolve with it. Follow PERSONAS.md.
- On every iteration, ask yourself whether a new feature, state or rule needs a user to show it, and whether an existing user has become pointless.
- When you add a user, set `addedIn` (the version, e.g. `"v3"`) and `addedBecause` (e.g. `"comment #12"` or `"billing added"`).
- Keep `why` and `tests` accurate, and keep `stats` matching the seed.
- Tell the user about cast changes in one line.

## 7. Hand over (spec and HiFi)

The agreed wireframe is the input for the next step; the person decides the format.
1. **Export first.** Run `wf lint`, then `wf export`. It renders every screen as every seeded user and writes `export/INVENTORY.md` (and `inventory.json`): what each user sees, the actions they can and can't take (with the reason), the fields, the dialogs, the rules each screen marks, where each screen leads, plus the register, the data model and the comment threads. It ends with the **open items**: open questions, unresolved comments, lint errors, rules no user sees, text placeholders and script errors.
   - If it lists open items, show them to the person in plain words and ask: settle them now, or hand over with them listed as open? Only on the second answer run `wf export --allow-open`.
   - It needs Chrome. If none is found, say so and offer to install it; don't write the spec from the screens' code instead.
2. Ask, in one question, how they want the spec unless they already said or the project shows it:
   - a plain Markdown document (default if they don't care);
   - a spec tool they use, such as Spec Kit, OpenSpec or a team template. Look for its traces first (for example a `.specify/` or `openspec/` folder, a template file, or a project CLAUDE.md that names one) and follow that tool's own commands and structure; don't recreate it by hand.
   If WIREFRAME.md has a Host app section, look for those traces at the repository root, not only in the prototype folder, and save the spec where that tool or the repository keeps specs.
3. **Write from the inventory, not from the code.** `export/INVENTORY.md` is the source; WIREFRAME.md adds the brief and assumptions. Read the screens' code only to explain something the inventory shows, never to add behaviour it doesn't.
4. **Keep the ids.** Each rule becomes a requirement that keeps its id (R-1), each flow a scenario (F-1), each decision a recorded decision (D-1), each open question an open item (Q-1). In a spec tool, use its own shapes (for example OpenSpec requirements with scenarios, or Spec Kit's functional requirements and user stories), with the id in the title or text.
5. Cover what the wireframe proves: roles and the permissions table, flows step by step, states per user (empty, error, limits, read-only), the data model from `seed/schema.json` (for an existing project, split into existing and new and name the code each requirement touches, from Host app), and validation. Cite the screen and user that show each requirement ("expense.html as approver").
6. **Don't add what the wireframe doesn't show.** If the spec needs something the inventory doesn't cover, list it as an open question in the spec instead of deciding it.
7. Put the inventory version at the top of the spec ("From wireframe export `e0a5a6d028ae`"), so anyone can tell which wireframe it describes. Don't invent visual design. If they want HiFi screens, the agreed wireframe, its users and the export's screenshots (`wf export --screenshots`) are the brief.
8. Save the spec where they ask; if they don't say, where the repository keeps specs, else `spec/` inside the prototype folder. Note it in the WIREFRAME.md changelog.

## Rules

- **LoFi, always.** Greyscale, wf components and tokens, real copy where known, `wf-text-ph` / `wf-image` where not. No colours, images, gradients, blurred shadows, emoji or icon fonts. `wf lint` enforces most of this.
- **No build tools or frameworks.** Use plain HTML and small inline `<script type="module">` blocks. Do not add npm packages or CDNs.
- **Working, not pictures.** Buttons do something, forms save to the store, and lists react. Use `wf.toast` and modals for outcomes.
- **One source per fact.** Rules live in WIREFRAME.md with an id, numbers in seed settings, fields in `seed/schema.json`. Screens and copy follow them; when they disagree, the wireframe is wrong.
- **Never edit** `.wireframe/comments.json` or files in `KIT`. Use `wf reply`.
- **Never change the host app's code** in an existing project. Everything you write stays inside the prototype folder (and the spec, at hand-over).
- **Plain language** with the person. Name screens and users, not files and selectors, unless they ask.
