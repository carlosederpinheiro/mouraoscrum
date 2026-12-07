# 07. Histórico de Mudanças — PR 1 a PR 15 (07/12/2026)

Este documento registra tudo o que foi alterado no MourãoScrum entre o **PR #1** e o **PR #15**, todos mesclados na `main` em **07/12/2026**, no primeiro dia de trabalho da nova equipe de desenvolvimento. Para cada PR há o que mudou, por quê e o que foi alterado no banco. No fim estão as mudanças feitas direto no Supabase e as pendências.

> Nenhum valor secreto (senhas, chaves, tokens) aparece neste documento. Onde um segredo é citado, aparece só o **nome** dele.

---

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Auditoria de interface e padrões de código (PRs 1 a 8)](#2-auditoria-de-interface-e-padrões-de-código-prs-1-a-8)
3. [Segurança (PR 9)](#3-segurança-pr-9)
4. [Agenda: nova sincronização com o iCloud (PR 10)](#4-agenda-nova-sincronização-com-o-icloud-pr-10)
5. [Lógica de Scrum/Kanban: erros do sistema (PRs 11 a 15)](#5-lógica-de-scrumkanban-erros-do-sistema-prs-11-a-15)
6. [Mudanças no banco de dados (Supabase)](#6-mudanças-no-banco-de-dados-supabase)
7. [Pendências e próximos passos](#7-pendências-e-próximos-passos)
8. [Como trabalhamos (fluxo adotado)](#8-como-trabalhamos-fluxo-adotado)

---

## 1. Visão geral

| PR | Título | Tipo | Banco? |
| :-- | :-- | :-- | :-- |
| [#1](https://github.com/carlosederpinheiro/mouraoscrum/pull/1) | Corrige criação de novas macroáreas | Correção | Sim (RLS `macro_areas`) |
| [#2](https://github.com/carlosederpinheiro/mouraoscrum/pull/2) | Botão padrão e seletor de staff com foto (auditoria, etapas 1 e 2) | Interface | Não |
| [#3](https://github.com/carlosederpinheiro/mouraoscrum/pull/3) | Responsáveis das tarefas por ID (etapa 3) | Correção / refatoração | Não |
| [#4](https://github.com/carlosederpinheiro/mouraoscrum/pull/4) | Campos de formulário padrão (etapa 4) | Interface | Não |
| [#5](https://github.com/carlosederpinheiro/mouraoscrum/pull/5) | Upload de foto de perfil (etapa 5) | Funcionalidade | Sim (Storage) |
| [#6](https://github.com/carlosederpinheiro/mouraoscrum/pull/6) | Camada `services/` para tarefas (etapa 6, parte 1) | Refatoração | Não |
| [#7](https://github.com/carlosederpinheiro/mouraoscrum/pull/7) | Camada `services/` para o restante (etapa 6, parte 2) | Refatoração | Não |
| [#8](https://github.com/carlosederpinheiro/mouraoscrum/pull/8) | Quebra de arquivos grandes e remoção de código morto (etapa 7) | Refatoração | Não |
| [#9](https://github.com/carlosederpinheiro/mouraoscrum/pull/9) | Bloquear `/dashboard` sem login | Segurança | Sim (RLS anon) |
| [#10](https://github.com/carlosederpinheiro/mouraoscrum/pull/10) | Sincronização rápida e bidirecional com o iCloud | Funcionalidade / infraestrutura | Sim (Edge Function, fila, cron) |
| [#11](https://github.com/carlosederpinheiro/mouraoscrum/pull/11) | Status da sprint alinhado com o banco (A1) | Correção | Sim (enum) |
| [#12](https://github.com/carlosederpinheiro/mouraoscrum/pull/12) | "ATRASADO" no fuso local (A6) e exclusão só por PO/admin (A4) | Correção / permissões | Sim (RLS) |
| [#13](https://github.com/carlosederpinheiro/mouraoscrum/pull/13) | Arquivar em vez de excluir (A5) | Funcionalidade | Sim (colunas, gatilhos) |
| [#14](https://github.com/carlosederpinheiro/mouraoscrum/pull/14) | Lista de empresas sempre em ordem alfabética | Correção | Não |
| [#15](https://github.com/carlosederpinheiro/mouraoscrum/pull/15) | Empresa (cliente) obrigatória na tarefa (A10) | Regra de negócio | Sim (gatilho) |

**Números do período:** 64 arquivos alterados, cerca de 3.900 linhas adicionadas e 3.260 removidas. O `npm run lint` (`tsc --noEmit`), que antes tinha 4 erros, passou a terminar **sem nenhum erro** a partir do PR #8.

**Origem dos itens "A":** os códigos A1 a A11 vêm do relatório *"MourãoScrum – Análise da lógica de Scrum/Kanban"* (07/12/2026), que separou os problemas em **Parte A – Erros do sistema** (corrigidos no código ou no banco) e **Parte B – Erros de utilização** (tratados com a equipe, sem mudança de código).

---

## 2. Auditoria de interface e padrões de código (PRs 1 a 8)

A auditoria de interface encontrou **84 botões com 68 estilos diferentes**, **27 estilos de campo de formulário** e **4 jeitos diferentes de escolher pessoas do staff** (só um mostrava a foto). Também não havia camada de acesso a dados: as telas chamavam o Supabase direto. Os PRs 2 a 8 seguiram a ordem de trabalho sugerida na auditoria (etapas 1 a 7).

### PR #1 — Criação de macroáreas
- **Problema:** criar macroárea dava erro para a equipe. A tabela `macro_areas` só aceitava criação e edição por administradores (`new row violates row-level security policy`). Além disso, o botão "Nova Área Estratégica" do painel criava a área só na tela, e ela sumia ao recarregar.
- **O que mudou:**
  - Duas policies novas: qualquer usuário logado cria e edita macroáreas. **Excluir continua só para administradores.**
  - O painel passou a usar o mesmo modal e as mesmas funções da barra lateral, que gravam no Supabase.
  - Mensagens claras para falta de permissão e para nome repetido ("Já existe uma macroárea com este nome."). Uma edição ou exclusão bloqueada pelo RLS não aparece mais como sucesso.
- **Banco:** `supabase/migrations/20261207160000_macro_areas_equipe_cria_e_edita.sql`.

### PR #2 — Botão padrão e seletor de staff com foto (etapas 1 e 2)
- Novo `src/components/ui/Button.tsx` com variantes `primary`, `secondary`, `outline`, `ghost`, `danger` e `danger-soft`, e tamanhos `sm`, `md` e `lg`. Foi aplicado em todos os botões de ação com texto.
- `index.css`: cria a cor `brand-secondary`, que era usada no hover de 6 botões mas não existia, e as cores semânticas `success`, `warning` e `danger`.
- Novos `Avatar` (foto ou iniciais com cor fixa por pessoa, sem depender do `ui-avatars.com`), `AvatarGroup` (pilha de fotos com "+N") e `StaffPicker` (grade de fotos clicáveis, com busca quando há mais de 8 pessoas, sempre trabalhando com IDs).
- O seletor com foto passou a ser usado nos responsáveis da tarefa, na equipe do projeto e no PO da macroárea.
- `findStaffByName` e `normalizeName` em `lib/utils` substituem comparações de nome que estavam copiadas em vários lugares.

### PR #3 — Responsáveis das tarefas identificados por ID (etapa 3)
- **Problema:** o sistema comparava responsáveis pelo **nome**. Se alguém mudasse o nome no perfil, ou houvesse diferença de acento, as tarefas sumiam de Minhas Atividades e do sino de notificações.
- **O que mudou:** novo campo `assignee_ids` nas tarefas (vem de `task_assignees.profile_id` e, nas atividades pessoais, de `personal_tasks.profile_id`). Notificações e Minhas Atividades filtram por `currentUser.id`. O campo `assignees` (nomes) ficou só para exibição. Também corrige as dependências do `useMemo` de Minhas Atividades.

### PR #4 — Campos de formulário padrão (etapa 4)
- Novo `src/components/ui/Field.tsx` com `Input`, `Select`, `Textarea`, `Label`, `Field` (rótulo + campo + ajuda/erro) e `ModalFooter`.
- Os 27 estilos viraram um só, aplicado em 39 campos e 41 rótulos (Tarefa, Projeto, Sprint, Macroárea, Empresa, Staff, Atividade Pessoal, Compromisso e Perfil).
- Dependência nova: `tailwind-merge`, usada só em `components/ui` (função `cx`) para que um `className` passado ao componente sobrescreva o padrão.

### PR #5 — Upload de foto de perfil (etapa 5)
- `src/services/avatars.ts`: reduz a imagem para no máximo 512 px (JPEG), envia para o bucket `Staff` em `avatars/<id do perfil>/` e devolve a URL pública.
- `src/components/ui/AvatarUpload.tsx`: botões "Enviar/Trocar foto" e "Remover".
- No Perfil e no cadastro de Staff, o campo de URL e a janela `prompt()` foram trocados pelo upload. Membros sem foto aparecem com as iniciais.
- **Banco:** policies no `storage.objects`, só para o bucket `Staff` (ver [seção 6](#6-mudanças-no-banco-de-dados-supabase)). Arquivo `supabase/migrations/20261207170000_staff_bucket_upload_de_fotos.sql`.

### PR #6 e PR #7 — Camada `services/` (etapa 6)
- Toda gravação no banco saiu das telas e foi para `src/services/`:
  - `tasks.ts` e `personalTasks.ts` (PR #6): criar, editar, mudar status, definir responsáveis e checklist. Substituem 21 chamadas repetidas.
  - `projects.ts`, `sprints.ts`, `companies.ts`, `macroAreas.ts` e `profiles.ts` (PR #7).
- Nenhuma tela grava mais com `supabase.from(...)` direto. Só as leituras do `useScrumData` continuam lá.
- **Correções:** a limpeza de responsáveis e checklist antes de regravar uma tarefa, e a remoção da equipe antiga ao editar um projeto, podiam falhar em silêncio e deixar dados duplicados. Agora o erro aparece.

### PR #8 — Quebra de arquivos grandes e remoção de código morto (etapa 7)
- **Código morto removido:** 4 modais do Dashboard que nenhum botão abria (incluindo um com texto falso de Slack), a função `updateTaskInGlobalData` (não salvava nada), `DraggableTaskCard.tsx`, `data.ts` e as dependências sem uso `express`, `@types/express`, `@google/genai`, `dotenv` e `tsx`.
- **Arquivos quebrados:** `DashboardView.tsx` (1.128 → 694 linhas), `CalendarView.tsx` (1.131 → 963) e `App.tsx` (1.051 → 964). Partes novas: `views/dashboard/useDashboardStats.ts`, `views/dashboard/UserDetailsModal.tsx`, `views/calendar/DayEventsModal.tsx`, `views/calendar/EventDetailModal.tsx`, `hooks/useGlobalSearch.ts` e `hooks/useMyNotifications.ts`.
- `services/calendarEvents.ts`, `lib/dates.ts` e `lib/macroAreaIcons.ts` eliminam duplicações. O Dashboard passou a usar os mesmos ícones de macroárea da barra lateral.
- Corrige o título "Atividades: undefined" no modal de detalhes do colaborador.
- `npm run lint` passou a terminar sem erros.

---

## 3. Segurança (PR 9)

### PR #9 — Bloquear `/dashboard` sem login
- **Problema (item P0.3 do [doc 06](06-HANDOVER-SEGURANCA-E-DIVIDAS-TECNICAS.md)):** a rota `/dashboard` mostrava o sistema inteiro como o usuário fictício "Visitante", mesmo sem login.
- **O que mudou:** `useAuth` expõe `isAuthenticated`, que só é verdadeiro com sessão válida do Supabase Auth. Sem sessão, `/dashboard` redireciona para `/` (portal de login).
- **Banco (aprovado por Carlos e aplicado em 07/12):** 5 tabelas estavam abertas para quem não fez login (role `anon`): `calendar_events` (RLS desligado), `companies`, `task_checklists`, `task_assignees` e `personal_task_checklists`. A migração `20261207183000_rls_bloqueia_anon.sql` liga o RLS em `calendar_events` e passa as policies dessas tabelas de `public` para `authenticated`. Quem está logado manteve as mesmas permissões. Verificado: sem login, as 5 tabelas devolvem 0 linhas.

---

## 4. Agenda: nova sincronização com o iCloud (PR 10)

### PR #10 — Sincronização rápida e bidirecional
- **Problema:**
  - **iCloud → sistema:** o GitHub Action "de 30 em 30 min" (`.github/workflows/cron-sync.yml`) rodava na prática a cada 8 a 10 horas.
  - **Sistema → iCloud:** a função Python da Vercel (`api/webhook.py`) ignorava eventos com `source='apple'`, e todo evento virava `apple` na rodada seguinte. Por isso edições e exclusões feitas no sistema nunca chegavam ao iCloud e ainda eram desfeitas. Além disso, o cold start do Python passava do timeout de 10 s do webhook.
- **Nova arquitetura:**
  - **Supabase Edge Function `calendar-sync`** (`supabase/functions/calendar-sync/`, em TypeScript/Deno), que fala CalDAV direto com o iCloud e guarda o endereço (`href`) e a ETag de cada arquivo `.ics`.
  - **Sistema → iCloud em segundos:** cada alteração em `calendar_events` entra na fila `calendar_sync_queue` por gatilho, e a função é chamada na hora (`pg_net`). Se falhar, tenta de novo com espera crescente. A gravação usa `If-Match`, e a edição mais recente vence. Nos testes, criar e editar chegaram ao iCloud em cerca de 1 a 1,5 s.
  - **iCloud → sistema a cada 30 s** via `pg_cron`: uma checagem leve de CTag e, quando há mudança, um `sync-collection` incremental (inclui exclusões). Uma releitura completa por dia.
  - **Eventos repetidos:** editar ou excluir uma ocorrência no sistema altera só aquela ocorrência no iCloud (`RECURRENCE-ID` / `EXDATE`). Os IDs seguem o formato anterior, sem duplicação.
  - **Botão "Sincronizar"** na Agenda chama a função na hora.
- **Substituições:** o GitHub Action `cron-sync.yml` foi **removido** e o Database Webhook `sync-to-apple-calendar` (que chamava a Vercel) foi **removido do banco**. Os arquivos `api/webhook.py` e `scripts/sync_apple.py` **ainda estão no repositório**, sem uso (ver [pendências](#7-pendências-e-próximos-passos)).
- **Primeira leitura completa:** a agenda passou de 72 para **322 eventos** (um ano para trás e repetições até 2027), porque a rotina antiga só olhava uma janela curta.
- **Custo:** dentro do plano gratuito do Supabase (cerca de 86 mil das 500 mil chamadas de Edge Function por mês).
- **Testes:** criar, editar e excluir pelo sistema e pelo iPhone, confirmados por Carlos antes do merge.

---

## 5. Lógica de Scrum/Kanban: erros do sistema (PRs 11 a 15)

### PR #11 — Status da sprint (A1, crítico)
- **Problema:** o formulário gravava `em_andamento`, `concluido` e `cancelado`, mas o enum `sprint_status` do banco só aceitava `planejamento`, `ativa`, `concluida` e `atrasada`. Toda mudança de status falhava, e as 15 sprints estavam presas em "planejamento".
- **O que mudou:**
  - A tela usa os valores do banco: **Planejamento, Ativa, Concluída e Cancelada** (tipo `SprintStatus` e `SPRINT_STATUS_LABELS`).
  - "Sprints Ativas" no card do projeto passou a contar sprints com status `ativa`, e não mais sprints com alguma tarefa pendente.
  - O seletor de sprint mostra o status ao lado do nome.
  - O botão de editar sprint, que era um lápis pequeno ao lado do nome do projeto, virou o botão **EDITAR SPRINT** ao lado de **NOVA SPRINT**.
- **Banco:** `20261207200000_sprint_status_cancelada.sql` adiciona `cancelada` ao enum (aditiva, nenhuma sprint alterada).

### PR #12 — Fuso do "ATRASADO" (A6) e permissões de exclusão (A4)
- **A6:** `calculateDueDateStatus` fazia `new Date('2026-12-07')`, que é meia-noite **UTC**. No fuso de Manaus ou de Brasília isso vira a noite do dia anterior, então a tarefa aparecia como **ATRASADO** no próprio dia do prazo. O novo `parseLocalDate` (`src/lib/dates.ts`) lê `YYYY-MM-DD` como meia-noite local. Testado nos fusos America/Manaus, America/Sao_Paulo e UTC.
- **A4:** em `projects`, `sprints` e `tasks` havia uma policy "CRUD completo... `true`" que anulava a regra `can_edit_project`, então qualquer pessoa logada podia apagar qualquer projeto, sprint ou tarefa.
  - **Decisão de Carlos (07/12):** toda a equipe logada cria e edita. **Excluir fica só com o administrador ou o PO da macroárea** do projeto (nova função `can_delete_project`).
  - Quando o RLS não apaga nada, a tela não mostra mais um falso "excluída com sucesso". Ela diz quem pode, por exemplo: *"Você não pode excluir esta tarefa. Somente Igo Viana (PO de Projetos) ou um administrador pode."* (`src/lib/permissions.ts`).
  - Conferido no banco: o PO e o administrador podem excluir, e o staff que não é PO não pode.
- **Banco:** `20261207210000_excluir_so_po_admin.sql`.

### PR #13 — Arquivar em vez de excluir (A5)
- **Problema:** excluir apagava em cascata e sem volta. Uma sprint levava todas as tarefas junto (a sprint 06/07 da SUFRAMA tinha 87), e um projeto ou uma macroárea levava tudo o que havia dentro. Excluir um colaborador apagava as atividades pessoais dele e o tirava de todas as tarefas.
- **O que mudou:**
  - Tarefa, sprint, projeto, macroárea e empresa passaram a ser **arquivados** (`archived_at` / `archived_by`). O item some das telas e do dashboard, mas continua no banco com tudo o que tem dentro.
  - Nova tela **"Arquivados"** no menu lateral (`src/views/ArchiveView.tsx`): lista o que foi arquivado, por quem e quando, com filtro por tipo, **Restaurar** e **Excluir definitivamente**.
  - **Permissão:** arquivar e restaurar seguem a regra de excluir (PO da macroárea ou administrador). Empresas podem ser arquivadas por qualquer usuário logado. Quem confere é o banco, pelo gatilho `guard_archive`, que responde com o código `42501`. A exclusão definitiva só vale para item já arquivado.
  - **Colaborador:** passa a ser **desativado** (`profiles.active = false`) em vez de excluído. Ele some das listas de escolha, mas mantém tarefas, histórico e atividades pessoais. Pode ser reativado na tela Time / Staff.
  - Atividades pessoais continuam sendo excluídas normalmente.
  - Os serviços `deleteTask`, `deleteSprint`, `deleteProject`, `deleteMacroArea`, `deleteCompany` e `deleteProfile` foram substituídos por `src/services/archive.ts`.
- **Banco:** `20261207220000_arquivar_em_vez_de_excluir.sql` (só acrescenta colunas, função e gatilhos e troca as policies de DELETE).

### PR #14 — Empresas em ordem alfabética
- **Problema:** a aba Empresas carregava em ordem, mas uma empresa recém-criada ia para o fim da lista, e um nome editado não mudava de lugar.
- **O que mudou:** `useScrumData` reordena a lista em toda atualização (carregar, criar, editar, arquivar) com `localeCompare` em pt-BR, ignorando acentos, maiúsculas e espaços no começo do nome. Vale também para os seletores de empresa das outras telas.

### PR #15 — Empresa (cliente) obrigatória na tarefa (A10)
- **Problema:** a tarefa aceitava ficar sem empresa. Eram 108 de 211 tarefas sem cliente, que não apareciam na aba Empresas.
- **Decisão de Carlos (07/12):** toda tarefa é de alguma empresa cadastrada, mesmo que o trabalho seja para a SUDAM ou a SUFRAMA. **Não existe o conceito de "órgão".**
- **O que mudou:**
  - No formulário de tarefa (`TaskEditModal`), o campo Empresa é obrigatório. Uma tarefa nova em projeto que tem cliente já vem com a empresa preenchida.
  - Em Minhas Atividades, a empresa da tarefa passou a ser salva ao editar (antes era ignorada), e o card e o filtro "Empresa" usam a empresa da **tarefa**, não a do projeto. Nas atividades pessoais, a empresa continua opcional.
  - Tarefas antigas sem empresa mostram o selo vermelho **SEM EMPRESA**, para a equipe completar.
- **Banco:** `20261207230000_tarefa_exige_empresa.sql`. O gatilho recusa tarefa nova sem empresa e recusa apagar a empresa de uma tarefa. As tarefas antigas sem empresa continuam funcionando (mover no quadro, editar) até alguém completar. O projeto continua sem exigir empresa.

---

## 6. Mudanças no banco de dados (Supabase)

Todas as mudanças de banco foram aplicadas em produção em 07/12/2026, na ordem da tabela abaixo, e estão registradas em `supabase/migrations/`. Como o conector do Supabase não mostrava o pedido de confirmação para Carlos, as mudanças a partir do PR #10 foram **aplicadas manualmente por Carlos no SQL Editor do Supabase**, com o arquivo SQL preparado pela equipe, e depois conferidas no banco.

| Arquivo de migração | PR | O que faz | Como foi aplicada |
| :-- | :-- | :-- | :-- |
| `20261207160000_macro_areas_equipe_cria_e_edita.sql` | #1 | Policies de INSERT e UPDATE em `macro_areas` para `authenticated`. DELETE segue só admin. | Conector, aprovado por Carlos |
| `20261207170000_staff_bucket_upload_de_fotos.sql` | #5 | Policies em `storage.objects` (bucket `Staff`): cada usuário envia, troca e apaga só `avatars/<seu id>/`; admin (`is_admin()`) qualquer pasta; logados podem listar o bucket. O bucket `portal_receipts` não mudou. | Conector, aprovado por Carlos |
| `20261207183000_rls_bloqueia_anon.sql` | #9 | Liga o RLS em `calendar_events` e fecha 5 tabelas para `anon`. | Conector, aprovado por Carlos |
| `20261207190000_calendar_sync_icloud.sql` | #10 | Colunas `href`, `ical_uid` e `recurrence_id` em `calendar_events`; tabelas `calendar_sync_state`, `calendar_sync_resources` e `calendar_sync_queue` (RLS, acesso só por `service_role`); segredo interno no Vault; gatilhos de fila; remoção do webhook `sync-to-apple-calendar`; jobs `pg_cron` `calendar-sync` (30 s) e `calendar-sync-cleanup` (diário). | SQL Editor (Carlos) |
| `20261207200000_sprint_status_cancelada.sql` | #11 | Adiciona `cancelada` ao enum `sprint_status`. | Conector, aprovado por Carlos |
| `20261207210000_excluir_so_po_admin.sql` | #12 | Função `can_delete_project`; equipe cria e edita; DELETE só admin ou PO em `projects`, `sprints` e `tasks`. | SQL Editor (Carlos) |
| `20261207220000_arquivar_em_vez_de_excluir.sql` | #13 | `archived_at`/`archived_by` em 5 tabelas; `profiles.active`; função e gatilhos `guard_archive`; DELETE só de item arquivado. | SQL Editor (Carlos) |
| `20261207230000_tarefa_exige_empresa.sql` | #15 | Função e gatilho `tarefa_exige_empresa` em `tasks`. | SQL Editor (Carlos) |

**Segredos envolvidos (somente os nomes):**
- `APPLE_EMAIL` e `APPLE_APP_PASSWORD`: cadastrados por Carlos nos segredos da Edge Function `calendar-sync`.
- `calendar_sync_secret`: gerado aleatoriamente pela própria migração e guardado no Vault do banco. Autentica as chamadas do banco para a função.

**Fora de escopo, sem nenhuma alteração:** as tabelas `portal_*` (portal de cursos) e `fin_*` (módulo financeiro), que usam o mesmo banco. Por decisão de Carlos, elas não devem ser mexidas por enquanto.

---

## 7. Pendências e próximos passos

### Segurança (em espera)
- **Troca da senha de app da Apple:** em espera até o responsável pela conta Apple estar disponível, porque só ele pode gerar a senha nova e revogar a antiga em appleid.apple.com. Depois da troca, atualizar `APPLE_APP_PASSWORD` nos segredos da Edge Function. Ver P0.1 do [doc 06](06-HANDOVER-SEGURANCA-E-DIVIDAS-TECNICAS.md).
- **Arquivos Python antigos com a senha:** `api/webhook.py` e `scripts/sync_apple.py` não são mais usados desde o PR #10, mas continuam no repositório com a senha antiga como valor padrão. Devem ser removidos depois da troca da senha. Como a senha também está no histórico do Git, só a troca resolve de fato.
- **Repositório público:** o repositório `carlosederpinheiro/mouraoscrum` continua público, então a senha antiga está exposta. A recomendação é combinar com a Mourão de deixá-lo privado.
- **`WEBHOOK_SECRET` (P0.2 do doc 06):** deixou de ser necessário, porque o webhook da Vercel foi removido do banco no PR #10. O endpoint `/api/webhook` some junto com a remoção dos arquivos Python.

### Itens do relatório de Scrum adiados até a palestra de Scrum
Por decisão de Carlos, tudo o que depende de como a equipe trabalha fica para depois da palestra de Scrum com a equipe:

| Item | Descrição |
| :-- | :-- |
| A2 | Toda tarefa é obrigada a estar numa sprint (não existe backlog). |
| A3 | Não existe "Encerrar sprint": nada move as tarefas pendentes quando o período acaba. |
| A7 | Métricas do dashboard: não há data de conclusão, a "eficiência" pune quem tem mais tarefas e a capacidade é fixa em 15. |
| A8 | Descrição, comentários e anexos da tarefa existem no banco, mas não na tela. |
| A9 | Faltam conceitos de Kanban: limite de tarefas em andamento por pessoa e revisor na coluna "Em revisão". |
| A11 | Dois vocabulários de status: tarefas em português (`a_fazer`), atividades pessoais em inglês (`todo`). |

Os erros de utilização (Parte B do relatório, B1 a B10) também serão tratados na palestra, sem mudança de código.

### Dados a arrumar (podem começar já)
- Cadastrar os clientes que ainda faltam (por exemplo Amazon Polymers, Statera Zero, TSA, GPACK, AM Soluções, ITAM, Novatec, Envision, Manauara e ATEM).
- Preencher a empresa nas 108 tarefas marcadas como **SEM EMPRESA**.
- Marcar como "Ativa" as sprints em uso (desde o PR #11, "Sprints Ativas" conta só sprints com esse status).

### Documentação que ficou desatualizada
Os documentos 01 a 06 descrevem o sistema **antes** destes PRs. Em especial, o [doc 03](03-INTEGRACAO-CALENDARIO.md) e o [doc 05](05-DEPLOY-E-INFRAESTRUTURA.md) ainda descrevem a sincronização antiga (GitHub Actions + Vercel). Para a sincronização atual, vale a [seção 4](#4-agenda-nova-sincronização-com-o-icloud-pr-10) deste documento e o código em `supabase/functions/calendar-sync/`.

---

## 8. Como trabalhamos (fluxo adotado)

- Cada mudança fica numa branch própria e vira um PR com prévia da Vercel. Carlos testa a prévia e aprova, e só então o PR entra na `main`, que vai direto para produção.
- Mudanças de banco ficam registradas em `supabase/migrations/` com o mesmo SQL que foi aplicado em produção. Quando a mudança precisa rodar antes do merge, isso é avisado no PR.
- Mudanças de banco que alteram ou removem algo são entregues como arquivo SQL para Carlos rodar no SQL Editor do Supabase. Depois a equipe confere o resultado no banco.
- Toda verificação inclui `npm run lint` (`tsc --noEmit`) e `npm run build`.
