# Family Office — notes for whoever works on this next

Book-keeping for a family in India: tea fields (hand-picked leaf sold to agents),
rental properties, and their own homes. All money in Indian rupees, all dates in
India time. The owner is not a developer; all changes are made by an AI tool.

## Who uses it, and how
- The owner, Ragu and Mom. These three names are the "who handled the money" choices.
- Mostly on iPhones, added to the home screen. Users are in India and the US.
- Explain things in plain language. Say what was tested and what was not.
- Keep running costs free or near free. Ask before adding anything paid.

## Where things are
- Repository branches: work on `staging`. `main` feeds the production site. Do not push to `main`
  unless the owner says to go live.
- Two Netlify sites built from the same code: staging (`*-staging.netlify.app`, Firebase project
  `manage-my-tea`) and production (Firebase project `family-office-b8b36`). `scripts/check-env.js`
  refuses to build if a site points at the wrong project (`EXPECTED_FIREBASE_PROJECT`).
- The new app is in `src/v2/`. The old app (`src/pages/`, old collections such as `tea_harvest`)
  is still there, reachable from Settings → "Open the old app", and is never written to.
- New collections are named `fo_*`. Rules: `firestore.rules`, `storage.rules`.
- Server jobs: `netlify/functions/` (backup to GitHub, nightly backup, reminder emails,
  test email, AI summary) with shared code in `netlify/lib/`.

## How the app is built
- Look (16 Dec 2026): from the owner's Figma file "Untitled" (Home, New/Edit harvest, Tea harvest log;
  desktop + phone). Cream background, dark green menu (side panel on a computer, top bar with icons on a
  phone; no bottom menu), DM Serif Display headings, soft green tiles. Colours are the tokens at the top
  of the last section of `src/v2/v2.css`; icons are the design's drawings in `src/v2/ui/Icons.js`; the
  Home header's contour lines are `src/v2/ui/art/contours.svg`. Screens not in the design use the same
  pieces (Card = serif title, `eyebrow` for the small green label; Page `kicker` for the label above
  the title). On a phone each harvest worker is a small tinted card; from 700px card width it is the
  spreadsheet line. The harvest log on a phone is one card per day with "Edit entry".
- Menu and summaries (16 Dec 2026, owner's choice: "keep the Figma look, get the rest of the look and feel
  from the old app"): the old app's menu — Overview, Tea Plantation, Rental Homes, Homes & Expenses,
  Insights, Admin — with the old tabs in each. Overview (`screens/Overview.js`): Dashboard (old KPI cards,
  segment cards with expense bars, full breakdown table, monthly chart) · Reports (`ReportsBody`) ·
  Year on year · All entries · To do (the Figma Home body). Tea: Dashboard · Harvest log · Payments ·
  Tea account · Advances · Maintenance (field work, manure, equipment) · Analytics · People & fields ·
  Weather · Field leases · Year on year (`screens/TeaMore.js`). Rentals/Homes: `screens/Estates.js`.
  Insights (`screens/Insights.js`): AI recommendations at the top, then the old flags and next-month
  forecasts (`core/flags.js`, tested), with Plan ahead and Do better as tabs. Admin = the old Settings,
  each part a tab. The AI is asked for the old style: 5–8 short bullet points, most important first
  (`core/ai.js`). Old addresses (`/reports/*`, `/settings/*`, `/tea/fields`, `/tea/equipment`) still work.
  Year on year, "This year" and "Last year" use calendar years, January to December (owner, 17 Dec 2026),
  `yearOnYear` in `core/analytics.js`, `yearBounds` in `core/util.js`.
- Screen sizes: phone layout (bottom menu) below 900px, side menu from 900px. Pages widen to 1480px
  (forms 720px) from 1400px. A `Table` that does not fit its box switches to stacked blocks by itself
  (measured, so it works at any width); Home's boxes flow into two columns from 1200px.
- `src/v2/core/books.js` is the single calculation every screen reads. Records are stored once;
  every total is derived there, and its self-checks are shown in Settings → Totals check.
  Keep it that way: never store a total.
- `src/v2/core/` is plain logic with tests (`*.test.js`). `src/v2/data/actions.js` turns a form
  into the changes to save, as one batch. Screens are in `src/v2/screens/`.
- Deleting moves a record to the recycle bin; every change is kept in `fo_history`.
- Roles: admin (Owner), manager, entry (Data entry — no money), viewer. Enforced in the rules.

## Testing before pushing
```bash
CI=true npx react-scripts test --watchAll=false src/v2
```
```bash
REACT_APP_DEMO=1 CI=true npx react-scripts build
```
Then serve `build/` on port 4173 and run `scripts/smoke-sample.js` and `scripts/e2e-sample*.js`
with Playwright. Sample mode uses made-up data in memory and never touches Firebase.
`scripts/rules-emulator-test.js` checks the database rules on the Firestore emulator.
Sample tests: `smoke-sample.js`, `e2e-sample.js` to `e2e-sample-9.js` (the what-if page is in -7,
a different per-kg rate on one harvest in -8, Tea → Worker wages in -9).

## Decisions the owner made (do not undo without asking)
- Harvest form is laid out like the paper slip, one compact row per worker (24 Nov 2026):
  Name | bag boxes (an empty box is always waiting for the next bag) | deduction | net (wage under it),
  with that worker's deduction split into water, bags and other on a thin line under the row
  (other needs a comment), and a Total row at the bottom. Wages are on net kg; each worker's wage is
  worked out in the "Deduction and wages" card. When the card is 700px or wider (iPad, computer) each
  worker is ONE spreadsheet line: Name | bags | Water | Bags | Other | Ded | Net (container query).
- Harvest and payment forms use the full width; from 1100px they split into two columns
  (payment: who/deliveries left, amount/how/photos/save right).
- Reports → Charts: income and costs, profit, costs by type, rent by house; leaf, rain, agent rates,
  water % by month; fields, agents, workers. Data in `core/analytics.js` (tested), plain SVG charts in
  `ui/Charts.js` (no library): one y-axis each, tooltip on every mark, "Table" view on every chart.
- Insights → Wage what-if (Dec 2026; old link /reports/whatif opens it, workers asked for ₹7/kg): `core/whatif.js` (tested) costs a new
  per-kg rate from the period's recorded harvests (per year at the same pace, per worker a month, effect
  on tea profit and on the share of the agent price) and seven proposals: yes, halfway, clean leaf
  (deduction at or below farm average), above a daily target, busy months, attendance bonus, and when
  the agent pays at least the usual average. Daily target and bonus days default to a typical worker's
  day and month in the records. It suggests only offers someone would actually earn.
- Tea → Worker wages (18 Dec 2026, `screens/WorkerWages.js`, data in `core/workerpay.js`, tested): for a
  period, one row per worker — harvest days, net kg, rate(s) (with kg at each when more than one), wages
  by the kg, daily-wage days/rate/amount, kind of work, earned, paid for that work, still owed, status
  (payments clear the oldest days first, as everywhere). Field work is recorded as a group (people ×
  days × rate, not by name), so it is listed below as group work with its own paid/owed status.
  Each worker's Rate column lists one line per rate with its money ("₹6 × 363.0 kg (6 days) = ₹2,178",
  "Daily wage ₹500 × 2 days = ₹1,000"), and "By rate, all workers" totals workers, days, kg and amount per
  rate (`byRate` in `core/workerpay.js`).
- The agent rate is usually unknown at harvest time; it is entered when the agent pays.
- A worker's per-kg rate can differ on one harvest only (18 Dec 2026): harvest form → Rates and expenses →
  "Different ₹ per kg for someone today?" (worker, rate, Why? — required). Saved as `kgRates[worker]` plus
  `rateNotes[worker]` on the harvest (`harvestKgRates` in `core/books.js`); the wage line shows the reason.
  Taking it off on edit goes back to the worker's usual rate (People & fields).
- Harvest log (18 Dec 2026): a small amber mark by the date when any worker was not on ₹6 a kg (shows the
  rate, or "Day wage"; names and reasons on hover); "Average agent rate" (₹ per kg priced, weighted by kg)
  and wages per kg under the list, for the chosen filters, and "avg" in the table's Rate total.
- Tea → Analytics starts with "Where each kg's price goes" (`rateBreakdown` in `core/analytics.js`, tested):
  per kg the agent paid for — rate before deductions, less water/bag/other deductions = agent rate, less
  wages and each upkeep cost (tea costs of the period as in the profit report) = net average rate kept.
- Differences between what was due and what was paid need a reason, and can carry a comment.
- Each field can have a usual agent with dates; changing it warns about past harvests that disagree.
- Manure: one purchase can hold several types sharing one transport charge; mixes record what went in
  and how many bags came out; one day's application can cover several fields at a rate per bag.
- Reading numbers from slip photos was removed (it would cost money). Photos are only stored.
- Harvests and payments can carry several photos: `photos: [{ path, at, by }]` (`at` is the upload time;
  shown in India time). Older records with one `slipPath`/`photoPath` are read as the first photo
  (`core/photos.js`) and rewritten as `photos` on the next save. Lists show only a 📷 icon (owner's choice); the dates are listed inside the entry.
  Payment photos are stored under
  `payments/` in the bucket. Only Owner and manager can add it; viewers can see it; Data entry cannot.
  storage.rules is published by hand in the Firebase console; until the `payments/` rule is published,
  the app keeps payment photos under `slips/<month>/payments-…` instead (already allowed).
- Agent payment: the delivery list has a period filter (All, week, last week, month, last month,
  dates) and Tick all / Untick all. Only ticked deliveries inside the shown dates are paid for.
- Rent months on a house run from the move-in date to today, plus any month with rent recorded
  (so no payment is hidden when the move-in date is missing, after today, or later than payments).
  Such tenancies are flagged "Check the move-in date" on Home.
- Harvest form has "To do from this harvest": each to-do is a `fo_notes` todo for a chosen person
  (default: the person picked on Home, else the first handler), naming field, day and optional worker,
  linked to `/harvest/<id>`; open ones show on that harvest with Done.
- Tea header has three small buttons side by side: "+ Harvest", "+ Agent pay", "+ Worker pay", and a Payments tab (who is
  waiting, one tap to pay, list of agent/worker payments). Payments opened from Tea (`from=tea`)
  return to Tea → Payments after saving.
- AI summaries: off by default; the Owner switches them on and picks who may use them; at most 2 a day.
- Backups: every night, only if something changed, to the storage bucket and a private GitHub repo.
- Reminder emails: per address, each person gets one combined email (rent not logged, their action
  items, optionally everything else that needs attention).

## Where things stood (16 Dec 2026)
- Netlify build credit is tight: every push to `staging` starts a build (one build covers all
  commits waiting). The owner asked to push and deploy on 30 Nov 2026 (twice); ask before pushing again if unsure.
- Staging holds the records the owner wants to keep. Next step is going live: see `PRODUCTION.md`.
  The owner is taking two backups first (production old app, and staging) and will say "go".
- Working on staging: GitHub backup, reminder emails.
- Not confirmed yet: rentals fix on the real staging data (all 3 houses should now list their months;
  any with a wrong move-in date show "Check the move-in date"), payment photo upload on the real staging site (owner reported it not saving on 22 Nov; the
  likely cause is the unpublished storage rule, now worked around; the exact error was not seen),
  the iPhone status-bar fix (needs the app re-added to the home screen),
  phone sign-in through the site's own address, AI summaries with a real key.
