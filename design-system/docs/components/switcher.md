# Switcher

Status: Specified

## Purpose

On a phone or tablet, stands in for a page's tabs or side panel: one button that names what is open and opens the choices as a sheet. Buildings and resources uses it for its sections; Directory settings for "Applies to". Don't use it on a wide screen, where the tabs or the panel show.

## Anatomy

- **Leading** (optional). A tile before the name, such as the Guests unit's.
- **Name.** What is open now, bold, cut with an ellipsis when long.
- **Extra** (optional). A count or a kind tag after the name.
- **More.** A link-coloured word ("Sections", "Change") and a chevron.

## States

| State | Appearance |
|---|---|
| Rest | White surface, a strong hairline, the name in ink and More in the link colour |
| Hover | Filled with `daylight.selected` |
| Pressed | Filled with `daylight.selected`, its border in ink |
| Keyboard focus | The accent ring outside the button |
| Open | `aria-expanded` is true while its sheet shows |

## Behaviour

- It sticks to the top of the screen as the page scrolls, over the console's bar (the bar's layer, later in the page), so it takes the header's place.
- Pressing it opens the choices in a `ConsoleSheet`; picking closes the sheet.
- Its accessible name starts with what it switches ("Applies to: Lagos office Unit Change"); it says it opens a dialog and whether it is open.

## Tokens

Colour: `daylight.surface`, `daylight.canvas`, `daylight.selected`, `daylight.line-strong`, `daylight.ink`, `daylight.link`. Type: the console's domain size for the name, chip size for More. Space and radius: `space.*`, `radius.lg`. Layer: `z.bar`.
