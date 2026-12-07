import React from 'react';
import { Calendar } from 'lucide-react';
import { Modal } from '../../components/shared/Modal';
import { cn, calculateDueDateStatus, formatDate } from '../../lib/utils';
import { DashboardStats } from './useDashboardStats';

type UserStat = DashboardStats['userStats'][number];

/** Modal com as atividades de uma pessoa do time (aberto ao clicar no card da equipe). */
export function UserDetailsModal({ user: selectedUser, onClose }: { user: UserStat | null; onClose: () => void }) {
  return (
      <Modal 
        isOpen={!!selectedUser} 
        onClose={onClose} 
        title={`Atividades: ${selectedUser?.name ?? ''}`}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
              <span className="text-[9px] font-bold text-slate-400 uppercase block">Total</span>
              <span className="text-xl font-black text-slate-700">{selectedUser?.total}</span>
            </div>
            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100">
              <span className="text-[9px] font-bold text-emerald-400 uppercase block">Concluídas</span>
              <span className="text-xl font-black text-emerald-700">{selectedUser?.done}</span>
            </div>
            <div className="p-3 bg-brand-accent/5 rounded-lg border border-brand-accent/10">
              <span className="text-[9px] font-bold text-brand-primary/60 uppercase block">Progresso</span>
              <span className="text-xl font-black text-brand-primary">{Math.max(0, (selectedUser?.total || 0) - (selectedUser?.done || 0) - (selectedUser?.todo || 0))}</span>
            </div>
            <div className="p-3 bg-red-50 rounded-lg border border-red-100">
              <span className="text-[9px] font-bold text-red-400 uppercase block">Atrasos</span>
              <span className="text-xl font-black text-red-700">{selectedUser?.delayed}</span>
            </div>
          </div>

          <div className="max-h-[60vh] overflow-y-auto scrollbar-hide space-y-3 pr-1">
            {selectedUser?.tasks.map((task: any, i: number) => {
              const delayStatus = calculateDueDateStatus(task.due_date);
              const isDelayed = task.status !== 'done' && delayStatus?.label === 'ATRASADO';

              return (
                <div key={i} className={cn(
                  "p-4 rounded-xl border transition-all",
                  isDelayed ? "bg-red-50 border-red-100 shadow-sm" : "bg-white border-slate-100"
                )}>
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex flex-col">
                      <span className="text-[9px] font-bold text-brand-primary/60 uppercase tracking-wider leading-none mb-1">
                        {task.macroArea}
                      </span>
                      <span className="text-[9px] font-bold text-slate-400 uppercase leading-none">
                        {task.project}
                      </span>
                    </div>
                    <span className={cn(
                      "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-tighter",
                      task.status === 'done' ? "bg-emerald-100 text-emerald-600" : 
                      task.status === 'in-progress' ? "bg-blue-100 text-blue-600" : 
                      task.status === 'review' ? "bg-amber-100 text-amber-600" : "bg-slate-100 text-slate-600"
                    )}>
                      {task.status === 'done' ? 'Concluída' : 
                       task.status === 'in-progress' ? 'Em Progresso' : 
                       task.status === 'review' ? 'Em Revisão' : 'A Fazer'}
                    </span>
                  </div>
                  <h5 className="text-sm font-bold text-slate-800 mb-2 leading-tight">{task.title}</h5>
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-50 mt-2">
                    <span className="font-bold text-slate-400">{task.sprint}</span>
                    <div className="flex items-center gap-1.5 font-black">
                      <Calendar size={12} className={isDelayed ? "text-red-400" : "text-slate-300"} />
                      <span className={isDelayed ? "text-red-500" : "text-slate-500"}>
                        {task.due_date ? formatDate(task.due_date) : 'Sem data'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>
  );
}
