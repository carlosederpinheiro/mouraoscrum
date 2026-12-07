-- Nova sincronização Apple Calendar (iCloud) <-> calendar_events.
-- Substitui o Database Webhook "sync-to-apple-calendar" (Vercel) e o GitHub Action de 30 min.
--
-- Segredos ficam no Vault do banco (não vão para o repositório):
--   * calendar_sync_secret: gerado aqui, aleatório; autentica as chamadas do banco para a função
-- Credenciais do iCloud ficam nos segredos da Edge Function: APPLE_EMAIL e APPLE_APP_PASSWORD.

-- 1) Colunas de controle em calendar_events ------------------------------------------------------
alter table public.calendar_events
  add column if not exists href text,           -- endereço do arquivo .ics no iCloud
  add column if not exists ical_uid text,       -- UID do evento no iCloud
  add column if not exists recurrence_id text;  -- ocorrência de evento repetido (ex.: 20261020T130000Z)
create index if not exists calendar_events_href_idx on public.calendar_events (href);

-- 2) Tabelas internas da sincronização (só a função acessa) ------------------------------------
create table if not exists public.calendar_sync_state (
  id int primary key default 1 check (id = 1),
  calendar_url text,
  ctag text,
  sync_token text,
  last_pull_at timestamptz,
  last_full_sync_at timestamptz,
  last_error text,
  last_error_at timestamptz,
  lock_until timestamptz
);
insert into public.calendar_sync_state (id) values (1) on conflict do nothing;

create table if not exists public.calendar_sync_resources (
  href text primary key,
  etag text,
  ical_uid text,
  recurring boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.calendar_sync_queue (
  event_id text primary key,
  op text not null check (op in ('upsert', 'delete')),
  old_row jsonb,
  version bigint not null default 1,
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now()
);

alter table public.calendar_sync_state enable row level security;
alter table public.calendar_sync_resources enable row level security;
alter table public.calendar_sync_queue enable row level security;
-- A equipe pode ver quando foi a última sincronização (indicador na Agenda).
drop policy if exists "Equipe autenticada vê estado da sincronização" on public.calendar_sync_state;
create policy "Equipe autenticada vê estado da sincronização" on public.calendar_sync_state
  for select to authenticated using (true);
revoke all on public.calendar_sync_state, public.calendar_sync_resources, public.calendar_sync_queue from anon;
revoke insert, update, delete on public.calendar_sync_state from authenticated;
revoke all on public.calendar_sync_resources, public.calendar_sync_queue from authenticated;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'calendar_sync_secret')
where not exists (select 1 from vault.secrets where name = 'calendar_sync_secret');

create or replace function public.calendar_sync_check_secret(p_secret text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from vault.decrypted_secrets where name = 'calendar_sync_secret' and decrypted_secret = p_secret
  );
$$;

-- 3) Disparo da Edge Function ----------------------------------------------------------------------
create or replace function public.calendar_sync_kick(p_mode text default 'push')
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'calendar_sync_secret';
  if v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := 'https://enamvoamthbfimtsvgqa.supabase.co/functions/v1/calendar-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', v_secret),
    body := jsonb_build_object('mode', p_mode),
    timeout_milliseconds := 5000
  );
end;
$$;

-- 4) Fila: toda gravação feita pelo sistema vai para o iCloud ------------------------------------
-- As gravações feitas pela própria sincronização ligam app.calendar_sync = 'on' e não entram na fila.
-- Gravações com a chave de serviço (scripts, rotina antiga do GitHub) também não: só o que a
-- equipe faz pelo sistema vai para o iCloud.
create or replace function public.calendar_sync_enqueue()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(current_setting('app.calendar_sync', true), '') = 'on'
     or coalesce(auth.role(), '') = 'service_role' then
    return null;
  end if;

  if tg_op = 'DELETE' then
    insert into public.calendar_sync_queue (event_id, op, old_row)
    values (old.id, 'delete', to_jsonb(old))
    on conflict (event_id) do update
      set op = 'delete', old_row = excluded.old_row, version = calendar_sync_queue.version + 1,
          attempts = 0, next_attempt_at = now(), last_error = null;
    return null;
  end if;

  if tg_op = 'UPDATE' and (new.title, new.description, new.location, new.start_time, new.end_time, new.all_day)
     is not distinct from (old.title, old.description, old.location, old.start_time, old.end_time, old.all_day) then
    return null;
  end if;

  insert into public.calendar_sync_queue (event_id, op)
  values (new.id, 'upsert')
  on conflict (event_id) do update
    set op = 'upsert', version = calendar_sync_queue.version + 1,
        attempts = 0, next_attempt_at = now(), last_error = null;
  return null;
end;
$$;

create or replace function public.calendar_sync_after_statement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(current_setting('app.calendar_sync', true), '') <> 'on'
     and coalesce(auth.role(), '') <> 'service_role' then
    perform public.calendar_sync_kick('push');
  end if;
  return null;
end;
$$;

drop trigger if exists "sync-to-apple-calendar" on public.calendar_events;
drop trigger if exists calendar_sync_enqueue on public.calendar_events;
drop trigger if exists calendar_sync_kick on public.calendar_events;
create trigger calendar_sync_enqueue
  after insert or update or delete on public.calendar_events
  for each row execute function public.calendar_sync_enqueue();
create trigger calendar_sync_kick
  after insert or update or delete on public.calendar_events
  for each statement execute function public.calendar_sync_after_statement();

-- 5) Funções usadas pela Edge Function (somente service_role) ------------------------------------
create or replace function public.calendar_sync_lock(p_seconds int)
returns boolean
language sql
set search_path = public
as $$
  with upd as (
    update public.calendar_sync_state
       set lock_until = now() + make_interval(secs => p_seconds)
     where id = 1 and (lock_until is null or lock_until < now())
    returning 1
  )
  select exists (select 1 from upd);
$$;

create or replace function public.calendar_sync_unlock()
returns void
language sql
set search_path = public
as $$
  update public.calendar_sync_state set lock_until = null where id = 1;
$$;

-- Grava no banco o conteúdo de um arquivo .ics do iCloud (uma linha por ocorrência).
-- Linhas com envio pendente na fila não são sobrescritas: a edição feita no sistema vence.
create or replace function public.calendar_sync_apply(
  p_href text, p_etag text, p_uid text, p_recurring boolean, p_rows jsonb
)
returns void
language plpgsql
set search_path = public
as $$
begin
  perform set_config('app.calendar_sync', 'on', true);

  insert into public.calendar_sync_resources (href, etag, ical_uid, recurring, updated_at)
  values (p_href, p_etag, p_uid, p_recurring, now())
  on conflict (href) do update
    set etag = excluded.etag, ical_uid = excluded.ical_uid, recurring = excluded.recurring, updated_at = now();

  delete from public.calendar_events e
   where e.href = p_href
     and not exists (select 1 from jsonb_array_elements(p_rows) r where r->>'id' = e.id)
     and not exists (select 1 from public.calendar_sync_queue q where q.event_id = e.id);

  insert into public.calendar_events as e
    (id, title, description, location, start_time, end_time, all_day, calendar_name, status, source,
     href, ical_uid, recurrence_id, updated_at)
  select r->>'id', r->>'title', r->>'description', r->>'location',
         (r->>'start_time')::timestamptz, (r->>'end_time')::timestamptz, (r->>'all_day')::boolean,
         'Mourão Consultoria Econômica', 'CONFIRMED', 'apple',
         p_href, r->>'ical_uid', r->>'recurrence_id', now()
    from jsonb_array_elements(p_rows) r
   where not exists (select 1 from public.calendar_sync_queue q where q.event_id = r->>'id')
  on conflict (id) do update
    set title = excluded.title, description = excluded.description, location = excluded.location,
        start_time = excluded.start_time, end_time = excluded.end_time, all_day = excluded.all_day,
        href = excluded.href, ical_uid = excluded.ical_uid, recurrence_id = excluded.recurrence_id,
        updated_at = now()
    where (e.title, e.description, e.location, e.start_time, e.end_time, e.all_day, e.href, e.ical_uid, e.recurrence_id)
          is distinct from
          (excluded.title, excluded.description, excluded.location, excluded.start_time, excluded.end_time,
           excluded.all_day, excluded.href, excluded.ical_uid, excluded.recurrence_id);
end;
$$;

-- Arquivos apagados no iCloud.
create or replace function public.calendar_sync_remove(p_hrefs text[])
returns void
language plpgsql
set search_path = public
as $$
begin
  perform set_config('app.calendar_sync', 'on', true);
  delete from public.calendar_events e
   where e.href = any (p_hrefs)
     and not exists (select 1 from public.calendar_sync_queue q where q.event_id = e.id);
  delete from public.calendar_sync_resources where href = any (p_hrefs);
end;
$$;

-- Depois de uma releitura completa: remove o que não existe mais no iCloud dentro da janela
-- e as linhas antigas sem endereço (importadas pela sincronização anterior).
create or replace function public.calendar_sync_full_cleanup(p_hrefs text[], p_from timestamptz, p_to timestamptz)
returns void
language plpgsql
set search_path = public
as $$
begin
  perform set_config('app.calendar_sync', 'on', true);
  delete from public.calendar_events e
   where not exists (select 1 from public.calendar_sync_queue q where q.event_id = e.id)
     and (
       e.href is null
       or (not (e.href = any (p_hrefs)) and e.start_time < p_to and e.end_time >= p_from)
     );
end;
$$;

-- Liga uma linha criada no sistema ao arquivo .ics recém-criado no iCloud.
create or replace function public.calendar_sync_link(p_id text, p_href text, p_uid text, p_etag text)
returns void
language plpgsql
set search_path = public
as $$
begin
  perform set_config('app.calendar_sync', 'on', true);
  update public.calendar_events set href = p_href, ical_uid = p_uid where id = p_id;
  insert into public.calendar_sync_resources (href, etag, ical_uid, recurring, updated_at)
  values (p_href, p_etag, p_uid, false, now())
  on conflict (href) do update set etag = excluded.etag, updated_at = now();
end;
$$;

create or replace function public.calendar_sync_set_etag(p_href text, p_etag text)
returns void
language sql
set search_path = public
as $$
  update public.calendar_sync_resources set etag = p_etag, updated_at = now() where href = p_href;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'calendar_sync_kick(text)', 'calendar_sync_lock(int)', 'calendar_sync_unlock()',
    'calendar_sync_apply(text,text,text,boolean,jsonb)', 'calendar_sync_remove(text[])',
    'calendar_sync_full_cleanup(text[],timestamptz,timestamptz)', 'calendar_sync_link(text,text,text,text)',
    'calendar_sync_set_etag(text,text)', 'calendar_sync_enqueue()', 'calendar_sync_after_statement()',
    'calendar_sync_check_secret(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', fn);
  end loop;
  foreach fn in array array[
    'calendar_sync_lock(int)', 'calendar_sync_unlock()',
    'calendar_sync_apply(text,text,text,boolean,jsonb)', 'calendar_sync_remove(text[])',
    'calendar_sync_full_cleanup(text[],timestamptz,timestamptz)', 'calendar_sync_link(text,text,text,text)',
    'calendar_sync_set_etag(text,text)', 'calendar_sync_check_secret(text)'
  ] loop
    execute format('grant execute on function public.%s to service_role', fn);
  end loop;
end;
$$;

-- 6) Agendamento: checa o iCloud a cada 30 s e limpa o histórico do agendador uma vez por dia -----
select cron.unschedule(jobid) from cron.job where jobname in ('calendar-sync', 'calendar-sync-cleanup');
select cron.schedule('calendar-sync', '30 seconds', $$select public.calendar_sync_kick('cron')$$);
select cron.schedule(
  'calendar-sync-cleanup',
  '17 6 * * *',
  $$delete from cron.job_run_details
     where jobid in (select jobid from cron.job where jobname in ('calendar-sync', 'calendar-sync-cleanup'))
       and end_time < now() - interval '1 day'$$
);
