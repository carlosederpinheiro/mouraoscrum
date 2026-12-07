import { useMemo, useState } from 'react';
import { Archive, RotateCcw, Trash2, ListTodo, Target, Briefcase, Layers, Building2 } from 'lucide-react';
import { toast } from 'sonner';
import { ArchivedItem, ArchivedKind, Staff } from '../types';
import { restoreItem, deletePermanently } from '../services/archive';
import { deleteErrorMessage } from '../lib/permissions';
import { useConfirm } from '../hooks/useConfirm';
import { cn } from '../lib/utils';

const KIND_LABEL: Record<ArchivedKind, string> = {
  task: 'Tarefa',
  sprint: 'Sprint',
  project: 'Projeto',
  macro_area: 'Macroárea',
  company: 'Empresa',
};
const KIND_ICON: Record<ArchivedKind, typeof ListTodo> = {
  task: ListTodo,
  sprint: Target,
  project: Briefcase,
  macro_area: Layers,
  company: Building2,
};
const ITEM_WORD: Record<ArchivedKind, 'esta tarefa' | 'esta sprint' | 'este projeto' | 'esta macroárea'> = {
  task: 'esta tarefa',
  sprint: 'esta sprint',
  project: 'este projeto',
  macro_area: 'esta macroárea',
  company: 'esta tarefa', // não usado: empresa tem mensagem própria
};

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Tela Arquivados: o que foi arquivado, com Restaurar e Excluir definitivamente. */
export function ArchiveView({ items, staff, onChanged }: {
  items: ArchivedItem[];
  staff: Staff[];
  /** Recarrega os dados depois de restaurar ou excluir. */
  onChanged: () => Promise<void> | void;
}) {
  const { confirm } = useConfirm();
  const [filter, setFilter] = useState<ArchivedKind | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(() => filter === 'all' ? items : items.filter(i => i.kind === filter), [items, filter]);

  const errorText = (err: any, item: ArchivedItem, verb: 'restaurar' | 'excluir') => {
    if (item.kind === 'company') {
      if (err?.code === '23503') return 'Esta empresa ainda tem tarefas ligadas a ela. Ela pode continuar arquivada.';
      return `Erro ao ${verb} empresa: ` + (err?.message || 'Tente novamente.');
    }
    if (item.kind === 'macro_area' && err?.code === '42501' && verb === 'excluir') {
      return 'Você não pode excluir esta macroárea. Somente um administrador pode.';
    }
    return deleteErrorMessage(err, ITEM_WORD[item.kind], item.macroArea, staff, verb);
  };

  const handleRestore = async (item: ArchivedItem) => {
    setBusyId(item.id);
    try {
      await restoreItem(item.kind, item.id);
      await onChanged();
      toast.success(`Restaurado: "${item.title}".`);
    } catch (err: any) {
      toast.error(errorText(err, item, 'restaurar'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: ArchivedItem) => {
    const confirmed = await confirm({
      title: 'Excluir definitivamente',
      message: `"${item.title}" será apagado para sempre${item.kind === 'project' || item.kind === 'sprint' || item.kind === 'macro_area' ? ', com tudo o que está dentro' : ''}. Não dá para desfazer.`,
    });
    if (!confirmed) return;
    setBusyId(item.id);
    try {
      await deletePermanently(item.kind, item.id);
      await onChanged();
      toast.success('Excluído definitivamente.');
    } catch (err: any) {
      toast.error(errorText(err, item, 'excluir'));
    } finally {
      setBusyId(null);
    }
  };

  const filters: (ArchivedKind | 'all')[] = ['all', 'task', 'sprint', 'project', 'macro_area', 'company'];

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6 font-sans h-full overflow-auto">
      <header>
        <div className="flex items-center gap-2 mb-1">
          <Archive size={16} className="text-brand-primary" />
          <span className="text-xs font-bold text-brand-primary uppercase tracking-[0.2em]">Histórico protegido</span>
        </div>
        <h2 className="text-4xl font-black text-slate-800 tracking-tight">Arquivados</h2>
        <p className="text-slate-400 text-sm font-medium mt-1">
          O que foi arquivado sai das telas, mas continua guardado aqui. Restaure quando precisar.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {filters.map(f => {
          const count = f === 'all' ? items.length : items.filter(i => i.kind === f).length;
          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer',
                filter === f ? 'bg-brand-primary text-white border-brand-primary' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-primary/40'
              )}
            >
              {f === 'all' ? 'Tudo' : KIND_LABEL[f]} ({count})
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-12 text-center text-slate-400 text-sm font-medium">
          Nada arquivado{filter !== 'all' ? ' neste filtro' : ''}.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {visible.map(item => {
            const Icon = KIND_ICON[item.kind];
            return (
              <div key={`${item.kind}-${item.id}`} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="p-2 rounded-lg bg-slate-100 text-slate-500 shrink-0"><Icon size={16} /></div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-brand-primary bg-brand-primary/10 px-1.5 py-0.5 rounded">{KIND_LABEL[item.kind]}</span>
                      <span className="font-bold text-slate-800 truncate">{item.title}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">{item.context}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Arquivado em {formatDateTime(item.archived_at)}{item.archived_by_name ? ` por ${item.archived_by_name}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    disabled={busyId === item.id}
                    onClick={() => handleRestore(item)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw size={14} /> RESTAURAR
                  </button>
                  <button
                    disabled={busyId === item.id}
                    onClick={() => handleDelete(item)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                    title="Apaga para sempre"
                  >
                    <Trash2 size={14} /> EXCLUIR
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
