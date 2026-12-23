# Roadmap

What exists and what is next. Tick items when they merge; never delete or reorder them. Each unticked item becomes a spec issue, then task issues, when a maintainer approves it.

## Done

- [x] Monorepo, task runner, strict TypeScript, lint with accessibility and architecture rules
- [x] Design tokens package (four themes, contrast enforced) and component CSS layer
- [x] `@yahel/ui`: Button, TextField, Card, Banner, Avatar
- [x] `@yahel/api-client`: typed client generated from the backend description; error and envelope handling; token refresh
- [x] `@yahel/auth`: sign-in, session restore, sign-out
- [x] Shell app: sign-in, home, account (read-only), sign-out
- [x] Show and hide password on the sign-in form (`PasswordField` in `@yahel/ui`)
- [x] Browser tests on desktop and mobile with accessibility scans in four themes
- [x] CI, security scanning, protected paths, agent definitions, skills and workflows

## Next: foundation (in this order)

- [ ] Two-step sign-in (`POST /v1/auth/mfa/challenge`): code entry, backup code, trust this device
- [x] Account creation: personal (`/v1/auth/register`) and email verification (in the accounts app)
- [x] Forgot and reset password (in the accounts app)
- [ ] Translation and locale formatting; pseudo-locale and Arabic test runs
- [ ] UI components from specs, in the order features need them: dialog, toast, menu, list, toggle, checkbox, tabs, skeleton, empty state
- [ ] Account: edit profile, change password, sessions and devices, recovery options, two-step set-up
- [x] Account switcher: several accounts per browser, the chooser and the account menu, addresses carrying the slot (`/u/<slot>/`) (`decisions.md` F-89 to F-92)
- [ ] Personal versus organisation context
- [ ] App launcher and the shared top bar
- [ ] Error reporting and a top-level error boundary
- [ ] Staging smoke test against the real backend as a required check
- [ ] Component workshop (Storybook or equivalent) with visual regression

## Accounts app (`apps/accounts`, the Daylight designs)

- [x] Slice 1: the app, the Daylight tokens and flow components, sign in (email, password, passkey, second-step code from an app, a text or a backup code, account chooser, signed in), recovery (destination, code, new password) and account help
- [x] Slice 2: personal account creation (15 screens): type, name, date of birth, a new Yahel address or an existing email, password, passkey, ways back in, review, creating, the emailed and texted codes, ready, trusted contact
- [x] Slice 3: business workspace creation (13 screens): the business, the person, a domain owned or bought, the administrator’s sign-in, the plan, checkout and the bank’s code (both over stand-ins), creating, ready. Without stand-ins: a domain already owned, then the workspace
- [x] Slice 4: an administrator's first sign-in (6 screens): the password (with the emailed code when the address is still to be confirmed), a phone and its texted code, the welcome, and the passkey Admin requires. Since reshaped: the phone check before any session, no sign-in or emailed code of its own, and a passkey recommended with "Not now" (`decisions.md` F-96 to F-98). First built as F-80 to F-85; it is now reached wherever workspace sign-up is offered or sign-in holds a phone challenge, and the passkey is offered only where something saves one
- [x] Hand the shell's sign-in over to the accounts app (`VITE_ACCOUNTS_URL`, `decisions.md` F-93)
- [x] Yahel Account, Linked apps (OAuth 2b-3, boards 38 to 43 and 45 of the "Yahel Account" canvas), in the shell, whose home `/u/<slot>/` it is (`decisions.md` F-141): the frame, the list by Sign in with Yahel and by access to data with search and a product filter, an app's page, and taking away sign-in, data access or both. Not built: board 44 (the prompts setting, no backend), "Report this app" and "Linked accounts" (no backend), Home and Personal info
- [x] Yahel Account, Security and sign-in, part 3a (boards 19 and 22 to 36, `decisions.md` F-147): the overview, change password, 2-Step Verification with an authenticator app and backup codes, passkeys, the recovery email and phone with their 7-day wait, devices with "Was this you?" and signing out, and one "Confirm it's you" for every change that needs it. Not built: the recommendations and security checkup, recent activity and "Find a lost phone" (3b, 3c), the Yahel prompt and text message as second steps (no backend), the device's browser ("Signed in with", not in `GET /auth/devices`)
- [x] Yahel Account, Security and sign-in, the updated design (`decisions.md` F-148, F-149): "Confirm it's you" in the accounts app for every sensitive change, the "Simplify your sign-in" passkey offer, the sign-in second step with a passkey and a texted code; in the shell the overview (recommendations, recent activity, devices by kind, Find, linked apps), password with "Where you'll stay signed in", the 2-Step hub, authenticator, backup codes (shown once), Yahel prompt (no phones yet), passkeys (create here, on another device or a key, try, rename, remove), 2-Step phones and the recovery phone saved after a confirm, the recovery email with its emailed code, devices and a device's page, Find your phone, security events and the activity list, the security checkup, and the header search. Not built: ringing, locating or locking a phone (no backend; Find says so), the Yahel prompt itself (no phone app), voice calls (owner)
- [ ] "Trust this device" on the second step, "Keep me signed in", the language menu (decisions O-10). The account menu is done (F-91)

## Then: organisations

- [ ] Business sign-up and upgrade to business
- [x] Domain verification flow: Admin's Domains (status, the record, Verify, make primary, add, remove; F-110)
- [ ] Members: invite, bulk invite, suspend, reactivate, remove
- [ ] Accept invite and set password
- [ ] Notifications inbox and preferences

## Products (each needs its backend first)

- [ ] Mail
- [ ] Chat
- [ ] Drive
- [ ] Calendar
- [ ] Docs, Sheets, Slides (engine evaluation before any build)
- [ ] Meet
- [ ] Maps
- [ ] Admin console. Started (F-110), now in the designed console (F-115 to F-119): the frame and full menu, Home, Domain setup (manual verification), Users and a person's page with role, suspend, delete and invitations, Domains, and since the design update (F-120): the menu drawer and bottom sheets on small screens, units with one or several picked, selection and bulk move, suspend and delete, Download (CSV, JSON), the More menu, Add people and Custom profile fields as designed (adding disabled), a person's page with banners, quick actions, cards and side panels (unit, role, profile) and the remove flow, and Billing, Security and Apps as later pages. Next: browser tests and a bundle budget (maintainer: `playwright.config.ts`, `scripts/check-bundle-budget.mjs`), and the backend gaps below. A person's page now resets passwords, signs people out, edits names, addresses, aliases and the profile, and runs the Security tab on the person's security endpoints: password age, backup codes, passkeys with Remove, recovery details with their panel, and signed-in devices (F-128, F-130).

## Needs the backend team

- [ ] Refresh token as an `HttpOnly` cookie
- [ ] Response bodies declared in the OpenAPI description
- [x] A pending TXT domain's record that can be shown again: the list now carries `verificationToken` on pending and re-verification rows, and Admin shows it (backend #62, `decisions.md` F-111)
- [x] Countries from the backend: `GET /v1/countries/public` (with flag, dialling code, currency and time zones) and its states, for every country picker, the phone country and the state field; a phone is sent as typed with its `countryCode` (backend #64, `decisions.md` F-113)
- [ ] A dispatch to this repository when the API changes, so the contract watcher runs immediately
- [ ] `POST /v1/auth/register-business` and the workspace design brought into line (`decisions.md` O-16): the short name, an idempotency key, the display name, and the address checked before the domain remain. Done: `contactEmail` with the address taken as verified and a phone check before any session (F-96, F-97, F-99), no date of birth (F-100), and a domain check before creating (F-101). Business sign-up stays off in release builds unless `VITE_BUSINESS_SIGN_UP=on` (F-78) until O-16 (8) is met
- [ ] Registration that cannot be used to take over an address: a new registration replaces a pending one, or each emailed code is bound to the registration that issued it; unconfirmed identities expire; the answer does not depend on whether the address has an account, including for domains outside the public-provider list (`decisions.md` O-12, F-50)

### Stand-ins waiting for an endpoint

Each is in `packages/api-client/src/standins/`, behind an interface in `capabilities.ts`. When the endpoint exists: add the client method, select it in `createAccountCapabilities`, extend `e2e/support/api.ts`, delete the stand-in.

- [x] Passkey sign-in: now real, `POST /v1/auth/passkey/authenticate/begin` and `/finish` (simplewebauthn JSON; the challenge token goes from begin to finish; a phone check can come before the session, as after a password). The stand-in is removed (`decisions.md` F-107)
- [x] Second-step code by text: now real, `POST /v1/auth/mfa/challenge/sms/send` for an open challenge, then `POST /v1/auth/mfa/challenge` with `method: 'sms'`; offered only when the sign-in names `sms` among its second steps. The stand-in is removed (`decisions.md` F-149)
- [x] Accounts known on this device: now real, `GET /v1/auth/accounts` and `DELETE /v1/auth/accounts/{handle}`, scoped to the browser's own cookie (the stand-in is removed, F-91)
- [ ] Recovery destinations and a texted reset code (`recovery-by-phone.ts`): `POST /v1/auth/recovery/options` returning masked destinations, identical for unknown addresses, and a `channel` on `POST /v1/auth/forgot-password`
- [ ] Help finding an account (`help-desk.ts`): `POST /v1/auth/account-help`
- [x] Address availability: now real, `POST /v1/auth/address-availability` (the name in the body; the stand-in is removed)
- [x] Passkey creation: now real for a signed-in account, `POST /v1/auth/passkey/register/begin` and `/finish` (session). There is no session-less creation: personal sign-up offers the passkey once the account exists (`decisions.md` F-107, F-108). The stand-in is removed
- [x] Trusted contact: now real, `PATCH /v1/me/recovery/trusted-contact` (the stand-in is removed)
- [ ] The two review choices (`preferences.ts`): `PATCH /v1/me/preferences`, or fields on `RegisterDto`
- [x] To add with slice 3: domain search and purchase, plans, checkout and the card code (the three below)
- [x] Whether a domain can be claimed: now real, `POST /v1/tenants/domain-claims/check` (the domain in the body; the stand-in is removed, `decisions.md` F-101)
- [ ] Domains to buy (`domain-market.ts`): `GET /v1/domains/search?q=`, with yearly prices; the purchase and the registrant’s details go with the workspace order
- [ ] Plans, prices, promo codes, quotes and checkout (`workspace-billing.ts`): `GET /v1/billing/plans?country=`, `POST /v1/billing/promo-codes/check`, `POST /v1/billing/quotes`, and a checkout session with a payment provider. **This stand-in is not a payment implementation, and the two screens built on it (checkout, the bank’s code) are the design only**
- [x] Admin access: now real, from `GET /v1/auth/contexts` (the current tenant context: its name and the member's role) and `GET /v1/auth/passkey/list` (whether there is a passkey). `passkeyRequired` is false until the server enforces the passkey rule (`decisions.md` F-86, F-106). The stand-in is removed
- [ ] Admin: names and addresses in `GET /v1/admin/members` (or an admin lookup of identities), and each person's 2-step and passkey state (F-119). The API now has the name and address (`person`) and the live 2-step state (`twoStep`) on each member, in the client since the Users and Home step 0; the per-person passkey list is still missing
- [x] Admin: create a managed account (name@domain with sign-in details sent to another address) for "Add a person" (F-119): now in the API, `POST /v1/admin/members` and `POST /v1/admin/members/address-availability`, with client methods; the screen is built (F-129)
- [x] Admin: refuse an admin suspending, removing or demoting themselves, and the last administrator (only the owner is refused today) (F-117): the backend now refuses the owner, yourself and the last administrator, one by one in the bulk actions too
- [ ] Admin: transfer a person's mail and files before removal, and restore within a period (F-117). Restoring within 20 days is built (F-136); the transfer is still to come, shown as "Coming soon"
- [ ] Admin: domain host detection and connection, switching a TXT verification to CNAME, MX setup and SPF/DKIM/DMARC records and checks (F-118)
- [x] Admin: reset a person's password; billing, plan and trial data for Home and Billing: now in the API (`POST …/members/{memberId}/password-reset` and its email, `GET /v1/admin/dashboard`, `billing` on `GET /v1/admin/tenants/me`), with client methods; the screens come with the Home and person-page slices
- [ ] Admin: each person's 2-step state in the member list, for the designed 2-step column (F-121); seed the root and Guests units for workspaces created before backend 5c44a61 (F-121). The 2-step state and its filter (`isTwoStepEnrolled`) are now in the API and the client, and the Users list shows the 2-step column; the unit seeding is still open
- [x] Admin: bulk endpoints for moving, suspending and deleting several people (F-120): in the API (`bulk-move`, `bulk-suspend`, `bulk-reactivate`, `bulk-remove`, with per-person failures), and the Users list uses them, naming each refused person with why
- [ ] Admin: sign a person out everywhere; a person's aliases (add, remove); which groups a person is in and changing them; a person's phone and personal email; changing a person's name and address (F-120). Now in the API, with client methods: sign-out, aliases, the profile's phone and home email, the name, and the sign-in address (`primary-address`). A person's groups: the person page's Groups card reads them (`GET …/members/{memberId}/groups`), and its panel saves the whole set of direct groups (`setGroups`, `PUT …/members/{memberId}/groups`, backend PR #138, not yet in the committed API description); a group may be left with no owners (backend PR #139), so the panel no longer refuses the last owner; changing someone's role in a group from the card is still to come
- [ ] Admin: narrower admin roles (Help desk, User admin, Groups admin) beside Super admin (F-120)
- [ ] Admin: custom profile fields and which profile details people may edit themselves (F-120)
- [ ] Admin: restore a removed account, and restore a person's deleted mail and files; storage use per person; "every profile field" in Download (F-120). Restoring a removed account is built (Recently deleted and Undo, F-136); the rest is still to come
- [ ] The maintenance window (`service-status.ts`): `GET /v1/status`, answered while the API is down, with the window in progress; or `Retry-After` on the 503

### Placeholders the business must confirm

Everything below is copied from the design boards into the stand-ins (`workspace-billing.ts`, `domain-market.ts`) so the screens can be seen. None of it is a decision.

- [ ] The plan’s name, "Yahel Business", and its six listed features
- [ ] ₦5,000 a person a month; ₦4,200 a person a month when paid by the year ("Save 16%")
- [ ] A 14-day free trial for teams of up to 10; larger teams billed from the first day
- [ ] 7.5% VAT, not included in any price shown
- [ ] The promo code LAUNCH: 20% off for 3 months
- [ ] Domain prices a year: .com ₦18,500, .ng ₦9,000, .africa ₦22,000
- [ ] "Over 300 people? Talk to us about Enterprise" (the link goes to the help address)
- [x] The currency for each country: now the backend's, from `GET /v1/countries/public` (F-113); prices still exist in naira only

### Signals the feedback states need

The designs' map of answers to messages (`design-system/canvas/project/accounts/states/FeedbackCodeMap.dc.html`) depends on things the backend does not send today. Until each exists the app shows the nearest honest state (`decisions.md` F-57 to F-59).

- [ ] **`Retry-After` readable by browsers.** The rate limiter sends it, but CORS does not expose it (`exposedHeaders`), so the locked screen cannot say "You can try again at 14:32" and a 429 elsewhere cannot count down. The limiter's 429 should also carry `TOO_MANY_REQUESTS` (it arrives as `BAD_REQUEST`; the app goes by the status)
- [ ] **A code for a suspended account**, `ACCOUNT_SUSPENDED`, answered only after the password has matched. Today it is 403 `FORBIDDEN`, the same as an inactive membership, so the screen cannot say which
- [ ] **`TENANT_SUSPENDED` at login**, with the organisation's name (`meta.organisationName`). The code exists but login never raises it
- [ ] **Tries left on a code** (`meta.attemptsLeft` on `MFA_INVALID` and on a wrong emailed, texted or reset code), and whether a reset code was wrong or has expired
- [ ] **A pause after repeated wrong passwords**, if one is wanted: its length and how many tries are left, answered identically for an address with no account
- [ ] **Field codes in `VALIDATION_ERROR`** (`meta.fields: { field, code }[]`), so a refused registration can be told beside the right field
- [ ] **The single sign-on address** on `SSO_REQUIRED` (`meta.ssoUrl`, `meta.provider`)
- [ ] **A confirm-email path for sign-in**: built against today’s endpoints (`decisions.md` F-68). Better from the backend: `POST /v1/auth/verify-email` returning tokens when it is called with a proof of the password (a short-lived ticket on the `EMAIL_NOT_VERIFIED` answer), so the app need not hold the password while the code is fetched
- [x] **A way to complete `FIRST_LOGIN_PASSWORD_CHANGE_REQUIRED`**: the refusal carries `meta.passwordChangeToken` and `POST /v1/auth/password-change-required` signs in with the new password (F-131). Resetting is now only the fallback when no token comes
- [ ] **A maintenance window** (see the stand-in above), and 503 rather than a dropped connection while the API is down, so "getting an upgrade" can be told from "not answering"
- [ ] **Error reporting** (already under Foundation): the error screen's reference is only shown when the failure carries a request id

### What each real endpoint must do

These are requirements on the backend, written down so the stand-ins are not mistaken for the contract. The same notes head each stand-in file.

- **Recovery destinations** (`POST /v1/auth/recovery/options`): for an address with no account, answer with a decoy of the same shape (the same number and kinds of destination, plausibly masked, stable for that address) and in the same time as for a real one. Otherwise the endpoint tells anyone whether an address has an account, and part of its phone number. Rate limit by address and by caller.
- **Passkey sign-in** (`/v1/auth/passkey/authenticate/begin` and `/finish`, real): the server uses its own relying-party id and checks the origin itself (`WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGINS`). `allowCredentials` must not differ between an address with passkeys, one without, and one with no account: return an empty list for everyone. Challenges are single use and short lived. `verify` issues the session the way `/auth/login` does: a slot in this browser and its refresh cookie.
- **Address availability** (`POST /v1/auth/address-availability`): it is a way to list who has an account. Answer only `available` true or false, with no reason; take the same time either way; rate limit by caller and by device strictly enough that walking a list of names is impractical; take the name in the body, never the address; offer only alternatives the server has itself checked. It is advice: `POST /v1/auth/register` remains the one place a name is claimed.
- **Passkey creation for someone signed in** (`POST /v1/auth/passkey/register/begin`, session, real): it answers with the account’s own stable user handle, lists the account’s existing passkeys in `excludeCredentials` (the app passes them to the device, so one device does not hold two), and binds the challenge to the session, so `verify` accepts it only from that session. For an administrator, the rules under “Admins must use a passkey” decide whether registering is allowed at all.
- **Trusted contact** (`POST /v1/me/recovery/contact`): answer the same way whether or not the invited address has an account, refuse the person’s own addresses, ask the contact’s consent by email before they count, and rate limit.
- **Review choices** (`PATCH /v1/me/preferences`): record each choice with when it was made; a missing choice is "no".
- **Register and email confirmation** (`POST /v1/auth/register`, `/auth/verify-email`, `/auth/verify-email/resend`), existing endpoints: today anyone can register someone else’s address with their own password and wait for the owner’s code to switch the account on. A new registration must replace a pending one, or a code must only confirm the registration that issued it; pending registrations must expire; and the answer to register must not depend on whether the address has an account. Until then the personal flow confirms only registrations it made itself or whose password it holds (`decisions.md` F-50). See also O-11 and O-12.
- **Workspace checkout** (`workspace-billing.ts`): card number, expiry, security code and the bank’s one-time code must never reach this app’s JavaScript or Yahel’s servers. The card form must be the payment provider’s hosted fields or a redirect, and the bank’s challenge the provider’s own page; `pay` and `confirm` then leave the interface. Prices and what is due are computed by the server from the order and never trusted from the client. The payment is authorised first and money is taken only once the workspace exists; creating the workspace and capturing the payment are one server-side operation keyed by the checkout session, so a retry or a lost answer can neither make a second workspace nor charge twice; an authorisation whose workspace was refused is released by the server; and the outcome is read from the server (the provider’s webhook, then a status endpoint), never inferred in the browser.
- **Domains to buy** (`GET /v1/domains/search`): list only names just checked with the registrar, priced by the server; hold nothing for the asker; register and charge only with the workspace order, with privacy protection on for the registrant’s details.
- **Register a business** (`POST /v1/auth/register-business`), an existing endpoint: see `decisions.md` O-16. `contactEmail` and the phone check before a session exist (F-96, F-97); the app still offers the flow in a release only when `VITE_BUSINESS_SIGN_UP=on` (F-78), until claims are proven (below). It still needs an idempotency key (or an answer to a repeated registration that names its tenant): today a lost answer is recovered only by trying the password, which cannot tell a workspace from an unconfirmed personal sign-up (F-72).
- **Claims made through register-business** (`decisions.md` O-16 (8)): today any `username@domain` and any domain are accepted and the domain is held as pending. Needed before release builds offer workspace sign-up by default: proof of the domain, or at least of a contact mailbox, before a claim blocks anyone else (`DOMAIN_CONFLICT`); rate limiting by caller; and no sign-in lockout (`DOMAIN_NOT_VERIFIED`, login “Case B”) for existing users of a domain whose claim is unverified.
- **Admins must use a passkey** (`decisions.md` F-81, F-106): the interface only guides. Each of these is needed, or a stolen password still reaches Admin (sign in with it, register the thief’s own passkey, then sign in with that):
  1. Refuse every Admin endpoint, and any token scoped to Admin, to a workspace administrator with no passkey, except signing out and registering a passkey under (2) and (3); once one exists, require a user-verified passkey sign-in for Admin; and record when the requirement was met.
  2. Once the administrator has a passkey, allow another to be registered only within minutes of a user-verified passkey sign-in, never on a password-only session. The password is not a way into Admin: recovery without a passkey (a lost device) goes through a slower path that emails the account, and the workspace’s other administrators where there are any, and does not grant Admin at once.
  3. Before the first passkey, allow registration only within minutes of a second factor the server verified itself **and that was bound to the account before the current session**. A phone set or confirmed on a password-only session does not count (a thief with the password can add their own number), nor does an emailed code to a mailbox the same password opens (a Yahel-hosted address). What counts: a phone confirmed in an earlier session and unchanged for a cooling-off period, where changing or adding an administrator’s phone needs a passkey or the current phone’s code, emails the account and restarts the period; or an emailed code to an address the same password cannot open (the first confirmation of a new workspace’s address, or an external recovery address). An administrator with neither goes through rule 2’s slower, notified path. The order of the app’s steps is not that check. A refusal needs a code of its own, so the app can ask for the texted code again rather than say the passkey could not be saved (O-18).
  4. Refuse an attestation whose authenticator data lacks the user-verified (UV) flag.
  5. Email the account every time a passkey is added.
  6. Issue a signed-in administrator’s registration challenge from the session endpoint (above): the account’s own user handle, `excludeCredentials`, and the challenge bound to the session.

  Until then nothing stops an administrator without a passkey from opening Admin's address directly, and the app keeps `passkeyRequired: false` (below).
- **Admin access** (`GET /v1/auth/contexts` and `GET /v1/auth/passkey/list`, real): the current context comes from the session's token, never from the request. `passkeyRequired` must become the server’s own statement that every rule under “Admins must use a passkey” is enforced for this workspace; until there is one the app assumes `false`.
- **Still missing** (stand-ins remain): recovery by phone, account help, the sign-up choices, the maintenance window, domains to buy, and plans, prices and checkout.
- **Second-step code by text** and **account help**: rate limit by challenge or by caller, and answer the same way whether or not anything was sent.

## Admin: Groups

- [x] Placeholder pages and menu entry: `/u/<slot>/groups`, `/groups/create`, `/groups/inspect`, `/groups/<id>` (`decisions.md` F-132)
- [x] The list: search, All / Security / With external members with counts, members, access and labels, row actions (add, manage, access, rename, delete)
- [x] Create a group in two steps (details with owners and labels, then access: preset, grid, who can join, external members, in plain words) and what's next
- [x] A group's page: Overview (About, Members, Access, Admin roles, Delete), Access settings (view and edit), rename, the Security label with its blocked state, delete
- [x] Members tab: search, filters with counts, role change, email delivery dialog and tag, remove; Add members; Upload a list with the dry-run preview
- [x] Inspect groups: is someone in a group, which groups is someone in, who's in a group, directly or through other groups
- [ ] Assign an admin role to a security group (waits for admin roles on the backend; the button shows the design's toast)
- [ ] A group's created date on its About card (the backend sends none yet)
- [ ] Yahel Mail's member's view of a group's email delivery (page 4 of the Groups design; a later task)

## Admin: Target audiences

- [x] Placeholder pages and menu entry: `/u/<slot>/audiences`, `/audiences/create`, `/audiences/<id>` (`decisions.md` F-132)
- [x] The list: members, description, Used in, the default audience read-only ("Managed by Yahel"), row actions
- [x] Create with the live name check and the 40 and 150 character limits, then the "is ready" next steps
- [x] The audience page: edit, delete (refused while used, naming the apps), "Where it's suggested" switches for Drive and Docs and Chat (`decisions.md`, Target audiences)
- [x] Members: add people or groups with `PeoplePicker`, a People/Groups filter, search, select and remove
- [ ] Move the per-app switches to the Apps pages' sharing settings once those exist

## Admin: Organisational units

- [x] Placeholder page and menu entry: `/u/<slot>/units` (`decisions.md` F-132)
- [x] The unit tree with search, Collapse all and row actions; create, edit, move and delete, with Can't delete; People in a unit, moved through the shared confirmation (`decisions.md`, Organisational units)
- [ ] Move the unit picker (disabled rows with a reason) into `@yahel/ui` beside `UnitTree`

## Admin: Moving people between units

- [x] One confirmation for every move of people (`MovePeopleDialog` in `@yahel/ui`, worded by `apps/admin/src/shared/move-people.tsx`)
- [x] A person's page and the Users list's bulk move confirm before moving; guests stay in Guests (`decisions.md`, Moving people between units)


## Admin: Buildings and resources

- [x] Directory › Buildings and resources (`/u/<slot>/resources`): Rooms and equipment (chips for up to six buildings, the Building picker and the grouped list above six, kind and floor filters with the server's counts, search, row actions), Buildings (location, floors, time zone, the missing-address warning, grouped by country and state above six), Features, Room settings, Insights to come, Add a resource with its Calendar preview, a resource's page, both uploads with a dry run, and the phone's section switcher and + button (`decisions.md`, Buildings and resources)
- [x] Run against the backend once its routes ship: synced from the backend at `229ad86`, the hand-written types and the `planned` path cast are gone, who can book is the bookers list (no units), the uploads and downloads are the server's CSV, and room settings are real (`decisions.md`, Buildings and resources, 2026-12-10)
- [ ] Upcoming bookings, usage, Open its calendar and Room insights, when Calendar exists

## Admin: Guests

- [x] Directory › Guests (`/u/<slot>/guests`) against a mock of the guest accounts plan: the list with each guest's guest ID and real email, status chips with the server's counts, search, paging, bulk suspend and delete, Invite guests with each address's answer (invited, sent again, external, refused with why), and Download as the server's CSV (`decisions.md`, Guests)
- [x] Matched to the backend's final guest routes (backend PR #155): the members list and export with `type=guest`, `realEmail`, `inviteSource` as the product, per-address `limit_reached`, no invite-specific 429 (`decisions.md`, Guests)
- [ ] Run against the backend once its routes ship: `pnpm api:sync`, drop the hand-written guest types and the `planned` cast, check the contract test against the description and live
- [x] Owner's answers to the design questions: Invited by, the note, CSV only, date filters without controls, `other_organisation`, guest ID wording, row and bulk actions, and 429 (`decisions.md`, Guests)
- [x] The Users list's row and bulk actions (boards 29 and 30), with the same `RowActions` and one `MemberRowActions` for both lists (`decisions.md`, Guests)
- [ ] The accounts app's guest setup and the sign-in hint, and "External" in group member lists (separate pull requests, after the backend)

## Admin: Directory settings

- [x] Directory › Directory settings (`/u/<slot>/directory-settings`): the overview, Sharing, Profile editing and Directory contents (by unit, security group in priority order, and a person's "Why this applies"), Visibility (No one, Everyone, or a custom directory made in place), the floating save bar, the use-parent and remove-group previews, and the unsaved-changes question; built against the backend's contract with a mock (`decisions.md`, Directory settings)
- [x] Run against the backend once its routes merge: `api:sync`, real calls, a contract test of the mock and a live check (`decisions.md`, Directory settings, 2026-12-13)
- [ ] The accounts profile page reading `GET /v1/me/profile-editing`
