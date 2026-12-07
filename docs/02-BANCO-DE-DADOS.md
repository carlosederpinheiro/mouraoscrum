# 02. Banco de Dados & Supabase

O banco de dados do MourãoScrum é hospedado no **Supabase (PostgreSQL)**, que também provê **Autenticação (`auth.users`)**, **Realtime (WebSockets)** e **Database Webhooks (`pg_net`)**.

- **URL do Projeto Supabase:** `https://enamvoamthbfimtsvgqa.supabase.co`
- **Schema utilizado pela aplicação:** `public` (e `auth` gerenciado pelo Supabase)
- **Cliente Frontend:** `src/lib/supabase.ts`

---

## 1. Diagrama Entidade-Relacionamento (ER)

```mermaid
erDiagram
    profiles ||--o{ macro_areas : "po_id (Product Owner)"
    profiles ||--o{ project_members : "profile_id"
    profiles ||--o{ task_assignees : "profile_id"
    profiles ||--o{ personal_tasks : "profile_id"

    companies ||--o{ projects : "company_id"
    companies ||--o{ tasks : "company_id"
    companies ||--o{ personal_tasks : "company_id"

    macro_areas ||--o{ projects : "macro_area_id"
    projects ||--o{ project_members : "project_id"
    projects ||--o{ sprints : "project_id"
    sprints ||--o{ tasks : "sprint_id"

    tasks ||--o{ task_assignees : "task_id"
    tasks ||--o{ task_checklists : "task_id"

    personal_tasks ||--o{ personal_task_checklists : "personal_task_id"

    profiles {
        uuid id PK
        text full_name
        text role
        text job_title
        text email
        text avatar_url
    }

    companies {
        uuid id PK
        text name
        text cnpj
        text industry
        text contact_person
        text logo_url
    }

    macro_areas {
        uuid id PK
        text name
        uuid po_id FK
        text icon
        text color
        timestamptz created_at
    }

    projects {
        uuid id PK
        text name
        text description
        uuid macro_area_id FK
        uuid company_id FK
    }

    project_members {
        uuid project_id FK
        uuid profile_id FK
    }

    sprints {
        uuid id PK
        text title
        uuid project_id FK
        date start_date
        date end_date
        text status
    }

    tasks {
        uuid id PK
        text title
        text status
        text priority
        date due_date
        uuid sprint_id FK
        uuid company_id FK
        timestamptz created_at
    }

    task_assignees {
        uuid task_id FK
        uuid profile_id FK
    }

    task_checklists {
        uuid id PK
        uuid task_id FK
        text title
        boolean is_completed
        timestamptz created_at
    }

    personal_tasks {
        uuid id PK
        uuid profile_id FK
        text title
        text status
        text priority
        date due_date
        uuid company_id FK
        timestamptz created_at
    }

    personal_task_checklists {
        uuid id PK
        uuid personal_task_id FK
        text title
        boolean is_completed
        timestamptz created_at
    }

    calendar_events {
        text id PK
        text title
        text description
        text location
        timestamptz start_time
        timestamptz end_time
        boolean all_day
        text calendar_name
        text status
        text source
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 2. Especificação Detalhada das 12 Tabelas

### 2.1 `public.profiles`
Espelho de usuários autenticados em `auth.users` com metadados de colaborador.

| Coluna | Tipo | Obrigatório | Descrição / Valores |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` (PK, FK → `auth.users.id`) | Sim | Mesmo UUID do usuário no Supabase Auth. |
| `full_name` | `text` | Sim | Nome completo exibido no sistema e usado para associação em cards/notificações. |
| `role` | `text` | Sim | `'admin'` (acesso total, inclui aba *Time / Staff*) ou `'staff'` (acesso padrão). |
| `job_title` | `text` | Não | Cargo/profissão (ex: *"Consultor Econômico"*). |
| `email` | `text` | Não | E-mail corporativo do colaborador. |
| `avatar_url` | `text` | Não | URL externa de imagem (ou fallback `ui-avatars.com`). No `useScrumData`, `http://` é convertido para `https://`. |

> **Atenção:** A associação de responsáveis em várias telas do frontend (como `MyActivitiesView`, `DashboardView` e `App.tsx` notificações) compara o **`full_name`** normalizado (sem acentos, lowercase) e **não** o `profile.id`. Ao renomear um usuário em `profiles`, certifique-se de que não haja duplicidade de nomes.

---

### 2.2 `public.companies`
Empresas / clientes atendidos pela consultoria.

| Coluna | Tipo | Obrigatório | Descrição |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` (PK) | Sim | Identificador único. |
| `name` | `text` | Sim | Razão social / nome fantasia. |
| `cnpj` | `text` | Não | CNPJ formatado. |
| `industry` | `text` | Não | Setor / indústria. |
| `contact_person` | `text` | Não | Ponto de contato na empresa. |
| `logo_url` | `text` | Não | URL de logotipo (opcional, exibido na busca global). |

---

### 2.3 `public.macro_areas`
Departamentos ou linhas estratégicas de serviço (ex: *Estudo de Viabilidade Econômica*, *Contábil*, *PPB*, *Projetos*).

| Coluna | Tipo | Obrigatório | Descrição |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` (PK) | Sim | Identificador único. |
| `name` | `text` | Sim | Nome da macroárea (possui restrição de unicidade sugerida pela mensagem de erro em `App.tsx`). |
| `po_id` | `uuid` (FK → `profiles.id`) | Não | Product Owner responsável pela macroárea. |
| `icon` | `text` | Não | Metadado opcional (atualmente os ícones são mapeados via `switch(name)` em `App.tsx` e `DashboardView.tsx`). |
| `color` | `text` | Não | Cor opcional. |
| `created_at` | `timestamptz` | Não | Timestamp de criação. |

---

### 2.4 `public.projects` & `public.project_members`
Projetos vinculados a uma macroárea e opcionalmente a um cliente (`company_id`).

**`projects`:**
| Coluna | Tipo | Obrigatório | Descrição |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` (PK) | Sim | Identificador único. |
| `name` | `text` | Sim | Nome do projeto. |
| `description` | `text` | Não | Descrição do projeto. |
| `macro_area_id` | `uuid` (FK → `macro_areas.id`) | Sim | Macroárea pai (cascade delete esperado ao excluir macroárea). |
| `company_id` | `uuid` (FK → `companies.id`) | Não | Empresa cliente associada ao projeto. |

**`project_members` (tabela pivô N:N):**
| Coluna | Tipo | Descrição |
| :--- | :--- | :--- |
| `project_id` | `uuid` (FK → `projects.id`) | Projeto. |
| `profile_id` | `uuid` (FK → `profiles.id`) | Membro da equipe alocado. Define quem aparece como opção de responsável ao criar tarefas naquele projeto (`TaskEditModal`). |

---

### 2.5 `public.sprints`
Ciclos/etapas de execução dentro de um projeto.

| Coluna | Tipo | Obrigatório | Valores / Descrição |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` (PK) | Sim | Identificador único. |
| `project_id` | `uuid` (FK → `projects.id`) | Sim | Projeto pai. |
| `title` | `text` | Sim | Título da sprint (ex: *"Sprint 1: Levantamento"*). |
| `start_date` | `date` / `text` | Não | Data de início (`YYYY-MM-DD`). Padrão na criação: hoje. |
| `end_date` | `date` / `text` | Não | Data de término (`YYYY-MM-DD`). Padrão na criação: hoje + 14 dias. |
| `status` | `text` | Não | `'planejamento'`, `'em_andamento'`, `'concluido'`, `'cancelado'`. |

---

### 2.6 `public.tasks`, `public.task_assignees` & `public.task_checklists`
Tarefas corporativas vinculadas a uma sprint.

**`tasks`:**
| Coluna | Tipo | Obrigatório | Valores / Descrição |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` (PK) | Sim | Identificador único. |
| `sprint_id` | `uuid` (FK → `sprints.id`) | Sim | Sprint pai. |
| `title` | `text` | Sim | Título/descrição curta da tarefa. |
| `status` | `text` / `enum` | Sim | **EM PORTUGUÊS NO BANCO:** `'a_fazer'`, `'em_andamento'`, `'em_revisao'`, `'concluido'`. |
| `priority` | `text` / `enum` | Sim | `'low'`, `'medium'`, `'high'`. |
| `due_date` | `date` / `text` | Não | Data limite (`YYYY-MM-DD`). |
| `company_id` | `uuid` (FK → `companies.id`) | Não | Empresa diretamente associada à tarefa (além da empresa do projeto). |
| `created_at` | `timestamptz` | Não | Usado para alertas de "Nova Tarefa" nas últimas 48h. |

**`task_assignees` (pivô N:N):** `task_id` (FK → `tasks.id`), `profile_id` (FK → `profiles.id`).
- Na edição de tarefa (`TaskEditModal`), a estratégia atual faz `DELETE` de todos os `task_assignees` daquela `task_id` seguido de `INSERT` da nova lista.

**`task_checklists`:** `id` (PK), `task_id` (FK → `tasks.id`), `title` (`text`), `is_completed` (`boolean`), `created_at` (`timestamptz`).
- Na edição, também usa estratégia `DELETE` + `INSERT` para sincronizar a lista de subtarefas.

---

### 2.7 `public.personal_tasks` & `public.personal_task_checklists`
Tarefas particulares do usuário criadas na aba **Minhas Atividades**.

**`personal_tasks`:**
| Coluna | Tipo | Obrigatório | Valores / Descrição |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` (PK) | Sim | Identificador único. |
| `profile_id` | `uuid` (FK → `profiles.id`) | Sim | Dono da tarefa pessoal. |
| `title` | `text` | Sim | Título da atividade. |
| `status` | `text` | Sim | **EM INGLÊS NO BANCO:** `'todo'`, `'in-progress'`, `'review'`, `'done'`. |
| `priority` | `text` | Sim | `'low'`, `'medium'`, `'high'`. |
| `due_date` | `date` / `text` | Não | Prazo opcional (`YYYY-MM-DD`). |
| `company_id` | `uuid` (FK → `companies.id`) | Não | Cliente opcional vinculado. |
| `created_at` | `timestamptz` | Não | Timestamp de criação. |

**`personal_task_checklists`:** `id` (PK), `personal_task_id` (FK → `personal_tasks.id`), `title` (`text`), `is_completed` (`boolean`), `created_at` (`timestamptz`).

> **PEGADINHA CRÍTICA DE SCHEMA (Status Diferente entre `tasks` e `personal_tasks`):**
> - Em `public.tasks`, o banco espera valores em **português** (`a_fazer`, `em_andamento`, `em_revisao`, `concluido`). Use sempre `mapStatusToDB()` ao gravar e `mapStatusFromDB()` ao ler (`src/lib/utils.ts`).
> - Em `public.personal_tasks`, o código grava e lê diretamente em **inglês** (`todo`, `in-progress`, `review`, `done`) **sem** usar `mapStatusToDB()`. Se você aplicar `mapStatusToDB()` em `personal_tasks`, o Kanban pessoal deixará de exibir a tarefa nas colunas corretas!

---

### 2.8 `public.calendar_events`
Tabela central de sincronização bidirecional entre o MourãoScrum e o Apple Calendar (iCloud).

| Coluna | Tipo | Obrigatório | Valores / Descrição |
| :--- | :--- | :---: | :--- |
| `id` | `text` (PK) | Sim | **Tipo `text`, NÃO `uuid`!** Recebe UUID (quando criado pelo sistema via `crypto.randomUUID()`), UID CalDAV (quando criado na Apple) ou ID composto `{uid}_{YYYYMMDDTHHMMSS}` (para instâncias expandidas de eventos recorrentes da Apple). |
| `title` | `text` | Sim | Título (`SUMMARY` no iCalendar). |
| `description` | `text` | Não | Pauta / observações (`DESCRIPTION`). |
| `location` | `text` | Não | Sala física ou link de reunião (`LOCATION`). |
| `start_time` | `timestamptz` | Sim | Início em ISO-8601 com timezone (`DTSTART`). |
| `end_time` | `timestamptz` | Sim | Término em ISO-8601 com timezone (`DTEND`). |
| `all_day` | `boolean` | Sim | `true` para eventos de dia inteiro. |
| `calendar_name` | `text` | Sim | Padrão: `'Mourão Consultoria Econômica'`. |
| `status` | `text` | Sim | `'CONFIRMED'`, `'CANCELLED'` ou `'TENTATIVE'`. |
| `source` | `text` | Sim | `'apple'` (originado do iCloud) ou `'system'` (criado no MourãoScrum). **Essencial para evitar loop infinito no webhook.** |
| `created_at` | `timestamptz` | Não | Default `now()`. |
| `updated_at` | `timestamptz` | Não | Atualizado a cada sync/edição. |

#### DDL de Referência para `calendar_events`
```sql
create table if not exists public.calendar_events (
  id text primary key,
  title text not null,
  description text,
  location text,
  start_time timestamptz not null,
  end_time timestamptz not null,
  all_day boolean not null default false,
  calendar_name text not null default 'Mourão Consultoria Econômica',
  status text not null default 'CONFIRMED',
  source text not null default 'system',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Habilitar Realtime para atualizações instantâneas no CalendarView e DashboardView
alter publication supabase_realtime add table public.calendar_events;
```

---

## 3. Recursos Ativos no Supabase

### 3.1 Supabase Auth
- Método ativo: **Email + Password** (`signInWithPassword`, `signUp`, `updateUser`, `signOut`).
- Criação de novos membros (`StaffView.tsx`): instancia um cliente Supabase temporário com `{ auth: { persistSession: false, autoRefreshToken: false } }` para executar `auth.signUp()` sem derrubar a sessão ativa do administrador, seguido de `upsert` em `public.profiles`.

### 3.2 Supabase Realtime
- Habilitado na tabela `public.calendar_events`.
- Consumido por:
  - `CalendarView.tsx` (canal `calendar_events_realtime`)
  - `DashboardView.tsx` (canal `dashboard_today_events`)
- Qualquer `INSERT`, `UPDATE` ou `DELETE` em `calendar_events` (seja via Cron do GitHub Actions ou outro usuário logado) atualiza a interface automaticamente sem precisar recarregar a página.

### 3.3 Database Webhooks (`pg_net`)
Configurado em **Supabase Dashboard → Database → Webhooks**:
- **Nome:** `sync-to-apple-calendar`
- **Tabela:** `public.calendar_events`
- **Eventos:** `INSERT`, `UPDATE`, `DELETE`
- **Tipo:** `HTTP Request` (`POST`)
- **URL:** `https://tarefas.mouraoconsultoriaeconomica.com/api/webhook` *(ou `https://mouraoscrum.vercel.app/api/webhook`)*
- **HTTP Headers:** `Content-Type: application/json` *(recomenda-se adicionar também `x-webhook-secret` — ver Doc 06)*
- **HTTP Parameters:** *(vazio)*
- **Timeout:** **`15000` ms** *(valor mínimo recomendado; veja explicação de Cold Start na Doc 03)*.

---

## 4. Recomendações de Integridade & RLS (Row Level Security)

Ao assumir o banco no Supabase, audite as seguintes políticas no painel **Authentication → Policies**:
1. **`personal_tasks` e `personal_task_checklists`:** Garantir que cada usuário autenticado só visualize e edite registros onde `profile_id = auth.uid()` (atualmente `useScrumData.ts` faz `.select('*')` sem filtro `.eq('profile_id', ...)` — o isolamento depende 100% da RLS no Supabase!).
2. **`profiles`:** Permitir `SELECT` para usuários autenticados; restringir `DELETE` e alteração de `role` apenas para usuários com `role = 'admin'`.
3. **`calendar_events`:** Permitir `SELECT`/`INSERT`/`UPDATE`/`DELETE` apenas para usuários autenticados (e `service_role` bypassa RLS no `scripts/sync_apple.py`).
4. **Exclusão em Cascata (`ON DELETE CASCADE`):** As telas `App.tsx`, `MacroAreaView.tsx`, `ProjectView.tsx` e `MyActivitiesView.tsx` assumem que deletar `macro_areas` → deleta `projects` → deleta `sprints` → deleta `tasks` → deleta `task_assignees` e `task_checklists`. Confirme que as Foreign Keys mantêm `ON DELETE CASCADE` ao criar novas migrações.
