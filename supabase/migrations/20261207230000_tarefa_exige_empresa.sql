-- Item A10 do relatório: toda tarefa da equipe é de alguma empresa cliente (decisão de Carlos, 2026-12-07).
-- Vale para tarefa NOVA e para quem tentar APAGAR a empresa de uma tarefa.
-- As tarefas antigas que ainda estão sem empresa continuam funcionando (mover no quadro, editar etc.)
-- até alguém preencher a empresa; o quadro mostra o selo "SEM EMPRESA" nelas.
-- Atividades pessoais (personal_tasks) não mudam: empresa continua opcional.

create or replace function public.tarefa_exige_empresa()
returns trigger
language plpgsql
as $$
begin
  if new.company_id is null and (tg_op = 'INSERT' or old.company_id is not null) then
    raise exception 'Toda tarefa precisa de uma empresa (cliente).' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists tarefa_exige_empresa on public.tasks;
create trigger tarefa_exige_empresa
  before insert or update of company_id on public.tasks
  for each row execute function public.tarefa_exige_empresa();
