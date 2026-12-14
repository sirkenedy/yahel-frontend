# Design system

The written design system for Yahel. This copy is canonical (decision F-8 in `../docs/decisions.md`), and it is what both the frontend and the backend build toward. The backend repository reads it from here (`npm run design:fetch` there) and keeps a list of what it requires of the API in its `directory/design.md`. A change here that alters what the API must do should be raised with the backend in the same pull request.

| Where | What |
|---|---|
| `docs/` | Principles, foundations, patterns, 60 component specs, decisions, coverage against Apple's HIG, research plan |
| `canvas/` | Source of the design canvas, grouped by folder: `brand/`, `foundations/`, `components/`, `products/<product>/`, `website/`, `accounts/`, `decisions/`. Index in `canvas/README.md` |
| `admin-console/` | The Admin console design, its own file: domain setup (verify, mail, protection), console home, users (add people, delete or archive), guests (invite and download), side menu and settings placeholders, with a clickable prototype. Index in `admin-console/README.md` |
| `admin-console/groups/` | Admin's Groups module, a file of its own: list, create, the group page, members and their email delivery, access settings, Inspect groups, and Yahel Mail from a member's side. Index in `admin-console/groups/README.md` |
| `admin-console/target-audiences/` | Admin's Target audiences module, a file of its own: list, create, the audience page, members, where it's suggested, delete. Index in `admin-console/target-audiences/README.md` |
| `admin-console/units/` | Admin's Organisational units module, a file of its own: the unit tree, create, edit, move, delete, and moving people between units with a confirmation. Index in `admin-console/units/README.md` |
| `admin-console/buildings/` | Admin's Buildings and resources module, a file of its own: rooms and equipment people book in Calendar, buildings with their address and floors, features, room insights and room settings, and the same page for an organisation with 30 buildings and 26 features. Index in `admin-console/buildings/README.md` |
| `admin-console/directory-settings/` | Admin's Directory settings module, a file of its own: Sharing, Profile editing, Visibility with custom directories, and Directory contents, set for the whole organisation, a unit or a security group. Its prototype is the main console prototype. Index in `admin-console/directory-settings/README.md` |
| `../packages/tokens/` | Token source (`tokens/*.json`), build and contrast checks, generated `dist/tokens.css` and `dist/tokens.json` |
| `../packages/ui/` | Component CSS, React components, icons, app icons, logo and fonts with their licences |

```bash
pnpm tokens                                   # rebuild tokens; fails on contrast or missing values
pnpm check:tokens                             # tokens plus: component CSS uses only real tokens
pnpm --filter @yahel/tokens decision-tests    # colour measurements behind the design decisions
```

Paths inside `docs/` that mention `tokens/`, `assets/`, `packages/css/` or `scripts/` refer to the locations in the table above.
