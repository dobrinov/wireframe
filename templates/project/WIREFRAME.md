# {{NAME}}

> LoFi prototype built with /sketch. Started {{DATE}}.
> This file is the agent's memory for the prototype and the source of its spec: keep it current after every change.
> Rules, flows, decisions and open questions carry ids (R-1, F-1, D-1, Q-1) that never change or get reused.

## Brief
_The high-level prompt, in the user's words._

## Assumptions
- 

## Screens
| File | Purpose | Key components |
|------|---------|----------------|
| screens/index.html | Start screen | wf-app, wf-page-header |

## Rules
_Business rules the screens enforce: limits, validation, who may do what, what blocks what. Mark the element that shows each one with `data-rule="R-1"`. End a rule nothing on screen shows with (no screen)._

## Flows
_Step by step, naming the screens: - **F-1** Do the main job: index.html → … → …_

## Permissions
_Columns are the `Role` flag of the seeded users. Rows whose action starts with a `permission` key must match those users' `permissions`._

| Action | Admin |
|---|---|

## Decisions
_What was settled and why, citing the comment when there is one: - **D-1** … (comment #3)_

## Data model
_Collections and fields, defined in seed/schema.json (wf lint checks every seed file against it). Mark new fields **new** in an existing app._

## Seeded users
_Who they are and which states each one exercises. Mirror of seed/users.json, with reasons._

## Open questions
_Anything not settled yet: - **Q-1** …. Move it to Decisions once answered. wf export lists these as open._

## Changelog
- v1 ({{DATE}}): project created.
