# Flow parts for confirming it's you

Status: Specified

Built in `@yahel/ui` as `FlowWays`, `FlowWay` and `FlowArtCard` (`components/flow/flow-security.tsx`). Styles: `flow-security.css`, imported only by the code of the steps that use them, so none of it is in the accounts app's first load. Design source: `canvas/project/accounts/screens/signin/` (`SignInConfirmChoose`, `SignInConfirmPasskey`, `SignInPasskeyOffer`). The rules of `flow-step.md`, `flow-actions.md`, `flow-feedback.md` and `flow-sign-up.md` apply unless changed here.

## Purpose

"Confirm it's you" and "Simplify your sign-in" show the ways an account can prove itself, and what the device will ask for before a passkey is used or made.

## Anatomy

- **Ways (`FlowWays`).** One card holding a list of rows split by hairlines: "Try another way". Each row (`FlowWay`) is one link: an icon tile, a title, one line under it and a chevron.
- **Card with a drawing (`FlowArtCard`).** A card with a large decorative drawing (an `AccountIllustration`, such as `passkey`) at the start and a title and a line beside it. When the card is too narrow for both, the drawing sits above the words.

## Variants and sizes

| Part | Size |
|---|---|
| Way row | At least `flow.choice` high; padding `space.16` by `space.20`; icon tile `flow.avatar`, radius `radius.md` |
| Ways card, art card | Radius `radius.xl`, `border.hairline` line |
| Drawing | `space.64` twice plus `space.20` wide; the words take the rest, at least about 200 px |

## States

| State | Treatment |
|---|---|
| Way, hover | Row filled `color.daylight.selected` |
| Way, keyboard focus | `border.focus-strong` ring inside the row, so the card doesn't clip it |

## Tokens

- Colour: `color.daylight.surface`, `line`, `selected`, `mute`, `tint`, `accent`, `on-accent`, `link`.
- Space and shape: `space.4` to `space.64`, `radius.md`, `radius.xl`, `border.hairline`, `border.focus-strong`, `icon.sm`, `flow.choice`, `flow.avatar`.
- Motion: the row's fill eases with `duration.field` and `easing.standard`.

## Behaviour

- Only the ways set up are listed, in the design's order, then help.
- Right-to-left: rows mirror and the chevron flips.

## Accessibility

- The ways are a list, so how many there are is announced; each row's name is its title and line.
- The drawing is hidden from assistive technology.
