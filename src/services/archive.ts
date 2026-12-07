import { supabase } from '../lib/supabase';
import { ArchivedKind } from '../types';

/**
 * Arquivar em vez de excluir (item A5).
 * O banco confere quem pode arquivar (gatilho guard_archive) e responde code 42501 quando não pode.
 */

const TABLE: Record<ArchivedKind, string> = {
  task: 'tasks',
  sprint: 'sprints',
  project: 'projects',
  macro_area: 'macro_areas',
  company: 'companies',
};

async function setArchived(kind: ArchivedKind, id: string, archived: boolean): Promise<void> {
  const { data, error } = await supabase
    .from(TABLE[kind])
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw Object.assign(new Error('Sem permissão.'), { code: '42501' });
}

export const archiveItem = (kind: ArchivedKind, id: string) => setArchived(kind, id, true);
export const restoreItem = (kind: ArchivedKind, id: string) => setArchived(kind, id, false);

/** Exclusão definitiva: só funciona para item já arquivado (regra do banco). */
export async function deletePermanently(kind: ArchivedKind, id: string): Promise<void> {
  const { data, error } = await supabase.from(TABLE[kind]).delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw Object.assign(new Error('Sem permissão.'), { code: '42501' });
}
