-- ============================================================
-- Central Inteligente — eventos, oportunidades, campanhas e tarefas
-- Documentação: docs/CENTRAL_INTELIGENTE.md
-- Idempotente: seguro para executar mais de uma vez.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1. commercial_events — eventos monitorados (feriados, estreias, esportes…)
-- ------------------------------------------------------------
create table if not exists public.commercial_events (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 200),
  category         text not null
                   check (category in (
                     'cinema_series','games','anime_manga','futebol','esportes',
                     'religioso','comercial','regional','cultura_pop','empresarial'
                   )),
  start_date       date not null,
  end_date         date,
  source           text not null default 'manual',
  source_url       text,
  date_confidence  text not null default 'alta'
                   check (date_confidence in ('alta','media','baixa')),
  last_verified_at timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- evita duplicação na mesma fonte (regra de deduplicação da documentação)
  constraint commercial_events_source_unique unique (user_id, source, title, start_date)
);

create index if not exists commercial_events_user_date_idx
  on public.commercial_events (user_id, start_date);

create trigger commercial_events_set_updated_at
  before update on public.commercial_events
  for each row execute function public.set_updated_at();

alter table public.commercial_events enable row level security;

drop policy if exists "owner full access" on public.commercial_events;
create policy "owner full access" on public.commercial_events
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 2. opportunities — recomendações da IA com pontuação 0–100
-- ------------------------------------------------------------
create table if not exists public.opportunities (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  event_id           uuid references public.commercial_events(id) on delete set null,
  description        text not null check (char_length(description) between 1 and 500),
  score              integer not null default 0 check (score between 0 and 100),
  -- { "procura": 85, "margem": 70, "producao": 90, "alcance": 80, "tempo": 75 }
  score_breakdown    jsonb not null default '{}'::jsonb,
  estimated_demand   text,
  suggested_products text[] not null default '{}'::text[],
  status             text not null default 'analise'
                     check (status in ('analise','aprovada','rejeitada','descartada')),
  notes              text,
  origin             text not null default 'ia' check (origin in ('ia','manual')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists opportunities_user_status_score_idx
  on public.opportunities (user_id, status, score desc);

create trigger opportunities_set_updated_at
  before update on public.opportunities
  for each row execute function public.set_updated_at();

alter table public.opportunities enable row level security;

drop policy if exists "owner full access" on public.opportunities;
create policy "owner full access" on public.opportunities
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 3. campaigns — campanhas comerciais
-- ------------------------------------------------------------
create table if not exists public.campaigns (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  name          text not null check (char_length(name) between 1 and 200),
  start_date    date not null,
  end_date      date not null,
  status        text not null default 'planejada'
                check (status in ('planejada','ativa','concluida','cancelada')),
  budget        numeric(10,2) not null default 0 check (budget >= 0),
  goals         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint campaigns_dates_order check (end_date >= start_date)
);

create index if not exists campaigns_user_status_dates_idx
  on public.campaigns (user_id, status, start_date);

create trigger campaigns_set_updated_at
  before update on public.campaigns
  for each row execute function public.set_updated_at();

alter table public.campaigns enable row level security;

drop policy if exists "owner full access" on public.campaigns;
create policy "owner full access" on public.campaigns
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 4. tasks — tarefas de campanhas e rotina
-- ------------------------------------------------------------
create table if not exists public.tasks (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  campaign_id     uuid references public.campaigns(id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 200),
  description     text,
  start_date      date,
  due_date        date,
  priority        text not null default 'media' check (priority in ('baixa','media','alta')),
  status          text not null default 'pendente'
                  check (status in ('pendente','em_andamento','concluida','cancelada')),
  category        text not null default 'rotina'
                  check (category in (
                    'pesquisa','planejamento','producao','cadastro','marketing',
                    'estoque','prazo','rotina'
                  )),
  recurrence      text not null default 'nenhuma'
                  check (recurrence in ('nenhuma','diaria','semanal','mensal')),
  responsible     text,
  origin          text not null default 'manual' check (origin in ('manual','ia')),
  estimated_hours numeric(6,1) check (estimated_hours is null or estimated_hours >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists tasks_user_status_due_idx
  on public.tasks (user_id, status, due_date);
create index if not exists tasks_user_campaign_idx
  on public.tasks (user_id, campaign_id);
create index if not exists tasks_user_recurrence_idx
  on public.tasks (user_id, recurrence);

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

alter table public.tasks enable row level security;

drop policy if exists "owner full access" on public.tasks;
create policy "owner full access" on public.tasks
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 5. task_dependencies — bloqueios entre tarefas
-- ------------------------------------------------------------
create table if not exists public.task_dependencies (
  task_id          uuid not null references public.tasks(id) on delete cascade,
  depends_on_task_id uuid not null references public.tasks(id) on delete cascade,
  primary key (task_id, depends_on_task_id),
  constraint task_dependencies_no_self check (task_id <> depends_on_task_id)
);

alter table public.task_dependencies enable row level security;

drop policy if exists "owner full access" on public.task_dependencies;
create policy "owner full access" on public.task_dependencies
  for all using (
    exists (
      select 1 from public.tasks t
      where t.id = task_dependencies.task_id and t.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_dependencies.task_id and t.user_id = auth.uid()
    )
  );

-- ------------------------------------------------------------
-- 6. trend_observations — tendências observadas
-- ------------------------------------------------------------
create table if not exists public.trend_observations (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject       text not null check (char_length(subject) between 1 and 200),
  source        text not null default 'manual',
  observed_at   timestamptz not null default now(),
  interest_level integer not null default 50 check (interest_level between 0 and 100),
  evidence      text,
  created_at    timestamptz not null default now()
);

create index if not exists trend_observations_user_observed_idx
  on public.trend_observations (user_id, observed_at desc);

alter table public.trend_observations enable row level security;

drop policy if exists "owner full access" on public.trend_observations;
create policy "owner full access" on public.trend_observations
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 7. automation_logs — histórico do que a IA fez
-- ------------------------------------------------------------
create table if not exists public.automation_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  action      text not null,
  executed_at timestamptz not null default now(),
  result      text,
  created_at  timestamptz not null default now()
);

create index if not exists automation_logs_user_executed_idx
  on public.automation_logs (user_id, executed_at desc);

alter table public.automation_logs enable row level security;

drop policy if exists "owner full access" on public.automation_logs;
create policy "owner full access" on public.automation_logs
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
