-- Fix FK violation (tasks_project_id_status_key_fkey) when columns are
-- added, reordered, renamed, or removed: upsert columns first, update tasks
-- second, and delete removed columns last.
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
  v_column_keys text[];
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

  -- 1. Upsert columns first so all target status keys exist before tasks update.
  with incoming_columns as (
    select
      column_data.value ->> 'key' as key,
      column_data.value ->> 'label' as label,
      (column_data.ordinality - 1)::integer as position
    from jsonb_array_elements(coalesce(p_project -> 'columns', '[]'::jsonb))
      with ordinality as column_data(value, ordinality)
  ),
  upserted_columns as (
    insert into public.project_columns (project_id, key, label, position)
    select v_project_id, key, label, position
    from incoming_columns
    on conflict (project_id, key) do update
    set label = excluded.label,
        position = excluded.position
    where (public.project_columns.label, public.project_columns.position)
      is distinct from (excluded.label, excluded.position)
    returning key
  )
  select coalesce(array_agg(key), '{}'::text[])
  into v_column_keys
  from incoming_columns
  where (select count(*) from upserted_columns) >= 0;

  -- 2. Upsert changed tasks and remove deleted tasks before pruning old columns.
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
      has_dates, start_date, due_date, position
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

  -- 3. Now that tasks point to valid columns, delete any removed columns.
  delete from public.project_columns
  where project_id = v_project_id
    and not (key = any(v_column_keys));

  return v_revision;
end;
$$;

revoke all on function public.save_project_snapshot(jsonb, bigint, integer)
  from public, anon, authenticated;
grant execute on function public.save_project_snapshot(jsonb, bigint, integer)
  to authenticated;
