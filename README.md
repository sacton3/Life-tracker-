# Life Tracker

One app for Sam's work (R&D / RMA) and home tasks. It runs in any browser and
installs on a phone like an app. The data lives in Supabase and updates live on
every screen.

## What's in phase 1

- **Today**: late, due today, in progress and the next 7 days, with counts and the note for today.
- **Lists**: filters (status, project, RMA / R&D, owner), full-text search, list or board view.
- **Task editor**: every field, plus the change history (who changed what, and when).
- **Projects**: progress, automatic status (On Task, Off Task, Not Started, Complete, or a manual override), tasks and dated updates.
- **Work / Home switch** on every screen (All, Work, Home).
- **Shopping list**: a task that starts with buy, get, pick up, order or grab adds the item. Ticking the item marks the task done, and the other way round.
- **Repeating tasks**: finishing a task linked to a repeat creates the next one.
- **Inbox** for quick notes, and a **+** button to add a task fast.
- **Room screen** at `#/room`: big clock, today's home tasks, shopping list and the note for today.
- **Themes**: Mint, Night (dark), Bubblegum and Lime Grape, chosen per device, with an option to switch to Night after sunset.

Not in phase 1 yet: moving the data in from the two Google Sheets, the three
reports, the morning email, photos and voice notes, and mind maps.

## Run it locally

```
npm install
npm run dev
```

`npm run build` puts the finished site in `dist/`.

The Supabase address and publishable key are built in (see `src/lib/supabase.js`).
The publishable key is meant to be public. Row-level security in the database
decides what each account can see.

## Hosting

The app is hosted on GitHub Pages and built by GitHub Actions
(`.github/workflows/pages.yml`) on every push to `main`.

One-time setup:

- The repo must be public for Pages on GitHub's free plan (a paid plan allows
  Pages from a private repo). Only the Supabase publishable key is in the code,
  which is meant to be public; all data stays behind sign-in and row-level security.
- In GitHub: Settings > Pages > Build and deployment > Source: **GitHub Actions**.
- The app's address is https://sacton3.github.io/Life-tracker-/ .
- In Supabase: Authentication > URL Configuration. Set the Site URL to that
  address and add it under Redirect URLs, so the sign-in link comes back to it.

## Accounts and access

Every account has its own private Work and Home. Each row carries an
`account_id`, and row-level security only shows a person their own account's
rows. A new account (signed up, invited or added by the admin) gets an empty
Work and Home automatically, through the `on_auth_user_created` trigger.

- The admin (Sam) has a Users section in Settings to add an account (email plus
  an optional starting password, or an emailed invite), see accounts and remove
  them. It calls the `admin-users` edge function in `supabase/functions/`, which
  checks the caller is the admin and uses the project's secret key on the server.
  No secret key is in this repo or the app.
- `members.account_id` is whose data a signed-in person works in, so a room-screen
  viewer could later be pointed at someone's Home (role `viewer`, spaces `{home}`).
- The department field (RMA, R&D) is shown only to the admin.

Recommended now that the admin can add accounts: turn off new sign-ups in Supabase
(Authentication > Sign In / Providers > "Allow new users to sign up").

## Database

The schema is in `supabase/migrations/` and is already applied to the project.

- IDs are numbered per account: work tasks `T-###`, work projects `P-###`,
  home tasks `H-###`, home projects `HP-##`, assigned automatically from
  `private.id_counters`. A new account starts at T-001, H-001, P-001 and HP-01.
- Rows added through SQL must set `account_id` (the owner's auth user id),
  because there is no signed-in user to fill it in.
- `history` records each changed field. Edits made through SQL can name who made them:
  `select set_config('app.actor', 'Claude (for Sam)', true);` before the change.
- After importing old rows, run `select private.sync_id_counters('<account id>');`
  so new IDs continue after the highest imported number.
- Photos and voice notes will go in the private `attachments` storage bucket,
  in a folder named for the account.

## Reports

Settings > Reports (and Reports in the side rail on a computer) builds three
reports from live data: a one-page morning report (Work and Home), task status
(projects by department with their open tasks, then Home) and the Development
L10 synopsis for a date range. Download PDF builds the file in the page (in the Android app the button is Save / share PDF and opens the share sheet, so the file can go to Drive, Gmail or Files). Print uses the browser's print dialog.

## Signing in

- **Password:** once signed in, open Settings > Account > Password, type a new
  password twice and press Save password. After that, sign in with email and
  password (this also works inside the Android app).
- **Email link:** "Email me a sign-in link instead" on the sign-in screen. Supabase's
  built-in email is rate limited, so it can refuse if asked several times in a row.

## Android app

`android-app/` wraps the live site in an Android app; see `android-app/README.md`.
Download the newest APK from the repo's Releases page.
