# Crema Fox — Product requirements

## 1. Vision and tagline

**A better first shot with every new bag.** Help home baristas find a recipe they like and return to it when they switch beans.

**Un meilleur espresso dès l’ouverture du sac.** Crema Fox vous aide à trouver une recette à votre goût et à la retrouver quand vous changez de café.

The [README](../README.md) is the short public pitch. Keep it consistent with these requirements as the product evolves.

## 2. Personas

**Home barista.** You buy a bag every one to four weeks and pull one to four shots a day. You know how to measure dose, yield and time. At the machine you want a quick answer about what to try next. Someone else at home may use the same grinder and prefer a different recipe or language.

**Operator.** You install Crema Fox on a home server or NAS. You can run a documented command, manage the data volume and restore a backup. You may also be the barista.

## 3. Problem

A change of beans can put yesterday's grind, dose, yield and extraction time out of balance. A shared log can also mix up two people's tastes. Each person needs a reliable starting point for the new bag and a way to try a change without losing a favourite.

## 4. Requirements

The quotes below preserve both languages of the [original README at e63ddb2](https://github.com/Neural-Twiin/cremafox/blob/e63ddb29cdbaad6c159915e445b073d56c5181e4/README.md). Its informal French is historical. The current README and product use standard French with formal “vous” ([Q7](#q7)). Yield means weight in the cup.

| # | README (EN) | README (FR) | Requirement | Release |
| --- | --- | --- | --- | --- |
| R1 | "bilingual espresso assistant for home baristas" | "assistant bilingue pour les amateurs d’espresso à la maison" | Full English and French UI. Each person picks their language. | M1 |
| R2 | "find a recipe you like and get back to it when you switch beans" | "trouver une recette à ton goût et de la retrouver facilement quand tu changes de café" | Favourite recipe per person and coffee. A new bag starts from the best known recipe. | M1 |
| R3 | "identify a coffee from its bag" | "reconnaître un café à partir d’une photo du sac" | Bag photo → proposed coffee details that the person confirms. Needs a configured AI vision provider (Q4). Without one, the photo option is hidden and manual coffee entry is the path. | M2 (v1) |
| R4 | "record the grind setting, dose, yield and time" | "noter la mouture, la dose, le poids en tasse et la durée d’extraction" | Manual shot log with grind setting, dose (g), yield in cup (g) and extraction time (s). | M1 |
| R5 | "rate a shot after the first sip" | "évaluer le résultat dès la première gorgée" | Fast taste feedback, under 10 seconds, right after the shot. | M1 |
| R6 | "suggest one change for your next shot" | "proposera un seul ajustement pour le prochain espresso" | Exactly one adjustment per rated shot, or an explicit "keep this recipe". | M1 |
| R7 | "keep your favourite recipe intact" | "tout en conservant ta recette préférée" | A suggestion never alters the favourite. Only an explicit person action changes it. | M1 |
| R8 | "Everyone sharing the machine can keep their own preferences" | "Chaque personne qui utilise la machine pourra garder ses propres préférences" | One household, many people, one machine (implicit in M1). Grinders and coffees are shared. Ratings, favourites, suggestions and taste targets are per person. | M1 |
| R9 | "support self-hosting" | "une version à héberger soi-même" | One-command self-host. Manual coffee entry and the whole dial-in loop work with no AI and no third-party calls. Only photo identification (R3) needs a provider. | M1 (basic), v1 (polished) |
| R10 | "optional managed service with AI included" | "un service clé en main avec IA intégrée" | A hosted, multi-household offering where AI features need no setup. | M4 (after v1, see Q6) |
| R11 | "first version will work with manual shot logs" | "Au départ, tu pourras saisir tes données à la main" | Every input can be typed by hand. No device needed. | M1 |
| R12 | "Machine integrations are a later goal" | "La connexion aux machines est prévue pour plus tard" | Not in v1. The architecture leaves a seam for it (see Architecture). | Later |

## 5. Release boundaries

**v1** delivers R1–R9 and R11 over three milestones. See the [roadmap](roadmap.md) for the gates.

- **M1 — Manual dial-in loop.** Self-host one household. Set up a shared login, individual profiles and taste targets, shared grinders, coffees and bags. Log and rate shots, try one change and keep favourite history. Ship both languages, mobile-first layouts and WCAG 2.2 AA basics. Include a health check, automatic backup before upgrades, transactional migrations and manual recovery instructions.
- **M2 — Bag photo identification.** With a configured provider, recognise new and returning coffees from bag photos. Strip EXIF and GPS data and require confirmation.
- **M3 — v1 hardening and release.** Add guided onboarding, export/import, PWA installation and offline viewing, multi-architecture images, public documentation and the remaining upgrade tools.
- **After v1.** M4 introduces optional managed hosting (R10). Machine and scale integrations (R12) come later.

## 6. Non-goals for v1

- Machine or Bluetooth scale integrations, other brewing methods, milk drinks and latte art guidance.
- Social sharing, public recipes, community features, a global coffee catalogue or a marketplace.
- Native iOS or Android store apps, payments or offline shot entry.
- Multiple households per self-hosted instance, self-host telemetry or analytics, and web-based first-run provisioning.
- AI chat or open-ended coaching.

## 7. Core flows

1. **Operator setup.** Mount a writable local data volume and run `crema setup` before starting the server. Enter a household name, username and password. Setup refuses to overwrite existing data. A browser opened before setup shows localised instructions to run the command and start or restart the server.
2. **Sign in and pick a profile.** Use the household login. The app opens on the last profile used on this device. Otherwise, add the first person if the list is empty, or choose a profile. Each person can set English or French, their preferred yield-to-dose ratio and their target time range.
3. **Open a bag.** Choose a shared grinder or add one with its step size, finer direction and optional limits. Select a coffee or enter the roaster and name. Origin, process, roast level and bag roast and opening dates are optional. Everyone shares one implicit machine. An edit conflict asks the second editor to reload. Once a bag has shots its coffee is fixed. Archive used records to keep their history. Typing a coffee you already have (ignoring case and accents) offers that coffee instead of creating a second one, so your favourite carries over. If both a bag and its coffee are archived, unarchive both, in either order, to use the bag again. The app tells you which one is still archived.
4. **Pull, rate and adjust.** For a new bag, start with your favourite for that coffee or a blank form. Log the grinder setting, dose and yield (g), extraction time (s) and an optional note. Decimal commas and points both work. Extraction time starts empty on every form, because you measure it fresh. After **Save shot** the rating screen opens. **Rate later** leaves the shot unrated and your home screen offers to rate it. At the first sip, score taste (sour to bitter), strength (weak to strong) and overall quality (1–5). Rate in under ten seconds with at most four taps, no typing or scrolling at 360×800. Read the suggestion and its reason. The next form uses your newest shot on this bag with its suggestion applied. An unrated shot supplies its unchanged recipe and a prompt to rate. Re-rating an older shot leaves the newest shot in place.
5. **Make a favourite.** Explicitly promote any of your own rated shots. Your first favourite for a coffee is saved at once. Replacing one asks you to confirm, showing both recipes. The old one moves to your history. If your favourite changed on another screen while you were deciding, you see the new one and confirm again. A ★ marks coffees you have a favourite for. No rating, suggestion or equipment edit changes it. Both kinds of prefill check today's grinder limits. Correct a flagged grind before saving. If the grinder was archived, choose an active one and enter a new grind. Add or unarchive a grinder if none is available.
6. **Switch person.** Pick another profile to see that person's language, targets, shots, ratings, suggestions and favourites. Switching back restores your own view. Everyone sees the same equipment and coffee list.

## 8. Suggestion behaviour

After a rating, you see one change or “keep this recipe” with a one-sentence reason in your language. The [rule table](architecture.md#suggestion-engine) tries these steps in order.

1. If the grinder, bag or coffee has been archived, or the grind is now out of range, keep the recipe and explain what needs attention.
2. For balanced taste and an overall score of at least four, keep the recipe and highlight the favourite action.
3. If the yield-to-dose ratio differs from your target by more than 0.5, aim for the target yield rounded to the nearest gram.
4. For a sour, fast shot, grind one step finer. For a bitter, slow shot, grind one step coarser.
5. Otherwise add up to 2 g of yield for sourness or subtract up to 2 g for bitterness. With balanced taste, subtract up to 2 g for a weak shot or add up to 2 g for a strong one. Cap the change at the edge of your target ratio ± 0.5. If no change fits, keep the recipe with the reason “limits reached, check your grinder or dose”.

Each change stays within the allowed range. If a limit would leave the value unchanged, try the next applicable rule. If nothing changes, keep the recipe. When limits prevented a change, the reason asks you to check the grinder or dose. The engine never adjusts dose in v1.

## 9. Hosting and AI options

In M1 the operator builds from source and runs one server per volume. By default, Compose makes it reachable on the home network. See the installation and recovery guides in [English](self-hosting.md) and [French](self-hosting.fr.md).

Self-hosting uses one image and one mounted data volume per household. Once set up, manual entry and the full loop work without internet access or AI keys. There is no telemetry. Follow the [storage and recovery contract](architecture.md#storage-contract) for upgrades.

From M2, self-hosters can supply their own vision provider key. Without a provider the photo option stays hidden. With one, check the proposed coffee details before saving. You can always enter them manually. Suggestions and favourites work the same either way.

The optional managed service comes after v1. Households will have separate data and individual accounts, with AI included and no provider setup.

## 10. Open decisions

No owner question remains open for M1 sign-off. The accepted plan is CREMA-1 comment `01M9VJC2KETGSSVK9ETWFGRVC4`.

The owner confirmed two decisions for M1-03.

- CREMA-5 Q1, option b (`01M9VN4BQGSSC5BR9CYPKEZ40F`) approves the field ranges, decimal precision and rules with the yield cap in §8.
- CREMA-5 Q2, option a (`01M9VNEXEBNJ51JS3DC6ANG8EA`) sets a maximum of 1000 for grind settings, step sizes and both grinder bounds.

| Decision | CREMA-1 answer |
| --- | --- |
| Platform | [Q1 · Mobile-first web app and PWA](#q1) |
| Stack | [Q2 · TypeScript and React](#q2) |
| Suggestions | [Q3 · Deterministic rules](#q3) |
| Photo identification | [Q4 · Optional vision provider from M2](#q4) |
| Identity | [Q5 · Operator setup and household login](#q5) |
| Managed service | [Q6 · M4, after v1](#q6) |
| Language and units | [Q7 · Formal French, grams and seconds](#q7) |
| Merge policy | [Q8 · Follow the factory setting, currently `when-green`](#q8) |
| Licence | [Q9 · Apache-2.0](#q9) |

### CREMA-1 answer comments

The links above point to verbatim copies below. To retrieve an original in bb, substitute its comment ID in `bb tasks show CREMA-1 --json | jq -r '.comments[] | select(.id == "ID") | .body'`.

#### Q1

`01M9VFBJZMT9VPJ8NEFQ9596DZ`

> **Q1, answered by the person:** the plan's assumption holds (yes, a PWA; native apps reconsidered after v1.).

#### Q2

`01M9VDZVT1Z0R0Q5H3E0ANHX0T`

> **Q2, answered by the person:** the plan's assumption holds (the TypeScript stack as in §A2.).

#### Q3

`01M9VFBKG8VXPP8Y1EE0RGM1A0`

> **Q3, answered by the person:** the plan's assumption holds (deterministic rules in v1; AI may later explain, but never chooses the adjustment.).

#### Q4

`01M9VFBM2HEE9Z4DCA8K8MHTRE`

> **Q4, answered by the person:** the plan's assumption holds (yes; M1 has no photo upload; M2 adds a provider interface; self-hosters bring their own key or go without photo identification; the managed service includes it.).

#### Q5

`01M9VFBMKK6JYVF6YJ1PVAYNHZ`

> **Q5, answered by the person:** the plan's assumption holds (yes; a web setup wizard is considered in M3; individual accounts come with the managed service.).

#### Q6

`01M9VFBN5RBQWNA3WTHDT5XHEB`

> **Q6, answered by the person:** the plan's assumption holds (after v1, as M4.).

#### Q7

`01M9VFBP8G3Y2NYBWP7787NPFK`

> **Q7, answered by the person:** Standard French with the formal "vous" instead of Quebec French (fr-CA) with "tu". Each person still chooses their own language; units stay grams and seconds.

#### Q8

`01M9VFBNPK9624QYZGPKH717D1`

> **Q8, answered by the person:** the plan's assumption holds (`AGENTS.md` says "follow the factory merge policy" without hard-coding it; the setting is yours to change with `bb factory merge-policy CREMA`.).

#### Q9

`01M9VDDHWX8WX27CG3NT4SXZ9S`

> **Q9, answered by the person:** The owner selected Apache License 2.0 (SPDX Apache-2.0) before M1 sign-off. This replaces deferral. No permission to publish, change visibility or merge.
