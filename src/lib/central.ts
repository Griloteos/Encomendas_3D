// Central Inteligente — tipos e API (Supabase)
// Documentação: docs/CENTRAL_INTELIGENTE.md

import { supabase } from './supabase'

// ------------------------------------------------------------
// Tipos
// ------------------------------------------------------------

export type EventCategory =
  | 'cinema_series'
  | 'games'
  | 'anime_manga'
  | 'futebol'
  | 'esportes'
  | 'religioso'
  | 'comercial'
  | 'regional'
  | 'cultura_pop'
  | 'empresarial'

export interface CommercialEvent {
  id: string
  user_id: string
  title: string
  category: EventCategory
  start_date: string
  end_date?: string | null
  source: string
  source_url?: string | null
  date_confidence: 'alta' | 'media' | 'baixa'
  last_verified_at: string
  created_at: string
  updated_at: string
}

export type OpportunityStatus = 'analise' | 'aprovada' | 'rejeitada' | 'descartada'

export interface Opportunity {
  id: string
  user_id: string
  event_id?: string | null
  description: string
  score: number
  score_breakdown: Record<string, number>
  estimated_demand?: string | null
  suggested_products: string[]
  status: OpportunityStatus
  notes?: string | null
  origin: 'ia' | 'manual'
  created_at: string
  updated_at: string
}

export type CampaignStatus = 'planejada' | 'ativa' | 'concluida' | 'cancelada'

export interface Campaign {
  id: string
  user_id: string
  opportunity_id?: string | null
  name: string
  start_date: string
  end_date: string
  status: CampaignStatus
  budget: number
  goals?: string | null
  created_at: string
  updated_at: string
}

export type TaskStatus = 'pendente' | 'em_andamento' | 'concluida' | 'cancelada'
export type TaskPriority = 'baixa' | 'media' | 'alta'
export type TaskCategory =
  | 'pesquisa'
  | 'planejamento'
  | 'producao'
  | 'cadastro'
  | 'marketing'
  | 'estoque'
  | 'prazo'
  | 'rotina'
export type TaskRecurrence = 'nenhuma' | 'diaria' | 'semanal' | 'mensal'

export interface Task {
  id: string
  user_id: string
  campaign_id?: string | null
  title: string
  description?: string | null
  start_date?: string | null
  due_date?: string | null
  priority: TaskPriority
  status: TaskStatus
  category: TaskCategory
  recurrence: TaskRecurrence
  responsible?: string | null
  origin: 'manual' | 'ia'
  estimated_hours?: number | null
  created_at: string
  updated_at: string
}

export interface AutomationLog {
  id: string
  user_id: string
  action: string
  executed_at: string
  result?: string | null
  created_at: string
}

// ------------------------------------------------------------
// Eventos
// ------------------------------------------------------------

export async function getEvents(): Promise<CommercialEvent[]> {
  const { data, error } = await supabase
    .from('commercial_events')
    .select('*')
    .order('start_date', { ascending: true })

  if (error) throw error
  return data as CommercialEvent[]
}

export async function createEvent(event: Partial<CommercialEvent>): Promise<CommercialEvent> {
  const { data, error } = await supabase.from('commercial_events').insert(event).select().single()
  if (error) throw error
  return data as CommercialEvent
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from('commercial_events').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------
// Oportunidades
// ------------------------------------------------------------

export async function getOpportunities(): Promise<Opportunity[]> {
  const { data, error } = await supabase
    .from('opportunities')
    .select('*')
    .order('score', { ascending: false })

  if (error) throw error
  return data as Opportunity[]
}

export async function createOpportunity(opp: Partial<Opportunity>): Promise<Opportunity> {
  const { data, error } = await supabase.from('opportunities').insert(opp).select().single()
  if (error) throw error
  return data as Opportunity
}

export async function updateOpportunity(
  id: string,
  updates: Partial<Opportunity>
): Promise<Opportunity> {
  const { data, error } = await supabase
    .from('opportunities')
    .update(updates)
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data as Opportunity
}

export async function deleteOpportunity(id: string): Promise<void> {
  const { error } = await supabase.from('opportunities').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------
// Campanhas
// ------------------------------------------------------------

export async function getCampaigns(): Promise<Campaign[]> {
  const { data, error } = await supabase
    .from('campaigns')
    .select('*')
    .order('start_date', { ascending: true })

  if (error) throw error
  return data as Campaign[]
}

export async function createCampaign(campaign: Partial<Campaign>): Promise<Campaign> {
  const { data, error } = await supabase.from('campaigns').insert(campaign).select().single()
  if (error) throw error
  return data as Campaign
}

export async function updateCampaign(
  id: string,
  updates: Partial<Campaign>
): Promise<Campaign> {
  const { data, error } = await supabase
    .from('campaigns')
    .update(updates)
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data as Campaign
}

export async function deleteCampaign(id: string): Promise<void> {
  const { error } = await supabase.from('campaigns').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------
// Tarefas
// ------------------------------------------------------------

export async function getTasks(): Promise<Task[]> {
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .order('due_date', { ascending: true, nullsFirst: false })

  if (error) throw error
  return data as Task[]
}

export async function createTask(task: Partial<Task>): Promise<Task> {
  const { data, error } = await supabase.from('tasks').insert(task).select().single()
  if (error) throw error
  return data as Task
}

export async function updateTask(id: string, updates: Partial<Task>): Promise<Task> {
  const { data, error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data as Task
}

export async function deleteTask(id: string): Promise<void> {
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  if (error) throw error
}

/** Reinicia as tarefas recorrentes (próxima semana) — apenas não concluídas viram pendente
 *  e as concluídas voltam a pendente para o novo ciclo. */
export async function resetRecurringTasks(): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .update({ status: 'pendente' })
    .eq('recurrence', 'semanal')
    .in('status', ['pendente', 'em_andamento', 'concluida'])
  if (error) throw error
}

/** Cria uma dependência: `taskId` só inicia quando `dependsOnTaskId` conclui (§3.2). */
export async function addTaskDependency(
  taskId: string,
  dependsOnTaskId: string
): Promise<void> {
  const { error } = await supabase
    .from('task_dependencies')
    .insert({ task_id: taskId, depends_on_task_id: dependsOnTaskId })
  if (error) throw error
}

// ------------------------------------------------------------
// Fase 7 — Gerador automático de campanhas a partir de oportunidades (§3.1)
// ------------------------------------------------------------

/**
 * Plano-padrão retrocalculado a partir da data do evento (exemplo do §3.1:
 * evento em 25/12 → pesquisa em 04/10, ..., encerramento em 15/12).
 * `offsetDays` = dias antes do evento; quando o prazo é curto, os intervalos
 * são comprimidos proporcionalmente.
 */
const PLAN_TEMPLATE: Array<{
  title: string
  description: string
  category: TaskCategory
  priority: TaskPriority
  offsetDays: number
  hours: number
}> = [
  {
    title: 'Pesquisa de produtos',
    description: 'Pesquisar produtos temáticos com potencial para o evento',
    category: 'pesquisa',
    priority: 'media',
    offsetDays: 82,
    hours: 1
  },
  {
    title: 'Seleção de produtos',
    description: 'Escolher os modelos a produzir e definir variedades',
    category: 'planejamento',
    priority: 'media',
    offsetDays: 75,
    hours: 1
  },
  {
    title: 'Desenvolvimento (modelos e testes)',
    description: 'Modelar e imprimir testes, validar qualidade e tempo de máquina',
    category: 'producao',
    priority: 'alta',
    offsetDays: 68,
    hours: 4
  },
  {
    title: 'Precificação e fotografias',
    description: 'Definir preços, fotografar e preparar os anúncios',
    category: 'cadastro',
    priority: 'media',
    offsetDays: 61,
    hours: 2
  },
  {
    title: 'Divulgação',
    description: 'Publicar produtos e divulgar nas redes sociais',
    category: 'marketing',
    priority: 'alta',
    offsetDays: 51,
    hours: 2
  },
  {
    title: 'Conferência de estoque',
    description: 'Conferir filamentos e insumos necessários para a produção',
    category: 'estoque',
    priority: 'alta',
    offsetDays: 14,
    hours: 1
  },
  {
    title: 'Encerramento de encomendas',
    description: 'Fechar prazos de encomendas para garantir entrega antes do evento',
    category: 'prazo',
    priority: 'alta',
    offsetDays: 10,
    hours: 0.5
  }
]

export interface GeneratedPlan {
  campaign: Campaign
  tasks: Task[]
  /** true se já existia campanha para esta oportunidade (dedup — sem duplicação) */
  reused: boolean
}

function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().split('T')[0]
}

function daysBetweenISO(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
  )
}

/**
 * Gera a campanha + as 7 tarefas do plano (§3.1) para uma oportunidade aprovada.
 * - Dedup: se já existe campanha vinculada à oportunidade, retorna a existente.
 * - Com prazo curto, comprime os intervalos proporcionalmente e nunca agenda no passado.
 * - Tarefas encadeadas por dependência (só inicia quando a anterior conclui).
 * - Toda geração fica em automation_logs (§3.3 — histórico da IA).
 */
export async function generateCampaignFromOpportunity(
  opp: Opportunity
): Promise<GeneratedPlan> {
  // 1. Dedup — lógica: campanha + oportunidade
  const { data: existing } = await supabase
    .from('campaigns')
    .select('*')
    .eq('opportunity_id', opp.id)
    .limit(1)
  if (existing && existing.length > 0) {
    return { campaign: existing[0] as Campaign, tasks: [], reused: true }
  }

  // 2. Data âncora: evento vinculado (ou horizonte padrão de 3 semanas)
  const today = new Date().toISOString().split('T')[0]
  let anchor = ''
  let eventName = ''
  if (opp.event_id) {
    const { data: ev } = await supabase
      .from('commercial_events')
      .select('title, start_date')
      .eq('id', opp.event_id)
      .single()
    if (ev) {
      anchor = ev.start_date
      eventName = ev.title
    }
  }
  if (!anchor) {
    anchor = addDaysISO(today, 21)
  }

  // 3. Compressão proporcional do plano quando o prazo é curto (§3.1)
  const daysToEvent = Math.max(daysBetweenISO(today, anchor), 1)
  const scale = Math.min(1, daysToEvent / PLAN_TEMPLATE[0].offsetDays)
  const dueDates = PLAN_TEMPLATE.map((tpl) => {
    const offset = Math.max(1, Math.round(tpl.offsetDays * scale))
    const due = addDaysISO(anchor, -offset)
    return due < today ? today : due
  })

  // 4. Campanha
  const campaignStart = today < anchor ? today : anchor
  const campaign = await createCampaign({
    opportunity_id: opp.id,
    name: `Campanha ${eventName || opp.description.slice(0, 60)}`,
    start_date: campaignStart,
    end_date: anchor,
    status: 'planejada',
    budget: 0,
    goals: `${opp.estimated_demand || `score ${opp.score}/100`} — aprovada em ${new Date().toLocaleDateString('pt-BR')}`
  })

  // 5. Tarefas encadeadas por dependência
  const tasks: Task[] = []
  let previous: Task | null = null
  for (let i = 0; i < PLAN_TEMPLATE.length; i++) {
    const tpl = PLAN_TEMPLATE[i]
    const task = await createTask({
      campaign_id: campaign.id,
      title: tpl.title,
      description: eventName
        ? `${tpl.description} — evento ${eventName} em ${anchor}`
        : `${tpl.description} — campanha até ${anchor}`,
      start_date: dueDates[i],
      due_date: dueDates[i],
      priority: tpl.priority,
      category: tpl.category,
      recurrence: 'nenhuma',
      responsible: 'Você',
      origin: 'ia',
      estimated_hours: tpl.hours
    })
    if (previous) await addTaskDependency(task.id, previous.id)
    previous = task
    tasks.push(task)
  }

  await logAutomation(
    'campanha_gerada',
    `${campaign.name} — ${tasks.length} tarefas (âncora ${anchor})`
  )

  return { campaign, tasks, reused: false }
}

// ------------------------------------------------------------
// Fase 8 — Aprendizado com resultados e relatório de campanhas
// ------------------------------------------------------------

export interface CampaignResult {
  campaign: Campaign
  /** pedidos criados dentro da janela da campanha */
  orders: number
  revenue: number
  cost: number
  profit: number
  ticket: number
  /** lucro / orçamento — null quando sem orçamento definido */
  roi: number | null
  /** score da oportunidade, extraído de goals ("score 85/100") */
  score: number | null
  /** true enquanto a janela ainda não terminou */
  ongoing: boolean
}

function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** Extraído de goals ("score 85/100") — criado uma vez, não por iteração (js-hoist-regexp). */
const SCORE_RE = /score\s+(\d{1,3})\s*\/\s*100/i

/**
 * Relatório por campanha: soma os `orders` criados dentro da janela
 * [start_date, end_date] — §10.6/Fase 8 (campanha × vendas reais).
 */
export async function getCampaignResults(): Promise<CampaignResult[]> {
  const [campaigns, orders] = await Promise.all([
    getCampaigns(),
    supabase.from('orders').select('cost_price, sale_price, created_at')
  ])
  if (orders.error) throw orders.error

  const rows = (orders.data ?? []) as Array<{
    cost_price: number | null
    sale_price: number | null
    created_at: string
  }>
  const today = new Date().toISOString().split('T')[0]

  return campaigns.map((c) => {
    const inWindow = rows.filter((o) => {
      const d = o.created_at.slice(0, 10)
      return d >= c.start_date && d <= c.end_date
    })
    const revenue = inWindow.reduce((s, o) => s + (Number(o.sale_price) || 0), 0)
    const cost = inWindow.reduce((s, o) => s + (Number(o.cost_price) || 0), 0)
    const profit = revenue - cost
    const budget = Number(c.budget) || 0
    const scoreMatch = SCORE_RE.exec(c.goals ?? '')

    return {
      campaign: c,
      orders: inWindow.length,
      revenue,
      cost,
      profit,
      ticket: inWindow.length ? revenue / inWindow.length : 0,
      roi: budget > 0 ? profit / budget : null,
      score: scoreMatch ? Number(scoreMatch[1]) : null,
      ongoing: today <= c.end_date
    }
  })
}

export interface LearningOutcome {
  campaignId: string
  name: string
  summary: string
  /** nível de interesse 0–100 gravado em trend_observations */
  interest: number
}

/**
 * Aprendizado (Fase 8): compara cada campanha com as vendas reais do período e
 * grava o resultado em `automation_logs` (histórico) + `trend_observations`
 * (sinal de procura que alimenta o score de oportunidades futuras — o loop de
 * aprendizado do §5.1). Idempotente: atualiza a observação anterior da campanha.
 */
export async function learnFromCampaigns(
  results: CampaignResult[]
): Promise<LearningOutcome[]> {
  const { data: auth } = await supabase.auth.getUser()
  const userId = auth.user?.id
  if (!userId) throw new Error('Sessão expirada — faça login novamente')

  const outcomes: LearningOutcome[] = []

  for (const r of results) {
    const summary = `${r.orders} pedido(s), faturamento ${brl(r.revenue)}, lucro ${brl(r.profit)}`
    const profit = r.profit

    // Interesse 0–100: sem vendas → 35 (fraco); vendas sem lucro → 50 (neutro);
    // lucro positivo → 60 + R$1 por R$50 de lucro, teto 95.
    const interest =
      r.orders === 0 ? 35 : profit <= 0 ? 50 : Math.min(95, 60 + Math.round(profit / 50))

    const subject = r.campaign.name.replace(/^Campanha\s+/i, '').trim()
    const evidence = `Aprendizado: ${summary}`

    // Dedup por (tema, fonte 'aprendizado') — atualiza se já existir
    const { data: existing } = await supabase
      .from('trend_observations')
      .select('id')
      .eq('subject', subject)
      .eq('source', 'aprendizado')
      .limit(1)

    if (existing && existing.length > 0) {
      const { error } = await supabase
        .from('trend_observations')
        .update({ interest_level: interest, evidence })
        .eq('id', existing[0].id)
      if (error) throw error
    } else {
      const { error } = await supabase.from('trend_observations').insert({
        user_id: userId,
        subject,
        source: 'aprendizado',
        interest_level: interest,
        evidence
      })
      if (error) throw error
    }

    await logAutomation('aprendizado', `${r.campaign.name}: ${summary}`)
    outcomes.push({
      campaignId: r.campaign.id,
      name: r.campaign.name,
      summary,
      interest
    })
  }

  return outcomes
}

// ------------------------------------------------------------
// Roadmap §10.7 — recálculo de campanhas e reavaliação semanal
// ------------------------------------------------------------

/** Atualiza um evento comercial (ex.: corrigir data de um feriado). */
export async function updateEvent(
  id: string,
  updates: Partial<CommercialEvent>
): Promise<CommercialEvent> {
  const { data, error } = await supabase
    .from('commercial_events')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data as CommercialEvent
}

export interface RecalcOutcome {
  campaigns: number
  tasks: number
  anchor: string
  detail: string
}

/**
 * Recalcula as campanhas vinculadas a um evento cuja data mudou (§3.3.1):
 * só tarefas **pendentes** (não iniciadas) do plano são reagendadas —
 * `em_andamento`/`concluída` nunca são tocadas. Tudo vai para automation_logs.
 */
export async function recalculateCampaignsForEvent(
  eventId: string
): Promise<RecalcOutcome | null> {
  const [{ data: ev }, { data: opps }] = await Promise.all([
    supabase.from('commercial_events').select('title, start_date').eq('id', eventId).single(),
    supabase.from('opportunities').select('id').eq('event_id', eventId)
  ])
  if (!ev || !opps || opps.length === 0) return null

  const { data: campaigns } = await supabase
    .from('campaigns')
    .select('*')
    .in('opportunity_id', opps.map((o) => o.id))
    .in('status', ['planejada', 'ativa'])
  if (!campaigns || campaigns.length === 0) return null

  const today = new Date().toISOString().split('T')[0]
  const anchor = ev.start_date
  let tasksUpdated = 0

  for (const campaign of campaigns) {
    // Janela da campanha termina no novo âncora
    await updateCampaign(campaign.id, {
      end_date: anchor,
      start_date: campaign.start_date < anchor ? campaign.start_date : anchor
    })

    const { data: tasks } = await supabase
      .from('tasks')
      .select('*')
      .eq('campaign_id', campaign.id)
      .eq('status', 'pendente')
      .eq('origin', 'ia')
    if (!tasks || tasks.length === 0) continue

    // Mesma compressão proporcional da geração original (§3.1)
    const daysToEvent = Math.max(daysBetweenISO(today, anchor), 1)
    const scale = Math.min(1, daysToEvent / PLAN_TEMPLATE[0].offsetDays)

    for (const task of tasks) {
      const tpl = PLAN_TEMPLATE.find((t) => t.title === task.title)
      if (!tpl) continue // tarefa avulsa criada pelo usuário — não mexe
      const offset = Math.max(1, Math.round(tpl.offsetDays * scale))
      const due = addDaysISO(anchor, -offset)
      const newDue = due < today ? today : due
      if (newDue !== task.due_date || newDue !== task.start_date) {
        await updateTask(task.id, { due_date: newDue, start_date: newDue })
        tasksUpdated++
      }
    }
  }

  const detail = `${campaigns.length} campanha(s), ${tasksUpdated} tarefa(s) reagendada(s) — "${ev.title}" agora em ${anchor}`
  await logAutomation('campanha_recalculada', detail)
  return { campaigns: campaigns.length, tasks: tasksUpdated, anchor, detail }
}

export interface CampaignSuggestion {
  campaignId: string
  name: string
  suggestions: string[]
}

/**
 * Reavaliação semanal das campanhas ativas/planejadas (§10.7.2): detecta
 * atrasos, ritmo insuficiente e falta de vendas — e devolve sugestões.
 */
export async function reevaluateActiveCampaigns(): Promise<CampaignSuggestion[]> {
  const [campaigns, tasks, ordersRes] = await Promise.all([
    getCampaigns(),
    getTasks(),
    supabase.from('orders').select('created_at, sale_price')
  ])
  const orders = ordersRes.data ?? []
  const today = new Date().toISOString().split('T')[0]
  const results: CampaignSuggestion[] = []

  for (const c of campaigns) {
    if (c.status !== 'ativa' && c.status !== 'planejada') continue

    const mine = tasks.filter((t) => t.campaign_id === c.id && t.status !== 'cancelada')
    const overdue = mine.filter(
      (t) => (t.status === 'pendente' || t.status === 'em_andamento') && (t.due_date ?? '') < today
    )
    const done = mine.filter((t) => t.status === 'concluida').length
    const daysLeft = daysBetweenISO(today, c.end_date)
    const windowOrders = orders.filter(
      (o) => o.created_at.slice(0, 10) >= c.start_date && o.created_at.slice(0, 10) <= c.end_date
    )
    const revenue = windowOrders.reduce((s, o) => s + (Number(o.sale_price) || 0), 0)

    const suggestions: string[] = []
    if (overdue.length > 0) {
      suggestions.push(
        `${overdue.length} tarefa(s) atrasada(s) — reagendar ou priorizar "${overdue[0].title}"`
      )
    }
    if (mine.length > 0 && done === mine.length && windowOrders.length === 0 && daysLeft > 0) {
      suggestions.push('Plano concluído sem vendas na janela — avaliar divulgação extra ou extensão')
    }
    if (daysLeft > 0 && daysLeft <= 3 && windowOrders.length === 0) {
      suggestions.push(`Encerra em ${daysLeft} dia(s) sem vendas — fechar prazos ou estender a janela`)
    }
    if (daysLeft > 3 && done < mine.length && mine.length > 0) {
      const progress = Math.round((done / mine.length) * 100)
      if (progress < 30 && daysLeft < daysBetweenISO(c.start_date, c.end_date) / 2) {
        suggestions.push(`Ritmo baixo: ${progress}% do plano concluído com ${daysLeft} dias restantes`)
      }
    }
    if (windowOrders.length > 0 && revenue > 0) {
      suggestions.push(`Saudável: ${windowOrders.length} pedido(s), ${brl(revenue)} na janela — manter`)
    }

    if (suggestions.length > 0) {
      results.push({ campaignId: c.id, name: c.name, suggestions })
    }
  }

  await logAutomation(
    'reevaluate',
    results.length > 0
      ? `${results.length} campanha(s): ${results.reduce((s, r) => s + r.suggestions.length, 0)} sugestão(ões)`
      : 'nenhuma sugestão — campanhas saudáveis'
  )
  return results
}

/** Última reavaliação semanal (ação `reevaluate`), ou null se nunca rodou. */
export async function getLastReevaluateAt(): Promise<string | null> {
  const { data, error } = await supabase
    .from('automation_logs')
    .select('executed_at')
    .eq('action', 'reevaluate')
    .order('executed_at', { ascending: false })
    .limit(1)
  if (error) throw error
  return data?.[0]?.executed_at ?? null
}

// ------------------------------------------------------------
// Logs de automação
// ------------------------------------------------------------

export async function getAutomationLogs(limit = 20): Promise<AutomationLog[]> {
  const { data, error } = await supabase
    .from('automation_logs')
    .select('*')
    .order('executed_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return data as AutomationLog[]
}

export async function logAutomation(action: string, result?: string): Promise<void> {
  const { error } = await supabase
    .from('automation_logs')
    .insert({ action, result: result ?? null })
  if (error) throw error
}

// ------------------------------------------------------------
// Motor de automação (edge functions central-scan / central-analyze)
// ------------------------------------------------------------

/** Última varredura bem-sucedida (ação `scan:*`), ou null se nunca rodou. */
export async function getLastScanAt(): Promise<string | null> {
  const { data, error } = await supabase
    .from('automation_logs')
    .select('executed_at')
    .like('action', 'scan:%')
    .order('executed_at', { ascending: false })
    .limit(1)
  if (error) throw error
  return data?.[0]?.executed_at ?? null
}

export interface ScanOutcome {
  source: string
  status: 'ok' | 'skipped' | 'error'
  inserted?: number
  detail?: string
}

/** Dispara a coleta das fontes externas (Fase 5). */
export async function runCentralScan(): Promise<ScanOutcome[]> {
  const { data, error } = await supabase.functions.invoke('central-scan')
  if (error) throw new Error(error.message || 'Falha ao executar central-scan')
  return (data?.outcomes ?? []) as ScanOutcome[]
}

/** Dispara a análise de oportunidades (Fase 6). Retorna o nº de oportunidades criadas. */
export async function runCentralAnalyze(): Promise<number> {
  const { data, error } = await supabase.functions.invoke('central-analyze')
  if (error) throw new Error(error.message || 'Falha ao executar central-analyze')
  return (data?.created?.[0]?.opportunities ?? 0) as number
}

export interface LlmTestResult {
  configured: boolean
  ok?: boolean
  model?: string
  baseUrl?: string
  score?: number
  event?: string
  notes?: string[]
  error?: string
  message?: string
}

/** Testa a conexão com a LLM configurada (?test=llm) — 1 evento, sem gravar análises. */
export async function testCentralLlm(): Promise<LlmTestResult> {
  const { data, error } = await supabase.functions.invoke('central-analyze?test=llm')
  if (error) throw new Error(error.message || 'Falha ao testar a LLM')
  return (data?.test?.[0] ?? { configured: false }) as LlmTestResult
}

// ------------------------------------------------------------
// Seeds padrão (executados uma única vez, do cliente)
// ------------------------------------------------------------

/** Feriados e datas comerciais brasileiras do ano corrente. */
export async function ensureDefaultEvents(): Promise<boolean> {
  const { count, error } = await supabase
    .from('commercial_events')
    .select('id', { count: 'exact', head: true })
    .eq('source', 'seed')
  if (error) throw error
  if ((count ?? 0) > 0) return false

  const year = new Date().getFullYear()
  const events: Array<[string, EventCategory, string]> = [
    [`Carnaval ${year}`, 'comercial', `${year}-02-17`],
    [`Páscoa ${year}`, 'religioso', `${year}-04-05`],
    [`Dia das Mães ${year}`, 'comercial', `${year}-05-10`],
    [`Dia dos Namorados ${year}`, 'comercial', `${year}-06-12`],
    [`Dia do Cliente ${year}`, 'comercial', `${year}-07-15`],
    [`Feriado de Independência`, 'religioso', `${year}-09-07`],
    [`Dia das Crianças ${year}`, 'comercial', `${year}-10-12`],
    [`Dia do Professor ${year}`, 'comercial', `${year}-10-15`],
    [`Finados`, 'religioso', `${year}-11-02`],
    [`Proclamação da República`, 'comercial', `${year}-11-15`],
    [`Black Friday ${year}`, 'comercial', `${year}-11-27`],
    [`Natal ${year}`, 'comercial', `${year}-12-25`],
    [`Réveillon ${year}`, 'comercial', `${year}-12-31`],
    [`Brasileirão Série A — reta final`, 'futebol', `${year}-10-01`],
    [`Copa do Mundo — período de jogos`, 'esportes', `${year}-06-11`],
    [`Feira de Empreendedorismo de Palmas`, 'regional', `${year}-08-20`],
    [`Aniversário de Palmas`, 'regional', `${year}-05-20`]
  ]

  const rows = events.map(([title, category, start_date]) => ({
    title,
    category,
    start_date,
    source: 'seed'
  }))

  // Idempotente: duplo mount (StrictMode) ou reentrada não duplica — a unique
  // (user_id, source, title, start_date) absorve os conflitos (§3.3.2).
  const { data: inserted, error: insertError } = await supabase
    .from('commercial_events')
    .upsert(rows, {
      onConflict: 'user_id,source,title,start_date',
      ignoreDuplicates: true
    })
    .select('id')
  if (insertError) throw insertError
  if ((inserted?.length ?? 0) > 0) {
    await logAutomation('seed_eventos_padrao', `${inserted.length} eventos inseridos`)
  }
  return (inserted?.length ?? 0) > 0
}

/** Checklist semanal de rotina (16 tarefas) — docs/CENTRAL_INTELIGENTE.md §4 */
export async function ensureWeeklyRoutine(): Promise<boolean> {
  const { count, error } = await supabase
    .from('tasks')
    .select('id', { count: 'exact', head: true })
    .eq('recurrence', 'semanal')
    .eq('origin', 'manual')
  if (error) throw error
  if ((count ?? 0) > 0) return false

  const routine: Array<[string, TaskCategory, number]> = [
    // Segunda (0)
    ['Conferir estoque de filamentos', 'estoque', 0],
    ['Revisar pedidos pendentes', 'planejamento', 0],
    ['Planejar produção da semana', 'producao', 0],
    // Terça (1)
    ['Pesquisar tendências', 'pesquisa', 1],
    ['Desenvolver novos produtos', 'producao', 1],
    // Quarta (2)
    ['Conferir produção', 'producao', 2],
    ['Fotografar produtos', 'cadastro', 2],
    ['Gravar conteúdo', 'marketing', 2],
    // Quinta (3)
    ['Publicar produtos', 'marketing', 3],
    ['Responder orçamentos', 'planejamento', 3],
    ['Prospectar clientes', 'marketing', 3],
    // Sexta (4)
    ['Conferir produtos prontos', 'estoque', 4],
    ['Atualizar estoque', 'estoque', 4],
    ['Revisar pedidos atrasados', 'prazo', 4],
    // Sábado (5)
    ['Publicar conteúdo', 'marketing', 5],
    ['Analisar resultados da semana', 'planejamento', 5]
  ]

  const today = new Date()
  const rows = routine.map(([title, category, weekday]) => {
    const delta = (weekday - today.getDay() + 7) % 7
    const due = new Date(today)
    due.setDate(today.getDate() + delta)
    return {
      title,
      category,
      due_date: due.toISOString().slice(0, 10),
      start_date: due.toISOString().slice(0, 10),
      recurrence: 'semanal' as TaskRecurrence,
      priority: 'media' as TaskPriority,
      origin: 'manual' as const,
      responsible: 'Você'
    }
  })

  // Idempotente: revalida os títulos logo antes de inserir (corrige corrida
  // do duplo mount — §3.3.2, sem duplicação de tarefas recorrentes).
  const { data: existing, error: checkError } = await supabase
    .from('tasks')
    .select('title')
    .eq('recurrence', 'semanal')
    .eq('origin', 'manual')
  if (checkError) throw checkError
  const have = new Set((existing ?? []).map((t) => t.title))
  const missing = rows.filter((r) => !have.has(r.title))
  if (missing.length === 0) return false

  const { error: insertError } = await supabase.from('tasks').insert(missing)
  if (insertError) throw insertError
  await logAutomation('seed_rotina_semanal', `${missing.length} tarefas recorrentes criadas`)
  return true
}
