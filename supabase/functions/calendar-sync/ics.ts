// Conversão entre o formato iCalendar (.ics) do iCloud e as linhas da tabela calendar_events.
import ICAL from 'ical.js';

/** Linha de calendar_events como a sincronização a enxerga. */
export type EventRow = {
  id: string;
  ical_uid: string;
  recurrence_id: string | null;
  title: string;
  description: string | null;
  location: string | null;
  start_time: string;
  end_time: string;
  all_day: boolean;
};

/**
 * Eventos de dia inteiro são gravados no banco como "meia-noite de Brasília até 23:59:59 de
 * Brasília", igual ao que a tela de Agenda grava. Brasília não tem horário de verão desde 2019.
 */
const BRT_OFFSET_H = 3;

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-12-07" -> "2026-12-07T03:00:00.000Z" (meia-noite em Brasília). */
function brtStartOfDay(ymd: string): string {
  return new Date(`${ymd}T00:00:00-03:00`).toISOString();
}
/** "2026-12-07" -> "2026-12-08T02:59:59.000Z" (23:59:59 em Brasília). */
function brtEndOfDay(ymd: string): string {
  return new Date(`${ymd}T23:59:59-03:00`).toISOString();
}
function ymdOf(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
/** Data (em Brasília) do início de um evento de dia inteiro gravado no banco. */
export function allDayStartYmd(startIso: string): string {
  return ymdOf(new Date(new Date(startIso).getTime() - BRT_OFFSET_H * 3600_000));
}
/**
 * Último dia (em Brasília) de um evento de dia inteiro. Recuamos 6h para tolerar quem gravou
 * 23:59:59 num fuso a oeste de Brasília (ex.: Manaus).
 */
export function allDayEndYmd(endIso: string): string {
  return ymdOf(new Date(new Date(endIso).getTime() - (BRT_OFFSET_H + 6) * 3600_000));
}

/**
 * Identificador estável de uma ocorrência: data/hora original no fuso do próprio evento,
 * ex.: "20261020T140000" (mesmo formato usado pela sincronização anterior, para não duplicar).
 */
export function occurrenceKey(t: ICAL.Time): string {
  if (t.isDate) return `${t.year}${pad(t.month)}${pad(t.day)}T000000`;
  return `${t.year}${pad(t.month)}${pad(t.day)}T${pad(t.hour)}${pad(t.minute)}${pad(t.second)}`;
}

function text(comp: ICAL.Component, name: string): string | null {
  const v = comp.getFirstPropertyValue(name);
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function isCancelled(comp: ICAL.Component): boolean {
  return String(comp.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED';
}

function toRow(
  comp: ICAL.Component,
  uid: string,
  start: ICAL.Time,
  end: ICAL.Time | null,
  recurrenceKey: string | null,
): EventRow {
  const allDay = start.isDate;
  let startIso: string;
  let endIso: string;
  if (allDay) {
    const s = `${start.year}-${pad(start.month)}-${pad(start.day)}`;
    // DTEND de dia inteiro é exclusivo (dia seguinte); guardamos o último dia inclusivo.
    let lastDay = s;
    if (end) {
      const e = end.clone();
      e.adjust(-1, 0, 0, 0);
      const ey = `${e.year}-${pad(e.month)}-${pad(e.day)}`;
      if (ey > s) lastDay = ey;
    }
    startIso = brtStartOfDay(s);
    endIso = brtEndOfDay(lastDay);
  } else {
    startIso = start.toJSDate().toISOString();
    endIso = (end ?? start).toJSDate().toISOString();
  }
  return {
    id: recurrenceKey ? `${uid}_${recurrenceKey}` : uid,
    ical_uid: uid,
    recurrence_id: recurrenceKey,
    title: text(comp, 'summary') ?? 'Sem título',
    description: text(comp, 'description'),
    location: text(comp, 'location'),
    start_time: startIso,
    end_time: endIso,
    all_day: allDay,
  };
}

export type ParsedResource = { uid: string; recurring: boolean; rows: EventRow[] };

/**
 * Lê um arquivo .ics do iCloud e devolve as linhas do banco. Eventos repetidos viram uma linha
 * por ocorrência dentro da janela [windowStart, windowEnd].
 */
export function parseResource(data: string, windowStart: Date, windowEnd: Date): ParsedResource | null {
  const vcal = new ICAL.Component(ICAL.parse(data));
  const vevents = vcal.getAllSubcomponents('vevent');
  if (vevents.length === 0) return null;

  const master = vevents.find((v) => !v.hasProperty('recurrence-id'));
  const overrides = vevents.filter((v) => v.hasProperty('recurrence-id'));
  const uid = String((master ?? vevents[0]).getFirstPropertyValue('uid') || '').trim();
  if (!uid) return null;

  // Só exceções, sem o evento principal (convite para uma única ocorrência).
  if (!master) {
    const rows = overrides
      .filter((o) => !isCancelled(o))
      .map((o) => {
        const ev = new ICAL.Event(o);
        return toRow(o, uid, ev.startDate, ev.endDate, occurrenceKey(ev.recurrenceId));
      });
    return { uid, recurring: true, rows };
  }

  const event = new ICAL.Event(master);
  for (const o of overrides) event.relateException(o);

  if (!event.isRecurring()) {
    if (isCancelled(master)) return { uid, recurring: false, rows: [] };
    return { uid, recurring: false, rows: [toRow(master, uid, event.startDate, event.endDate, null)] };
  }

  const rows: EventRow[] = [];
  const it = event.iterator();
  const winEnd = windowEnd.getTime();
  const winStart = windowStart.getTime();
  let next: ICAL.Time | null;
  let guard = 0;
  while ((next = it.next()) && guard++ < 5000) {
    if (next.toJSDate().getTime() > winEnd) break;
    const det = event.getOccurrenceDetails(next);
    if (det.endDate.toJSDate().getTime() < winStart) continue;
    if (isCancelled(det.item.component)) continue;
    rows.push(toRow(det.item.component, uid, det.startDate, det.endDate, occurrenceKey(det.recurrenceId)));
  }
  return { uid, recurring: true, rows };
}

// ---------------------------------------------------------------------------------------------
// Escrita (sistema -> iCloud)
// ---------------------------------------------------------------------------------------------

export type RowForPush = {
  ical_uid: string;
  recurrence_id: string | null;
  title: string;
  description: string | null;
  location: string | null;
  start_time: string;
  end_time: string;
  all_day: boolean;
};

function nowUtc(): ICAL.Time {
  return ICAL.Time.fromJSDate(new Date(), true);
}

function setText(comp: ICAL.Component, name: string, value: string | null) {
  comp.removeAllProperties(name);
  if (value) comp.addPropertyWithValue(name, value);
}

/** Grava DTSTART/DTEND respeitando o fuso que o evento já usava no iCloud. */
function setTimes(comp: ICAL.Component, row: RowForPush) {
  const prevStart = comp.getFirstProperty('dtstart');
  const tzid = prevStart ? (prevStart.getParameter('tzid') as string | undefined) : undefined;
  const zone = tzid ? comp.getTimeZoneByID?.(tzid) ?? null : null;

  comp.removeAllProperties('dtstart');
  comp.removeAllProperties('dtend');
  comp.removeAllProperties('duration');

  if (row.all_day) {
    const s = ICAL.Time.fromDateString(allDayStartYmd(row.start_time));
    const e = ICAL.Time.fromDateString(allDayEndYmd(row.end_time));
    if (e.compare(s) < 0) e.year = s.year, e.month = s.month, e.day = s.day;
    e.adjust(1, 0, 0, 0); // DTEND de dia inteiro é exclusivo
    comp.addPropertyWithValue('dtstart', s);
    comp.addPropertyWithValue('dtend', e);
    return;
  }

  const mk = (iso: string) => {
    const t = ICAL.Time.fromJSDate(new Date(iso), true);
    return zone ? t.convertToZone(zone) : t;
  };
  const ps = comp.addPropertyWithValue('dtstart', mk(row.start_time));
  const pe = comp.addPropertyWithValue('dtend', mk(row.end_time));
  if (zone && tzid) {
    ps.setParameter('tzid', tzid);
    pe.setParameter('tzid', tzid);
  }
}

function touch(comp: ICAL.Component) {
  const seq = Number(comp.getFirstPropertyValue('sequence') || 0);
  comp.updatePropertyWithValue('sequence', seq + 1);
  comp.updatePropertyWithValue('dtstamp', nowUtc());
  comp.updatePropertyWithValue('last-modified', nowUtc());
}

function applyFields(comp: ICAL.Component, row: RowForPush) {
  setText(comp, 'summary', row.title);
  setText(comp, 'description', row.description);
  setText(comp, 'location', row.location);
  setTimes(comp, row);
  touch(comp);
}

/** Cria um .ics novo para um compromisso criado no sistema. */
export function buildNewResource(row: RowForPush): string {
  const vcal = new ICAL.Component(['vcalendar', [], []]);
  vcal.addPropertyWithValue('prodid', '-//Mourao Consultoria//MouraoScrum//PT');
  vcal.addPropertyWithValue('version', '2.0');
  vcal.addPropertyWithValue('calscale', 'GREGORIAN');
  const ev = new ICAL.Component('vevent');
  ev.addPropertyWithValue('uid', row.ical_uid);
  ev.addPropertyWithValue('created', nowUtc());
  ev.addPropertyWithValue('sequence', 0);
  vcal.addSubcomponent(ev);
  applyFields(ev, row);
  return vcal.toString();
}

/** Acha, na regra de repetição do evento principal, a ocorrência original com essa chave. */
function findOccurrence(master: ICAL.Component, key: string): ICAL.Time | null {
  const event = new ICAL.Event(master);
  if (!event.isRecurring()) return null;
  const it = event.iterator();
  let next: ICAL.Time | null;
  let guard = 0;
  while ((next = it.next()) && guard++ < 20000) {
    const k = occurrenceKey(next);
    if (k === key) return next;
    if (k > key) return null;
  }
  return null;
}

function findOverride(vcal: ICAL.Component, key: string): ICAL.Component | null {
  for (const v of vcal.getAllSubcomponents('vevent')) {
    const rid = v.getFirstPropertyValue('recurrence-id') as ICAL.Time | null;
    if (rid && occurrenceKey(rid) === key) return v;
  }
  return null;
}

/** Edita o .ics existente com os dados do sistema (só a ocorrência, se for evento repetido). */
export function applyUpdate(data: string, row: RowForPush): string {
  const vcal = new ICAL.Component(ICAL.parse(data));
  const master = vcal.getAllSubcomponents('vevent').find((v) => !v.hasProperty('recurrence-id'));

  if (!row.recurrence_id) {
    const target = master ?? vcal.getFirstSubcomponent('vevent');
    if (!target) throw new Error('Arquivo do iCloud sem VEVENT');
    applyFields(target, row);
    return vcal.toString();
  }

  let override = findOverride(vcal, row.recurrence_id);
  if (!override) {
    if (!master) throw new Error('Ocorrência não encontrada no iCloud');
    const rid = findOccurrence(master, row.recurrence_id);
    if (!rid) throw new Error('Ocorrência não encontrada na regra de repetição');
    override = new ICAL.Component('vevent');
    override.addPropertyWithValue('uid', row.ical_uid);
    const p = override.addPropertyWithValue('recurrence-id', rid);
    const tzid = master.getFirstProperty('dtstart')?.getParameter('tzid');
    if (tzid && !rid.isDate) p.setParameter('tzid', tzid as string);
    // A cópia herda os dados do evento principal (alarmes, convidados etc.).
    for (const prop of master.getAllProperties()) {
      const n = prop.name;
      if (['uid', 'rrule', 'rdate', 'exdate', 'recurrence-id', 'dtstart', 'dtend', 'duration'].includes(n)) continue;
      override.addProperty(ICAL.Property.fromString(prop.toICALString()));
    }
    // Mantém o fuso do principal ao gravar os horários.
    if (tzid && !rid.isDate) override.addPropertyWithValue('dtstart', rid).setParameter('tzid', tzid as string);
    vcal.addSubcomponent(override);
  }
  applyFields(override, row);
  return vcal.toString();
}

/**
 * Exclui uma ocorrência de um evento repetido (EXDATE no principal). Devolve null se o arquivo
 * inteiro deve ser apagado (não sobra nenhuma parte).
 */
export function applyDeleteOccurrence(data: string, key: string): string | null {
  const vcal = new ICAL.Component(ICAL.parse(data));
  const override = findOverride(vcal, key);
  const master = vcal.getAllSubcomponents('vevent').find((v) => !v.hasProperty('recurrence-id'));
  if (override) vcal.removeSubcomponent(override);
  if (!master) {
    return vcal.getAllSubcomponents('vevent').length ? vcal.toString() : null;
  }
  const rid = findOccurrence(master, key);
  if (rid) {
    const p = master.addPropertyWithValue('exdate', rid);
    const tzid = master.getFirstProperty('dtstart')?.getParameter('tzid');
    if (tzid && !rid.isDate) p.setParameter('tzid', tzid as string);
  }
  touch(master);
  return vcal.toString();
}
