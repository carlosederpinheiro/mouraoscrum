// Regras da sincronização nos dois sentidos (iCloud <-> calendar_events).
import type { SupabaseClient } from '@supabase/supabase-js';
import { CalDav, CalDavError, type Resource } from './caldav.ts';
import { applyDeleteOccurrence, applyUpdate, buildNewResource, parseResource, type RowForPush } from './ics.ts';

/** Janela em que eventos repetidos são expandidos em ocorrências. */
const PAST_DAYS = 365;
const FUTURE_DAYS = 400;
/** Uma releitura completa por dia estende a janela dos eventos repetidos e corrige qualquer desvio. */
const FULL_SYNC_EVERY_MS = 24 * 3600_000;

type State = {
  calendar_url: string | null;
  ctag: string | null;
  sync_token: string | null;
  last_full_sync_at: string | null;
};

type QueueItem = {
  event_id: string;
  op: 'upsert' | 'delete';
  old_row: Record<string, unknown> | null;
  attempts: number;
  version: number;
};

export class CalendarSync {
  constructor(private db: SupabaseClient, private dav: CalDav, private calendarName: string) {}

  private window() {
    const now = Date.now();
    return { from: new Date(now - PAST_DAYS * 86400_000), to: new Date(now + FUTURE_DAYS * 86400_000) };
  }

  private async rpc(fn: string, args: Record<string, unknown>) {
    const { data, error } = await this.db.rpc(fn, args);
    if (error) throw new Error(`${fn}: ${error.message}`);
    return data;
  }

  private async state(): Promise<State> {
    const { data, error } = await this.db.from('calendar_sync_state').select('*').eq('id', 1).single();
    if (error) throw new Error(`calendar_sync_state: ${error.message}`);
    return data as State;
  }

  private async saveState(patch: Record<string, unknown>) {
    const { error } = await this.db.from('calendar_sync_state').update(patch).eq('id', 1);
    if (error) throw new Error(`calendar_sync_state: ${error.message}`);
  }

  private async calendarUrl(st: State): Promise<string> {
    if (st.calendar_url) return st.calendar_url;
    const url = await this.dav.findCalendar(this.calendarName);
    await this.saveState({ calendar_url: url });
    return url;
  }

  // -------------------------------------------------------------------------------------------
  // Trava: só uma execução por vez (cron, envio e botão "Sincronizar agora").
  // -------------------------------------------------------------------------------------------
  async lock(seconds: number): Promise<boolean> {
    return Boolean(await this.rpc('calendar_sync_lock', { p_seconds: seconds }));
  }
  async unlock() {
    await this.rpc('calendar_sync_unlock', {});
  }
  async recordError(err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    await this.saveState({ last_error: msg.slice(0, 1000), last_error_at: new Date().toISOString() });
  }

  // -------------------------------------------------------------------------------------------
  // iCloud -> sistema
  // -------------------------------------------------------------------------------------------
  private async applyResource(res: Resource, from: Date, to: Date) {
    let parsed;
    try {
      parsed = parseResource(res.data, from, to);
    } catch (e) {
      console.error('ics inválido', res.href, e);
      return;
    }
    if (!parsed) return;
    await this.rpc('calendar_sync_apply', {
      p_href: res.href,
      p_etag: res.etag,
      p_uid: parsed.uid,
      p_recurring: parsed.recurring,
      p_rows: parsed.rows,
    });
  }

  /** Busca mudanças no iCloud. Normalmente é só uma checagem leve do CTag. */
  async pull(): Promise<{ mode: 'unchanged' | 'incremental' | 'full'; changed: number; removed: number }> {
    const st = await this.state();
    const url = await this.calendarUrl(st);
    const remote = await this.dav.getState(url);
    const { from, to } = this.window();
    const fullDue =
      !st.sync_token ||
      !st.last_full_sync_at ||
      Date.now() - new Date(st.last_full_sync_at).getTime() > FULL_SYNC_EVERY_MS;
    const now = new Date().toISOString();

    if (!fullDue && remote.ctag && remote.ctag === st.ctag) {
      await this.saveState({ last_pull_at: now });
      return { mode: 'unchanged', changed: 0, removed: 0 };
    }

    if (!fullDue) {
      try {
        const diff = await this.dav.syncCollection(url, st.sync_token!);
        if (diff.removed.length) await this.rpc('calendar_sync_remove', { p_hrefs: diff.removed });

        // Ignora o que já temos na mesma versão (ex.: alterações que nós mesmos acabamos de enviar).
        let toFetch = diff.changed.map((c) => c.href);
        if (diff.changed.length) {
          const { data } = await this.db
            .from('calendar_sync_resources')
            .select('href, etag')
            .in('href', diff.changed.map((c) => c.href));
          const known = new Map((data ?? []).map((r: { href: string; etag: string | null }) => [r.href, r.etag]));
          toFetch = diff.changed.filter((c) => !c.etag || known.get(c.href) !== c.etag).map((c) => c.href);
        }
        const resources = toFetch.length ? await this.dav.multiget(url, toFetch) : [];
        for (const r of resources) await this.applyResource(r, from, to);

        await this.saveState({ ctag: remote.ctag, sync_token: diff.token ?? remote.syncToken, last_pull_at: now });
        return { mode: 'incremental', changed: resources.length, removed: diff.removed.length };
      } catch (e) {
        // Token expirado ou recusado: cai para a releitura completa.
        if (!(e instanceof CalDavError) || ![400, 403, 409, 412, 507].includes(e.status)) throw e;
        console.warn('sync-token recusado, fazendo releitura completa', e.message);
      }
    }

    // Releitura completa da janela. O token foi lido antes, então nada se perde entre as etapas.
    const resources = await this.dav.queryRange(url, from, to);
    for (const r of resources) await this.applyResource(r, from, to);
    await this.rpc('calendar_sync_full_cleanup', {
      p_hrefs: resources.map((r) => r.href),
      p_from: from.toISOString(),
      p_to: to.toISOString(),
    });
    await this.saveState({
      ctag: remote.ctag,
      sync_token: remote.syncToken,
      last_pull_at: now,
      last_full_sync_at: now,
    });
    return { mode: 'full', changed: resources.length, removed: 0 };
  }

  // -------------------------------------------------------------------------------------------
  // Sistema -> iCloud
  // -------------------------------------------------------------------------------------------

  /** Envia tudo o que está na fila. Devolve quantos foram enviados e quantos falharam. */
  async push(): Promise<{ sent: number; failed: number }> {
    let sent = 0;
    let failed = 0;
    for (let round = 0; round < 10; round++) {
      const { data, error } = await this.db
        .from('calendar_sync_queue')
        .select('event_id, op, old_row, attempts, version')
        .lte('next_attempt_at', new Date().toISOString())
        .order('created_at', { ascending: true })
        .limit(25);
      if (error) throw new Error(`calendar_sync_queue: ${error.message}`);
      const items = (data ?? []) as QueueItem[];
      if (items.length === 0) break;

      for (const item of items) {
        try {
          await this.pushOne(item);
          // Só sai da fila se ninguém editou de novo enquanto enviávamos.
          await this.db.from('calendar_sync_queue').delete().eq('event_id', item.event_id).eq('version', item.version);
          sent++;
        } catch (e) {
          failed++;
          const msg = e instanceof Error ? e.message : String(e);
          console.error('falha ao enviar para o iCloud', item.event_id, msg);
          const waitMin = Math.min(2 ** item.attempts, 60);
          await this.db
            .from('calendar_sync_queue')
            .update({
              attempts: item.attempts + 1,
              last_error: msg.slice(0, 1000),
              next_attempt_at: new Date(Date.now() + waitMin * 60_000).toISOString(),
            })
            .eq('event_id', item.event_id)
            .eq('version', item.version);
        }
      }
    }
    return { sent, failed };
  }

  private async pushOne(item: QueueItem) {
    const st = await this.state();
    const url = await this.calendarUrl(st);

    if (item.op === 'delete') {
      const old = item.old_row ?? {};
      const href = old.href as string | null;
      if (!href) return; // nunca chegou ao iCloud
      const occurrence = old.recurrence_id as string | null;
      if (!occurrence) {
        await this.dav.delete(href, null);
        await this.rpc('calendar_sync_remove', { p_hrefs: [href] });
        return;
      }
      const res = await this.dav.get(href);
      if (!res) return;
      const updated = applyDeleteOccurrence(res.data, occurrence);
      if (updated === null) {
        await this.dav.delete(href, res.etag);
        await this.rpc('calendar_sync_remove', { p_hrefs: [href] });
      } else {
        const etag = await this.dav.put(href, updated, res.etag);
        await this.rpc('calendar_sync_set_etag', { p_href: href, p_etag: etag });
      }
      return;
    }

    const { data: row, error } = await this.db
      .from('calendar_events')
      .select('id, href, ical_uid, recurrence_id, title, description, location, start_time, end_time, all_day')
      .eq('id', item.event_id)
      .maybeSingle();
    if (error) throw new Error(`calendar_events: ${error.message}`);
    if (!row) return; // apagado depois; a exclusão tem o próprio item na fila

    const pushRow: RowForPush = {
      ical_uid: row.ical_uid ?? row.id,
      recurrence_id: row.recurrence_id,
      title: row.title,
      description: row.description,
      location: row.location,
      start_time: row.start_time,
      end_time: row.end_time,
      all_day: row.all_day,
    };

    if (!row.href) {
      // Compromisso novo criado no sistema.
      const href = new URL(`${encodeURIComponent(pushRow.ical_uid)}.ics`, url.endsWith('/') ? url : url + '/').toString();
      try {
        const etag = await this.dav.put(href, buildNewResource({ ...pushRow, recurrence_id: null }), null);
        await this.rpc('calendar_sync_link', { p_id: row.id, p_href: href, p_uid: pushRow.ical_uid, p_etag: etag });
        return;
      } catch (e) {
        if (!(e instanceof CalDavError) || e.status !== 412) throw e;
        // Já existe (envio anterior que não chegou a ser confirmado): segue como edição.
        await this.rpc('calendar_sync_link', { p_id: row.id, p_href: href, p_uid: pushRow.ical_uid, p_etag: null });
        row.href = href;
      }
    }

    // Edição: lê a versão atual, aplica só os campos do sistema e grava exigindo a mesma versão.
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await this.dav.get(row.href);
      if (!res) {
        if (pushRow.recurrence_id) return; // evento repetido sumiu do iCloud; a próxima leitura limpa
        const etag = await this.dav.put(row.href, buildNewResource(pushRow), null);
        await this.rpc('calendar_sync_set_etag', { p_href: row.href, p_etag: etag });
        return;
      }
      try {
        const etag = await this.dav.put(row.href, applyUpdate(res.data, pushRow), res.etag);
        await this.rpc('calendar_sync_set_etag', { p_href: row.href, p_etag: etag });
        return;
      } catch (e) {
        // Mudou no iCloud entre a leitura e a gravação: lê de novo e reaplica (vale a edição mais recente).
        if (!(e instanceof CalDavError) || e.status !== 412 || attempt === 1) throw e;
      }
    }
  }
}
