# App header and account menu

Status: Specified

Built in `@yahel/ui` as `AppHeader` and `AccountMenu`. Styles: `accounts.css`, which every app loads. Decision: `../../docs/decisions.md` F-144.

## Purpose

The same header in every app (Yahel Account in the shell, Admin, and the accounts app's signed-in screens), so a person always knows where they are and finds their account in the same place.

## Anatomy

- **Left:** the app's side-menu button, where it has one; the Yahel mark with the app's name ("yahel account", "yahel admin"), a link to the app's home.
- **Middle:** what one app needs there and nothing that changes the header's look: Admin's search, the accounts app's "hide my details" switch. Hidden at 900 px and below.
- **Right:** Help (where the build names a help address; hidden at 400 px and below, where the mark needs the room), then the avatar.
- **Avatar:** a 36 px circle with the person's photo or initials, for every kind of account. It opens the account menu.
- **Account menu:** the account in use (a circle with the photo or initials, name, address, and the kind of account under it, such as "Admin · Northwind Studio"), "Manage your account" and "Sign out" on one line, the other accounts in this browser, "Add another account", "Sign out of all accounts", and Privacy · Terms. No entry leads to Admin.

## Behaviour

- Each app passes only its routes: where the mark leads, Help's address, and where the menu's actions go. The menu's contents are the same everywhere. The shell and Admin build them with `useAccountMenu` from `@yahel/auth`; the accounts app, which switches accounts in place, has its own actions behind the same `AccountMenu`.
- There is no light or dark switch for now: the theme follows the system.
- Focus follows `../foundations/accessibility.md` (Focus rings): opening the menu with the mouse leaves no ring on its first link; from the keyboard it shows one.

## Accessibility

- The header is the page's `banner`; the mark link is named for the app ("Yahel Account", "Yahel Admin").
- The avatar button is named "Account: <address>"; the menu is a dialog named "Accounts"; Escape closes it and returns focus to the avatar.
- Every target is at least 44 px.
