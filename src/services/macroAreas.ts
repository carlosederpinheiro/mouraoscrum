import { supabase } from '../lib/supabase';

/**
 * Macroáreas (tabela macro_areas).
 * Com RLS, uma edição/exclusão sem permissão não gera erro, só não altera linhas:
 * nesses casos lançamos { code: '42501' } para a tela mostrar "sem permissão".
 */

export type MacroAreaFields = { name: string; po_id?: string | null };

export async function createMacroArea(fields: MacroAreaFields) {
  const { data, error } = await supabase
    .from('macro_areas')
    .insert({ name: fields.name.trim(), po_id: fields.po_id || null })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateMacroArea(id: string, fields: MacroAreaFields): Promise<void> {
  const { data, error } = await supabase
    .from('macro_areas')
    .update({ name: fields.name.trim(), po_id: fields.po_id || null })
    .eq('id', id)
    .select();
  if (error) throw error;
  if (!data || data.length === 0) throw { code: '42501' };
}

export async function deleteMacroArea(id: string): Promise<void> {
  const { data, error } = await supabase.from('macro_areas').delete().eq('id', id).select();
  if (error) throw error;
  if (!data || data.length === 0) throw { code: '42501' };
}
