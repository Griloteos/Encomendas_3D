import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  getOpportunities,
  getTasks,
  getCampaigns,
  getEvents,
  getAutomationLogs,
  getLastScanAt,
  runCentralScan,
  runCentralAnalyze,
  reevaluateActiveCampaigns,
  getLastReevaluateAt,
  type ScanOutcome,
  type CampaignSuggestion,
  type Opportunity,
  type Task,
  type Campaign,
  type CommercialEvent,
  type AutomationLog
} from '../../lib/central'

const MIGRATION_HINT =
  'Não foi possível carregar. Verifique se a migration supabase/migrations/20261230000001_central_inteligente.sql foi executada no Supabase Dashboard.'

export default function CentralOverview() {
  const navigate = useNavigate()
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [events, setEvents] = useState<CommercialEvent[]>([])
  const [logs, setLogs] = useState<AutomationLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [automation, setAutomation] = useState<{
    status: 'idle' | 'running' | 'done' | 'error'
    detail?: string
    outcomes?: ScanOutcome[]
  }>({ status: 'idle' })
  const [reeval, setReeval] = useState<CampaignSuggestion[]>([])

  useEffect(() => {
    loadAll().then(() => maybeAutomate(false)).then(() => maybeReevaluate())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // §10.7.2: reavaliação semanal de campanhas (no máximo 1x por semana, falha graciosa)
  async function maybeReevaluate() {
    try {
      const last = await getLastReevaluateAt()
      if (last && Date.now() - new Date(last).getTime() < 6.5 * 86_400_000) return
      const suggestions = await reevaluateActiveCampaigns()
      setReeval(suggestions)
      await loadAll()
    } catch {
      // silencioso: reavaliação é assistente, não bloqueia a visão geral
    }
  }

  // Fase 5/6: coleta + análise automática (no máximo 1x por dia, §2.3)
  async function maybeAutomate(force: boolean) {
    try {
      if (!force) {
        const last = await getLastScanAt()
        if (last && Date.now() - new Date(last).getTime() < 23 * 3_600_000) return
      }
      setAutomation({ status: 'running' })
      const outcomes = await runCentralScan()
      const created = await runCentralAnalyze()
      setAutomation({
        status: 'done',
        detail:
          created > 0 ? `${created} nova(s) oportunidade(s) em análise` : 'fontes atualizadas',
        outcomes
      })
      await loadAll()
    } catch (err: unknown) {
      setAutomation({
        status: 'error',
        detail: err instanceof Error ? err.message : 'erro desconhecido'
      })
    }
  }

  async function loadAll() {
    try {
      const [o, t, c, e, l] = await Promise.all([
        getOpportunities(),
        getTasks(),
        getCampaigns(),
        getEvents(),
        getAutomationLogs(8)
      ])
      setOpportunities(o)
      setTasks(t)
      setCampaigns(c)
      setEvents(e)
      setLogs(l)
    } catch (err: unknown) {
      setError(err instanceof Error ? `${err.message}. ${MIGRATION_HINT}` : MIGRATION_HINT)
    } finally {
      setLoading(false)
    }
  }

  const todayKey = new Date().toISOString().slice(0, 10)
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)

  const analysis = opportunities.filter((o) => o.status === 'analise')
  const topOpps = opportunities
    .filter((o) => o.status === 'analise' || o.status === 'aprovada')
    .slice(0, 3)
  const openTasks = tasks.filter((t) => t.status === 'pendente' || t.status === 'em_andamento')
  const todayTasks = openTasks.filter((t) => t.due_date === todayKey).slice(0, 6)
  const overdueTasks = openTasks.filter((t) => t.due_date != null && t.due_date < todayKey)
  const activeCampaigns = campaigns.filter((c) => c.status === 'ativa' || c.status === 'planejada')
  const upcomingEvents = events.filter((e) => e.start_date >= todayKey && e.start_date <= in30)

  const kpis = [
    { label: 'Oportunidades em análise', value: analysis.length, icon: '💡', to: '/central/oportunidades' },
    { label: 'Tarefas abertas', value: openTasks.length, icon: '✅', to: '/central/tarefas' },
    { label: 'Campanhas ativas', value: activeCampaigns.length, icon: '🚀', to: '/central/campanhas' },
    { label: 'Eventos em 30 dias', value: upcomingEvents.length, icon: '📅', to: '/central/calendario' }
  ]

  return (
    <div className="min-h-screen pb-24">
      <header className="px-4 sm:px-6 pt-6 pb-1 max-w-5xl mx-auto flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">🧠 Central Inteligente</h1>
          <p className="text-sm text-[var(--color-surface-300)] mt-1">
            Oportunidades, campanhas e tarefas da Axiom 3D em um só lugar.
          </p>
          {automation.status === 'running' && (
            <p className="text-xs text-blue-300 mt-1.5 animate-pulse">
              🔄 Verificando fontes externas (tendências, lançamentos, feriados)…
            </p>
          )}
          {automation.status === 'done' && (
            <div className="text-xs mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-emerald-400">✅ {automation.detail}</span>
              {automation.outcomes?.map((o) => (
                <span
                  key={o.source}
                  title={o.detail}
                  className={`px-1.5 py-0.5 rounded border ${
                    o.status === 'ok'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : o.status === 'skipped'
                        ? 'bg-[var(--color-surface-700)] border-[var(--color-surface-600)] text-[var(--color-surface-300)]'
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  }`}
                >
                  {o.source}{' '}
                  {o.status === 'ok'
                    ? `✓ ${o.inserted ?? 0}`
                    : o.status === 'skipped'
                      ? '⏭'
                      : '⚠'}
                </span>
              ))}
            </div>
          )}
          {automation.status === 'error' && (
            <p className="text-xs text-amber-400 mt-1.5" title={automation.detail}>
              ⚠️ Coleta automática indisponível — você pode tentar de novo
            </p>
          )}
        </div>
        <button
          onClick={() => maybeAutomate(true)}
          disabled={automation.status === 'running'}
          className="btn-secondary text-xs py-2 px-3 shrink-0 disabled:opacity-50"
          title="Consulta as fontes externas e gera oportunidades na hora"
        >
          {automation.status === 'running' ? '⏳ Verificando…' : '🔄 Verificar agora'}
        </button>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6 mt-4">
        {error && (
          <div
            role="status"
            aria-live="polite"
            className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-sm text-amber-300"
          >
            {error}
          </div>
        )}

        {/* Sugestões da reavaliação semanal (§10.7.2) */}
        {reeval.length > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="card border-blue-500/30 p-4 space-y-2"
          >
            <p className="text-xs font-bold text-blue-300 uppercase tracking-wider">
              🔄 Reavaliação semanal — {reeval.length} campanha(s)
            </p>
            {reeval.map((r) => (
              <div key={r.campaignId} className="text-sm">
                <span className="font-semibold text-white">{r.name}:</span>{' '}
                <span className="text-[var(--color-surface-300)]">
                  {r.suggestions.join(' · ')}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="card h-24 skeleton" />)
            : kpis.map((k) => (
                <button
                  key={k.label}
                  onClick={() => navigate(k.to)}
                  className="card text-left p-4 hover:border-blue-500/50 transition-colors cursor-pointer"
                >
                  <div className="text-xl leading-none">{k.icon}</div>
                  <div className="text-3xl font-black text-white mt-1.5">{k.value}</div>
                  <div className="text-[11px] text-[var(--color-surface-300)] uppercase tracking-wide">
                    {k.label}
                  </div>
                </button>
              ))}
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Melhores oportunidades */}
          <section className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                💡 Melhores oportunidades
              </h2>
              <button
                onClick={() => navigate('/central/oportunidades')}
                className="text-xs text-blue-400 hover:text-blue-300"
              >
                Ver todas →
              </button>
            </div>
            {loading ? (
              <div className="h-24 rounded-lg skeleton" />
            ) : topOpps.length === 0 ? (
              <p className="text-sm text-[var(--color-surface-300)] py-4">
                Nenhuma oportunidade ainda. Quando a IA (ou você) identificar uma, ela aparece
                aqui com pontuação e justificativa.
              </p>
            ) : (
              <ul className="space-y-2">
                {topOpps.map((o) => (
                  <li
                    key={o.id}
                    onClick={() => navigate('/central/oportunidades')}
                    className="flex items-center gap-3 p-3 rounded-lg bg-[var(--color-surface-700)] border border-[var(--color-surface-600)] cursor-pointer hover:bg-[var(--color-surface-600)] transition-colors"
                  >
                    <div className="w-11 h-11 rounded-full bg-blue-600/20 border-2 border-blue-500 flex items-center justify-center text-sm font-black text-blue-300 shrink-0">
                      {o.score}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-white font-medium truncate">{o.description}</p>
                      <p className="text-[11px] text-[var(--color-surface-400)] uppercase">
                        {o.status === 'aprovada' ? '✓ aprovada' : 'em análise'} · origem {o.origin}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Tarefas de hoje */}
          <section className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                ✅ Tarefas de hoje
              </h2>
              <button
                onClick={() => navigate('/central/tarefas')}
                className="text-xs text-blue-400 hover:text-blue-300"
              >
                Ver todas →
              </button>
            </div>
            {loading ? (
              <div className="h-24 rounded-lg skeleton" />
            ) : (
              <>
                {overdueTasks.length > 0 && (
                  <p className="text-xs text-red-400 mb-2">⚠ {overdueTasks.length} atrasada(s)</p>
                )}
                {todayTasks.length === 0 ? (
                  <p className="text-sm text-[var(--color-surface-300)] py-4">
                    Nada pendente para hoje.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {todayTasks.map((t) => (
                      <li
                        key={t.id}
                        onClick={() => navigate('/central/tarefas')}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-[var(--color-surface-700)] border border-[var(--color-surface-600)] cursor-pointer hover:bg-[var(--color-surface-600)] transition-colors"
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            t.priority === 'alta'
                              ? 'bg-red-500'
                              : t.priority === 'media'
                              ? 'bg-amber-500'
                              : 'bg-blue-500'
                          }`}
                        />
                        <span className="text-sm text-[var(--color-surface-100)] flex-1 truncate">
                          {t.title}
                        </span>
                        {t.recurrence !== 'nenhuma' && (
                          <span className="text-[10px] text-blue-400">↻</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Campanhas ativas */}
          <section className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                🚀 Campanhas ativas
              </h2>
              <button
                onClick={() => navigate('/central/campanhas')}
                className="text-xs text-blue-400 hover:text-blue-300"
              >
                Ver todas →
              </button>
            </div>
            {loading ? (
              <div className="h-20 rounded-lg skeleton" />
            ) : activeCampaigns.length === 0 ? (
              <p className="text-sm text-[var(--color-surface-300)] py-4">
                Nenhuma campanha. Aprove uma oportunidade para criar a primeira.
              </p>
            ) : (
              <ul className="space-y-2">
                {activeCampaigns.slice(0, 4).map((c) => (
                  <li
                    key={c.id}
                    onClick={() => navigate('/central/campanhas')}
                    className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[var(--color-surface-700)] border border-[var(--color-surface-600)] cursor-pointer hover:bg-[var(--color-surface-600)] transition-colors"
                  >
                    <span className="text-sm text-white truncate">{c.name}</span>
                    <span className="text-[11px] text-[var(--color-surface-300)] shrink-0 ml-2">
                      {new Date(c.start_date + 'T12:00:00').toLocaleDateString('pt-BR')} →{' '}
                      {new Date(c.end_date + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Histórico da IA */}
          <section className="card p-4">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider mb-3">
              🤖 Histórico da automação
            </h2>
            {loading ? (
              <div className="h-20 rounded-lg skeleton" />
            ) : logs.length === 0 ? (
              <p className="text-sm text-[var(--color-surface-300)] py-4">
                Nenhuma ação registrada ainda.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {logs.map((l) => (
                  <li key={l.id} className="flex items-baseline gap-2 text-xs">
                    <span className="text-[var(--color-surface-400)] shrink-0">
                      {new Date(l.executed_at).toLocaleDateString('pt-BR')}
                    </span>
                    <span className="text-[var(--color-surface-200)]">{l.action}</span>
                    {l.result && (
                      <span className="text-[var(--color-surface-400)] truncate">— {l.result}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
