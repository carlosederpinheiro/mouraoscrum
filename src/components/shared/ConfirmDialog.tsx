import React from 'react';
import { Modal } from './Modal';
import { AlertTriangle, Info } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Button';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  destructive = true,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  return (
    <Modal isOpen={isOpen} onClose={onCancel} title={title}>
      <div className="flex flex-col items-center text-center space-y-4">
        <div className={cn("w-12 h-12 rounded-full flex items-center justify-center mb-2", destructive ? "bg-red-50 text-red-500" : "bg-brand-primary/10 text-brand-primary")}>
          {destructive ? <AlertTriangle size={24} /> : <Info size={24} />}
        </div>
        
        <p className="text-sm font-medium text-slate-600 px-4">
          {message}
        </p>

        <div className="flex items-center gap-3 w-full mt-6 pt-4 border-t border-slate-100">
          <Button variant="outline" className="flex-1"
            onClick={onCancel}
          >
            {cancelText}
          </Button>
          <Button variant={destructive ? "danger" : "primary"} className="flex-1"
            onClick={onConfirm}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
