# 🧠 Central Inteligente — Documentação Completa

> **Projeto:** Encomendas 3D / Axiom 3D — PWA de gestão para loja de impressão 3D
> **Versão do documento:** 1.0 (2026-12-30)
> **Status:** Base funcional implementada (ver §11 — Roadmap)

---

## 1. Visão geral

A **Central Inteligente** é uma seção do Encomendas 3D que transforma o sistema de gestão
simplese numa **plataforma de oportunidades comerciais assistidas por IA**.

Em resumo, o sistema:

1. **Monitora** lançamentos, eventos, feriados, tendências, esportes e cultura pop.
2. **Analisa oportunidades** com pontuação de 0 a 100 (procura, margem, produção, alcance, tempo).
3. **Planeja campanhas** automaticamente, calculando prazos e distribuindo tarefas.
4. **Gerencia tarefas** de produção, estoque, divulgação e vendas — incluindo a rotina recorrente.
5. **Aprende com resultados**, comparando vendas e campanhas para melhorar recomendações futuras.

### Princípios orientadores

- **Integração, não separação:** a Central usa os dados reais da Axiom 3D (estoque de PLA,
  encomendas, produtos, custos, capacidade de impressão, financeiro).
- **Automação com aprovação:** a IA age sozinha no que é seguro; o que afeta dinheiro,
  preço ou promessa ao cliente depende da sua autorização.
- **Robustez antes da beleza:** o motor de automação, o banco e o gerenciador de tarefas
  funcionam mesmo com APIs externas indisponíveis.
- **Nem toda tendência vira produto:** a IA só recomenda quando existe oportunidade real
  para impressão 3D.

---

## 2. Monitoramento automático de oportunidades

### 2.1 Categorias monitoradas

| Categoria | O que monitorar |
|---|---|
| Cinema e séries | Estreias, trailers, temporadas e anúncios |
| Games | Lançamentos, atualizações e eventos |
| Anime e mangá | Novas temporadas, filmes e convenções |
| Futebol | Brasileirão, estaduais, finais e Copas |
| Esportes | Grandes competições e eventos |
| Religioso | Datas litúrgicas, festas e celebrações |
| Comercial | Dia das Mães, Natal, Black Friday etc. |
| Regional | Eventos, feiras e datas de Palmas e Tocantins |
| Cultura pop | Tendências virais, memes e colecionáveis |
| Empresarial | Feiras, eventos e oportunidades de brindes |

### 2.2 Fontes de informação

| Fonte | Uso | Tipo de acesso | Status (2027-01-01) |
|---|---|---|---|
| Google Trends | Crescimento de pesquisas e interesse | API diária | ⚠️ fora do ar (404) — substituída por Wikipedia |
| Wikipedia Pageviews | Tendências do dia (artigos mais vistos pt-BR) | API aberta | ✅ implementada (sem chave, com fallback de até 3 dias) |
| TMDB | Filmes, séries, estreias | API REST (chave própria) | ✅ implementada (requer `TMDB_API_KEY`) |
| RAWG | Lançamentos de videogames | API REST (chave própria) | ✅ implementada (requer `RAWG_API_KEY`) |
| AniList | Estreias de anime com data | GraphQL aberta | ✅ implementada (sem chave) |
| ESPN (bra.1) | Jogos do Brasileirão/Série A | API pública não oficial | ✅ implementada (sem chave) — cobre parcialmente CBF/FIFA |
| CBF | Calendário do futebol brasileiro | Fonte oficial / RSS | ⏳ oficial ainda sem API estável (ESPN cobre os jogos) |
| FIFA | Competições internacionais | Fonte oficial / RSS | ⏳ sem API pública estável |
| Feriados nacionais (nager.at) | Datas oficiais BR (substitui INR) | API aberta | ✅ implementada (sem chave) |

**Regra:** usar API quando disponível; fontes oficiais ou RSS quando não houver API adequada.
Cada registro guardado leva `source`, `source_url`, `date_confidence` e `last_verified_at`
para rastreabilidade e revalidação.

### 2.3 Frequência de atualização

| Processo | Frequência |
|---|---|
| Novos lançamentos de cultura pop | Diariamente |
| Notícias e tendências (Wikipedia) | Diariamente |
| Calendários esportivos (ESPN) e animes (AniList) | Semanalmente |
| Feriados e datas comemorativas | Semanalmente |
| Análise de novas oportunidades | Diariamente |
| Reavaliação de campanhas | Semanalmente |
| Estoque e capacidade | Diariamente |
| Relatório comercial | Mensalmente |

**Regra de deduplicação:** atualizar **não** significa criar registros novos a cada pesquisa.
O serviço compara com o banco, identifica alterações e atualiza apenas o necessário
(índice único por evento + `last_verifiedAt`).

---

## 3. Gerenciador automático de tarefas

### 3.1 Geração a partir de oportunidades

Quando uma oportunidade é aprovada, o sistema gera uma **campanha** com tarefas
distribuídas automaticamente. Exemplo (Campanha de Natal, evento em 25/12):

| # | Data | Tarefa | Categoria |
|---|---|---|---|
| 1 | 04/10 | Pesquisa de produtos | Pesquisa |
| 2 | 11/10 | Seleção de produtos | Planejamento |
| 3 | 18/10 | Desenvolvimento (modelos e testes) | Produção |
| 4 | 25/10 | Precificação e fotografias | Cadastro |
| 5 | 04/11 | Divulgação | Marketing |
| 6 | 11/12 | Conferência de estoque | Estoque |
| 7 | 15/12 | Encerramento de encomendas | Prazo final |

O plano é recalculado a partir da **data do evento**, retrocalculando marcos com
intervalos proporcionais — se a data do evento mudar, as tarefas futuras são
recalculadas preservando as concluídas e sem duplicar.

> ✅ **Implementado** (2026-12-30) em `generateCampaignFromOpportunity()`
> (`src/lib/central.ts`): acionado automaticamente ao aprovar uma oportunidade na
> página Oportunidades. Com prazo curto, os intervalos são comprimidos
> proporcionalmente e nenhuma tarefa é agendada no passado; tarefas são encadeadas
> por dependência; dedup garante uma campanha por oportunidade; tudo é logado em
> `automation_logs`. *Pendência: recalcular datas quando o evento muda depois de
> gerado (ver §10.6).*

### 3.2 Campos obrigatórios de cada tarefa

- Nome e descrição
- Data de início e vencimento
- Prioridade (baixa / média / alta)
- Categoria (pesquisa, planejamento, produção, cadastro, marketing, estoque, prazo, rotina)
- Campanha relacionada (opcional — tarefas avulsas existem)
- Status: `pendente`, `em_andamento`, `concluída`, `cancelada`
- Responsável
- Dependências de outras tarefas (bloqueio: só inicia quando a dependência conclui)
- Tempo estimado
- Origem: `manual` ou `ia`

### 3.3 Regras essenciais

1. **Recálculo seguro:** ao mudar uma data, só tarefas *não iniciadas* são recalculadas.
2. **Sem duplicação:** chave lógica (campanha + título + data base) impede recriação.
3. **Histórico:** toda alteração da IA (datas, criações, descartes) vai para `automation_logs`.
4. **Capacidade real:** o planejador observa encomendas existentes (ex.: 50 chaveiros em
   produção) e não sobrecarrega a impressora.

---

## 4. Rotina recorrente da empresa

Além de campanhas sazonais, a IA cuida da **operação recorrente** (checklist semanal salvo
no banco, não em demonstração):

| Dia | Tarefas |
|---|---|
| Segunda | Conferir estoque de filamentos · Revisar pedidos pendentes · Planejar produção da semana |
| Terça | Pesquisar tendências · Desenvolver novos produtos |
| Quarta | Conferir produção · Fotografar produtos · Gravar conteúdo |
| Quinta | Publicar produtos · Responder orçamentos · Prospectar clientes |
| Sexta | Conferir produtos prontos · Atualizar estoque · Revisar pedidos atrasados |
| Sábado | Publicar conteúdo · Analisar resultados da semana |

- Cada item tem `recurrence = 'semanal'` e pode ser marcado como concluído.
- Botão **"Reiniciar semana"** volta os itens recorrentes para pendente (próxima semana).
- O sistema **observa os pedidos existentes** e não cria tarefas redundantes
  (ex.: não pede "conferir produção" de item já em produção).

---

## 5. Inteligência para escolher o que vale a pena vender

### 5.1 Pontuação 0–100

| Critério | Peso |
|---|---|
| Potencial de procura | 30% |
| Margem de lucro | 25% |
| Facilidade de produção | 15% |
| Alcance do público | 15% |
| Tempo disponível | 15% |

Exemplos ilustrativos de exibição (valores de demonstração, não pesquisa de mercado):

- Produtos para futebol — **88/100**
- Presentes de Dia das Mães — **92/100**
- Colecionáveis de cinema — **76/100**
- Decoração de Natal — **85/100**

### 5.2 Justificativas da IA

Além da nota, a recomendação pode conter observações como:

- *"Essa oportunidade parece interessante, mas a margem pode ser baixa."*
- *"Você já possui produtos semelhantes no catálogo."*
- *"A impressora está ocupada com encomendas."*
- *"O evento está muito próximo para desenvolver um produto novo."*
- *"É melhor testar uma pequena quantidade antes de investir."*

Essas observações são gravadas em `opportunities.notes` e exibidas no card da oportunidade.

---

## 6. Arquitetura técnica

### 6.1 Componentes

| Componente | Responsabilidade | Implementado |
|---|---|---|
| Banco de dados | Salvar eventos, campanhas, tarefas, oportunidades | ✅ Migration `central_inteligente` |
| Serviço de pesquisa | Consultar APIs, notícias e calendários | ⏳ Fase 2 (edge functions) |
| Agendador | Executar pesquisas periodicamente | ⏳ Fase 2 (cron do Supabase) |
| Serviço de IA | Interpretar informações e recomendar oportunidades | ⏳ Fase 2 (LLM + chaves) |
| Gerador de tarefas | Criar tarefas e dependências | ✅ Regras no cliente + schema pronto |
| Gerenciador de campanhas | Acompanhar produtos e resultados | ✅ CRUD completo |
| Serviço de notificações | Avisar sobre prazos e novas oportunidades | ✅ Push existente (extensível) |

### 6.2 Stack

- **Frontend:** React 19 + Vite + Tailwind CSS 4 (PWA), roteamento react-router
- **Backend:** Supabase (Postgres + RLS por usuário + Edge Functions + Cron)
- **IA:** modelo LLM via Edge Function (chave no servidor, nunca no navegador)
- **Notificações:** Web Push (service worker `src/sw.ts`) + e-mail/Telegram já existentes

### 6.3 Fluxo de dados

```
Fontes externas ──▶ Edge Function `central-scan` (cron diário/semanal)
                          │  deduplicação por source+source_url
                          ▼
                 commercial_events / trend_observations
                          ▼
                 Edge Function `central-analyze` (IA)
                          ▼
                 opportunities (score 0–100 + justificativa)
                          ▼  [aprovação do usuário]
                 campaigns ──▶ tasks + task_dependencies
                          ▼
                 Notificações (push) + automation_logs
```

---

## 7. Estrutura de dados

### 7.1 Entidades (migration `20261230000001_central_inteligente.sql`)

**commercial_events** — eventos monitorados
`id, user_id, title, category, start_date, end_date, source, source_url,
date_confidence (alta|media|baixa), last_verified_at, created_at, updated_at`

**opportunities** — recomendações da IA
`id, user_id, event_id → commercial_events, description, score (0–100),
score_breakdown jsonb, estimated_demand, suggested_products text[],
status (analise|aprovada|rejeitada|descartada), notes, origin (ia|manual), timestamps`

**campaigns** — campanhas comerciais
`id, user_id, opportunity_id → opportunities (opcional), name, start_date, end_date,
status (planejada|ativa|concluida|cancelada), budget, goals, timestamps`

**tasks** — tarefas
`id, user_id, campaign_id → campaigns (opcional), title, description, start_date, due_date,
priority (baixa|media|alta), status (pendente|em_andamento|concluida|cancelada),
category, recurrence (nenhuma|diaria|semanal|mensal), responsible,
origin (manual|ia), estimated_hours, timestamps`

**task_dependencies** — dependências entre tarefas
`(task_id, depends_on_task_id)` — PK composta

**trend_observations** — observações de tendências
`id, user_id, subject, source, observed_at, interest_level, evidence`

**automation_logs** — histórico do que a IA fez
`id, user_id, action, executed_at, result`

Todas com **RLS de dono** (`auth.uid() = user_id`), índices de consulta e trigger de
`updated_at` — mesmas convenções de `orders` e `reminders`.

### 7.2 Integração com dados reais da Axiom 3D

A análise da IA considera:

- **Estoque de PLA** → filamento disponível (campo `filament_grams_total` dos pedidos + futuro estoque)
- **Pedidos/encomendas** → capacidade ocupada (tabela `orders`, status ≠ `entregue`)
- **Produtos e custos** → margem real (`cost_price` vs `sale_price`, motor do orçamento)
- **Capacidade de impressão** → horas/máquina, considerando prazos em `delivery_date`
- **Financeiro** → faturamento do `ReportPage`

---

## 8. Regras de autonomia da IA

### 8.1 Automático (sem aprovação)
- Pesquisar novos eventos
- Atualizar informações de fontes confiáveis
- Identificar oportunidades
- Criar tarefas recorrentes
- Avisar sobre prazos
- Recalcular tarefas ainda não iniciadas

### 8.2 Requer aprovação (o usuário autoriza)
- Iniciar uma campanha comercial
- Aprovar novos produtos para produção em quantidade
- Alterar preços
- Comprar materiais
- Reservar orçamento para campanhas

### 8.3 Não deve executar (proibido sem autorização específica)
- Publicar anúncios em nome da empresa
- Fazer pagamentos
- Confirmar encomendas ou prazos com clientes
- Excluir campanhas e tarefas concluídas

**Implementação:** o status `analise → aprovada/rejeitada` das oportunidades e
`planejada → ativa` das campanhas materializa o nível "requer aprovação" na UI.
Ações proibidas simplesmente **não têm botão** na interface (fase de execução da IA
também as bloqueia por prompt e por escopo de permissões da função).

---

## 9. Interface — Central Inteligente (5 páginas)

| Página | Rota | Conteúdo |
|---|---|---|
| Visão geral | `/central` | Oportunidades encontradas, tarefas de hoje, campanhas ativas |
| Calendário | `/central/calendario` | Datas comemorativas, lançamentos e eventos por categoria/mês |
| Oportunidades | `/central/oportunidades` | Recomendações com pontuação, justificativa e aprovação |
| Tarefas | `/central/tarefas` | Quadro de tarefas, prazos, prioridades e recorrências |
| Campanhas | `/central/campanhas` | Produtos, produção, marketing e resultados |

Acesso por **menu lateral** (desktop) ou **gaveta** (mobile), junto com as demais
ferramentas: Início, Encomendas, Lembretes, Orçamento, Relatório, Notificações.

---

## 10. Backend de automação (Fases 5 a 8) — implementado

### 10.1 `central-scan` (Edge Function — coleta) ✅

- **Fontes:** feriados BR (`nager.at`, sem chave), TMDB (filmes/séries), RAWG (games),
  Wikipedia Pageviews (tendências), AniList (animes) e ESPN (Brasileirão) — todas
  com falha graciosa. Google Trends segue implementado mas fora do ar (404).
- **Frequência (§2.3):** feriados semanalmente; demais fontes diariamente — controlada
  pela última execução registrada em `automation_logs` (`scan:<fonte>`).
- **Deduplicação:** índice único `(user_id, source, title, start_date)` + comparação com
  eventos de qualquer fonte (não duplica o seed de datas). Reexecução atualiza
  `last_verified_at`.
- **Robustez:** fonte sem chave ou fora do ar é registrada como `skipped`/`error` sem
  derrubar as demais.

### 10.2 `central-analyze` (Edge Function — IA) ✅

- **Modo determinístico (padrão):** aplica os pesos da §5.1 sobre dados reais — tendências
  recentes (procura), perfil da categoria (margem/alcance), encomendas e tarefas de
  produção em aberto (capacidade) e dias até o evento (tempo). Gera justificativas da §5.2.
- **Modo LLM (opcional):** se `LLM_API_KEY` estiver definida, envia o contexto para o
  modelo pedindo o mesmo JSON de score; em falha volta ao modo determinístico.
- **Regras:** máximo de 5 oportunidades novas por execução, dedup por evento, histórico
  em `automation_logs` (`central_analyze`).

### 10.3 Autenticação das duas funções

| Modo | Credencial | Escopo |
|---|---|---|
| Usuário | JWT do usuário logado (gatilho do app) | só os dados dele |
| Cron | `Authorization: Bearer <CRON_SECRET>` | todos os usuários |

Sem credencial → `401`. `verify_jwt` fica desligado porque a função valida por conta própria
(mesmo padrão da `daily-alerts`).

### 10.4 Gatilho de execução

O app dispara **scan + analyze automaticamente** na abertura da Visão Geral da Central
(no máximo 1x por dia) e oferece os botões **"🔄 Verificar agora"** e **"🧠 Analisar agora"**.
Para execução programada em servidor (cron do Supabase Dashboard), basta agendar a função
e definir `CRON_SECRET`.

### 10.5 Segredos (Supabase Dashboard → Edge Functions → Secrets)

| Segredo | Necessário? | O que habilita |
|---|---|---|
| `TMDB_API_KEY` | opcional | estreias de filmes/séries |
| `RAWG_API_KEY` | opcional | lançamentos de games |
| `LLM_API_KEY` (+ `LLM_BASE_URL`, `LLM_MODEL`) | opcional | score via IA em vez da heurística |
| `CRON_SECRET` | opcional | execução programada fora do app |

**Exemplo com Gemini** (testado em 2026-12-31, funcionando):

| Segredo | Valor |
|---|---|
| `LLM_API_KEY` | chave da Google AI Studio (`AIza...`) |
| `LLM_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai` |
| `LLM_MODEL` | `gemini-4-hydrogen` (modelos `gemini-2.5-*` foram descontinuados para novas chaves) |

A função testa com `GET/POST central-analyze?test=llm` (botão "🧪 LLM" na página
Oportunidades): chama a LLM com 1 evento real, **sem gravar análises**, e registra
`teste_llm`/`teste_llm_erro` em `automation_logs`. Timeout de 20s — se a LLM demorar,
o score cai na heurística automaticamente.

Sem nenhum segredo, feriados e tendências já funcionam.

### 10.6 Aprendizado com resultados (Fase 8) ✅

Implementado no app (`getCampaignResults()` + `learnFromCampaigns()` em
`src/lib/central.ts`; botão **"📈 Atualizar aprendizado"** na página Campanhas):

- **Relatório:** para cada campanha, soma os `orders` criados dentro da janela
  [início, fim] → pedidos, faturamento, lucro, ticket, ROI (lucro/orçamento) e
  indicador "em andamento" vs "janela encerrada". Totais aparecem no cartão
  "📊 Resultados & Aprendizado".
- **Aprendizado (o loop do §5.1):** cada resultado vira uma `trend_observations`
  com `source = 'aprendizado'` — interesse 0–100 (sem vendas → 35; vendas sem
  lucro → 50; lucro positivo → 60 + R$1 a cada R$50 de lucro, teto 95) e
  `evidence` com o resumo. É esse sinal que passa a alimentar o critério de
  **procura** do score em eventos futuros parecidos: o que vendeu bem sobe, o que
  não vendeu desce. Idempotente — atualiza a observação anterior da campanha.
- **Histórico:** toda avaliação grava `automation_logs` (`aprendizado`).

### 10.7 Recálculo e reavaliação (roadmap — implementado)

1. **Recálculo de campanhas geradas ✅:** ao editar a data de um evento no
   Calendário (botão ✏️), `recalculateCampaignsForEvent()` atualiza a janela da
   campanha e **reagenda apenas as tarefas `pendente`** do plano (§3.3.1) —
   `em_andamento`/`concluída` nunca são tocadas, e tarefas avulsas (origem
   `manual`) são preservadas. Usa a mesma compressão proporcional da geração
   (§3.1) e grava `campanha_recalculada` em `automation_logs`.
2. **Reavaliação semanal ✅:** `reevaluateActiveCampaigns()` cruza tarefas,
   janela da campanha e pedidos reais para sugerir: tarefas atrasadas, ritmo
   baixo, plano concluído sem vendas, encerramento iminente sem vendas ou
   "saudável — manter". Roda **automaticamente na Visão Geral** (no máximo 1x
   por semana) e tem botão **"🔄 Reavaliar"** em Campanhas; toda avaliação grava
   `reevaluate` em `automation_logs`. Falha graciosa: erro não bloqueia a página.
3. **CBF/FIFA:** adicionar quando houver RSS/API estável (sem fonte pública
   oficial até o momento) — **a ESPN (`bra.1`) já cobre os jogos do Brasileirão**
   via fonte `espn` implementada em2027-01.

### 10.8 Testes E2E (skill webapp-testing)

| Script | Comando | Cobre |
|---|---|---|
| `tests/create_test_user.py` | chamado pelas suítes | cria o usuário de teste via Admin API (`SUPABASE_SERVICE_KEY` no `.env`, nunca passa pela IA) |
| `tests/smoke_central.py` | `npm run test:smoke` | login + as 5 páginas da Central + erros de console/HTTP + screenshots |
| `tests/e2e_central.py` | `npm run test:e2e` | aprovar oportunidade → campanha + 7 tarefas → editar data do evento → banner de recálculo → tarefas reagendadas → reavaliação (idempotente — reseta os dados sozinho) |

Requisitos: `npm run dev` (porta 5173), `pip install playwright` +
`playwright install chromium` e `SUPABASE_SERVICE_KEY=sb_secret_...` no `.env`
(Dashboard → Settings → API).

### 10.9 Cron diário de servidor (pg_cron + pg_net)

O scan/analyze já rodavam1x/dia **quando o usuário abria** a Visão Geral; agora
também rodam **sem abrir o app**, às4h da manhã (horário de Brasília):

| Job | Horário (UTC) | Função |
|---|---|---|
| `central-scan-daily` | `0 7 * * *` (04:00 BRT) | coleta feriados/TMDB/games/tendências/animes/futebol para **todos** os usuários |
| `central-analyze-daily` | `5 7 * * *` (04:05 BRT) | gera oportunidades (com Gemini, se configurada) |

- Autenticação: `Authorization: Bearer <CRON_SECRET>` — as funções já
  suportam o modo cron (varrem todos os usuários).
- O valor do `CRON_SECRET` mora em `public.app_secrets` (RLS negado para
  clientes da API; só o owner/Postgres lê) e **deve ser igual** ao secret
  `CRON_SECRET` da edge function (Dashboard → Edge Functions → Secrets).
- Diagnóstico: `select * from cron.job;` e
  `select id, status_code, content from net._http_response order by id desc limit 5;`
- ⚠️ Não usar `vault.decrypted_secrets` para o header: nesta versão do Vault
  o valor é persistido com quebra de linha, e o libcurl recusa headers com `\n`.

---

## 11. Roadmap de implementação

| Fase | Entrega | Status |
|---|---|---|
| 0 | Documentação (este documento) | ✅ Concluído |
| 1 | Migration do banco (7 entidades + RLS) | ✅ Concluído |
| 2 | Menu lateral + nova página principal (Início) | ✅ Concluído |
| 3 | Central Inteligente: 5 páginas + CRUD | ✅ Concluído |
| 4 | Seed de eventos padrão + checklist semanal recorrente | ✅ Concluído |
| 5 | Edge functions de coleta (fontes externas) | ✅ Concluído (`central-scan`) |
| 6 | Análise de IA (score + justificativas) | ✅ Concluído (`central-analyze` — heurística + LLM opcional) |
| 7 | Gerador automático de campanhas/tarefas | ✅ Concluído (`central-plan` → `generateCampaignFromOpportunity()` no app) |
| 8 | Aprendizado com resultados e relatório de campanhas | ✅ Concluído (`getCampaignResults()` + `learnFromCampaigns()` no app) |
| 9 | Recálculo de campanhas + reavaliação semanal + testes E2E | ✅ Concluído (`recalculateCampaignsForEvent()` + `reevaluateActiveCampaigns()` + Playwright) |

### Banco de dados (já aplicado)

As migrations de `reminders` e `central_inteligente` **já foram aplicadas no banco de
produção** (2026-12-30, via Supabase MCP) — 10 tabelas com RLS de dono ativo e policies
otimizadas com `(select auth.uid())`. Os arquivos em `supabase/migrations/` ficam no
repositório como histórico (idempotentes: `if not exists`).

---

## 12. Glossário

- **Campanha:** plano comercial vinculado a uma oportunidade, com período e tarefas.
- **Oportunidade:** sugestão da IA com pontuação 0–100 e justificativa.
- **Evento (CommercialEvent):** data monitorada (Natal, estreia, Brasileirão…).
- **Recorrência:** tarefa que se repete (diária/semanal/mensal) — rotina da empresa.
- **Autonomia:** nível de permissão da IA (automático / requer aprovação / proibido).
