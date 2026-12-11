# Multi picker (long lists)

Status: Specified

## Purpose

Chooses several items from a list too long for tickable chips: a resource's features, the rooms that never release. Up to a threshold (8 in Buildings and resources) the screen keeps tickable chips; above it, only the chosen items show, and a picker opens to change them. Use a select for one item and the people picker for people.

## Anatomy

- **Chosen chips.** The chosen items, each with a remove control named "Remove {item}" (or the screen's wording, such as "Let Niger release again"). At most 8, then a "+N more" chip.
- **Empty line.** With nothing chosen, an optional line such as "No features yet".
- **Button.** Opens the picker: "Add features" with nothing chosen, "Add or remove" once some are, or one fixed label ("Choose rooms").
- **Panel.** A heading and a live count ("3 chosen", "None chosen"); a search field, with a ✕ named "Clear search" once something is typed; an optional top section ("Most used"), shown only when not searching; a heading before the groups ("All features, by type"); groups, collapsed at first, each with its name and "N of M chosen" or "M features"; the rows, each with a checkbox, a name and an optional line ("On 161 resources", "Floor 1 · 18 seats"); a footer with Clear and Done.

## Variants and sizes

| Variant | Use |
|---|---|
| Stacked | The button under the chips, in forms (Add a resource, a resource's Features card) |
| Inline | The button after the chips on their line (Room settings) |

The panel is a popover 440 wide whose list scrolls at 340 px on screens wider than 640 px, and a bottom sheet (`sheet.md`) up to 85% of the screen height at 640 px and narrower. Rows are 48 tall, group headers 52; on touch screens every control keeps a 44 px target.

## States

| State | Appearance |
|---|---|
| Default | Rows plain; a ticked row's box filled with the accent |
| Hover | Row on `color.selected` |
| Keyboard focus | Ring inside the row; on the search, one ring round the pill while the field has focus, and the ✕'s own ring when it has. In forced colours the pill draws an outline |
| Searching | Top section hidden; every group with a match open; groups without one hidden |
| Nothing matches | "Nothing matches “…”." in place of the list |
| Disabled | The chips' remove controls and the button off while the form saves |

## Tokens

Colour: `daylight.surface`, `daylight.selected`, `daylight.accent`, `daylight.on-accent`, `daylight.ink`, `daylight.soft`, `daylight.mute`, `daylight.line`, `daylight.line-strong`, `daylight.ring`. Type: the console's row, pill, chip, label and domain sizes. Space, radius and elevation: `space.*`, `radius.md`, `radius.lg`, `radius.full`, `elevation.4`, `target.touch`, `target.pointer`.

## Behaviour

- Search matches an item's name, its group's name or its line, ignoring case. The ✕ empties the search and puts focus back in the field.
- A group header opens and closes its group; while searching, matching groups stay open.
- Clear empties the choice and keeps the panel open; Done closes it and clears the search; Escape and pressing outside close it.
- Changes apply as they are ticked; the screen saves them with its own Save, or with the form.
- Items keep their list order (A to Z in Buildings and resources).
- Right to left: the chevrons flip; the panel opens from the button's start edge.
- Reduced motion: the chevron turns without animating.

## Accessibility

- The panel is a dialog named for its task ("Choose features"); the count is a polite live region.
- Rows are checkboxes named by the item and its line; group headers are buttons with `aria-expanded`, named by their visible text.
- The chips are a list named for the choice ("Chosen features").
- Focus moves into the panel when it opens and back to the button when it closes.

## Content

- Button. Good: "Add features", "Add or remove", "Choose rooms". Bad: "Edit", "Select…".
- Count. Good: "3 chosen", "None chosen". Bad: "3 selected item(s)".
- Empty search. Good: "Nothing matches “zzz”." Bad: "No results found!".
- Lines. Good: "On 161 resources", "Not used yet", "Floor 1 · 1 seat". Bad: "161 res.", "1 seats".
