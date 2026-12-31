import { useEffect, useMemo, useState } from 'react'
import {
  getEvents,
  ensureDefaultEvents,
  updateEvent,
  recalculateCampaignsForEvent,
  type CommercialEvent,
  type EventCategory
} from '../../lib/central'

const CATEGORY_LABELS: Record<EventCategory, { label: string; color: string }> = {
  cinema_series: { label: 'Cinema e séries', color: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  games: { label: 'Games', color: 'bg-blue-500/15 text-blue-300 border-blue-500/30' },
  anime_manga: { label: 'Anime e mangá', color: 'bg-pink-500/15 text-pink-300 border-pink-500/30' },
  futebol: { label: 'Futebol', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  esportes: { label: 'Esportes', color: 'bg-teal-500/15 text-teal-300 border-teal-500/30' },
  religioso: { label: 'Religioso', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  comercial: { label: 'Comercial', color: 'bg-blue-500/15 text-blue-300 border-blue-500/30' },
  regional: { label: 'Regional', color: 'bg-orange-500/15 text-orange-300 border-orange-500/30' },
  cultura_pop: { label: 'Cultura pop', color: 'bg-lime-500/15 text-lime-300 border-lime-500/30' },
  empresarial: { label: 'Empresarial', color: 'bg-sky-500/15 text-sky-300 border-sky-500/30' }
}

function daysUntil(dateStr: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(dateStr + 'T00:00:00')
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

export default function CalendarPage() {
  const [events, setEvents] = useState<CommercialEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [category, setCategory] = useState<EventCategory | 'todas'>('todas')
  // Edição de data (§10.7.1 — muda a data e recalcula campanhas vinculadas)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingDate, setEditingDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    loadEvents()
  }, [])

  async function handleSaveDate(id: string) {
    if (!editingDate) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await updateEvent(id, { start_date: editingDate })
      const recalc = await recalculateCampaignsForEvent(id)
      setNotice(
        recalc
          ? `Data atualizada — ${recalc.detail}`
          : 'Data do evento atualizada (sem campanha vinculada para recalcular).'
      )
      setEditingId(null)
      await loadEvents()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar o evento.')
    } finally {
      setSaving(false)
    }
  }

  async function loadEvents() {
    try {
      await ensureDefaultEvents().catch(() => false)
      const data = await getEvents()
      setEvents(data)
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? `${err.message}. Verifique se a migration central_inteligente foi executada no Supabase Dashboard.`
          : 'Erro ao carregar eventos.'
      )
    } finally {
      setLoading(false)
    }
  }

  const filtered = useMemo(
    () => (category === 'todas' ? events : events.filter((e) => e.category === category)),
    [events, category]
  )

  const grouped = useMemo(() => {
    const map = new Map<string, CommercialEvent[]>()
    for (const e of filtered) {
      const key = new Date(e.start_date + 'T12:00:00').toLocaleDateString('pt-BR', {
        month: 'long',
        year: 'numeric'
      })
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(e)
    }
    return Array.from(map.entries())
  }, [filtered])

  const usedCategories = useMemo(
    () => Array.from(new Set(events.map((e) => e.category))),
    [events]
  )

  return (
    <div className="min-h-screen pb-24">
      <header className="px-4 sm:px-6 pt-6 pb-1 max-w-4xl mx-auto">
        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">📅 Calendário</h1>
        <p className="text-sm text-[var(--color-surface-300)] mt-1">
          Datas comemorativas, lançamentos, eventos esportivos e oportunidades sazonais.
        </p>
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
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-sm text-emerald-300"
          >
            {notice}
          </div>
        )}

        {/* Filtro por categoria */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            onClick={() => setCategory('todas')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              category === 'todas'
                ? 'bg-blue-600 text-white'
                : 'bg-[var(--color-surface-800)] border border-[var(--color-surface-600)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)]'
            }`}
          >
            Todas ({events.length})
          </button>
          {usedCategories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                category === c
                  ? 'bg-blue-600 text-white'
                  : 'bg-[var(--color-surface-800)] border border-[var(--color-surface-600)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)]'
              }`}
            >
              {CATEGORY_LABELS[c].label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 skeleton rounded-xl" />
            ))}
          </div>
        ) : grouped.length === 0 ? (
          <div className="card text-center py-10">
            <p className="text-4xl mb-2">🗓️</p>
            <p className="text-sm text-[var(--color-surface-300)]">
              Nenhum evento encontrado para este filtro.
            </p>
          </div>
        ) : (
          grouped.map(([month, monthEvents]) => (
            <section key={month}>
              <h2 className="text-xs font-bold text-[var(--color-surface-400)] uppercase tracking-wider mb-2 px-1">
                {month}
              </h2>
              <div className="space-y-2">
                {monthEvents.map((e) => {
                  const days = daysUntil(e.start_date)
                  const cat = CATEGORY_LABELS[e.category]
                  return (
                    <div
                      key={e.id}
                      className="card flex items-center gap-4 p-3.5 hover:border-blue-500/40 transition-colors"
                    >
                      <div className="text-center shrink-0 w-14">
                        <p className="text-xl font-black text-white leading-none">
                          {new Date(e.start_date + 'T12:00:00').getDate()}
                        </p>
                        <p className="text-[10px] text-[var(--color-surface-400)] uppercase">
                          {new Date(e.start_date + 'T12:00:00').toLocaleDateString('pt-BR', {
                            month: 'short'
                          })}
                        </p>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{e.title}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border ${cat.color}`}
                          >
                            {cat.label}
                          </span>
                          <span className="text-[10px] text-[var(--color-surface-400)]">
                            fonte: {e.source}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2 justify-end">
                        {editingId === e.id ? (
                          <span className="flex items-center gap-1">
                            <input
                              type="date"
                              value={editingDate}
                              onChange={(ev) => setEditingDate(ev.target.value)}
                              aria-label="Nova data do evento"
                              className="input-field !w-auto !py-1 text-xs"
                            />
                            <button
                              onClick={() => handleSaveDate(e.id)}
                              disabled={saving || !editingDate}
                              aria-label="Salvar nova data"
                              className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
                            >
                              {saving ? '…' : 'Salvar'}
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              aria-label="Cancelar edição da data"
                              className="text-[11px] px-2 py-1 rounded-lg text-[var(--color-surface-300)] hover:bg-[var(--color-surface-700)] transition-colors"
                            >
                              ✕
                            </button>
                          </span>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setEditingId(e.id)
                                setEditingDate(e.start_date)
                                setNotice('')
                              }}
                              aria-label={`Editar data de ${e.title}`}
                              title="Editar data"
                              className="text-[11px] px-2 py-1 rounded-lg text-[var(--color-surface-300)] hover:bg-[var(--color-surface-700)] hover:text-white transition-colors"
                            >
                              ✏️
                            </button>
                            {days < 0 ? (
                              <span className="text-[11px] text-[var(--color-surface-400)]">passou</span>
                            ) : days === 0 ? (
                              <span className="text-xs font-bold text-emerald-400">hoje!</span>
                            ) : (
                              <span
                                className={`text-xs font-semibold ${
                                  days <= 7 ? 'text-amber-400' : 'text-[var(--color-surface-300)]'
                                }`}
                              >
                                {days} dia(s)
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
