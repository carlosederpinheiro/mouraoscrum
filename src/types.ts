export type TaskStatus = 'todo' | 'in-progress' | 'review' | 'done';
export type TaskPriority = 'high' | 'medium' | 'low';

export interface ChecklistItem {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  created_at?: string;
}

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date?: string;
  sprint_id?: string;
  /** Nomes dos responsáveis (apenas para exibição). */
  assignees?: string[];
  /** IDs de perfil dos responsáveis. Use este campo para comparar e filtrar. */
  assignee_ids?: string[];
  company_id?: string;
  checklists?: ChecklistItem[];
  created_at?: string;
  archived_at?: string | null;
}

export interface EnrichedTask extends Task {
  sprintTitle: string;
  macroAreaId?: string;
  projectId?: string;
  macroAreaTitle?: string;
  projectTitle?: string;
  companyName?: string;
  isPersonal?: boolean;
}

/** Valores do enum sprint_status no banco ('atrasada' existe no banco mas não é usado pela tela). */
export type SprintStatus = 'planejamento' | 'ativa' | 'concluida' | 'cancelada';

export interface Sprint {
  id: string;
  title: string;
  project_id?: string;
  start_date?: string;
  end_date?: string;
  status?: SprintStatus;
  archived_at?: string | null;
}

export interface Staff {
  id: string;
  full_name: string;
  role: string;
  job_title?: string;
  avatar_url?: string;
  email?: string;
  /** false = colaborador desativado (some das listas de escolha, mas o histórico fica). */
  active?: boolean;
}

export interface Company {
  id: string;
  name: string;
  cnpj?: string;
  industry?: string;
  contact_person?: string;
  logo_url?: string;
  archived_at?: string | null;
}

export interface MacroArea {
  id: string;
  name: string;
  po_id?: string;
  icon?: string;
  color?: string;
  created_at?: string;
  archived_at?: string | null;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  macro_area_id: string;
  company_id?: string;
  staff_ids?: string[];
  archived_at?: string | null;
}

// Nested types for UI
export interface SprintWithTasks extends Sprint {
  tasks: Task[];
}

export interface ProjectWithSprints extends Project {
  sprints: SprintWithTasks[];
}

export interface MacroAreaWithProjects extends MacroArea {
  projects: ProjectWithSprints[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  start_time: string;
  end_time: string;
  all_day: boolean;
  calendar_name: string;
  status: 'CONFIRMED' | 'CANCELLED' | 'TENTATIVE';
  source: 'apple' | 'system';
  created_at?: string;
  updated_at?: string;
}

/** Item arquivado, como aparece na tela Arquivados. */
export type ArchivedKind = 'task' | 'sprint' | 'project' | 'macro_area' | 'company';
export interface ArchivedItem {
  kind: ArchivedKind;
  id: string;
  title: string;
  /** Onde o item estava (ex.: "Projetos › SUFRAMA › 06/07 a 10/07"). */
  context: string;
  archived_at: string;
  archived_by_name?: string;
  macroArea?: MacroArea;
}
