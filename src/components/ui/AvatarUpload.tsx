import React, { useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarSize } from './Avatar';
import { uploadAvatar } from '../../services/avatars';
import { cx } from './cx';

/**
 * Foto de perfil com botão para trocar (upload para o Supabase Storage).
 * `ownerId` é o id do perfil dono da foto.
 */
export function AvatarUpload({ name, value, onChange, ownerId, disabled, size = 'xl', className }: {
  name: string;
  value?: string | null;
  onChange: (url: string) => void;
  ownerId: string;
  disabled?: boolean;
  size?: AvatarSize;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleFile = async (file?: File) => {
    if (!file) return;
    setIsUploading(true);
    try {
      const url = await uploadAvatar(file, ownerId);
      onChange(url);
      toast.success('Foto enviada. Salve para confirmar.');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao enviar a foto.');
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className={cx('flex items-center gap-4', className)}>
      <div className="relative">
        <Avatar name={name || '?'} src={value} size={size} shape="rounded" className="border-2 border-slate-100" />
        {isUploading && (
          <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/40 text-white">
            <Loader2 size={20} className="animate-spin" />
          </span>
        )}
      </div>
      {!disabled && (
        <div className="flex flex-col items-start gap-1">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isUploading}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-brand-primary bg-brand-primary/10 hover:bg-brand-primary/20 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Camera size={14} /> {value ? 'Trocar foto' : 'Enviar foto'}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              disabled={isUploading}
              className="inline-flex items-center gap-1 px-1 text-[11px] font-bold text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
            >
              <X size={12} /> Remover
            </button>
          )}
          <span className="text-[11px] font-medium text-slate-400">JPG ou PNG, até 10 MB</span>
          <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={e => handleFile(e.target.files?.[0])} />
        </div>
      )}
    </div>
  );
}
