import { useMemo } from 'react';
import { Company, EnrichedTask, MacroAreaWithProjects, Project } from '../types';

/** Busca do topo: projetos, empresas e tarefas que contêm o texto digitado. */
export function useGlobalSearch(searchQuery: string, data: MacroAreaWithProjects[], companies: Company[]) {
  return useMemo(() => {
    if (!searchQuery.trim()) return { projects: [], companies: [], tasks: [] };
    const query = searchQuery.toLowerCase();
    
    const matchedProjects: { project: Project, macroArea: MacroAreaWithProjects }[] = [];
    const matchedTasks: { task: EnrichedTask, project: Project, macroArea: MacroAreaWithProjects }[] = [];
    
    data.forEach(ma => {
      ma.projects.forEach(p => {
        if (p.name.toLowerCase().includes(query)) {
          matchedProjects.push({ project: p, macroArea: ma });
        }
        p.sprints.forEach(s => {
          s.tasks.forEach(t => {
            if (t.title.toLowerCase().includes(query) || (t as EnrichedTask).companyName?.toLowerCase().includes(query)) {
              matchedTasks.push({ task: t as EnrichedTask, project: p, macroArea: ma });
            }
          });
        });
      });
    });

    const matchedCompanies = companies.filter(c => 
      c.name.toLowerCase().includes(query) || 
      c.contact_person?.toLowerCase().includes(query) ||
      c.cnpj?.includes(query)
    );

    return { projects: matchedProjects, companies: matchedCompanies, tasks: matchedTasks };
  }, [searchQuery, data, companies]);
}
