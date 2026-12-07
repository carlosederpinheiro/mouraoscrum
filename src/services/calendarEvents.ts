import { supabase } from '../lib/supabase';
import { CalendarEvent } from '../types';

/**
 * Compromissos da agenda (tabela calendar_events).
 * Gravações aqui disparam o webhook que sincroniza com o Apple Calendar.
 */

export type CalendarEventFields = {
  title: string;
  description: string | null;
  location: string | null;
  start_time: string;
  end_time: string;
  all_day: boolean;
};

export async function listEvents(): Promise<CalendarEvent[]> {
  const { data, error } = await supabase.from('calendar_events').select('*').order('start_time', { ascending: true });
  if (error) throw error;
  return (data as CalendarEvent[]) || [];
}

export async function listEventsBetween(start: Date, end: Date): Promise<CalendarEvent[]> {
  const { data, error } = await supabase
    .from('calendar_events')
    .select('*')
    .gte('start_time', start.toISOString())
    .lte('start_time', end.toISOString())
    .order('start_time', { ascending: true });
  if (error) throw error;
  return (data as CalendarEvent[]) || [];
}

export async function createEvent(fields: CalendarEventFields): Promise<void> {
  const { error } = await supabase.from('calendar_events').insert({
    id: crypto.randomUUID(),
    ...fields,
    calendar_name: 'Mourão Consultoria Econômica',
    status: 'CONFIRMED',
    source: 'system',
  });
  if (error) throw error;
}

export async function updateEvent(id: string, fields: CalendarEventFields): Promise<void> {
  const { error } = await supabase
    .from('calendar_events')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from('calendar_events').delete().eq('id', id);
  if (error) throw error;
}

/** Escuta qualquer mudança na agenda (Realtime). Devolve a função para parar de escutar. */
export function subscribeToEvents(channelName: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(channelName)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_events' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
