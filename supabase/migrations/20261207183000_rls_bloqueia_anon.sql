-- Fecha para usuários não autenticados (anon) as tabelas que estavam abertas.
-- Usuários logados mantêm exatamente as mesmas permissões de antes.
-- O cron de sincronização do Apple Calendar usa service_role e não é afetado.

-- calendar_events: RLS estava desligado
alter table public.calendar_events enable row level security;
create policy "Equipe autenticada gerencia eventos" on public.calendar_events
  for all to authenticated using (true) with check (true);

-- Policies "for all users" passam de public (inclui anon) para authenticated
do $$
declare t text; p text;
begin
  foreach t in array array['companies','task_checklists','personal_task_checklists','task_assignees'] loop
    foreach p in array array['Enable read access for all users','Enable insert access for all users',
                             'Enable update access for all users','Enable delete access for all users'] loop
      execute format('alter policy %I on public.%I to authenticated', p, t);
    end loop;
  end loop;
end $$;
