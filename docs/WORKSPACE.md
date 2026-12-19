# Campus Creators Workspace

Staff, campus ambassadors and brands each sign in to their own part of one app.

| Page | Who | What |
| --- | --- | --- |
| `/workspace` | Staff | Overview, Campaigns, Creators, Content review, Reports, Brands, Team |
| `/join` | Ambassadors | Apply for an ambassador account (needs staff approval) |
| `/portal` | Ambassadors and brands | Sign in. Ambassadors upload content; brands approve it |
| `/admin` | Staff | The original site admin (passcode). Brand reports' look, Talents page, forms |

## Set up (once)

1. **Node 22.5 or newer** on Railway (for example `NIXPACKS_NODE_VERSION=22`). The Workspace uses the SQLite built into Node.
2. **Put `DATA_DIR` on a Railway Volume** (for example `/data`). It holds `workspace.db` and the private `content/` folder. Without a volume both are wiped on every deploy.
3. Open `/admin`, sign in with the passcode, then open `/workspace`. You are let in as an owner.
4. In **Team**, add a named login for each person (owners manage the team and can delete; managers run campaigns). After that, people sign in at `/workspace` with their own email and password.
5. Optional: in **Creators**, press **Import from Talents page** to bring the ambassadors already on the public wall in as profiles.

## How a campaign runs

1. **Brands**: add the brand, and optionally give its contact a login so they can approve content.
2. **Campaigns**: create one for the brand. Status `active` opens uploads. A campaign can have a total rate; there is no per-post pay.
3. **Creators**: ambassadors apply at `/join`. Approve them, then add them to the campaign (search by name, school or handle).
4. Ambassadors upload photos or videos in `/portal`.
5. **Content**: staff review each item. Approving needs every checklist item ticked. Asking for changes needs a note. Approved items go to the brand.
6. The brand approves or asks for changes in `/portal`. Changes go back to the ambassador, who sends a new version (old versions are kept).
7. Once approved, the ambassador adds the link to their live post.
8. **Reports**: Performance and Individual reports (PDF and CSV), and a **brand report** built from the campaign for the brand's private link.

## Passwords

- Passwords are hashed with scrypt; nobody, including staff, can read them.
- There is no "forgot password" email. Staff reset a password from the creator's or brand's login (Creators, or Brands) and tell them the new one.
- Changing `ADMIN_PASSCODE` signs the passcode admin out everywhere, but does not affect named logins.

## Settings (Railway variables)

| Variable | Default | What it does |
| --- | --- | --- |
| `DATA_DIR` | `./data` | Where `workspace.db`, `content/` and the JSON stores live. Use a Volume |
| `CONTENT_MAX_MB` | `150` | Largest photo or video an ambassador can upload |
| `RESEND_API_KEY`, `NOTIFY_TO`, `MAIL_FROM` | off | If set, the team gets one email digest for new applications, uploads and brand responses |
| `WORKSPACE_EMAIL_MINUTES` | `3` | How long events are grouped into one email |

Nothing is emailed to ambassadors or brands. They see new items when they sign in.

## Backups

Copy the whole `DATA_DIR` (`workspace.db`, `workspace.db-wal`, `content/`, and the `.json` files). For a consistent copy of the database while the app runs, use `sqlite3 workspace.db ".backup backup.db"`.
