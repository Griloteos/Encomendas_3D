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

| Fonte | Uso | Tipo de acesso |
|---|---|---|
| Google Trends | Crescimento de pesquisas e interesse | API / scraping próprio |
| TMDB | Filmes, séries, estreias | API REST (chave própria) |
| RAWG | Lançamentos de videogames | API REST (chave própria) |
| CBF | Calendário do futebol brasileiro | Fonte oficial / RSS |
| FIFA | Competições internacionais | Fonte oficial / RSS |
| Governo Federal | Feriados e datas oficiais (INR) | API aberta |

**Regra:** usar API quando disponível; fontes oficiais ou RSS quando não houver API adequada.
Cada registro guardado leva `source`, `source_url`, `date_confidence` e `last_verified_at`
para rastreabilidade e revalidação.

### 2.3 Frequência de atualização

| Processo | Frequência |
|---|---|
| Novos lançamentos de cultura pop | Diariamente |
| Notícias e tendências | Diariamente |
| Calendários esportivos | Diariamente |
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

## 10. Próximo passo — backend de automação (Fase 2)

1. **`central-scan` (Edge Function + cron):** coleta diária/semanal das fontes da §2.2,
   deduplicação e gravação com `last_verified_at`.
2. **`central-analyze` (Edge Function + LLM):** recebe eventos novos + estado real da loja
   (pedidos, custos, estoque) e produz `opportunities` com score, breakdown e notas.
3. **`central-plan` (gerador de tarefas):** oportunidade aprovada → campanha + tarefas com
   dependências, retrocalculadas a partir do evento (§3.1).
4. **Reavaliação semanal:** recalcula score de campanhas ativas e sugere ajustes.
5. **Aprendizado:** compara `campaigns` × vendas (`orders` criadas no período) e grava
   `trend_observations`/`automation_logs` com o que funcionou.
6. **Segredos:** `TMDB_API_KEY`, `RAWG_API_KEY`, `OPENAI_API_KEY` (ou equivalente) no
   Supabase Secrets — nunca no bundle do navegador.

---

## 11. Roadmap de implementação

| Fase | Entrega | Status |
|---|---|---|
| 0 | Documentação (este documento) | ✅ Concluído |
| 1 | Migration do banco (7 entidades + RLS) | ✅ Concluído |
| 2 | Menu lateral + nova página principal (Início) | ✅ Concluído |
| 3 | Central Inteligente: 5 páginas + CRUD | ✅ Concluído |
| 4 | Seed de eventos padrão + checklist semanal recorrente | ✅ Concluído |
| 5 | Edge functions de coleta (fontes externas) | ⏳ Pendente |
| 6 | Análise de IA (score + justificativas) | ⏳ Pendente |
| 7 | Gerador automático de campanhas/tarefas | ⏳ Pendente |
| 8 | Aprendizado com resultados e relatório de campanhas | ⏳ Pendente |

### Como habilitar (importante)

As tabelas novas precisam da migration executada no Supabase Dashboard
(SQL Editor → colar `supabase/migrations/20261230000001_central_inteligente.sql` → Run),
**mesmo processo da migration de `reminders`** (ver `docs/BUG_LEMBRETES_RESOLUCAO.md`).
Até lá, as páginas da Central mostrarão o estado vazio com instrução.

---

## 12. Glossário

- **Campanha:** plano comercial vinculado a uma oportunidade, com período e tarefas.
- **Oportunidade:** sugestão da IA com pontuação 0–100 e justificativa.
- **Evento (CommercialEvent):** data monitorada (Natal, estreia, Brasileirão…).
- **Recorrência:** tarefa que se repete (diária/semanal/mensal) — rotina da empresa.
- **Autonomia:** nível de permissão da IA (automático / requer aprovação / proibido).
