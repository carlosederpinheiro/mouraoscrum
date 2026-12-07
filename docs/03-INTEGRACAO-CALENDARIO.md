# 03. Integração Bidirecional: Apple Calendar (iCloud CalDAV) ↔ Supabase

Esta é a integração mais sensível da infraestrutura do MourãoScrum. Ela mantém o calendário corporativo **`"Mourão Consultoria Econômica"`** (hospedado no iCloud) sincronizado nos dois sentidos com a tabela `public.calendar_events` no Supabase e exibido em tempo real na interface web.

---

## 1. Diagrama de Sequência dos Dois Fluxos

```mermaid
sequenceDiagram
    autonumber
    participant iPhone as Apple Calendar (iPhone/Mac)
    participant iCloud as iCloud CalDAV (caldav.icloud.com)
    participant GHA as GitHub Actions (Cron 30 min)
    participant SB as Supabase (calendar_events)
    participant Vercel as Vercel Function (/api/webhook)
    participant Web as MourãoScrum (Browser)

    Note over iPhone,Web: FLUXO A: Apple Calendar -> Sistema (a cada 30 min)
    iPhone->>iCloud: Usuário cria/edita/exclui evento
    GHA->>iCloud: calendar.search(now-30d .. now+90d, expand=True)
    iCloud-->>GHA: Eventos VEVENT expandidos
    GHA->>SB: UPSERT calendar_events (source='apple')
    GHA->>SB: DELETE órfãos (source='apple' ausentes na Apple)
    SB-->>Web: Realtime (postgres_changes) atualiza UI

    Note over iPhone,Web: FLUXO B: Sistema -> Apple Calendar (Tempo Real)
    Web->>SB: INSERT / UPDATE / DELETE (source='system')
    SB->>Vercel: Database Webhook POST /api/webhook (Timeout 15s)
    Vercel->>Vercel: Verifica source != 'apple' (Anti-loop)
    Vercel->>iCloud: save_event() / PUT .ics / DELETE .ics
    iCloud-->>Vercel: 200 OK
    iCloud-->>iPhone: Push nativo iCloud para dispositivos Apple
```

---

## 2. Fluxo A — Apple Calendar → Supabase (GitHub Actions)

- **Workflow:** `.github/workflows/cron-sync.yml`
- **Script:** `scripts/sync_apple.py`
- **Frequência:** A cada 30 minutos (`cron: '*/30 * * * *'`) + disparo manual via aba **Actions** do GitHub (`workflow_dispatch`).
- **Runtime:** `ubuntu-latest`, Python `3.11`, dependências de `requirements.txt`.

### Como o `scripts/sync_apple.py` funciona passo a passo
1. Conecta ao Supabase usando `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.
2. Autentica no iCloud CalDAV (`https://caldav.icloud.com/`) usando `APPLE_EMAIL` e `APPLE_APP_PASSWORD` (Senha Específica de App gerada em `appleid.apple.com`).
3. Percorre `principal.calendars()` até encontrar exatamente o calendário cujo `cal.name.strip() == "Mourão Consultoria Econômica"`.
4. Busca eventos na janela deslizante de **`-30 dias` até `+90 dias`** a partir de `now(UTC)` com `expand=True`.
5. **Tratamento de Eventos Recorrentes (CRÍTICO):**
   - Quando `expand=True` expande uma reunião semanal/mensal, todas as ocorrências compartilham o mesmo `UID`.
   - Enviar múltiplos registros com o mesmo `id` num único `upsert()` causa erro PostgreSQL `21000` (`ON CONFLICT DO UPDATE command cannot affect row a second time`).
   - **Solução aplicada:** Se existir `recurrence-id`, o script compõe o ID único como `f"{uid}_{rec_val}"` (ex: `ABC123_20261020T140000`) e deduplica no dicionário `payload_map[event_id]`.
6. **Tratamento de Eventos de Dia Inteiro (`all_day`):**
   - No `icalendar`, eventos de dia inteiro retornam `datetime.date` (não `datetime.datetime`).
   - O script detecta `all_day = not isinstance(dtstart, datetime.datetime)` e converte para `00:00:00Z` até `23:59:59Z`.
7. **Upsert no Supabase:** Todos os eventos importados recebem `"source": "apple"`.
8. **Reconciliação de Exclusões (Anti-Eventos Fantasma):**
   - Consulta no Supabase todos os `id` onde `source = 'apple'` dentro da mesma janela (`-30d` a `+90d`).
   - Calcula `orphaned_uids = db_uids - apple_uids`.
   - Deleta do Supabase qualquer registro órfão que tenha sido apagado no iPhone/Mac.

---

## 3. Fluxo B — Supabase → Apple Calendar (Vercel Serverless Function)

- **Endpoint:** `https://tarefas.mouraoconsultoriaeconomica.com/api/webhook`
- **Código:** `api/webhook.py` (FastAPI)
- **Roteamento Vercel:** `vercel.json` redireciona `/api/(.*)` → `/api/webhook.py`.
- **Acionador:** Supabase Database Webhook `sync-to-apple-calendar` na tabela `public.calendar_events`.

### Regras e Mecânicas Críticas em `api/webhook.py`

1. **Proteção Opcional por Header Secreto:**
   - Se a variável de ambiente `WEBHOOK_SECRET` estiver definida na Vercel, a função exige o header HTTP `x-webhook-secret` idêntico; caso contrário retorna `HTTP 401`.
2. **Prevenção de Loop Infinito (`source == "apple"`):**
   - Quando o `scripts/sync_apple.py` grava eventos no Supabase com `source: "apple"`, o Database Webhook é disparado.
   - A função checa `if target_record.get("source") == "apple": return {"status": "ignored", "reason": "source is apple"}`.
   - **Efeito colateral importante para o negócio:** Se um usuário editar ou excluir no MourãoScrum um evento que foi **originalmente criado no iPhone/Mac (`source='apple'`)**, o webhook **ignorará** essa alteração e a mudança não voltará para o iCloud (inclusive o próximo cron de 30 min pode sobrescrever a edição local!). Apenas eventos criados no sistema (`source='system'`) são espelhados em `UPDATE`/`DELETE` para o iCloud. *(Ver sugestão de melhoria na Doc 06).*
3. **Contorno do erro `412 Precondition Failed` do iCloud:**
   - O método `calendar.event_by_uid()` da biblioteca `caldav` falha nos servidores da Apple com `ReportError: 412 Precondition Failed`.
   - **Solução aplicada em `UPDATE` e `DELETE`:** Monta diretamente a URL do recurso `.ics`:
     ```python
     event_url = f"{str(calendar.url).rstrip('/')}/{event_uid}.ics"
     ```
   - Em `UPDATE`, tenta atualizar via `calendar.event(url=event_url)` e faz fallback para `calendar.save_event(...)`.
   - Em `DELETE`, tenta `calendar.client.delete(event_url)` e faz fallback buscando no intervalo `-30d` a `+90d` pelo campo `uid`.
4. **Por que o Timeout do Supabase Webhook DEVE ser `>= 15000 ms`:**
   - Funções Python Serverless na Vercel sofrem **Cold Start** após alguns minutos sem uso.
   - O tempo combinado de `Cold Start Python + Handshake TLS com caldav.icloud.com + Autenticação + CalDAV PUT` leva entre **6 e 10 segundos**.
   - Com o timeout padrão de `5000 ms` do Supabase, o `pg_net` abortava a conexão antes da Apple responder. **Mantenha sempre `15000 ms` (ou `20000 ms`) e header `Content-Type: application/json`.**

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

## 5. Runbook de Troubleshooting (Solução de Problemas)

| Sintoma | Causa Provável | Como Diagnosticar e Resolver |
| :--- | :--- | :--- |
| Evento criado no sistema salvou no Supabase mas não apareceu no iPhone/Mac | Timeout no Supabase Webhook (`< 15s`), header `Content-Type` ausente, ou falha de Cold Start na Vercel. | 1. Verifique **Supabase → Database → Webhooks → Deliveries/History**.<br>2. Confirme `Timeout >= 15000 ms` e header `Content-Type: application/json`.<br>3. Teste o endpoint manualmente com `curl` (comando abaixo). |
| Eventos criados no iPhone pararam de aparecer no sistema | Senha de app da Apple expirou/foi revogada, ou GitHub Actions desativou o cron por inatividade do repo (60 dias sem commit). | 1. Abra a aba **Actions** no GitHub e veja o log de *"Sincronizar Apple Calendar com Supabase"*.<br>2. Reative o workflow ou gere nova App-Specific Password em `appleid.apple.com` e atualize o secret `APPLE_APP_PASSWORD` no GitHub **e** na Vercel. |
| Erro `Calendário 'Mourão Consultoria Econômica' não encontrado` | Alguém renomeou o calendário no iCloud (até um espaço extra ou acento diferente). | Verifique o nome exato do calendário no iCloud e ajuste `CALENDAR_NAME` em `api/webhook.py` e `scripts/sync_apple.py`. |
| Erro `Invalid isoformat string` ao testar `webhook.py` localmente | Python local `< 3.11` não aceita sufixo `Z` ou `+00` sem `:00` em `fromisoformat()`. | Utilize Python `3.11+` localmente (mesma versão do runtime da Vercel e do GitHub Actions). |

### Comando de Teste Rápido do Webhook (Smoke Test)
```bash
curl -i -X POST https://tarefas.mouraoconsultoriaeconomica.com/api/webhook \
  -H "Content-Type: application/json" \
  -d '{"type": "PING"}'
```
**Resposta esperada (`HTTP 200`):**
```json
{"status":"success","action":"PING","id":null}
```
*(Se `WEBHOOK_SECRET` estiver ativado, inclua `-H "x-webhook-secret: <SEU_SEGREDO>"`.)*
