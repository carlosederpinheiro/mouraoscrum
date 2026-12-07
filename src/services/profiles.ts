import { supabase } from '../lib/supabase';

/** Perfis do staff (tabela profiles). */

export type ProfileFields = {
  full_name: string;
  role: string;
  job_title?: string;
  email?: string;
  avatar_url?: string;
};

export async function updateProfile(id: string, fields: ProfileFields): Promise<void> {
  const { error } = await supabase.from('profiles').update(fields).eq('id', id);
  if (error) throw error;
}

/** Cria ou atualiza o perfil (o trigger de cadastro pode já ter criado a linha). */
export async function upsertProfile(id: string, fields: ProfileFields): Promise<void> {
  const { error } = await supabase.from('profiles').upsert({ id, ...fields });
  if (error) throw error;
}

/** Desativa ou reativa o colaborador. Não apaga nada: tarefas e histórico continuam com ele. */
export async function setProfileActive(id: string, active: boolean): Promise<void> {
  const { data, error } = await supabase.from('profiles').update({ active }).eq('id', id).select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw Object.assign(new Error('Sem permissão.'), { code: '42501' });
}
