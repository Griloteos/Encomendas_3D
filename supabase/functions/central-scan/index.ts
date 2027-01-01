// Supabase Edge Function: central-scan
// Fase 5 da Central Inteligente — coleta das fontes externas (docs/CENTRAL_INTELIGENTE.md §2.2)
//
// Autenticação (dois modos):
//   • Cron:    Authorization: Bearer <CRON_SECRET>   → varre todos os usuários
//   • Usuário: Authorization: Bearer <JWT do usuário> → varre só esse usuário
//
// Fontes (todas com falha graciosa — uma fonte fora do ar não derruba o scan):
//   • holidays  — feriados nacionais BR via nager.at (sem chave)      → semanal  (§2.3)
//   • tmdb      — filmes e séries via TMDB_API_KEY (opcional)         → diário
//   • rawg      — lançamentos de games via RAWG_API_KEY (opcional)    → diário
//   • trends    — tendências Google (sem chave, pode bloquear)        → diário
//   • wikipedia — tendências via pageviews pt.wiki (sem chave)        → diário
//   • anilist   — estreias de anime via AniList (sem chave)           → semanal
//   • espn      — jogos do Brasileirão via ESPN (sem chave)           → semanal
// CBF/FIFA: a ESPN cobre o campeonato brasileiro (fonte espn); oficial segue pendente.
//
// Deduplicação: índice único (user_id, source, title, start_date) + comparação com
// eventos já existentes de qualquer fonte (evita duplicar o seed manual de datas).

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const HOUR_MS = 3_600_000

// Frequência por fonte (§2.3): feriados semanalmente, o resto diariamente
const FREQUENCY_HOURS: Record<string, number> = {
  holidays: 168,
  tmdb: 24,
  rawg: 24,
  trends: 24,
  wikipedia: 24,
  anilist: 168,
  espn: 168,
}

type NewEvent = {
  title: string
  category: string
  start_date: string
  end_date: string | null
  source: string
  source_url: string | null
  date_confidence: 'alta' | 'media' | 'baixa'
}

type ScanOutcome = {
  source: string
  status: 'ok' | 'skipped' | 'error'
  inserted?: number
  detail?: string
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS })
}

function dayISO(offsetDays = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return d.toISOString().split('T')[0]
}

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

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

    const outcomes: ScanOutcome[] = []
    for (const userId of userIds) {
      outcomes.push(...(await scanUser(service, userId)))
    }

    return json({ success: true, users: userIds.length, outcomes })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unknown error' }, 500)
  }
})

// ------------------------------------------------------------
// Orquestração por usuário
// ------------------------------------------------------------

async function scanUser(service: SupabaseClient, userId: string): Promise<ScanOutcome[]> {
  const outcomes: ScanOutcome[] = []
  const sources: Array<[string, (s: SupabaseClient, u: string) => Promise<ScanOutcome>]> = [
    ['holidays', scanHolidays],
    ['tmdb', scanTmdb],
    ['rawg', scanRawg],
    ['trends', scanTrends],
    ['wikipedia', scanWikipedia],
    ['anilist', scanAnilist],
    ['espn', scanEspn],
  ]

  for (const [name, run] of sources) {
    try {
      const last = await lastRun(service, userId, name)
      const windowMs = (FREQUENCY_HOURS[name] ?? 24) * HOUR_MS
      if (last && Date.now() - new Date(last).getTime() < windowMs) {
        outcomes.push({ source: name, status: 'skipped', detail: 'dentro da janela de frequência' })
        continue
      }
      const outcome = await run(service, userId)
      outcomes.push(outcome)

      // Só registra sucesso na frequência — erro tenta de novo no próximo gatilho
      if (outcome.status === 'ok') {
        await logScan(service, userId, `scan:${name}`, `inseridos=${outcome.inserted ?? 0}`)
      } else if (outcome.status === 'error') {
        await logScan(service, userId, `scan_error:${name}`, outcome.detail ?? 'erro')
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      outcomes.push({ source: name, status: 'error', detail })
      await logScan(service, userId, `scan_error:${name}`, detail)
    }
  }
  return outcomes
}

// Log nunca derruba o scan (falha de log não é falha de coleta)
async function logScan(
  service: SupabaseClient,
  userId: string,
  action: string,
  result: string
): Promise<void> {
  try {
    await service.from('automation_logs').insert({ user_id: userId, action, result })
  } catch {
    // silencioso
  }
}

async function lastRun(service: SupabaseClient, userId: string, source: string): Promise<string | null> {
  const { data } = await service
    .from('automation_logs')
    .select('executed_at')
    .eq('user_id', userId)
    .eq('action', `scan:${source}`)
    .order('executed_at', { ascending: false })
    .limit(1)
  return data?.[0]?.executed_at ?? null
}

// ------------------------------------------------------------
// Inserção comum (dedup por qualquer fonte já existente)
// ------------------------------------------------------------

async function insertEvents(
  service: SupabaseClient,
  userId: string,
  rows: NewEvent[]
): Promise<number> {
  if (rows.length === 0) return 0

  // Eventos já existentes do usuário (qualquer fonte — inclui o seed 'seed')
  const { data: existing } = await service
    .from('commercial_events')
    .select('title, start_date, source')
    .eq('user_id', userId)

  const seen = new Set((existing ?? []).map((e) => `${normalize(e.title)}|${e.start_date}`))
  const fresh = rows.filter((r) => !seen.has(`${normalize(r.title)}|${r.start_date}`))
  if (fresh.length === 0) return 0

  const { error } = await service.from('commercial_events').upsert(
    fresh.map((r) => ({ ...r, user_id: userId })),
    { onConflict: 'user_id,source,title,start_date', ignoreDuplicates: true }
  )
  if (error) throw error

  // Revalida os já existentes desta fonte (rastreabilidade §2.2) — best effort
  const titles = fresh.map((r) => r.title)
  const { error: verifyError } = await service
    .from('commercial_events')
    .update({ last_verified_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('source', rows[0].source)
    .in('title', titles)
  if (verifyError) console.warn('revalidação falhou:', verifyError.message)

  return fresh.length
}

// ------------------------------------------------------------
// Fonte 1 — Feriados nacionais (nager.at, sem chave)
// ------------------------------------------------------------

const RELIGIOUS_RE =
  /carnaval|pascoa|sexta-feira|corpus|natal|sao joao|aparecida|finados|consciencia negra|sao pedro/i

async function scanHolidays(service: SupabaseClient, userId: string): Promise<ScanOutcome> {
  const rows: NewEvent[] = []
  const years = [new Date().getFullYear(), new Date().getFullYear() + 1]

  for (const year of years) {
    const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/BR`)
    if (!res.ok) throw new Error(`nager.at respondeu ${res.status}`)
    const list = (await res.json()) as Array<{
      date: string
      localName: string
      counties: string[] | null
    }>

    for (const h of list) {
      // Só datas que valem para Tocantins (ignora estaduais de outros estados)
      if (h.counties && !h.counties.includes('BR-TO')) continue
      const title = String(h.localName).trim()
      if (!title) continue
      rows.push({
        title,
        category: RELIGIOUS_RE.test(normalize(title)) ? 'religioso' : 'comercial',
        start_date: h.date,
        end_date: null,
        source: 'holidays',
        source_url: 'https://date.nager.at',
        date_confidence: 'alta',
      })
    }
  }

  const inserted = await insertEvents(service, userId, rows)
  return { source: 'holidays', status: 'ok', inserted, detail: `${rows.length} datas verificadas` }
}

// ------------------------------------------------------------
// Fonte 2 — TMDB: filmes e séries (chave opcional)
// ------------------------------------------------------------

async function scanTmdb(service: SupabaseClient, userId: string): Promise<ScanOutcome> {
  const key = Deno.env.get('TMDB_API_KEY')
  if (!key) return { source: 'tmdb', status: 'skipped', detail: 'TMDB_API_KEY não configurada' }

  const from = dayISO(0)
  const to = dayISO(120)
  const rows: NewEvent[] = []

  // Filmes em estréia
  const movieRes = await fetch(
    `https://api.themoviedb.org/3/movie/upcoming?api_key=${key}&language=pt-BR&region=BR&page=1`
  )
  if (movieRes.ok) {
    const data = (await movieRes.json()) as {
      results?: Array<{ id: number; title: string; release_date: string }>
    }
    for (const m of data.results ?? []) {
      if (!m.release_date || m.release_date < from || m.release_date > to) continue
      rows.push({
        title: m.title,
        category: 'cinema_series',
        start_date: m.release_date,
        end_date: null,
        source: 'tmdb',
        source_url: `https://www.themoviedb.org/movie/${m.id}`,
        date_confidence: 'alta',
      })
    }
  }

  // Séries com temporada no ar
  const tvRes = await fetch(
    `https://api.themoviedb.org/3/tv/on_the_air?api_key=${key}&language=pt-BR&page=1`
  )
  if (tvRes.ok) {
    const data = (await tvRes.json()) as {
      results?: Array<{ id: number; name: string; first_air_date: string }>
    }
    for (const t of data.results ?? []) {
      if (!t.first_air_date || t.first_air_date < from || t.first_air_date > to) continue
      rows.push({
        title: t.name,
        category: 'cinema_series',
        start_date: t.first_air_date,
        end_date: null,
        source: 'tmdb',
        source_url: `https://www.themoviedb.org/tv/${t.id}`,
        date_confidence: 'media',
      })
    }
  }

  const inserted = await insertEvents(service, userId, rows)
  return { source: 'tmdb', status: 'ok', inserted, detail: `${rows.length} títulos verificados` }
}

// ------------------------------------------------------------
// Fonte 3 — RAWG: lançamentos de games (chave opcional)
// ------------------------------------------------------------

async function scanRawg(service: SupabaseClient, userId: string): Promise<ScanOutcome> {
  const key = Deno.env.get('RAWG_API_KEY')
  if (!key) return { source: 'rawg', status: 'skipped', detail: 'RAWG_API_KEY não configurada' }

  const res = await fetch(
    `https://api.rawg.io/api/games?key=${key}&dates=${dayISO(0)},${dayISO(120)}` +
      '&ordering=release_date&page_size=40'
  )
  if (!res.ok) throw new Error(`RAWG respondeu ${res.status}`)

  const data = (await res.json()) as {
    results?: Array<{ id: number; name: string; released: string | null; slug: string }>
  }

  const rows: NewEvent[] = []
  for (const g of data.results ?? []) {
    if (!g.released) continue
    rows.push({
      title: g.name,
      category: 'games',
      start_date: g.released,
      end_date: null,
      source: 'rawg',
      source_url: `https://rawg.io/game/${g.slug}`,
      date_confidence: 'media',
    })
  }

  const inserted = await insertEvents(service, userId, rows)
  return { source: 'rawg', status: 'ok', inserted, detail: `${rows.length} jogos verificados` }
}

// ------------------------------------------------------------
// Fonte 4 — Google Trends: tendências diárias (sem chave)
// ------------------------------------------------------------

function trafficToInterest(raw: string): number {
  const m = /([\d.]+)\s*([KMB])?/i.exec(String(raw).replace(/\+/g, ''))
  if (!m) return 50
  const mult = { K: 1_000, M: 1_000_000, B: 1_000_000_000 }[m[2]?.toUpperCase() ?? ''] ?? 1
  const value = parseFloat(m[1]) * mult
  // Escala logarítmica: 1 mil → 25, 10 mil → 40, 100 mil → 55, 1 mi → 70, 10 mi → 85
  return Math.max(10, Math.min(100, Math.round(10 + 15 * Math.log10(Math.max(value, 100) / 100))))
}

// Endpoints candidatos: JSON principal e RSS legado (o Google mudou/quebrou o
// dailytrends em alguns anos — tenta os dois com UA de navegador antes de falhar)
const TREND_ENDPOINTS = [
  { label: 'dailytrends', url: 'https://trends.google.com/trends/api/dailytrends?hl=pt-BR&geo=BR&ns=15', kind: 'json' },
  { label: 'rss', url: 'https://trends.google.com/trends/trendingsearches/rss?geo=BR', kind: 'rss' }
] as const

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

type TrendTopic = { subject: string; traffic: string }

function parseDailyTrends(text: string): TrendTopic[] {
  // A API JSON prefixa a resposta com )]}'
  const jsonStart = text.indexOf('{')
  if (jsonStart < 0) return []
  try {
    const payload = JSON.parse(text.slice(jsonStart)) as {
      default?: {
        topics?: Array<{ title?: { query?: string } | string; formattedTraffic?: string }>
      }
    }
    return (payload.default?.topics ?? []).map((t) => ({
      subject: typeof t.title === 'string' ? t.title : (t.title?.query ?? ''),
      traffic: t.formattedTraffic ?? ''
    }))
  } catch {
    return []
  }
}

function parseTrendsRss(text: string): TrendTopic[] {
  const items = text.split('<item>').slice(1)
  const out: TrendTopic[] = []
  for (const item of items) {
    const title = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/.exec(item)
    const traffic = /<ht:approx_traffic>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/ht:approx_traffic>/.exec(item)
    if (title && title[1].trim()) {
      out.push({ subject: title[1].trim(), traffic: traffic?.[1]?.trim() ?? '' })
    }
  }
  return out
}

async function scanTrends(service: SupabaseClient, userId: string): Promise<ScanOutcome> {
  const failures: string[] = []

  for (const endpoint of TREND_ENDPOINTS) {
    try {
      const res = await fetch(endpoint.url, {
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'pt-BR,pt;q=0.9'
        }
      })
      if (!res.ok) {
        failures.push(`${endpoint.label}=${res.status}`)
        continue
      }

      const text = await res.text()
      const topics =
        endpoint.kind === 'json' ? parseDailyTrends(text) : parseTrendsRss(text)
      if (topics.length === 0) {
        failures.push(`${endpoint.label}=vazio`)
        continue
      }

      // Dedup: não repete assunto observado nas últimas 26h
      const since = new Date(Date.now() - 26 * HOUR_MS).toISOString()
      const { data: recent } = await service
        .from('trend_observations')
        .select('subject')
        .eq('user_id', userId)
        .gte('observed_at', since)
      const seen = new Set((recent ?? []).map((t) => normalize(t.subject)))

      const rows: Array<{
        user_id: string
        subject: string
        source: string
        interest_level: number
        evidence: string | null
      }> = []

      for (const t of topics) {
        const clean = t.subject.trim()
        if (clean.length < 4 || seen.has(normalize(clean))) continue
        rows.push({
          user_id: userId,
          subject: clean,
          source: 'google_trends',
          interest_level: trafficToInterest(t.traffic),
          evidence: t.traffic || null
        })
      }

      if (rows.length > 0) {
        const { error } = await service.from('trend_observations').insert(rows)
        if (error) throw error
      }

      return {
        source: 'trends',
        status: 'ok',
        inserted: rows.length,
        detail: `${topics.length} tendências via ${endpoint.label}`
      }
    } catch (err) {
      failures.push(`${endpoint.label}=${err instanceof Error ? err.message : 'erro'}`)
    }
  }

  return {
    source: 'trends',
    status: 'error',
    detail: `Google Trends indisponível (${failures.join('; ')})`
  }
}

// ------------------------------------------------------------
// Fonte 5 — Wikipedia Pageviews: tendências do dia (sem chave)
// Substituto do Google Trends: ranqueia os artigos mais vistos da
// Wikipédia em português e registra o interesse em trend_observations,
// alimentando o critério de "procura" do score (§4.1).
// ------------------------------------------------------------

// Páginas institucionais/auxiliares não são tendências de mercado
const WIKI_EXCLUDE =
  /^(Especial:|Wikipédia:|Categoria:|Ficheiro:|Módulo:|Portal:|Anexo:|Template:|Predefinição:|File:|Category:|Help:|Talk:)/i

function wikiRankToInterest(rank: number): number {
  // rank 1 → 100, 10 → 87, 100 → 73, 1000 → 60 (escala logarítmica)
  return Math.max(
    10,
    Math.min(100, Math.round(60 + (40 * Math.log10(1000 / Math.max(rank, 1))) / 3))
  )
}

async function scanWikipedia(service: SupabaseClient, userId: string): Promise<ScanOutcome> {
  // A API tem ~1 dia de atraso — tenta ontem e volta até3 dias até achar dados
  let data: { items?: Array<{ articles?: Array<{ article: string; rank: number }> }> } | null = null
  let used: { yyyy: string; mm: string; dd: string } | null = null
  let lastStatus = 0
  for (let back = 1; back <= 3 && !data; back++) {
    const d = new Date()
    d.setDate(d.getDate() - back)
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    const res = await fetch(
      `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/pt.wikipedia/all-access/${yyyy}/${mm}/${dd}`,
      { headers: { 'User-Agent': 'Encomendas3D/central-scan (contato via supabase)' } }
    )
    lastStatus = res.status
    if (res.ok) {
      data = (await res.json()) as typeof data
      used = { yyyy, mm, dd }
    }
  }
  if (!data || !used) throw new Error(`Wikipedia respondeu ${lastStatus}`)

  const articles = data.items?.[0]?.articles ?? []

  // Dedup: não repete assunto observado nas últimas 26h
  const since = new Date(Date.now() - 26 * HOUR_MS).toISOString()
  const { data: recent } = await service
    .from('trend_observations')
    .select('subject')
    .eq('user_id', userId)
    .gte('observed_at', since)
  const seen = new Set((recent ?? []).map((t) => normalize(t.subject)))

  const rows: Array<{
    user_id: string
    subject: string
    source: string
    interest_level: number
    evidence: string | null
  }> = []
  for (const a of articles) {
    const title = String(a.article ?? '').replace(/_/g, ' ').trim()
    if (title.length < 4 || WIKI_EXCLUDE.test(title)) continue
    if (seen.has(normalize(title))) continue
    rows.push({
      user_id: userId,
      subject: title,
      source: 'wikipedia',
      interest_level: wikiRankToInterest(a.rank),
      evidence: `top ${a.rank} pageviews pt.wiki (${used.yyyy}-${used.mm}-${used.dd})`,
    })
    if (rows.length >= 50) break
  }

  if (rows.length > 0) {
    const { error } = await service.from('trend_observations').insert(rows)
    if (error) throw error
  }

  return {
    source: 'wikipedia',
    status: 'ok',
    inserted: rows.length,
    detail: `${articles.length} artigos ranqueados, ${rows.length} tendências novas`,
  }
}

// ------------------------------------------------------------
// Fonte 6 — AniList: estreias de anime (sem chave)
// ------------------------------------------------------------

async function scanAnilist(service: SupabaseClient, userId: string): Promise<ScanOutcome> {
  const from = dayISO(0)
  const to = dayISO(120)
  const fromCompact = from.replace(/-/g, '')
  const toCompact = to.replace(/-/g, '')

  const query = `query {
    Page(page: 1, perPage: 50) {
      media(type: ANIME, sort: START_DATE, status: NOT_YET_RELEASED,
            startDate_greater: ${fromCompact}, startDate_lesser: ${toCompact}) {
        title { romaji }
        startDate { year month day }
        siteUrl
      }
    }
  }`

  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query }),
  })
  if (!res.ok) throw new Error(`AniList respondeu ${res.status}`)

  const payload = (await res.json()) as {
    data?: {
      Page?: {
        media?: Array<{
          title?: { romaji?: string }
          startDate?: { year?: number; month?: number; day?: number }
          siteUrl?: string
        }>
      }
    }
    errors?: Array<{ message?: string }>
  }
  if (payload.errors?.length) {
    throw new Error(`AniList: ${payload.errors[0].message ?? 'erro'}`)
  }

  const media = payload.data?.Page?.media ?? []
  const rows: NewEvent[] = []
  for (const m of media) {
    const title = m.title?.romaji?.trim()
    const { year, month, day } = m.startDate ?? {}
    if (!title || !year || !month || !day) continue
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    if (date < from || date > to) continue
    rows.push({
      title,
      category: 'anime_manga',
      start_date: date,
      end_date: null,
      source: 'anilist',
      source_url: m.siteUrl ?? 'https://anilist.co',
      date_confidence: 'alta',
    })
  }

  const inserted = await insertEvents(service, userId, rows)
  return {
    source: 'anilist',
    status: 'ok',
    inserted,
    detail: `${media.length} animes verificados`,
  }
}

// ------------------------------------------------------------
// Fonte 7 — ESPN: jogos do Brasileirão (sem chave)
// Resolve parcialmente o bloqueio CBF/FIFA (§10.7.3): a ESPN expõe
// o calendário público do campeonato brasileiro (slug bra.1).
// ------------------------------------------------------------

async function scanEspn(service: SupabaseClient, userId: string): Promise<ScanOutcome> {
  const from = dayISO(0)
  const to = dayISO(120)

  const res = await fetch(
    `https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/scoreboard?dates=${new Date().getFullYear()}`,
    { headers: { 'User-Agent': 'Encomendas3D/central-scan' } }
  )
  if (!res.ok) throw new Error(`ESPN respondeu ${res.status}`)

  const data = (await res.json()) as {
    events?: Array<{
      id?: string
      name?: string
      date?: string
      competitions?: Array<{
        competitors?: Array<{ homeAway?: string; team?: { displayName?: string } }>
      }>
    }>
  }

  const events = data.events ?? []
  const rows: NewEvent[] = []
  for (const e of events) {
    if (!e.date || !e.name) continue
    const date = e.date.split('T')[0]
    if (date < from || date > to) continue
    // Título amigável: "Santos x Athletico-PR" quando possível
    const comps = e.competitions?.[0]?.competitors ?? []
    const home = comps.find((c) => c.homeAway === 'home')?.team?.displayName
    const away = comps.find((c) => c.homeAway === 'away')?.team?.displayName
    const title = home && away ? `${home} x ${away}` : e.name
    rows.push({
      title,
      category: 'futebol',
      start_date: date,
      end_date: null,
      source: 'espn',
      source_url: e.id
        ? `https://www.espn.com.br/futebol/_/jogo/${e.id}`
        : 'https://www.espn.com.br',
      date_confidence: 'alta',
    })
  }

  const inserted = await insertEvents(service, userId, rows)
  return {
    source: 'espn',
    status: 'ok',
    inserted,
    detail: `${events.length} jogos verificados`,
  }
}
