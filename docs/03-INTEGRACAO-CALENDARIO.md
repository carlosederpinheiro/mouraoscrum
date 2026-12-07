# 03. Integração Bidirecional: Apple Calendar (iCloud CalDAV) ↔ Supabase

Mantém o calendário **`"Mourão Consultoria Econômica"`** do iCloud sincronizado nos dois sentidos com
`public.calendar_events`. Todo criar/editar/excluir feito no iPhone/iPad/Mac aparece no sistema, e
todo criar/editar/excluir feito no sistema aparece nos aparelhos Apple.

> Até dez/2026 isso era feito por um GitHub Action (iCloud → sistema, "a cada 30 min", que na prática
> rodava a cada 8–10 h) e por uma função Python na Vercel (sistema → iCloud, que ignorava qualquer evento
> vindo da Apple). Os dois foram substituídos pela Edge Function `calendar-sync`.

## 1. Peças

| Peça | Onde | Papel |
| :--- | :--- | :--- |
| Edge Function `calendar-sync` | `supabase/functions/calendar-sync/` | Fala CalDAV com o iCloud (TypeScript, sem dependências pesadas). |
| Fila `calendar_sync_queue` | banco | Uma linha por evento alterado no sistema e ainda não enviado. |
| Gatilhos em `calendar_events` | banco | Colocam a alteração na fila e chamam a função na hora (`pg_net`). |
| `pg_cron` `calendar-sync` | banco | A cada **30 s** chama a função: reenvia pendências e checa o iCloud. |
| `calendar_sync_state` / `calendar_sync_resources` | banco | URL do calendário, CTag, sync-token, ETag de cada arquivo `.ics`. |
| Segredos | Supabase › Edge Functions › Secrets | `APPLE_EMAIL`, `APPLE_APP_PASSWORD`. O segredo interno `calendar_sync_secret` fica no Vault. |

## 2. Sistema → iCloud (alguns segundos)

1. A tela grava em `calendar_events` (usuário logado).
2. O gatilho `calendar_sync_enqueue` põe o evento na fila e `calendar_sync_kick` chama a função.
3. A função lê o `.ics` atual no iCloud, troca só título/descrição/local/horários e grava com `If-Match`
   (se alguém mudou no meio tempo, relê e reaplica: vale a edição mais recente).
   * Evento novo: cria `<id>.ics`.
   * Ocorrência de evento repetido: edita só aquela ocorrência (`RECURRENCE-ID`); excluir vira `EXDATE`.
4. Se o iCloud falhar, o item fica na fila com espera crescente (1, 2, 4… até 60 min) e o cron tenta de novo.

Gravações feitas pela própria sincronização (variável `app.calendar_sync = on`) ou com a chave de serviço
não voltam para a fila, o que evita laços.

## 3. iCloud → sistema (até ~30 s)

O iCloud **não avisa** mudanças (não há webhook), então a função pergunta a cada 30 s:

1. `PROPFIND getctag` (poucos bytes). Se não mudou, termina.
2. Se mudou, `sync-collection` com o sync-token traz só os arquivos alterados/apagados; `calendar-multiget`
   baixa os alterados.
3. Eventos repetidos viram uma linha por ocorrência entre −365 e +400 dias (`id = <UID>_<AAAAMMDDTHHMMSS>`).
4. Uma vez por dia é feita uma releitura completa da janela (estende os repetidos e corrige desvios).
5. Linhas com envio pendente na fila não são sobrescritas (a edição do sistema ainda vai subir).

O botão "Sincronizar" da Agenda chama a função na hora (`mode: manual`).

## Custos

Plano gratuito do Supabase: 500 mil chamadas de função por mês. O cron de 30 s usa ~86 mil/mês;
o histórico do `pg_cron` deste job é limpo diariamente (`calendar-sync-cleanup`).

## Diagnóstico rápido

```sql
select * from calendar_sync_state;                       -- última leitura, último erro
select * from calendar_sync_queue order by created_at;   -- envios pendentes e erros
select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'calendar-sync')
 order by start_time desc limit 5;
```
Logs da função: Supabase › Edge Functions › calendar-sync › Logs.

---

## 4. Tratamento de Fuso Horário no Frontend

O escritório opera no fuso horário do Brasil (`UTC-4` / `UTC-3`). Um bug clássico já corrigido na codebase:
- **NÃO fazer:** `new Date().toISOString().split('T')[0]` — às 21h em `UTC-4`, `toISOString()` já retorna `01:00` do **dia seguinte**, destacando amanhã como "Hoje" e filtrando errado a prévia do Dashboard.
- **SEMPRE fazer:** Utilizar a função auxiliar `formatLocalDate(d: Date)` (presente em `CalendarView.tsx` e `DashboardView.tsx`):
  ```ts
  const formatLocalDate = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  ```
- Ao gravar no Supabase (`CalendarView.tsx`), a data/hora local é convertida para ISO UTC (`new Date(`${formStartDate}T${formStartTime}:00`).toISOString()`), garantindo compatibilidade universal com `timestamptz` e com o iCloud.

---
