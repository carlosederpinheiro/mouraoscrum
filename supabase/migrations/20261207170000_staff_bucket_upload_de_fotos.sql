-- Aplicada em produção em 2026-12-07 (aprovada por Carlos).
-- Upload de fotos de perfil no bucket "Staff" (pasta avatars/<id do perfil>/).
-- Cada usuário logado envia/troca/apaga só a própria pasta; administradores, qualquer pasta.
-- A leitura já é pública (bucket público). Não afeta outros buckets.
create policy "Staff: enviar a propria foto ou admin" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'Staff' and (storage.foldername(name))[1] = 'avatars'
    and ((storage.foldername(name))[2] = auth.uid()::text or public.is_admin()));

create policy "Staff: atualizar a propria foto ou admin" on storage.objects
  for update to authenticated
  using (bucket_id = 'Staff' and (storage.foldername(name))[1] = 'avatars'
    and ((storage.foldername(name))[2] = auth.uid()::text or public.is_admin()))
  with check (bucket_id = 'Staff' and (storage.foldername(name))[1] = 'avatars'
    and ((storage.foldername(name))[2] = auth.uid()::text or public.is_admin()));

create policy "Staff: apagar a propria foto ou admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'Staff' and (storage.foldername(name))[1] = 'avatars'
    and ((storage.foldername(name))[2] = auth.uid()::text or public.is_admin()));

create policy "Staff: listar fotos" on storage.objects
  for select to authenticated
  using (bucket_id = 'Staff');
