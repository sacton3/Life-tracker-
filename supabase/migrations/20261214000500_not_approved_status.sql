-- Projects still waiting on approval show as Not Approved, as in the sheet.
create or replace view public.project_summary with (security_invoker = true) as
select p.*,
       count(t.id) filter (where t.status <> 'Archived') as total,
       count(t.id) filter (where t.status = 'Done') as done,
       count(t.id) filter (where t.status = 'In Progress') as started,
       count(t.id) filter (where t.status = 'Blocked') as blocked,
       count(t.id) filter (where t.status not in ('Done', 'Archived') and t.due_date < (now() at time zone 'America/New_York')::date) as overdue,
       greatest(p.updated_at, max(t.updated_at)) as last_activity,
       case
         when nullif(p.status_override, '') is not null then p.status_override
         when p.approval = 'Pending' then 'Not Approved'
         when count(t.id) filter (where t.status <> 'Archived') > 0
              and count(t.id) filter (where t.status = 'Done') = count(t.id) filter (where t.status <> 'Archived') then 'Complete'
         when count(t.id) filter (where t.status = 'Blocked') > 0
              or count(t.id) filter (where t.status not in ('Done', 'Archived') and t.due_date < (now() at time zone 'America/New_York')::date) > 0
              or p.target_end < (now() at time zone 'America/New_York')::date then 'Off Task'
         when count(t.id) filter (where t.status in ('In Progress', 'Done')) = 0 then 'Not Started'
         else 'On Task'
       end as computed_status
from public.projects p
left join public.tasks t on t.project_id = p.id
group by p.id;
