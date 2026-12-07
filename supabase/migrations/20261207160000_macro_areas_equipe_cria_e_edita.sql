-- Aplicada em produção em 2026-12-07 (aprovada por Carlos).
-- Antes, só administradores podiam criar/editar macroáreas (policy "Admin CRUD").
-- Agora qualquer usuário logado pode criar e editar. Excluir continua só para administradores.
create policy "Equipe pode criar macroareas" on public.macro_areas for insert to authenticated with check (true);
create policy "Equipe pode editar macroareas" on public.macro_areas for update to authenticated using (true) with check (true);
