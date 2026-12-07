# Admin console: Buildings and resources design index

The Buildings and resources module of the Admin console, its own design file ("Yahel Admin console: Buildings and resources"); the rest of the console is in `../README.md`. The file's folders and `project/canvas.json` are kept as they are.

**Version.** Pulled from https://claude.ai/artifact/7CoVRxPXgEg8PGddyJBBjD, version `1796637807-6a5f`, on 2026-12-07. This is the latest version of the design. It replaces the version pulled on 2026-12-05 (pull request #65); what changed is listed under "What changed since 2026-12-05" below.

Board titles read `Buildings and resources / NN Screen / Web, light` for screens 01-22, `Admin / 08 Buildings and resources / NN Screen / …` for screens 23-31 and `Admin / 09 Thirty buildings / NN Screen / …` for the thirty-buildings page. Screens are drawn for web 1440 wide (`…Web`), tablet 768 wide (`…Tablet`) and phone 390 wide (`…Mobile`), each light (the plain name) and dark (`…Dark`). 265 boards in all:

- 9 prototype boards (`project/flow/`).
- 29 screens at every viewport (174 boards) plus two phone-only screens (4 boards), on pages 1-3.
- 13 screens of the thirty-buildings example at every viewport (78 boards), on page 4.

Canvas pages: 0 Clickable prototype, 1 Resources · web, 2 Resources · tablet, 3 Resources · phone, 4 Thirty buildings · bank example. Pages 1-3 have five rows: rooms and equipment, adding a resource and its page, buildings and features, room insights and settings, and buildings' address, upload and fixes; the phone page has a sixth, one + to add and one switcher for sections.

Buildings and resources is one page under Directory with five tabs: Rooms and equipment, Buildings, Features, Insights and Room settings. A resource is either a meeting space (a room, booth or desk) or something people borrow (equipment like a projector, laptop or car). Every resource sits on a floor in a building, gets its own calendar and booking address, and is what people book in Calendar. Rooms have a capacity; equipment has none and shows a dash in the Capacity column. On phones each row shows "Lagos HQ · Floor 2 · East wing · Capacity 8" (or "· Equipment") under the name.

Every building has a location: country, state and city or town are required; street address, area or estate, postal code and a map pin are optional. The state field's name follows the country: State for Nigeria, Region for Ghana, County for Kenya, Province for South Africa, Nation for the United Kingdom. The time zone comes from the country. The prototype's country list holds those five countries only.

Room settings follow what Google documents for room release and booking limits; the canvas notes that Google keeps them to its Enterprise editions.

## Design rules the canvas sets for this module

From the note on the phone page, "Design rules from here on":

1. One primary action per screen: one filled button, for the current tab.
2. Actions sit with what they act on, in the same place on every tab. The page header has no buttons.
3. Occasional tasks (upload, download) go in the ⋯ menu.
4. On phones, content comes first: one + button opens what you can add, and one switcher lists every section, so nothing hides off-screen.

From the note on page 4, for organisations with many buildings:

- Up to 6 buildings, the list keeps one-tap building chips. Above 6, the chips become one Building button that opens a picker.
- Buildings are grouped by state, and by country first when there is more than one country.
- The picker opens collapsed: one row per country, or per state with one country. A whole country or state can be ticked without opening it, and collapsed rows show how many are selected. Search finds a building, city, state or code.
- With more than one building in view, the room list groups rooms under each building: the first 3, then Show all. Six buildings load first, then 12 more at a time.
- The Buildings tab groups the same way, with a search. Add a resource and Edit use the same picker to choose one building. Insights uses it to show all buildings, a country, a state or one building. Features stay one list for the whole organisation.

## What changed since 2026-12-05 (#65)

New boards (130 boards, 15 screens):

- **Buildings' address, upload and fixes (23-29, every viewport).** Adding a building with an exact location and map pin, choosing a state from a searchable list, the add form's missing-field errors, editing a building's address, the warning for a building with no address, and uploading a list of buildings (a CSV, checked row by row before anything changes).
- **Two phone-only screens (30-31).** The + button and its "What do you want to add?" sheet, and the section switcher.
- **Thirty buildings, a bank example (page 4, 13 screens).** The same page for an organisation with 30 buildings in Nigeria, Ghana and Kenya: the Building picker, the grouped room list, floors for one building, search across buildings, the Buildings tab grouped by country and state, picking a building when adding or editing a resource, and Insights for all buildings, a country, a state or a building.
- **Six new prototype boards.** A phone prototype (light and dark) and a thirty-buildings prototype (web and phone, light and dark).

Changed boards (all 22 earlier screens were redrawn; titles and file names stayed the same):

- **The page header has no buttons any more.** Upload a list and Add a resource moved out of the header. Each tab now opens with a bar: a one-line description, the tab's one primary action, and a ⋯ More actions menu (Upload a list, Download all) on Rooms and equipment and Buildings. Rooms: "Everything people can book in Calendar, by building and floor." with Add a resource. Buildings: "Rooms and equipment sit on a floor in a building. Add buildings first." with Add a building. Features: "What a room has, like a screen or step-free access. People filter rooms by these in Calendar." with Add a feature, now a filled button.
- **On phones the tabs become one section switcher** ("Section", then the tab's name and count), and a + button opens what can be added.
- **Filtered to one building, rows drop the building name** ("Floor 2 · East wing · Capacity 8").
- **The Buildings table** replaces the Address column with Location (city and state, the street underneath) and adds a Time zone column ("West Africa Time (GMT+1)"). On phones a building reads "Lekki, Lagos · 4 resources". A building's ⋯ menu gains Edit address.
- **Add a building** asks for a structured location instead of a free-text address: Country, State and City or town, then "Time zone: West Africa Time (GMT+1), from Nigeria." Street address, area or estate, postal code and the map pin sit behind "Add street address and map pin". The building ID shows as "PHC-01 · Change" instead of a field ("Used in booking addresses. Letters, numbers and dashes." once opened). The description sits behind "Add a description". The subtitle now says people see "the building, floor and address when they book". Floors: "Lowest first, with the names people use, like G or Mezzanine.", with a "Custom floor name" field ("Or type a floor name, like Mezzanine").
- **Upload a list of resources** shows its two steps side by side.

Removed boards: none. Every board in the 2026-12-05 version is still in the canvas.

Still wrong: board 14 (`ResourceDelete…`) still shows the user delete dialog instead of deleting Lagoon (see the table below).

## 0 Clickable prototype (`project/flow/`)

| Board | File | Opens at |
|---|---|---|
| Buildings and resources / Prototype · light | `ResourcesPrototype.dc.html` | Directory › Buildings and resources, 1440 wide |
| Buildings and resources / Prototype · dark | `ResourcesPrototypeDark.dc.html` | Same, dark |
| Whole console / Prototype, from setup · light | `Console.dc.html` | Setup. The same file as `../project/flow/Console.dc.html` (identical bytes) |
| 30 buildings / Prototype · light | `ResourcesPrototypeBig.dc.html` | Buildings and resources with the 30-building bank (`start="resourcesbig"`), 1440 wide |
| 30 buildings / Prototype · dark | `ResourcesPrototypeBigDark.dc.html` | Same, dark |
| Buildings and resources / Phone prototype · light | `ResourcesPrototypePhone.dc.html` | Buildings and resources, 390 wide |
| Buildings and resources / Phone prototype · dark | `ResourcesPrototypePhoneDark.dc.html` | Same, dark |
| 30 buildings / Phone prototype · light | `ResourcesPrototypeBigPhone.dc.html` | The 30-building bank, 390 wide |
| 30 buildings / Phone prototype · dark | `ResourcesPrototypeBigPhoneDark.dc.html` | Same, dark |

`Console.dc.html` changed in this version. The Buildings and resources part grew: addresses, the many-buildings picker and grouping, the tab bars, the phone + sheet and section switcher, and the buildings upload. The file went from 2202 to 2404 lines. Nothing outside Buildings and resources changed. The same file was copied to the main console, Groups, Target audiences and Units folders, as #65 did, so all five files still carry identical bytes.

Where Buildings and resources lives in `Console.dc.html` (2026-12-07 version, 2404 lines):

- Styles: lines 455-571, including the building picker, grouped list, location fields, map and buildings upload (472-518) and the two-column upload steps (558-560).
- Page markup: 809 is the page with its tabs, the section switcher, each tab's bar and ⋯ menu, the Building picker, the grouped room and building lists, and the + button and its sheet. 810 is add a resource, 811 a resource's page.
- Dialogs, all on line 887: upload a list of resources, edit details with the building picker, add people or domains, delete a resource, add a building and edit its address (location, map pin), upload a list of buildings, can't delete a building, add a feature and delete a feature.
- Seed data (966-998): `resSeed`; `bldSeed`, now with country, state, city, street, postal code and coordinates; `featSeed`; `bigOrg`, the 30-building bank (974-987); `geoData`, the five countries with their state label, postal code label and time zone (988-993); `cityLL`; `blankBdl` and `bldToDlg` for the building dialog; `blankRcf`; `patchRes`.
- Start: `start="resourcesbig"` loads the bank (1062-1064).
- Per-board starting states: 1082-1130. The generic `del` state on line 1221 still overrides `rdel` (1126), which is why board 14 is wrong.
- Render helpers: 1960-2071. The many-buildings mode (`rBig`, more than 6 buildings) starts at 1991; locations and grouping by country and state run to 2034; the building dialog and the buildings upload are at 2035-2048; insights figures are at 2065-2070.
- `RX` bindings: 2072-2220. The section switcher and + sheet are at 2073; the ⋯ menus and the room list at 2079-2087; add a resource at 2078-2110, with its building picker at 2096; the resource page and edit run to 2142, with edit's picker at 2133; buildings and the buildings upload at 2143-2150; the building dialog at 2159-2189; can't delete a building and features at 2190-2201; insights from 2202; room settings from 2211.
- The side menu entry and its route are in `navTree` (944).

## 1 Rooms and equipment (`project/console/`)

| Board | Files | What it shows |
|---|---|---|
| 01 Rooms and equipment | `ResourcesWeb` | Header "5 resources in 2 buildings · people book them in Calendar", no buttons; tabs with counts; the tab bar "Everything people can book in Calendar, by building and floor." with ⋯ (Upload a list, Download all) and Add a resource; a dismissible tip "People book these in Calendar" ("Building, floor, capacity and features are what people filter by, so keep them accurate."); search; kind filter All, Rooms, Equipment; building chips with counts; table of resource (name, type), where, capacity, features (TV screen, Yahel Meet kit, …, "+1"). The projector shows "—" for capacity and features |
| 02 First visit, no buildings yet | `ResourcesEmptyWeb` | "Set up rooms people can book": 1 Add a building (its name, address and floors), 2 Add rooms and equipment (one at a time, or upload a list), 3 Tag features; "Or upload a list of everything at once" |
| 03 Filtered by building and floor | `ResourcesFilteredWeb` | Lagos HQ picked, then floor chips (All floors, Ground floor, Floor 1, Floor 2 with counts); Floor 2 shows Lagoon and the projector. Rows drop the building name: "Floor 2 · East wing · Capacity 8" |
| 04 Row actions | `ResourcesActionsWeb` | A row's ⋯ menu: Open, Edit details, Delete |
| 05 Upload a list | `ResourcesBulkWeb` | "Upload a list of resources": 1 Get the template ("One row per resource: name, kind, building, floor, capacity and features. Buildings and floors must exist already.", Blank template or Your current list), 2 Upload it, side by side; "Changing building, floor or capacity changes a resource's name in Calendar. Meetings keep their bookings." |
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
| 14 Delete a resource | `ResourceDeleteWeb` | Meant to show deleting Lagoon. **The board shows the user delete dialog ("Delete Tunde Bakare?") instead**: the prototype's generic `del` starting state (line 1221) overrides `rdel` (line 1126), as in the Groups, Target audiences and Units files. The resource page states what happens: "It disappears from Calendar. Meetings that booked it lose the room." |

## 3 Buildings and features

| Board | Files | What it shows |
|---|---|---|
| 15 Buildings | `BuildingsWeb` | Tab bar "Rooms and equipment sit on a floor in a building. Add buildings first." with ⋯ (Upload a list, Download all) and Add a building; table of building (name, ID such as LOS-HQ), location ("Lekki, Lagos" with "12 Admiralty Way, Lekki Phase 1" under it), floors (G, 1, 2), time zone ("West Africa Time (GMT+1)"), resources |
| 16 Add a building | `BuildingAddWeb` | "Rooms and equipment sit on its floors. People see the building, floor and address when they book." Name; "Building ID PHC-01 · Change"; Add a description; Location: Country (Nigeria), City or town, State (Rivers), "Time zone: West Africa Time (GMT+1), from Nigeria.", Add street address and map pin; Floors ("Lowest first, with the names people use, like G or Mezzanine.", Add next floor, "Custom floor name"); Add building |
| 17 Can't delete a building yet | `BuildingBlockedWeb` | "Can't delete Lagos HQ yet": "Only empty buildings can be deleted. 4 resources are in Lagos HQ. Move them to another building or delete them first."; Show its resources, OK |
| 18 Features | `FeaturesWeb` | Tab bar "What a room has, like a screen or step-free access. People filter rooms by these in Calendar." with Add a feature; table of feature, type (Video conferencing, Telephony, Other), used by |
| 19 Add a feature | `FeatureAddWeb` | Name and type (Video conferencing, Telephony, Other, each explained); Add feature |
| 20 Delete a feature | `FeatureDeleteWeb` | "Delete TV screen? You can't undo this. It's on 2 resources. It comes off them, and people can't filter for it in Calendar any more." |

## 4 Room insights and settings

| Board | Files | What it shows |
|---|---|---|
| 21 Room insights | `RoomInsightsWeb` | Building and date range (Last 7 days, Last 4 weeks); "Based on Calendar bookings of rooms. Work hours are 8am to 6pm, Monday to Friday."; figures for bookings, hours booked, booking rate and rarely used rooms; booking rate by day; busiest times by hour; rooms by use (booked and turned up, sort most or least used); booking rate by room size, with a tip ("Boardroom seats 14 but is booked 18% of the time, and meetings there usually have 3 people. …") |
| 22 Room settings | `RoomSettingsWeb` | "These apply to every room, unless a room sets its own rule on its page." Room release: release unused rooms when no one checks in on the room's Meet device (wait 5, 10 or 15 min) or when everyone declines a recurring meeting, email the organiser, rooms that never release. Booking limits: longest booking, how far ahead (1 month to 1 year). Who can book new resources: everyone, or no one until you choose. Save room settings |

## 5 Buildings: address, upload and fixes (new)

| Board | Files | What it shows |
|---|---|---|
| 23 Add a building, exact location | `BuildingAddPinWeb` | The add form opened in full: description "Sales team"; Street address, Area or estate, Postal code (all optional); a map "Starts at the centre of Port Harcourt. Click the map where the entrance is.", with Reset and Remove pin; floors Floor 1, Floor 2 |
| 24 Choosing a state | `BuildingAddStateWeb` | The State list open with a search ("ri" finds Cross River and Rivers) |
| 25 Add a building, missing fields | `BuildingAddErrorsWeb` | Kumasi office in Ghana: the field is called Region; "Add the city or town." and "Choose a region." under the fields, "Fix the fields marked in red." by the buttons; "Time zone: Greenwich Mean Time (GMT+0), from Ghana." |
| 26 Edit address | `BuildingAddressWeb` | "Address of Abuja hub": "Used to group buildings by location, set the time zone, and give people directions."; Country, City or town, State, time zone, Street address, Area or estate, Postal code, "Drop a pin on the entrance"; Save |
| 27 Building with no address | `BuildingsMissingWeb` | A warning above the table: "Abuja hub has no address. People can't filter rooms by location until it has a country, state and city." with Add address; the row shows "No address yet" and its own Add address button |
| 28 Upload a list of buildings | `BuildingsBulkWeb` | "Add new buildings and update existing ones from a CSV file. Nothing changes until you check the rows." Get the file ("Each row is a building: name, ID, country, state, city, street, postal code and floors.", Blank template or Your buildings); Upload it ("Rows with an ID you already use update that building."), Choose a CSV file |
| 29 Check the rows before adding | `BuildingsBulkCheckedWeb` | "buildings.csv · 1 new building, 1 update, 1 row to fix": Wuse 2 new (Abuja, FCT, 3 floors), Lagos HQ update (adds Floor 3), Kumasi office skipped ("no region. Ghana needs a region, like Ashanti."); Add 1 and update 1 |

## 6 Phone: one + to add, one switcher for sections (new, phone only)

| Board | Files | What it shows |
|---|---|---|
| 30 Phone: + opens what to add | `PhoneAddSheetMobile` | The + button's sheet "What do you want to add?": A resource ("A room, booth or something people borrow"), A building ("With its address and floors"), A feature ("Like a screen or step-free access, for people to filter by"); Many at once: Upload resources, Upload buildings |
| 31 Phone: switch sections | `PhoneSectionsMobile` | The section switcher opened on Features: each section with a line and a count (Rooms and equipment "What people book, by building and floor", Buildings "Addresses and floors", Features "What rooms have, for people to filter by", Insights "How rooms are used", Room settings "Release unused rooms, booking limits") |

## 7 Thirty buildings · bank example (page 4, new)

The same page with 251 resources in 30 buildings: 27 in Nigeria, 2 in Ghana and 1 in Kenya. Every screen has web, tablet and phone boards, light and dark (`Big30…Web`, `…WebDark`, `…Tablet`, `…TabletDark`, `…Mobile`, `…MobileDark`).

| Board | Files | What it shows |
|---|---|---|
| 01 Rooms and equipment, 30 buildings | `Big30Web` | The building chips become one button "All buildings · 30 buildings"; "251 resources across 30 buildings in 3 countries"; rooms grouped under each building ("Marina HQ · Lagos, Lagos, Nigeria · LOS-MAR · 40 results"), the first 3 then "Show all 40 in Marina HQ"; "Show 12 more buildings" after the first 6 |
| 02 Building picker, collapsed by country | `Big30PickerWeb` | The picker: "Find a building, city, state or code"; Nigeria 27 buildings, Ghana 2, Kenya 1; Clear, Show all 251 resources |
| 02b Open a country and a state | `Big30PickerOpenWeb` | Nigeria open ("27 buildings · 3 selected") with its states, Lagos open with its 9 buildings, three ticked; Show 66 resources; the chosen buildings as chips with Clear; "66 results in 3 buildings" |
| 03 Search and pick a whole city | `Big30CityWeb` | "rivers" in the picker's search: Rivers (3 buildings · 21 resources) ticked as a whole; the button reads "All of Rivers · 21 resources" |
| 04 Filtered to one city | `Big30FilteredWeb` | The list for All of Rivers: "21 results in 3 buildings", grouped by building |
| 05 One building, floors appear | `Big30OneWeb` | Marina HQ picked: floor chips appear (All floors, Ground floor, Floor 1 to Floor 6 with counts); "40 results in 1 building", a flat list |
| 06 Search across all buildings | `Big30SearchWeb` | "board" in the search: "101 results in 30 buildings", up to 5 per building while searching |
| 07 Buildings by country and state | `Big30BuildingsWeb` | Buildings tab with "Search buildings"; a country heading (Nigeria), then each state ("Lagos · 9 buildings · 118 resources") with its buildings, location, floors, time zone and resources |
| 08 Find a building | `Big30BuildingsSearchWeb` | "accra" finds Osu and Airport City, each with "Accra, Greater Accra, Ghana" and "Greenwich Mean Time (GMT+0)" |
| 09 Add a resource, pick a building | `Big30CreateWeb` | The Building field is a picker with search, countries and states; Trans Amadi chosen; preview "Trans Amadi-1-Bonny (6)", `bonny.phc-tra@resource.northwind.example` |
| 10 Edit a resource, change building | `Big30EditWeb` | "Edit Idanre" with the same picker searched for "port" (Port Harcourt buildings, and Airport City in Accra) |
| 11 Insights for one state | `Big30InsightsWeb` | "All of Lagos, Nigeria": the same figures and charts as board 21, rooms by use named with their building and floor |
| 12 Insights: all, a country, a state or a building | `Big30InsightsPickerWeb` | The Show picker: All buildings (30), Nigeria (27) open with its states, Ghana, Kenya |
