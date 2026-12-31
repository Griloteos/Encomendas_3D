// Supabase Edge Function: central-analyze
// Fase 6 da Central Inteligente — análise de oportunidades (docs/CENTRAL_INTELIGENTE.md §5)
//
// Autenticação: mesma da central-scan (CRON_SECRET ou JWT do usuário).
//
// Dois modos de pontuação:
//   1. Determinístico (padrão, sem chave): aplica os pesos da §5.1
//      (procura 30%, margem 25%, produção 15%, alcance 15%, tempo 15%) sobre dados reais:
//      eventos futuros, tendências observadas, encomendas em produção e capacidade.
//   2. LLM (opcional): se LLM_API_KEY estiver definida, envia o contexto para o modelo
//      pedindo o mesmo score em JSON; em qualquer falha volta para o modo 1.
//
// Regras:
//   • Máximo de 5 oportunidades novas por execução (evita spam).
//   • Dedup: evento que já tem oportunidade não é recriado.
//   • Toda execução é registrada em automation_logs (§3.3 — histórico da IA).

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const MAX_NEW_PER_RUN = 5
const DAY_MS = 86_400_000

type EventRow = {
  id: string
  title: string
  category: string
  start_date: string
  source: string
}

type TrendRow = { subject: string; interest_level: number; observed_at: string }
type OrderRow = { status: string; created_at: string; title?: string | null; product?: string | null }
type TaskRow = { status: string; category: string }

type ScoreBreakdown = {
  procura: number
  margem: number
  producao: number
  alcance: number
  tempo: number
}

type Analysis = {
  event_id: string
  score: number
  breakdown: ScoreBreakdown
  notes: string[]
  suggested_products: string[]
}

// Heurísticas por categoria (base até haver custos reais de insumo no catálogo)
const CATEGORY_PROFILE: Record<
  string,
  { procura: number; margem: number; alcance: number; products: string[] }
> = {
  futebol: {
    procura: 85,
    margem: 75,
    alcance: 90,
    products: ['Chaveiro de torcedor', 'Figura de jogador', 'Porta-copos do time'],
  },
  comercial: {
    procura: 80,
    margem: 75,
    alcance: 85,
    products: ['Presente personalizado', 'Decoração com nome', 'Chaveiro de lembrança'],
  },
  religioso: {
    procura: 70,
    margem: 70,
    alcance: 65,
    products: ['Lembrança de festa', 'Crucifixo decorativo', 'Vela personalizada'],
  },
  cinema_series: {
    procura: 70,
    margem: 65,
    alcance: 85,
    products: ['Figura de personagem', 'Chaveiro de colecionador', 'Suporte de celular temático'],
  },
  games: {
    procura: 70,
    margem: 70,
    alcance: 80,
    products: ['Figura de personagem', 'Chaveiro gamer', 'Suporte de controle'],
  },
  anime_manga: {
    procura: 65,
    margem: 70,
    alcance: 70,
    products: ['Figure de anime', 'Chaveiro de personagem', 'Suporte de cartões'],
  },
  esportes: {
    procura: 75,
    margem: 65,
    alcance: 70,
    products: ['Medalha personalizada', 'Chaveiro esportivo', 'Troféu 3D'],
  },
  cultura_pop: {
    procura: 60,
    margem: 65,
    alcance: 75,
    products: ['Figura colecionável', 'Chaveiro de tendência', 'Decoração geek'],
  },
  regional: {
    procura: 55,
    margem: 60,
    alcance: 50,
    products: ['Chaveiro da região', 'Souvenir de Palmas', 'Decoração regional'],
  },
  empresarial: {
    procura: 50,
    margem: 80,
    alcance: 45,
    products: ['Brinde corporativo', 'Porta-canetas com logo', 'Placa de reconhecimento'],
  },
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS })
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function daysUntil(dateStr: string): number {
  const target = new Date(`${dateStr}T12:00:00`).getTime()
  return Math.ceil((target - Date.now()) / DAY_MS)
}

function scoreTempo(days: number): number {
  if (days < 0) return 10
  if (days < 7) return 30 // muito apertado
  if (days < 14) return 60
  if (days < 35) return 95 // janela ideal de produção
  if (days < 61) return 85
  if (days < 91) return 70
  return 60 // dá para planejar com calma
}

function scoreProducao(openOrders: number, openProductionTasks: number): number {
  // Cada encomenda em produção consome capacidade da impressora
  return clamp(90 - openOrders * 4 - openProductionTasks * 3)
}

function scoreProcura(category: string, trends: TrendRow[], title: string): number {
  const base = CATEGORY_PROFILE[category]?.procura ?? 50
  // Bônus se o título do evento aparece nas tendências recentes (últimos 14 dias)
  const recent = trends.filter((t) => Date.now() - new Date(t.observed_at).getTime() < 14 * DAY_MS)
  const titleTokens = new Set(
    normalize(title)
      .split(/\s+/)
      .filter((w) => w.length > 3)
  )
  const match = recent.find((t) => {
    const subject = normalize(t.subject)
    return [...titleTokens].some((w) => subject.includes(w))
  })
  const bonus = match ? Math.round(((match.interest_level - 50) / 100) * 20) : 0
  return clamp(base + Math.max(bonus, 0))
}

function buildNotes(a: {
  days: number
  breakdown: ScoreBreakdown
  score: number
  hasSimilarProduct: boolean
  openOrders: number
}): string[] {
  const notes: string[] = []
  if (a.breakdown.tempo < 40)
    notes.push('O evento está muito próximo para desenvolver um produto novo.')
  if (a.openOrders >= 6 || a.breakdown.producao < 60)
    notes.push('A impressora está ocupada com encomendas em produção.')
  if (a.breakdown.margem < 55)
    notes.push('Essa oportunidade parece interessante, mas a margem pode ser baixa.')
  if (a.hasSimilarProduct) notes.push('Você já possui produtos semelhantes no catálogo.')
  if (a.score >= 80)
    notes.push('Vale a pena testar uma pequena quantidade antes de investir.')
  if (a.score < 50) notes.push('Baixo potencial agora — talvez valha esperar uma janela melhor.')
  if (notes.length === 0) notes.push('Boa janela de produção e procura equilibrada.')
  return notes
}

// ------------------------------------------------------------
// Análise determinística (padrão)
// ------------------------------------------------------------

function analyzeDeterministic(
  event: EventRow,
  ctx: {
    trends: TrendRow[]
    openOrders: number
    openProductionTasks: number
    orderTitles: string[]
    days: number
  }
): Analysis {
  const profile = CATEGORY_PROFILE[event.category] ?? {
    procura: 50,
    margem: 60,
    alcance: 50,
    products: ['Produto temático'],
  }

  const breakdown: ScoreBreakdown = {
    procura: scoreProcura(event.category, ctx.trends, event.title),
    margem: clamp(profile.margem),
    producao: scoreProducao(ctx.openOrders, ctx.openProductionTasks),
    alcance: clamp(profile.alcance),
    tempo: scoreTempo(ctx.days),
  }

  const score = clamp(
    0.3 * breakdown.procura +
      0.25 * breakdown.margem +
      0.15 * breakdown.producao +
      0.15 * breakdown.alcance +
      0.15 * breakdown.tempo
  )

  const tokens = normalize(event.title)
    .split(/\s+/)
    .filter((w) => w.length > 3)
  const hasSimilarProduct = ctx.orderTitles.some((t) => {
    const n = normalize(t)
    return tokens.some((w) => n.includes(w))
  })

  return {
    event_id: event.id,
    score,
    breakdown,
    notes: buildNotes({
      days: ctx.days,
      breakdown,
      score,
      hasSimilarProduct,
      openOrders: ctx.openOrders,
    }),
    suggested_products: profile.products,
  }
}

// ------------------------------------------------------------
// Análise via LLM (opcional — chave só no servidor, §10.6)
// ------------------------------------------------------------

async function analyzeWithLLM(
  events: EventRow[],
  ctx: { trends: TrendRow[]; openOrders: number; openProductionTasks: number }
): Promise<Analysis[]> {
  const key = Deno.env.get('LLM_API_KEY')
  if (!key) throw new Error('LLM_API_KEY não configurada')

  const baseUrl = (Deno.env.get('LLM_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/$/, '')
  const model = Deno.env.get('LLM_MODEL') ?? 'gpt-4o-mini'

  const system = [
    'Você é o analista comercial de uma loja de impressão 3D em Palmas/TO (Axiom 3D).',
    'Para cada evento, atribua score 0-100 com breakdown: procura (30%), margem (25%),',
    'producao (15%), alcance (15%), tempo (15%).',
    'Considere: procura = interesse do público; margem = potencial de lucro em 3D;',
    'producao = dificuldade/capacidade (mais encomendas em produção = menor);',
    'alcance = tamanho do público; tempo = dias até o evento (ideal 2-8 semanas).',
    'Responda SOMENTE JSON: {"opportunities":[{"event_id":"...","score":0,',
    '"breakdown":{"procura":0,"margem":0,"producao":0,"alcance":0,"tempo":0},',
    '"notes":["..."],"suggested_products":["..."]}]}',
    `Contexto da loja: ${ctx.openOrders} encomendas abertas, ${ctx.openProductionTasks} tarefas de produção.`,
    `Tendências recentes: ${ctx.trends
      .slice(0, 15)
      .map((t) => `${t.subject} (${t.interest_level})`)
      .join(', ')}`,
  ].join('\n')

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    // Timeout: se a LLM demorar demais, aborta e o chamador cai na heurística
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      temperature: 0.2,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: JSON.stringify({ events }) },
      ],
    }),
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`LLM respondeu ${res.status}: ${errText.slice(0, 300)}`)
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('LLM: resposta vazia')

  const parsed = JSON.parse(content) as { opportunities?: Analysis[] }
  const list = parsed.opportunities ?? []
  if (list.length === 0) throw new Error('LLM: nenhuma oportunidade no JSON')

  // Valida e completa o que o modelo não retornou
  const byId = new Map(events.map((e) => [e.id, e]))
  return list
    .filter((a) => a && typeof a.event_id === 'string' && byId.has(a.event_id))
    .map((a) => {
      const event = byId.get(a.event_id)!
      const fallback = analyzeDeterministic(event, {
        trends: ctx.trends,
        openOrders: ctx.openOrders,
        openProductionTasks: ctx.openProductionTasks,
        orderTitles: [],
        days: daysUntil(event.start_date),
      })
      const breakdown = { ...fallback.breakdown, ...(a.breakdown ?? {}) }
      const score =
        typeof a.score === 'number'
          ? clamp(a.score)
          : clamp(
              0.3 * breakdown.procura +
                0.25 * breakdown.margem +
                0.15 * breakdown.producao +
                0.15 * breakdown.alcance +
                0.15 * breakdown.tempo
            )
      return {
        event_id: a.event_id,
        score,
        breakdown: {
          procura: clamp(breakdown.procura),
          margem: clamp(breakdown.margem),
          producao: clamp(breakdown.producao),
          alcance: clamp(breakdown.alcance),
          tempo: clamp(breakdown.tempo),
        },
        notes:
          Array.isArray(a.notes) && a.notes.length > 0
            ? a.notes.map(String).slice(0, 5)
            : fallback.notes,
        suggested_products:
          Array.isArray(a.suggested_products) && a.suggested_products.length > 0
            ? a.suggested_products.map(String).slice(0, 5)
            : fallback.suggested_products,
      } satisfies Analysis
    })
}

// ------------------------------------------------------------
// Execução por usuário
// ------------------------------------------------------------

async function analyzeUser(service: SupabaseClient, userId: string): Promise<number> {
  const today = new Date()
  const from = new Date(today.getTime() - 3 * DAY_MS).toISOString().split('T')[0]
  const to = new Date(today.getTime() + 120 * DAY_MS).toISOString().split('T')[0]

  const [eventsRes, oppsRes, ordersRes, trendsRes, tasksRes] = await Promise.all([
    service
      .from('commercial_events')
      .select('id, title, category, start_date, source')
      .eq('user_id', userId)
      .gte('start_date', from)
      .lte('start_date', to)
      .order('start_date'),
    service
      .from('opportunities')
      .select('event_id')
      .eq('user_id', userId)
      .not('event_id', 'is', null),
    service
      .from('orders')
      .select('status, created_at, title')
      .eq('user_id', userId)
      .neq('status', 'entregue'),
    service
      .from('trend_observations')
      .select('subject, interest_level, observed_at')
      .eq('user_id', userId)
      .gte('observed_at', new Date(today.getTime() - 30 * DAY_MS).toISOString())
      .order('observed_at', { ascending: false })
      .limit(50),
    service
      .from('tasks')
      .select('status, category')
      .eq('user_id', userId)
      .in('status', ['pendente', 'em_andamento']),
  ])

  if (eventsRes.error) throw eventsRes.error

  const events = (eventsRes.data ?? []) as EventRow[]
  const alreadyAnalyzed = new Set(
    ((oppsRes.data ?? []) as Array<{ event_id: string | null }>)
      .map((o) => o.event_id)
      .filter((id): id is string => !!id)
  )
  const openOrders = (ordersRes.data ?? []) as OrderRow[]
  const trends = (trendsRes.data ?? []) as TrendRow[]
  const openTasks = (tasksRes.data ?? []) as TaskRow[]

  const candidates = events.filter((e) => !alreadyAnalyzed.has(e.id))
  if (candidates.length === 0) return 0

  const ctx = {
    trends,
    openOrders: openOrders.length,
    openProductionTasks: openTasks.filter((t) => t.category === 'producao').length,
    orderTitles: openOrders.map((o) => o.title ?? '').filter(Boolean),
  }

  let analyses: Analysis[] = []
  let mode = 'deterministico'
  if (Deno.env.get('LLM_API_KEY')) {
    try {
      analyses = await analyzeWithLLM(candidates, ctx)
      mode = 'llm'
    } catch {
      mode = 'deterministico (fallback — LLM indisponível)'
    }
  }
  if (analyses.length === 0) {
    analyses = candidates.map((e) =>
      analyzeDeterministic(e, { ...ctx, days: daysUntil(e.start_date) })
    )
  }

  // Top N por score — evita inundar a lista
  analyses.sort((a, b) => b.score - a.score)
  const top = analyses.slice(0, MAX_NEW_PER_RUN)

  const byId = new Map(candidates.map((e) => [e.id, e]))
  const rows = top.map((a) => {
    const event = byId.get(a.event_id)!
    const demand =
      a.score >= 75 ? 'Alta' : a.score >= 55 ? 'Média' : 'Baixa'
    return {
      user_id: userId,
      event_id: event.id,
      description: `${event.title} — ${new Date(event.start_date + 'T12:00:00').toLocaleDateString('pt-BR')}`,
      score: a.score,
      score_breakdown: a.breakdown,
      estimated_demand: `${demand} (score ${a.score}/100)`,
      suggested_products: a.suggested_products,
      status: 'analise',
      origin: 'ia',
      notes: a.notes.join(' '),
    }
  })

  if (rows.length > 0) {
    const { error } = await service.from('opportunities').insert(rows)
    if (error) throw error
  }

  try {
    await service.from('automation_logs').insert({
      user_id: userId,
      action: 'central_analyze',
      result: `${rows.length} oportunidade(s) — modo ${mode}`,
    })
  } catch {
    // log best-effort
  }

  return rows.length
}

async function testLlmForUser(
  service: SupabaseClient,
  userId: string
): Promise<Record<string, unknown>> {
  const model = Deno.env.get('LLM_MODEL') ?? 'gpt-4o-mini'
  const baseUrl = (Deno.env.get('LLM_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/$/, '')
  if (!Deno.env.get('LLM_API_KEY')) {
    return { configured: false, message: 'LLM_API_KEY não configurada no Supabase' }
  }

  try {
    const today = new Date().toISOString().split('T')[0]
    const { data: events } = await service
      .from('commercial_events')
      .select('id, title, category, start_date, source')
      .eq('user_id', userId)
      .gte('start_date', today)
      .order('start_date')
      .limit(1)
    const event = (events ?? [])[0] as EventRow | undefined
    if (!event) {
      return { configured: true, ok: false, error: 'Nenhum evento futuro para testar' }
    }

    const [trendsRes, ordersCount, tasksCount] = await Promise.all([
      service
        .from('trend_observations')
        .select('subject, interest_level, observed_at')
        .eq('user_id', userId)
        .order('observed_at', { ascending: false })
        .limit(10),
      service
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .neq('status', 'entregue'),
      service
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .in('status', ['pendente', 'em_andamento'])
    ])

    const analyses = await analyzeWithLLM([event], {
      trends: (trendsRes.data ?? []) as TrendRow[],
      openOrders: ordersCount.count ?? 0,
      openProductionTasks: tasksCount.count ?? 0,
    })
    const a = analyses[0]

    try {
      await service.from('automation_logs').insert({
        user_id: userId,
        action: 'teste_llm',
        result: `ok — ${model}, score ${a.score} em "${event.title}"`,
      })
    } catch {
      // log best-effort
    }

    return {
      configured: true,
      ok: true,
      model,
      baseUrl,
      score: a.score,
      event: event.title,
      notes: a.notes,
    }
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'TimeoutError'
          ? 'LLM excedeu 20s sem responder (timeout)'
          : err.message
        : 'erro desconhecido'
    try {
      await service.from('automation_logs').insert({
        user_id: userId,
        action: 'teste_llm_erro',
        result: `${model}: ${msg}`,
      })
    } catch {
      // log best-effort
    }
    return { configured: true, ok: false, model, baseUrl, error: msg }
  }
}

// ------------------------------------------------------------
// Handler
// ------------------------------------------------------------

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: HEADERS })
  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    const cronSecret = Deno.env.get('CRON_SECRET')
    const service = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    let userIds: string[] = []
    if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
      const { data, error } = await service.auth.admin.listUsers({ perPage: 1000 })
      if (error) throw error
      userIds = (data?.users ?? []).map((u) => u.id)
    } else if (authHeader.startsWith('Bearer ')) {
      const { data, error } = await service.auth.getUser(authHeader.slice(7))
      if (error || !data?.user) return json({ error: 'Unauthorized' }, 401)
      userIds = [data.user.id]
    } else {
      return json({ error: 'Unauthorized' }, 401)
    }

    // Modo teste (?test=llm): valida a LLM com 1 evento real, sem gravar análises
    const url = new URL(req.url)
    if (url.searchParams.get('test') === 'llm') {
      const tests: Array<Record<string, unknown>> = []
      for (const userId of userIds) {
        tests.push(await testLlmForUser(service, userId))
      }
      return json({ success: true, test: tests })
    }

    const created: Array<{ user: string; opportunities: number }> = []
    for (const userId of userIds) {
      const n = await analyzeUser(service, userId)
      created.push({ user: userId.slice(0, 8), opportunities: n })
    }

    return json({ success: true, created })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unknown error' }, 500)
  }
})
