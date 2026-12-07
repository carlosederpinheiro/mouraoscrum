# 05. Deploy, Ambientes & Infraestrutura

Este documento descreve toda a infraestrutura em nuvem onde o MourãoScrum opera, suas variáveis de ambiente, configuração de domínio/DNS e o processo oficial de deploy.

---

## 1. Mapa de Serviços em Produção

| Serviço | Papel | Referência / URL |
| :--- | :--- | :--- |
| **GitHub** | Repositório Git + Cron Job de sincronização (GitHub Actions) | `carlosederpinheiro/mouraoscrum` (branch `main`) |
| **Vercel** | Build e hospedagem do Frontend SPA + Serverless Function Python (`/api/webhook`) | Projeto `mouraoscrum`<br>Produção: `https://tarefas.mouraoconsultoriaeconomica.com`<br>Domínio Vercel: `https://mouraoscrum.vercel.app` |
| **Supabase** | Banco PostgreSQL, Autenticação, Realtime e Database Webhooks | `https://enamvoamthbfimtsvgqa.supabase.co` |
| **Apple iCloud** | Servidor CalDAV do calendário corporativo | `https://caldav.icloud.com/`<br>Calendário: `"Mourão Consultoria Econômica"` |
| **Provedor DNS** | Apontamento do subdomínio `tarefas` para a Vercel | Registro `CNAME` para `tarefas.mouraoconsultoriaeconomica.com` |

> **Histórico de Migração:** O projeto rodava originalmente no GitHub Pages (`.github/workflows/deploy.yml` e `public/CNAME`). Ambos foram removidos no commit `e3c69a1` após a migração integral para a Vercel.

---

## 2. Variáveis de Ambiente & Secrets

### 2.1 Frontend (Local `.env.local` e Vercel Environment Variables)
| Variável | Onde configurar | Obrigatória | Descrição |
| :--- | :--- | :---: | :--- |
| `VITE_SUPABASE_URL` | `.env.local` / Vercel | Sim* | URL do projeto Supabase (`https://<ref>.supabase.co`). |
| `VITE_SUPABASE_ANON_KEY` | `.env.local` / Vercel | Sim* | Chave pública (`anon` ou `sb_publishable_...`) do Supabase. |

*\*Nota: `src/lib/supabase.ts` e `src/views/StaffView.tsx` possuem valores de fallback em código caso as variáveis estejam ausentes, porém **devem** ser configuradas explicitamente na Vercel e no `.env.local`.*

> As variáveis `GEMINI_API_KEY` e `APP_URL` presentes em `.env.example` e `vite.config.ts` são resquícios do template original do Google AI Studio e **não são consumidas em runtime** pelo aplicativo atualmente.

### 2.2 Vercel Serverless Function (`api/webhook.py`)
Configurar em **Vercel → Projeto `mouraoscrum` → Settings → Environment Variables** (Production & Preview):

| Variável | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `APPLE_EMAIL` | Sim | E-mail Apple ID dono/compartilhado do calendário no iCloud. |
| `APPLE_APP_PASSWORD` | Sim | Senha Específica de App (App-Specific Password) gerada em `appleid.apple.com` (formato `xxxx-xxxx-xxxx-xxxx`). |
| `WEBHOOK_SECRET` | **Altamente Recomendada** | Token secreto validado no header `x-webhook-secret`. Se configurado na Vercel, **deve** ser adicionado com o mesmo valor em **Supabase → Webhooks → HTTP Headers**. |

### 2.3 GitHub Actions Secrets (`.github/workflows/cron-sync.yml`)
Configurar em **GitHub → Repositório → Settings → Secrets and variables → Actions → Repository secrets**:

| Secret | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `APPLE_EMAIL` | Sim | E-mail Apple ID para conexão CalDAV. |
| `APPLE_APP_PASSWORD` | Sim | Senha Específica de App do iCloud. |
| `SUPABASE_URL` | Sim | URL do projeto Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Sim | Chave `service_role` do Supabase (permite `upsert` e reconciliação de exclusões ignorando RLS). **NUNCA expor no frontend.** |

---

## 3. Configuração da Vercel & DNS

### 3.1 Build Settings na Vercel
- **Framework Preset:** Vite
- **Build Command:** `npm run build` (`vite build && cp dist/index.html dist/404.html`)
- **Output Directory:** `dist`
- **Python Runtime (Serverless Function):** Detectado automaticamente pela presença de `api/webhook.py` e `requirements.txt` na raiz.
- **Rewrites (`vercel.json`):**
  ```json
  {
    "rewrites": [
      { "source": "/api/(.*)", "destination": "/api/webhook.py" }
    ]
  }
  ```
  > **Atenção sobre rotas SPA:** Atualmente `vercel.json` não possui rewrite de fallback SPA (`/(.*) -> /index.html`). Ao adicionar rotas reais no frontend ou se usuários derem F5 diretamente em `/dashboard`, recomenda-se atualizar `vercel.json` para:
  > ```json
  > {
  >   "rewrites": [
  >     { "source": "/api/(.*)", "destination": "/api/webhook.py" },
  >     { "source": "/((?!api/).*)", "destination": "/index.html" }
  >   ]
  > }
  > ```
  > *(E ajustar `base: '/'` em `vite.config.ts` no lugar de `base: './'` para garantir que assets carreguem corretamente em subrotas aninhadas).*

### 3.2 Domínio Customizado & DNS
- **Domínio configurado:** `tarefas.mouraoconsultoriaeconomica.com`
- **SSL:** Provisionado e renovado automaticamente pela Vercel (HTTPS / HSTS ativo).
- **Registro DNS (CNAME):**
  - Tipo: `CNAME`
  - Nome / Host: `tarefas`
  - Valor atual/legado (funcional): `cname.vercel-dns.com`
  - Valor recomendado pela Vercel (remove o alerta amarelo *"DNS Change Recommended"*): `47f7128807dc56bf.vercel-dns-017.com`
  - Se o provedor for Cloudflare: manter Proxy **desativado** (*DNS Only* / nuvem cinza) para compatibilidade com o certificado SSL da Vercel.

---

## 4. Fluxo de Desenvolvimento e Deploy

O padrão de trabalho adotado neste projeto é **offline-first em localhost** antes de qualquer push para produção:

1. **Desenvolvimento e Teste Local:**
   ```bash
   npm run dev
   # Valide visualmente em http://localhost:3000
   ```
2. **Validação de Build antes do Commit:**
   ```bash
   npm run build
   ```
   *(Confirme saída com código `0` e geração de `dist/assets/index-*.js` e `dist/assets/index-*.css`.)*
3. **Commit e Deploy Automático:**
   ```bash
   git status
   git add <arquivos>
   git commit -m "feat/fix: descrição objetiva"
   git push origin main
   ```
4. **Verificação Pós-Deploy (Vercel):**
   - A Vercel inicia automaticamente o build ao detectar o push na `main` (tempo médio: ~20–40 segundos).
   - Valide no navegador em `https://tarefas.mouraoconsultoriaeconomica.com` (use Hard Reload `Cmd+Shift+R` / `Ctrl+Shift+R`).
   - Se alterou `api/webhook.py`, execute o smoke test via `curl`:
     ```bash
     curl -i -X POST https://tarefas.mouraoconsultoriaeconomica.com/api/webhook \
       -H "Content-Type: application/json" \
       -d '{"type": "PING"}'
     ```

---

## 5. Rotina de Manutenção do GitHub Actions
- O GitHub suspende automaticamente workflows agendados (`schedule: cron`) em repositórios que fiquem **60 dias sem novos commits**.
- Caso o repositório passe 2 meses sem alterações de código, o desenvolvedor ou administrador deve acessar **GitHub → Actions → Sincronizar Apple Calendar com Supabase** e clicar em **Enable workflow** (ou rodar manualmente via **Run workflow**).
