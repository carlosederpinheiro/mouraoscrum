import { supabase } from '../lib/supabase';
import { Sprint } from '../types';

/** Sprints (tabela sprints). */

export type SprintFields = {
  title: string;
  start_date: string;
  end_date: string;
  status?: Sprint['status'];
};

export async function createSprint(projectId: string, fields: SprintFields): Promise<string> {
  const { data, error } = await supabase
    .from('sprints')
    .insert({ project_id: projectId, ...fields })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function updateSprint(sprintId: string, fields: SprintFields): Promise<void> {
  const { error } = await supabase.from('sprints').update(fields).eq('id', sprintId);
  if (error) throw error;
}

export async function deleteSprint(sprintId: string): Promise<void> {
  const { error } = await supabase.from('sprints').delete().eq('id', sprintId);
  if (error) throw error;
}
