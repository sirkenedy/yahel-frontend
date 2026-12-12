# Admin console: Target audiences design index

The Target audiences module of the Admin console, its own design file ("Yahel Admin console: Target audiences"); the rest of the console is in `../README.md`. The file's folders and `project/canvas.json` are kept as they are.

Every board is drawn for web 1440 wide (`…Web`), tablet 768 wide (`…Tablet`) and phone 390 wide (`…Mobile`), each light (the plain name) and dark (`…Dark`). Board titles read `Target audiences / NN Screen / Web, light`. Canvas pages: 0 Clickable prototype, 1 Target audiences · web, 2 · tablet, 3 · phone; each viewport page has two rows: list and create, then the audience page.

The default audience (the organisation's name) is made by Yahel and updates itself: it can't be opened, edited or deleted. Guests can't be in a target audience.

## 0 Clickable prototype (`project/flow/`)

| Board | File | Opens at |
|---|---|---|
| Target audiences, light | `AudiencesPrototype.dc.html` | Directory › Target audiences |
| Target audiences, dark | `AudiencesPrototypeDark.dc.html` | Same, dark |
| Whole console | `Console.dc.html` | Setup. The 2026-12-10 version (2442 lines), the same as the Buildings and resources file's copy. Since 2026-12-11 `../project/flow/Console.dc.html` is a newer version from the main file, with Directory settings but without the 2026-12-10 Buildings and resources changes (see `../README.md`) |

Where Target audiences lives in `Console.dc.html` (2026-12-10 version, 2442 lines): styles (lines 368-392); page markup (805 list, 806 create, 807 created, 808 audience page); dialogs (edit, add members, delete, can't delete) on line 888; seed audiences `audSeed` (965) and `patchAud` (1017); the per-board starting states (1180-1193); render helpers (1825-1846: counts, which apps use it, open, try delete, members) and the `AUX` bindings (1847-1884: list, create, the audience page, members and selection, edit, add, delete and the in-use block). The 2026-12-10 update changed only the Buildings and resources part of this prototype (the features picker for long lists, the rooms picker in Room settings, and search, filters, sort and pages on the Features tab); the Target audiences boards did not change.

## 1 List and create (`project/console/`)

| Board | Files | What it shows |
|---|---|---|
| 01 Target audiences | `AudiencesWeb` | "2 audiences · suggested to people when they share"; Create target audience; explainer ("Help people share with the right people"); table of name, members, description, Used in (Not used yet, Drive and Docs); the default audience tagged Default and "Managed by Yahel" |
| 02 Row actions | `AudiencesActionsWeb` | Open, Edit details, Delete |
| 03 Create, empty | `AudienceCreateWeb` | Name (0/40) with a note that the name is visible to everyone and maybe outsiders, description (0/150), a "How people will see it when sharing" preview; Create |
| 04 Create, filled in | `AudienceCreateFilledWeb` | "Junior employees", "Everyone below level 5" |
| 05 Created | `AudienceCreatedWeb` | "Junior employees is ready", "Two steps before people see it": 1 Add members, 2a Turn it on in Drive and Docs, 2b Turn it on in Chat; Create another, Done |
| 06 List, new audience | `AudiencesNewWeb` | The list with the new audience tagged New, 0 members, not used yet |

## 2 The audience page

| Board | Files | What it shows |
|---|---|---|
| 07 Audience details, no members | `AudienceEmptyWeb` | 0 members, Add members; "Not used in any Yahel app yet"; Where it's suggested: Drive and Docs (Off, Turn on in Drive and Docs) and Chat (Off, Turn on in Chat); empty members ("Guests can't be in a target audience") |
| 08 Edit details | `AudienceEditWeb` | Name and description, with the outsiders note; Save |
| 09 Add members | `AudienceAddWeb` | Search people and groups, picked chips, "Showing 8 of 9"; a note that groups created by non-admins can change members at any time; Add 3 |
| 10 Audience with members | `AudienceDetailsWeb` | Drive and Docs On (Manage in Drive and Docs); members with search and a filter All, People, Groups; type per row |
| 11 Members selected | `AudienceSelectedWeb` | "2 members selected", Remove from audience |
| 12 Delete audience | `AudienceDeleteWeb` | Meant to show "Delete Junior employees?". **The board shows the user delete dialog ("Delete Tunde Bakare?") instead**: the prototype's generic `del` starting state (line 1243) overrides `auddel`. The prototype shows the right dialog: "Delete {name}? You can't undo this.", "People who could open something because they were in {name} lose that access, and it stops being suggested when people share.", Delete audience |
| 13 Can't delete, in use | `AudienceInUseWeb` | "Can't delete Team managers yet. It's still in use. … used in 1 Yahel app setting: Drive and Docs. Remove it there, then try again."; Open Drive and Docs settings, OK |
