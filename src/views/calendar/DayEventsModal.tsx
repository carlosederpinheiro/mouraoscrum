import React from 'react';
import { MapPin } from 'lucide-react';
import { Modal } from '../../components/shared/Modal';
import { cn } from '../../lib/utils';
import { CalendarEvent } from '../../types';

/** Lista todos os compromissos de um dia (aberto pelo "+X mais" do calendário). */
export function DayEventsModal({ isOpen, onClose, date, events, onSelectEvent }: {
  isOpen: boolean;
  onClose: () => void;
  date: string;
  events: CalendarEvent[];
  onSelectEvent: (ev: CalendarEvent) => void;
}) {
  return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={date ? `Compromissos de ${new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Compromissos do Dia'}
        maxWidth="max-w-lg"
      >
        <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
          {events.map((ev) => {
            const startTimeFormatted = ev.all_day
              ? 'Dia todo'
              : new Date(ev.start_time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

            return (
              <div
                key={ev.id}
                onClick={() => onSelectEvent(ev)}
                className="p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-all cursor-pointer flex items-center justify-between gap-3 shadow-2xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[10px] font-bold text-brand-primary uppercase">
                      {startTimeFormatted}
                    </span>
                    {ev.location && (
                      <span className="text-[10px] text-slate-400 truncate flex items-center gap-0.5">
                        <MapPin size={10} />
                        {ev.location}
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-slate-800 truncate">{ev.title}</h4>
                </div>

                <span className={cn(
                  "text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0",
                  ev.source === 'apple' ? "bg-slate-50 border-slate-200 text-slate-600" : "bg-emerald-50 border-emerald-200 text-emerald-700"
                )}>
                  {ev.source === 'apple' ? 'iCloud' : 'Sistema'}
                </span>
              </div>
            );
          })}
        </div>
      </Modal>
  );
}
