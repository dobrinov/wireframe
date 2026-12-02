# Screen patterns

Copy these patterns; they keep every prototype working the same way. A complete example lives in `KIT/examples/expense-approvals/`.

## Project layout
```
WIREFRAME.md          brief, screens, rules, flows, permissions, decisions, data model, users, changelog
screens/index.html    start screen (served at /)
screens/<name>.html   one file per screen; link between them with /<name>.html
screens/app.css       optional: local styles (tokens only)
screens/components.js optional: local wf-* components (see STYLE.md recipe)
seed/users.json       the cast of seeded users (see PERSONAS.md)
seed/<id>.json        that user's data: { "data": { "<collection>": [ … ] } }
seed/shared.json      data every user sees, merged under their own
seed/schema.json      the data model every seed file must follow (wf lint checks it)
export/               written by wf export at hand-over: INVENTORY.md and inventory.json
```

## Spec register (WIREFRAME.md)
The wireframe becomes a spec, so everything a spec needs has an id that never changes or gets reused:

```markdown
## Rules
- **R-1** Lodging over `settings.policyLimit` (€150) is flagged "Over policy". It is not blocked. Shown on expenses.html, approvals.html.
- **R-2** The submitter gets an email when an expense is rejected (no screen).

## Flows
- **F-1** Submit an expense: expenses.html → New expense → Submit for approval → expense.html shows Pending.

## Permissions
| Action | Submitter | Approver |
|---|---|---|
| `submit` Add and submit own expenses | ✓ | ✓ |
| `approve` Approve others' expenses | – | ✓ |

## Decisions
- **D-1** Breaches are flagged, not blocked (comment #4).

## Open questions
- **Q-1** Can approvers edit the amount?
```

- **Rules** are anything a developer must implement the same way: limits, validation, who may do what, what blocks what, what happens automatically. Put the element that shows a rule under `data-rule="R-1"` (several: `data-rule="R-1 R-4"`; from a script: `el.setAttribute('data-rule', 'R-1')`). When a rule names screens ("Shown on expenses.html"), `wf export` checks that a seeded user really sees it there.
- **Numbers in rules live in seed data** (`settings.policyLimit`), and screens read them from `wf.store`. Never write a threshold as a literal in a screen: copy and behaviour drift apart.
- **Permissions** columns are the `Role` flag of seeded users (`flags.Role`). A row starting with a `` `permission` `` key must match each of those users' `permissions`, and `wf lint` checks it.
- **Decisions** cite the comment that settled them. **Open questions** stay open until answered, and `wf export` won't hand over while any are left (unless the person agrees).
- `wf lint` reports undefined ids, rules no screen marks, screens that don't exist and permission mismatches.

## Data model (seed/schema.json)
Every collection and single value in the seed files is declared, and `wf lint` checks every seed file against it:

```json
{
  "collections": {
    "expenses": { "fields": {
      "id": "id", "merchant": "string", "amount": "number", "date": "date",
      "status": ["draft", "pending", "approved", "rejected"],
      "byId": "ref:team", "receipt": "boolean", "reason": "string?",
      "managerId": { "type": "ref", "to": "team", "optional": true, "new": true, "description": "Who approves it" }
    } },
    "team": { "fields": { "id": "id", "name": "string", "role": ["Submitter", "Approver"], "email": "email" } }
  },
  "values": { "settings": { "fields": { "policyLimit": "number", "currency": "string" } } },
  "user": { "plan": ["free", "pro"], "permissions": { "type": "array", "items": ["submit", "approve"] }, "memberId": "ref:team?" }
}
```
Types: `id`, `string`, `number`, `integer`, `boolean`, `date` (YYYY-MM-DD), `datetime`, `email`, an enum (a list), `ref:<collection>`, `<type>[]`, `object`. A field is required unless it ends in `?`. `user` lists the fields on seeded users that screens branch on. In an existing app, mark new collections and fields `"new": true`. Don't store what screens can compute (an "over policy" flag): compute it from the record and settings.

## Shared shell
Every screen repeats the same shell, so navigation always works. Keep the nav identical across screens. The active item highlights itself.
```html
<wf-app>
  <wf-sidebar brand="Ledgerline">
    <wf-nav-item href="/" icon="dashboard">Dashboard</wf-nav-item>
    <wf-nav-item href="/approvals.html" icon="inbox" id="nav-approvals">Approvals</wf-nav-item>
  </wf-sidebar>
  <main>
    <wf-page> … </wf-page>
  </main>
</wf-app>
```
Set a live count on a nav item with `wf.mount`, or by setting its `count` attribute once the store is ready.

## List screen (tabs, select, bulk action, empty state)
```html
<wf-page-header title="Approvals"><button data-variant="primary" id="approve" disabled data-tip="Select rows first">Approve selected</button></wf-page-header>
<wf-tabs id="tabs" tabs="Waiting,Done"></wf-tabs>
<wf-table id="table" sortable selectable empty="Nothing waiting" empty-text="New expenses from your team appear here.">
  <table><thead><tr><th>Merchant</th><th>By</th><th class="wf-num">Amount</th></tr></thead><tbody id="rows"></tbody></table>
</wf-table>
<script type="module">
  const wf = await window.wfReady;
  const ui = { tab: 'Waiting' };                       // screen state lives in a plain object
  const rows = () => wf.store.where('expenses', (e) => (ui.tab === 'Waiting') === (e.status === 'pending'));
  const render = wf.mount('#rows', () => wf.html`${rows().map((e) => wf.html`
    <tr data-id="${e.id}" data-href="/expense.html?id=${e.id}">
      <td>${e.merchant}</td><td>${e.by}</td><td class="wf-num">${wf.format.money(e.amount)}</td>
    </tr>`)}`);                                        // re-renders on every store change
  document.getElementById('tabs').addEventListener('change', (e) => { ui.tab = e.detail.value; render(); });

  const table = document.getElementById('table');
  const btn = document.getElementById('approve');
  table.addEventListener('selection', (e) => { btn.disabled = !e.detail.ids.length; });
  btn.onclick = () => {
    const ids = table.selected;
    ids.forEach((id) => wf.store.update('expenses', id, { status: 'approved' }));
    btn.disabled = true;
    wf.toast(`Approved ${ids.length}`);
  };
</script>
```
`wf.mount` returns its paint function: call it after changing `ui` state. Store changes repaint by themselves.

## Detail screen
```js
const wf = await window.wfReady;
const item = wf.store.get('expenses', wf.params.id);
if (!item) document.querySelector('wf-page').innerHTML = '<wf-empty variant="error" title="Expense not found"><a class="wf-btn" href="/">Back</a></wf-empty>';
```

## Create / edit form
```html
<form class="wf-form" id="f">
  <wf-field label="Merchant" required><input name="merchant"></wf-field>
  <wf-field label="Amount"><input name="amount" type="number" step="0.01"></wf-field>
  <wf-row justify="end"><a class="wf-btn" href="/expenses.html">Cancel</a><button data-variant="primary">Save</button></wf-row>
</form>
<script type="module">
  const wf = await window.wfReady;
  document.getElementById('f').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = wf.formData(e.target);
    if (!v.merchant) { e.target.querySelector('wf-field').setAttribute('error', 'Required'); return; }
    const it = wf.store.add('expenses', { ...v, amount: Number(v.amount), status: 'draft', by: wf.user.name });
    wf.toast('Expense saved');
    setTimeout(() => wf.go(`/expense.html?id=${it.id}`), 400);
  });
</script>
```
Use a `wf-modal` for quick creates that stay on the same screen.

## Permissions and plans: branch on the seeded user
```js
const canApprove = wf.user.permissions?.includes('approve');
approveBtn.disabled = !canApprove;
if (!canApprove) approveBtn.dataset.tip = 'Only approvers can approve expenses';
if (wf.user.plan === 'trial_expired') document.querySelector('wf-page').prepend(Object.assign(document.createElement('wf-banner'), { innerHTML: 'Your trial has ended' }));
```
Put the fields you branch on (`role`, `plan`, `permissions`, `limits`…) into each user in `seed/users.json`. They come through as `wf.user`.

## Empty, loading and error states
- Each list must render a `wf-empty` for a user with no data (the `empty` attribute does this for `wf-table`).
- Where a loading state matters to the design, render a `wf-skeleton` first, then swap in the data after `setTimeout(…, 600)`.
- Errors: `wf-empty variant="error"` or `wf-alert variant="problem"`.

## Sign-in and onboarding screens
The harness already handles who the user is (press U). Add a sign-in screen only if the product's own sign-in flow is part of what is being designed. It can just `wf.go('/')` on submit.

## Shared world (multi-role workflows)
By default every seeded user has a private copy of their seed data. When people in different roles act on the same records (an accountant drafts, an owner approves, the bank reviews), put `"world": "shared"` at the top of `seed/users.json` and keep all data in `seed/shared.json`:
```json
{ "world": "shared", "users": [ … ] }
```
- Every user reads and writes **one** copy.
- Switching user (U) keeps what the previous user did.
- "Reset data" in the toolbar resets the whole world.
- Each user's seed file is ignored. Give users the fields screens branch on instead (`kind`, `companyId`, `memberId`…).

Changes made in one tab or iframe show up live in every other open page, because the store syncs through `storage` events.

## Embedded apps (iframes inside a host app)
To prototype a new app embedded in an existing one:
- Put the host pages in `screens/`.
- Put the embedded app in `screens/<app>/` (e.g. `screens/features/`).
- The host loads it with `<iframe src="/features/x.html">`.

Both are served from one origin, so they share the signed-in user and the store. Still talk through `postMessage`, so the integration contract is designed and visible.

The harness handles iframes:
- Only the top window shows the toolbar and the user switcher.
- Comment mode follows the top window, so you can click inside an iframe and comment on it.
- U pressed inside a frame opens the switcher in the top window.
- Comments record the embedded screen and the host page (“… (embedded in /requests.html)”).

Make the host size inline iframes to their content: the embedded page posts its `document.documentElement.scrollHeight` through a `ResizeObserver`.

Show the iframe boundary in the wireframe, e.g. a dashed frame with a mono label, so reviewers see what is new and what is legacy. `~/Wireframes/proflow-bank` is a worked example. It has a legacy bank with embedded Requests, an Assistant and a Notification center.
