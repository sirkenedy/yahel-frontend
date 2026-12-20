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

Sign-in, personal sign-up, business sign-up and the first admin sign-in ("Daylight"). Each screen is drawn four times: desktop light (the plain name), `Dark`, `Mobile` and `MobileDark`.

| Folder | What it holds | Screens |
|---|---|---|
| `project/accounts/` | The design brief: principles and house rules | DaylightBrief |
| `project/accounts/flow/` | The working prototype (`Prototype.dc.html`) and thin wrappers that open it at sign-in, personal, business, "Confirm it's you", the invite, dark and mobile | Prototype, PrototypeSignIn, PrototypeBusiness, PrototypeConfirm, PrototypeInvite, PrototypeInviteMobile |
| `project/accounts/screens/signin/` | Sign in: email, password, passkey, code, account chooser, recovery and help (01 to 11); "Confirm it's you", the check before a sensitive change while signed in (12 to 19); and "Simplify your sign-in", the passkey offer after a password sign-in (20 and 21) | 21: Chooser, Email, Passkey, Password, Code, Recover, Rcode, Newpass, Help, Helpsent, Done, ConfirmPasskey, ConfirmWaiting, ConfirmChoose, ConfirmPassword, ConfirmPrompt, ConfirmAuthenticator, ConfirmBackup, ConfirmVerified, PasskeyOffer, PasskeyOfferCreating |
| `project/accounts/screens/personal/` | Personal account creation, step by step | 15: Type, Name, Birth, Address, Ownemail, Owncode, Passkey, Password, Addpasskey, Recovery, Code, Review, Creating, Ready, Contact |
| `project/accounts/screens/business/` | Business (workspace) creation, page "4 Business sign-up": business details, domain, business address, administrator, then the account is created. Plan, checkout, card, bank code and All set (Plan, Checkout, Gateway, Cardotp, Paid) sit on page "5 Business: verify, trial and checkout" | 16: Start, You, Domainq, Domain, Domainok, Find, Found, Registrant, Admin, Creating, Ready, Plan, Checkout, Gateway, Cardotp, Paid |
| `project/accounts/screens/admin/` | The new administrator after the account is created, page "5 Business: verify, trial and checkout": verify a phone, its code, welcome, then a passkey after checkout. AdminSignin is no longer on the canvas or published and was removed | 5: Phone, Code, Welcome, Addpasskey, Passkey |
| `project/accounts/screens/states/` | Whole-screen states that can interrupt any flow | 6: Locked, Suspended, Orgpaused, Expired, Error, Maint |
| `project/accounts/invite/` | First sign-in with a temporary password (the "8 First sign-in" group on the accounts page): the invitation email (`InviteEmail`) and the copy and build notes (`InviteSpec`) | 2: InviteEmail, InviteSpec |
| `project/accounts/screens/invite/` | The six screens of that first sign-in, each as desktop, `Tablet` and `Mobile`, light and `Dark` | 6: SigninEmail, SigninPassword, Password, Welcome, Expired, Error |
| `project/accounts/screens/switcher/` | The account switcher: the compact menu under the header avatar once signed in. The current account card with a chevron that shows or hides the other accounts on this device (a scrolling list), add another and sign out of all | 1: AccountMenu |
| `project/accounts/oauth/` | Sign in with Yahel: an outside app asks to use the account. `AppAccess.dc.html` is the prototype component, `FlowDesktop`, `FlowDesktopDark` and `FlowMobile` open it; `screens/` holds each screen as `Web`, `WebDark`, `Mobile` and `MobileDark` | 17: 01 Chooser, 02 Password, 03 SignIn, 04 Consent, 05 ConsentSome, 06 AppInfo, 07 Redirect, 08 Done, 09 Unverified, 10 UnverifiedAdvanced, 11 UnverifiedConsent, 12 MoreAccess, 13 Blocked, 14 Request, 15 Requested, 16 Invalid, 17 Cancelled |
| `project/accounts/account/` | Yahel Account, where a signed-in person manages their account (from the artifact "Yahel Account"). It has its own `canvas.json` with five pages (overview, clickable prototype, desktop, desktop dark, phone). `account/Account.dc.html` is the interactive component with the frame (top bar, side menu, footer) and the prototypes open it; `screens/` holds each screen as `Web`, `WebDark` and `Mobile`, numbered on the canvas: 01 to 05 Home, 06 to 18 Personal info, 19 to 79 Security and sign-in, 80 to 87 Linked apps | 87: Home, HomeMore, HomeSearch, HomeAllGood, HomeNew, Personal, Photo, PhotoUpload, Name, Gender, Birthday, Email, EmailCode, Language, Address, PhoneEnter, PhoneCode, PhoneDone, Security, Checkup, CheckupDevices, CheckupActivity, CheckupApps, CheckupDone, Activity, ActivityUnfam, Event, EventNotMe, EventPasskey, EventSecure, EventConfirmed, Password, PasswordStay, PasswordVerify, RecEmail, Devices, Device, Session, NotMe, Find, FindCheck, FindLock, FindCall, FindOut, FindOp, TwoHub, TwoNeed, TwoReauth, TwoOnDlg, TwoHubOn, Passkeys, PasskeyCreate, PasskeyTouch, PasskeyOther, PasskeyKey, PasskeyMade, PasskeysSet, PasskeyTry, PasskeyRename, PasskeyExists, ReauthChoose, ReauthPasskey, ReauthCode, Prompt, PromptNone, Auth, AuthScan, AuthKey, AuthCode, AuthWrong, AuthAdded, Phones, PhoneAdd, PhoneCountry, PhoneConfirm, PhonesList, Codes, CodesList, CodesNew, Linked, LinkedAccess, App, AppSafe, AppRemove, AppStop, LinkedSettings, LinkedEmpty |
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
