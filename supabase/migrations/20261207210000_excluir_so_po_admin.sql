-- Permissões de projetos, sprints e tarefas (item A4 do relatório; decisão de Carlos em 2026-12-07).
-- Antes: duas regras por tabela. "Permitir CRUD completo ... (true)" anulava a regra por equipe,
-- então qualquer usuário logado podia apagar qualquer projeto, sprint ou tarefa.
-- Agora: toda a equipe logada cria e edita; excluir só o administrador ou o PO da macroárea do projeto.
-- A leitura continua pela regra "Enable read access for all authenticated users" (não muda).

create or replace function public.can_delete_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
      or exists (
        select 1 from public.projects p
        join public.macro_areas m on m.id = p.macro_area_id
        where p.id = p_project_id and m.po_id = auth.uid()
      );
$$;

-- projects
drop policy if exists "Permitir CRUD completo em projetos para equipe" on public.projects;
drop policy if exists "Permissao de edicao de Projeto" on public.projects;
create policy "Equipe cria projetos" on public.projects for insert to authenticated with check (true);
create policy "Equipe edita projetos" on public.projects for update to authenticated using (true) with check (true);
create policy "PO ou admin exclui projetos" on public.projects for delete to authenticated using (public.can_delete_project(id));

-- sprints
drop policy if exists "Permitir CRUD completo em sprints para equipe" on public.sprints;
drop policy if exists "Permissao de edicao de Sprint" on public.sprints;
create policy "Equipe cria sprints" on public.sprints for insert to authenticated with check (true);
create policy "Equipe edita sprints" on public.sprints for update to authenticated using (true) with check (true);
create policy "PO ou admin exclui sprints" on public.sprints for delete to authenticated using (public.can_delete_project(project_id));

-- tasks
drop policy if exists "Permitir CRUD completo em tarefas para equipe" on public.tasks;
drop policy if exists "Permissao de edicao de Task" on public.tasks;
create policy "Equipe cria tarefas" on public.tasks for insert to authenticated with check (true);
create policy "Equipe edita tarefas" on public.tasks for update to authenticated using (true) with check (true);
create policy "PO ou admin exclui tarefas" on public.tasks for delete to authenticated
  using (public.can_delete_project((select s.project_id from public.sprints s where s.id = tasks.sprint_id)));
