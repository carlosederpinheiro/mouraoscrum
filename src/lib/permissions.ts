import { MacroArea, MacroAreaWithProjects, Staff } from '../types';

/** Macroárea que contém a tarefa (procura em todos os projetos e sprints). */
export const findMacroAreaOfTask = (data: MacroAreaWithProjects[] | undefined, taskId: string) =>
  (data || []).find(a => a.projects.some(p => p.sprints.some(s => s.tasks.some(t => t.id === taskId))));

/**
 * Mensagem de erro ao arquivar, restaurar ou excluir. Quando o banco recusa por falta de permissão (code 42501),
 * diz quem pode excluir: o PO da macroárea ou um administrador.
 */
export const deleteErrorMessage = (
  err: any,
  item: 'esta tarefa' | 'esta sprint' | 'este projeto' | 'esta macroárea',
  area: MacroArea | undefined,
  staff: Staff[] | undefined,
  verb: 'arquivar' | 'excluir' | 'restaurar' = 'arquivar',
): string => {
  if (err?.code === '42501') {
    const po = area?.po_id ? (staff || []).find(s => s.id === area.po_id) : undefined;
    const who = po
      ? `${po.full_name} (PO de ${area!.name}) ou um administrador`
      : 'um administrador';
    return `Você não pode ${verb} ${item}. Somente ${who} pode.`;
  }
  return `Erro ao ${verb}: ${err?.message || 'Tente novamente.'}`;
};
