# Life Tracker

One app for Sam's work (R&D / RMA) and home tasks. It runs in any browser and
installs on a phone like an app. The data lives in Supabase and updates live on
every screen.

## What's in it

- **RMA, R&D, Home and All** at the top of every page. The work screens carry the department's name.
- **Today**: late, due today, in progress and the next 7 days, today's meals, the calendar and the note for today.
- **Lists**: by status, project and person, with search and a board.
- **People**: tasks can go to anyone by name, with or without an account.
- **Can see this task**: a check mark for each account. Ticking it shares the task; it never puts it on a calendar.
- **Repeats**: every day, week (chosen weekdays), month or year, with an end date.
- **Meals**: breakfast and dinner, Sunday to Saturday, with notes, what's missing and a prep step that becomes a home task.
- **Shopping**: one list for the house, fed by meals and by tasks that start with buy, get or order.
- **Add to calendar**: puts a task on Work, Home tasks or Dinners. See Google Calendar below.
- **Projects, Inbox, Reports (PDF), Room screen**.
- **Looks**: Daybook, Dark and Bauhaus, chosen per device for work and for home.

## Run it locally

```
npm install
npm run dev
```

`npm run build` puts the finished site in `dist/`.

The Supabase address and publishable key are built in (see `src/lib/live.js`).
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

## Google Calendar

The admin signs in to Google once, with Connect Google in Settings, and the Edge
Function `gcal-sync` reads and writes the calendars from then on. It needs the
secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (Supabase > Edge Functions
> Secrets, never in this repo). It may see and change events on calendars that
account owns, and make calendars of its own, and nothing else. The lasting
sign-in is locked with the client secret and kept in the `private` schema, which
the app can't read. Home tasks and Work are made on the first sign-in; the other
calendars are linked by ID in Settings > Google calendars.

## Tests and the sample copy

`npm test` runs every migration in a throwaway Postgres and checks sharing,
repeats, meals and the calendar rules. `VITE_DEMO=1 npm run build` builds a copy
with made-up tasks and no database.

## The version before this one

It is kept on the branch `old-app`. It uses the same tables, so it can be put back
without touching any task.

## Android app

`android-app/` wraps the live site in an Android app; see `android-app/README.md`.
Download the newest APK from the repo's Releases page.
