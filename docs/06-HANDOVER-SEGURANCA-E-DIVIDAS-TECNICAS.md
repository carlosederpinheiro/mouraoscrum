# 06. Handover, Segurança, Bugs Conhecidos & Dívidas Técnicas

Este documento é o **guia de transição obrigatório** para o próximo desenvolvedor que assumirá o MourãoScrum. Ele reúne:
1. Checklist de transferências de acesso.
2. **Ações críticas de segurança** que devem ser executadas imediatamente no handover.
3. Inventário completo e transparente de **bugs conhecidos, stubs e dívidas técnicas** identificados na auditoria do código-fonte.
4. Erros atuais do TypeScript (`npm run lint`) e sugestões de roadmap.

---

## 1. Checklist de Transferência de Acessos (Handover)

Confirme que o novo desenvolvedor (ou a conta corporativa da Mourão Consultoria) recebeu acesso a todos os 5 pilares abaixo:

- [ ] **GitHub:** Acesso de escrita/admin ao repositório `carlosederpinheiro/mouraoscrum` (incluindo permissão para gerenciar **Actions Secrets**).
- [ ] **Vercel:** Acesso ao time/projeto `mouraoscrum` (deploy, logs de Serverless Functions, Environment Variables e Domains).
- [ ] **Supabase:** Acesso ao projeto `enamvoamthbfimtsvgqa` (SQL Editor, Table Editor, Auth, Policies/RLS, Realtime e Database Webhooks).
- [ ] **Provedor de DNS (`mouraoconsultoriaeconomica.com`):** Acesso para gerenciamento do subdomínio `tarefas`.
- [ ] **Apple ID / iCloud (apenas para geração de App-Specific Password):** Acesso ou contato com o titular do calendário `"Mourão Consultoria Econômica"` para revogar/gerar nova senha específica de app em `appleid.apple.com` quando necessário.

---

## 2. Ações Críticas de Segurança (Prioridade P0 — Fazer no Dia 1)

Durante a auditoria do código-fonte para documentação, foram identificados 4 pontos de segurança que **precisam ser endurecidos imediatamente**:

### 🔴 P0.1 — Remover Credenciais Hardcoded da Apple & Rotacionar Senha de App
- **Onde está:**
  - `api/webhook.py` (linhas 9–10): `os.environ.get("APPLE_EMAIL", ...)` e `os.environ.get("APPLE_APP_PASSWORD", ...)` contêm credenciais reais como valor default.
  - `scripts/sync_apple.py` (linhas 7–8): mesmos valores default hardcoded.
- **Risco:** Qualquer pessoa com acesso de leitura ao repositório Git (ou histórico Git) obtém acesso direto via CalDAV ao iCloud.
- **Ação recomendada:**
  1. Garantir que `APPLE_EMAIL` e `APPLE_APP_PASSWORD` estejam configurados nas Environment Variables da **Vercel** e nos Secrets do **GitHub Actions**.
  2. Alterar `api/webhook.py` e `scripts/sync_apple.py` para usar `os.environ["APPLE_EMAIL"]` e `os.environ["APPLE_APP_PASSWORD"]` (sem default no código).
  3. Gerar uma **nova Senha Específica de App** em `appleid.apple.com`, atualizar na Vercel e no GitHub, e **revogar a senha antiga**.

### 🔴 P0.2 — Ativar `WEBHOOK_SECRET` no Endpoint `/api/webhook`
- **Onde está:** `api/webhook.py` (linhas 12 e 26–29).
- **Risco:** Enquanto `WEBHOOK_SECRET` estiver vazia na Vercel, o endpoint `POST https://tarefas.mouraoconsultoriaeconomica.com/api/webhook` é publicamente acessível sem autenticação (qualquer POST malicioso com JSON válido poderia criar ou deletar eventos no iCloud).
- **Ação recomendada:**
  1. Gerar um segredo aleatório forte (ex: `openssl rand -hex 32`).
  2. Cadastrar `WEBHOOK_SECRET` na Vercel e fazer redeploy.
  3. Adicionar o header `x-webhook-secret: <SEGREDO>` em **Supabase → Database → Webhooks → `sync-to-apple-calendar` → HTTP Headers**.

### 🟠 P0.3 — Proteger a Rota `/dashboard` contra Acesso Direto sem Sessão
- **Onde está:** `src/hooks/useAuth.ts` (linhas 58–65) e `src/App.tsx` (linhas 417–419).
- **Problema:** Quando alguém acessa `/dashboard` diretamente sem estar logado, `getSession()` retorna `null`, seta `isLoadingAuth = false` e **não** redireciona para `/` (o redirecionamento só ocorre dentro de `onAuthStateChange`). O shell renderiza com `currentUser.id = 'guest'`.
- **Ação recomendada:** Criar um componente `<ProtectedRoute>` ou redirecionar para `/` em `App.tsx` sempre que `!isLoadingAuth && currentUser.id === 'guest'`.

### 🟠 P0.4 — Auditar Políticas RLS no Supabase
- Como o frontend usa a chave pública `anon`/`publishable`, a segurança dos dados depende integralmente do **Row Level Security (RLS)** no Supabase.
- **Ponto crítico:** `useScrumData.ts` (linha 39) consulta `supabase.from('personal_tasks').select('*')` sem filtro de usuário. Confirme que a política RLS de `personal_tasks` e `personal_task_checklists` restringe estritamente a `auth.uid() = profile_id`.

---

## 3. Catálogo de Bugs Conhecidos, Stubs & Comportamentos Incompletos

Abaixo estão todos os problemas encontrados no código atual, com arquivo e linha exatos, para evitar surpresas ao próximo desenvolvedor:

| Severidade | Arquivo & Linha | Descrição do Problema | Como Corrigir |
| :---: | :--- | :--- | :--- |
| **Alta** | `src/views/DashboardView.tsx:84-100` | `handleSaveMacroArea` (usado pelo botão *"Nova Área"* e ícones de editar na grade inferior do Dashboard) **só atualiza o estado React local** com ID falso `ma_${Date.now()}` — **não salva no Supabase**! (Enquanto o botão `+` da Sidebar em `App.tsx:319` salva corretamente no Supabase). | Persistir em `supabase.from('macro_areas')` como em `App.tsx` ou delegar a criação/edição via prop callback vinda de `App.tsx`. |
| **Alta** | `src/views/StaffView.tsx:161-168` | Ao clicar em *"Adicionar Membro"*, o handler faz `setRole('')` em vez de `setRole('staff')`, podendo enviar `role: ""` se o admin não mexer no `<select>`. | Alterar linha 164 para `setRole('staff')` e resetar também `setJobTitle('')` e `setPassword('Mudar123@')`. |
| **Média** | `src/views/MyActivitiesView.tsx:421` | O breadcrumb exibe `<span>Carlos Eder</span>` **hardcoded** em vez do nome do usuário logado. | Substituir por `<span>{myName}</span>`. |
| **Média** | `src/views/MyActivitiesView.tsx:113` | `useMemo` de `allMyTasks` tem array de dependências `[data, personalTasks]`, omitindo `myName` e `companies` (pode mostrar lista vazia se `currentUser` ou `companies` carregarem depois). | Atualizar dependências para `[data, personalTasks, myName, companies]`. |
| **Média** | `src/views/DashboardView.tsx:943` | O modal de detalhes do colaborador usa `title={\`Atividades: ${selectedUser?.full_name}\`}`, mas os objetos de `stats.userStats` usam a chave `name` (não `full_name`), exibindo `Atividades: undefined`. | Alterar para `selectedUser?.name`. |
| **Média** | `src/App.tsx:218-240` & `src/App.tsx:815` | Em `myNotifications`, clicar numa notificação chama `handleSelectSearchResult(notif.task.projectId, notif.task.macroAreaId)` e exibe `notif.task.projectTitle`, mas `useScrumData.ts` (linhas 69–76) não anexa `projectId`, `macroAreaId` nem `projectTitle` aos objetos de `tasks`. | Enriquecer `projectId: p.id`, `macroAreaId: ma.id` e `projectTitle: p.name` em `useScrumData.ts` (ou dentro do loop de `myNotifications` em `App.tsx`). |
| **Média** | `api/webhook.py:40-41` | Edições ou exclusões feitas **dentro do MourãoScrum** em compromissos que vieram originalmente da Apple (`source === 'apple'`) são ignoradas pelo guarda anti-loop (`if source == 'apple': return ignored`) e não voltam para o iCloud. | Para suportar edição bidirecional real de eventos da Apple: alterar `CalendarView.tsx` para marcar `source: 'system'` (ou usar uma coluna separada `last_modified_by`) ao editar/excluir pela UI, evitando loops sem bloquear edições legítimas do usuário. |
| **Média** | `vercel.json` & `vite.config.ts:9` | `vercel.json` só faz rewrite de `/api/(.*)`; recarregar a página diretamente em `/dashboard` pode servir `404.html` com HTTP 404. Além disso, `vite.config.ts` ainda usa `base: './'` (herança do GitHub Pages). | Adicionar rewrite SPA em `vercel.json` (`/((?!api/).*) -> /index.html`) e mudar `base` para `'/'`. |
| **Baixa** | `src/views/StaffView.tsx:121-132` | Botão *"Resetar Senha"* é um **stub/mock**: apenas faz `console.log` e dispara toast de sucesso sem alterar a senha no Supabase Auth. | Implementar via `supabase.auth.resetPasswordForEmail(email)` ou endpoint backend usando `service_role` (`auth.admin.updateUserById`). |
| **Baixa** | `src/views/StaffView.tsx` & `useScrumData.ts:120` | Excluir um colaborador remove apenas de `public.profiles`, mantendo o usuário ativo em `auth.users`. | Criar uma Vercel Serverless Function protegida (com `SUPABASE_SERVICE_ROLE_KEY`) que chame `supabase.auth.admin.deleteUser(id)`. |
| **Baixa** | `src/components/Portal.tsx:149,190` | Links *"Esqueci minha senha"* (`href="#"`) e *"Fale com seu consultor"* (`href="#contato"`) não estão implementados. | Conectar *"Esqueci minha senha"* a `supabase.auth.resetPasswordForEmail`. |
| **Baixa** | `src/views/DashboardView.tsx:1012-1209` | Código morto/órfão: 4 modais (*Intervenção Estratégica*, *Repriorização*, *Reunião de Desbloqueio* com texto mock de Slack e *Reforço de Staff*) existem no JSX, mas o botão que abria `isInterventionModalOpen` foi removido no redesign. Além disso, `updateTaskInGlobalData` (linha 102) não persiste no Supabase. | Remover o código morto ou conectar os modais ao Supabase caso volte ao escopo do produto. |

---

## 4. Erros de TypeScript Atuais (`npm run lint`)

O build de produção (`npm run build` / Vite) **passa com sucesso** porque o Vite compila TypeScript via esbuild sem type-checking. Porém, ao rodar `npm run lint` (`tsc --noEmit`), existem **4 erros pré-existentes** em 2 arquivos que o novo desenvolvedor deve corrigir logo no início:

1. **`src/App.tsx:350`** — `created_at: inserted.created_at` não existe na interface `MacroArea` / `MacroAreaWithProjects` em `src/types.ts`.
   - *Correção:* Adicionar `created_at?: string;` à interface `MacroArea` em `src/types.ts`.
2. **`src/components/kanban/TaskEditModal.tsx:23`** — `Cannot find name 'TaskPriority'`.
   - *Correção:* Importar `TaskPriority` na linha 6 de `TaskEditModal.tsx`.
3. **`src/components/kanban/TaskEditModal.tsx:87` e `:184`** — `Property 'sprints' does not exist on type 'Project'`.
   - *Correção:* Tipar `projectContext` (linha 75) como `ProjectWithSprints | undefined` em vez de `Project | undefined`.

---

## 5. Arquivos & Dependências Legadas (Limpeza Recomendada)

- **Dependências não utilizadas em `package.json`:**
  - `express` e `@types/express` (não há servidor Express no repo; o backend é Python Serverless na Vercel).
  - `@google/genai` (herança do template Google AI Studio, sem imports em `src/`).
  - `tsx` (sem uso em scripts).
  - `dotenv` (Vite carrega `.env*` nativamente).
- **Arquivos legados em `src/`:**
  - `src/components/kanban/DraggableTaskCard.tsx`: substituído por `TaskCard.tsx`, sem uso ativo.
  - `src/data.ts`: exporta apenas 3 arrays vazios (`mockStaff`, `mockCompanies`, `mockData`), importado em `App.tsx:73` sem uso.
  - `src/App.tsx:41-55`: imports de `recharts` e `@dnd-kit/core` não utilizados diretamente em `App.tsx`.

---

## 6. Roadmap Técnico Sugerido para o Novo Desenvolvedor

Em ordem recomendada de execução após o handover:

1. **Semana 1 — Hardening & Higiene:**
   - Remover credenciais Apple hardcoded + rotacionar App-Specific Password + ativar `WEBHOOK_SECRET`.
   - Proteger `/dashboard` contra acesso não autenticado (`ProtectedRoute`) e auditar RLS no Supabase.
   - Corrigir os 4 erros de `tsc --noEmit` (`npm run lint`) e os bugs rápidos (`MyActivitiesView` breadcrumb/deps, `DashboardView` `handleSaveMacroArea` e modal title, `StaffView` `setRole('staff')`).
2. **Semana 2 — Arquitetura & Confiabilidade:**
   - Adicionar rewrite SPA no `vercel.json` + `base: '/'` no `vite.config.ts`.
   - Migrar a navegação interna de `App.tsx` para rotas reais do `react-router-dom` (`/dashboard`, `/calendario`, `/atividades`, `/empresas`, `/staff`, `/macroarea/:id/projeto/:id`).
   - Implementar fluxo real de recuperação de senha (`resetPasswordForEmail`) no `Portal.tsx` e na `StaffView.tsx`.
3. **Semana 3 — Evolução do Calendário & Performance:**
   - Habilitar edição/exclusão bidirecional real para eventos originados da Apple (`source='apple'`) sem causar loop.
   - Adicionar *code-splitting* (`React.lazy` + `Suspense` nas views) para reduzir o bundle JS atual (~1.25 MB minificado / ~357 kB gzip) que gera aviso do Rollup no build.
   - Extrair lógica de persistência do Supabase dos componentes de View para uma camada dedicada (`src/services/*`) e adicionar testes automatizados básicos.
