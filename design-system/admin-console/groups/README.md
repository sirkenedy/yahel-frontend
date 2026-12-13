# Admin console: Groups design index

The Groups module of the Admin console. It is its own design file ("Yahel Admin console: Groups") because the main file reached its board limit; the rest of the console is in `../README.md`. The file's folders and `project/canvas.json` are kept as they are.

Every board is drawn for web 1440 wide (`…Web`), tablet 768 wide (`…Tablet`) and phone 390 wide (`…Mobile`), each light (the plain name) and dark (`…Dark`). Board titles read `Groups / NN Screen / Web, light`. Canvas pages: 0 Clickable prototype, 1 Groups · web, 2 Groups · tablet, 3 Groups · phone, 4 Yahel Mail · member's view; each viewport page has three rows: the list and Create group, the group page, and Inspect groups. Page 4 is drawn for web and phone only, light and dark, with board titles `Groups / Mail, Screen / Web, light`.

**Email delivery is each member's own choice.** New members always start on every email; there is no delivery choice when adding members. A member changes it from a group message in Yahel Mail (page 4). An admin can still set it for someone from the Members list (board 29), for special cases like a shared inbox.

Each board is a static snapshot of the prototype; the prototype is the source of truth for behaviour.

## 0 Clickable prototype (`project/flow/`)

| Board | File | Opens at |
|---|---|---|
| Groups, light | `GroupsPrototype.dc.html` | Directory › Groups |
| Groups, dark | `GroupsPrototypeDark.dc.html` | Same, dark |
| Yahel Mail, light | `YahelMail.dc.html` | A group message in Yahel Mail, from a member's side: the "You get every email" button opens the delivery menu (a bottom sheet below 600 px), picking an option shows a toast with Undo, Escape closes the menu. A small prototype of its own (105 lines), not part of `Console.dc.html`; its `menu`, `pick` and `toast` props give page 4's boards |
| Yahel Mail, dark | `YahelMailDark.dc.html` | Same, dark |
| Whole console | `Console.dc.html` | Setup. The 2026-12-10 version (2442 lines), the same as the Buildings and resources file's copy. Since 2026-12-11 `../project/flow/Console.dc.html` is a newer version from the main file, with Directory settings but without the 2026-12-10 Buildings and resources changes (see `../README.md`); it holds every module's markup and logic |

Where Groups lives in `Console.dc.html` (2026-12-10 version, 2442 lines): styles for the list, create form, group page, add members, upload and Inspect (lines 235-366); page markup (800 list, 801 create, 802 created, 803 group page with the Members tab's mail icon and delivery tag, 804 Inspect); dialogs (rename, add members, member email delivery, upload a list, make it a security group, delete) all on line 888; access presets and matrix helpers `accessPreset`, `accessMatch`, `accessTypes` (1019-1024); seed groups and membership resolution, including membership through other groups (1025-1043); create form state and `createGroup` with its checks (1045-1065); the per-board starting states (1194-1224; member email delivery 1212); render values (1712-1824: list 1755, create 1760, group page 1766 with each member's `deliv`, `delivLabel` and `openDeliv` 1772, add members 1781, upload 1788, Inspect 1795) and the `GRP` bindings (2290-2387: create 2304, created 2320, group page 2327, dialogs 2342 with the email delivery dialog `gdvOpts` and `gdvSave` 2358, Inspect 2385). A member's setting is stored per group in `groupDeliv` on the seed user. The 2026-12-10 update changed only the Buildings and resources part of this prototype (the features picker for long lists, the rooms picker in Room settings, and search, filters, sort and pages on the Features tab); the Groups boards did not change.

## 1 List and create (`project/console/`)

| Board | Files | What it shows |
|---|---|---|
| 01 Groups | `GroupsWeb` | Header "5 groups · 1 security" with Inspect groups and Create group; an explainer ("One address for many people"); search; filter All, Security, With external members (with counts); table of group (name, address), members, access type, labels (Security tag, "2 external") |
| 28 Row actions | `GroupsActionsWeb` | A row's ⋯ menu: Add members, Edit access settings, Rename, Delete group |
| 02 Create group, details | `GroupCreateWeb` | Step 1 of 2 ("Two quick steps"): name, address (local part and verified domain), description, owners ("Add me"), labels (Mailing always on; Security optional); Next: access |
| 03 Create group, filling in | `GroupCreateFilledWeb` | The form filled in with two owners picked from a search |
| 04 Create group, problems to fix | `GroupCreateErrorsWeb` | "Give the group a name."; "support@… is already used by the Support group. Try another." |
| 05 Create group, Security label | `GroupCreateSecurityWeb` | What the Security label means; "You can't remove this label later." |
| 06-09 Access, Public / Team / Announcement only / Restricted | `GroupAccessPublicWeb`, `GroupAccessTeamWeb`, `GroupAccessAnnounceWeb`, `GroupAccessRestrictedWeb` | Step 2: access type presets fill a who-can-do-what grid (Contact the owners, See conversations, Post, See who's in it, Manage members × Owners, Managers, Members, Everyone here, Outside); who can join (ask, join, invited only); external members (allow, and let owners and managers add them); an "In plain words" summary |
| 10 Access, Custom after an edit | `GroupAccessCustomWeb` | Changing any cell turns the type into Custom |
| 11 Group created | `GroupCreatedWeb` | "Field marketers is ready" with what's next: add members, open the group, create another |
| 12 Groups, new group listed | `GroupsNewWeb` | The list with the new group tagged New |

## 2 The group page

| Board | Files | What it shows |
|---|---|---|
| 13 Group details | `GroupDetailsWeb` | Header with address and quick actions (Add members, Upload a list, Inspect); tabs Overview, Members, Access settings; cards About (Edit), Members (people in total, View all), Access, Admin roles ("Only security groups can hold admin roles", Make it a security group); Delete Support |
| 14 Group details, security group | `GroupSecurityWeb` | "This is a security group"; Assign an admin role |
| 15 Members tab | `GroupMembersWeb` | Search; rows with a role picker (Member, Manager, Owner); External tags; an outside address. Each row has a mail icon ("Email delivery for {name}"); anyone not on every email gets a tag beside their name (here Amara Okafor, "Daily summary") |
| 16 Access settings | `GroupAccessWeb` | The grid read-only with Edit settings |
| 17 Editing access settings | `GroupAccessEditWeb` | The grid editable; Save changes |
| 18 Rename | `GroupRenameWeb` | Name and description; "The address stays support@…" |
| 19 Add members | `GroupAddMembersWeb` | Search people (guests marked), picked chips, "Add them as" role; Add 2 members. No delivery choice any more: "They'll get every email sent to the group. Each person can switch to a daily summary or no email from Yahel Mail." |
| 20 Upload a list | `GroupBulkWeb` | CSV upload: template (blank or current members), member email required, role optional |
| 21 Upload a list, file checked | `GroupBulkCheckedWeb` | "3 ready to add · 2 will be skipped" with a reason per row (already a member, no one has this address, ready external) |
| 22 Make it a security group | `GroupMakeSecurityWeb` | Confirm dialog: what the label changes; "Add Security label" |
| 23 Security label, not possible yet | `GroupSecurityBlockedWeb` | Blocked while the group has external members |
| 24 Delete group | `GroupDeleteWeb` | Meant to show "Delete Support?" with what stops working. **The board shows the user delete dialog ("Delete Tunde Bakare?") instead**: the prototype's generic `del` starting state (line 1243) overrides `gdel`. The prototype itself shows the right dialog: "Delete {name}? You can't undo this." with "Mail sent to … will bounce, and anything shared with the group stops being shared with its members. Members keep their own accounts." and Delete group |

## 3 Inspect groups

| Board | Files | What it shows |
|---|---|---|
| 25 Inspect groups | `GroupsInspectWeb` | Three kinds of search: Is someone in a group?, Which groups is someone in?, Who's in a group? |
| 26 Inspect, choosing | `GroupsInspectPickingWeb` | Picking the person and group; direct only, or direct and through other groups |
| 27 Inspect, results | `GroupsInspectResultsWeb` | A yes with the path ("through Design"); a person's groups with How; a group's people with How |

## 4 Member email delivery

| Board | Files | What it shows |
|---|---|---|
| 29 Member email delivery | `GroupMemberDeliveryWeb` | The Members tab with the dialog "Email delivery for Amara", "How messages sent to Support reach them.": Every email ("Each message arrives in their inbox as it's sent."), Daily summary ("One email a day with everything sent to the group.", picked), No email ("They stay a member and keep access to what's shared with the group. Messages don't reach their inbox."); a note "Amara can change this any time from a group message in Yahel Mail. Set it here only for special cases, like a shared inbox."; Cancel, Save |

## 5 Yahel Mail · member's view (page 4, web and phone)

A group message in Yahel Mail: "Office closes at 3pm on Friday" from Kehinde Owoputi via Lagos office, read by Tunde Bakare. Under the subject a strip reads "Sent to Lagos office" with the group's address and a button showing how this person gets the group's emails. The side menu has a Groups section listing the groups. On phones the menu opens as a bottom sheet and the toast spans the screen.

| Board | Files | What it shows |
|---|---|---|
| 01 Group message, every email | `MailGroupLineWeb`, `MailGroupLineMobile` | The default: the button reads "You get every email" |
| 02 Choosing how emails arrive | `MailGroupMenuWeb`, `MailGroupMenuMobile` | The menu (a bottom sheet on phones) "Emails from Lagos office": Every email ("Each message lands in your inbox as it's sent."), Daily summary ("One email each evening with everything from the day."), No email ("Read messages under Groups when you want to."); "You stay a member whatever you pick. Every message is kept under Groups in the side menu." |
| 03 Switched to daily summary | `MailGroupDigestWeb`, `MailGroupDigestMobile` | The button reads "You get a daily summary"; a toast "You'll get one email a day from Lagos office." with Undo |
| 04 Email turned off | `MailGroupOffWeb`, `MailGroupOffMobile` | The button reads "Email is off" in the warning colour; the strip says "You're reading this because you opened the group. New messages won't reach your inbox." |
