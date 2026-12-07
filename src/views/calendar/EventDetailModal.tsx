import React from 'react';
import { Clock, MapPin, Info, Trash2, Edit3 } from 'lucide-react';
import { Modal } from '../../components/shared/Modal';
import { Button } from '../../components/ui/Button';
import { CalendarEvent } from '../../types';

/** Detalhes de um compromisso, com Excluir e Editar. */
export function EventDetailModal({ isOpen, onClose, event, onDelete, onEdit }: {
  isOpen: boolean;
  onClose: () => void;
  event: CalendarEvent | null;
  onDelete: (id: string) => void;
  onEdit: (ev: CalendarEvent) => void;
}) {
  return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Detalhes do Compromisso"
        maxWidth="max-w-md"
      >
        {event && (
          <div className="space-y-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-primary">
                {event.all_day ? 'Evento de Dia Inteiro' : 'Compromisso com Hora Marcada'}
              </span>
              <h3 className="text-lg font-bold text-slate-800 leading-snug mt-0.5">
                {event.title}
              </h3>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div className="flex items-center gap-2">
                <Clock size={15} className="text-slate-400 shrink-0" />
                <span>
                  {new Date(event.start_time).toLocaleDateString('pt-BR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric'
                  })}
                  {!event.all_day && (
                    <> às {new Date(event.start_time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</>
                  )}
                </span>
              </div>

              {event.location && (
                <div className="flex items-center gap-2">
                  <MapPin size={15} className="text-slate-400 shrink-0" />
                  <span className="font-semibold">{event.location}</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <Info size={15} className="text-slate-400 shrink-0" />
                <span>Calendário: <strong>{event.calendar_name}</strong></span>
              </div>
            </div>

            {event.description && (
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Descrição</h4>
                <p className="text-xs text-slate-600 whitespace-pre-wrap bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {event.description}
                </p>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between border-t border-slate-100">
              <Button variant="danger-soft" size="sm"
                onClick={() => onDelete(event.id)}
              >
                <Trash2 size={14} />
                <span>Excluir</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button variant="secondary"
                  onClick={() => onEdit(event)}
                >
                  <Edit3 size={14} />
                  <span>Editar</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
  );
}
