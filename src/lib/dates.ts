/** Formata uma data no fuso LOCAL como YYYY-MM-DD (evita o deslocamento do toISOString). */
export const formatLocalDate = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Lê uma data 'YYYY-MM-DD' (ou ISO) como meia-noite no fuso LOCAL.
 * `new Date('2026-12-07')` seria meia-noite UTC, que em Manaus/Brasília vira o dia anterior.
 */
export const parseLocalDate = (dateStr: string): Date => {
  const [y, m, d] = dateStr.split('T')[0].split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Horário sugerido 1h após o início (HH:mm). */
export const calculateOneHourLater = (timeStr: string): string => {
  if (!timeStr) return '';
  const parts = timeStr.split(':');
  if (parts.length < 2) return '';
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return '';
  const nextH = (h + 1) % 24;
  return `${String(nextH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};
