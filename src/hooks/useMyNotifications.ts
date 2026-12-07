import { useMemo } from 'react';
import { EnrichedTask, MacroAreaWithProjects } from '../types';

export type NotificationItem = { type: 'late' | 'today' | 'recent'; task: EnrichedTask; message: string };

/** Notificações do sino: tarefas do usuário atrasadas, vencendo hoje ou criadas nas últimas 48h. */
export function useMyNotifications(data: MacroAreaWithProjects[], currentUserId: string) {
  return useMemo<NotificationItem[]>(() => {
    if (!currentUserId || currentUserId === 'guest') return [];
    
    const alerts: { type: 'late' | 'today' | 'recent', task: EnrichedTask, message: string }[] = [];
    const now = new Date();
    
    // Ajustar fuso horário para bater com o formato YYYY-MM-DD local
    const tzOffset = now.getTimezoneOffset() * 60000;
    const localNow = new Date(now.getTime() - tzOffset);
    const todayStr = localNow.toISOString().split('T')[0];
    
    const fortyEightHoursAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);

    data.forEach(ma => {
      ma.projects.forEach(p => {
        p.sprints.forEach(s => {
          s.tasks.forEach(t => {
            if (t.assignee_ids?.includes(currentUserId)) {
              if (t.status !== 'done') {
                if (t.due_date) {
                  if (t.due_date < todayStr) {
                    alerts.push({ type: 'late', task: t as EnrichedTask, message: `Atrasada: ${t.title}` });
                  } else if (t.due_date === todayStr) {
                    alerts.push({ type: 'today', task: t as EnrichedTask, message: `Vence Hoje: ${t.title}` });
                  }
                }
              }
              if (t.created_at) {
                const createdAt = new Date(t.created_at);
                if (createdAt >= fortyEightHoursAgo) {
                  alerts.push({ type: 'recent', task: t as EnrichedTask, message: `Nova Tarefa: ${t.title}` });
                }
              }
            }
          });
        });
      });
    });
    
    return alerts.sort((a, b) => {
      const dateA = a.task.created_at ? new Date(a.task.created_at).getTime() : 0;
      const dateB = b.task.created_at ? new Date(b.task.created_at).getTime() : 0;
      return dateB - dateA;
    });
  }, [data, currentUserId]);
}
