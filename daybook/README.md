# Life Tracker, new version (Daybook)

The next Life Tracker, built beside the current app. The current app (the rest of this repo) isn't changed by anything in here.

- `src/` the app. `src/lib/live.js` talks to the database, `src/lib/demo.js` is the sample copy's made-up data.
- `supabase/additions.sql` everything the new version adds to the database. Additive only; `additions-undo.sql` takes it out.
- `test/` runs the current migrations plus `additions.sql` in a throwaway Postgres: `npm test`.
- Published by `.github/workflows/pages.yml` to `/daybook/`, with the sample copy at `/daybook/demo/`.
