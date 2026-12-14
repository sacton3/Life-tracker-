"""Build import SQL from the two sheets (read-only exports)."""
import json, re, sys, datetime as dt, openpyxl
src = sys.argv[1]; out = sys.argv[2]

def q(v):
    if v is None or v == '': return 'null'
    return "'" + str(v).replace("'", "''") + "'"
def ts(v):  # sheet local time (Eastern)
    if not v: return 'null'
    if len(v) == 10: v += ' 12:00'
    return q(v)  # read as Eastern: the script sets the session time zone
def pad(r, n): return list(r) + [''] * (n - len(r))

L = []
# ---- work projects
P = json.load(open(f'{src}/work_projects.json'))
name2id = {}
for r in P[1:]:
    r = pad(r, 18)
    pid, name, dept, owner, appr, ovr, _st, start, end = r[:9]
    last, summ, link = r[15], r[16], r[17]
    name2id[name] = pid
    L.append("insert into public.projects (id, space, department, name, status_override, approval, owner, start_date, target_end, summary, link, sort, created_at, updated_at, updated_by) values "
             f"({q(pid)}, 'work', {q(dept)}, {q(name)}, {q(ovr)}, {q(appr)}, {q(owner)}, {q(start)}, {q(end)}, {q(summ)}, {q(link)}, {int(pid[2:])}, {ts(last) if last else 'now()'}, {ts(last) if last else 'now()'}, 'Sam (import)');")
# ---- work tasks
T = json.load(open(f'{src}/work_tasks.json'))
rows = [pad(r, 15) for r in T[1:]]
parents = []
for r in rows:
    tid, dept, proj, title, parent, status, prio, owner, due, created, updated, upby, completed, link, notes = r
    if proj and proj not in name2id: raise SystemExit(f'unknown project {proj} on {tid}')
    done_at = 'null'
    if status == 'Done':
        if completed and len(completed) > 10: done_at = ts(completed)
        elif completed and updated.startswith(completed): done_at = ts(updated)
        elif completed: done_at = ts(completed)
        else: done_at = ts(updated)
    L.append("insert into public.tasks (id, space, department, project_id, title, status, priority, owner, due_date, shopping, link, notes, done_at, created_at, updated_at, updated_by) values "
             f"({q(tid)}, 'work', {q(dept)}, {q(name2id.get(proj))}, {q(title or '(no title)')}, {q(status)}, {q(prio.lower() if prio else '')}, {q(owner)}, {q(due)}, false, {q(link)}, {q(notes)}, {done_at}, {ts(created)}, {ts(updated)}, {q(upby)});")
    if parent: parents.append((tid, parent))
for tid, parent in parents:
    L.append(f"update public.tasks set parent_id = {q(parent)} where id = {q(tid)};")
# ---- project updates
U = json.load(open(f'{src}/work_updates.json'))
for d, proj, author, st, body in U[1:]:
    L.append("insert into public.project_updates (project_id, space, status, body, author, created_at) values "
             f"({q(name2id[proj])}, 'work', {q(st)}, {q(body)}, {q(author)}, {ts(d)});")

# ---- life tracker
wb = openpyxl.load_workbook(f'{src}/life.xlsx', data_only=True)
hp = {}
n = 0
for r in wb['Projects'].iter_rows(min_row=2, values_only=True):
    name, st, target, notes = (list(r) + [None]*4)[:4]
    if not name: continue
    n += 1; pid = f'HP-{n:02d}'; hp[name] = pid
    tgt = target.date().isoformat() if isinstance(target, dt.datetime) else None
    L.append("insert into public.projects (id, space, name, target_end, summary, sort, updated_by) values "
             f"({q(pid)}, 'home', {q(name)}, {q(tgt)}, {q(notes)}, {n}, 'Sam (import)');")
tm = re.compile(r'\b(\d{1,2}):(\d{2})\s*([AP]M)\b')
for r in wb['Tasks'].iter_rows(min_row=2, values_only=True):
    tid, proj, title, status, due, who, screen, notes = (list(r) + [None]*8)[:8]
    if not tid: continue
    hid = 'H-' + tid.split('-')[1]
    st = {'to do': 'To Do', 'done': 'Done', 'in progress': 'In Progress', 'blocked': 'Blocked', 'archived': 'Archived'}[status.strip().lower()]
    due_d = due.date().isoformat() if isinstance(due, dt.datetime) else None
    due_t = None
    if isinstance(notes, dt.time): due_t, notes = notes.strftime('%H:%M'), None
    elif isinstance(notes, str):
        m = tm.search(notes)
        if m:
            h = int(m.group(1)) % 12 + (12 if m.group(3) == 'PM' else 0)
            due_t = f'{h:02d}:{m.group(2)}'
    if proj and proj not in hp: raise SystemExit(f'unknown home project {proj}')
    done_at = ts(due_d) if st == 'Done' and due_d else 'null'
    L.append("insert into public.tasks (id, space, project_id, title, status, owner, due_date, due_time, show_on_screen, notes, done_at, updated_by) values "
             f"({q(hid)}, 'home', {q(hp.get(proj))}, {q(title)}, {q(st)}, {q(who)}, {q(due_d)}, {q(due_t)}, {str(screen == 'Yes').lower()}, {q(notes)}, {done_at}, 'Sam (import)');")

head = ["-- Import of Sam's R&D/RMA Project Space and Life Tracker sheets (read only; sheets unchanged).",
        "-- Life Tracker task IDs T-### become H-### so they don't clash with work task IDs.",
        "begin;",
        "set local timezone = 'America/New_York';",
        "select set_config('app.actor', 'Sam (import)', true);",
        "alter table public.tasks disable trigger tasks_touch;",
        "alter table public.tasks disable trigger tasks_status_dates;",
        "alter table public.projects disable trigger projects_touch;"]
tail = ["alter table public.tasks enable trigger tasks_touch;",
        "alter table public.tasks enable trigger tasks_status_dates;",
        "alter table public.projects enable trigger projects_touch;",
        "select private.sync_id_sequences();",
        "commit;"]
pat = re.compile(r'^(insert into public\.\w+ \([^)]*\) values )(.*);$')
body, cur, vals = [], None, []
for l in L:
    m = pat.match(l)
    if m and m.group(1) == cur: vals.append(m.group(2)); continue
    if cur: body.append(cur + ',\n'.join(vals) + ';')
    cur, vals = (m.group(1), [m.group(2)]) if m else (None, [])
    if not m: body.append(l)
if cur: body.append(cur + ',\n'.join(vals) + ';')
open(out, 'w').write('\n'.join(head + body + tail) + '\n')
print(len(L), 'statements')
