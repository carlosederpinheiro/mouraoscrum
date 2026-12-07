import React from 'react';
import { cx } from './cx';

/** Estilo único de campo de formulário. */
export const fieldClasses =
  'w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 ' +
  'placeholder:text-slate-400 transition-all focus:outline-none focus:bg-white focus:ring-2 focus:ring-brand-accent/40 focus:border-brand-accent ' +
  'disabled:opacity-60 disabled:cursor-not-allowed';

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { key?: React.Key };
export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cx(fieldClasses, className)} {...props} />;
});

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { key?: React.Key };
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select({ className, ...props }, ref) {
  return <select ref={ref} className={cx(fieldClasses, 'cursor-pointer', className)} {...props} />;
});

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { key?: React.Key };
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cx(fieldClasses, 'resize-none', className)} {...props} />;
});

/** Rótulo padrão dos campos. Aceita um ícone antes do texto. */
export function Label({ children, className, htmlFor, icon }: { children?: React.ReactNode; className?: string; htmlFor?: string; icon?: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className={cx('flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5', className)}>
      {icon}
      {children}
    </label>
  );
}

/** Rótulo + campo + texto de ajuda/erro. */
export function Field({ label, icon, hint, error, children, className }: {
  label?: React.ReactNode;
  icon?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      {label && <Label icon={icon}>{label}</Label>}
      {children}
      {error ? (
        <p className="mt-1 text-[11px] font-bold text-danger">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[11px] font-medium text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
}

/** Rodapé padrão de modal: ação secundária à esquerda/cancelar e principal à direita. */
export function ModalFooter({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <div className={cx('flex items-center justify-end gap-2 pt-4 mt-2 border-t border-slate-100', className)}>{children}</div>;
}
