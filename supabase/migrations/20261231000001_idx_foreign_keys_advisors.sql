-- Índices para chaves estrangeiras apontados pelo advisor de performance do
-- Supabase (lint 0001_unindexed_foreign_keys), aplicado em produção em 2026-12-31.
-- Sem índice, buscas como campaigns.opportunity_id e tasks.campaign_id fazem
-- seq scan nas tabelas — problemático com o crescimento das campanhas da Central.

create index if not exists campaigns_opportunity_id_idx
  on public.campaigns (opportunity_id);

create index if not exists opportunities_event_id_idx
  on public.opportunities (event_id);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id);

create index if not exists reminders_order_id_idx
  on public.reminders (order_id);

create index if not exists task_dependencies_depends_on_task_id_idx
  on public.task_dependencies (depends_on_task_id);

create index if not exists tasks_campaign_id_idx
  on public.tasks (campaign_id);
