# App access: Sign in with Yahel

Status: Specified

Built in `@yahel/ui` as `AppHandshake`, `AppTile`, `AppNameButton`, `FlowTag`, `FlowIdentityRow`, `ScopeList`, `FlowShareList`, `FlowHint`, `FlowDisclosure`, `FlowFactList`, `FlowErrorCode`, `FlowFinePrint`, `FlowAside`, `FlowEndActions`, `FlowStateIcon` and `AppDetailsDialog`. Styles: `app-access.css`, loaded by `daylight.css`. Boards: `canvas/project/accounts/oauth/`. Decision: "Sign in with Yahel: app access parts" in `../decisions.md`. See also `flow-account.md` for the pressable chip.

## Purpose

When an outside app asks to use a Yahel account, these parts say who is asking, as which account, what the app gets, and whether Yahel has checked it, and let the person tick what it may use, or refuse.

## Anatomy

- **Handshake.** The app's initials tile, three dots, Yahel's emblem tile. Waiting: the tile and a spinner.
- **App tile** (`AppTile`). The app's initials in a rounded square, decorative (its name is always written beside it). Initials: the first letters of the first two words ("Kanban Cloud" is KC); for a single word, its capital letters ("StudyHub" is SH), else its first letter. Sizes: `regular` (56 px, the handshake), `small` (44 px, the details dialog and an app's page in Yahel Account), `row` (40 px, a list row). Colour: ink by default; with `toneKey` (the app's client id) one of six `avatar.*` colours with white initials, the same for the same app everywhere. The app's logo is never loaded (rulebook 4.6).
- **Identity row.** The pressable account chip and the app's tag, wrapping onto two lines when they must.
- **Scope list.** A heading, "Select all" when there are two or more, then a card of rows: icon tile, title, optional detail, box.
- **Share list.** A card: an intro line, then one line each with an icon.
- **Disclosure.** A card whose title row (optional icon, title, chevron) shows or hides what is under it.
- **Details dialog.** The app's tile, name and tag, a close button, labelled facts, a note, and Close.
- **End actions.** Cancel and Continue at the end of the line; with `spread`, a link at the start ("Advanced").

## Variants and sizes

| Variant | Notes |
|---|---|
| Scope list, several | Boxes and Select all; "mixed" when some are ticked |
| Scope list, one | No boxes: there is nothing to choose |
| Tag | `success` with `shield-check`; `danger` with `warning`; `neutral` for a plain property or a count, no icon needed (`tag.md`) |
| Dialog | Centred, `flow.column` less two `space.48`; a bottom sheet under 600 px |
| End actions | In one line, at the end; stacked, primary on top, under 600 px |

## States

| State | Treatment |
|---|---|
| Scope row, hover | `color.daylight.selected` |
| Scope row, keyboard focus | Ring inside the row |
| Box, ticked or mixed | Filled `color.daylight.accent`, a tick or a dash in `on-accent` |
| Disclosure, open | Chevron turned up; panel shown |
| Handshake, waiting | Spinner; slower under reduced motion |
| Disabled, loading, error | Shown by the screen: actions are disabled while a request runs, and a banner says what failed |

## Tokens

- Colour: `color.daylight.surface`, `line`, `line-strong`, `control-line`, `selected`, `tint`, `accent`, `on-accent`, `soft`, `mute`, `ink`, `link`, `scrim`, and the tone pairs (`success`, `danger` with their tints).
- Type: `type.flow-display` (heading, with the app's name as a link), `type.flow-input` (section headings), `type.flow-link` (scope titles, chip), `type.flow-label` (fine print, share lines), `type.flow-note` (details, tags, codes), `type.title-2` (dialog title).
- Space and shape: `flow.avatar-lg` (tiles), `flow.avatar` (scope icons), `size.indicator` (boxes), `radius.lg`, `radius.xl`, `radius.md`, `radius.full`, `space.2` to `space.64`, `target.touch`.
- Motion: `duration.quick`, `duration.spin`.

## Behaviour

- Pressing the app's name opens the details dialog; Escape, × or Close shut it and focus returns to the name.
- A ticked box, Select all or a cleared list updates at once; "Nothing ticked" appears under the list when nothing is.
- Long app names and addresses wrap; the chip's address ends in an ellipsis.
- Right-to-left: rows mirror; addresses and codes stay left to right.

## Accessibility

- Boxes are native checkboxes, the whole row the target; Select all exposes "mixed".
- The disclosure's title is a button with `aria-expanded` and `aria-controls`.
- The dialog is a native modal `dialog` labelled by the app's name.
- Tiles and icons are decorative. Links in small print reach a full touch target above and below the line.

## Content

- Say what the app gets in the person's words, never scope names.
- An unchecked app is "Not checked by Yahel", never "unsafe" on its own.

| Good | Bad |
|---|---|
| "See your calendars and events" | "calendar.read" |
| "Kanban Cloud already has some access" | "Previously granted scopes" |
