import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { setProfileActive } from '../services/profiles';
import { MacroAreaWithProjects, Company, Staff, Task, ArchivedItem } from '../types';
import { toast } from 'sonner';
import { useConfirm } from './useConfirm';
import { mapStatusFromDB } from '../lib/utils';

/** Ordem alfabética (ignora acentos, maiúsculas e espaços no começo do nome). */
const sortCompanies = (list: Company[]) =>
  [...list].sort((a, b) => (a.name || '').trim().localeCompare((b.name || '').trim(), 'pt-BR', { sensitivity: 'base', numeric: true }));

export function useScrumData() {
  const { confirm } = useConfirm();
  const [data, setData] = useState<MacroAreaWithProjects[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  /** Todos os colaboradores, inclusive desativados (para a tela Time / Staff). */
  const [allStaff, setAllStaff] = useState<Staff[]>([]);
  /** Itens arquivados (tela Arquivados). */
  const [archivedItems, setArchivedItems] = useState<ArchivedItem[]>([]);

  const [personalTasks, setPersonalTasks] = useState<Task[]>([]);

  const fetchData = useCallback(async () => {
    try {
      const [
        { data: macroAreas },
        { data: projectsTable },
        { data: sprintsTable },
        { data: tasksTable },
        { data: companiesTable },
        { data: profilesTable },
        { data: projectMembersTable },
        { data: taskAssigneesTable },
        { data: personalTasksTable },
        { data: taskChecklistsTable },
        { data: personalTaskChecklistsTable }
      ] = await Promise.all([
        supabase.from('macro_areas').select('*').order('name'),
        supabase.from('projects').select('*').order('name'),
        supabase.from('sprints').select('*').order('title'),
        supabase.from('tasks').select('*').order('title'),
        supabase.from('companies').select('*').order('name'),
        supabase.from('profiles').select('*').order('full_name'),
        supabase.from('project_members').select('*'),
        supabase.from('task_assignees').select('*'),
        supabase.from('personal_tasks').select('*').order('due_date', { ascending: true }),
        supabase.from('task_checklists').select('*').order('created_at', { ascending: true }),
        supabase.from('personal_task_checklists').select('*').order('created_at', { ascending: true })
      ]);

      if (macroAreas && projectsTable && sprintsTable && tasksTable) {
        // Itens arquivados saem das telas, mas continuam no banco (tela Arquivados).
        const isArchived = (row: { archived_at?: string | null }) => !!row.archived_at;
        const profileName = (id?: string | null) => (profilesTable || []).find(p => p.id === id)?.full_name;
        const archived: ArchivedItem[] = [];
        macroAreas.filter(isArchived).forEach(ma => archived.push({
          kind: 'macro_area', id: ma.id, title: ma.name, context: 'Macroárea',
          archived_at: ma.archived_at, archived_by_name: profileName(ma.archived_by), macroArea: ma,
        }));
        projectsTable.filter(isArchived).forEach(p => {
          const ma = macroAreas.find(m => m.id === p.macro_area_id);
          archived.push({ kind: 'project', id: p.id, title: p.name, context: ma?.name || '',
            archived_at: p.archived_at, archived_by_name: profileName(p.archived_by), macroArea: ma });
        });
        sprintsTable.filter(isArchived).forEach(sp => {
          const p = projectsTable.find(x => x.id === sp.project_id);
          const ma = macroAreas.find(m => m.id === p?.macro_area_id);
          archived.push({ kind: 'sprint', id: sp.id, title: sp.title, context: [ma?.name, p?.name].filter(Boolean).join(' › '),
            archived_at: sp.archived_at, archived_by_name: profileName(sp.archived_by), macroArea: ma });
        });
        tasksTable.filter(isArchived).forEach(t => {
          const sp = sprintsTable.find(x => x.id === t.sprint_id);
          const p = projectsTable.find(x => x.id === sp?.project_id);
          const ma = macroAreas.find(m => m.id === p?.macro_area_id);
          archived.push({ kind: 'task', id: t.id, title: t.title, context: [ma?.name, p?.name, sp?.title].filter(Boolean).join(' › '),
            archived_at: t.archived_at, archived_by_name: profileName(t.archived_by), macroArea: ma });
        });
        (companiesTable || []).filter(isArchived).forEach(c => archived.push({
          kind: 'company', id: c.id, title: c.name, context: 'Empresa / Cliente',
          archived_at: c.archived_at, archived_by_name: profileName(c.archived_by),
        }));
        archived.sort((a, b) => b.archived_at.localeCompare(a.archived_at));
        setArchivedItems(archived);

        const enrichedData: MacroAreaWithProjects[] = macroAreas.filter(ma => !isArchived(ma)).map(ma => ({
          ...ma,
          projects: (projectsTable || [])
            .filter(p => p.macro_area_id === ma.id && !p.archived_at)
            .map(p => ({
              ...p,
              staff_ids: (projectMembersTable || [])
                .filter(pm => pm.project_id === p.id)
                .map(pm => pm.profile_id),
              sprints: (sprintsTable || [])
                .filter(s => s.project_id === p.id && !s.archived_at)
                .map(s => ({
                  ...s,
                  tasks: (tasksTable || []).filter(t => t.sprint_id === s.id && !t.archived_at).map(t => {
                    const taskAssigneeRows = (taskAssigneesTable || []).filter(ta => ta.task_id === t.id);
                    const assignee_ids = taskAssigneeRows.map(ta => ta.profile_id);
                    const assignees = taskAssigneeRows
                      .map(ta => {
                        const profile = (profilesTable || []).find(p => p.id === ta.profile_id);
                        return profile ? profile.full_name : ta.profile_id;
                      });

                    const taskChecklists = (taskChecklistsTable || []).filter(c => c.task_id === t.id);
                    const company = t.company_id ? (companiesTable || []).find(c => c.id === t.company_id) : undefined;

                    return {
                      ...t,
                      status: mapStatusFromDB(t.status),
                      assignees,
                      assignee_ids,
                      checklists: taskChecklists,
                      companyName: company ? company.name : undefined,
                      macroAreaTitle: ma.name
                    };
                  })
                }))
            }))
        }));
        setData(enrichedData);
      }

      if (companiesTable) {
        setCompanies(sortCompanies(companiesTable.filter(c => !c.archived_at)));
      }
      if (profilesTable) {
        const secureProfiles = profilesTable.map(p => ({
          ...p,
          avatar_url: p.avatar_url?.replace('http://', 'https://')
        }));
        setAllStaff(secureProfiles);
        setStaff(secureProfiles.filter(p => p.active !== false));
      }
      
      if (personalTasksTable) {
        const enrichedPersonalTasks = personalTasksTable.map(pt => {
           const profile = (profilesTable || []).find(p => p.id === pt.profile_id);
           const personalChecklists = (personalTaskChecklistsTable || []).filter(c => c.personal_task_id === pt.id);
           return {
             ...pt,
             assignees: profile ? [profile.full_name] : [],
             assignee_ids: pt.profile_id ? [pt.profile_id] : [],
             checklists: personalChecklists.map(c => ({...c, task_id: pt.id})) // Map to expected shape
           };
        });
        setPersonalTasks(enrichedPersonalTasks);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    }
  }, []);

  /** Desativa o colaborador: some das listas de escolha, mas tarefas e histórico continuam. */
  const handleDeleteStaff = async (id: string) => {
    const confirmed = await confirm({
      title: 'Desativar Colaborador',
      message: 'O colaborador deixa de aparecer nas listas de escolha. As tarefas e o histórico dele continuam. Dá para reativar depois.'
    });
    if (confirmed) {
      try {
        await setProfileActive(id, false);
        await fetchData();
        toast.success('Colaborador desativado.');
      } catch (err: any) {
        toast.error(err?.code === '42501' ? 'Só um administrador pode desativar colaboradores.' : 'Erro ao desativar: ' + (err.message || 'Tente novamente.'));
      }
    }
  };

  const handleReactivateStaff = async (id: string) => {
    try {
      await setProfileActive(id, true);
      await fetchData();
      toast.success('Colaborador reativado.');
    } catch (err: any) {
      toast.error(err?.code === '42501' ? 'Só um administrador pode reativar colaboradores.' : 'Erro ao reativar: ' + (err.message || 'Tente novamente.'));
    }
  };

  const handleUpdateStaff = async (updatedStaff: Staff[]) => {
    setStaff(updatedStaff);
  };

  return {
    data,
    setData,
    companies,
    // Toda atualização da lista (criar, editar, arquivar) mantém a ordem alfabética.
    setCompanies: (list: Company[]) => setCompanies(sortCompanies(list)),
    staff,
    setStaff,
    personalTasks,
    setPersonalTasks,
    fetchData,
    handleDeleteStaff,
    handleReactivateStaff,
    allStaff,
    archivedItems,
    handleUpdateStaff
  };
}
