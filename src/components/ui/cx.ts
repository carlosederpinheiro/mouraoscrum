import { twMerge } from 'tailwind-merge';

/**
 * Junta classes e resolve conflitos do Tailwind (a última vence).
 * Use nos componentes de src/components/ui para que `className` possa
 * sobrescrever o padrão com segurança (ex.: <Input className="text-lg" />).
 */
export const cx = (...classes: (string | undefined | null | false)[]) => twMerge(classes.filter(Boolean).join(' '));
