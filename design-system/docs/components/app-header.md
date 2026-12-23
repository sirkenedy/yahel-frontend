# App header and account menu

Status: Specified

Built in `@yahel/ui` as `AppHeader` and `AccountMenu`. Styles: `accounts.css`, which every app loads. Decision: `../../docs/decisions.md` F-144.

## Purpose

The same header in every app (Yahel Account in the shell, Admin, and the accounts app's signed-in screens), so a person always knows where they are and finds their account in the same place.

## Anatomy

- **Left:** the app's side-menu button, where it has one; the Yahel mark with the app's name ("yahel account", "yahel admin"), a link to the app's home. Where the header runs out of room (a phone at a large text size), the app's name is cut short with an ellipsis rather than running under the avatar.
- **Middle:** what one app needs there and nothing that changes the header's look: the search (`HeaderSearch`, Admin's and Yahel Account's alike: a native ARIA combobox that lists the matching pages with what each says, arrows to move, Enter to open the highlighted page or, with none highlighted, the first, Escape to close and then clear; a highlight is let go when the list changes; hidden at 900 px and below, where the side menu's pages are a press away), the accounts app's "Hide my details" switch (kept at every width: it fits beside the mark and the avatar at 375 px, and a person sharing a phone's screen needs it as much as anyone).
- **Right:** Help (where the build names a help address; hidden at 400 px and below, where the mark needs the room), then the avatar.
- **Avatar:** `AccountFace`, the one face every app uses, here 36 px. A circle with the account's photo (a web address only) or its initials (the server's, else from the name, else the address's first letter), on one of four colours worked out from the account's address (`faceTone`), so the same account is the same colour in the header, the menu and the account list of every app, whatever kind of account it is. It opens the account menu.
- **Account menu:** the account in use (a circle with the photo or initials, name, address, and the kind of account under it, such as "Admin · Northwind Studio"), "Manage your account" and "Sign out" on one line, the other accounts in this browser, "Add another account", "Sign out of all accounts", and Privacy · Terms. No entry leads to Admin. The line under the name follows one rule in every app (F-105, `accountKindLabel`): "Admin · {organisation}" for an administrator, the organisation for a member, "Work account", "Personal account". Privacy and Terms come from the same two settings in every app, `VITE_PRIVACY_URL` and `VITE_TERMS_URL` (each app's `config.ts`), so a release that sets them shows them in every app's menu; a link left unset is left out.

## Behaviour

- Each app passes only its routes: where the mark leads, Help's address, and where the menu's actions go. The menu's contents are the same everywhere. The shell and Admin build them with `useAccountMenu` from `@yahel/auth`; the accounts app, which switches accounts in place, has its own actions behind the same `AccountMenu`.
- There is no light or dark switch for now: the theme follows the system.
- Focus follows `../foundations/accessibility.md` (Focus rings): opening the menu with the mouse leaves no ring on its first link; from the keyboard it shows one. The avatar draws no ring while the menu is open, in any app; it shows only the keyboard focus ring when focused from the keyboard (owner's decision).
- At 200% text the initials stay the size of the face and the mark may end in an ellipsis; both keep their full accessible names ("Account: <address>", "Yahel Account").

## Accessibility

- The header is the page's `banner`; the mark link is named for the app ("Yahel Account", "Yahel Admin").
- The avatar button is named "Account: <address>"; the menu is a dialog named "Accounts"; Escape closes it and returns focus to the avatar.
- Every target is at least 44 px.
