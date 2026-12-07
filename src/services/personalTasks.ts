import { supabase } from '../lib/supabase';
import { TaskPriority, TaskStatus } from '../types';
import { ChecklistInput } from './tasks';

/**
 * Acesso a atividades pessoais (tabelas personal_tasks e personal_task_checklists).
 * O status aqui é gravado como no app ('todo', 'in-progress'...), diferente das tarefas corporativas.
 */

export type PersonalTaskFields = {
  title: string;
  priority: TaskPriority;
  due_date?: string | null;
  company_id?: string | null;
};

const toRow = (fields: Partial<PersonalTaskFields>) => {
  const row: Record<string, unknown> = {};
  if (fields.title !== undefined) row.title = fields.title;
  if (fields.priority !== undefined) row.priority = fields.priority;
  if (fields.due_date !== undefined) row.due_date = fields.due_date || null;
  if (fields.company_id !== undefined) row.company_id = fields.company_id || null;
  return row;
};

export async function createPersonalTask(profileId: string, fields: PersonalTaskFields): Promise<string> {
  const { data, error } = await supabase
    .from('personal_tasks')
    .insert({ profile_id: profileId, status: 'todo', ...toRow(fields) })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function updatePersonalTask(taskId: string, fields: Partial<PersonalTaskFields>): Promise<void> {
  const { error } = await supabase.from('personal_tasks').update(toRow(fields)).eq('id', taskId);
  if (error) throw error;
}

export async function updatePersonalTaskStatus(taskId: string, status: TaskStatus): Promise<void> {
  const { error } = await supabase.from('personal_tasks').update({ status }).eq('id', taskId);
  if (error) throw error;
}

export async function deletePersonalTask(taskId: string): Promise<void> {
  const { error } = await supabase.from('personal_tasks').delete().eq('id', taskId);
  if (error) throw error;
}

/** Substitui o checklist inteiro da atividade pessoal. */
export async function replacePersonalTaskChecklists(taskId: string, items: ChecklistInput[]): Promise<void> {
  const { error: deleteError } = await supabase.from('personal_task_checklists').delete().eq('personal_task_id', taskId);
  if (deleteError) throw deleteError;
  if (items.length === 0) return;
  const { error } = await supabase
    .from('personal_task_checklists')
    .insert(items.map(c => ({ personal_task_id: taskId, title: c.title, is_completed: c.is_completed })));
  if (error) throw error;
}
