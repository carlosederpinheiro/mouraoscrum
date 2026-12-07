-- Status de sprint: a tela passa a usar os mesmos valores do enum do banco
-- (planejamento, ativa, concluida). Falta só "cancelada", adicionado aqui.
-- Operação aditiva: não altera nenhuma sprint existente.
alter type public.sprint_status add value if not exists 'cancelada';
