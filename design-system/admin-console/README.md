# Admin console design index

The design for Yahel Admin, the app business administrators land in after sign-up. It is its own design file ("Yahel Admin console", version 1), pulled here as a collection of its own beside `../canvas/`, with the file's folders and `project/canvas.json` kept as they are. Every screen is drawn three times: web 1440 wide (`…Web`), tablet 768 wide (`…Tablet`) and phone 390 wide (`…Mobile`), each light (the plain name) and dark (`…Dark`). The menu-state boards (`HomeMenuCollapsed`, `HomeMenuFooterHidden`, `MenuAllOpen`) are web only; the menu drawer (`HomeMenuDrawer`) and the units sheet (`UsersUnitsOpen`) are tablet and phone only.

Board titles start with `Admin /`, then the section and the screen, so searching for "Admin / 2 Switch on mail" or "User details" finds the board. Each board is a static snapshot of the prototype in `project/flow/Console.dc.html`; the prototype is the source of truth for behaviour.

The main file reached its board limit, so five modules have design files of their own, each pulled beside this one with its folders kept. The main file's `Console.dc.html` holds the whole-console prototype; four of the module files carry a copy of it, and Directory settings has none (its notes link to the main file's prototype).

**The copies are no longer identical.** On 2026-12-11 the main file's `Console.dc.html` was pulled again (https://claude.ai/artifact/21LwGWDoiKJqaBwidA9QHh, version `1797009862-0057`): it adds Directory settings, but its Buildings and resources part is older than the copy in the Buildings and resources file. It lacks the 2026-12-07 and 2026-12-10 work: the 30-building example (`start="resourcesbig"`), the building picker and grouped lists, the building's address and map pin, uploading buildings, the features picker for long lists, the rooms picker in Room settings and the Features tab tools. The copies in `groups/`, `target-audiences/`, `units/` and `buildings/` were left at the 2026-12-10 version, which matches the Buildings and resources file (version `1796903824-ed8a`, unchanged). So `project/flow/Console.dc.html` is the prototype for Directory settings, and `buildings/project/flow/Console.dc.html` the one for Buildings and resources, until the design files are brought back in step.

| Module | Index | Source file |
|---|---|---|
| Groups: list, create (details and access), the group page, members and each member's email delivery, access settings, security label, Inspect groups; and Yahel Mail from a member's side, choosing how a group's emails arrive | [`groups/README.md`](groups/README.md) | "Yahel Admin console: Groups" |
| Target audiences: list, create, the audience page, members, where it's suggested, delete | [`target-audiences/README.md`](target-audiences/README.md) | "Yahel Admin console: Target audiences" |
| Organisational units: the unit tree, create, edit, move, delete, and moving people between units with a confirmation (from a unit, a person's page and the Users list) | [`units/README.md`](units/README.md) | "Yahel Admin console: Organisational units" |
| Buildings and resources: rooms and equipment people book in Calendar, buildings with their address, time zone and floors, features, room insights and room settings; uploading buildings; and how the page scales to an organisation with 30 buildings and 26 features | [`buildings/README.md`](buildings/README.md) | "Yahel Admin console: Buildings and resources" |
| Directory settings: Sharing (contact sharing, addresses, outside apps), Profile editing (what people can change on their profile, by unit or security group), Visibility (who each unit can find, including custom directories) and Directory contents (whether groups and shared contacts show), with the group priority list and a view-only lookup of why a setting applies to someone | [`directory-settings/README.md`](directory-settings/README.md) | "Yahel Admin console: Directory settings" |

**Changing a person's unit now asks for confirmation first.** The `UserUnit…` and `UsersMove…` boards below still draw the earlier immediate move ("Settings for Design team will apply to Kofi straight away."); the prototype and the Units file's boards 21 and 22 (`units/project/console/UserUnitConfirm…`, `UsersBulkMoveConfirm…`) are the current design.

To add a board: put the file in the folder for its area, add it to `project/canvas.json` with `"page"` set to that area and a title of the form `Admin / Section / Screen / Web, theme`.

Canvas pages: 0 Overview, 1 Clickable prototype, 2 Setup flow, 3 Console, 4 Setup flow · phone, 5 Console · phone, 6 Setup flow · tablet, 7 Console · tablet. Rows on the phone and tablet pages match the desktop pages.

Below 900 px the side menu is a drawer that slides over the page (its own header with the mark and "Close menu"); below 560 px dialogs open as bottom sheets and action buttons go full width. On tablets the Users table drops the 2-step column; on phones lists become stacked rows and the units panel opens as a sheet.

## 0 Overview

| Board | File | What it shows |
|---|---|---|
| Overview | `project/Main.dc.html` | Scope of version 1, the decisions taken (setup runs full screen, verify by host connection or record, bought domains set themselves up, list addresses before switching mail, SPF, DKIM and DMARC together with DMARC watch-only) and open questions. Notes on the canvas link the Groups, Target audiences and Units files |

## 1 Clickable prototype (`project/flow/`)

| Board | File | Opens at |
|---|---|---|
| Own domain, light | `Console.dc.html` | Setup, own domain. This file holds all the prototype's markup and logic |
| Own domain, dark | `ConsoleDark.dc.html` | Same, dark |
| Bought domain, light | `ConsoleBought.dc.html` | Setup for a domain bought with Yahel (sets itself up) |
| Console, light | `ConsoleHome.dc.html` | The console home |
| Phone | `ConsolePhone.dc.html` | Setup, own domain, at 390 wide |
| Directory settings | `ConsoleDirSettings.dc.html`, `ConsoleDirSettingsPhone.dc.html` | Directory settings, at 1440 and 390 wide |
| Guests | `ConsoleGuests.dc.html`, `ConsoleGuestsPhone.dc.html` | Guests (`start="guests"`), at 1440 and 390 wide: invite and download |

Where the logic lives in `Console.dc.html` (line ranges are from the 2026-12-10 version, 2442 lines, which is now the copy in the four module folders, for example `buildings/project/flow/Console.dc.html`; the 2026-12-11 version in this folder is laid out differently, and its Directory settings line ranges are in `directory-settings/README.md`): styles and colour variables (lines 12-642), including the unit tree (202-206), Groups (235-366), Target audiences (368-392), units, people in a unit and the move confirmation (394-452) and Buildings and resources (455-572); markup (644-930): one line per page (Guests 799, Groups 800-804, Target audiences 805-808, Units 809, Buildings and resources 810-812, Users 813, a person's page 842), every dialog on line 888 and every side panel on line 917; logic (932-2441): host list (940-944), side menu tree with each page's one-line description and its routes (945-948; Directory now lists Buildings and resources), seed users (950-960), unit tree `ouSeed`/`ouDesc` (961-962), seed audiences (965), `openPMove`, which every move of people goes through (966), seed resources, buildings and features `resSeed`/`bldSeed`/`featSeed` and `patchRes` (967-1016), Groups helpers and `createGroup` (1018-1065), admin roles, password check and generator (1066-1068), the per-board starting states (1077-1273: Buildings and resources 1100-1152, a person's unit confirmation 1153, the Users list bulk confirmation 1154, Units 1156-1179, Target audiences 1180-1193, Groups 1194-1224, a person's page 1225-1242), navigation `go`/`back` (1280-1285), DNS checks (1288-1312), add a person in setup (1317-1328), add-people rows and submit (1340-1363), custom fields (1364-1372), edit details and aliases (1373-1387), `renderVals` (1389-2440): the person's unit panel opens the confirmation (`saveUnit` 1430, rows and note 1654-1655), the Users list "Move to unit" menu opens it too (1606), Guests (1698-1711), Groups (1712-1824), Target audiences (1825-1884), units (1886-1948), people in a unit and the confirmation `PMX` (1949-1980), Buildings and resources helpers (1982-2094) and bindings `RX` (2095-2258), the units page `OUX` (2259-2289), Groups bindings `GRP` (2290-2387).

The 2026-12-11 update changed only this prototype and the overview note in `project/canvas.json`, which now links the Directory settings file (https://claude.ai/artifact/4pMQ83MfYn9NKRsmKd6bqV). No board in this file changed. The prototype gained Directory settings (Directory › Directory settings, or `start="dirsettings"`) and lost the newer Buildings and resources work described above. Its Directory settings part is indexed in `directory-settings/README.md`.

The 2026-12-13 update (version `1797125292-4bab`) changed only the Guests part of this prototype, added the four prototype entries above and a new section of boards, "03 Guests". Admins now invite guests themselves and download the guest list; the Guest invitations switch and its boards (`GuestsInvitesOff…`) are gone. In `Console.dc.html`: the Guests styles (`[data-gx…]`, after the Directory settings styles), the Guests page with its Invite guests and Download guests dialogs (markup lines 903-919), the address check `gxCheck` and the list of addresses typed so far `gxAdd` (1738-1762), the dialogs' bindings `gxRender` (1763-1822) and the list's bindings `GX` (2136-2146). The canvas note "Guests · how it works" sits beside the new section on the Console page. Nothing outside Guests changed, so the Buildings and resources caveat above still stands.

The second 2026-12-13 update (version `1797133081-6a69`) added row actions and ticked-row bulk actions to the Users and Guests lists (boards 29 to 34, web and phone), redrew the Guests list with row checkboxes and the ⋮ column, and gave every Users board the actions column. In `Console.dc.html`: the list styles (`[data-gxhead]`, `[data-gxrow]`, `[data-gxquick]`, `[data-gxmenu]`, lines 746-765), the Guests page with its Remove guests dialog (markup 924-944), one row's actions `gxRow` (1855-1883), the bulk bar for either list `gxBulk` (1884-1901) and the Guests table `gxGuestTable` (1902-1925). The canvas note is now "Guests and people lists · invite, download, row and bulk actions".

The 2026-12-14 update (version `1797208338-7ccc`) redrew the People added screen and the delete flow. It changed the six `AddPeopleDone…`, `UserDelete…` and `UserRemoveHandover…` boards each, added six `UserDeleted…` boards (08b, "Remove a user, what happens next"), and added a paragraph on both to the canvas note "Guests and people lists · invite, download, row and bulk actions". In `Console.dc.html` (3004 lines): the styles (`[data-ad…]` for People added and `[data-xd…]` for the delete dialog, lines 767-805), the People added markup (1107-1120), the delete or archive dialog (1209-1221), the temporary password stand-in `gxPw` (1993), People added logic `adRender` (1994-2033) and the dialog's steps `xdRender` (2034-2069). The person page's Remove action now opens this dialog for users (`openOffboard`, 2130); guests still get Remove guest. Nothing outside Users changed.

The 2026-12-10 update changed only this prototype in the main file, and only its Buildings and resources part: the features picker for long lists, the rooms picker in Room settings, and search, filters, sort and pages on the Features tab. No board in this file changed.

## 2 Setup flow (`project/setup/`)

Full screen, outside the console, with a three-step rail (Verify domain, Switch on mail, Protect mail) and "Exit setup".

| Section | Boards | What each shows |
|---|---|---|
| 1 Verify your domain | `SetupIntroWeb` | The three steps with times; Get started or Do this later |
| | `SetupHostWeb`, `SetupHostListWeb`, `SetupHostNotFoundWeb` | Domain host detected from DNS; choosing another from a searchable list (worldwide and African hosts, "Another host", "I'm not sure"); host not detected |
| | `SetupMethodWeb` | Connect to the host (hosts marked "Connects automatically") or add a record yourself |
| | `SetupConnectingWeb` | Waiting while the admin approves Yahel at the host |
| | `SetupRecordWeb`, `SetupRecordCnameWeb` | TXT record to copy, or a CNAME instead |
| | `SetupCheckingWeb`, `SetupNotFoundWeb` | Checking; record not found yet with causes, last-checked time, Check again |
| | `SetupVerifiedWeb` | Verified, next step offered |
| 2 Switch on mail | `MailPeopleWeb` | Who gets mail: the people and addresses that must exist before mail switches, seat note |
| | `MailAddPersonWeb`, `MailAddPersonErrorWeb` | Add a person dialog; username taken |
| | `MailRecordsWeb`, `MailCheckingWeb`, `MailReadyWeb` | Two MX records; checking (labelled "Mail setup"); mail is on |
| 3 Protect your mail | `ProtectRecordsWeb`, `ProtectCheckingWeb`, `ProtectDoneWeb` | SPF, DKIM and DMARC records; checking (labelled "Mail protection"); all set |
| 4 Domain bought with Yahel | `BoughtAutoWeb` | Every record added automatically, step by step |

## 3 Console (`project/console/`)

The console frame: top bar (menu toggle, "yahel admin" mark, search "Search people, settings and help", Help, account menu; the theme switch was removed in the 2026-11-29 update) and a collapsible side menu (workspace name, Home, Dashboard, Directory, Apps, Security, Data, Billing, Account; footer with Upgrade, Send feedback and legal links). Below 900 px the menu is a drawer with its own header and "Close menu".

| Section | Boards | What each shows |
|---|---|---|
| 01 Core views | `HomeWeb`, `HomePartialWeb`, `HomeCompleteWeb` | Home with setup to do, domain verified, setup complete: setup checklist (5 steps), Users, Domain, Billing and Security cards |
| | `UsersWeb` | Users: header with Download, More and Add people; a Units panel (tree with counts, "One unit" or "Several", Manage units); "Everyone in …" scope line; search; status segmented filter with counts (All, Active, Invited, Suspended); table with a select-all checkbox, name and address, unit, role, status, 2-step, last sign-in; footer count |
| | `UserDetailsWeb` | One user, with Overview, Security and Activity tabs (the Groups card picks a role per group: Member, Manager, Owner): header (name with edit, address with copy, status, role, unit chip that changes unit, last sign-in and added); quick actions (Reset password, Send email, Sign out everywhere, Suspend); cards for Addresses (Manage), Groups (Manage), Admin role (Change), Storage, Profile (Edit), Security, Deleted data (Restore); "Remove … from …" with Remove user |
| | `UserSecurityWeb` | Security tab: password (reset, ask for a new one at next sign-in), 2-step, backup codes, passkeys and security keys, recovery details, extra sign-in check, signed-in devices, connected apps |
| | `UserActivityWeb` | Activity tab: a failed sign-ins alert, recent activity with a filter, "Check for problems" and the audit log link |
| | `UserInvitedWeb`, `UserSuspendedWeb` | The same page for someone invited (banner "hasn't signed in yet", Resend sign-in details) and someone suspended (banner, Restore access; Restore replaces Suspend) |
| | `GuestsWeb` | Guests: the count and how many haven't accepted; Download and Invite guests; search by name or email; status filter with counts (All, Active, Invited, Suspended); table with guest (name and email), invited by and where, status, last signed in. The 2026-12-13 update replaced "How guests join" and the Guest invitations switch with this page |
| | `GuestInvitedWeb`, `GuestDetailsWeb` | A guest's page: invitation pending (banner, Cancel invitation, Resend invitation) and accepted ("Invited by … in a Chat space"); "Guests sign in with their own email"; Remove … as a guest |
| | `HomeAccountMenuWeb` | The account menu open |
| | `HomeMenuCollapsedWeb`, `MenuAllOpenWeb`, `HomeMenuFooterHiddenWeb` | Side menu collapsed, every section open, footer hidden |
| | `HomeMenuDrawerTablet`, `HomeMenuDrawerMobile` | The menu open as a drawer |
| | `PagePlaceholderWeb` | A menu page not designed yet |
| 02 Create and edit | `UsersAddWeb`, `AddPeopleFilledWeb`, `AddPeopleErrorsWeb`, `AddPeopleDoneWeb` | Add people page: rows of first name, last name, new address (username and a verified-domain picker), "Send sign-in details to"; a new row appears as you type; "Put them in" unit; count and "Add 3 people"; errors per row (bad email, missing first name, address taken with a suggestion). People added (2026-12-14): one card per person with name, unit and a "Not sent yet" or "Instructions sent" chip; the username and temporary password (hidden until the eye is pressed), each with a copy button; "Send sign-in instructions to" prefilled with the email from the form, with Send, and "Sent to … · just now" with Send again once sent. An address on the organisation's own domains is refused ("They can't open northwind.example mail until they sign in. Use an email they already have."). Copy all details, Print, the warning "Passwords are only shown on this page…", and Done, Add more people, "Send to 2 of 3" (or "Send to everyone") |
| | `UserDeleteWeb`, `UserRemoveHandoverWeb`, `UserDeletedWeb` | Delete or archive a user (2026-12-14), opened from a person's page or a row's ⋮. Step 1 (`UserDelete…`): two choices side by side, "Delete user" (can't sign in; mail, files and calendar deleted after 20 days; move their data first and restore them for 20 days) with Continue to delete, or "Archive user" with a "Costs less" chip (can't sign in; everything they own is kept; billed at the lower archived rate) with Archive user. Step 2 (`UserRemoveHandover…`): an optional "Move their data before deleting" switch that opens "Who gets their data" (search people, then the chosen person with Change) and "What to move" (Drive files, Calendar events, A copy of their mail); the "I understand … deleted for good after 20 days" box must be ticked before Delete … unlocks; Back. Step 3 (`UserDeleted…`, new board 08b): a "Deleting" chip, "… account is being deleted", What happens next (signed out everywhere; deleted for good after 20 days, restorable from Recently deleted; what is being moved and to whom, with an email when done, or "Nothing was moved"), Undo and Done. Guests keep the simpler Remove guest confirmation |
| | `UserEditWeb` | Side panel: first and last name, address (old one kept as an alias), phone, job title, department, personal email |
| | `UserAliasesWeb` | Side panel: add an alias on a verified domain, list with remove, "Up to 30" |
| | `UserGroupsWeb` | Side panel: search groups, tick the ones they belong to, "Save 4 groups" |
| | `UserUnitWeb` | Side panel: the unit tree with "Now", what changes, "Move to Design team". Superseded: "Move to …" now opens a confirmation (see `units/README.md`, board 21) |
| | `GuestEditWeb` | Side panel for a guest: name and profile details; the address can't be changed ("A guest signs in with their own email") |
| | `UserRoleWeb` | Side panel: No admin role, Help desk, User admin, Groups admin, Super admin |
| | `ResetPasswordWeb`, `ResetPasswordOwnWeb`, `ResetPasswordDoneWeb` | Reset password dialog: generate or set it, strength, "Ask them to change it", "Sign them out of every device"; the generated password with Copy and "Email it to them" |
| | `UserSuspendWeb` | Suspend dialog listing what happens (signed out, mail held, everything kept, still a paid seat) |
| | `UserBackupCodesWeb`, `UserRecoveryWeb` | Backup codes dialog (ten codes, copy, print, get new ones); recovery details panel (email and phone) |
| | `RestoreDataWeb` | Restore deleted data: Mail and Files, a date range (last day, week, 25 days, dates) |
| 03 Guests | `GuestsInviteWeb` | Invite guests dialog: email addresses as chips (Enter after each, or paste a list), an optional note (300 characters), what happens next, Send invitation |
| | `GuestsInviteProblemsWeb` | Addresses that can't be invited, each with why and Remove (Remove them all): one of your domains (Add as a user), Yahel's own domains, a domain another Yahel organisation manages, already invited (Open), not a complete address. Send stays off until every address can be invited |
| | `GuestsInviteReadyWeb`, `GuestsInviteSendingWeb` | Every address can be invited ("Send 2 invitations"); sending |
| | `GuestsAfterInviteWeb` | The list with the new guests as Invited ("Hasn't accepted"), and the message "2 invitations sent. They'll show as Invited until they accept." |
| | `GuestsDownloadWeb`, `GuestsDownloadNoneWeb` | Download guests dialog: status (with counts) and how many guests you'll get, the details included, format (Yahel Sheets, CSV, JSON), "Passwords and sign-in codes are never included"; a status with no guests turns Download off |
| | `UsersRowMenuWeb`, `GuestsRowMenuWeb` | Row actions on the Users and Guests lists, as on Groups: hovering a row shows quick icons (Reset password, or Resend invitation for someone invited; Send email), and ⋮ opens every action (Add to groups, Change unit for users only, Sign out everywhere, Suspend or Restore access, Remove user / Remove guest / Cancel invitation). On touch screens only ⋮ shows, and its menu opens as a sheet |
| | `UsersBulkGroupWeb`, `GuestsSelectedWeb`, `GuestsBulkGroupWeb` | Ticked rows bring the dark bar. Users: Move to unit, Add to group (a menu of groups), Send email, Reset passwords, Suspend, Delete. Guests: Add to group, Send email, Resend invitations (when any ticked guest is invited), Suspend, Remove |
| | `GuestsRemoveWeb` | Remove guests confirmation: "They lose access to everything shared with them in Northwind Studio, straight away. Their own email account isn't affected, and you can invite them again later." |
| 04 Search and filters | `UsersNoMatchWeb` | No one matches the search, Show everyone |
| | `UsersUnitWeb`, `UsersMultiWeb` | One unit picked ("People in Lagos office and its units" chip); several units picked (chips per unit) |
| | `UsersSelectedWeb`, `UsersMoveWeb` | People selected: bulk bar (Move to unit, Reset passwords, Suspend, Delete, Clear selection); the Move to unit menu. Picking a unit now opens a confirmation (see `units/README.md`, board 22) |
| | `UsersMoreWeb` | The More menu: Custom profile fields, Let people edit their profile, Bring in personal accounts, Recently deleted |
| | `UsersUnitsOpenTablet`, `UsersUnitsOpenMobile` | The units panel open as a sheet |
| 05 Settings | `DomainsWeb` | Primary domain with ownership, mail and protection status |
| | `BillingWeb`, `SecurityWeb`, `AppsWeb` | "Coming in a later version" pages listing what is planned |
| | `UsersDownloadWeb` | Download people dialog: who (everyone shown, or the selection), which details (on screen, or every profile field), format (Yahel Sheets, CSV, JSON) |
| | `CustomFieldsWeb`, `CustomFieldAddWeb` | Custom profile fields page (your groups of fields, built-in Contact, Other addresses and Work); add fields dialog with rows of name, type, who can see it, one or several values |
| | `ProfileEditingWeb` | Let people edit their profile: switches for name, photo, phone numbers, address, job title and department |
| | `RecentlyDeletedWeb` | Recently deleted accounts with days left and Restore |

Section 06 (Empty, loading and error states) has no boards in version 1; section 03 is now Guests (2026-12-13). The 2026-12-05 update added the Guests boards above; the other boards changed only in their seed data (a second guest, so counts such as "5 people and 2 guests" moved by one, and later trial dates) and the shared stylesheet.
