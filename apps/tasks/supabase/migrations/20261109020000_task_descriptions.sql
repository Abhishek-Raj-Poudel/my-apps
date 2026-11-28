alter table public.tasks
  add column if not exists labels text[] not null default '{}',
  add column if not exists description text not null default '',
  add column if not exists has_dates boolean not null default true;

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
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_expected_revision is null then
    insert into public.projects (id, owner_id, name, is_default, sort_order)
    values (
      v_project_id,
      v_user_id,
      p_project ->> 'name',
      coalesce((p_project ->> 'isDefault')::boolean, false),
      p_sort_order
    )
    returning revision into v_revision;
  else
    update public.projects
    set name = p_project ->> 'name',
        is_default = coalesce((p_project ->> 'isDefault')::boolean, false),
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

  delete from public.tasks where project_id = v_project_id;
  delete from public.project_columns where project_id = v_project_id;

  insert into public.project_columns (project_id, key, label, position)
  select
    v_project_id,
    column_data.value ->> 'key',
    column_data.value ->> 'label',
    (column_data.ordinality - 1)::integer
  from jsonb_array_elements(coalesce(p_project -> 'columns', '[]'::jsonb))
    with ordinality as column_data(value, ordinality);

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
  )
  insert into public.tasks (
    id, project_id, parent_id, title, description, status_key, priority, labels,
    has_dates,
    start_date, due_date, position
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
  order by depth, position;

  return v_revision;
end;
$$;

revoke all on function public.save_project_snapshot(jsonb, bigint, integer)
  from public, anon, authenticated;
grant execute on function public.save_project_snapshot(jsonb, bigint, integer)
  to authenticated;
