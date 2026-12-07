// Sincronização bidirecional Apple Calendar (iCloud) <-> calendar_events.
//
// Chamado por:
//  - pg_cron a cada 30 s (mode "cron"): envia a fila e checa se algo mudou no iCloud;
//  - gatilho do banco logo após uma gravação no sistema (mode "push"): envia a fila;
//  - botão "Sincronizar agora" da Agenda (usuário logado, mode "manual").
import { createClient } from '@supabase/supabase-js';
import { CalDav } from './caldav.ts';
import { CalendarSync } from './sync.ts';

const CALENDAR_NAME = Deno.env.get('APPLE_CALENDAR_NAME') ?? 'Mourão Consultoria Econômica';
const LOCK_SECONDS = 120;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

/** Credenciais do iCloud: segredos da função (Supabase > Edge Functions > Secrets). */
function makeSync() {
  const user = Deno.env.get('APPLE_EMAIL');
  const pass = Deno.env.get('APPLE_APP_PASSWORD');
  if (!user || !pass) throw new Error('Segredos APPLE_EMAIL / APPLE_APP_PASSWORD não configurados');
  return new CalendarSync(db, new CalDav(user, pass), CALENDAR_NAME);
}

/** Confere o segredo enviado pelo banco (pg_cron e gatilho) com o que está no Vault. */
async function validSecret(given: string | null): Promise<boolean> {
  if (!given) return false;
  const { data, error } = await db.rpc('calendar_sync_check_secret', { p_secret: given });
  return !error && data === true;
}

async function run(mode: 'cron' | 'push' | 'manual') {
  const sync = makeSync();
  // O botão espera alguns segundos se outra execução estiver em andamento.
  let locked = await sync.lock(LOCK_SECONDS);
  for (let i = 0; !locked && mode === 'manual' && i < 20; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    locked = await sync.lock(LOCK_SECONDS);
  }
  if (!locked) return { busy: true };

  const started = Date.now();
  try {
    const pushed = await sync.push();
    const pulled = mode === 'push' ? null : await sync.pull();
    const pushedAfter = mode === 'push' ? null : await sync.push();
    const result = { mode, pushed, pulled, pushedAfter, ms: Date.now() - started };
    console.log(JSON.stringify(result));
    return result;
  } catch (e) {
    console.error('calendar-sync falhou', e);
    await sync.recordError(e).catch(() => {});
    throw e;
  } finally {
    await sync.unlock().catch(() => {});
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  let mode: 'cron' | 'push' | 'manual';
  if (await validSecret(req.headers.get('x-sync-secret'))) {
    const body = await req.json().catch(() => ({}));
    mode = body?.mode === 'push' ? 'push' : 'cron';
  } else {
    // Usuário logado no sistema (botão "Sincronizar agora").
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data, error } = token ? await db.auth.getUser(token) : { data: null, error: true };
    if (error || !data?.user) return json({ error: 'unauthorized' }, 401);
    mode = 'manual';
  }

  if (mode === 'manual') {
    try {
      return json(await run(mode));
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : String(e) }, 502);
    }
  }

  // Cron e gatilho do banco: responde na hora e trabalha em segundo plano.
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil(run(mode).catch(() => {}));
  return json({ accepted: true, mode }, 202);
});
