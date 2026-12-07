import { supabase } from '../lib/supabase';
import { mapStatusToDB } from '../lib/utils';
import { TaskPriority, TaskStatus } from '../types';

/**
 * Acesso a tarefas corporativas (tabelas tasks, task_assignees, task_checklists).
 * Todas as funções lançam erro quando o Supabase falha; a tela decide a mensagem.
 */

export type ChecklistInput = { title: string; is_completed: boolean };

export type TaskFields = {
  title: string;
  priority: TaskPriority;
  status?: TaskStatus;
  due_date?: string | null;
  sprint_id?: string;
  company_id?: string | null;
};

const toRow = (fields: Partial<TaskFields>) => {
  const row: Record<string, unknown> = {};
  if (fields.title !== undefined) row.title = fields.title;
  if (fields.priority !== undefined) row.priority = fields.priority;
  if (fields.status !== undefined) row.status = mapStatusToDB(fields.status);
  if (fields.due_date !== undefined) row.due_date = fields.due_date || null;
  if (fields.sprint_id !== undefined) row.sprint_id = fields.sprint_id;
  if (fields.company_id !== undefined) row.company_id = fields.company_id || null;
  return row;
};

export async function createTask(fields: TaskFields): Promise<string> {
  const { data, error } = await supabase
    .from('tasks')
    .insert(toRow({ status: 'todo', ...fields }))
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function updateTask(taskId: string, fields: Partial<TaskFields>): Promise<void> {
  const { error } = await supabase.from('tasks').update(toRow(fields)).eq('id', taskId);
  if (error) throw error;
}

export async function updateTaskStatus(taskId: string, status: TaskStatus): Promise<void> {
  await updateTask(taskId, { status });
}

export async function deleteTask(taskId: string): Promise<void> {
  const { data, error } = await supabase.from('tasks').delete().eq('id', taskId).select('id');
  if (error) throw error;
  // Com RLS, quem não tem permissão não recebe erro: a linha só não é apagada.
  if (!data || data.length === 0) throw Object.assign(new Error('Só o PO da macroárea ou um administrador pode excluir.'), { code: '42501' });
}

/** Substitui todos os responsáveis da tarefa pelos IDs informados. */
export async function setTaskAssignees(taskId: string, profileIds: string[]): Promise<void> {
  const { error: deleteError } = await supabase.from('task_assignees').delete().eq('task_id', taskId);
  if (deleteError) throw deleteError;
  if (profileIds.length === 0) return;
  const { error } = await supabase
    .from('task_assignees')
    .insert(profileIds.map(profile_id => ({ task_id: taskId, profile_id })));
  if (error) throw error;
}

/** Substitui o checklist inteiro da tarefa. */
export async function replaceTaskChecklists(taskId: string, items: ChecklistInput[]): Promise<void> {
  const { error: deleteError } = await supabase.from('task_checklists').delete().eq('task_id', taskId);
  if (deleteError) throw deleteError;
  if (items.length === 0) return;
  const { error } = await supabase
    .from('task_checklists')
    .insert(items.map(c => ({ task_id: taskId, title: c.title, is_completed: c.is_completed })));
  if (error) throw error;
}
