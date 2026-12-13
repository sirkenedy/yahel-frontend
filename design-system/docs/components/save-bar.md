# Save bar

Status: Specified

## Purpose

Shows that a settings page has changes not saved yet, and saves or discards them. Use it where several controls are drafts that apply together (Directory settings). Don't use it for a form in a dialog, which has its own buttons, or for changes that apply at once.

## Anatomy

- **Pulse.** A small amber dot before the words.
- **Status.** What waits: "1 unsaved change", "2 unsaved changes", and what saving does when it matters ("· Lagos office will get its own setting").
- **Discard.** An outlined button.
- **Save.** A filled button, named for what it saves when that helps ("Save for Lagos office").

## Variants and sizes

One. A dark pill (`daylight.ink`) that floats 16 px above the bottom of the content, sticky as the page scrolls. Below 700 wide its corners soften (`radius.xl`) and its buttons wrap under the words when they don't fit. Buttons are 40 tall, 44 on touch screens.

## States

| State | Appearance |
|---|---|
| Hidden | Nothing unsaved: no bar |
| Unsaved | Pulse, status, Discard and Save |
| Hover | The outlined button fills faintly; Save darkens a little |
| Pressed | The button shrinks slightly (not with reduced motion) |
| Keyboard focus | A ring in the bar's text colour, outside the button |
| Saving | A spinner and "Saving…" in place of the words and buttons; focus stays on the bar |

## Tokens

Colour: `daylight.ink`, `daylight.canvas`, `palette.daylight.amber-night`. Type: the console's button size. Space, radius and elevation: `space.*`, `radius.full`, `radius.xl`, `elevation.daylight-dialog`, `target.touch`, `z.sticky`.

## Behaviour

- It appears with the first change and goes once the page matches what is saved again (a switch turned back counts).
- Save shows "Saving…" until the server answers, and ignores further presses; then the page says "Saved for …" in a message, which rises above the bar while one shows.
- Discard drops the drafts at once, with no question.
- Leaving the page, or switching what the page is editing, with the bar showing asks "Discard unsaved changes?" first.

## Accessibility

- The bar is a region named "Unsaved changes"; "Saving…" is a status.
- While saving, focus moves to the bar rather than to the page, as its buttons go.

## Content

- Status. Good: "1 unsaved change · Lagos office will get its own setting". Bad: "You have unsaved changes!".
