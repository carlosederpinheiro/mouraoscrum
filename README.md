# MourãoScrum — Gestor de Atividades & Agenda Corporativa

Plataforma interna de gestão de projetos em formato Scrum, acompanhamento de metas por Macroárea/Empresa/Equipe e agenda corporativa sincronizada bidirecionalmente com o **Apple Calendar (iCloud CalDAV)**, desenvolvida para a **Mourão Consultoria Econômica**.

- **URL de Produção:** `https://tarefas.mouraoconsultoriaeconomica.com`
- **Repositório Git:** `carlosederpinheiro/mouraoscrum` (branch principal: `main`)
- **Hospedagem Frontend & Serverless API:** Vercel
- **Banco de Dados, Auth, Realtime & Webhooks:** Supabase (PostgreSQL)
- **Sincronização com o Apple Calendar:** Supabase Edge Function `calendar-sync` + `pg_cron` (a cada 30 s), desde o PR #10. *(O GitHub Actions antigo foi removido; veja [07. Histórico de Mudanças](docs/07-HISTORICO-DE-MUDANCAS-PR1-A-PR15.md).)*

---

## Índice da Documentação

Esta documentação foi estruturada para permitir o **handover completo** do projeto a um novo desenvolvedor sem perda de contexto técnico ou operacional:

| Documento | Conteúdo |
| :--- | :--- |
| **[01. Arquitetura & Frontend](docs/01-ARQUITETURA.md)** | Diagrama arquitetural, estrutura de pastas, roteamento híbrido, design system (Tailwind v4), gerenciamento de estado e catálogo completo de componentes/hooks. |
| **[02. Banco de Dados (Supabase)](docs/02-BANCO-DE-DADOS.md)** | Diagrama ER, especificação detalhada das 12 tabelas, mapeamento de status PT-BR/EN, autenticação (`profiles`), Realtime, Webhooks e DDL de referência. |
| **[03. Integração Apple Calendar (CalDAV)](docs/03-INTEGRACAO-CALENDARIO.md)** | Fluxo bidirecional completo (GitHub Actions + Vercel FastAPI), regras anti-loop, tratamento de recorrências e bugs conhecidos do iCloud (`412 Precondition Failed`), fusos horários e troubleshooting. |
| **[04. Funcionalidades & Regras de Negócio](docs/04-FUNCIONALIDADES-E-FLUXOS.md)** | Guia funcional de cada módulo: Portal de Login, Dashboard, Minhas Atividades, Calendário, Empresas, Staff, Macroáreas, Projetos/Sprints/Kanban, Busca Global, Notificações e Perfil. |
| **[05. Deploy, Ambientes & Infraestrutura](docs/05-DEPLOY-E-INFRAESTRUTURA.md)** | Configuração de variáveis de ambiente, Vercel, DNS customizado, GitHub Actions Secrets, Supabase Webhooks, fluxo de desenvolvimento local e deploy em produção. |
| **[06. Handover, Segurança & Dívidas Técnicas](docs/06-HANDOVER-SEGURANCA-E-DIVIDAS-TECNICAS.md)** | **Leitura obrigatória no repasse:** checklist de acessos, vulnerabilidades críticas para correção imediata (rotação de credenciais), catálogo exato de bugs/stubs com arquivo e linha, erros de TypeScript e roadmap técnico. |
| **[07. Histórico de Mudanças (PR 1 a PR 15)](docs/07-HISTORICO-DE-MUDANCAS-PR1-A-PR15.md)** | Relatório de tudo o que mudou em 07/12/2026: auditoria de interface, camada `services/`, segurança, nova sincronização com o iCloud, correções de Scrum/Kanban (A1, A4, A5, A6, A10), migrações aplicadas no Supabase e pendências. **Os docs 01 a 06 descrevem o sistema antes destes PRs.** |

---

## Stack Tecnológica

### Frontend
- **Runtime / Bundler:** Node.js (20+ recomendado) + Vite `^6.2.3`
- **Framework UI:** React `^19.0.1` + TypeScript `~5.8.2`
- **Estilização:** Tailwind CSS `^4.1.14` (`@tailwindcss/vite`)
- **Roteamento:** `react-router-dom` `^7.15.1`
- **Drag and Drop (Kanban):** `@dnd-kit/core` `^6.3.1`, `@dnd-kit/sortable` `^10.0.0`, `@dnd-kit/utilities` `^3.2.2`
- **Gráficos:** `recharts` `^3.8.1`
- **Animações:** `motion` (`motion/react`) `^12.23.24`
- **Ícones & Notificações:** `lucide-react` `^0.546.0`, `sonner` `^2.0.7`
- **Cliente BaaS:** `@supabase/supabase-js` `^2.106.0`

### Backend & Automações (Python)
- **Runtime:** Python `3.11+` (obrigatório pelo parsing ISO-8601 com `fromisoformat`)
- **Serverless Webhook (`api/webhook.py`):** `fastapi>=0.110.0`, `caldav>=2.2.0`, `icalendar>=6.0.0`
- **Cron Sync (`scripts/sync_apple.py`):** `caldav>=2.2.0`, `icalendar>=6.0.0`, `supabase>=2.0.0`, `python-dateutil>=2.9.0`

---

## Início Rápido (Desenvolvimento Local)

### Pré-requisitos
- **Node.js** `>= 20.x` e `npm`
- **Python** `>= 3.11` (apenas se for executar/testar os scripts de integração CalDAV localmente)

### 1. Instalar dependências do Frontend
```bash
npm install
```

### 2. Configurar variáveis de ambiente
Copie o arquivo de exemplo para `.env.local` (ignorado pelo Git):
```bash
cp .env.example .env.local
```

Edite `.env.local` com as chaves do projeto Supabase:
```env
VITE_SUPABASE_URL=https://<seu-projeto>.supabase.co
VITE_SUPABASE_ANON_KEY=<sua-chave-publica-anon-ou-publishable>
```
> Consulte [05. Deploy, Ambientes & Infraestrutura](docs/05-DEPLOY-E-INFRAESTRUTURA.md) para a lista completa de variáveis do Frontend, Vercel e GitHub Actions.

### 3. Executar em modo desenvolvimento
```bash
npm run dev
```
O servidor Vite iniciará em **`http://localhost:3000`** (`--host=0.0.0.0`, acessível também na rede local).

### 4. Comandos disponíveis (`package.json`)

| Comando | O que faz |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite na porta `3000`. |
| `npm run build` | Gera o bundle de produção em `dist/` e copia `dist/index.html` para `dist/404.html`. |
| `npm run preview` | Serve localmente o build gerado em `dist/` para validação pré-deploy. |
| `npm run lint` | Executa checagem estática de tipos TypeScript (`tsc --noEmit`). *(Desde o PR #8 termina sem erros; veja [07. Histórico de Mudanças](docs/07-HISTORICO-DE-MUDANCAS-PR1-A-PR15.md)).* |
| `npm run clean` | Remove a pasta `dist/`. |

### 5. Executar o script de sincronização do Calendário (Opcional)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

export APPLE_EMAIL="email-icloud@exemplo.com"
export APPLE_APP_PASSWORD="xxxx-xxxx-xxxx-xxxx"
export SUPABASE_URL="https://<seu-projeto>.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="<service-role-key>"

python scripts/sync_apple.py
```

---

## Estrutura Geral de Diretórios

```text
mouraoscrum/
├── api/
│   └── webhook.py                 # Antiga função da Vercel (sem uso desde o PR #10; remover após trocar a senha)
├── docs/                          # Documentação técnica completa do projeto
│   ├── 01-ARQUITETURA.md
│   ├── 02-BANCO-DE-DADOS.md
│   ├── 03-INTEGRACAO-CALENDARIO.md
│   ├── 04-FUNCIONALIDADES-E-FLUXOS.md
│   ├── 05-DEPLOY-E-INFRAESTRUTURA.md
│   ├── 06-HANDOVER-SEGURANCA-E-DIVIDAS-TECNICAS.md
│   └── 07-HISTORICO-DE-MUDANCAS-PR1-A-PR15.md
├── public/
│   └── icone192.png               # Favicon / ícone da aplicação
├── scripts/
│   └── sync_apple.py              # Antigo script de sincronização (sem uso desde o PR #10)
├── src/
│   ├── assets/                    # Imagens estáticas (logo_consultoria.png, fundo_login.png)
│   ├── components/
│   │   ├── Portal.tsx             # Tela de Login (rota "/")
│   │   ├── figma/                 # ImageWithFallback.tsx
│   │   ├── kanban/                # TaskCard, TaskColumn, DroppableColumn, TaskEditModal, DraggableTaskCard (legado)
│   │   └── shared/                # Modal, ConfirmDialog, Logo
│   ├── hooks/
│   │   ├── useAuth.ts             # Sessão Supabase Auth + sincronização com tabela profiles
│   │   ├── useConfirm.tsx         # Context/Hook global para modais de confirmação
│   │   └── useScrumData.ts        # Fetch paralelo das 11 tabelas Scrum + montagem da árvore de dados
│   ├── lib/
│   │   ├── supabase.ts            # Instância singleton do cliente Supabase
│   │   └── utils.ts               # Helpers de CSS (cn), prioridade, datas e mapeamento de status DB
│   ├── views/
│   │   ├── CalendarView.tsx       # Agenda corporativa (Semana/Mês/Agenda + Realtime)
│   │   ├── CompaniesView.tsx      # CRUD de Empresas + Kanban filtrado por cliente
│   │   ├── DashboardView.tsx      # Visão executiva, prévia do dia, tarefas críticas, sinais vitais e gráficos
│   │   ├── MacroAreaView.tsx      # Listagem e CRUD de projetos dentro de uma macroárea
│   │   ├── MyActivitiesView.tsx   # Kanban unificado de tarefas corporativas + tarefas pessoais
│   │   ├── ProfileView.tsx        # Edição de nome, avatar e senha do usuário logado
│   │   ├── ProjectView.tsx        # Kanban por projeto e filtro de Sprints
│   │   └── StaffView.tsx          # Gestão de colaboradores (exclusivo para role === 'admin')
│   ├── App.tsx                    # Shell principal (Sidebar, Header, Busca, Notificações e Views)
│   ├── data.ts                    # Arrays vazios (legado de mocks)
│   ├── index.css                  # Design tokens Tailwind v4 + fontes Inter / JetBrains Mono
│   ├── main.tsx                   # Entrypoint React (BrowserRouter, ConfirmProvider, Toaster)
│   └── types.ts                   # Interfaces TypeScript do domínio
├── .env.example                   # Modelo de variáveis de ambiente
├── index.html                     # HTML raiz (Vite)
├── package.json                   # Dependências Node e scripts
├── requirements.txt               # Dependências Python (Vercel + GitHub Actions)
├── tsconfig.json                  # Configuração TypeScript
├── vercel.json                    # Regras de rewrite (/api/* -> /api/webhook.py)
└── vite.config.ts                 # Configuração Vite + Tailwind v4
```

---

## Regras de Ouro de Trabalho do Projeto

1. **Validar sempre em `localhost:3000` antes de subir para `main`:** Qualquer `git push origin main` aciona automaticamente o deploy de produção na Vercel.
2. **Atenção ao Fuso Horário:** Nunca usar `.toISOString().split('T')[0]` para comparar ou formatar datas locais do usuário (no fuso do Brasil `UTC-3`/`UTC-4`, após 20h/21h isso desloca a data para o dia seguinte). Utilize sempre o helper `formatLocalDate(date)`.
3. **Atenção ao Banco de Dados de Tarefas:** A tabela `tasks` armazena `status` em português (`a_fazer`, `em_andamento`, `em_revisao`, `concluido`), enquanto `personal_tasks` armazena em inglês (`todo`, `in-progress`, `review`, `done`).
4. **Segurança no Handover:** Leia imediatamente o item de segurança em [06. Handover, Segurança & Dívidas Técnicas](docs/06-HANDOVER-SEGURANCA-E-DIVIDAS-TECNICAS.md) para remover credenciais de fallback hardcoded e rotacionar senhas antes de abrir o repositório ou ampliar o time.
