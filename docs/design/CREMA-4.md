# CREMA-4 · M1 core flows (mobile, EN/FR) — design note

**Task:** CREMA-4 (M1-D) · **Role:** Designer · **Status:** owner decisions D1–D4 final (all option A, CREMA-4 comment `01M9VMZKFGS2H6563ZT2NXGTP7`) · **Date:** 2026-12-14
**Sources:** CREMA-1 accepted plan (comment `01M9VJC2KETGSSVK9ETWFGRVC4`, §B and §D), [`docs/PRD.md`](../PRD.md) §7–8, [`docs/architecture.md`](../architecture.md) §3, [Constitution](../../.specify/memory/constitution.md) §5–6, [ADR-0004](../adr/0004-household-identity-and-cli-setup.md).

**Files in this design**

| File | What it is |
| --- | --- |
| this note | Flows, screens, states, rules for builders, the owner's decisions |
| [`CREMA-4/copy.js`](CREMA-4/copy.js) | The copy deck: 244 strings, EN + FR, ICU format. Builders lift keys into the locale files. |
| [`CREMA-4/copy.md`](CREMA-4/copy.md) | The same deck as a readable table (generated) |
| [`CREMA-4/mockups.html`](CREMA-4/mockups.html) | Low-fidelity mockups of 30 screens/states. Open `?gallery=1` to see them all in both languages. |
| [`CREMA-4/shots/`](CREMA-4/shots/) | 60 screenshots (30 screens × EN/FR) at 360×800 |
| [`CREMA-4/check-copy.mjs`](CREMA-4/check-copy.mjs), [`CREMA-4/render-mockups.mjs`](CREMA-4/render-mockups.mjs) | The FR copy-length and 360×800 fit checks; [`render-report.md`](CREMA-4/render-report.md) is their last output |

The mockups are a design artefact, not product code. Their look (colours, type) is a placeholder; the structure, order, states and copy are the design.

---

## 1. Owner decisions (final)

Four choices change how the product behaves. The owner chose **option A for all four** (recorded by the Lead on CREMA-4, comment `01M9VMZKFGS2H6563ZT2NXGTP7`). The rest of this note is built on those choices. The options that were not chosen stay in the tables below as a record of what was considered and why.

| Decision | Chosen |
| --- | --- |
| D1 Rating input | A. Three tap rows + Save (4 taps) |
| D2 Active profile | A. Remember the last profile on the device; the person's name is always in the top bar |
| D3 Replacing a favourite | A. Confirm only when one already exists, comparing old and new |
| D4 After Save shot | A. Go straight to First sip, with "Rate later" |

### D1 · How a shot is rated (R5, X17)

| Option | How it works | For | Against |
| --- | --- | --- | --- |
| **A. Three tap rows + Save (chosen)** | Taste (5 choices), Strength (3), Overall (1–5) on one screen, nothing preselected, then **Save rating**. | Exactly the 4 taps X17 describes. Everything visible at once, so a mis-tap is fixed before saving. Re-rating shows the old answers in the same layout. Measured: fits 360×800 with about 250 px to spare in both languages. | One tap more than B. |
| B. One question per screen, auto-advance | Tap taste → next screen → tap strength → tap overall → saved. | 3 taps, very large targets. | Saving on the last tap means a mis-tap is saved (needs Undo). Auto-submitting on a radio change goes against the forms guidance we follow. Three screens to go back through to fix an answer. |
| C. Taste × strength grid | One 5×3 grid gives taste and strength in one tap, then overall, then Save. | 3 taps. | A two-dimensional grid is hard to read half-awake and hard for screen readers (one control, two values). Small cells at 360 px. |

### D2 · Which profile is active when someone opens the app (R8, ADR-0004)

| Option | How it works | For | Against |
| --- | --- | --- | --- |
| **A. Remember the last profile on this device (chosen)** | After the first pick, the app opens straight on that person. A chip with their initial and name sits in the top bar on every screen; tapping it offers **Switch person**. | Zero friction when each person uses their own phone, which is the common case. | On one shared tablet, someone can log a shot as the wrong person if they ignore the chip. |
| B. Ask "Who's brewing?" after 30 minutes idle | The picker appears when the app is reopened after a break. | Safer on a shared device. | One extra tap every morning for everyone, including people on their own phone. |

Profiles have no passwords either way (ADR-0004).

### D3 · Replacing a favourite (R7, X15)

| Option | How it works | For | Against |
| --- | --- | --- | --- |
| **A. Confirm only when replacing (chosen)** | First favourite for a coffee: saved at once. If one exists: a dialog compares the current favourite with this shot; **Replace favourite** or Cancel. | "Favourite is sacred" (Constitution §5.3): a stray tap never replaces it. | One extra tap when replacing. |
| B. Replace at once, toast with Undo | Toast "Saved as your favourite" with **Undo**. Undo promotes the previous favourite's shot again. | Fastest. | Undo is a second promotion, so the favourite history gains two extra entries. The toast disappears after a few seconds. |

### D4 · What happens after **Save shot** (R5)

| Option | How it works | For | Against |
| --- | --- | --- | --- |
| **A. Go straight to First sip (chosen)** | Saving the shot opens the rating screen for it, with **Rate later**. | The phone is already in hand at the first sip; no navigation stands between the person and the 10-second rating. | Someone who logs before tasting sees the rating screen early; they tap Rate later. |
| B. Return to the bag | Saving goes back to the bag, where the shot shows **Rate**. | Calmer if people log long before tasting. | Adds a find-and-tap step at the moment R5 is timed. |

---

## 2. Principles used throughout

1. **One obvious next action per screen.** One filled (primary) button; everything else is outlined or text.
2. **Never lose what someone typed.** A refused or failed save keeps every value on screen and says plainly that nothing was saved.
3. **Say what happened, in the person's language, and what to do next.** Every error message ends with an action.
4. **History is shown as it was.** Archived things stay visible in history with an "Archived" badge; nothing is silently swapped.
5. **No hidden rules in the UI.** Ranges, the suggestion and the prefill come from `packages/domain`; the UI only displays them (Constitution §6).
6. **Mobile first, 360 × 800.** Single column; touch targets at least 44 × 44 px (48 px for buttons and fields, 56 px for rating choices); no sideways scrolling.

---

## 3. Structure and navigation

```
 (before sign-in)                 (signed in, profile chosen)
 ┌───────────────┐   ┌─────────┐   ┌──────────────────────────────────────────────┐
 │ S0 Not set up │   │S1 Sign  │──▶│ S2 Who's brewing? ──▶ S3 Add person (first)  │
 └───────────────┘   │   in    │   └───────────────┬──────────────────────────────┘
   shown while       └─────────┘                   ▼
   /healthz says                     ┌── bottom nav ───────────────────────────────┐
   setup_required                    │ Brew (S4)   │ Coffees (S7/S8) │ Grinders (S9)│
                                     └─────┬───────┴─────────────────┴──────────────┘
                                           │ Next shot / Rate last shot / bag card
                     ┌─────────────────────▼────────────────────────────────────┐
  task screens       │ S10 Log a shot ─Save─▶ S11 First sip ─Save─▶ S12 Next shot│
  (no bottom nav)    │      ▲  prefill               │ Rate later      │         │
                     │      └──────── Log next shot ◀─┴─────────────────┘         │
                     │ S5 Open a bag ─Open bag─▶ S10 (prefilled from favourite)    │
                     │ S13 Bag & your shots · S14 Favourite (confirm, history)     │
                     └────────────────────────────────────────────────────────────┘
 Top bar on every signed-in screen: back (task screens) · title · person chip
 (chip menu: Switch person · My settings · Sign out)
```

- **Home is bag-centred (S4, "Open bags").** A home barista thinks "next shot of this bag". Each open bag is one card with one primary button. (Alternative considered: a single "Log a shot" button followed by a bag picker. Rejected: one more step on the most frequent path, and it hides the unrated-shot prompt.)
- **Task screens hide the bottom nav** (S3, S5, S6, S9 form, S10–S12, S14) so a thumb can't jump away mid-task. Back returns to where the task started.
- **Language before a profile is chosen** (S0–S2): the first `fr*` or `en*` entry of the browser's languages, otherwise English. A text button in the top bar switches it ("Français" / "English", each written in its own language) and is remembered on this device. **Once a profile is active, the profile's language wins.** Signing out returns to the device language.
- **Profile language change** applies as soon as **My settings** is saved.

---

## 4. Critical paths

**Golden path (X1), first person, empty household:**
S0 (operator runs `crema setup`, restarts) → S1 sign in → S3 "Who uses this machine?" (straight there, no people yet) → S4 empty home → **1. Add your grinder** (S9 form) → **2. Open a bag** (S5) → S10 log the shot (empty form, grinder preselected because it is the only one) → **Save shot** → S11 rate (4 taps) → S12 suggestion → **Log next shot** → S10 prefilled with the change badged → Save → S11 rate → S12 → **Make this my favourite**.

**Daily path, existing bag — the one that must be fast:**
S4 → **Next shot** (prefilled) → type time and yield → **Save shot** → S11: 4 taps → S12 shows the one change. Three screens, no typing during rating.

**New bag of a known coffee (R2):** S4 → **Open a new bag** → S5 pick coffee (★ marks coffees with your favourite) → **Open bag** → S10 prefilled from the favourite.

**Confusing moments, and how the design handles them**

| Moment | Risk | Design answer |
| --- | --- | --- |
| Which way is "finer" on my grinder? | Backwards suggestions forever | No default; two radio cards in words ("Lower numbers are finer"), plus a hint saying a wrong choice reverses every suggestion. Save shows an error until one is picked. |
| What changed in the prefilled form? | Person repeats the old recipe | Banner says where the values came from; the one field the suggestion changed carries a badge "Suggested · was 36". |
| Typing a coffee that already exists | Favourite not found for the new bag (R2 silently broken) | Case-insensitive roaster + name match against all coffees, archived included: "You already have Pilot Coffee Guji Hambela. Use it so your favourite carries over." |
| Re-rating an older shot | Expecting the next shot to use that suggestion | S12 says "This isn't your newest shot on this bag, so your next shot still starts from the newest one." and offers Back, not Log next shot. |
| Favourite button on a mediocre shot | Thinking a favourite needs a good rating | Allowed (any rated shot, X15); highlighted as primary only for row 1 ("balanced and ≥ 4"). |
| "Keep this recipe" after a bad shot | Looks like the app gave up | Every keep has a specific reason (row 9 balanced vs limits reached vs row E), never a bare "keep". |
| Grinder limits edited by someone else | Unsavable form | Flag on open with the old value and the allowed range (S10 state C). |

---

## 5. Screens and states

Copy keys refer to [`copy.js`](CREMA-4/copy.js). Screenshots: `shots/<screen>-<en|fr>.png`.

### S0 · Not set up (M1-05; X12)

Shown whenever `GET /healthz` reports `setup_required`, and when sign-in returns `not_set_up`.

- Title `setup.title`; body `setup.body`; the command in a code block: `docker compose run --rm crema crema setup`; **Copy command** (toast `setup.copied`); `setup.then`; primary **Reload**; hint `setup.why`.
- Reload re-checks `/healthz`. Still `setup_required` → inline `setup.stillNotReady` (the server only sees the new database after a restart, §B).
- Language toggle in the top bar. Nothing else: no sign-in form on this screen.
- Screens: [`setup-en`](CREMA-4/shots/setup-en.png), [`setup-fr`](CREMA-4/shots/setup-fr.png).

### S1 · Sign in (M1-05; X11)

- Username (`autocomplete=username`, no autocapitalise/autocorrect), password (`current-password`) with a **Show** toggle (`aria-pressed`), primary **Sign in**, hint `signin.forgot` (points to `crema reset-password`).
- The household name is **not** shown before sign-in (nothing about the household is public).
- States: wrong credentials → `error.invalid_credentials` above the form (doesn't say which field); `not_set_up` → S0; network → `error.network` with **Try again**; submitting → button busy and disabled until the response (no double post).
- After sign-in: remembered profile (D2-A) → S4; otherwise S2; no people yet → S3 in "first person" mode.

### S2 · Who's brewing? (profile picker) (M1-05; X4)

- One large button per person (avatar initial, name, a small EN/FR badge), **Add a person**, text button **Sign out**. Hint `picker.household`.
- Order: alphabetical (stable; nobody is "first").
- Reached after sign-in and from the chip menu **Switch person**. Picking a person switches language, targets and all personal lists at once.

### S3 · Add / edit person (M1-05; X4)

Fields (field contract): **Name** (1–40), **Language** (two choices, each label in its own language, default = current UI language), **Target ratio** (`1:` + number, − / + by 0.1, 1.0–4.0, default 2.0, hint `person.ratioHint`), **Target time** from / to in seconds (defaults 25 / 30; from 10–60; to above from, up to 90). Hint `person.targetsHint`.

- First person: title `person.firstTitle` + `person.firstBody`; after saving, that person is active and lands on S4 (empty).
- Edit ("My settings" from the chip): same form, **Save**; toast `person.saved`; language applies at once.
- Removing a person is not in M1 (no API in the plan).

### S4 · Brew home: open bags (M1-07, empty state M1-06)

- Title `home.title` ("Open bags"), **Open a new bag** (top), then one card per active bag of an active coffee.
- Card: coffee name, roaster, opened date; your last shot on this bag (`home.lastShot`) or `home.noShotsYet`; ★ badge if you have a favourite for the coffee.
- Card buttons: if your newest shot on this bag is **unrated** → primary **Rate last shot**, secondary **Next shot**; otherwise primary **Next shot**. Tapping the card body opens S13.
- Order: bags you shot most recently first, then the rest by opened date, newest first.
- **Empty household** (no grinder or no bag): title `home.emptyTitle` and a 3-step list: **1. Add your grinder** (primary while no active grinder exists), **2. Open a bag of coffee**, 3. Log and rate a shot. Steps already done are shown checked.
- Bags are shared, so another person's bag appears too, with "No shots from you yet".

### S5 · Open a bag (M1-06)

1. **Which coffee?** Search field, list of active coffees (★ where you have a favourite), **New coffee**. Archived coffees are hidden; the search also matches them and offers **Unarchive and use**.
2. **Open a bag** form: if new coffee, **Roaster** and **Coffee name** (required), then **More details** (collapsed: origin, process, roast level — all optional, free text). Then **Roast date** (optional) and **Opened on** (optional, prefilled with today, editable). Primary **Open bag**.
- Duplicate guard: while typing roaster + name, a case- and accent-insensitive exact match shows `coffee.duplicate` with **Use this coffee** (or **Unarchive and use**).
- After **Open bag** → S10 for this bag: prefilled from your favourite for the coffee, else empty.

### S6 · Edit coffee / edit bag (M1-06; X14)

- Same fields as S5. **Bag coffee is locked once the bag has shots:** the coffee shows as read-only text with `bag.coffeeLocked`. If the server still answers 422 `bag_has_shots`, show `error.bag_has_shots` and keep the form.
- Every save sends the loaded `version`; 409 → the stale-edit dialog (§6.1).
- Actions at the bottom of the edit screen: **Archive** / **Unarchive**, then **Delete** (§6.3).

### S7 / S8 · Coffees list and coffee detail (M1-06, favourite part M1-08)

- S7: roaster · name, `coffees.bags` count, ★ where you have a favourite. Toggle **Show archived** (archived rows show the Archived badge and an **Unarchive** button).
- S8: details, **Edit**; bags (active first, archived labelled); **Your favourite** card (recipe, grinder, `coffee.favouriteSince`) or `coffee.noFavourite`; **Earlier favourites** list (`coffee.favouriteRange`), newest first. A favourite on an archived grinder shows the grinder with the Archived badge.
- Archive hint on S8: `archive.coffeeNote` (its bags leave the pickers; favourite and history stay).

### S9 · Grinders list and grinder form (M1-06; X16)

- List: name, `grinder.range.*` summary, **Add a grinder**, **Show archived**.
- Form fields: **Name**; **Which way is finer?** — two radio cards, **no default**, hint `grinder.finerHint`; **Step size** (default 1, > 0, hint `grinder.stepHint`); **Lowest setting** / **Highest setting** (optional, ≥ 0, lowest < highest; hint `grinder.boundsHint`).
- Saving without a direction: error summary at the top, focus moves to the direction group, message `grinder.finerRequired` ([`grinderForm-en`](CREMA-4/shots/grinderForm-en.png)).
- Editing a grinder that has shots: no warning is needed for bounds (history is never rewritten, the hint says so); changing the direction shows `grinder.directionChangedHint`.
- Opened from the shot form (no active grinder): after saving, return to the **same** shot form with the new grinder selected and every typed value intact.

### S10 · Log a shot (M1-07 same-bag prefill; M1-08 favourite prefill; X8, X16)

Layout, top to bottom: bag card (coffee, roaster; the bag is fixed — to log on another bag, go back) · prefill banner · **Grinder** (picker of active grinders) · **Grind setting** with **Coarser** / **Finer** buttons around the field · **Dose (g)** and **Yield in cup (g)** side by side · **Time (s)** with the live ratio and target time beside it · **Note** (optional) · **Save shot**.

- Fields use `type=text inputmode=decimal`; both `18,5` and `18.5` are accepted in either language. Values are displayed in the person's locale (FR `18,5`). Grind is shown with as many decimals as the grinder's step size (step 1 → `12`, step 0.5 → `12.5`).
- **Coarser / Finer** move by the grinder's step size in its `finerIs` direction and stop at the bounds (the button at a bound is `aria-disabled`). If the value is out of range, the first press goes to the nearest bound.
- Live hint: `shot.ratio` and `shot.timeTarget` (display only, computed by domain helpers).
- Validation messages (§6.5) appear after leaving a field or on Save, never on every keystroke, **except** the prefill flags below, which show as soon as the form opens.
- **Save shot** → toast `shot.saved` → S11 (D4-A).

**Prefill states** (the banner text and field states; "prefill re-check" is the domain function from M1-03):

| # | Source and equipment | Banner | Grinder field | Grind field | Dose / yield / time |
| --- | --- | --- | --- | --- | --- |
| A | Newest shot on this bag, rated, suggestion `adjust` | `shot.prefill.suggestion` | that grinder | shot value, or the suggested value with the badge `shot.changedBadge` | shot values; yield badged if the suggestion changed it; **time empty** |
| B | Newest shot on this bag, rated, suggestion `keep` | `shot.prefill.suggestion` | that grinder | shot value | shot values, time empty |
| U | Newest shot on this bag, **unrated** | `shot.prefill.unrated` + **Rate it** | that grinder | shot value | shot values, time empty |
| F | First shot by you on this bag, favourite exists for the coffee | `shot.prefill.favourite` | favourite's grinder | favourite value | favourite values, time empty |
| E | No shot on this bag, no favourite | `shot.prefill.empty` | the only active grinder, else the grinder of your most recent shot if active, else empty | empty | empty; hints show your targets |
| C | A/B/U/F but the grind is **out of the grinder's current range** | as the source | that grinder | the old value, flagged at once: `shot.grindOutOfRange` with the range text | as the source |
| R | A/B/U/F but that grinder is **archived** | as the source | **empty** ("Choose a grinder") | **empty**, info hint `shot.grinderArchivedHint` (the value the prefill would have used and the grinder's name) | dose and yield prefilled; time empty |
| N | R, or E, with **no active grinder at all** | as the source | replaced by the warning card `shot.noGrinderTitle` / `shot.noGrinderBody` with **Add a grinder** and **Unarchive a grinder** | empty, disabled | as the source |

- Time starts empty in every state: it is measured fresh each shot, and a stale prefilled time is easy to save by accident. *(Design choice, not in §B; reversible.)*
- **State N:** **Save shot** is disabled, with `shot.saveBlockedNoGrinder` right above it and linked by `aria-describedby`. This is the one place a save button is disabled to block a save, because the plan requires it (§B "Archiving") and there is nothing on the form the person could change to make it valid.
- Shot form for an **archived bag** is never reachable: archived bags are not on S4, and S13 for an archived bag offers **Unarchive** and **Open a new bag** instead of Next shot.
- Screens: A [`shotSuggested`](CREMA-4/shots/shotSuggested-en.png), U [`shotUnrated`](CREMA-4/shots/shotUnrated-en.png), C [`shotOutOfRange`](CREMA-4/shots/shotOutOfRange-fr.png), R [`shotArchivedGrinder`](CREMA-4/shots/shotArchivedGrinder-en.png), N [`shotNoGrinder`](CREMA-4/shots/shotNoGrinder-en.png).

### S11 · First sip (rate) (M1-07; X17)

![Rate screen, French, 360×800](CREMA-4/shots/rate-fr.png)

- Header: back, title `rate.title`; under it the shot summary `rate.summary` (coffee · dose → yield in time · grind) so the person knows which shot they are rating.
- Three groups (`fieldset` + `legend`, native radios styled as segments, each segment ≥ 56 px tall):
  - **Taste** −2…+2: `Very sour · Sour · Balanced · Bitter · Very bitter`
  - **Strength** −1…+1: `Too weak · Just right · Too strong`
  - **Overall** 1–5: large numbers, with `1 = poor` and `5 = great` under the ends; each number's accessible name is "4 out of 5".
- **Save rating** (primary), **Rate later** (text). First rating: nothing preselected. Re-rating: previous answers preselected, button **Update rating**.
- Missing group on Save → `rate.missing` under that group, focus moves to it. No typing anywhere.
- Saving: button busy, then S12. Failure: `error.network` / `error.unexpected` inline; choices stay selected; nothing saved (rating and suggestion are one transaction, §B).
- **Measured** (render-mockups.mjs, 360×800, both languages): page height 800 px (no scroll), all controls in view, **4 taps** (one per group + Save) produce a valid submit. The X17 timed trials (under 10 s) are M1-07's QA job.

### S12 · Your next shot (suggestion) (M1-07)

![Suggestion screen, English, 360×800](CREMA-4/shots/suggAdjust-en.png)

- A card announced as a status (`role=status`, focus moves to its heading): **headline**, the **change** in large type (adjust only), and the **one-sentence reason**.
- Below: primary and secondary actions per the table, a small rating summary with **Edit rating**, and **Done** (back to S4).

| Engine output (row → `reasonKey`, names proposed for M1-03) | Headline | Change line | Primary | Secondary |
| --- | --- | --- | --- | --- |
| E(a) `grinder_archived` | `sugg.keep` | — | Log next shot (opens state R) | — |
| E(b) `bag_archived` (bag archived) | `sugg.keep` | — | **Open a new bag** | **Unarchive this bag** |
| E(b) `bag_archived` (coffee archived, bag active) | `sugg.keep` | — | **Open a new bag** | **Unarchive this coffee** |
| E(c) `grinder_out_of_range` | `sugg.keep` | — | Log next shot (opens state C) | Make this my favourite |
| 1 `dialled_in` | `sugg.keep` | — | **★ Make this my favourite** (or the badge "Your favourite" + Log next shot if it already is) | Log next shot |
| 2 `ratio_off` | `sugg.adjust.yieldRatio` | `sugg.change.yield` | Log next shot | Make this my favourite |
| 3 `sour_fast` / 4 `bitter_slow` | `sugg.adjust.grindFiner` / `…Coarser` | `sugg.change.grind` | Log next shot | Make this my favourite |
| 5 `sour` / 8 `strong` | `sugg.adjust.yieldUp` | `sugg.change.yield` | Log next shot | Make this my favourite |
| 6 `bitter` / 7 `weak` | `sugg.adjust.yieldDown` | `sugg.change.yield` | Log next shot | Make this my favourite |
| 9 `balanced` | `sugg.keep` | — | Log next shot | Make this my favourite |
| 9 `limits_reached` | `sugg.keep` | — | Log next shot | Make this my favourite |

- Reason sentences are `reason.<key>`. Variables come from stored records only (the shot, the rating, the stored suggestion), never from the person's *current* targets, so an old suggestion never shows numbers that weren't used to compute it. That is why `reason.ratio_off` gives the shot's ratio but not the target.
- When only the coffee is archived at rating or re-rating, show `reason.coffee_archived` as the E(b) copy variant. **Unarchive this coffee** restores the coffee (§6.4) so its active bags reappear in pickers. **Open a new bag** still leads to S5 for another coffee.
- Re-rating an **older** shot (not the newest on its bag): the card shows its new suggestion, plus `sugg.olderShot`; the primary button is **Back** (to S13), not Log next shot ([`suggOlder`](CREMA-4/shots/suggOlder-en.png)).
- Screens: [`suggLimits`](CREMA-4/shots/suggLimits-fr.png), [`suggBagArchived`](CREMA-4/shots/suggBagArchived-fr.png), [`suggCoffeeArchived`](CREMA-4/shots/suggCoffeeArchived-fr.png), [`suggOutOfRange`](CREMA-4/shots/suggOutOfRange-fr.png), [`suggDialledIn`](CREMA-4/shots/suggDialledIn-en.png), [`suggRatio`](CREMA-4/shots/suggRatio-fr.png).

### S13 · Bag and your shots (M1-07, favourite actions M1-08)

- Bag details (roaster, origin, roast and opened dates), **Edit**, **Archive**.
- **Your favourite** for this bag's coffee (if any).
- **Your shots on this bag**, newest first: date, recipe, grinder (Archived badge if so), rating summary or the "Not rated" badge, the stored suggestion (`shotRow.suggestion` / `shotRow.keep`) exactly as computed. Per row: **Rate** (unrated) or **Edit rating**; **Make this my favourite** on rated rows only; unrated rows show `shotRow.rateToFavourite` instead.
- Only the active person's shots are listed (X4). Archived bag: header badge, **Unarchive**, **Open a new bag**; history still shown.

### S14 · Favourite (M1-08; X15)

- Entry points: S12 and S13 rows. Only on your own rated shots (the UI never offers it otherwise; a 422 `shot_not_rated` still gets `error.shot_not_rated`).
- No favourite yet for the coffee → saved at once, toast `fav.saved`.
- One exists (D3-A) → dialog `fav.replaceTitle`, `fav.replaceBody`, side-by-side **Current favourite** / **This shot**, primary **Replace favourite**, **Cancel** ([`favReplace-fr`](CREMA-4/shots/favReplace-fr.png)).
- History lives on S8 (and S13 shows the active one).

---

## 6. Messages for failures

### 6.1 Stale edit, 409 `stale_version` (grinder, coffee, bag; X14)

Modal dialog: `error.stale_version.title`, `error.stale_version.body` (with the record's name), a card **Your unsaved edits** listing each field the person changed and the value they typed, and one button **Reload**. Reload fetches the latest record into the form; the list of their edits stays visible above the form until they save or leave, so they can re-apply them by hand. The first save always wins (no merge, no overwrite). Screen: [`staleVersion-fr`](CREMA-4/shots/staleVersion-fr.png).

### 6.2 Bag changed while logging a shot, 409 `stale_version` on `recordShot`

Not a dialog: a notice at the top of S10 (`error.stale_bag.title` / `.body`) with **Load latest bag**. That refreshes only the bag card (and highlights it if the coffee changed); **grind, dose, yield, time and note stay as typed**. The person checks the bag and taps Save shot again. Screen: [`shotStaleBag-en`](CREMA-4/shots/shotStaleBag-en.png).

### 6.3 Delete refused, 409 `in_use` — "archive instead"

1. **Delete** (last action on an edit screen) → confirm dialog `delete.confirmTitle` / `delete.confirmBody`, **Delete** and **Cancel** (Cancel has focus).
2. If the server answers 409 `in_use`, the dialog's content changes to `error.in_use.title` and the body for that record type (`error.in_use.grinder` / `.bag` / `.coffee`), primary **Archive instead**, **Cancel**. Nothing was deleted, and the copy says why.
3. **Archive instead** archives it (sending the loaded version) and shows the archive toast.
Screens: [`inUse-en`](CREMA-4/shots/inUse-en.png), [`inUseCoffee-fr`](CREMA-4/shots/inUseCoffee-fr.png).

### 6.4 Archive and unarchive (M1-06)

- Archive is reversible, so no confirmation: toast `archive.done` with **Undo** (= unarchive). Unarchive from the "Show archived" lists or the record's screen; toast `unarchive.done`.
- Archived records leave every picker (an archived coffee takes its bags with it) and keep their Archived badge wherever history shows them.
- A shot save that hits 422 `archived_equipment` (someone archived the grinder or bag while the form was open): notice `error.archived_equipment.grinder` or `.bag` on S10; values kept; the grinder case clears the grinder picker so another can be chosen.

### 6.5 Field validation (X8)

One message per field, in the person's language, naming the allowed range: `valid.dose`, `valid.yield`, `valid.time`, `valid.grindMin`, `valid.note`, `valid.ratio`, `valid.timeMin`, `valid.timeMax`, `valid.name40`, `valid.step`, `valid.bound`, `valid.minBelowMax`; unparseable text → `valid.number` with a locale example (`18.5` / `18,5`). On Save with errors: an error summary (`valid.errorSummary`) at the top and focus on the first invalid field. Fields are `aria-invalid` and linked to their message.

### 6.6 Network, server error, signed out

- Network: `error.network` + **Try again**; never claim something saved unless the server said so.
- 5xx: `error.unexpected`.
- 401 during a save (session ended): `error.session_expired` and a sign-in step **over** the current screen. Shot and rating values must survive it; after sign-in the person taps Save again (never resubmitted automatically). The mechanism (overlay or redirect with a kept draft) is the builder's choice.

---

## 7. Accessibility notes (X9)

- Rating groups are `fieldset` + `legend` with native radios (visually hidden with the `clip-path` recipe, not `display:none`), so arrow keys and screen readers work without ARIA. **Deliberate deviation:** the star-rating guidance prefers a range input for 1–5 ratings, but a range input on touch needs a drag (iOS Safari doesn't jump to a tapped point), which breaks "one tap per score"; numbered radios keep one tap and match the other two rows.
- Selected state is not colour alone: filled background plus an inner outline and bold text.
- Focus: visible 3 px outline; on arrival at S12 focus moves to the suggestion heading; dialogs use native `<dialog>` with `showModal()` and `autofocus` on the safe action (Cancel) for destructive confirmations, on the primary action otherwise.
- Touch targets ≥ 44 px (checked by the mockup audit on every screen, both languages).
- Text: 16 px minimum in fields (no iOS zoom), `text-wrap: balance` on headings; no truncation except the person chip, whose full name is in its accessible name.
- The page lang attribute follows the UI language; the language choices carry their own `lang`.

---

## 8. FR copy length and 360 × 800 fit — evidence

Commands (run from the repository root on this branch):

```
node docs/design/CREMA-4/check-copy.mjs
CHROME=<chrome-headless-shell> node docs/design/CREMA-4/render-mockups.mjs
```

| Check | Result |
| --- | --- |
| Every key has EN and FR; ICU placeholders match | 244 strings, 0 errors |
| Informal French (`tu`, `toi`, `ton`, `ta`, `tes`, `t’`) — the X6 list | 0 |
| French `; : ? !` preceded by a narrow no-break space | 0 errors |
| Total length FR / EN | 1.20× (8,695 vs 7,276 characters) |
| Over-budget strings in tight slots | 0 (the two grinder-direction cards were budgeted as buttons, then re-slotted as full-width labels that may wrap) |
| FR more than 1.4× EN in tight slots | 23, e.g. `common.save` "Enregistrer" (2.75×), `home.nextShot` "Prochain espresso" (1.89×) — each checked in the renders below |
| 30 screens × EN/FR rendered at 360×800 | 60 renders, **0 problems**: no sideways scroll, no clipped text, no rating label over 2 lines, no target under 44 px, every dialog fits |
| Rate screen | Fits without scrolling in EN and FR; 4 taps submit a complete rating |

What the renders showed and the design accepts: in French the two buttons on an unrated bag card ("Évaluer le dernier" / "Prochain espresso") wrap to two lines each, and long screen titles ("Première gorgée", "Noter un espresso") wrap beside the person chip. Neither clips or overflows. Full table: [`render-report.md`](CREMA-4/render-report.md).

The renders used this host's default sans-serif (DejaVu Sans is the only sans family installed), which is wider than the system fonts of most phones, so real devices should have more room, not less.

---

## 9. Hand-off: who builds what

| Task | Screens and states from this note |
| --- | --- |
| M1-05 (CREMA-7) | S0, S1, S2, S3; top bar, person chip and menu, bottom nav shell; pre-profile language rule; 401 handling (§6.6) |
| M1-06 (CREMA-8) | S4 empty state, S5, S6, S7, S8 (without favourites), S9; archive/unarchive (§6.4); delete and `in_use` (§6.3); stale edit (§6.1); duplicate-coffee guard |
| M1-07 (CREMA-9) | S4 cards, S10 states A, B, U, C, R, N; S11; S12 incl. row E, limits and older-shot cases; S13; §6.2; §6.4 `archived_equipment`; §6.5 |
| M1-08 (CREMA-10) | S10 states F (and C, R, N from a favourite); S14 incl. D3; S8 favourite and history; ★ markers on S4, S5, S7 |

Points the planners of those tasks need to settle (not owner decisions):

- **Reason keys** (S12 table) are proposed names; M1-03 owns the final list. The design needs `balanced` and `limits_reached` to be distinct keys for row 9.
- **S4 needs, per bag, the active person's newest shot and whether it is rated**; S6 needs to know whether a bag has shots (to lock its coffee before the user tries). Either can come from list endpoints in M1-06/M1-07.
- Copy keys here are proposals; the locale files may rename them, but every string should keep its meaning and both languages.

## 10. Out of scope here

Photo identification, export/import, guided restore, upgrade log, volume lock, managed service (M2–M4); removing a person; shot timers or scale input; offline shot entry; visual identity (logo, final colours and type).
