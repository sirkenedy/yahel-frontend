# Admin console: Directory settings design index

The Directory settings module of the Admin console, its own design file ("Yahel Admin console: Directory settings"); the rest of the console is in `../README.md`. The file's folders and `project/canvas.json` are kept as they are.

**Version.** Boards pulled from https://claude.ai/artifact/4pMQ83MfYn9NKRsmKd6bqV, version `1797009977-4dab`, on 2026-12-11. The clickable prototype is not in this file: it is part of the main Admin console file, https://claude.ai/artifact/21LwGWDoiKJqaBwidA9QHh (prototypes `flow/Console`, `#play-flow-Console`, and `flow/ConsolePhone`, `#play-flow-ConsolePhone`), version `1797009862-0057`, pulled the same day into `../project/` (see "The clickable prototype" below). This is the first pull of Directory settings.

Directory settings is one page under Directory in the side menu ("What people can see about each other in the shared contacts directory."), with four settings pages behind it: Sharing, Profile editing, Visibility and Directory contents. The example organisation is Northwind Studio, with the units Northwind Studio (top level), Guests, Lagos office and Design team (inside Lagos office).

Board titles read `Admin / Directory settings / NN Screen / Web, light`. Screens are drawn for web 1440 wide (`…Web`), tablet 768 wide (`…Tablet`) and phone 390 wide (`…Mobile`), each light (the plain name) and dark (`…Dark`). The three "pick a unit" screens (04b, 20b, 40b) are tablet and phone only. 246 boards in all, every one in `project/dir/`: 39 screens at every viewport (234 boards) and 3 screens on tablet and phone (12 boards). Every board in `canvas.json` has its file and every file has a board.

Canvas pages: 1 Web, 2 Tablet, 3 Phone. Each page has three rows, in the same order: Sharing and Profile editing (screens 01-13), Visibility (20-33), Directory contents (40-51), each in light then dark. Notes sit to the left of the rows.

## How a setting is chosen for a person

From the note on the web page, "How Yahel decides which setting someone gets (same as Google Workspace)":

1. **Groups first.** A setting on a security group beats the person's unit, always.
2. **Highest group wins.** Someone in several groups that set it gets the group highest in the list. Admins drag to reorder.
3. **Then their unit**, if it has its own setting.
4. **Then the nearest unit above them that has one**, up to the top level (Northwind Studio).

Only security groups can carry settings. A new unit follows its parent. Guests have their own setting by default. Sharing and Directory contents are whole-organisation only (the note's words; see "Odd things" below: the prototype lets Directory contents be set per unit and group). Profile editing and Visibility can be set per unit or group (Visibility: per unit only, see its note). A person's page is view only: it shows the result and where it came from.

The canvas calls this "the same as Google Workspace". That claim is the canvas's, not verified here.

## Design rules the canvas and prototype set

- **Where each setting can be set.** Sharing: whole organisation only. Profile editing: by unit, by security group, and a view-only lookup by user. Visibility: by unit only (no Groups or Users tabs). Directory contents: by unit, by security group, and a view-only lookup by user.
- **"Applies to" panel.** A column on the left (300 wide, 260 between 900 and 1100 wide) with the tabs Units, Groups and Users. Units is a tree with a search ("Search units"); a search result shows the unit's path ("Northwind Studio › Lagos office"). A dot marks a unit with its own setting ("Different from the unit above"). Below 900 wide the panel becomes a button ("Applies to · Lagos office · Unit · Change") that opens it as a bottom sheet (centred, 560 wide, between 560 and 900); picking closes the sheet.
- **Groups.** "Add a security group" searches groups by name or address (up to 6 results). A group that is not a security group shows "Not a security group. Make it one", which makes it one on the spot. An added group joins the bottom of the priority list as "Not set yet". The list is reordered by dragging the handle (touch or mouse) or with the up and down arrow keys; a reorder takes effect at once with a message ("Finance is now priority 1.").
- **Users.** A search by name or username (up to 6 results). The page is view only: it shows each switch's result ("Can change" / "Can't change", or "Shown" / "Hidden"), a "From …" tag and "Why this applies", a numbered trace through the person's groups then units, with the winning step tagged "Applies" and an Open link to each step.
- **Tags on the card.** "Top level" for the organisation; "Same as <unit>" for a unit that follows another; "Different from <parent>" for a unit with its own setting; "Priority N of M" and "Not set yet" for groups; "View only" and "From …" for a user.
- **Saving.** Changes are drafts until saved. A floating bar appears only once there is something to save: "1 unsaved change" (or "N unsaved changes"), Discard and Save. When the change gives a unit its own setting, the bar says so ("· Lagos office will get its own setting") and the button reads "Save for Lagos office". While saving: a spinner and "Saving…", and the page dims. A changed switch gets a dot beside its name. After saving: "Saved for <name>. Takes effect within a few minutes."
- **Leaving with unsaved changes.** Switching unit, group or tab with a draft asks "Discard unsaved changes?" (Keep editing, Discard). On a phone the unit sheet closes so the question is visible.
- **Use the parent's setting** (Google's "Inherit", per the canvas). Shown on a unit with its own setting. The confirmation names what changes for people there, switch by switch, and that units inside it follow too; if nothing differs it says "The settings are the same, so nothing changes for anyone."
- **Remove setting** (Google's "Unset", per the canvas). On a group. The confirmation says the group comes off the priority list, how many members get their unit's or next group's setting, and what changes, with a count of people per switch.
- **Visibility, custom directories.** See screens 20-33 below and the note "Visibility · how it works".
- **Contact sharing gates Visibility.** With contact sharing off, Visibility shows "Contact sharing is off. Nobody can find anyone in the directory until it's on, whatever you choose here." with Turn it on.
- **Guests.** Guests is a unit under the top level with its own setting in every per-unit page: Profile editing lets guests change their name and its pronunciation, Visibility is No one, Directory contents shows nothing. At the top level of Directory contents a note says guests aren't covered and offers Open Guests.

## The clickable prototype

The prototype is the whole-console prototype in `../project/flow/Console.dc.html` (2637 lines, version `1797009862-0057` of the main file). Open Directory › Directory settings, or start it with `start="dirsettings"`. `../project/flow/ConsolePhone.dc.html` is the same at 390 wide. The canvas's phone and tablet notes say: on tablet and phone "Applies to" is a bottom sheet; groups reorder by dragging the handle or with the arrow keys; the save bar floats above the content.

That `Console.dc.html` is not the same as the copies in the four other module folders: it adds Directory settings but lacks the 2026-12-10 Buildings and resources changes. See `../README.md`.

Where Directory settings lives in `../project/flow/Console.dc.html` (2026-12-11 version, 2637 lines):

- **Styles:** lines 592-726, all `data-ds*`: the overview rows (592-602), the two-column layout and Applies to panel (603-612), switches, save bar and radios (613-631), groups, drag handle, the user trace and the layout's breakpoints (632-652), the floating save bar (657-660), the Applies to button for small screens (664-667), the warnings, the custom directory list, its search and the new-directory form (670-698), the unit tree and group rows (700-717), and the phone and tablet bottom sheet (718-726).
- **Markup:** lines 896-970, one page per `sc-if`: the overview `c-dir` (896-899); Sharing `c-dirshare` (900-905); Profile editing `c-dirprof` (906-921: the Applies to panel 908-918, the card with its switches and user trace 918-919, the save bar 920, and on 921 the dialogs Use the parent's setting, Discard unsaved changes and Remove setting); Visibility `c-dirvis` (921-955: the panel 923-933, the card 933-953 with the contact sharing warning 934, the three choices 935, the directory list 936-946 and the new or edit directory form 947-952, the save bar 954, and on 955 the dialogs Use the parent's setting, Discard unsaved changes and Delete directory); Directory contents `c-dircont` (955-970, the same layout as Profile editing; dialogs on 970).
- **State and start:** the `start` option `dirsettings` (1093, 1201) and the page's state `ds`, created from `dsSeed()` (1202).
- **Side menu and routes:** the Directory settings entry in `navTree` (1106), its four pages in `routeOf` (1108), and the breadcrumb labels (2597).
- **Seed data:** the switches for Profile editing and Directory contents `dsItems` (1482); `dsK`, which keeps Directory contents' settings apart from Profile editing's (1483); `dsSeed` (1484): Sharing, each unit's and group's settings, Visibility per unit and the seven custom directories. The units, users and groups it uses are the console's: `seedUsers` (1111-1121), `ouSeed` (1122) and `groupSeed` (1146).
- **Helpers:** 1485-1496: where a unit's setting comes from (`dsUnitSrc`, `dsVisSrc`), the unsaved-changes guard `dsGuard` (1491), scrolling the directory list into view `dsReveal` (1494), the 900 ms save `dsCommit` (1495) and the group reorder `dsMove` (1496).
- **Bindings:** `dsRender` (1497-1702): labels and options (1498-1508); the overview rows (1509-1523); Sharing (1524-1537); the Applies to panel, units tree, group search and priority list with drag and keys, user search (1538-1568); the card, switches, user trace and save bar (1569-1611); the Use the parent's setting dialog (1612-1617); the Remove setting dialog with its per-member impact (1618-1624); Visibility and custom directories (1625-1679); the Delete directory dialog (1680-1682); actions `dsAct` (1683-1692); the bindings returned (1693-1701). They are merged into the page as `DSX` (2603-2604).

The prototype has no per-board starting states for Directory settings: the boards are snapshots of states reached by clicking.

## 1 Overview and Sharing

| Board | Files | What it shows |
|---|---|---|
| 01 Directory settings | `DirSettingsWeb` | "Choose what people in Northwind Studio can see about each other, and what they can change about themselves." Four rows, each with a scope tag and two summary values: Sharing (Whole organisation; Contact sharing Off; Outside apps can see Directory and basic profile), Profile editing (By unit or group; People can change Name pronunciation, birthday and work location; Set differently in Guests, 1 group), Visibility (By unit; Who people see Everyone in Northwind Studio; Set differently in Guests), Directory contents (By unit or group; Shown Groups and shared contacts; Set differently in Guests, 1 group). Footer: "A unit's setting applies to the units inside it too, unless one of them has its own. A security group's setting beats the unit." |
| 02 Sharing | `SharingWeb` | "These apply to everyone: they can't be set for one unit or group." Contact sharing switch (Off), "People see each other's contact details in Mail, Calendar and Contacts. Nothing is shared outside Northwind Studio."; Outside apps: Their basic profile only, or Directory and basic profile (chosen) |
| 03 Sharing · Unsaved changes | `SharingEditingWeb` | Contact sharing turned on, which reveals "Addresses people can see" (Every address; Aliases and other addresses; Main address only; Addresses on their own domain only) and "What the Contacts directory lists" (People only; Shared contacts only; People and shared contacts); the bar "2 unsaved changes", Discard, Save |

## 2 Profile editing

| Board | Files | What it shows |
|---|---|---|
| 04 Top level | `ProfileEditingWeb` | "What people can change on their own profile. Admins can always change everything." Northwind Studio, Top level, with ten switches in three groups: About them (Name, Name pronunciation, Profile photo, Gender, Pronouns), Personal (Birthday, Introduction, Other personal details), Work and discovery (Work location, Profile discovery) |
| 04b Applies to picker | `ProfileEditingPicker` (tablet, phone) | The Applies to bottom sheet open, with the tabs and the unit tree |
| 05 Unit gets its own setting | `ProfileEditingUnitDirty` | Lagos office, "Same as Northwind Studio", one switch changed; "1 unsaved change · Lagos office will get its own setting", Save for Lagos office |
| 06 Unit with its own setting | `ProfileEditingUnitOwn` | Lagos office "Different from Northwind Studio", with Use Northwind Studio's setting |
| 07 Use the parent's setting | `ProfileEditingInherit` | "Use Northwind Studio's setting for Lagos office? Lagos office will follow Northwind Studio again, and so will the units inside it. For people there, this changes:" Other personal details and Profile discovery, Can change → Can't change |
| 08 Search units | `ProfileEditingUnitSearch` | A unit search showing Design team with its path "Northwind Studio › Lagos office" |
| 09 Add a group | `ProfileEditingGroupAdd` | Group search: Everyone ("Not a security group. Make it one"), Design (Security, add), Finance (already added); Finance at priority 1 |
| 10 Groups in priority order | `ProfileEditingGroups` | Finance 1 and Support 2, both Set; Finance "Priority 1 of 2", "Members get this, whatever their unit says. If someone is in more than one group here, the higher one wins." with Remove setting |
| 11 Users, nothing picked | `ProfileEditingUserEmpty` | "Look someone up: Search for a user to see what they can change on their profile, and which unit or group decides it." |
| 12 One user and why | `ProfileEditingUser` | Kofi Mensah, View only, From Northwind Studio; "Why this applies": 1 Unit: Lagos office ("No setting of its own. It follows the unit above."), 2 Northwind Studio (Applies, "The nearest unit above them with a setting."); each switch shown as Can change or Can't change |
| 13 Discard unsaved changes | `ProfileEditingLeave` | "Discard unsaved changes? You changed some switches but didn't save them." Keep editing, Discard |

## 3 Visibility

| Board | Files | What it shows |
|---|---|---|
| 20 Top level | `VisibilityWeb` | "Who people in each unit can find in the directory, in Mail, Calendar and Contacts. Admins can always see everyone." The contact sharing warning with Turn it on; "Who they can find": No one; Everyone in Northwind Studio ("They can find everyone whose contact details are shared."); Only people in a custom directory ("They can find members of the groups you choose, and no one else.") |
| 20b Pick a unit | `VisibilityPicker` (tablet, phone) | The unit sheet, units only (no tabs) |
| 21 Unit with its own setting | `VisibilityGuests` | Guests, Different from Northwind Studio: "Guests start with their own setting: they can't find anyone until you choose otherwise." No one chosen |
| 22 Custom chosen, directory list opens | `VisibilityNeedDir` | Design team, custom chosen; the Directory list opens below it with a search and the seven directories, each with its groups ("Leadership · Finance, Lagos office"), and Create new directory |
| 23 Search directories | `VisibilityDirSearch` | The list filtered by a search, which matches a directory's name or its groups |
| 24 No match, create it | `VisibilityDirNoMatch` | "No directory matches “Design leads”." and Create “Design leads” |
| 25 New directory, missing name | `VisibilityNewDirError` | The in-place form "New directory": Name (0 / 30, "For example, Lagos leadership"), "Groups people can find" (search groups), the error "Give the directory a name.", Cancel, Create directory |
| 26 New directory, groups chosen | `VisibilityNewDirFilled` | The form filled in, with group chips |
| 27 Creating the directory | `VisibilityCreating` | "Creating…" with a spinner; Finance, Support and Design chosen |
| 28 Directory chosen, unsaved | `VisibilityDirChosen` | Client-facing teams (Support, Design) chosen, with Edit directory and Delete; "1 unsaved change · Design team will get its own setting", Save for Design team |
| 29 Saving | `VisibilitySaving` | The bar saving |
| 30 Saved, unit has its own setting | `VisibilityOwn` | Design team, Different from Lagos office, "Used by Design team" under the directory |
| 31 Use the parent's setting | `VisibilityInherit` | "Use Lagos office's setting for Design team?" Who they can find: Directory: Client-facing teams → Everyone in Northwind Studio |
| 32 Directory in use | `VisibilityDeleteBlocked` | "Can't delete Client-facing teams yet. Design team uses it. Choose another setting for it first, then delete it." Close |
| 33 Switching unit with unsaved change | `VisibilityLeave` | "Discard unsaved changes? You changed who people in Design team can find but didn't save it." |

From the note "Visibility · how it works": set per unit only; a unit follows its parent until changed. Choosing a custom directory opens the directory list right under that option and scrolls it into view. The list searches by name or group, scrolls when long and always ends with Create new directory. Creating happens in place (no dialog) and picks the new directory for the unit; Save still applies it. Under a chosen directory: Edit directory and Delete. A directory a unit still uses can't be deleted.

Rules in the prototype: the directory search shows only with more than 5 directories ("Search 7 directories"). With no directories at all, choosing custom opens the new-directory form straight away. A name is required, at most 30 characters, and unique (case ignored); at least one group is required. The errors are "Give the directory a name.", "Add at least one group." and "A directory with that name already exists." A new directory is chosen for the unit at once ("Design leads created and chosen. Save to apply it."). While custom is chosen with no directory, the save bar stays hidden and "Choose a directory, or create one, to save this setting." shows. Escape closes the list.

## 4 Directory contents

| Board | Files | What it shows |
|---|---|---|
| 40 Top level | `Contents` | "Whether groups and shared contacts show up when people search the directory in Mail, Calendar and Contacts." Northwind Studio: the note "Guests aren't covered by this. They have their own setting, and start with nothing shown." with Open Guests; two switches under "Shown in the directory": Groups ("Groups people can find in the directory, Mail and Calendar") and Shared contacts ("Outside contacts an admin added for everyone"), both on |
| 40b Pick a unit | `ContentsPicker` (tablet, phone) | The Applies to sheet |
| 41 Guests have their own setting | `ContentsGuests` | "What guests can find in the directory. Nothing you set for Northwind Studio reaches them." |
| 42 Users, nothing picked | `ContentsUserEmpty` | "Look someone up: Search for a user to see what shows up in their directory, and which unit or group decides it." |
| 43 One user and why | `ContentsUser` | Amara Okafor, From Finance: 1 Group: Finance (Applies, "Priority 1, their highest group with a setting. Groups come before units."), 2 Northwind Studio ("Has a setting, but a group wins."); Groups Shown, Shared contacts Hidden |
| 44 A group | `ContentsGroup` | Finance, Priority 1 of 1, "Members get this, whatever their unit says." |
| 45 Group, unsaved change | `ContentsGroupDirty` | One switch changed, "1 unsaved change" |
| 46 Group, saving | `ContentsGroupSaving` | "Saving…" |
| 47 Remove a group's setting | `ContentsUnset` | "Remove Finance's setting? Finance comes off the priority list. Its 1 member gets their unit's setting again, or the next group they're in. This changes: Shared contacts · 1 person, Hidden → Shown" |
| 48 Nested unit, unsaved change | `ContentsNestedDirty` | Design team (inside Lagos office), "1 unsaved change · Design team will get its own setting" |
| 49 Nested unit with its own setting | `ContentsNestedOwn` | Design team, Different from Lagos office |
| 50 Use the parent's setting | `ContentsInherit` | "Use Lagos office's setting for Design team?" Shared contacts Hidden → Shown |
| 51 Following its parent again | `ContentsInherited` | Design team back to "Same as Northwind Studio" |

From the note "Directory contents · how it works": two switches; set by unit or security group, and look up a user to see what applies and why; guests are separate and start with nothing shown; groups beat units, the highest group wins, then the nearest unit with its own setting. Remove setting (Google's Unset) asks first and shows what changes for the group's members and how many people. Use <parent>'s setting (Google's Inherit) shows the exact switches that change. Same save bar, saving state and unsaved-changes guard as the other pages.

## Odd things in the canvas and prototype

- **Directory contents' scope.** The web note "How Yahel decides…" says "Sharing and Directory contents are whole-organisation only", but the Directory contents boards, its own note and the prototype set it by unit and by security group.
- **The tablet note is headed "Clickable on a phone"**, the same text as the phone page's note, though it also covers tablets.
- **Board 21's file is `VisibilityGuests`**, but its title is "Unit with its own setting"; it shows Guests.
- **Seed data.** Contact sharing starts off, so every Visibility board carries the "Contact sharing is off" warning. Only Finance is a security group in the seed; boards 09 and onwards show Design as a security group too (made one with "Make it one" before the snapshot). The seeded custom directories use groups that are not security groups (Lagos office, Support, Design).
- **Changes that skip the save bar.** Reordering groups, "Make it one", "Turn it on" in the Visibility warning, Use the parent's setting, deleting a directory, and creating or editing a directory take effect at once. Saving Sharing has no "Saving…" state. Editing a directory that other units use gives no warning that it changes their setting too.
- **Adding a group adds it straight away**, as "Not set yet", before anything is saved; it stays in the list if the admin leaves without saving, and is ignored when working out a person's setting.
- **No guard when leaving the page.** The unsaved-changes question covers switching unit, group or tab, not going to another page or back to Directory settings. Sharing has no guard at all.
- **"Use Lagos office's setting"** on Design team (boards 31, 50) names the parent, though Lagos office itself follows Northwind Studio; the result is Northwind Studio's setting (board 51 reads "Same as Northwind Studio").
- **A disabled Save button that never shows.** The Visibility bar has a disabled Save for "Choose or create a directory to save", but the bar is hidden in that state; the inline message shows instead.
- **Profile editing and Directory contents share the panel state** (tab, unit, group, draft). Opening either from the overview resets it to the top level.
- **The overview's "Set differently in"** counts groups only when they have a saved setting, and lists units by name.
- **The prototype lives in another file.** This file has no `flow/` folder; its notes link to the main file's prototype. The main file's `Console.dc.html` is behind the Buildings and resources file's on that module (see `../README.md`).
