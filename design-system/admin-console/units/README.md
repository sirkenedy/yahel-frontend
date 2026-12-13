# Admin console: Organisational units design index

The Organisational units module of the Admin console, its own design file ("Yahel Admin console: Organisational units"); the rest of the console is in `../README.md`. The file's folders and `project/canvas.json` are kept as they are. **Moving people between units lives here**, including the confirmation on a person's page and on the Users list (boards 21 and 22); it replaces the immediate move drawn in the main file's `UserUnit…` and `UsersMove…` boards.

Every board is drawn for web 1440 wide (`…Web`), tablet 768 wide (`…Tablet`) and phone 390 wide (`…Mobile`), each light (the plain name) and dark (`…Dark`). Board titles read `Organisational units / NN Screen / Web, light`. Canvas pages: 0 Clickable prototype, 1 Units · web, 2 · tablet, 3 · phone; each viewport page has four rows: the list, creating a unit, edit, move and delete, and moving people between units.

The top level (the organisation) and Guests are created by default. The top level can't be moved or deleted; Guests can't be changed at all and can't have sub-units. Everyone is in exactly one unit.

## 0 Clickable prototype (`project/flow/`)

| Board | File | Opens at |
|---|---|---|
| Units, light | `UnitsPrototype.dc.html` | Directory › Organisational units |
| Units, dark | `UnitsPrototypeDark.dc.html` | Same, dark |
| Whole console | `Console.dc.html` | Setup. The 2026-12-10 version (2442 lines), the same as the Buildings and resources file's copy. Since 2026-12-11 `../project/flow/Console.dc.html` is a newer version from the main file, with Directory settings but without the 2026-12-10 Buildings and resources changes (see `../README.md`) |

Where units live in `Console.dc.html` (2026-12-10 version, 2442 lines): the shared unit tree styles (lines 202-206); the units page, people panel and confirmation styles (394-452); page markup (809); the dialogs (create, choose where it goes, edit, move, delete, can't delete, people in a unit, confirm the move) on line 888; the user page's unit panel (917); seed units `ouSeed` and `ouDesc` (961-962); `openPMove`, which every move of people goes through (966); the starting states for a person's page confirmation (1153), the Users list bulk confirmation (1154) and every units board (1156-1179); the user page's `panelUnit` (1426) and `saveUnit`, which now opens the confirmation (1430); the panel rows and note (1654-1655); the Users list "Move to unit" menu, which now opens the confirmation (1606); unit helpers, the parent picker and the move and delete checks (1886-1948); people in a unit and the confirmation `PMX` (1949-1980); the units page `OUX` (2259-2289). The 2026-12-10 update changed only the Buildings and resources part of this prototype (the features picker for long lists, the rooms picker in Room settings, and search, filters, sort and pages on the Features tab); the units boards did not change.

## 1 The list (`project/console/`)

| Board | Files | What it shows |
|---|---|---|
| 01 Units | `UnitsWeb` | "4 units · 7 people"; Create unit; explainer ("Units decide which settings apply to people … Guests always go in Guests."); search; Collapse all; tree table of unit (Top level, For guests tags), people (direct, and "7 including sub-units", a link to the people in it) and description; hover quick actions |
| 02 Row actions | `UnitsActionsWeb` | ⋯ menu: Add a sub-unit, Move, Edit details, People in this unit, Delete |
| 03 Search | `UnitsSearchWeb` | "1 unit matches “des”" with its path ("In Northwind Studio › Lagos office"); Clear search |

## 2 Create a unit

| Board | Files | What it shows |
|---|---|---|
| 04 Create unit | `UnitCreateWeb` | Name (0/60), description (0/150), Inside (the parent, with Change); "It starts with this unit's settings." |
| 05 Create unit, filled in | `UnitCreateFilledWeb` | Filled in, with the parent's path |
| 06 Choose where it goes | `UnitParentWeb` | The parent picker: a tree, Guests disabled ("Guests can't have sub-units"); Back, Put it here |
| 07 Name already used | `UnitCreateErrorWeb` | "There's already a unit called “Design team” in Lagos office. Pick a different name." |
| 08 Unit created | `UnitsCreatedWeb` | The new unit in the tree tagged New |

## 3 Edit, move and delete

| Board | Files | What it shows |
|---|---|---|
| 09 Edit details | `UnitEditWeb` | Name and description; "Its people, sub-units and settings stay the same." |
| 10 Move, choose a place | `UnitMoveWeb` | "Choose its new parent unit. Everyone in it, and its sub-units, move with it."; Now in (path); disabled rows: "It's here now", "The unit you're moving", "Inside the unit you're moving", Guests |
| 11 Move, place chosen | `UnitMovePickedWeb` | A new parent picked; Continue |
| 12 Move, check changes | `UnitMoveReviewWeb` | "Move Media unit to Northwind Studio?": From and To paths, who is affected, "it follows Northwind Studio's settings instead of Design team's", "Changes can take up to 24 hours to reach everyone."; Move unit |
| 13 Unit moved | `UnitsMovedWeb` | The tree with the unit tagged Moved |
| 14 Delete an empty unit | `UnitDeleteWeb` | Meant to show the delete dialog for an empty unit. **The board shows the user delete dialog ("Delete Tunde Bakare?") instead**: the prototype's generic `del` starting state (line 1243) overrides `oudel`. The prototype shows the right dialog |
| 15 Can't delete yet | `UnitDeleteBlockedWeb` | "Can't delete Lagos office yet. Only empty units can be deleted. It still has:" people (Move people) and "1 sub-unit: Design team. Move or delete it first."; OK |

## 4 Moving people between units

Every move of people, from a unit, from a person's page or from the Users list, opens the same confirmation first.

| Board | Files | What it shows |
|---|---|---|
| 16 People in a unit | `UnitPeopleWeb` | Side panel "People in Lagos office": who is directly in it, with status; "Everyone is in exactly one unit, so to take people out …, move them to another unit."; a note on people in sub-units; Open in Users, Done |
| 17 People selected | `UnitPeoplePickedWeb` | "2 people selected", Move to another unit |
| 18 Choose where they go | `UnitPeopleMoveWeb` | "Move 2 people to…": the tree, Guests disabled ("Only guests go in Guests"), the current unit disabled ("They're here now") |
| 19 Confirm the move | `UnitPeopleConfirmWeb` | "Move 2 people to Northwind Studio?" "Check what changes before they move.": name chips (up to four, then "+N more"), From and To paths, "They get Northwind Studio's settings and apps instead of Lagos office's. Apps turned off in Northwind Studio stop working for them.", "Their accounts, email addresses, files and groups stay the same.", "Changes can take up to 24 hours to reach everyone."; Cancel, Move 2 people |
| 20 Unit empty, delete offered | `UnitPeopleEmptyWeb` | "No one is in Design team now. It has no people or sub-units left, so you can delete it."; Delete Design team |
| 21 User page, confirm unit change | `UserUnitConfirmWeb` | A person's page with the unit panel ("You'll see what changes for Kofi before anything moves.", Move to Design team) and the confirmation over it: "Move Kofi Mensah to Design team?", From and To, "Kofi gets Design team's settings and apps instead of Lagos office's …", "Kofi's account, email address, files and groups stay the same."; Move Kofi |
| 22 Users list, confirm bulk move | `UsersBulkMoveConfirmWeb` | The Users list with two people selected and the confirmation: "Move 2 people to Lagos office?", From "2 different units"; Move 2 people |

After a move the prototype says "{name or N people} moved to {unit}. Changes can take up to 24 hours to reach everyone." Guests are left out of a bulk move, and a guest's page says "Guests always stay in the Guests unit." instead of opening the panel.
