import { useEffect, useState } from 'react'
import {
  getCampaigns,
  getTasks,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  logAutomation,
  getCampaignResults,
  learnFromCampaigns,
  reevaluateActiveCampaigns,
  type Campaign,
  type CampaignStatus,
  type CampaignResult,
  type CampaignSuggestion,
  type Task
} from '../../lib/central'

const STATUS_LABELS: Record<CampaignStatus, { label: string; color: string }> = {
  planejada: { label: 'Planejada', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  ativa: { label: 'Ativa', color: 'bg-blue-500/15 text-blue-300 border-blue-500/30' },
  concluida: { label: 'Concluída', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  cancelada: { label: 'Cancelada', color: 'bg-[var(--color-surface-700)] text-[var(--color-surface-300)] border-[var(--color-surface-500)]' }
}

function fmt(dateStr: string) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('pt-BR')
}

function brl(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [results, setResults] = useState<CampaignResult[]>([])
  const [learning, setLearning] = useState(false)
  const [learnMsg, setLearnMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)
  const [reevaling, setReevaling] = useState(false)
  const [reeval, setReeval] = useState<CampaignSuggestion[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: '',
    start_date: '',
    end_date: '',
    budget: '',
    goals: ''
  })

  useEffect(() => {
    loadAll()
  }, [])

  async function loadAll() {
    try {
      const [c, t, r] = await Promise.all([
        getCampaigns(),
        getTasks().catch(() => [] as Task[]),
        getCampaignResults().catch(() => [] as CampaignResult[])
      ])
      setCampaigns(c)
      setTasks(t)
      setResults(r)
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? `${err.message}. Verifique se a migration central_inteligente foi executada.`
          : 'Erro ao carregar campanhas.'
      )
    } finally {
      setLoading(false)
    }
  }

  async function changeStatus(campaign: Campaign, status: CampaignStatus) {
    try {
      const updated = await updateCampaign(campaign.id, { status })
      setCampaigns((prev) => prev.map((c) => (c.id === campaign.id ? updated : c)))
      await logAutomation(`campanha_${status}`, campaign.name)
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao atualizar campanha')
    }
  }

  async function handleDelete(campaign: Campaign) {
    if (!confirm(`Excluir a campanha "${campaign.name}" e suas tarefas?`)) return
    try {
      await deleteCampaign(campaign.id)
      setCampaigns((prev) => prev.filter((c) => c.id !== campaign.id))
      setTasks((prev) => prev.filter((t) => t.campaign_id !== campaign.id))
      setResults((prev) => prev.filter((r) => r.campaign.id !== campaign.id))
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao excluir')
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim() || !form.start_date || !form.end_date) return
    if (form.end_date < form.start_date) {
      alert('A data final deve ser posterior à inicial.')
      return
    }
    try {
      setSaving(true)
      const created = await createCampaign({
        name: form.name.trim(),
        start_date: form.start_date,
        end_date: form.end_date,
        budget: Number(form.budget) || 0,
        goals: form.goals.trim() || null,
        status: 'planejada'
      })
      setCampaigns((prev) => [...prev, created])
      setShowForm(false)
      setForm({ name: '', start_date: '', end_date: '', budget: '', goals: '' })
      setResults(await getCampaignResults().catch(() => [] as CampaignResult[]))
      await logAutomation('campanha_criada', created.name)
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao criar campanha')
    } finally {
      setSaving(false)
    }
  }

  async function handleLearn() {
    if (results.length === 0) return
    setLearning(true)
    setLearnMsg(null)
    try {
      const outcomes = await learnFromCampaigns(results)
      const withSales = outcomes.filter((o) => !o.summary.startsWith('0 '))
      setLearnMsg({
        tone: 'ok',
        text: `📈 ${outcomes.length} campanha(s) avaliada(s) — ${withSales.length} com vendas no período. O que funcionou foi gravado e passa a alimentar o score de novas oportunidades.`
      })
    } catch (err: unknown) {
      setLearnMsg({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Erro ao calcular aprendizado'
      })
    } finally {
      setLearning(false)
    }
  }

  async function handleReevaluate() {
    setReevaling(true)
    setReeval(null)
    try {
      const suggestions = await reevaluateActiveCampaigns()
      setReeval(suggestions)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao reavaliar campanhas')
    } finally {
      setReevaling(false)
    }
  }

  function progressOf(campaignId: string) {
    const list = tasks.filter((t) => t.campaign_id === campaignId)
    const done = list.filter((t) => t.status === 'concluida').length
    return { total: list.length, done, pct: list.length ? Math.round((done / list.length) * 100) : 0 }
  }

  return (
    <div className="min-h-screen pb-24">
      <header className="px-4 sm:px-6 pt-6 pb-1 max-w-4xl mx-auto flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            🚀 Campanhas
          </h1>
          <p className="text-sm text-[var(--color-surface-300)] mt-1">
            Produtos, produção, marketing e resultados de cada campanha comercial.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleReevaluate}
            disabled={reevaling || loading}
            className="btn-secondary text-xs py-2 px-3 disabled:opacity-50"
            title="Recalcula atrasos, ritmo e vendas das campanhas ativas (§10.7.2)"
          >
            {reevaling ? '⏳ Reavaliando…' : '🔄 Reavaliar'}
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="btn-primary text-xs py-2 px-3"
          >
            {showForm ? 'Cancelar' : '+ Nova'}
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-5 mt-4">
        {error && (
          <div
            role="status"
            aria-live="polite"
            className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-sm text-amber-300"
          >
            {error}
          </div>
        )}

        {/* Resultado da reavaliação (§10.7.2) */}
        {reeval !== null && (
          <div
            role="status"
            aria-live="polite"
            className={`card p-4 space-y-2 ${
              reeval.length > 0 ? 'border-blue-500/30' : 'border-emerald-500/30'
            }`}
          >
            <p className="text-xs font-bold uppercase tracking-wider text-blue-300">
              🔄 Reavaliação — {reeval.length > 0 ? `${reeval.length} campanha(s) com sugestões` : 'tudo saudável'}
            </p>
            {reeval.length === 0 ? (
              <p className="text-sm text-[var(--color-surface-300)]">
                Nenhuma ação necessária: sem tarefas atrasadas e sem riscos nas campanhas ativas.
              </p>
            ) : (
              reeval.map((r) => (
                <div key={r.campaignId} className="text-sm">
                  <span className="font-semibold text-white">{r.name}:</span>{' '}
                  <span className="text-[var(--color-surface-300)]">
                    {r.suggestions.join(' · ')}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Relatório de resultados (Fase 8) */}
        {!loading && campaigns.length > 0 && (
          <div className="card p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-xs font-bold text-[var(--color-surface-400)] uppercase tracking-wider">
                  📊 Resultados &amp; Aprendizado
                </p>
                <p className="text-xs text-[var(--color-surface-300)] mt-1">
                  {results.length} campanha(s) ·{' '}
                  {results.reduce((s, r) => s + r.orders, 0)} pedido(s) no período ·{' '}
                  {brl(results.reduce((s, r) => s + r.revenue, 0))} faturado ·{' '}
                  <span
                    className={
                      results.reduce((s, r) => s + r.profit, 0) >= 0
                        ? 'text-emerald-400'
                        : 'text-red-400'
                    }
                  >
                    {brl(results.reduce((s, r) => s + r.profit, 0))} de lucro
                  </span>
                </p>
              </div>
              <button
                onClick={handleLearn}
                disabled={learning}
                className="btn-secondary text-xs py-2 px-3 shrink-0 disabled:opacity-50"
                title="Compara cada campanha com as vendas reais do período e grava o aprendizado"
              >
                {learning ? '⏳ Calculando…' : '📈 Atualizar aprendizado'}
              </button>
            </div>
            {learnMsg && (
              <p
                className={`text-xs mt-2 ${
                  learnMsg.tone === 'ok' ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {learnMsg.text}
              </p>
            )}
          </div>
        )}

        {/* Formulário */}
        {showForm && (
          <form onSubmit={handleCreate} className="card p-4 space-y-3">
            <p className="text-xs font-bold text-[var(--color-surface-400)] uppercase tracking-wider">
              Nova campanha
            </p>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ex.: Campanha de Natal 2026"
              aria-label="Nome da campanha"
              className="input-field text-sm"
              required
              maxLength={200}
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">Início</label>
                <input
                  type="date"
                  value={form.start_date}
                  aria-label="Data de início da campanha"
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                  className="input-field text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">Fim</label>
                <input
                  type="date"
                  value={form.end_date}
                  aria-label="Data de fim da campanha"
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  className="input-field text-sm"
                  required
                />
              </div>
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">Orçamento (R$)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.budget}
                  aria-label="Orçamento em reais"
                  onChange={(e) => setForm({ ...form, budget: e.target.value })}
                  className="input-field text-sm"
                />
              </div>
              <div className="sm:col-span-1 col-span-2">
                <label className="text-xs text-[var(--color-surface-300)]">Metas</label>
                <input
                  type="text"
                  value={form.goals}
                  onChange={(e) => setForm({ ...form, goals: e.target.value })}
                  placeholder="Ex.: 20 vendas, R$ 2.000"
                  aria-label="Metas da campanha"
                  className="input-field text-sm"
                />
              </div>
            </div>
            <button type="submit" disabled={saving} className="btn-primary text-sm">
              {saving ? 'Salvando...' : 'Criar campanha'}
            </button>
          </form>
        )}

        {/* Lista */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-32 skeleton rounded-xl" />
            ))}
          </div>
        ) : campaigns.length === 0 ? (
          <div className="card text-center py-10">
            <p className="text-4xl mb-2">🚀</p>
            <p className="text-sm text-[var(--color-surface-300)]">
              Nenhuma campanha ainda. Crie uma manualmente ou aprove uma oportunidade na
              Central Inteligente.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {campaigns.map((c) => {
              const progress = progressOf(c.id)
              const st = STATUS_LABELS[c.status]
              return (
                <article key={c.id} className="card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-white">{c.name}</h3>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border ${st.color}`}>
                          {st.label}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-surface-300)] mt-1">
                        {fmt(c.start_date)} → {fmt(c.end_date)}
                        {Number(c.budget) > 0 && (
                          <span className="text-[var(--color-surface-200)]">
                            {' '}
                            · orçamento {Number(c.budget).toLocaleString('pt-BR', {
                              style: 'currency',
                              currency: 'BRL'
                            })}
                          </span>
                        )}
                      </p>
                      {c.goals && (
                        <p className="text-xs text-[var(--color-surface-400)] mt-0.5">
                          🎯 {c.goals}
                        </p>
                      )}
                      {(() => {
                        const r = results.find((x) => x.campaign.id === c.id)
                        if (!r) return null
                        return (
                          <p className="text-xs text-[var(--color-surface-300)] mt-0.5">
                            📊 {r.orders} pedido(s) · {brl(r.revenue)} faturado ·{' '}
                            <span className={r.profit >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                              {brl(r.profit)} lucro
                            </span>
                            {r.roi !== null && <> · ROI {(r.roi * 100).toFixed(0)}%</>}
                            {' · '}
                            {r.ongoing ? (
                              <span className="text-blue-300">em andamento</span>
                            ) : (
                              <span className="text-[var(--color-surface-400)]">janela encerrada</span>
                            )}
                          </p>
                        )
                      })()}
                    </div>
                    <button
                      onClick={() => handleDelete(c)}
                      className="text-[11px] px-2 py-1 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
                      title="Excluir campanha"
                    >
                      ✕
                    </button>
                  </div>

                  {/* Progresso */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-[var(--color-surface-300)]">
                        Tarefas: {progress.done}/{progress.total}
                      </span>
                      <span className="text-[var(--color-surface-400)]">{progress.pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--color-surface-700)] overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all"
                        style={{ width: `${progress.pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Ações de status */}
                  <div className="flex flex-wrap gap-2 mt-3">
                    {c.status === 'planejada' && (
                      <button
                        onClick={() => changeStatus(c, 'ativa')}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                      >
                        ▶ Iniciar campanha
                      </button>
                    )}
                    {c.status === 'ativa' && (
                      <>
                        <button
                          onClick={() => changeStatus(c, 'concluida')}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                        >
                          ✓ Concluir
                        </button>
                        <button
                          onClick={() => changeStatus(c, 'cancelada')}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-surface-700)] border border-[var(--color-surface-500)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-600)] transition-colors"
                        >
                          Cancelar
                        </button>
                      </>
                    )}
                    {(c.status === 'concluida' || c.status === 'cancelada') && (
                      <button
                        onClick={() => changeStatus(c, 'planejada')}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-surface-700)] border border-[var(--color-surface-500)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-600)] transition-colors"
                      >
                        ↩ Reabrir
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
