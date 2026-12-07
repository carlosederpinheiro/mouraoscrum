# 01. Arquitetura do Sistema & Frontend

Este documento detalha a arquitetura de alto nível do **MourãoScrum**, como o frontend está organizado, como os dados fluem pela aplicação e quais padrões de design e código são adotados.

---

## 1. Visão Arquitetural Geral

O MourãoScrum segue uma arquitetura **Serverless + BaaS (Backend-as-a-Service)**:
- O **Frontend SPA** (React + Vite) conversa diretamente com o **Supabase** (PostgreSQL + Auth + Realtime) utilizando a chave pública `anon`/`publishable` sujeita às políticas de segurança do banco.
- A única camada backend customizada existe para a ponte bidirecional com o **Apple Calendar (iCloud CalDAV)**, dividida entre **Vercel Serverless Functions** (escrita em tempo real) e **GitHub Actions** (leitura periódica e reconciliação).

```mermaid
flowchart LR
    User["Usuário (Browser)"] -->|HTTPS| VercelSPA["Vercel (SPA React + Vite)\ntarefas.mouraoconsultoriaeconomica.com"]
    VercelSPA -->|Auth / REST / Realtime| Supabase[("Supabase\nPostgreSQL + Auth + Realtime")]

    Supabase -->|Database Webhook\nINSERT/UPDATE/DELETE\ncalendar_events| VercelAPI["Vercel Serverless Function\napi/webhook.py (FastAPI)"]
    VercelAPI -->|CalDAV PUT / DELETE| iCloud["Apple iCloud CalDAV\ncaldav.icloud.com"]

    GHActions["GitHub Actions Cron\n*/30 * * * *\nscripts/sync_apple.py"] -->|CalDAV SEARCH expand=True| iCloud
    GHActions -->|Upsert & Reconciliação\nservice_role key| Supabase
```

---

## 2. Entrypoint e Providers Globais

Em `src/main.tsx`, a árvore de providers envolve toda a aplicação na seguinte ordem:

```tsx
<StrictMode>
  <BrowserRouter>
    <ConfirmProvider>
      <App />
      <Toaster position="top-right" richColors />
    </ConfirmProvider>
  </BrowserRouter>
</StrictMode>
```

| Provider / Componente | Arquivo | Responsabilidade |
| :--- | :--- | :--- |
| `BrowserRouter` | `react-router-dom` | Gerencia as rotas de topo (`/` e `/dashboard`). |
| `ConfirmProvider` | `src/hooks/useConfirm.tsx` | Fornece o hook `useConfirm()`, que abre `ConfirmDialog` programaticamente retornando uma `Promise<boolean>`. |
| `Toaster` | `sonner` | Exibe feedbacks visuais (`toast.success`, `toast.error`) no canto superior direito. |

---

## 3. Roteamento Híbrido (URL vs. Estado Interno)

Um ponto **fundamental** da arquitetura atual é que o sistema utiliza roteamento por URL **apenas em dois níveis**:

| Rota URL | Componente | Descrição |
| :--- | :--- | :--- |
| `/` | `src/components/Portal.tsx` | Tela de Login (Supabase Auth email/senha). |
| `/dashboard` | Shell completo em `src/App.tsx` | Toda a aplicação autenticada (Sidebar, Header, Views). |
| `*` | `<Navigate to="/" replace />` | Qualquer rota desconhecida redireciona para o Login. |

Dentro de `/dashboard`, a troca de telas **não altera a URL** — ela é controlada por estados React em `src/App.tsx`:

```ts
const [activeMacroAreaId, setActiveMacroAreaId] = useState<string | null>(null);
const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
const [isMyActivitiesView, setIsMyActivitiesView] = useState(false);
const [isCalendarView, setIsCalendarView] = useState(false);
const [isCompaniesView, setIsCompaniesView] = useState(false);
const [isStaffView, setIsStaffView] = useState(false);
const [isProfileView, setIsProfileView] = useState(false);
```

### Ordem de Precedência de Renderização em `App.tsx`
O `<main>` avalia os flags nesta ordem exata:
1. `isProfileView` → `<ProfileView />`
2. `isStaffView` → `<StaffView />` *(acessível apenas se `currentUser.role === 'admin'`)*
3. `isCompaniesView` → `<CompaniesView />`
4. `isMyActivitiesView` → `<MyActivitiesView />`
5. `isCalendarView` → `<CalendarView />`
6. `!activeMacroAreaId` → `<DashboardView />` *(tela padrão ao entrar em `/dashboard`)*
7. `!activeProjectId` → `<MacroAreaView />`
8. Caso contrário → `<ProjectView />`

> **Impacto Prático:**
> - Pressionar `F5` (recarregar página) estando em `/dashboard` sempre reinicia na `DashboardView`.
> - O botão "Voltar" do navegador retorna para `/` (Login), não para a aba anterior.
> - Caso o próximo desenvolvedor deseje deep-linking (ex: `/dashboard/calendario` ou `/dashboard/projetos/:id`), será necessário migrar esses flags para rotas filhas do `react-router-dom` e adicionar rewrite de SPA em `vercel.json`.

---

## 4. Gerenciamento de Estado e Fluxo de Dados

Não há Redux ou Zustand; o estado global vive nos dois hooks principais instanciados em `src/App.tsx` e é distribuído via props (*prop drilling* controlado):

### 4.1 `useAuth` (`src/hooks/useAuth.ts`)
- Controla `currentUser`, `setCurrentUser`, `isLoadingAuth` e `handleLogout`.
- Inicializa `currentUser` como `{ id: 'guest', full_name: 'Visitante', role: 'staff', ... }`.
- No `useEffect`, chama `supabase.auth.getSession()` e registra `supabase.auth.onAuthStateChange(...)`.
- Quando há um usuário autenticado, `syncUser(sbUser)` consulta a tabela `public.profiles` pelo `id`:
  - Se o registro existir em `profiles`, usa `full_name`, `role` e `avatar_url` da tabela (com fallback para `user_metadata` e `ui-avatars.com`).
  - Se não existir, constrói o perfil a partir de `sbUser.user_metadata` e do e-mail.
- Em `handleLogout`, executa `supabase.auth.signOut()`, reseta `currentUser` para `'guest'` e chama `navigate('/')`.

### 4.2 `useScrumData` (`src/hooks/useScrumData.ts`)
- Disparado em `App.tsx` via `useEffect` sempre que `currentUser.id !== 'guest'`.
- Executa um `Promise.all` único buscando **11 tabelas do Supabase em paralelo**:
  1. `macro_areas`
  2. `projects`
  3. `sprints`
  4. `tasks`
  5. `companies`
  6. `profiles`
  7. `project_members`
  8. `task_assignees`
  9. `personal_tasks`
  10. `task_checklists`
  11. `personal_task_checklists`
- **Montagem da Árvore Hierárquica em Memória (`data`):**
  ```text
  MacroAreaWithProjects[]
    └── projects: ProjectWithSprints[]  (+ staff_ids: string[])
          └── sprints: SprintWithTasks[]
                └── tasks: Task[]       (+ status convertido via mapStatusFromDB, assignees: string[], checklists, companyName, macroAreaTitle)
  ```
- **Normalizações feitas na carga:**
  - `companies`: ordenação alfabética em português (`localeCompare(..., 'pt-BR')`).
  - `profiles` (`staff`): converte URLs de avatar `http://` para `https://`.
  - `personal_tasks`: vincula `assignees` pelo `profile_id` e adapta `personal_task_checklists` ao formato `ChecklistItem` (`task_id: pt.id`).
- **Estratégia de Mutações:** As telas executam `insert`/`update`/`delete` diretamente no Supabase e, em caso de sucesso, atualizam o estado local otimisticamente via callbacks (`onUpdateData`, `onUpdateCompanies`, `onUpdatePersonalTasks`, `onUpdateStaff`), evitando recarregar todas as 11 tabelas a cada clique.

### 4.3 Exceção: Dados do Calendário (`calendar_events`)
A tabela `calendar_events` **não** fica em `useScrumData.ts`. Ela é buscada diretamente e assinada via **Supabase Realtime** em dois pontos independentes:
1. `src/views/CalendarView.tsx` — carrega todos os eventos ordenados por `start_time` e escuta o canal `calendar_events_realtime`.
2. `src/views/DashboardView.tsx` — busca uma janela de `-1 dia` até `+1 dia` (filtrada localmente por `formatLocalDate`) para exibir os compromissos de hoje e escuta o canal `dashboard_today_events`.

---

## 5. Catálogo de Componentes e Utilitários

### 5.1 Componentes Compartilhados (`src/components/shared/` e `figma/`)
| Componente | Propósito |
| :--- | :--- |
| `Modal.tsx` | Modal responsivo com backdrop blur, animação spring (`motion/react`), botão fechar e prop `maxWidth` (padrão `max-w-md`). |
| `ConfirmDialog.tsx` | Diálogo de confirmação estilizado (modo destrutivo em vermelho ou informativo em teal), consumido via `useConfirm()`. |
| `Logo.tsx` | Renderiza o logo invertido (`logo_consultoria.png`) ou monograma `"M."` quando a sidebar está recolhida. |
| `ImageWithFallback.tsx` | `<img>` com `referrerPolicy="no-referrer"` e fallback automático para `ui-avatars.com` em caso de erro de carregamento. |

### 5.2 Componentes Kanban (`src/components/kanban/`)
| Componente | Propósito |
| :--- | :--- |
| `TaskCard.tsx` | Card arrastável (`useDraggable`) usado em `ProjectView`, `MyActivitiesView` e `CompaniesView`. Exibe badges de macroárea, sprint, prioridade, checklist (até 3 itens), empresa, status de vencimento e avatares dos responsáveis. |
| `TaskColumn.tsx` | Coluna droppable (`useDroppable`) utilizada na `ProjectView` (com botão `+ Adicionar Tarefa` na coluna `todo`). |
| `DroppableColumn.tsx` | Coluna droppable utilizada em `MyActivitiesView` e `CompaniesView`. |
| `TaskEditModal.tsx` | Modal completo (2 colunas) para criação/edição de tarefas corporativas, incluindo checklist dinâmico, sprint, prioridade, empresa, data de entrega e seleção de membros alocados ao projeto. |
| `DraggableTaskCard.tsx` | **Legado / Não utilizado** — versão anterior de `TaskCard` com menu dropdown `...`. Mantido no repo mas sem importação ativa em views. |

### 5.3 Utilitários (`src/lib/utils.ts`)
| Função | Comportamento |
| :--- | :--- |
| `cn(...classes)` | Concatena classes CSS ignorando valores falsy (`undefined`, `null`, `false`). |
| `getPriorityColor(priority)` | Retorna classes Tailwind para badges `high` (vermelho), `medium` (amarelo), `low` (verde). |
| `getPriorityLabel(priority)` | Mapeia `'high' -> 'ALTA'`, `'medium' -> 'MÉDIA'`, `'low' -> 'BAIXA'`. |
| `getInitials(name)` | Extrai 2 iniciais em maiúsculas para fallback de avatar. |
| `calculateDueDateStatus(dueDateStr)` | Compara data de vencimento com hoje: `< 0 dias` (`ATRASADO`, vermelho pulsante), `<= 2 dias` (`No limite`, laranja), `> 2 dias` (`No prazo`, verde). |
| `mapStatusToDB(status)` | Converte status da UI (`todo`, `in-progress`, `review`, `done`) para o banco (`a_fazer`, `em_andamento`, `em_revisao`, `concluido`). |
| `mapStatusFromDB(status)` | Converte o formato do banco para o tipo `TaskStatus` da UI. |
| `formatDate(dateString, options)` | Faz parsing manual de `YYYY-MM-DD` (evitando shift UTC) e formata em `pt-BR`. |

---

## 6. Design System & Tokens (Tailwind CSS v4)

Definido em `src/index.css` via diretiva `@theme`:

### Paleta Corporativa (Mourão Consultoria)
| Token CSS | Classe Tailwind | Hex | Uso principal |
| :--- | :--- | :--- | :--- |
| `--color-brand-noir` | `bg-brand-noir` | `#011E1E` | Sidebar e Header superior (`App.tsx`) |
| `--color-brand-surface` | `bg-brand-surface` | `#022C2C` | Superfícies elevadas no tema escuro |
| `--color-brand-primary` | `bg-brand-primary` / `text-brand-primary` | `#0D9488` | Cor primária de ação, item ativo, destaques |
| `--color-brand-accent` | `bg-brand-accent` / `text-brand-accent` | `#14B8A6` | Destaques secundários, focus rings, bordas ativas |
| `--color-primary` | `bg-primary` | `#002626` | Tela de Login (`Portal.tsx`) |
| `--color-accent` | `bg-accent` | `#6ADAD9` | Botões/ícones da tela de Login |
| `--color-destructive` | `bg-destructive` | `#D4183D` | Ações destrutivas |

### Tipografia & Sombras
- **Fonte Principal (`--font-sans`):** `Inter` (Google Fonts, pesos 400–800).
- **Fonte Mono (`--font-mono`):** `JetBrains Mono` (pesos 400–500).
- **Sombras customizadas:** `shadow-subtle`, `shadow-elegant`, `shadow-float`.
- **Padrão visual adotado:** Interface executiva limpa, fundo geral `bg-slate-50`, cards brancos (`bg-white rounded-2xl border border-slate-200`), contraste elevado em títulos (`font-black text-slate-800/900`) e labels de seção em caixa alta compacta (`text-xs font-bold uppercase tracking-wider`).
