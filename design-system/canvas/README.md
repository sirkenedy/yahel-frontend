# Design canvas index

The canvas is grouped into pages, and each page has a folder of the same name under `project/`. A board's title starts with its group, so searching the canvas for "Website" or "Accounts" finds every board in it.

To add a board: put the file in the folder for its group, add it to `project/canvas.json` with `"page"` set to that group and a title of the form `Group / Name`. App screens are named `App / Section / Screen / Platform, theme` and go under `project/products/<app>/`.

Pages 1 to 4 are the shared system (brand and logo, foundations, components and patterns, sign-in and onboarding); every app builds only from these. Pages 5 to 14 are one page per app, each with the same six sections as rows (01 Core views, 02 Create and edit, 03 Sharing and people, 04 Search and filters, 05 Settings, 06 Empty, loading and error states) and the same six columns (web, tablet and phone, each light and dark).

## 0 Overview

| Board | File |
|---|---|
| Overview | `project/Main.dc.html` |

## 1 Brand and logo

The brand guidelines, v1.0, one board per page: "One indigo, four lights".

| Board | File |
|---|---|
| 01 Cover | `project/brand/guide/Brand01Cover.dc.html` |
| 02 Contents | `project/brand/guide/Brand02Contents.dc.html` |
| 03 The story | `project/brand/guide/Brand03Story.dc.html` |
| 04 The idea | `project/brand/guide/Brand04Idea.dc.html` |
| 05 Brand platform | `project/brand/guide/Brand05Platform.dc.html` |
| 06 What the logo means | `project/brand/guide/Brand06LogoMeaning.dc.html` |
| 07 Construction | `project/brand/guide/Brand07Construction.dc.html` |
| 08 Logo versions | `project/brand/guide/Brand08Versions.dc.html` |
| 09 Clear space and minimum size | `project/brand/guide/Brand09ClearSpace.dc.html` |
| 10 Logo colour | `project/brand/guide/Brand10ColourVersions.dc.html` |
| 11 Misuse | `project/brand/guide/Brand11Misuse.dc.html` |
| 12 Colour palette | `project/brand/guide/Brand12Palette.dc.html` |
| 13 Colour for text | `project/brand/guide/Brand13TextContrast.dc.html` |
| 14 Typography | `project/brand/guide/Brand14Typography.dc.html` |
| 15 Product icons | `project/brand/guide/Brand15ProductIcons.dc.html` |
| 16 Naming | `project/brand/guide/Brand16Naming.dc.html` |
| 17 Voice | `project/brand/guide/Brand17Voice.dc.html` |
| 18 In use | `project/brand/guide/Brand18InUse.dc.html` |
| 19 Closing | `project/brand/guide/Brand19Closing.dc.html` |

## 2 Foundations

| Board | File |
|---|---|
| Color | `project/foundations/Color.dc.html` |
| Typography | `project/foundations/Typography.dc.html` |
| Space, shape, depth and motion | `project/foundations/ShapeDepth.dc.html` |
| Icons, app icons and mark | `project/foundations/Icons.dc.html` |
| Data visualisation | `project/foundations/Charts.dc.html` |

## 3 Components and patterns

| Board | File |
|---|---|
| Components | `project/components/Components.dc.html` |
| States and feedback | `project/components/States.dc.html` |
| Experience patterns | `project/components/Patterns.dc.html` |

## 4 Sign-in and onboarding

Sign-in, personal sign-up, business sign-up, the first admin sign-in ("Daylight") and the first sign-in of someone an admin added. Each screen is drawn four times: desktop light (the plain name), `Dark`, `Mobile` and `MobileDark`. The first sign-in screens add `Tablet` and `TabletDark`, so they are drawn six times.

| Folder | What it holds | Screens |
|---|---|---|
| `project/accounts/` | The design brief: principles and house rules | DaylightBrief |
| `project/accounts/flow/` | The working prototype (`Prototype.dc.html`) and thin wrappers that open it at sign-in, personal, business, first sign-in with a temporary password (`PrototypeInvite`), dark and mobile | Prototype, PrototypeSignIn, PrototypeBusiness, PrototypeInvite, PrototypeInviteMobile |
| `project/accounts/screens/signin/` | Sign in: email, password, passkey, code, account chooser, recovery and help | 11: Chooser, Email, Passkey, Password, Code, Recover, Rcode, Newpass, Help, Helpsent, Done |
| `project/accounts/screens/personal/` | Personal account creation, step by step | 15: Type, Name, Birth, Address, Ownemail, Owncode, Passkey, Password, Addpasskey, Recovery, Code, Review, Creating, Ready, Contact |
| `project/accounts/screens/business/` | Business (workspace) creation, page "4 Business sign-up": business details, domain, business address, administrator, then the account is created. Plan, checkout, card, bank code and All set (Plan, Checkout, Gateway, Cardotp, Paid) sit on page "5 Business: verify, trial and checkout" | 16: Start, You, Domainq, Domain, Domainok, Find, Found, Registrant, Admin, Creating, Ready, Plan, Checkout, Gateway, Cardotp, Paid |
| `project/accounts/screens/admin/` | The new administrator after the account is created, page "5 Business: verify, trial and checkout": verify a phone, its code, welcome, then a passkey after checkout. AdminSignin is no longer on the canvas or published and was removed | 5: Phone, Code, Welcome, Addpasskey, Passkey |
| `project/accounts/screens/states/` | Whole-screen states that can interrupt any flow | 6: Locked, Suspended, Orgpaused, Expired, Error, Maint |
| `project/accounts/screens/switcher/` | The account switcher: the compact menu under the header avatar once signed in. The current account card with a chevron that shows or hides the other accounts on this device (a scrolling list), add another and sign out of all | 1: AccountMenu |
| `project/accounts/invite/` | Page "8 First sign-in": `InviteEmail.dc.html`, the email an admin's Add people sends (work address, temporary password, expiry, a button to the normal sign-in page), and `InviteSpec.dc.html`, the copy for every first sign-in screen and the build notes (endpoints, which answer shows which screen, the password rule) | 2: InviteEmail, InviteSpec |
| `project/accounts/screens/invite/` | First sign-in with a temporary password: the normal sign-in email and password pages with the temporary password, choose your own password (can't be skipped), welcome, and the temporary password expired and couldn't save pages. The invitation link screens (Check, Accepted, Invalid) were removed | 6: SigninEmail, SigninPassword, Password, Welcome, Expired, Error |
| `project/accounts/states/` | `FeedbackStates.dc.html`: every inline error, warning and notice state the flows use. `FeedbackCodeMap.dc.html`: which server answer leads to which state and wording | 2 |

## 5 to 14 Apps

One page per app: Home, Mail, Calendar, Drive, Docs, Sheets, Slides, Chat, Meet, Admin. Only three boards are drawn so far.

| Page | Board | File |
|---|---|---|
| 5 App · Home | Home / 01 Core views / Today / Phone, dark | `project/products/home/HomePhoneDark.dc.html` |
| 6 App · Mail | Mail / 01 Core views / Inbox / Web, light | `project/products/mail/MailWeb.dc.html` |
| 8 App · Drive | Drive / 01 Core views / My files / Phone, light | `project/products/drive/DrivePhone.dc.html` |

The Admin page holds a note rather than boards (`admin-link` in `project/canvas.json`): the Admin console is a separate product on its own subdomain, so it has its own canvas and its own folder, `design-system/admin-console/`.

## 15 Website

| Board | File |
|---|---|
| Home page, web (interactive) | `project/website/Landing.dc.html` |
| Type, layout and scroll motion (interactive) | `project/website/WebsiteSystem.dc.html` |
| About (interactive) | `project/website/About.dc.html` |
| Careers (interactive) | `project/website/Careers.dc.html` |
| Section patterns (interactive) | `project/website/SectionPatterns.dc.html` |

## 16 Decisions

| Board | File |
|---|---|
| Decisions, tested | `project/decisions/Decisions.dc.html` |
