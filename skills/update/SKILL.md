---
name: update
description: Update the Wireframe plugin to the newest version. Use when the user types /wireframe:update or asks to update Wireframe.
disable-model-invocation: true
---

# /wireframe:update

The person wants the newest version of Wireframe. Speak plainly and don't ask them to type terminal commands.

## Find the `wf` helper

This skill lives in a plugin. Its root is two folders up from this skill's base directory (`<base>/../..`); call it `KIT`. Use `node "KIT/bin/wf.js"` (it is always the copy that matches this plugin). If `node` is missing, try `~/.wireframe/runtime/bin/node`; if neither exists, tell the person to type `/wireframe:sketch` once to set things up, and stop.

## Update

1. Run `node "KIT/bin/wf.js" update`. It checks GitHub, prints what changed, and runs `claude plugin marketplace update dobrinov` and `claude plugin update wireframe@dobrinov`.
2. If it says Wireframe is already the latest, say so in one line. If it could not reach GitHub, say that and stop.
3. If a step fails, tell the person to type `/plugin`, open **Installed → wireframe** and choose **Update**.
4. After it updates, summarise the new version's changes in two or three plain lines, then say: "Restart Claude Code (quit and open it again) so the new version loads. Your prototypes switch over the next time you open them with /wireframe:sketch."

You keep running the old version until the restart, so don't start building with it after an update. Running prototype servers from an older version are replaced automatically by `wf serve`, and open browser tabs reload by themselves (tabs opened on 0.1.0 don't: ask the person to refresh them once).
