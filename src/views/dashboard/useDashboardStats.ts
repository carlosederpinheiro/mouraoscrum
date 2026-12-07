import { useMemo } from 'react';
import { MacroAreaWithProjects, Task } from '../../types';
import { calculateDueDateStatus } from '../../lib/utils';

/** Calcula os números do Dashboard (progresso, atrasos, carga por pessoa, gráficos). */
export function computeDashboardStats(data: MacroAreaWithProjects[]) {
  let totalProjects = 0;
  let totalTasks = 0;
  let completedTasks = 0;
  let delayedTasksCount = 0;
  const macroAreaData: { name: string, todo: number, progress: number, review: number, done: number, total: number }[] = [];
  const criticalTasks: (Task & { macroArea: string, project: string })[] = [];

  const userStatsMap = new Map<string, { todo: number, progress: number, review: number, done: number, total: number, delayed: number, tasks: (Task & { macroArea: string, project: string, sprint: string })[] }>();

  data.forEach(area => {
    let areaTodo = 0;
    let areaProgress = 0;
    let areaReview = 0;
    let areaDone = 0;
    
    totalProjects += area.projects.length;
    area.projects.forEach(project => {
      project.sprints.forEach(sprint => {
        totalTasks += sprint.tasks.length;
        sprint.tasks.forEach(task => {
          if (task.status === 'todo') areaTodo++;
          if (task.status === 'in-progress') areaProgress++;
          if (task.status === 'review') areaReview++;
          if (task.status === 'done') {
            areaDone++;
            completedTasks++;
          } else {
            // Check if delayed
            const status = calculateDueDateStatus(task.due_date);
            if (status?.label === 'ATRASADO') {
              delayedTasksCount++;
              criticalTasks.push({ ...task, macroArea: area.name, project: project.name });
            }
          }

          // User stats calculation
          (task.assignees || []).forEach(assignee => {
            if (!userStatsMap.has(assignee)) {
              userStatsMap.set(assignee, { todo: 0, progress: 0, review: 0, done: 0, total: 0, delayed: 0, tasks: [] });
            }
            const us = userStatsMap.get(assignee)!;
            us.total++;
            us.tasks.push({ ...task, macroArea: area.name, project: project.name, sprint: sprint.title });
            if (task.status === 'todo') us.todo++;
            if (task.status === 'in-progress') us.progress++;
            if (task.status === 'review') us.review++;
            if (task.status === 'done') us.done++;
            
            if (task.status !== 'done') {
              const status = calculateDueDateStatus(task.due_date);
              if (status?.label === 'ATRASADO') {
                us.delayed++;
              }
            }
          });
        });
      });
    });

    macroAreaData.push({
      name: area.name,
      todo: areaTodo,
      progress: areaProgress,
      review: areaReview,
      done: areaDone,
      total: areaTodo + areaProgress + areaReview + areaDone
    });
  });

  const userStats = Array.from(userStatsMap.entries()).map(([name, stats]) => ({
    name,
    ...stats,
    progress: stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100)
  })).sort((a, b) => b.delayed - a.delayed || b.total - a.total);

  const overallProgress = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

  const pieData = [
    { name: 'A Fazer', value: macroAreaData.reduce((a, b) => a + b.todo, 0), color: '#94a3b8' },
    { name: 'Em Andamento', value: macroAreaData.reduce((a, b) => a + b.progress, 0), color: '#6adad9' },
    { name: 'Revisão', value: macroAreaData.reduce((a, b) => a + b.review, 0), color: '#fbbf24' },
    { name: 'Concluído', value: macroAreaData.reduce((a, b) => a + b.done, 0), color: '#10b981' },
  ];

  const capacityPercent = userStatsMap.size === 0 ? 0 : Math.min(100, Math.round(((totalTasks - completedTasks) / (userStatsMap.size * 15)) * 100));

  let globalHealth = "Boa";
  let healthColor = "text-emerald-600";
  const delayedRatio = totalTasks === 0 ? 0 : delayedTasksCount / totalTasks;
  if (delayedRatio > 0.15) {
    globalHealth = "Crítica";
    healthColor = "text-red-600";
  } else if (delayedRatio > 0.05) {
    globalHealth = "Atenção";
    healthColor = "text-amber-500";
  } else if (delayedTasksCount === 0 && totalTasks > 0) {
    globalHealth = "Excelente";
    healthColor = "text-blue-600";
  }

  const attractivenessScore = totalTasks === 0 ? 0 : Math.max(0, Math.min(10, (10 - (delayedRatio * 20) + (overallProgress / 20)))).toFixed(1);

  return { 
    totalProjects, totalTasks, completedTasks, delayedTasksCount, overallProgress, 
    macroAreaData, pieData, criticalTasks, userStats,
    vitalSigns: { capacityPercent, globalHealth, healthColor, attractivenessScore }
  };
}

export type DashboardStats = ReturnType<typeof computeDashboardStats>;

export function useDashboardStats(data: MacroAreaWithProjects[]) {
  return useMemo(() => computeDashboardStats(data), [data]);
}
