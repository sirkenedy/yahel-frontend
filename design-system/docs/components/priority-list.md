# Priority list

Status: Specified

## Purpose

An ordered list where the first item wins, reordered by dragging or with the arrow keys: the security groups whose setting applies before a unit's. Use it only where order has a meaning people act on.

## Anatomy

Each row: a handle (six dots), its place ("1"), its name and a line ("Set", "Not set yet"), and a remove button (×). A heading over the list says what the order means ("Priority", "Drag to reorder").

## Variants and sizes

One. Rows are 40 tall; on touch screens the handle and remove button are 44 by 44.

## States

| State | Appearance |
|---|---|
| Default | Rows on the surface |
| Current | The row picked beside the list on `color.tint`, its name in the link colour |
| Hover | Controls on `color.selected` |
| Pressed | Controls on `color.tint` |
| Dragging | The row lifts with a shadow and follows the pointer; a line marks where it will land |
| Keyboard focus | Ring inside the handle, pick or remove button, for the keyboard only |

## Tokens

Colour: `daylight.surface`, `daylight.selected`, `daylight.tint`, `daylight.canvas`, `daylight.accent`, `daylight.link`, `daylight.ink`, `daylight.soft`, `daylight.mute`, `daylight.line`. Type: the console's nav and label sizes. Space, radius and elevation: `space.*`, `radius.md`, `radius.sm`, `radius.full`, `elevation.3`, `target.pointer`, `target.touch`.

## Behaviour

- Drag a handle with a mouse or a finger; the row moves to where it is dropped.
- With a handle focused, the up and down arrow keys move its row one place; focus stays on that row's handle.
- A move applies at once; the page says where the row went ("Finance is now priority 1."). If the server refuses it, the order goes back.
- Remove asks first when removing changes something for people.

## Accessibility

- The list is an ordered list named for what it orders ("Groups, highest priority first").
- Each handle is a button named for its row, its place and how to move it ("Reorder Finance, priority 1. Drag, or use the up and down arrow keys.").
- Dragging is never the only way: the arrow keys do the same.

## Content

- Handle name. Good: "Reorder Finance, priority 1. Drag, or use the up and down arrow keys." Bad: "Drag handle".
