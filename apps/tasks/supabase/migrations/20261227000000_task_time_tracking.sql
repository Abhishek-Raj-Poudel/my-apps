-- Add time tracking fields to tasks.
alter table public.tasks
  add column if not exists estimate_minutes integer,
  add column if not exists time_spent_seconds integer not null default 0,
  add column if not exists timer_started_at timestamptz;

-- Persist time tracking fields in the project snapshot RPC.
create or replace function public.save_project_snapshot(
  p_project jsonb,
  p_expected_revision bigint,
  p_sort_order integer
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_project_id uuid := (p_project ->> 'id')::uuid;
  v_revision bigint;
  v_is_default boolean := coalesce(
    (p_project ->> 'isDefault')::boolean,
    (p_project ->> 'is_default')::boolean,
    false
  );
  v_archived boolean := coalesce((p_project ->> 'archived')::boolean, false);
  v_incoming_columns jsonb;
  v_existing_columns jsonb;
  v_task_ids uuid[];
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_expected_revision is null then
    insert into public.projects (id, owner_id, name, is_default, archived, sort_order)
    values (
      v_project_id,
      v_user_id,
      p_project ->> 'name',
      v_is_default,
      v_archived,
      p_sort_order
    )
    returning revision into v_revision;
  else
    update public.projects
    set name = p_project ->> 'name',
        is_default = v_is_default,
        archived = v_archived,
        sort_order = p_sort_order,
        revision = revision + 1
    where id = v_project_id
      and owner_id = v_user_id
      and revision = p_expected_revision
    returning revision into v_revision;

    if v_revision is null then
      raise exception 'This project changed on another device. Reload the latest version before editing.'
        using errcode = '40001';
    end if;
  end if;

  -- Only rewrite project_columns when the column list actually changed.
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'key', column_data.value ->> 'key',
        'label', column_data.value ->> 'label',
        'position', (column_data.ordinality - 1)::integer
      )
      order by column_data.ordinality
    ),
    '[]'::jsonb
  )
  into v_incoming_columns
  from jsonb_array_elements(coalesce(p_project -> 'columns', '[]'::jsonb))
    with ordinality as column_data(value, ordinality);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'key', c.key,
        'label', c.label,
        'position', c.position
      )
      order by c.position
    ),
    '[]'::jsonb
  )
  into v_existing_columns
  from public.project_columns c
  where c.project_id = v_project_id;

  if v_incoming_columns is distinct from v_existing_columns then
    delete from public.project_columns where project_id = v_project_id;

    insert into public.project_columns (project_id, key, label, position)
    select
      v_project_id,
      column_data.value ->> 'key',
      column_data.value ->> 'label',
      (column_data.ordinality - 1)::integer
    from jsonb_array_elements(coalesce(p_project -> 'columns', '[]'::jsonb))
      with ordinality as column_data(value, ordinality);
  end if;

  -- Upsert only changed tasks and delete only removed tasks.
  with recursive task_tree(task_data, parent_id, position, depth) as (
    select
      task_data.value,
      null::uuid,
      (task_data.ordinality - 1)::integer,
      0
    from jsonb_array_elements(coalesce(p_project -> 'tasks', '[]'::jsonb))
      with ordinality as task_data(value, ordinality)

    union all

    select
      child.value,
      (parent.task_data ->> 'id')::uuid,
      (child.ordinality - 1)::integer,
      parent.depth + 1
    from task_tree as parent
    cross join lateral jsonb_array_elements(
      coalesce(parent.task_data -> 'subtasks', '[]'::jsonb)
    ) with ordinality as child(value, ordinality)
  ),
  upserted as (
    insert into public.tasks (
      id, project_id, parent_id, title, description, status_key, priority, labels,
      has_dates, start_date, due_date, estimate_minutes, time_spent_seconds, timer_started_at, position
    )
    select
      (task_data ->> 'id')::uuid,
      v_project_id,
      parent_id,
      task_data ->> 'title',
      coalesce(task_data ->> 'description', ''),
      task_data ->> 'status',
      (task_data ->> 'priority')::smallint,
      array(select jsonb_array_elements_text(coalesce(task_data -> 'labels', '[]'::jsonb))),
      coalesce((task_data ->> 'hasDates')::boolean, true),
      (task_data ->> 'start')::date,
      nullif(task_data ->> 'due', '')::date,
      nullif((task_data ->> 'estimateMinutes')::integer, 0),
      greatest(coalesce((task_data ->> 'timeSpentSeconds')::integer, 0), 0),
      nullif(task_data ->> 'timerStartedAt', '')::timestamptz,
      position
    from task_tree
    order by depth, position
    on conflict (id) do update
    set project_id = excluded.project_id,
        parent_id = excluded.parent_id,
        title = excluded.title,
        description = excluded.description,
        status_key = excluded.status_key,
        priority = excluded.priority,
        labels = excluded.labels,
        has_dates = excluded.has_dates,
        start_date = excluded.start_date,
        due_date = excluded.due_date,
        estimate_minutes = excluded.estimate_minutes,
        time_spent_seconds = excluded.time_spent_seconds,
        timer_started_at = excluded.timer_started_at,
        position = excluded.position
    where (
      public.tasks.project_id,
      public.tasks.parent_id,
      public.tasks.title,
      public.tasks.description,
      public.tasks.status_key,
      public.tasks.priority,
      public.tasks.labels,
      public.tasks.has_dates,
      public.tasks.start_date,
      public.tasks.due_date,
      public.tasks.estimate_minutes,
      public.tasks.time_spent_seconds,
      public.tasks.timer_started_at,
      public.tasks.position
    ) is distinct from (
      excluded.project_id,
      excluded.parent_id,
      excluded.title,
      excluded.description,
      excluded.status_key,
      excluded.priority,
      excluded.labels,
      excluded.has_dates,
      excluded.start_date,
      excluded.due_date,
      excluded.estimate_minutes,
      excluded.time_spent_seconds,
      excluded.timer_started_at,
      excluded.position
    )
    returning id
  )
  select coalesce(array_agg((task_data ->> 'id')::uuid), '{}'::uuid[])
  into v_task_ids
  from task_tree
  where (select count(*) from upserted) >= 0;

  delete from public.tasks
  where project_id = v_project_id
    and not (id = any(v_task_ids));

  return v_revision;
end;
$$;

revoke all on function public.save_project_snapshot(jsonb, bigint, integer)
  from public, anon, authenticated;
grant execute on function public.save_project_snapshot(jsonb, bigint, integer)
  to authenticated;
