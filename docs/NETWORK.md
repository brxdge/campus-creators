# Network (staff only)

The Network is the team's private database of creators, ambassadors and affiliates: who they are, where they are, how big they are, what they'll say yes to, what they charge, and who on the team last touched them. It is **hidden**: nothing links to it, the page is `noindex`, and no staff login can open it until an admin gives that login a role.

| Page | Address |
| --- | --- |
| The Network | `/staff/network` (not linked from `/staff`, `/admin` or the public site) |

## Opening it

1. Sign in at `/signin/staff` (or already be signed in at `/admin` with the passcode). If you go straight to `/staff/network` while signed out you are sent there and brought back.
2. The **admin passcode** login is always an Admin in the Network. Named staff logins see a "No access yet" screen until an admin opens **Team access** and gives them a role.

To switch the whole thing off, set `NETWORK_CRM=off`. The page and `/api/network/*` then return 404 and nothing else changes. If the Network ever fails to start (for example a damaged `network.db`), the rest of the site keeps running and the log says `[warn] Network is switched off`.

## What's in it

* **Directory**: search by name, handle or email; tabs for Creators / Ambassadors / Affiliates; stacked filters (location, campus, platform, followers, availability, languages, niche, industries they accept, campaign types, tags, rate, "eligible for restricted industries", "needs a check"). A profile not updated in 45 days is flagged **Needs a check**. Everything shows who updated it last and when.
* **Profile**: network type (a person can be several), location and campus, languages, social accounts with followers / average views / reach / engagement and the date they were checked, audience insights, niche and campaign types, **Yes / Case by case / No** for 15 industries, restricted-industry age and location confirmation, contact details, rates, affiliate programs and payouts, past partnerships and exclusivity, internal notes, a change history.
* **Add a person**: a live warning appears if the name, email or a social handle matches someone already there. You can open them, fill in their blanks with what you typed, or add anyway. Niches, campaign types, languages, tags and industries can be added on the spot.
* **Import a spreadsheet** (`.xlsx`, `.csv`, `.tsv`): upload, match columns (guessed for you), review, import. Rows already in the network are flagged and you choose **Merge** (fills blanks only, never overwrites), **Keep both** or **Skip**. Rows with a missing name or bad email can be fixed on the spot. Every import can be undone; people edited since stay.
* **Shortlists**: pick people for a brand's campaign, track Shortlisted / Contacted / Confirmed / Declined, add a note per person, export.
* **Export**: CSV only, limited to what the role may export, every export logged. Cells that could run as spreadsheet formulas are neutralised.

## Team access

Four roles. The grid on **Team access** (admins only) sets, for each kind of information, whether a role has no access, view, view + export, edit, or edit + export:

| Kind of information | Admin | Manager | Coordinator | Viewer |
| --- | --- | --- | --- | --- |
| Profile basics | edit + export | edit + export | edit + export | view |
| Performance & audience | edit + export | edit + export | view + export | view |
| Contact details | edit + export | edit + export | view | none |
| Rates | edit + export | view + export | none | none |
| Internal notes | edit + export | edit | view | none |
| Affiliate tracking & payouts | edit + export | view | none | none |
| Private demographics | edit | none | none | none |

(Those are the starting settings. Changes apply to everyone with the role. The Admin row can't be changed.)

* Hidden information is removed **on the server**, not just hidden on screen: search, filters, the list, the profile, shortlists and exports all respect it. A role that can't see contact details can't search by email either.
* Only admins can delete a person, change roles, read the full activity log, or undo someone else's import.
* The same person-level edit conflict check applies: if two people edit one profile, the second save is stopped and asked to reload.
* Staff roles are tied to the login name. If someone renames their login in the Workspace, an admin needs to give the new name its role again.

## Demographics

Gender and ethnicity are optional, private, never exported, never shown in the directory, and never used to filter or exclude anyone. Imports skip those columns unless the importer's role can edit demographics and chooses to map them.

## Where the data lives

`network.db` (SQLite, in `DATA_DIR`, separate from `workspace.db`) and profile photos in `DATA_DIR/network-photos`. Put `DATA_DIR` on a persistent volume. Nothing in the Network touches campaigns, accounts or reports.

## Not built yet

Automated analytics pulls (followers, engagement), Instagram / TikTok / YouTube integrations, and Excel / PDF export. Numbers are typed in by the team and stamped with the date they were checked, so adding automation later doesn't change the data model.

## Files

`network/index.js` routes and permissions · `network/people.js` reading, cleaning, saving, hiding · `network/dupes.js` duplicate matching · `network/importer.js` + `network/sheet.js` spreadsheet import · `network/export.js` CSV · `public/network.html`, `public/css/network.css`, `public/js/network/*.js` the screens.
