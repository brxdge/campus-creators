# Campus Creators Workspace

The Campaign Workspace is the same tool BRXDGE uses, set up for Campus Creators. Campaigns, ambassadors, brands, content review, brand approval, conversations and reports are all in one place.

| Page | Who | What |
| --- | --- | --- |
| `/signin` | everyone | Choose ambassador, brand or staff sign-in |
| `/signup` | ambassadors | Create an ambassador account (staff approve it) |
| `/staff` | staff | The Workspace: Overview, Campaigns, Content, Internal reviews, Client approvals, Creators and pages, Brands, Reports, Inbox, Team |
| `/account` | ambassadors and brands | An ambassador sees open campaigns, uploads and feedback; a brand reviews plans and content, and opens its reports |
| `/admin` | staff | The existing admin site (passcode). Its "Open Workspace" link goes to `/staff` |

Old addresses still work: `/workspace` → `/staff`, `/portal` → `/signin`, `/join` → `/signup`.

## Setting up

1. Node 22.5 or newer (the database is `node:sqlite`, nothing to compile).
2. Put `DATA_DIR` on a persistent volume. `workspace.db` and the submitted content live there.
3. Set `ADMIN_PASSCODE`. Sign in at `/signin/staff` with username `admin` and the passcode, open **Team**, and add a named login for each person. After that everyone signs in with their own name and password. Admin can own campaigns too.
4. For emails (password resets, approvals, staff notices) set `RESEND_API_KEY`, `MAIL_FROM` and `NOTIFY_TO`. Without them everything still works; emails are simply off, and staff pass temporary passwords on by hand.

## How a campaign runs

1. **Create it** (Campaigns → Add campaign): brand, approver, deadline, deliverables, owner, platforms, brief and a review checklist. It starts as a draft.
2. **Share it with the brand.** Give the brand a login (Brands), tick the campaign for it, and the brand approves the plan or asks for changes from `/account`. Going live waits for that yes unless staff override it.
3. **Add creators.** Pick ambassadors from the roster (search by name), people who only exist in a brand report, or ambassador logins. Or choose under **Who can take part**: **Open to all** (approved ambassadors join right away) or **By request** (they ask from their account, and nobody is on the campaign until staff approve them). Ambassadors see a campaign once it is live.
4. **They send content** from `/account`: a file (uploaded in pieces, so big videos work) or a link to the post.
5. **Internal review.** The team ticks the checklist, comments, then approves or asks for changes. A request for changes starts a conversation on that piece.
6. **Client approval.** Approved work is sent to the brand, who approves it or asks for changes. A reminder can be sent. The ambassador's approved count follows the brand's approval.
7. **Reports.** Performance, an Individual report for one ambassador (downloadable), and brand reports built from a campaign. Brand reports are the passcode-protected pages at `/report/<link>`; edit their posts in `/admin` under Brand Reports.

There are no per-post pay or earnings figures anywhere in the Workspace, because campaigns can be paid as a total rate.

## Where content is kept

By default on the server's disk, in `DATA_DIR/submissions`, served only through short-lived signed links. Set the `GDRIVE_*` variables (see `env.example`) to send it to Google Drive instead: one folder per campaign, one per creator.

## Accounts and passwords

* Ambassadors sign up themselves and wait as **pending** until staff approve them; staff can also add an ambassador directly and pass on the one-time password shown.
* Brand logins are made by staff only. **Show password** on a brand's card brings back the password staff sent, so it can be sent again. It is kept encrypted with `SESSION_SECRET`, and deleted as soon as the brand chooses its own password (which nobody can see). Without `SESSION_SECRET` nothing is kept; if it changes, use New password.
* Forgot password sends a one-hour reset link by email. Staff can always set a new temporary password from the person's drawer.
* Ambassador and brand sessions last 30 days and survive a redeploy (only a hash of each token is stored). Staff sessions last 24 hours.

## Backups

Back up `DATA_DIR`: `workspace.db`, `roster.json`, `reports.json`, `submissions.json` (the contact-form inbox) and the `submissions/` folder of content.
