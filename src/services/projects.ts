import { supabase } from '../lib/supabase';

/** Projetos (tabelas projects e project_members). */

export type ProjectFields = { name: string; company_id?: string | null };

export async function createProject(macroAreaId: string, fields: ProjectFields): Promise<string> {
  const { data, error } = await supabase
    .from('projects')
    .insert({ macro_area_id: macroAreaId, name: fields.name, company_id: fields.company_id || null })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function updateProject(projectId: string, fields: ProjectFields): Promise<void> {
  const { error } = await supabase
    .from('projects')
    .update({ name: fields.name, company_id: fields.company_id || null })
    .eq('id', projectId);
  if (error) throw error;
}

export async function deleteProject(projectId: string): Promise<void> {
  const { data, error } = await supabase.from('projects').delete().eq('id', projectId).select('id');
  if (error) throw error;
  // Com RLS, quem não tem permissão não recebe erro: a linha só não é apagada.
  if (!data || data.length === 0) throw Object.assign(new Error('Só o PO da macroárea ou um administrador pode excluir.'), { code: '42501' });
}

/** Substitui a equipe do projeto pelos IDs informados. */
export async function setProjectMembers(projectId: string, profileIds: string[]): Promise<void> {
  const { error: deleteError } = await supabase.from('project_members').delete().eq('project_id', projectId);
  if (deleteError) throw deleteError;
  if (profileIds.length === 0) return;
  const { error } = await supabase
    .from('project_members')
    .insert(profileIds.map(profile_id => ({ project_id: projectId, profile_id })));
  if (error) throw error;
}
