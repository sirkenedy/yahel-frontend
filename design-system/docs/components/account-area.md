# Account area: Yahel Account

Status: Specified

Built in `@yahel/ui` as `AccountShell` and the parts `AccountPage`, `AccountCard`, `AccountRows` with `AccountRow`, `AccountFacts`, `AccountExternalLink`, `AccountInlineLink`, `AccountInlineButton`, `AccountAlert`, `AccountEmpty`, `AccountSearch`, `AccountTabs`, `AccountFilter` and `AccountDialog` (`account-parts.tsx`); for Security and sign-in `AccountGroup`, `AccountItem`, `AccountIconButton`, `AccountCardSection`, `AccountNote`, `AccountChecks`, `AccountCodes`, `AccountCodeDialog`, `AccountHero`, `AccountIntro` with `AccountIllustration`, `AccountSteps`, `AccountBanner`, `QrCode` and `ConfirmPersonRow` (`account-security.tsx`); and for reviewing devices and activity `AccountDisclosures` with `AccountDisclosure`, `AccountExplain` with `AccountExplainer`, `AccountStatus`, `AccountDeviceGroup`, `AccountDeviceLink`, `AccountDeviceSummary`, `AccountEventLink` and `AccountTiles` (`account-review.tsx`). Styles: `account.css`, loaded only with the account's pages, and `account-security.css`, loaded only with Security and sign-in's. Boards: `canvas/project/accounts/account/` (the "Yahel Account" canvas). Decisions: `../../docs/decisions.md` F-141 and F-149.

"Confirm it's you" is not a part of this area: a sensitive change goes to the accounts app's `/challenge` and comes back (F-149), so there is no in-page confirm dialog.

It reuses the system's parts wherever they fit: `FlowButton` for every action (primary, quiet, `destructive` for a red-text action, `danger` for the filled red one), `FlowTag` for tags (without its icon where the words say it, as on the boards), `AppTile` for an app's initials (with `toneKey` for its colour and `size="row"` in a list), `FlowWaiting`, `FlowLink` and `FlowToast`. `account.css` only sets their sizes inside the area: 44-pixel actions with no trailing arrow and 24-pixel tags, as the boards draw them.

New parts, and why an existing one could not do: the frame and menu (`FlowShell` is a one-question page with no menu; `ConsoleShell` is Admin's, styled by `console.css`, which the shell does not load); cards, rows, facts, tabs, filter, search, alert and empty state (no Daylight part draws a list page); and the dialog (`AppDetailsDialog` shows an app's details with one Close; `ConsoleDialog` is styled by `console.css`).

## Purpose

Where a signed-in person sees and changes their own account: the shell itself, whose home is `/u/<slot>/`. It opens with Security and sign-in, then Linked apps; Home and Personal info join as they are built.

## Anatomy

- **Bar.** The header every app shares (`app-header.md`): the menu button, the "yahel account" mark (a link to the first section), then Help and the account menu.
- **Side menu.** "Your account", one row per section that exists (icon and label; the current one tinted), and Privacy, Terms and Help at its foot.
- **Page.** A title (focused when the page opens), optionally a way back and an app's tile before it, an optional lede, then cards.
- **Card.** A heading with an optional note at the end of its line; text, facts, scope rows, one action.
- **Rows.** A card of links: tile, title, one detail line, tags, chevron.
- **Tabs.** Pills in a row; the panel under them. **Filter.** Pressed buttons in a pill, one at a time.
- **Alert.** A warning card: icon, heading, text, two actions at the end.
- **Empty state.** An icon tile, a heading, a line, an optional action, in a card.
- **Dialog.** Heading and close, text, an error when the last try failed, Cancel and the red action.

- **Group.** A heading outside the cards, with a note at the end of its line or a line under it, then its cards (the Security overview).
- **Item.** A line in a card: an icon, a title and a detail line, and one action at the end (a passkey with Remove, a recovery address with Change).
- **Steps.** A set-up's numbered steps in a row: done ones ticked (and read as "done"), the current one filled and `aria-current="step"`.
- **QR code.** Dark on white in every theme, drawn on the page from the value; nothing is fetched. Its colours are the palette's own `palette.daylight.white` and `palette.daylight.ink`, not theme colours, so a camera reads it in dark mode too. This exception is the QR code's alone; nothing else in the account area takes palette tokens.
- **Codes.** One-time codes in two columns of monospaced text on a grey panel; printing shows only them.
- **Person row.** `ConfirmPersonRow`: the account's face, name and address in a line, where a screen says whose account it is acting on.
- **Row tone, trailing and flush.** `AccountRow` takes `tone` (`warning` or `success`) to draw its tile as a tinted square, for the row that stands out (the recommendations); `trailing="add"` ends it with a round plus instead of the chevron, for something not set up yet; `flush` drops the tile and its space, for a list where no row has one (recent activity); `tagsBeside` keeps its tags on the title's line on a phone too ("Check this" on a device row).
- **Item icon tone.** `AccountItem`'s `iconTone` (`success` or `warning`) draws its icon on a tinted circle ("2-Step Verification is on"); its `note` adds a line of advice with its own icon under the detail (a security delay).
- **Icon button.** `AccountIconButton`: an icon-only action on an item's line (Remove, Use first), named for assistive technology by `label`.
- **Card section.** `AccountCardSection`: a part of a card under its own small heading, with a hairline before it ("Other numbers Yahel can use").
- **Intro and illustration.** `AccountIntro`: a page's opening words with a drawing at their end (above them on a phone). `AccountIllustration` draws one of the named drawings (`shield`, `phone`, `passkey`, `prompt`, `authenticator`, `codes`) in theme colours only; it is decorative and hidden from assistive technology.
- **Code dialog.** `AccountCodeDialog`: "Enter the code": where the code went, the six-box `CodeInput` with one label, its error, and "Send a new code" under it; the sixth digit typed sends it.
- **Inline link.** `AccountInlineLink` (a link, through the app's router) and `AccountInlineButton` (an action on the page, such as opening a dialog): words inside a sentence, in the link colour and semibold, that run with the text around them. Padding, not line height, makes them tall enough to press, so the lines don't move.
- **Disclosures.** `AccountDisclosures` holds `AccountDisclosure`s in one card: each header is a button (`aria-expanded`) with a title, a detail and a marker (a status icon or a step number); its panel is rendered only while open.
- **Explain.** `AccountExplain`: a question in a line ("What's a session?") that shows `AccountExplainer`, the note on a tint that answers it.
- **Status.** `AccountStatus`: a short state beside or under a name, with an icon and a tone, optionally as a pill ("Your current session", "New sign-in. Was this you?").
- **Device group.** `AccountDeviceGroup`: one kind of device in a card, its large icon tile (84 px, 64 px on a phone) and heading on one side and its `AccountDeviceLink`s on the other (a device's name, its lines and a status, opening its page). `AccountDeviceSummary` heads a device's own page: its icon in a circle, its name and what is known of it.
- **Event link.** `AccountEventLink`: one security event in a day's list: the time, the title with its tags, the place and the system, opening the event.
- **Tiles.** `AccountTiles`: things to act on, each an `AccountItem` on a tint of its own (the checkup).
- **Menu badge.** A section of the side menu may carry a count ("5"), read with its meaning ("Security and sign-in, 5 recommendations"); in the narrowed menu the count is part of the section's accessible name.
- **Row without a tile.** `AccountRow` without `tile` keeps the tile's space, so its title lines up with its neighbours' ("Manage all devices"). A row with nothing under its title keeps its count on the title's line at every width.
- **Banner.** Good news about something just done ("You're all set!"): a tinted region named by its title, a tick, the words, one action and a close button.
- **Dialog of several steps.** `AccountDialog` takes `leading` (Back, at the start of the actions' line) and `role="dialog"` for the steps of a task, which is not a question even with Cancel. A press refused for what was typed is taken again as soon as a field changes.
- **Dialog with fields.** `AccountDialog` takes `fields` (focus starts in the first; Enter confirms) and `tone="primary"` for an action that takes nothing away; a dialog with fields is a `dialog`, one without an `alertdialog`.
- **Dialog as a note.** Without `cancelLabel`, `AccountDialog` only tells something: its one action closes it ("Close"), with `tone="quiet"` for "Not now". `secondary` puts another way on where Cancel would be, such as a "Get backup codes" link.
- **Password strength.** On Change password `PasswordStrength` takes `heading`: "Password strength:" with the verdict in its colour above four short bars (at most 320 px); without it, as in the accounts app, the verdict goes under full-width bars.

## Variants and sizes

| Part | Variant | When |
|---|---|---|
| Side menu | Full (252 px) | Wide screens, by default |
| | Narrowed (76 px, icons only) | Wide screens, chosen with "Collapse menu" |
| | Drawer (280 px, over the page) | 900 px and below |
| Row | Tags beside the text | Above 640 px |
| | Tags under the text | 640 px and below, so a long name keeps its width, unless `tagsBeside` or `flush` |
| Facts | Columns that wrap (at least 200 px each) | Always; a `wide` fact (an email address) takes the whole row |
| Dialog | Centred, 520 px | Above 640 px |
| | Sheet from the bottom | 640 px and below |
| Tabs, filter | 38 and 34 px tall | Pointer |
| | 44 px tall | Touch |

## States

| Part | Hover | Pressed or selected | Focus | Disabled | Busy | Error |
|---|---|---|---|---|---|---|
| Menu section | Selected tint | Current: tint and link colour, `aria-current="page"` | Ring | — | — | — |
| Row | Tint across the row | — | Ring round the row | — | — | — |
| Tab | Selected tint | Chosen: tint, 1.5 px accent ring, `aria-selected` | Ring | Tab with nothing in it, faded | — | — |
| Filter | — | Pressed: tint and link colour, `aria-pressed` | Ring inside | — | — | — |
| Dialog action | Lighter | — | Ring | Cancel and close while busy | Spinner and "Removing…", further presses ignored | The error inside the dialog; the action reads "Try again" |
| Page | — | — | — | — | `FlowWaiting` while it loads | An empty state with "Try again"; for an app not linked, "Back to Linked apps" |

## Tokens

Daylight colours (`color.daylight.*`) in all four themes; type from `type.flow-*`; radii `radius.md` (tiles), `radius.xl` (cards); widths `size.sidebar` less 12 (menu), `size.pane-min` (drawer); app tile colours `avatar.*` with white initials.

## Behaviour

- The menu button narrows the menu on a wide screen ("Collapse menu", then "Expand menu"); at 900 pixels and below it opens the drawer ("Show menu", "Hide menu"), a modal dialog: focus stays inside, Escape, a press outside or a choice closes it.
- Tabs: arrow keys and Home and End move and choose; only the chosen tab is a tab stop.
- Dialog: opens with focus on Cancel; Tab goes round its controls; Escape closes it and gives focus back to what opened it; a press outside does nothing. Confirming runs the action at once; while it runs nothing in the dialog can be pressed, and for the length of a double press after it presses anywhere are dropped, so a second press cannot land on what was under the dialog. When the action has removed the control that opened the dialog, focus goes to the page's title.
- Links to an app's own pages open beside the page with `noopener noreferrer`, and only for a web address.

### Deliberate departures

- **The dialog's action is filled red, and it has a close button.** `button.md` says a destructive action is never filled and `dialog.md` says a question has no close control. The account's boards draw both, as the console's dialog does, so the account area follows them.
- **On an app that can read email, the warning's "Remove access" is the filled accent action**, as the board draws it: removing the access is what the warning recommends. A second "Remove access" in red text sits on the access card.

## Accessibility

- The menu is a `nav` named "Your Yahel Account"; on a narrow screen it is the drawer dialog that carries the name. In the narrowed menu each section keeps its name as its accessible name and shows it as a tooltip.
- The page title is the only `h1` and takes focus on arrival; cards use `h2`.
- The dialog is an `alertdialog` labelled by its title and described by its text; its error is `role="alert"`.
- A removal's success is told in the polite status region; its failure stays in the dialog.
- Every target is at least 44 px on touch; tags are text, never colour alone.
- Focus rings follow `../foundations/accessibility.md` (Focus rings): one per control, keyboard only; the title, focused on arrival and after a removal, draws none; the search bar draws its own rounded ring; focus moved by script after a pointer press (the account menu, the dialog's Cancel) uses `moveFocus`.

## Content

- Titles and actions in sentence case; an action repeats its title's verb ("Stop using Sign in with Yahel?" → "Stop using").
- No "we": say what happened to the person's account ("Market Ledger keeps its access.").
- A failure says what is still true and what to do ("That didn't go through, so Lagos Rides still has what it had. Check your connection and try again.").
