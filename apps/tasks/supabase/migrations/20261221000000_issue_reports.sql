-- Bug reports and feature requests written by signed-in users.
-- Everyone signed in can read all reports so they can be triaged in one place;
-- a user can only insert a report attributed to themselves.

create table if not exists public.issue_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('bug', 'feature')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null default '' check (char_length(body) <= 5000),
  page_url text,
  created_at timestamptz not null default now()
);

create index if not exists issue_reports_created_at_idx
  on public.issue_reports (created_at desc);

alter table public.issue_reports enable row level security;

create policy "issue_reports_read_all_authenticated"
  on public.issue_reports for select
  to authenticated
  using (true);

create policy "issue_reports_insert_own"
  on public.issue_reports for insert
  to authenticated
  with check (user_id = auth.uid());

revoke all on public.issue_reports from public, anon;
grant select, insert on public.issue_reports to authenticated;
