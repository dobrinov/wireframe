# Changelog

What changed in each version of Wireframe. Prototypes show the entries newer than the installed version in an update banner, and the entries for the installed version under **What's new**.

To release: add a `## <version> · <date>` section at the top, set the same version in `package.json` and `.claude-plugin/plugin.json` (the tests check they match), and push to `main`. Claude Code only offers an update when the version number changes. Keep each line short and written for the people using the prototypes.

## 0.5.8 · 2026-12-03

- **B switches back to Browse.** Every toolbar button now shows its shortcut on hover: U for the user switcher, B for Browse, C for Comment, T for Threads and H to minimise or show the toolbar.
- The minimise (×) button's tooltip shows again, and tooltips hide while their popover is open.

## 0.5.7 · 2026-12-03

- **One thing selected at a time.** Opening Threads leaves comment mode, starting a comment closes Threads, and Browse stops looking selected while a toolbar popover is open.
- **The agent has an icon.** Its status shows as a dot at the corner of a small robot head.

## 0.5.6 · 2026-12-02

- **Comments are indigo, the agent is teal.** Pins, highlights and comment cards now match the indigo tool layer, and the agent's colour moved from blue to teal so the two never look alike.
- **A slimmer toolbar.** Browse, Comment, Threads, agent status and Theme are icons; hover or tab to one to see its name and shortcut.
- **Threads open as a popover** above the Threads button, which stays highlighted while it's open. Click it again, press T or Esc, or click outside to close.
- The outline around your name in the toolbar only shows on hover.

## 0.5.5 · 2026-12-02

- The toolbar shows the new logo’s coloured blocks on their own, without the dark tile, so the mark sits cleanly on the indigo bar.

## 0.5.4 · 2026-12-02

- **New logo.** Wireframe now has a screen-layout mark (header, sidebar and content blocks) on the same dark tile as the other tools at dobrinov.github.io/tools.

## 0.5.3 · 2026-12-02

- **The tool now looks different from your wireframe.** The toolbar, user switcher, comments, threads and menus are deep indigo, so they never blend into the grey wireframe underneath.
- **Hover a user to see their details.** In the user switcher, hovering (or arrowing to) someone shows why they exist and what to test with them. Click anywhere on the row to sign in.

## 0.5.2 · 2026-12-02

- **New `/wireframe:update` command.** Type it in Claude Code to get the newest version of Wireframe. Update notices and the prototype banner now point to it. `/sketch update` still works.

## 0.5.1 · 2026-12-02

- **Update notices in Claude Code.** When a newer version of Wireframe is out, Claude Code tells you as a session starts, with how to get it: type `/sketch update`. Before, only open prototypes showed it.
- Wireframe now checks for new versions every hour instead of every 12 hours.

## 0.5.0 · 2026-12-02

- **Wireframe themes.** The new Theme button in the toolbar gives the wireframe its own colours: Paper (the current warm grey), Sage, Graphite or Lilac. The toolbar, pins and comments keep their look, so you can always tell the tool from the design.
- **Light and dark.** Each theme has a light and a dark mode, or System to follow your computer. Your choice is remembered for each prototype in this browser, and the component library's live examples follow it too.

## 0.4.2 · 2026-12-02

- **Switching users is a menu now.** The user button opens a small menu instead of a full-screen window, so the page stays in view. Hover a user to sign in as them, or open the arrow on their row to see why they exist and what to test. Arrow keys, Enter and Esc work too.
- The minimised toolbar is now the same height as the open one.

## 0.4.1 · 2026-12-02

- **Put the toolbar anywhere.** Drag it by the dots and it stays where you drop it. It snaps into the usual corners and edges only when you bring it close to one.
- **Smaller when minimised.** The minimised toolbar is just the dots and the logo. Click the logo or press H to open it again.

## 0.4.0 · 2026-12-02

- **From wireframe to spec.** `/sketch spec` now starts with `wf export`. It renders every screen as every test user and writes `export/INVENTORY.md`, a fixed list of what each user sees and can do, which the spec is written from. It also lists anything still open (questions, unresolved comments, placeholder text) before you hand over.
- **Rules, flows and decisions with ids.** `WIREFRAME.md` now has Rules, Flows, Permissions and Decisions sections. Each item has an id (`R-1`, `F-1`, `D-1`) that the screens and the spec point to.
- **Checked data model.** `seed/schema.json` describes the test data, and `wf lint` checks every seed file against it. Lint also checks the rules, permissions and screens named in `WIREFRAME.md`.
- **Toolbar out of the way.** Drag the toolbar by its handle to any corner or edge, or minimise it to a small chip with the arrow button or H. The chip still shows the current user, open threads and agent status. Both are remembered per project.
- When a comment needs your decision, Claude asks instead of guessing, even when it handles comments in the background. It keeps `WIREFRAME.md` up to date after every round of comments.

## 0.3.1 · 2026-11-26

- Prototypes no longer reload while you're writing a comment or a reply: they wait until you've posted it.
- Fewer update checks when you're offline, and **What's new** says so when update checks are turned off.

## 0.3.0 · 2026-11-26

- **Usage counts.** `wf` now sends anonymous counts (installs, updates, prototypes created and opened, comments sent to the agent) with only the version and operating system. Nothing about you or your prototypes. Turn it off with `wf telemetry off`.
- Restarting a prototype after an update is more reliable, and the agent keeps listening across the restart.

## 0.2.0 · 2026-11-26

- **Update notices.** When a new version of Wireframe is out, prototypes show a banner with what changed and how to update. Type `/sketch update` in Claude Code to get it.
- **What's new.** After updating, prototypes show what the new version brings. Find it any time in the toolbar's **⋯** menu.
- **Images in comments.** Paste or drop screenshots into a comment; the agent sees them too.
- New `wf` commands: `wf update` checks for a new version, `wf changelog` lists what changed.

## 0.1.0 · 2026-11-26

- First release: `/sketch` builds working LoFi prototypes from a one-line brief, with seeded test users, a user switcher, on-screen comments that reach Claude Code, and the `wf` component library.
- Existing-project mode: inside a code repository, `/sketch` reads the app first and wireframes the change on top of it.
