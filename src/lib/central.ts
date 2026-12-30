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

  const { error: insertError } = await supabase.from('commercial_events').insert(rows)
  if (insertError) throw insertError
  await logAutomation('seed_eventos_padrao', `${rows.length} eventos inseridos`)
  return true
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

  const { error: insertError } = await supabase.from('tasks').insert(rows)
  if (insertError) throw insertError
  await logAutomation('seed_rotina_semanal', `${rows.length} tarefas recorrentes criadas`)
  return true
}
