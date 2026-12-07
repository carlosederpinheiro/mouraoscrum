import React, { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { cn, normalizeName } from '../../lib/utils';
import { Staff } from '../../types';
import { Avatar } from './Avatar';

type PickerBase = {
  staff: Staff[];
  emptyMessage?: string;
  className?: string;
};

type SinglePickerProps = PickerBase & {
  multiple?: false;
  value: string;
  onChange: (id: string) => void;
};

type MultiPickerProps = PickerBase & {
  multiple: true;
  value: string[];
  onChange: (ids: string[]) => void;
};

export type StaffPickerProps = SinglePickerProps | MultiPickerProps;

const isMulti = (p: StaffPickerProps): p is MultiPickerProps => p.multiple === true;

/**
 * Seletor padrão de pessoas do staff: grade de fotos clicáveis.
 * Use `multiple` para equipes/responsáveis e sem ele para um único responsável (ex.: PO).
 * Sempre trabalha com IDs de perfil.
 */
export function StaffPicker(props: StaffPickerProps) {
  const { staff, emptyMessage = 'Nenhum membro disponível.', className } = props;
  const [query, setQuery] = useState('');

  const selectedIds: string[] = isMulti(props) ? props.value : props.value ? [props.value] : [];

  const filtered = useMemo(() => {
    const q = normalizeName(query);
    if (!q) return staff;
    return staff.filter(s => normalizeName(s.full_name).includes(q) || normalizeName(s.job_title || s.role || '').includes(q));
  }, [staff, query]);

  const toggle = (id: string) => {
    if (isMulti(props)) {
      props.onChange(selectedIds.includes(id) ? selectedIds.filter(x => x !== id) : [...selectedIds, id]);
    } else {
      props.onChange(props.value === id ? '' : id);
    }
  };

  return (
    <div className={cn('rounded-xl border border-slate-200 bg-slate-50 p-3', className)}>
      {staff.length > 8 && (
        <div className="relative mb-3">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar pessoa..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-accent"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="py-4 text-center text-xs font-medium text-slate-400">{staff.length === 0 ? emptyMessage : 'Ninguém encontrado.'}</p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto p-0.5">
          {filtered.map(member => {
            const isSelected = selectedIds.includes(member.id);
            const firstName = member.full_name.split(' ')[0];
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => toggle(member.id)}
                aria-pressed={isSelected}
                title={member.full_name}
                className={cn(
                  'relative flex flex-col items-center gap-1.5 rounded-xl border-2 px-1 py-2.5 transition-all cursor-pointer',
                  isSelected ? 'border-brand-primary bg-brand-primary/5' : 'border-transparent bg-white hover:border-slate-200'
                )}
              >
                <span className="relative">
                  <Avatar name={member.full_name} src={member.avatar_url} size="lg" />
                  {isSelected && (
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand-primary text-white ring-2 ring-white">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span className={cn('w-full truncate text-center text-[11px] font-bold', isSelected ? 'text-brand-primary' : 'text-slate-700')}>
                  {firstName}
                </span>
                {(member.job_title || member.role) && (
                  <span className="w-full truncate text-center text-[10px] font-medium text-slate-400">{member.job_title || member.role}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
