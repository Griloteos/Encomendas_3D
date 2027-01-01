import { useEffect, useMemo, useState } from 'react'
import {
  getEvents,
  ensureDefaultEvents,
  updateEvent,
  recalculateCampaignsForEvent,
  getTasks,
  type CommercialEvent,
  type EventCategory,
  type Task
} from '../../lib/central'
import { getOrders } from '../../lib/storage'
import type { Order } from '../../lib/supabase'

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

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function daysUntil(dateStr: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(dateStr + 'T00:00:00')
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

/** Chave local 'yyyy-mm-dd' de um Date (sem UTC shift). */
function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function formatLong(key: string): string {
  return dateFromKey(key).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  })
}

function dateFromKey(key: string): Date {
  return new Date(key + 'T12:00:00')
}

type DayItem = { kind: 'encomenda' | 'tarefa' | 'evento'; label: string }

export default function CalendarPage() {
  const [events, setEvents] = useState<CommercialEvent[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [category, setCategory] = useState<EventCategory | 'todas'>('todas')
  // Edição de data (§10.7.1 — muda a data e recalcula campanhas vinculadas)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingDate, setEditingDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  // Visão mês (padrão) ou lista + navegação do grid
  const [view, setView] = useState<'mes' | 'lista'>('mes')
  const [cursor, setCursor] = useState(() => {
    const n = new Date()
    return new Date(n.getFullYear(), n.getMonth(), 1)
  })
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    loadData()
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
      await loadData()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar o evento.')
    } finally {
      setSaving(false)
    }
  }

  async function loadData() {
    try {
      await ensureDefaultEvents().catch(() => false)
      const [ev, tk, od] = await Promise.all([
        getEvents(),
        getTasks().catch(() => [] as Task[]),
        getOrders().catch(() => [] as Order[])
      ])
      setEvents(ev)
      setTasks(tk)
      setOrders(od)
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? `${err.message}. Verifique se a migration central_inteligente foi executada no Supabase Dashboard.`
          : 'Erro ao carregar o calendário.'
      )
    } finally {
      setLoading(false)
    }
  }

  const filtered = useMemo(
    () => (category === 'todas' ? events : events.filter((e) => e.category === category)),
    [events, category]
  )

  // Índices por dia para o grid do mês
  const eventsByDay = useMemo(() => {
    const m = new Map<string, CommercialEvent[]>()
    for (const e of filtered) {
      const k = e.start_date
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(e)
    }
    return m
  }, [filtered])

  const tasksByDay = useMemo(() => {
    const m = new Map<string, Task[]>()
    for (const t of tasks) {
      if (!t.due_date || t.status === 'concluida' || t.status === 'cancelada') continue
      if (!m.has(t.due_date)) m.set(t.due_date, [])
      m.get(t.due_date)!.push(t)
    }
    return m
  }, [tasks])

  const ordersByDay = useMemo(() => {
    const m = new Map<string, Order[]>()
    for (const o of orders) {
      if (!o.delivery_date || o.status === 'entregue') continue
      if (!m.has(o.delivery_date)) m.set(o.delivery_date, [])
      m.get(o.delivery_date)!.push(o)
    }
    return m
  }, [orders])

  // Índice combinado para as células do grid: o item de maior prioridade
  // (encomenda > tarefa > evento) define a cor do contorno e o texto do dia
  const itemsByDay = useMemo(() => {
    const m = new Map<string, DayItem[]>()
    const push = (key: string, item: DayItem) => {
      if (!m.has(key)) m.set(key, [])
      m.get(key)!.push(item)
    }
    for (const o of orders) {
      if (!o.delivery_date || o.status === 'entregue') continue
      push(o.delivery_date, {
        kind: 'encomenda',
        label: o.title || o.customer_name || 'Encomenda'
      })
    }
    for (const t of tasks) {
      if (!t.due_date || t.status === 'concluida' || t.status === 'cancelada') continue
      push(t.due_date, { kind: 'tarefa', label: t.title })
    }
    for (const e of filtered) {
      push(e.start_date, { kind: 'evento', label: e.title })
    }
    const order: Record<DayItem['kind'], number> = { encomenda: 0, tarefa: 1, evento: 2 }
    for (const list of m.values()) list.sort((a, b) => order[a.kind] - order[b.kind])
    return m
  }, [orders, tasks, filtered])

  // Grade do mês: células nulas no início/final para alinhar na semana
  const gridCells = useMemo(() => {
    const year = cursor.getFullYear()
    const month = cursor.getMonth()
    const first = new Date(year, month, 1)
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const cells: (string | null)[] = Array.from({ length: first.getDay() }, () => null)
    for (let d = 1; d <= daysInMonth; d++) cells.push(dayKey(new Date(year, month, d)))
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [cursor])

  const todayKey = dayKey(new Date())

  const selectedItems = useMemo(() => {
    if (!selected) return null
    return {
      events: eventsByDay.get(selected) ?? [],
      orders: ordersByDay.get(selected) ?? [],
      tasks: tasksByDay.get(selected) ?? []
    }
  }, [selected, eventsByDay, ordersByDay, tasksByDay])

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

  function moveMonth(delta: number) {
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1))
    setSelected(null)
  }

  function goToday() {
    const n = new Date()
    setCursor(new Date(n.getFullYear(), n.getMonth(), 1))
    setSelected(dayKey(n))
  }

  function describeDay(key: string): string {
    const parts: string[] = []
    const ev = eventsByDay.get(key)?.length ?? 0
    const od = ordersByDay.get(key)?.length ?? 0
    const tk = tasksByDay.get(key)?.length ?? 0
    if (ev) parts.push(`${ev} evento(s)`)
    if (od) parts.push(`${od} encomenda(s)`)
    if (tk) parts.push(`${tk} tarefa(s)`)
    return parts.length ? `${key}: ${parts.join(', ')}` : `${key}: sem itens`
  }

  return (
    <div className="min-h-screen pb-24">
      <header className="px-4 sm:px-6 pt-6 pb-1 max-w-5xl mx-auto">
        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">📅 Calendário</h1>
        <p className="text-sm text-[var(--color-surface-300)] mt-1">
          Datas comemorativas, lançamentos, eventos esportivos e oportunidades sazonais.
        </p>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-5 mt-4">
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

        {/* Alternância Mês / Lista + filtro de categoria */}
        <div className="flex items-center gap-3 flex-wrap">
          <div
            className="inline-flex rounded-lg border border-[var(--color-surface-600)] overflow-hidden"
            role="group"
            aria-label="Modo de visualização do calendário"
          >
            <button
              onClick={() => setView('mes')}
              aria-pressed={view === 'mes'}
              className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                view === 'mes'
                  ? 'bg-blue-600 text-white'
                  : 'bg-[var(--color-surface-800)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)]'
              }`}
            >
              🗓️ Mês
            </button>
            <button
              onClick={() => setView('lista')}
              aria-pressed={view === 'lista'}
              className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                view === 'lista'
                  ? 'bg-blue-600 text-white'
                  : 'bg-[var(--color-surface-800)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)]'
              }`}
            >
              📋 Lista
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar flex-1 min-w-0">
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
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 skeleton rounded-xl" />
            ))}
          </div>
        ) : view === 'mes' ? (
          /* ---------- VISÃO MÊS ---------- */
          <section
            className="card p-3 sm:p-4"
            aria-label="Calendário mensal"
            tabIndex={0}
            onKeyDown={(ev) => {
              // Setas direcionais navegam os meses quando o calendário está focado
              if (ev.key === 'ArrowLeft') {
                ev.preventDefault()
                moveMonth(-1)
              } else if (ev.key === 'ArrowRight') {
                ev.preventDefault()
                moveMonth(1)
              } else if (ev.key === 'Home') {
                ev.preventDefault()
                goToday()
              }
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <button
                onClick={() => moveMonth(-1)}
                aria-label="Mês anterior"
                title="Mês anterior (←)"
                className="px-3 py-2 rounded-lg text-base text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)] hover:text-white transition-colors"
              >
                ◀
              </button>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white">
                  {(() => {
                    const label = cursor.toLocaleDateString('pt-BR', {
                      month: 'long',
                      year: 'numeric'
                    })
                    return label.charAt(0).toUpperCase() + label.slice(1)
                  })()}
                </h2>
                <button
                  onClick={goToday}
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-600/15 border border-blue-500/40 text-blue-300 hover:bg-blue-600/25 transition-colors"
                >
                  Hoje
                </button>
              </div>
              <button
                onClick={() => moveMonth(1)}
                aria-label="Próximo mês"
                title="Próximo mês (→)"
                className="px-3 py-2 rounded-lg text-base text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)] hover:text-white transition-colors"
              >
                ▶
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 mb-1">
              {WEEKDAYS.map((d, i) => (
                <div
                  key={i}
                  className="text-center text-[10px] font-bold text-[var(--color-surface-400)] uppercase"
                >
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {gridCells.map((key, i) => {
                if (key === null) return <div key={`e${i}`} aria-hidden="true" />
                const items = itemsByDay.get(key) ?? []
                const top = items[0]
                const isToday = key === todayKey
                const isSelected = key === selected
                // Contorno colorido pelo tipo principal do dia (§ visual pedido)
                const edge = isSelected
                  ? 'border-blue-500 bg-blue-600/15'
                  : !top
                    ? 'border-transparent hover:bg-[var(--color-surface-800)]'
                    : top.kind === 'encomenda'
                      ? 'border-orange-500/70 bg-orange-500/[0.06] hover:border-orange-400'
                      : top.kind === 'tarefa'
                        ? 'border-emerald-500/70 bg-emerald-500/[0.06] hover:border-emerald-400'
                        : 'border-blue-500/70 bg-blue-500/[0.06] hover:border-blue-400'
                return (
                  <button
                    key={key}
                    onClick={() => setSelected(isSelected ? null : key)}
                    title={items.map((it) => `${it.kind}: ${it.label}`).join('\n')}
                    aria-label={describeDay(key)}
                    aria-pressed={isSelected}
                    className={`min-h-[84px] sm:min-h-[96px] rounded-lg border p-1.5 flex flex-col gap-1 transition-colors ${edge}`}
                  >
                    <span
                      className={`text-sm leading-none ${
                        isToday
                          ? 'font-black text-blue-300'
                          : 'font-bold text-[var(--color-surface-200)]'
                      }`}
                    >
                      {dateFromKey(key).getDate()}
                    </span>
                    {top && (
                      <span className="text-[10px] leading-tight text-left text-[var(--color-surface-300)] line-clamp-2 break-words">
                        {top.label}
                      </span>
                    )}
                    {items.length > 1 && (
                      <span className="text-[9px] font-semibold text-[var(--color-surface-400)] text-left mt-auto">
                        +{items.length - 1}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {/* Legenda — a cor do contorno do dia indica o tipo */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-[11px] text-[var(--color-surface-300)]">
              <span className="flex items-center gap-1.5">
                <i className="w-3 h-2.5 rounded-sm border-2 border-blue-500" /> Eventos
              </span>
              <span className="flex items-center gap-1.5">
                <i className="w-3 h-2.5 rounded-sm border-2 border-orange-500" /> Encomendas
              </span>
              <span className="flex items-center gap-1.5">
                <i className="w-3 h-2.5 rounded-sm border-2 border-emerald-500" /> Tarefas
              </span>
              <span className="text-[var(--color-surface-400)]">
                · clique no dia para ver tudo · setas ← → mudam o mês
              </span>
            </div>

            {/* Painel do dia selecionado */}
            {selected && selectedItems && (
              <div
                role="status"
                aria-live="polite"
                className="mt-3 pt-3 border-t border-[var(--color-surface-700)]"
              >
                <h3 className="text-xs font-bold text-[var(--color-surface-400)] uppercase tracking-wider mb-2 capitalize">
                  {formatLong(selected)}
                </h3>
                {selectedItems.events.length === 0 &&
                selectedItems.orders.length === 0 &&
                selectedItems.tasks.length === 0 ? (
                  <p className="text-sm text-[var(--color-surface-400)]">
                    Nada agendado para este dia.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedItems.events.map((e) => (
                      <li key={`ev-${e.id}`} className="flex items-center gap-2 text-sm">
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                        <span className="text-white truncate">{e.title}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded border bg-blue-500/10 text-blue-300 border-blue-500/30 shrink-0">
                          evento
                        </span>
                        <span className="text-[10px] text-[var(--color-surface-400)] shrink-0">
                          {CATEGORY_LABELS[e.category].label}
                        </span>
                      </li>
                    ))}
                    {selectedItems.orders.map((o) => (
                      <li key={`od-${o.id}`} className="flex items-center gap-2 text-sm">
                        <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                        <span className="text-white truncate">{o.title}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded border bg-orange-500/10 text-orange-300 border-orange-500/30 shrink-0">
                          encomenda
                        </span>
                        <span className="text-[10px] text-[var(--color-surface-400)] shrink-0">
                          {o.customer_name || o.status}
                        </span>
                      </li>
                    ))}
                    {selectedItems.tasks.map((t) => (
                      <li key={`tk-${t.id}`} className="flex items-center gap-2 text-sm">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="text-white truncate">{t.title}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded border bg-emerald-500/10 text-emerald-300 border-emerald-500/30 shrink-0">
                          tarefa
                        </span>
                        <span className="text-[10px] text-[var(--color-surface-400)] shrink-0">
                          {t.status === 'em_andamento' ? 'em andamento' : t.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        ) : grouped.length === 0 ? (
          <div className="card text-center py-10">
            <p className="text-4xl mb-2">🗓️</p>
            <p className="text-sm text-[var(--color-surface-300)]">
              Nenhum evento encontrado para este filtro.
            </p>
          </div>
        ) : (
          /* ---------- VISÃO LISTA (agrupada por mês) ---------- */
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
