# Pick list

Status: Specified

## Purpose

Chooses one item from a list that opens in place under its field, pushing the page down, with an optional search and an action that always ends the list ("Create new directory"). Use it where the list sits inside a form section and the action creates what is missing (a custom directory for Visibility). Use a select for a short list with nothing to create.

## Anatomy

- **Label** above the field ("Directory").
- **Field.** The chosen item's name and its line ("Finance, Lagos office"), or a placeholder ("Choose a directory"), with a chevron that turns when open.
- **Panel.** An optional search ("Search 7 directories", above 5 items); the options, each with a name, a line and an optional note ("Used by Lagos office"), and a tick on the chosen one; "No directory matches “…”." when the search finds nothing; the action.

## Variants and sizes

One. The field is 52 tall and at most 560 wide; the list scrolls past 288 (248 below 700 wide, with 52 px rows); options are at least 44 tall on touch screens.

## States

| State | Appearance |
|---|---|
| Closed | Field only |
| Open | Accent border and ring on the field; panel below it |
| Hover | Option on `color.selected` |
| Pressed | Option or action on `color.tint` |
| Chosen | Option on `color.tint` with its tick |
| Keyboard focus | Ring inside the option; on the search, an accent line under it (an outline in forced colours) |
| Nothing matches | The no-match line in place of the options; the action reads "Create “…”" |

## Tokens

Colour: `daylight.surface`, `daylight.field`, `daylight.selected`, `daylight.tint`, `daylight.accent`, `daylight.ring`, `daylight.link`, `daylight.ink`, `daylight.soft`, `daylight.mute`, `daylight.line`, `daylight.line-strong`. Type: the console's chip, cell, name, pill, label and domain sizes. Space, radius and elevation: `space.*`, `radius.field`, `radius.lg`, `radius.md`, `elevation.3`, `target.touch`.

## Behaviour

- The field opens and closes the list. Choosing an option closes it; so does Escape. Either way focus goes back to the field.
- The search filters as you type; the caller decides what matches (a directory's name or its groups).
- The action closes the list and starts what it names.

## Accessibility

- The field is a button with `aria-haspopup="listbox"` and `aria-expanded`, named by the label and the value.
- The options are a React Aria list box named for the items ("Directories"): arrow keys move, Enter chooses.

## Content

- Placeholder. Good: "Choose a directory". Bad: "Select…".
