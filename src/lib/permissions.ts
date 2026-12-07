import { MacroArea, MacroAreaWithProjects, Staff } from '../types';

/** Macroárea que contém a tarefa (procura em todos os projetos e sprints). */
export const findMacroAreaOfTask = (data: MacroAreaWithProjects[] | undefined, taskId: string) =>
  (data || []).find(a => a.projects.some(p => p.sprints.some(s => s.tasks.some(t => t.id === taskId))));

/**
 * Mensagem de erro ao excluir. Quando o banco recusa por falta de permissão (code 42501),
 * diz quem pode excluir: o PO da macroárea ou um administrador.
 */
export const deleteErrorMessage = (
  err: any,
  item: 'esta tarefa' | 'esta sprint' | 'este projeto',
  area: MacroArea | undefined,
  staff: Staff[] | undefined,
): string => {
  if (err?.code === '42501') {
    const po = area?.po_id ? (staff || []).find(s => s.id === area.po_id) : undefined;
    const who = po
      ? `${po.full_name} (PO de ${area!.name}) ou um administrador`
      : 'um administrador';
    return `Você não pode excluir ${item}. Somente ${who} pode.`;
  }
  return `Erro ao excluir: ${err?.message || 'Tente novamente.'}`;
};
