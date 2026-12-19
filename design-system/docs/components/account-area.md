# Account area: Yahel Account

Status: Specified

Built in `@yahel/ui` as `AccountShell`, and the parts `AccountPage`, `AccountCard`, `AccountRows` with `AccountRow`, `AppInitials`, `AccountTag`, `AccountFacts`, `AccountButton`, `AccountIconAction`, `AccountExternalLink`, `AccountAlert`, `AccountEmpty`, `AccountSearch`, `AccountTabs`, `AccountFilter` and `AccountDialog`. Styles: `account.css`, loaded only with the account's pages. Boards: `canvas/project/accounts/account/` (the "Yahel Account" canvas). Decision: `../../docs/decisions.md` F-141.

## Purpose

Where a signed-in person sees and changes their own account. It opens with Linked apps; Home, Personal info and Security and sign-in join as they are built.

## Anatomy

- **Bar.** The menu button, the "yahel account" mark (a link to the first section), then Help, the theme switch and the account menu.
- **Side menu.** "Your account", one row per section that exists (icon and label; the current one tinted), and Privacy, Terms and Help at its foot.
- **Page.** A title (focused when the page opens), optionally a way back and an app's initials before it, an optional lede, then cards.
- **Card.** A heading with an optional note at the end of its line; text, facts, rows, one action.
- **Rows.** A card of links: initials tile, title, one detail line, tags, chevron.
- **Tags.** A few words in a pill: success, warning or danger.
- **Tabs.** Pills in a row; the panel under them. **Filter.** Pressed buttons in a pill, one at a time.
- **Alert.** A warning card: icon, heading, text, two actions at the end.
- **Dialog.** Heading and close, text, Cancel and the red action.

## Behaviour

- Above 900 pixels the menu button narrows the menu to its icons (76 pixels) and widens it again. At 900 and below the menu is out of view and slides in as a modal dialog (280 pixels): focus stays inside, Escape, a press outside or a choice closes it.
- Tabs: arrow keys and Home and End move and choose; only the chosen tab is a tab stop; a tab with nothing in it is disabled.
- The dialog is a native modal: focus goes round its controls, Escape closes it and focus returns to what opened it. On a phone (640 and below) it is a sheet from the bottom.
- On a phone the second tag of a row is left out; it is on the item's own page.
- Links to an app's own pages open beside the page with `noopener noreferrer`, and only for a web address.

## Tokens

Daylight colours (`color.daylight.*`) in all four themes; type from `type.flow-*`; radii `radius.md` (tiles), `radius.xl` (cards); widths `size.sidebar` less 12 (menu), `size.pane-min` (drawer).
