# Admin console: Buildings and resources design index

The Buildings and resources module of the Admin console, its own design file ("Yahel Admin console: Buildings and resources"); the rest of the console is in `../README.md`. The file's folders and `project/canvas.json` are kept as they are.

Every board is drawn for web 1440 wide (`…Web`), tablet 768 wide (`…Tablet`) and phone 390 wide (`…Mobile`), each light (the plain name) and dark (`…Dark`): 22 screens, 132 boards. Board titles read `Buildings and resources / NN Screen / Web, light`. Canvas pages: 0 Clickable prototype, 1 Resources · web, 2 Resources · tablet, 3 Resources · phone; each viewport page has four rows: rooms and equipment, adding a resource and its page, buildings and features, room insights and settings.

Buildings and resources is one page under Directory with five tabs: Rooms and equipment, Buildings, Features, Insights and Room settings. A resource is either a meeting space (a room, booth or desk) or something people borrow (equipment like a projector, laptop or car). Every resource sits on a floor in a building, gets its own calendar and booking address, and is what people book in Calendar. Rooms have a capacity; equipment has none and shows a dash in the Capacity column. On phones each row shows "Lagos HQ · Floor 2 · East wing · Capacity 8" (or "· Equipment") under the name.

Room settings follow what Google documents for room release and booking limits; the canvas notes that Google keeps them to its Enterprise editions.

## 0 Clickable prototype (`project/flow/`)

| Board | File | Opens at |
|---|---|---|
| Buildings and resources, light | `ResourcesPrototype.dc.html` | Directory › Buildings and resources |
| Buildings and resources, dark | `ResourcesPrototypeDark.dc.html` | Same, dark |
| Whole console | `Console.dc.html` | Setup. The same file as `../project/flow/Console.dc.html` (identical bytes) |

Where Buildings and resources lives in `Console.dc.html` (2026-12-05 evening version, 2202 lines): styles (lines 455-521); page markup (759 the page with its tabs, 760 add a resource, 761 a resource's page); dialogs (upload a list, edit details, add people or domains, delete a resource, add a building, can't delete a building, add a feature, delete a feature) on line 837; seed resources, buildings and features `resSeed`, `bldSeed`, `featSeed`, the blank add form `blankRcf` and `patchRes` (916-925); the per-board starting states (1008-1033); render helpers (1863-1904: where a resource is, its Calendar name and booking address, filters, the add form's live preview, outside bookers, insights figures) and the `RX` bindings (1905-2018: list and upload, add a resource, the resource page, outside bookers, edit, buildings, features, insights from 2001, room settings from 2009). The side menu entry and its route are in `navTree` (894).

## 1 Rooms and equipment (`project/console/`)

| Board | Files | What it shows |
|---|---|---|
| 01 Rooms and equipment | `ResourcesWeb` | Header "5 resources in 2 buildings · people book them in Calendar" with Upload a list and Add a resource; tabs with counts; a dismissible tip "People book these in Calendar" ("Building, floor, capacity and features are what people filter by, so keep them accurate."); search; kind filter All, Rooms, Equipment; building chips with counts; table of resource (name, type), where, capacity, features (TV screen, Yahel Meet kit, …, "+1"). The projector shows "—" for capacity and features |
| 02 First visit, no buildings yet | `ResourcesEmptyWeb` | "Set up rooms people can book": 1 Add a building (name, address and floors), 2 Add rooms and equipment (one at a time, or upload a list), 3 Tag features; "Or upload a list of everything at once" |
| 03 Filtered by building and floor | `ResourcesFilteredWeb` | Lagos HQ picked, then floor chips (All floors, Ground floor, Floor 1, Floor 2 with counts); Floor 2 shows Lagoon and the projector |
| 04 Row actions | `ResourcesActionsWeb` | A row's ⋯ menu: Open, Edit details, Delete |
| 05 Upload a list | `ResourcesBulkWeb` | "Upload a list of resources": 1 Get the template ("One row per resource: name, kind, building, floor, capacity and features. Buildings and floors must exist already.", Blank template or Your current list), 2 Upload it; "Changing building, floor or capacity changes a resource's name in Calendar. Meetings keep their bookings." |
| 06 Upload a list, file checked | `ResourcesBulkCheckedWeb` | "rooms-lagos.csv · 5 rows checked": an update (Lagoon, capacity 8 → 10), three new, one skipped ("Lagos HQ has no floor called 4. Add the floor to the building, or fix the row."); Add 3 and update 1 |

## 2 Add a resource and its page

| Board | Files | What it shows |
|---|---|---|
| 07 Add a resource | `ResourceCreateWeb` | What it is (Meeting space or Something people borrow), name, type (suggestions such as Meeting room, Phone booth, Boardroom, Training room), building, floor, floor section, capacity, features, description, "+ Add a note only admins see"; a live preview "How people see it in Calendar" with the Calendar name (`Lagos HQ-2-Name`) and booking address; "Yahel builds the name from building, floor, name and capacity, so changing those changes the name too." |
| 08 Add a resource, filled in | `ResourceCreateFilledWeb` | Creek, a meeting room on floor 2, West wing, capacity 6, with features and a description |
| 09 Add a resource, problems to fix | `ResourceCreateErrorsWeb` | "Lagos HQ already has a resource called Lagoon. Pick another name."; "Add how many people it seats." under Capacity |
| 10 Resource page | `ResourcePageWeb` | Lagoon (New): "Meeting room · Lagos HQ · Floor 2 · East wing", Capacity 8, 6 upcoming bookings, Edit details, Open its calendar; Details (category, type, building, floor, capacity "8 people", what people see, internal note); Features (Edit); Who can book it (everyone in the organisation, or only certain groups or units); Longest booking (30 min, 1 hour, 4 hours, All day); People outside the organisation (domains and people, Add people or domains); Booking details (booking address with Copy, name in Calendar, resource ID); last 7 days booked share with See room insights; Delete Lagoon |
| 11 Edit details | `ResourceEditWeb` | "Edit Lagoon": name, type, building, floor, floor section, capacity, description, note for admins; the new name in Calendar; "Changes show in Calendar within a few minutes. Bookings stay." |
| 12 Outside bookers, selected | `ResourceOutsideWeb` | Two outside bookers ticked: "2 selected", Remove |
| 13 Add people or domains | `ResourceOutsideAddWeb` | "They can book Lagoon from their own calendar, even without a Yahel account."; each entry is read as a domain ("Everyone at brightlabs.example"), one person, or "Not an email address or domain"; Add 2 |
| 14 Delete a resource | `ResourceDeleteWeb` | Meant to show deleting Lagoon. **The board shows the user delete dialog ("Delete Tunde Bakare?") instead**: the prototype's generic `del` starting state (line 1124) overrides `rdel`, as in the Groups, Target audiences and Units files. The resource page states what happens: "It disappears from Calendar. Meetings that booked it lose the room." |

## 3 Buildings and features

| Board | Files | What it shows |
|---|---|---|
| 15 Buildings | `BuildingsWeb` | "Every room and piece of equipment sits on a floor in a building."; Add a building; table of building (name, ID such as LOS-HQ), address, floors (G, 1, 2), resources |
| 16 Add a building | `BuildingAddWeb` | Name, building ID ("Used in booking addresses. Made from the name, but you can change it."), description, address ("Helps people who are visiting for the first time."), floors ("Lowest first. Use the names people say, like G or Mezzanine.", Add next floor); Add building |
| 17 Can't delete a building yet | `BuildingBlockedWeb` | "Can't delete Lagos HQ yet": "Only empty buildings can be deleted. 4 resources are in Lagos HQ. Move them to another building or delete them first."; Show its resources, OK |
| 18 Features | `FeaturesWeb` | "Features are what a room has, like a screen or step-free access. People filter rooms by them in Calendar."; table of feature, type (Video conferencing, Telephony, Other), used by |
| 19 Add a feature | `FeatureAddWeb` | Name and type (Video conferencing, Telephony, Other, each explained); Add feature |
| 20 Delete a feature | `FeatureDeleteWeb` | "Delete TV screen? You can't undo this. It's on 2 resources. It comes off them, and people can't filter for it in Calendar any more." |

## 4 Room insights and settings

| Board | Files | What it shows |
|---|---|---|
| 21 Room insights | `RoomInsightsWeb` | Building and date range (Last 7 days, Last 4 weeks); "Based on Calendar bookings of rooms. Work hours are 8am to 6pm, Monday to Friday."; figures for bookings, hours booked, booking rate and rarely used rooms; booking rate by day; busiest times by hour; rooms by use (booked and turned up, sort most or least used); booking rate by room size, with a tip ("Boardroom seats 14 but is booked 18% of the time, and meetings there usually have 3 people. …") |
| 22 Room settings | `RoomSettingsWeb` | "These apply to every room, unless a room sets its own rule on its page." Room release: release unused rooms when no one checks in on the room's Meet device (wait 5, 10 or 15 min) or when everyone declines a recurring meeting, email the organiser, rooms that never release. Booking limits: longest booking, how far ahead (1 month to 1 year). Who can book new resources: everyone, or no one until you choose. Save room settings |
