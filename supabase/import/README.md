# One-time sheet import

`gen.py` turned read-only exports of the two Google Sheets (work R&D/RMA tracker and Life Tracker) into SQL, which was run once on Dec 13–14, 2026. The sheet data itself is not kept in this repo.

    python3 gen.py <folder with work_projects.json, work_tasks.json, work_updates.json, life.xlsx> import.sql

Notes: sheet times are read as US Eastern; Life Tracker task IDs T-### became H-###, its projects became HP-01..HP-08; example rows on the Recurring, Dates and Inbox tabs were skipped; the old History tab was not imported.
