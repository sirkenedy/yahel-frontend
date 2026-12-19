# Decisions and open questions

Append only. A reversed decision gets a new entry that names the one it replaces.

## Decided in 0.1 (all subject to this review)

| ID | Decision | Reason |
|---|---|---|
| A-1 | Base the system on Apple HIG principles; do not copy Apple's assets or exact palette. | Longevity comes from the principles. See `hig-research.md`. |
| A-2 | Three-tier tokens: primitive, semantic, generated CSS. Product code uses semantic only. | Restyling without touching screens. |
| A-3 | System font stack with Inter fallback; no SF font files. | SF is licensed for Apple platforms only. |
| A-4 | Text roles named after iOS text styles, with touch and pointer size classes. | One vocabulary across web and native. |
| A-5 | Single accent (blue `#0064E0` light, `#4C9AFF` dark) across all apps; per-app hue is identity only. | Clarity and continuity across the suite. |
| A-6 | Text contrast of 4.5:1 enforced by the token build. | Accessibility by construction. |
| A-7 | Glass only for floating chrome, with a solid fallback. | Deference without dated imitation of Liquid Glass. |
| A-8 | People are circles, organisations are rounded squares. | Personal versus organisation context readable at a glance. |
| A-9 | Token names are prefixed `--ws-` and treated as a public API. | Safe evolution. |

## Decided in 0.2 (after checking Apple's live guidelines, 2026-11-11)

| ID | Decision | Reason |
|---|---|---|
| B-1 | Adopt Apple's eight reintroduced principles as experience principles; keep clarity, deference, depth and continuity as visual principles. | Apple's stated principles changed in June 2026. UX decisions need their own test. |
| B-2 | Add increased-contrast overrides for light and dark, held to 7:1 for text. | Apple requires light, dark and increased-contrast variants for custom colours. |
| B-3 | Extend the palette to twelve hues (add mint, cyan, brown). | Parity with Apple's system palette. |
| B-4 | Add an emphasized weight to every text role. | Matches Apple's December 2025 type update. |
| B-5 | Raise glass opacity and add a clear variant with a 35% dim layer for media. | Apple's regular and clear variants; iOS 27 moved toward more legibility. |
| B-6 | Destructive buttons are never the default or the prominent choice in a dialog. | Apple's button role rules. Supersedes the filled red button shown in 0.1. |
| B-7 | Hold all text to 4.5:1 regardless of size; touch targets never below 44; pointer minimum 28. | Deliberately stricter than Apple's minimums. |
| B-8 | Add patterns, writing, inclusion and right-to-left, privacy, input, imagery, governance and a coverage map. | 0.1 covered visual foundations only; a system also needs behaviour and language rules. |
| B-9 | Add scale tokens for borders, focus ring, opacity, icon sizes and stacking order. | Remove the last reasons for raw values in components. |

## Decided in 0.3: the open questions, closed by test (2026-11-11)

Each decision lists the options tried, how they were tested, the result and the reason. Colour measurements are reproducible with `node design-system/scripts/decision-tests.mjs`. Where a decision rests on analysis or an assumption rather than a measurement, it says so.

### D-1 App colours: replace the whole set, not just Mail

- **Options tested:** Mail as blue (same as the accent), cyan, sky, deep cyan, mint, brown, yellow; then the full nine-app set, every pair, since the apps always appear together in the launcher.
- **Test:** colour difference (OKLab ΔE × 100) for normal vision and under simulated red-green colour blindness (Machado 2009), plus white-glyph contrast. Targets: 15 normal, 8 colour-blind (6 is the floor when a second cue exists; app icons have a glyph).
- **Result:** changing Mail alone fixes nothing. The 0.2 set's worst pairs were 7.9 normal (Mail and Docs) and 2.2 colour-blind; with Mail moved to cyan they were still 8.0 (Calendar and Chat) and 2.3 (Docs and Meet). A constrained search over each app's hue family found a set scoring 14.9 normal and 6.9 colour-blind across all 36 pairs, with every white glyph above 3:1 and Mail 10.1 from the accent.
- **Decision:** Mail `#2389E2`, Calendar `#AC040C`, Drive `#0C7B60`, Docs `#5335CF`, Sheets `#38A017`, Slides `#EF6505`, Chat `#D040B9`, Meet `#92009C`, Admin `#4A4B55`. Each app keeps its familiar colour family. The build now fails if any app hue drops below 3:1 against a white glyph.
- **Why not higher scores:** sets reaching 8 colour-blind needed a maroon Calendar and a brown Drive, which lose the familiar associations. 14.9 against a target of 15 is accepted as within rounding.

### D-2 Icon family: Phosphor

- **Options tested:** Phosphor 2.1.1, Lucide 1.72, Tabler 3.51 (packages downloaded and inspected); Material Symbols considered and ruled out without download.
- **Test:** coverage of 80 icons the suite needs; filled variants for the 12 tab-bar icons; weights available to match text weight; licence.
- **Result:**

| | Needed icons found | Filled, of 12 tab icons | Weights | Licence |
|---|---|---|---|---|
| Phosphor | 80 of 80 | 12 | thin, light, regular, bold, fill, duotone | MIT |
| Lucide | 80 of 80 | 0 | one outline, stroke adjustable | ISC |
| Tabler | 80 of 80 | 11 | outline, filled | MIT |

- **Decision:** Phosphor. It is the only one with both a full filled set (our tab bars mark selection with a filled icon) and drawn weights to pair with text weight, which is the behaviour of Apple's SF Symbols we most wanted to keep. Material Symbols has the same capabilities but would make a Google alternative look like Google.
- **Applied:** 83 icons in three weights vendored under `assets/icons/`, renamed to our own names so the family can be replaced later.

### D-3 Font hosting: system font first, self-hosted Inter Variable behind it

- **Options:** (a) system fonts only; (b) Inter on every platform; (c) San Francisco where the OS has it, self-hosted Inter elsewhere.
- **Test:** measured download cost from the Inter Variable package. Latin subset 48 KB, Latin Extended 85 KB, loaded by unicode range.
- **Decision:** (c). Apple devices download nothing and keep the native face. Other platforms get one 48 KB file and a consistent look in place of Segoe UI on Windows and Roboto on Android. (a) costs nothing but gives three different-looking products; (b) makes Apple users download a font to replace a better one.
- **Not measured:** metric differences between San Francisco and Inter in a browser. Line heights are fixed by token, so small width differences do not move layouts.

### D-4 Name and mark: keep "WorkSync Space"; orbit mark

- **Name:** kept. It is already the name in the repository's documentation, plans and architecture files. No alternative was tested, and no trademark search was done; one is needed before public launch.
- **Mark options** (drawn on the Decisions page of the canvas): A, a ring with a centre point (orbit); B, two interlocking arcs (sync); C, a two-by-two grid of tiles.
- **Test:** by construction rules, not with people. At 16 px, does it stay two shapes or fewer with strokes of at least 1.5 px; does it work in one colour; can it be mistaken for a control or another company's mark.
- **Decision:** A. B reads as the refresh control that appears throughout the product. C is too close to Microsoft's four-square mark. A is two shapes, works in one colour, and reads as both an orbit and a person in a space. Files: `assets/logo/`.

### D-5 Free storage and plans: 15 GB free; 100 GB and 2 TB paid

- **Options for free storage:** 5, 10, 15, 20 GB.
- **Evidence:** published free tiers in November 2026: Google 15 GB, Apple iCloud 5 GB, Microsoft OneDrive 5 GB, Proton up to 5 GB, Dropbox 2 GB, MEGA 20 GB. Paid reference points: Google 100 GB at 1.99 USD a month; Microsoft 100 GB at 1.99 USD; Apple from 0.99 USD. Figures come from comparison articles, not the providers' own pricing pages.
- **Decision:** **Free 15 GB**, shared across Mail, Drive and the editors. **Plus: 100 GB at 1.99 USD a month. Max: 2 TB at 9.99 USD a month.** Annual billing at ten months' price.
- **Why:** the product is positioned against Google, so anything under 15 GB loses the comparison on the first line. 20 GB costs a third more per free account for an advantage few people would notice. Paid tiers match the market's best-known price points because a newcomer cannot charge more than Google for the same storage.
- **Condition, not tested:** margin. At an object-storage list price of 0.023 USD per GB a month, a full Plus plan costs 2.30 to store against 1.99 revenue, and a Max plan breaks even at about 22% full. These prices work only if storage costs about 0.010 USD per GB or less, or average use stays low. **Check against real infrastructure cost before launch**; the sizes can stand even if prices move.

### D-8 Storage warnings: by space left, capped by percentage

- **Options:** fixed percentages (80 / 95 / 100) for all plans; or space-left rules.
- **Test:** applied each rule to the three plans. Fixed percentages warn a 2 TB customer with 400 GB still free, which is noise.
- **Decision:** **Getting full** when space left is at most 20% of the plan or 20 GB, whichever is smaller. **Almost full** when space left is at most 5% or 5 GB, whichever is smaller. **Full** at the limit.

| Plan | Getting full at | Almost full at |
|---|---|---|
| Free, 15 GB | 3 GB left | 750 MB left |
| Plus, 100 GB | 20 GB left | 5 GB left |
| Max, 2 TB | 20 GB left | 5 GB left |

### D-6 Coded library: three layers; React with React Aria on the web

- **Options:** React, Vue, Svelte, or framework-neutral Web Components for the web library.
- **How decided:** analysis against requirements, not a benchmark. What was actually built and checked is the framework-neutral layer.
- **Decision:** (1) tokens as CSS and JSON, (2) a framework-neutral CSS component layer on native HTML, (3) React 19 with TypeScript and React Aria Components for behaviour.
- **Why:** the hard part of a component library is accessible behaviour (focus traps, keyboard patterns, overlays, screen-reader announcements), and React Aria is the most complete maintained implementation of it, including right-to-left and touch. TypeScript matches the existing NestJS codebase. Keeping all visuals in layer 2 means the choice of React can be revisited without redrawing anything, and server-rendered pages and emails share the same styles. Web Components were rejected for weaker form and accessibility integration; Vue and Svelte for the lack of an equivalent to React Aria.
- **Built now:** `packages/css/components.css` with 22 parts and a demo page; `scripts/check-css-tokens.mjs` fails on any raw colour or unknown token. The React layer is not started.
- **Left open on purpose:** native app technology. Tokens are emitted as `dist/tokens.json` so either native or cross-platform apps can consume them.

### D-7 Dark base: near-black

- **Options tested:** true black `#000000`; near-black `#0E0E11` with grouped areas at `#050506`; dark grey `#1C1C1E`.
- **Result:**

| | Primary text | Tertiary on top layer | Card against grouped |
|---|---|---|---|
| True black | 19.3 | 4.8 | 1.22 |
| Near-black | 17.7 | 4.8 | 1.18 |
| Dark grey | 15.6 | 3.9 (fails 4.5) | 1.27 |

- **Decision:** near-black. Dark grey fails text contrast on the top layer. True black passes but collapses the difference between the content pane and the grouped background, which layouts rely on, and pure black behind moving text smears on OLED screens. Near-black keeps both surfaces and grouped areas are already almost black for OLED power saving.

### D-9 Languages: English at launch; right-to-left tested from the first component

- **Decision:** launch in English. Every component is tested in Arabic and with 50% longer pseudo-text before it is marked Stable, whether or not Arabic ships at launch. Next languages, in order: French, Arabic, Portuguese, Spanish.
- **Why:** mirroring is cheap when built in and expensive to retrofit, so it is a design-system requirement regardless of market timing. The order of later languages is an assumption about reach, not tested against market data; reorder freely.

### Chart colours

- **Test:** the eight-colour order was searched for the best separation between neighbours, then validated for lightness band, chroma, colour-blind separation, normal-vision separation and contrast, in light and dark.
- **Result:** light: all five checks pass (worst neighbour 21.8 colour-blind, 30.6 normal). Dark: all five pass after re-stepping (18.3 and 28.2). For charts where any two series can touch (scatter, maps), only blue, amber and red pass every pair, so those charts are capped at three series.
- **Applied:** `tokens/chart.json`; rules in `foundations/data-visualisation.md`.

### Smaller defaults accepted in 0.3

Set while writing the specs and patterns, where no rule existed. Each is a reasonable default, not a tested result, and can be changed in its spec.

- Toggle "on" and unread badges use the accent. Badges cap at "99+".
- Toast: bottom centre in compact width, bottom leading otherwise; stays at least 5 seconds; recalled with the Undo shortcut.
- Storage meter: "getting full" and "almost full" both use the warning colour, and the per-app segments merge into one fill from "getting full" onward.
- Time picker steps by 15 minutes. Notifications have three urgency levels; lock-screen text is generic when previews are hidden.
- Chat: Enter sends on pointer devices; messages can be edited and deleted after sending, with a marker. Undo send period is set by the person.
- Calendar invitations: "Accept", "Maybe", "Decline".
- Irreversible bulk admin actions require typing a confirmation. Security emails cannot be turned off and carry no tracking.
- Illustration sizes: 64, 120 and 200.
- Sizes: dialogs and popovers up to 320, sheets 480 or 720, sidebar 264, reading width 68 characters.
- Where Apple's guidance differs and ours was kept, the list is in `hig-research.md`.

### Name changed to Yahel (2026-11-12)

The owner decided the product name is **Yahel**. This replaces the name kept under D-4. The orbit mark is unchanged. Earlier entries in this log still say "WorkSync Space" because they record what was true when written. A trademark search for "Yahel" is still needed before launch.

### Password field: show control (2026-11-12)

- The secure text field is `PasswordField` in `@yahel/ui`. The show control is an icon-only toggle button inside the trailing edge of the field, with an accessible name that changes between "Show password" and "Hide password" and `aria-pressed` for its state.
- The owner of the form may control the revealed state, so sign-in hides the password again on every submit.
- The eye icon is a small inline SVG, because `design-system/assets/icons` is not in the repository yet. Replace it with the vendored icon when the set is added.
- The toggle has a tooltip with the same text as its name, using the new `Tooltip` in `@yahel/ui` built from `components/tooltip.md`.
- The control wrapper is left to right, so in right-to-left layouts the label mirrors while the password and its toggle keep their order. A read-only field keeps a working toggle, because revealing a value does not edit it; a disabled field disables it.
- The icon stroke uses `border.control` until an icon stroke token exists.
- Rejected: a text button ("Show") beside the field, which wraps and overflows at 200% text on narrow screens; revealing only while pressed, which cannot be used with a keyboard or assistive technology.

### Daylight field outline: stronger than drawn (2026-11-22)

- The account designs draw the field and code-box outline as 22% ink on white, about 1.6:1 against the paper canvas. The owner's direction is that control boundaries meet 3:1 in all four themes.
- The outline is now its own token, `color.daylight.control-line`: `#8A8C99` in light, `#6F7494` in dark, and the mute text colour in the increased-contrast themes. It is checked at 3:1 against the canvas, the field and the surface by the token build. The same token outlines the radio mark of a choice.
- It is the lightest neutral that passes, so the look stays as close to the drawing as the rule allows. Quiet buttons, cards and rows keep the drawn hairline: their text, not their edge, identifies them.
- Rejected: keeping the drawn value in the default themes and strengthening it only with increased contrast (what was first built).

### Daylight sign-in: departures from the boards (2026-11-22)

- **Back link on every step.** The boards show steps without a Back link because each board opens its step directly; the prototype shows one whenever there is a step before. Built: every step that has an earlier step has a Back link, and the first steps have none.
- **Reset code and backup codes.** The boards draw every code as six digits. The backend's reset code is six letters and numbers, so the recovery code step takes letters and numbers and its label says "6-character code". Second-step backup codes are ten characters and do not fit the boxes, so "Use a backup code" swaps the boxes for an ordinary field.
- **Passkeys** are offered wherever the browser supports them, not only on devices with a fingerprint or face reader, so a passkey on a phone or a security key works.

### Daylight personal sign-up: departures from the boards (2026-11-22)

The reasons, and what was rejected, are in `docs/decisions.md` F-39 to F-54.

- **Order of the two code screens.** The boards put the emailed code at question 3 and the texted code at question 5. Both come after "Agree and create account", because neither code can exist before the account does. They show no "0N / 06" count, the existing-email button reads "Continue" rather than "Send code", the emailed code offers "Use a different address" and "Sign in instead", and the texted code offers "Skip for now".
- **Progress and receipt.** Progress reads "01 / 06 · Your name" as the boards draw. The receipt is the list on the review; no summary is shown beside the question, which the brief describes but no board draws. The receipt lost its shadow and its row-by-row rise to match the review board.
- **Selects.** Month, gender and phone country are the platform's select, styled as a flow field, not the drawn list with a search box. The closed country field reads "+234 Nigeria".
- **Codes** are six letters and numbers ("6-character code"), not six digits.
- **Back link** on every question that has an earlier one, as in sign-in.
- **Password help** states the backend's rule beside the design's length; a password already chosen is never shown again, so on return the field is empty with a line saying it is saved.
- **Ready.** "Continue to Yahel" in place of "Open Yahel Mail"; no app tiles, tour or account menu. The header shows the account's initials, as drawn, without a menu. The finishing mark is the emblem in two rings without the animated glow.
- **Review.** Hidden values are announced as "Hidden"; Terms and Privacy Policy open in a new tab; on a computer the checkboxes are shorter than a touch target so the action is in view at the board's size.
- **Address.** A taken address offers the server's free alternatives, not ones made from the birth year; the domain shown is the configured one.
- **Demo label.** A tab at the top edge of the page, not a pill at the bottom, so it never covers an action.

### Daylight error and feedback states: departures from the boards (2026-11-22)

The reasons, and what was rejected, are in `docs/decisions.md` F-55 to F-64. The component spec is `components/flow-states.md`.

- **Not built because they reveal whether an account exists.** "We couldn't find a Yahel account with that email", "That email already has a Yahel account", and the suspended and paused screens straight from the email step. "Wrong password" keeps the neutral words "That email and password don't match", beside the field as drawn.
- **Not built because the backend sends nothing to build them from.** "{n} tries left", the warning before the last try, "Send the code again" on sign-in, "Continue to {provider}", the organisation's name, "15 minutes", a message per field for a refused registration.
- **Dialog.** A session that ended, and "signed out everywhere", are the Expired whole screen, not a dialog.
- **Whole screens.** Wording that states what the app cannot know is dropped (see F-59). The error screen keeps "Start again" or "Back to sign in" in place of "Contact support", and shows the reference only when there is one.
- **Toast.** One at a time; the icon takes the text colour rather than the opposite theme's tone; the close control is 44 px.
- **Banner.** A neutral hairline rather than a 22% mix of the tone (the tone's colour under increased contrast); actions are 44 px pills rather than 36 px.
- **Countdown.** The 429 banner counts down but the step's button stays pressable.
- **Tints.** `color.daylight.danger-tint`, `warning-tint` and `success-tint` are solid colours in the dark themes (the boards draw 12% of the tone over the canvas), so their contrast can be checked.

## Decided with the shared header and account menu (2026-12-19)

| ID | Decision | Reason |
|---|---|---|
| D-1 | Replaces A-8 for accounts: every account's face is a circle, personal or work; the line under its name carries the context ("Admin · Northwind Studio", "Work account", "Personal account"). Groups and apps keep rounded squares. | One face for the same account in every app (`docs/decisions.md` F-144). |

## What is still open

| ID | Item | Why it cannot be closed here |
|---|---|---|
| O-1 | Testing with real people | No guideline or decision above has been tested with users. Plan in `research-plan.md`. |
| O-2 | Plan prices against real costs | See the condition under D-5. |
| O-3 | Trademark search for the name | Legal work. |
| O-4 | Native app technology | Depends on team and timeline, not design. |
| O-5 | React component layer | Stack decided; code not written. |
| O-6 | Illustrations | Style rules exist in `foundations/illustration.md`; no artwork drawn. |

### Daylight workspace sign-up: departures from the boards (2026-11-22)

The reasons, and what was rejected, are in `docs/decisions.md` F-70 to F-77. The component spec is `components/flow-business.md`.

- **Date of birth.** The second question, "And who are you?", also asks for a date of birth, with one line saying why. The backend requires it to create any account and refuses an administrator younger than the country's age of consent.
- **Country.** Country, state and the phone's country are the platform's select, as in personal sign-up. The "You seem to be in {country}" note is not built: nothing detects a location.
- **Back link** on every step that has an earlier one.
- **Dialogs.** Neither dialog is built, because there is no dialog component yet. The business address is its own step, reached from checkout with "Add business address" or "Edit"; the registered business name and the tax ID are not asked for. The warning that the trial is for teams of up to 10 is a banner where the number of people is chosen, with "Try with 10 people".
- **Checkout.** Two columns from 1024 px, as drawn, with the order summary kept in view; one column below, in the board's mobile order. "Billing address is the same as my business address" is on the gateway step; unticked, it asks for the card's billing address (`docs/decisions.md` F-103). The promo code is entered on the plan step only; checkout shows it applied. The seats block is not a card of its own. Where the board says "Card details are encrypted and processed in Nigeria" the screen says it is a demonstration and no card is charged: the checkout is a stand-in.
- **Plan.** The card names the plan on one line ("Yahel Business"), not "Yahel" above "Business".
- **Claimed domain.** The banner drops "Unfinished claims are released after 14 days".
- **The bank's code** is six digits. A declined card, a wrong code, an expired code and a code spent by too many tries have words written for this build; no board draws them.
- **Where the code goes.** The administrator step and Ready each carry a note, not drawn on the boards, saying plainly that the confirmation code is emailed to the new address on the business's domain and that it must be a mailbox the person can open now: on the administrator step, if it is not, don't continue yet; on Ready, sign in only once it is. The backend sends the code nowhere else (`docs/decisions.md` F-78, O-16). "Sign in to Admin" leads to sign-in until the administrator's first sign-in is built.
- **Not offered in a release build** unless its deployment switches it on (`VITE_BUSINESS_SIGN_UP=on`, F-78): until the backend can send the code to a mailbox the person already has, the type screen's business choice says it isn't available yet, as it did before this flow existed.
- **Without plans or a registrar** (any build that is not a demo) the flow is the business, the person, a domain already owned, the administrator's sign-in, then the workspace: four questions, with "Agree and create workspace".

### Daylight error and feedback states: corrections (2026-11-22)

The reasons are in `docs/decisions.md` F-65 to F-68.

- **A request that gets no answer** is a banner on the step ("We can't reach Yahel right now", with "Try again"), as the code map draws for a lost connection. It no longer takes the step's place; the whole "getting an upgrade" screen is only for a declared outage (503).
- **Sign-in paused.** The screen names no address and promises nothing about a reset: the pause is the backend's general rate limit. A 403 with no code of its own is a banner, "This account can't sign in right now"; "This account is turned off" is shown only for a suspended-account code, which the backend does not send yet.
- **"Confirm your email first"** is now a step in sign-in, not a banner: the emailed code is entered there, a new one can be asked for after the usual pause, and a right code finishes signing in.
- **A time on another day** is shown with its date.

### Daylight admin first sign-in: departures from the boards (2026-11-23)

The reasons are in `docs/decisions.md` F-80 to F-84.

- **A passkey is required, as the brief says**: the passkey step has no "Not now", its tag reads "Required for admins", and Admin opens only once a passkey exists. A device that cannot make one says so and offers only "Sign out". The rule itself must be enforced by the backend; the interface only guides.
- **The emailed code** is a step of its own before the phone, as in sign-in: the backend asks a new administrator to confirm the address, which the boards do not draw.
- **No "Use your passkey"** on the sign-in (a new administrator has none yet); "Forgot password?" leads to sign-in.
- **Arriving without the address** from workspace sign-up (a reload, a bookmark), the sign-in step also asks for it.
- **Back links** on the two code steps and the passkey prompt; the phone is not prefilled and its country reads "+234 Nigeria", as in personal sign-up; the signed-in steps show the account in the header.
- **After the passkey**, "Admin is protected." with "Continue to Admin", with the drawn toast.
- **Not offered in a release build** until the backend can say who administers a workspace and save a passkey: a new administrator then signs in through sign-in.

### Admin console Users list: brought to the boards (2026-12-02)

Measured against the Users boards (`design-system/admin-console/project/console/Users*`) with the on-demand comparison in `e2e/admin-design.spec.ts`.

- **Console lede at the font's normal line height (about 18 px), not 22.** Every console board sets its 15 px lede that way. The token `console-lede` follows (`normal`, see the type section below), which moves every console page's lede to the boards'.
- **Bulk-bar buttons on a neutral fill.** The boards fill them with 18% neutral grey (30% on hover). The console uses the opaque tokens `ink-fill` and `ink-fill-hover`, which look like that grey on the ink bar. In dark mode they are a step lighter than the boards' (about 12% at rest and 18% on hover), so the red Delete label keeps 4.5:1 at rest and on hover, and 7:1 with increased contrast. The pairs are in `contrast-pairs.json`. A wash of the button's own colour, used before, left Delete under 4.5:1. A translucent `color-mix` read differently in WebKit's accessibility check.
- **A filter chip's count follows its label as a word does** (4 px), as drawn.
- **Small console controls on touch screens keep their drawn size inside a 44 px tap area**: a transparent border above and below that the background stops short of, and a matching negative margin, so nothing moves (the owner's rule for touch targets, as F-126 does for the menu). It covers small buttons, the dialog's Close, filter chips and their remove buttons, the unit tree's toggles, segmented choices and the search field. Status chips are drawn 40 px tall on touch screens, as the boards draw them below 900 px.
- **The More menu on the Users page opens as a bottom sheet on phones**, as every menu below 560 px does on the boards.

### Admin console: type, faces and the top bar brought to the boards (2026-12-02)

Measured against the boards with the on-demand comparison in `e2e/admin-design.spec.ts`.
- **Console text at the font's normal line height, as the boards set it.** The boards give text no line height except where it wraps: titles (1.1), card and section titles (1.2), ledes and help text, the footer's legal line (12/18), menu descriptions (13/18) and notes. Every other console type role now reads `normal` (the token build accepts it), so single-line text sits where the boards put it; the wrapped text keeps the boards' fixed heights, with two roles for empty states' text (`console-empty-note`, `console-empty-lede`), one for a breadcrumb or a table row's second line (`console-meta`) and one for a menu choice's title (`console-menu-item`). Only `console-*` roles change, so the sign-in flows and the shell don't.
- **Each person keeps a face colour of their own in the console.** The boards give every person one of four: the accent, the tint, a pale indigo and a mid indigo, the last two the same in light and dark. The prototype stores a number per person; the backend has no such field, so the colour is worked out from the member id (FNV-1a, then the remainder of four) and never changes with a rename. Increased contrast swaps the mid indigo for a darker one with white initials, which keeps 7:1. Faces elsewhere (the account menu, the accounts app) keep the accent, as their boards draw them, so this is an opt-in `toneKey` on `AccountFace`. The example organisation's member ids are chosen so each person gets the colour the boards give them.
- **The top bar's gaps and icons as drawn**: 10 px between the menu button and the mark, 9 within the mark, 6 between the actions, 10 inside the search field; the menu icon 22 px, the search icon 18, at a 1.8 stroke. The side menu sticks 81 px from the top and is 135 px shorter than the window, as drawn.
- **The frame and the Users list, measured element by element against the boards** (text and box positions, not only pixels):
  - The breadcrumb sits 14 px above the title (its pull-up moved to the nav, whose box had collapsed to nothing and pushed every page down 2 px). The side menu's sub-items are 1 px apart with 2 px above; its footer's parts are 4 px apart, with 6 px before the legal line; Upgrade is 14 px semibold (650) with a 19 px crown and a 16 px arrow, padded 6 by 12. The current page in the menu, and status tags, are 650, as drawn, not 700.
  - Page actions are 8 px apart. The More button carries an 18 px icon and a 15 px chevron. On phones the full-width Download and More are drawn 44 px tall, so they drop the 40-in-44 tap border there.
  - Tables: from tablet up, the box column is 52 px with the name flush after it; status tags sit at the start of their cell; on a tablet the 2-step column's share goes to the others as the boards' grid fractions do (DataTable's `--col-tablet`), and rows are 52 px inside. The table's foot is at the normal line height.
  - Below 900 px the unit tree's rows and toggles, the panel's hide button, its one-or-several choice, Manage units and the filter chip are drawn 36 to 40 px; on touch screens each keeps a 44 px tap area with the transparent border F-126 uses. Unit names end in an ellipsis rather than wrap. The tree indents 18 px a level with a 26 px toggle, as drawn.
  - The bulk bar's buttons are drawn 36 px on touch screens inside a 44 px tap area; the bulk Move to unit has no chevron.
  - Menus: 6 px padding and an 18 px radius, choices 40 px tall (44 on touch screens, 48 in a phone's sheet) at 14 px, the heading at 12 px; on a phone the sheet floats 8 px in from the edges, rounded all round, as drawn below 560 px. Wide menus' icons are 18 px.
  - Titles are 34 px on a tablet, as drawn; only phones take the 29 px title, record pages included.

### People picker: an action on the label's line (2026-12-06)

- **`PeoplePicker` takes an optional `labelAction`**, drawn at the far end of the label's line, as the Groups boards draw "Add me" beside "Owners · optional". It replaces an absolutely positioned link that sat on top of the search field. The row wraps on narrow screens, the action keeps its 44 px tap area, and the `<label>` stays tied to the search input. Callers that pass nothing render as before.

### A member's role is picked from a menu (2026-12-06)

- **A group member's role is a menu, not a segmented control.** The segmented control saved on every arrow key, so moving from Member to Owner saved Manager on the way, and two saves could finish out of order. A role is a permission, so it changes only on an explicit choice: arrows move through the menu without saving, Enter, Space or a click saves once, and Escape closes it unchanged. While a role is saving, every role menu on the page stays focusable but won't open.
- **`ConsoleMenu` takes three optional props for this**: `selectedId` (the chosen item gets the leading check mark `menu.md` draws, and the items become `menuitemradio`), `accessibleName` (the button's name when its text is a value: "Role of Kofi Mensah in this group: Manager", which keeps the visible word in the name), and `isPending` (the button keeps focus and says it is busy, but doesn't open). Callers that pass none render as before.

### Buildings and resources: shared pieces (2026-12-07)

- **`ConsoleTabs` takes `count`**, a plain outlined count after a tab's name, as the Buildings and resources boards draw their tabs; `badge` keeps its warning look for counts that need a look (`tabs.md`).
- **`ToggleChip`** for things that are each on or off, drawn as pills with a tick (`tag.md`), and **`ConsolePopover`** for a rich choice beside its button, the building picker (`popover.md`). Both are in `console-controls.tsx` and take every word as a prop.
- **`FlowTextArea`** and a `placeholder` on `FlowTextField` (`text-field.md`). `FieldFrame` is exported inside the package so the text area shares the frame; it is not in the package's public entry.
- **Icons:** `door` (a meeting space), `package` (something people borrow), `pin` (a map pin) and `tag` (a feature), drawn on the same 24-unit grid and stroke as the rest.
- **Not shared yet:** the phone's + button and section switcher are built in the Admin feature, over `ConsolePanel` sheets; moving them into `@yahel/ui` as the floating action button (`floating-action-button.md`) and a section switcher is a follow-up.

### Guests: the token field (2026-12-13)

- **`TokenField`** (`token-field.md`, `console/token-field.tsx`) is the input-token variant, first used by Invite guests. Behaviour follows the spec: Enter, Tab, a comma, a space or leaving the field makes a token; a pasted list makes several; Backspace in an empty field selects the last token and a second press removes it; the new count is announced politely. It is a plain text input with the email keyboard (`inputMode`), because an email input trims the space that ends a token.
- **Where it differs from the spec, on purpose:** an error token's text takes the danger colour as well as its outline, as the Invite guests boards draw it (5.6:1 light, 7.3:1 dark); a long token is cut at its end with the full value as its title, not in the middle. Arrow-key movement, undo, dragging, editing in place and the overflow count wait for a screen that needs them.

### Guests and Users: row actions (2026-12-13)

- **`RowActions`** (`console/row-actions.tsx`): a list row's quick icon buttons (shown on hover or focus where the pointer hovers; not on touch screens or below 900 px) and ⋮, a `ConsoleMenu` with the `row` look that opens as a sheet on phones. The quick actions also lead ⋮'s menu, as boards 29 and 31 draw it, so nothing is out of reach on touch. It sits above the row's link, so the row still opens the person. On a phone, a ticked list with row actions puts box, name, status and ⋮ on one line.
- **Not shared yet:** the phone's + button and section switcher are built in the Admin feature, over `ConsolePanel` sheets; moving them into `@yahel/ui` as the floating action button (`floating-action-button.md`) and a section switcher is a follow-up. (2026-12-13: the section switcher is shared now, as `ConsoleSwitcher`; see below. The + button is still the feature's.)

### Directory settings: shared pieces (2026-12-12)

- **`SaveBar`** (`save-bar.md`): the bar that floats over a settings page while changes are unsaved, with Discard and Save, "Saving…" while the server answers, and focus kept on the bar meanwhile. While one shows, messages (toasts) rise above it so they never cover Save.
- **`PriorityList`** (`priority-list.md`): an ordered list moved by dragging a handle (mouse or touch) or with the arrow keys, focus staying on the moved row's handle.
- **`PickList`** (`pick-list.md`): a field whose list opens in place, with an optional search and an action that always ends the list; a React Aria list box, focus back on the field when it closes.
- **Icons:** `grip` (a drag handle), `share`, `person-edit`, `tiles` and `undo` (use the parent's setting), on the same grid and stroke as the rest.
- Each is in its own file and styled in `console.css`, so apps that don't use them (accounts) don't load them.
- **Departures in Directory settings:** "Discard unsaved changes?" is an alert dialog whose Discard is the danger button and Keep editing the safe one (`dialog.md`), where the board draws Discard filled in the accent; every confirm on these pages is an alert dialog, so pressing outside doesn't answer it. The board's 650 weight is the console's card weight token (`type.console.card.weight`).

### Directory settings: the switcher, the folded tree and long names (2026-12-13)

- **`ConsoleSwitcher`** (`switcher.md`): the Buildings and resources section switcher, moved into `@yahel/ui` and used by Directory settings' "Applies to" too. It sticks at the top of the screen at the console bar's layer (`z.bar`), later in the page than the bar, so on a phone it takes the header's place as the page scrolls. Directory settings had its own copy at `z.sticky`, which slid under the bar. Hover and pressed fill it with `daylight.selected`; pressed also darkens its border.
- **`UnitTree` options:** `startFolded` opens only the top level, and the way down to the picked unit, so a long organisation's tree starts short; a unit folded by hand stays folded until it is opened again or a unit inside it is picked. `icon` puts something before a unit's name: Directory settings uses it for the Guests unit's tile, the Units page's `UnitIcon` (shared from the Admin app, not copied). Without them, the tree behaves as before.
- **Long labels in console dialogs, the save bar and card buttons wrap** instead of running past the button. On a phone, console-size dialog actions stack full width when they don't fit side by side, with the action above Cancel, as `dialog.md` asks; this is the side panel's rule, and it also applies to the Buildings, resources and Units dialogs. On a computer a long action wraps inside its button. Dialog and card titles break long names.

### Users: a unit that leads elsewhere (2026-12-14)

- **`UnitTree` units take `href`:** such a unit is drawn as a link in the row's place, with the same look and an empty space where the mark would be, so names stay aligned. It is never picked, in either mode. The Users page uses it for Guests, which opens the Guests page.

### Users: the delete dialog's person head (2026-12-14, owner's rule)

- **An exception to "long labels in console dialogs wrap" (Directory settings, 2026-12-13), for the person head only.** In `ConsoleDialog`'s person variant (`initials`, used by the delete dialog), the name and address stay on one line and end in an ellipsis, and the action buttons never wrap: a long label ends in an ellipsis inside its button. On a phone, Back and the action stay side by side at the boards' size (`UserRemoveHandover…Mobile`, `UserDeleted…Mobile`). Why: with a guest known only by their address, the wrapped head took four lines and the address ran off a phone's sheet, and "Delete <address>" filled a four-line pill. The copy now names people by first name, or "this user" and "Delete user" when only an address is known, so the verb and the name both fit for ordinary names; only an unusually long first name is shortened ("Delete Oluwaseyi…"), never the verb. The full name and address stay in the dialog's accessible name and on the person's page behind it. Every other console dialog keeps the 2026-12-13 rule.
- **Status on the tinted head:** an info tag (Invited) sits on the surface colour with a link-tinted hairline there, because its usual fill is the band's own tint and it vanished into it. Other tones keep their fills.

### Sign in with Yahel: app access parts (2026-12-19)

The consent screens for an outside app (boards in `canvas/project/accounts/oauth/`) need parts the flows did not have. Each is in `@yahel/ui`, specified in `components/flow-app-access.md`.

- **`AccountChip` can be pressed.** Given `onPress` and `label`, the chip becomes a button with a chevron that opens the chooser, as on the boards ("Signed in as … Choose another account"). It shows the account's initials and the organisation square for a work account. Without `onPress` it is the static chip it was, so every existing step is unchanged. The accessible name is the visible address with hidden words before and after, so what is read contains what is seen.
- **`ScopeList`** lists what an app asks for. With two or more scopes each row is a native checkbox stretched over the whole row, as `FlowCheckbox` is, with "Select all" above that shows a dash when some are ticked (`indeterminate`). With one scope there is nothing to choose, so the rows have no boxes. Rejected: React Aria's `Checkbox`, which needed `!important` overrides to make the row the target and added to the accounts bundle.
- **`FlowDisclosure`** is a card whose title is a native button with `aria-expanded` and a chevron. Rejected: `<details>`, whose summary has no button role for tests or every screen reader; React Aria's `Disclosure`, for its size in the accounts bundle.
- **`FlowTag`** is a small pill with an icon and a tone ("Checked by Yahel" in success, "Not checked by Yahel" in danger). The icon repeats the meaning, so colour is never the only signal.
- **`AppHandshake` and `AppTile`** draw the app's initials tile, three dots and Yahel's emblem tile; while the person is sent to the app, a spinner replaces the dots and Yahel's tile. The tile shows initials only: loading the developer's logo would tell their server who views the screen (rulebook 4.6). Logos come back once Yahel hosts them.
- **`AppDetailsDialog` is a native modal `<dialog>`**, a bottom sheet on a phone. The browser keeps focus inside it, closes it with Escape and returns focus to the app's name. It closes with its × and Close buttons; a press on the backdrop does not, because a click handler on the dialog element is not allowed by the lint rules. Rejected: the system `Dialog` built on React Aria's modal overlay, which the accounts app does not otherwise load and which cost several kilobytes there.
- **Also added:** `FlowShareList` (what basic sign-in shares, one line each), `FlowHint` (a quiet line under a control), `FlowErrorCode` ("Error 400: code"), `FlowFactList` (labelled facts), `FlowFinePrint` and `FlowAside` (small print with links that reach a full touch target), `FlowIdentityRow`, `FlowEndActions` (Cancel and Continue at the end of the line; the primary on top on a phone), `FlowStateIcon` (a stopping screen's icon in a rounded square, as the boards draw it), `AppNameButton`, `BrandEmblem`, and the icons `shield-check`, `calendar`, `calendar-edit`, `drive` and `blocked`.
- **Departures from the boards:** the app tile is grey, because the API sends no colour for an app; a scope has no second line, because the API sends one description; Blocked has no "Ask for access" and no paragraph about asking, which wait for 2d; the password step for an app keeps the shared step's Back link and links.
