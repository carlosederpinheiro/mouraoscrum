-- Item A5 do relatório: proteger o histórico (arquivar em vez de apagar). 2026-12-07.
-- Só ACRESCENTA colunas, uma função e gatilhos; nenhum dado existente é alterado.
--
-- Regras:
--  * Tarefa, sprint, projeto, macroárea e empresa ganham archived_at / archived_by.
--  * Arquivar ou restaurar tarefa/sprint/projeto: só admin ou PO da macroárea (mesma regra de excluir).
--  * Arquivar ou restaurar macroárea: só admin ou o PO dela.
--  * Arquivar ou restaurar empresa: qualquer usuário logado (como editar empresa hoje).
--  * Exclusão definitiva de tarefa/sprint/projeto só depois de arquivar (e só admin ou PO).
--  * Colaborador: profiles.active; desativar em vez de excluir.

alter table public.macro_areas add column if not exists archived_at timestamptz;
alter table public.macro_areas add column if not exists archived_by uuid references public.profiles(id) on delete set null;
alter table public.projects    add column if not exists archived_at timestamptz;
alter table public.projects    add column if not exists archived_by uuid references public.profiles(id) on delete set null;
alter table public.sprints     add column if not exists archived_at timestamptz;
alter table public.sprints     add column if not exists archived_by uuid references public.profiles(id) on delete set null;
alter table public.tasks       add column if not exists archived_at timestamptz;
alter table public.tasks       add column if not exists archived_by uuid references public.profiles(id) on delete set null;
alter table public.companies   add column if not exists archived_at timestamptz;
alter table public.companies   add column if not exists archived_by uuid references public.profiles(id) on delete set null;
alter table public.profiles    add column if not exists active boolean not null default true;

-- Quem pode arquivar: confere a permissão e registra quem arquivou.
create or replace function public.guard_archive()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid;
  v_ok boolean;
begin
  if new.archived_at is not distinct from old.archived_at then
    return new;
  end if;

  if tg_table_name = 'projects' then
    v_ok := public.can_delete_project(new.id);
  elsif tg_table_name = 'sprints' then
    v_ok := public.can_delete_project(new.project_id);
  elsif tg_table_name = 'tasks' then
    select s.project_id into v_project from public.sprints s where s.id = new.sprint_id;
    v_ok := public.can_delete_project(v_project);
  elsif tg_table_name = 'macro_areas' then
    v_ok := new.po_id = auth.uid()
         or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
  else
    v_ok := true;
  end if;

  -- auth.uid() nulo = chamada interna (service_role / SQL Editor): permitido.
  if auth.uid() is not null and not coalesce(v_ok, false) then
    raise exception 'Sem permissão para arquivar ou restaurar.' using errcode = '42501';
  end if;

  new.archived_by := case when new.archived_at is null then null else auth.uid() end;
  return new;
end;
$$;

drop trigger if exists guard_archive on public.projects;
drop trigger if exists guard_archive on public.sprints;
drop trigger if exists guard_archive on public.tasks;
drop trigger if exists guard_archive on public.macro_areas;
drop trigger if exists guard_archive on public.companies;
create trigger guard_archive before update of archived_at on public.projects    for each row execute function public.guard_archive();
create trigger guard_archive before update of archived_at on public.sprints     for each row execute function public.guard_archive();
create trigger guard_archive before update of archived_at on public.tasks       for each row execute function public.guard_archive();
create trigger guard_archive before update of archived_at on public.macro_areas for each row execute function public.guard_archive();
create trigger guard_archive before update of archived_at on public.companies   for each row execute function public.guard_archive();

-- Exclusão definitiva só de item já arquivado.
drop policy if exists "PO ou admin exclui projetos" on public.projects;
drop policy if exists "PO ou admin exclui sprints" on public.sprints;
drop policy if exists "PO ou admin exclui tarefas" on public.tasks;
create policy "PO ou admin exclui projetos arquivados" on public.projects for delete to authenticated
  using (archived_at is not null and public.can_delete_project(id));
create policy "PO ou admin exclui sprints arquivadas" on public.sprints for delete to authenticated
  using (archived_at is not null and public.can_delete_project(project_id));
create policy "PO ou admin exclui tarefas arquivadas" on public.tasks for delete to authenticated
  using (archived_at is not null and public.can_delete_project((select s.project_id from public.sprints s where s.id = tasks.sprint_id)));
