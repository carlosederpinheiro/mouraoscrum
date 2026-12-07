# 04. Funcionalidades, Telas & Regras de Negócio

Este documento descreve cada tela, fluxo de usuário e regra de negócio implementada no MourãoScrum, vinculando diretamente ao seu arquivo fonte.

---

## 1. Portal de Login (`src/components/Portal.tsx`)
- **Rota:** `/`
- **Autenticação:** `supabase.auth.signInWithPassword({ email, password })`. Ao autenticar com sucesso, redireciona via `navigate('/dashboard')`.
- **Layout:** Split-screen (coluna esquerda com branding da consultoria + `fundo_login.png` e `logo_consultoria.png`; coluna direita com formulário).
- **Abas "Sou Cliente" / "Sou Colaborador":** Atualmente apenas alteram o placeholder do campo de e-mail e a exibição do rodapé *"Ainda não tem acesso?"*. Ambas autenticam pelo mesmo fluxo do Supabase Auth.

---

## 2. Shell Principal, Busca Global & Notificações (`src/App.tsx`)

### 2.1 Sidebar (Navegação Lateral)
- Tema escuro corporativo (`bg-brand-noir`, `#011E1E`), colapsável no desktop (`w-64` expandida / `lg:w-20` recolhida) e drawer responsivo no mobile.
- **Seção Visão Geral:**
  - `Início / Dashboard`
  - `Minhas Atividades`
  - `Agenda / Calendário`
  - `Empresas / Clientes`
  - `Time / Staff` *(visível e acessível **somente** quando `currentUser.role === 'admin'`)*
- **Seção Macroáreas:**
  - Lista dinâmica das macroáreas vindas do Supabase, com ações de criar (`+`), editar e excluir (com trava de negócio: **não permite excluir a última macroárea restante**).
  - Ícones mapeados pelo nome exato da macroárea (`Estudo de Viabilidade Econômica`, `Contábil`, `Cursos`, `Estudo de Competitividade`, `Competitividade`, `Projetos`, `PPB`, fallback `Settings`).

### 2.2 Busca Global (Header Superior)
- Filtra em tempo real em memória (`useMemo`):
  - **Projetos:** por `project.name` → clique abre o projeto diretamente.
  - **Tarefas:** por `task.title` ou `task.companyName` → clique abre o projeto da tarefa.
  - **Empresas:** por `name`, `contact_person` ou `cnpj` → clique abre a tela de Empresas.

### 2.3 Central de Notificações (Ícone de Sino)
- Gera alertas automáticos em memória para tarefas onde `task.assignees` contém `currentUser.full_name`:
  - **Atrasada (`late`):** `status !== 'done'` e `due_date < hoje` (vermelho).
  - **Vence Hoje (`today`):** `status !== 'done'` e `due_date === hoje` (âmbar).
  - **Nova Tarefa (`recent`):** `created_at` dentro das últimas 48 horas (teal).

---

## 3. Dashboard Executivo (`src/views/DashboardView.tsx`)

Tela inicial após o login, organizada de cima para baixo nas seguintes seções:

1. **Header Executivo Limpo:**
   - Saudação personalizada: `Olá, {Nome}, bem-vindo! 👋` + data completa por extenso em `pt-BR` + badge *MourãoScrum*.
2. **Card de Horizonte a Horizonte — Atividades de Hoje (Calendário):**
   - Exclusivamente **somente leitura** (para visualização rápida no início do dia), com botão *"Ver agenda completa"* que navega para `CalendarView`.
   - Consulta `calendar_events` em tempo real (Realtime) filtrando pelo dia local (`formatLocalDate`).
   - Exibe horário (`HH:mm • HH:mm` ou `Dia todo`), origem (`🍏 iCloud` ou `Mourão`), título e local/link; ou banner discreto de *"Nenhum compromisso agendado para hoje"*.
3. **Seção Prioritária (Grid 3 colunas no `xl`):**
   - **Tarefas Críticas & Atrasos (2/3 da largura):** Lista todas as tarefas não concluídas com `calculateDueDateStatus(due_date)?.label === 'ATRASADO'`, mostrando dias de atraso, macroárea, projeto, prioridade e avatares dos responsáveis.
   - **Sinais Vitais da Equipe (1/3 da largura):** Top 5 colaboradores ordenados por carga ativa.
     - **Regra de Capacidade:** `15 tarefas` = 100% da barra; `> 12 tarefas` = estado **Alerta / Sobrecarregado** (vermelho); `> 8` = âmbar; `<= 8` = verde.
     - **Rodapé de 3 Colunas:**
       - `Capacidade (%)`: `Math.min(100, Math.round(((totalTasks - completedTasks) / (qtdUsuarios * 15)) * 100))`.
       - `Saúde`: `Excelente` (0 atrasos), `Boa` (`<= 5%`), `Atenção` (`> 5%`), `Crítica` (`> 15%`).
       - `Score` (0 a 10): `Math.max(0, Math.min(10, 10 - delayedRatio * 20 + overallProgress / 20))`.
4. **Gráficos Analíticos (Recharts):**
   - **Carga por Macroárea:** Gráfico de barras empilhadas (`Concluído`, `Em Andamento`, `Revisão`, `A Fazer`).
   - **Status Global:** Gráfico de rosca (`PieChart`) com legenda e totais.
5. **Performance & Estado dos Funcionários:**
   - Cards individuais por colaborador com `% Efic.` (`done / total`), tarefas em dia vs. atraso e botão *"Gerenciar"* (abre modal com lista de tarefas da pessoa).
6. **Explorar Macroáreas:**
   - Cards com contagem de projetos/sprints, Product Owner atribuído e atalhos rápidos. *(Atenção: veja bug conhecido na criação de macroárea por este botão na Doc 06).*

---

## 4. Agenda / Calendário Corporativo (`src/views/CalendarView.tsx`)

Tela dedicada à gestão de compromissos sincronizados com o Apple Calendar.

### Modos de Visualização
- **`Semana` (Padrão Inicial):** Grade de 7 colunas (Domingo a Sábado) em altura total, com rolagem vertical independente por dia, contador de reuniões por coluna, botão `+` rápido no topo de cada dia e estado vazio clicável *"Disponível"*.
- **`Mês`:** Grade fixa `6x7` (`42` células, `grid-rows-6 min-h-0 overflow-hidden`). Exibe até 2 compromissos compactos (`h-[21px]`) por célula; quando há 3 ou mais eventos, exibe o botão **`+X mais`** posicionado no cabeçalho do dia (ao lado do número) que abre o modal *"Compromissos do Dia"*.
- **`Agenda` (Lista):** Lista cronológica completa de todos os eventos com ações diretas de editar e excluir.

### Regras de UX no Formulário de Compromisso
- **Sugestão Automática de +1 hora (`handleStartTimeChange`):**
  - Ao preencher ou alterar o **Horário de Início**, o **Horário de Término** é preenchido automaticamente para **1 hora depois** (`calculateOneHourLater`).
  - Se o início for na faixa das `23:xx`, a **Data de Término** avança automaticamente para o dia seguinte (`00:xx`).
- **Sincronização de Datas (`handleStartDateChange`):** Alterar a data de início atualiza a data de término caso ela estivesse acompanhando a data inicial.
- **Validação de Intervalo:** Impede salvar quando `endTimestamp <= startTimestamp` (para eventos com horário marcado).
- **Criação / Edição / Exclusão:** Grava diretamente na tabela `calendar_events` (com `source: 'system'`, `calendar_name: 'Mourão Consultoria Econômica'`, `status: 'CONFIRMED'`), disparando o Webhook para o iCloud.

---

## 5. Minhas Atividades (`src/views/MyActivitiesView.tsx`)

Kanban pessoal de 4 colunas (`A Fazer`, `Em Andamento`, `Em Revisão`, `Concluído`) com Drag & Drop (`@dnd-kit/core`).

- **Unificação de Fontes:** Combina automaticamente:
  1. **Tarefas Corporativas** onde o usuário logado consta em `assignees` (match normalizado sem acentos).
  2. **Tarefas Pessoais** da tabela `personal_tasks` (marcadas com `isPersonal: true`, macroárea `'Particular'`, sprint `'Privado'`).
- **Filtros Combináveis:** Tipo (`Ver Tudo` / `Apenas Corporativo` / `Apenas Pessoal`), Empresa, Macroárea, Projeto e Etapa/Sprint.
- **Ordenação Automática:** Prioridade (`high > medium > low`) seguida por data de entrega mais próxima.
- **Ações:**
  - Arrastar card entre colunas atualiza o `status` no Supabase (`tasks` usando `mapStatusToDB`, `personal_tasks` direto em inglês).
  - Criar/editar/excluir atividades pessoais (incluindo checklists em `personal_task_checklists`).
  - Editar título, prazo, prioridade e checklist de tarefas corporativas diretamente pelo modal.

---

## 6. Empresas / Clientes (`src/views/CompaniesView.tsx`)

- **Modo Lista:** Grid de cards de empresas (Nome, Setor, CNPJ, Ponto de Contato) com CRUD completo na tabela `companies`.
- **Modo Detalhe da Empresa (ao clicar em um card):**
  - Abre um **Kanban dedicado ao cliente**, agregando todas as tarefas onde `task.company_id === selectedCompanyId` **OU** `project.company_id === selectedCompanyId`.
  - Suporta Drag & Drop de status e edição completa via `TaskEditModal`.

---

## 7. Macroáreas, Projetos, Sprints & Kanban

### 7.1 Macroárea (`src/views/MacroAreaView.tsx`)
- Lista os projetos vinculados à macroárea ativa.
- Cada card exibe: empresa associada, avatares da equipe alocada (`project_members`), total de sprints, sprints ativas (com pelo menos 1 tarefa não concluída) e barra de progresso (`tarefas concluídas / total`).
- Modal de criação/edição permite definir nome, empresa e selecionar múltiplos colaboradores (`project_members`).

### 7.2 Projeto & Sprints (`src/views/ProjectView.tsx`)
- **Seletor de Sprint:** Permite visualizar `TODAS AS SPRINTS` ou filtrar por uma sprint específica (quando filtrada, habilita o ícone de edição da sprint).
- **CRUD de Sprints:** Título, data início (padrão hoje), data fim (padrão +14 dias), status (`planejamento`, `em_andamento`, `concluido`, `cancelado`) e exclusão.
- **Quadro Kanban (`TaskColumn` + `TaskCard`):** 4 colunas (`todo`, `in-progress`, `review`, `done`) com Drag & Drop persistido em `tasks`.
- **Criação / Edição de Tarefas (`TaskEditModal.tsx`):**
  - Permite definir título, subtarefas (checklist), sprint, prioridade, empresa, data de entrega e responsáveis (restritos aos membros vinculados ao projeto em `project_members`).

---

## 8. Time / Staff (`src/views/StaffView.tsx`) — Exclusivo Admin
- Restrito a `currentUser.role === 'admin'`.
- Exibe cards dos colaboradores com cargo, permissão (`Acesso Total` vs `Acesso Staff`) e contagem de projetos alocados.
- **Adicionar Membro:** Cria conta no Supabase Auth via cliente temporário sem sessão persistida + `upsert` em `profiles` (senha inicial padrão sugerida: `Mudar123@`).
- **Editar Membro:** Atualiza `full_name`, `role`, `job_title`, `email`, `avatar_url` em `profiles`.
- **Excluir Membro:** Remove o registro de `profiles` (via `useScrumData.handleDeleteStaff`).

---

## 9. Meu Perfil (`src/views/ProfileView.tsx`)
- Permite ao usuário logado alterar `full_name`, `avatar_url` (via URL externa) e `password` (mínimo 6 caracteres).
- Persiste simultaneamente em `public.profiles` e nos metadados do Supabase Auth (`supabase.auth.updateUser`).
- O campo **E-mail Corporativo** é bloqueado para edição na UI.
