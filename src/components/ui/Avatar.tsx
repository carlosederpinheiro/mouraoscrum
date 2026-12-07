import React, { useState } from 'react';
import { getInitials } from '../../lib/utils';
import { cx as cn } from './cx';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const sizeClasses: Record<AvatarSize, string> = {
  xs: 'w-5 h-5 text-[8px]',
  sm: 'w-6 h-6 text-[9px]',
  md: 'w-8 h-8 text-[11px]',
  lg: 'w-12 h-12 text-sm',
  xl: 'w-16 h-16 text-lg',
};

// Paleta fixa para o fundo das iniciais: a mesma pessoa sempre tem a mesma cor.
const fallbackColors = [
  'bg-teal-100 text-teal-800',
  'bg-sky-100 text-sky-800',
  'bg-amber-100 text-amber-800',
  'bg-rose-100 text-rose-800',
  'bg-indigo-100 text-indigo-800',
  'bg-emerald-100 text-emerald-800',
  'bg-violet-100 text-violet-800',
];

const colorFor = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return fallbackColors[Math.abs(hash) % fallbackColors.length];
};

const safeSrc = (src?: string | null) => {
  if (!src) return undefined;
  // Fotos geradas por serviço externo não são fotos reais: usa as iniciais.
  if (src.includes('ui-avatars.com')) return undefined;
  return src.replace(/^http:\/\//, 'https://');
};

export interface AvatarProps {
  key?: React.Key; // o projeto não tem @types/react, então declaramos aqui
  name: string;
  src?: string | null;
  size?: AvatarSize;
  shape?: 'circle' | 'rounded';
  ring?: boolean;
  className?: string;
  title?: string;
}

/** Foto de uma pessoa, com iniciais coloridas quando não houver foto (ou se ela falhar). */
export function Avatar({ name, src, size = 'md', shape = 'circle', ring, className, title }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const url = safeSrc(src);
  const showImage = url && !failed;

  return (
    <span
      title={title ?? name}
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 overflow-hidden font-bold select-none',
        shape === 'circle' ? 'rounded-full' : 'rounded-2xl',
        sizeClasses[size],
        ring && 'ring-2 ring-white',
        !showImage && colorFor(name || '?'),
        className
      )}
    >
      {showImage ? (
        <img src={url} alt={name} className="w-full h-full object-cover" onError={() => setFailed(true)} />
      ) : (
        getInitials(name || '?')
      )}
    </span>
  );
}

export interface AvatarGroupProps {
  people: { name: string; src?: string | null; title?: string }[];
  max?: number;
  size?: AvatarSize;
  className?: string;
}

/** Pilha de avatares sobrepostos, com "+N" quando passar do limite. */
export function AvatarGroup({ people, max = 4, size = 'sm', className }: AvatarGroupProps) {
  const visible = people.slice(0, max);
  const rest = people.length - visible.length;
  return (
    <div className={cn('flex items-center', size === 'xs' || size === 'sm' ? '-space-x-1.5' : '-space-x-2', className)}>
      {visible.map((p, i) => (
        <Avatar key={`${p.name}-${i}`} name={p.name} src={p.src} title={p.title} size={size} ring className="hover:z-10" />
      ))}
      {rest > 0 && (
        <span
          title={people.slice(max).map(p => p.name).join(', ')}
          className={cn('inline-flex items-center justify-center rounded-full ring-2 ring-white bg-slate-100 text-slate-500 font-bold', sizeClasses[size])}
        >
          +{rest}
        </span>
      )}
    </div>
  );
}
