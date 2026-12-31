import { useEffect, useState } from 'react'
import {
  getTasks,
  getCampaigns,
  createTask,
  updateTask,
  deleteTask,
  resetRecurringTasks,
  logAutomation,
  type Task,
  type TaskStatus,
  type TaskCategory,
  type TaskPriority,
  type Campaign
} from '../../lib/central'

const STATUS_TABS: Array<{ key: TaskStatus | 'todas'; label: string }> = [
  { key: 'todas', label: 'Todas' },
  { key: 'pendente', label: 'Pendentes' },
  { key: 'em_andamento', label: 'Em andamento' },
  { key: 'concluida', label: 'Concluídas' }
]

const CATEGORY_LABELS: Record<TaskCategory, string> = {
  pesquisa: 'Pesquisa',
  planejamento: 'Planejamento',
  producao: 'Produção',
  cadastro: 'Cadastro',
  marketing: 'Marketing',
  estoque: 'Estoque',
  prazo: 'Prazo',
  rotina: 'Rotina'
}

const PRIORITY_ORDER: Record<TaskPriority, number> = { alta: 0, media: 1, baixa: 2 }

function todayKey() {
  return new Date().toISOString().slice(0, 10)
}

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<TaskStatus | 'todas'>('todas')
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'todas'>('todas')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    title: '',
    description: '',
    due_date: '',
    priority: 'media' as TaskPriority,
    category: 'rotina' as TaskCategory,
    recurrence: 'nenhuma' as Task['recurrence'],
    campaign_id: ''
  })

  useEffect(() => {
    loadAll()
  }, [])

  async function loadAll() {
    try {
      const [t, c] = await Promise.all([
        getTasks(),
        getCampaigns().catch(() => [] as Campaign[])
      ])
      setTasks(t)
      setCampaigns(c)
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? `${err.message}. Verifique se a migration central_inteligente foi executada.`
          : 'Erro ao carregar tarefas.'
      )
    } finally {
      setLoading(false)
    }
  }

  async function changeStatus(task: Task, status: TaskStatus) {
    try {
      const updated = await updateTask(task.id, { status })
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)))
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao atualizar tarefa')
    }
  }

  async function handleDelete(task: Task) {
    if (!confirm(`Excluir a tarefa "${task.title}"?`)) return
    try {
      await deleteTask(task.id)
      setTasks((prev) => prev.filter((t) => t.id !== task.id))
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao excluir')
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) return
    try {
      setSaving(true)
      const created = await createTask({
        title: form.title.trim(),
        description: form.description.trim() || null,
        due_date: form.due_date || null,
        start_date: form.due_date || null,
        priority: form.priority,
        category: form.category,
        recurrence: form.recurrence,
        campaign_id: form.campaign_id || null,
        origin: 'manual',
        responsible: 'Você'
      })
      setTasks((prev) => [...prev, created])
      setShowForm(false)
      setForm({
        title: '',
        description: '',
        due_date: '',
        priority: 'media',
        category: 'rotina',
        recurrence: 'nenhuma',
        campaign_id: ''
      })
      setTab('todas')
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao criar tarefa')
    } finally {
      setSaving(false)
    }
  }

  async function handleResetWeek() {
    if (!confirm('Reiniciar o ciclo das tarefas semanais? As concluídas voltam a pendente.')) return
    try {
      await resetRecurringTasks()
      await logAutomation('reset_rotina_semanal', 'Ciclo reiniciado')
      await loadAll()
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao reiniciar ciclo')
    }
  }

  const filtered = tasks
    .filter((t) => {
      if (tab !== 'todas' && t.status !== tab) return false
      if (categoryFilter !== 'todas' && t.category !== categoryFilter) return false
      return true
    })
    .sort((a, b) => {
      // atrasadas primeiro, depois por data, depois por prioridade
      const ad = a.due_date ?? '9999-99-99'
      const bd = b.due_date ?? '9999-99-99'
      if (ad !== bd) return ad < bd ? -1 : 1
      return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
    })

  const tKey = todayKey()
  const overdueCount = tasks.filter(
    (t) =>
      (t.status === 'pendente' || t.status === 'em_andamento') &&
      t.due_date != null &&
      t.due_date < tKey
  ).length
  const recurringCount = tasks.filter((t) => t.recurrence === 'semanal').length

  return (
    <div className="min-h-screen pb-24">
      <header className="px-4 sm:px-6 pt-6 pb-1 max-w-4xl mx-auto flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">✅ Tarefas</h1>
          <p className="text-sm text-[var(--color-surface-300)] mt-1">
            Produção, estoque, divulgação, vendas e a rotina semanal da Axiom 3D.
            {overdueCount > 0 && (
              <span className="text-red-400 font-medium"> ⚠ {overdueCount} atrasada(s)</span>
            )}
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          {recurringCount > 0 && (
            <button
              onClick={handleResetWeek}
              className="btn-secondary text-xs py-2 px-3"
              title="Volta as tarefas recorrentes a pendente para o novo ciclo"
            >
              ↻ Reiniciar semana
            </button>
          )}
          <button
            onClick={() => setShowForm(!showForm)}
            className="btn-primary text-xs py-2 px-3"
          >
            {showForm ? 'Cancelar' : '+ Nova'}
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-4 mt-4">
        {error && (
          <div
            role="status"
            aria-live="polite"
            className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-sm text-amber-300"
          >
            {error}
          </div>
        )}

        {/* Formulário */}
        {showForm && (
          <form onSubmit={handleCreate} className="card p-4 space-y-3">
            <p className="text-xs font-bold text-[var(--color-surface-400)] uppercase tracking-wider">
              Nova tarefa
            </p>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ex.: Fotografar produtos novos"
              aria-label="Título da tarefa"
              className="input-field text-sm"
              required
              maxLength={200}
            />
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Descrição (opcional)"
              aria-label="Descrição da tarefa"
              className="input-field text-sm"
              rows={2}
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">Vencimento</label>
                <input
                  type="date"
                  value={form.due_date}
                  aria-label="Data de vencimento"
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">Prioridade</label>
                <select
                  value={form.priority}
                  aria-label="Prioridade da tarefa"
                  onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
                  className="input-field text-sm"
                >
                  <option value="baixa">Baixa</option>
                  <option value="media">Média</option>
                  <option value="alta">Alta</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">Categoria</label>
                <select
                  value={form.category}
                  aria-label="Categoria da tarefa"
                  onChange={(e) => setForm({ ...form, category: e.target.value as TaskCategory })}
                  className="input-field text-sm"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">Recorrência</label>
                <select
                  value={form.recurrence}
                  onChange={(e) =>
                    setForm({ ...form, recurrence: e.target.value as Task['recurrence'] })
                  }
                  className="input-field text-sm"
                >
                  <option value="nenhuma">Nenhuma</option>
                  <option value="diaria">Diária</option>
                  <option value="semanal">Semanal</option>
                  <option value="mensal">Mensal</option>
                </select>
              </div>
            </div>
            {campaigns.length > 0 && (
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">Campanha</label>
                <select
                  value={form.campaign_id}
                  onChange={(e) => setForm({ ...form, campaign_id: e.target.value })}
                  className="input-field text-sm"
                >
                  <option value="">— Nenhuma (tarefa avulsa) —</option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button type="submit" disabled={saving} className="btn-primary text-sm">
              {saving ? 'Salvando...' : 'Criar tarefa'}
            </button>
          </form>
        )}

        {/* Filtros */}
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                tab === t.key
                  ? 'bg-blue-600 text-white'
                  : 'bg-[var(--color-surface-800)] border border-[var(--color-surface-600)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)]'
              }`}
            >
              {t.label}
            </button>
          ))}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as TaskCategory | 'todas')}
            className="input-field text-xs py-1.5 px-2 w-auto ml-auto"
          >
            <option value="todas">Todas as categorias</option>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {/* Lista */}
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 skeleton rounded-xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="card text-center py-10">
            <p className="text-4xl mb-2">✅</p>
            <p className="text-sm text-[var(--color-surface-300)]">
              Nenhuma tarefa encontrada. Crie uma manualmente — em breve a IA gera
              automaticamente a partir de oportunidades aprovadas.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {filtered.map((t) => {
              const overdue =
                t.due_date != null &&
                t.due_date < tKey &&
                t.status !== 'concluida' &&
                t.status !== 'cancelada'
              const campaign = campaigns.find((c) => c.id === t.campaign_id)
              return (
                <li
                  key={t.id}
                  className={`card p-3.5 flex items-start gap-3 ${
                    overdue ? 'border-red-500/50' : ''
                  } ${t.status === 'concluida' ? 'opacity-60' : ''}`}
                >
                  {/* Ação de status */}
                  <button
                    onClick={() =>
                      changeStatus(t, t.status === 'pendente' ? 'em_andamento' : 'pendente')
                    }
                    title={t.status === 'pendente' ? 'Iniciar' : 'Voltar a pendente'}
                    className={`mt-0.5 w-5 h-5 rounded border-2 shrink-0 flex items-center justify-center text-[10px] transition-colors ${
                      t.status === 'concluida'
                        ? 'bg-emerald-500 border-emerald-500 text-white'
                        : t.status === 'em_andamento'
                        ? 'bg-blue-500/20 border-blue-500 text-blue-300'
                        : 'border-[var(--color-surface-400)] hover:border-blue-500'
                    }`}
                  >
                    {t.status === 'concluida' ? '✓' : t.status === 'em_andamento' ? '▶' : ''}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-sm font-medium ${
                          t.status === 'concluida'
                            ? 'text-[var(--color-surface-400)] line-through'
                            : 'text-white'
                        }`}
                      >
                        {t.title}
                      </span>
                      {t.recurrence !== 'nenhuma' && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30"
                          title="Tarefa recorrente"
                        >
                          ↻ {t.recurrence}
                        </span>
                      )}
                      {t.origin === 'ia' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--color-surface-700)] text-[var(--color-surface-300)]">
                          🤖 IA
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-[var(--color-surface-400)] flex-wrap">
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          t.priority === 'alta'
                            ? 'bg-red-500/15 text-red-400'
                            : t.priority === 'media'
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-[var(--color-surface-700)]'
                        }`}
                      >
                        {t.priority}
                      </span>
                      <span>{CATEGORY_LABELS[t.category]}</span>
                      {t.due_date && (
                        <span className={overdue ? 'text-red-400 font-semibold' : ''}>
                          vence {new Date(t.due_date + 'T12:00:00').toLocaleDateString('pt-BR')}
                          {overdue ? ' (atrasada)' : ''}
                        </span>
                      )}
                      {campaign && <span className="text-blue-400">🚀 {campaign.name}</span>}
                    </div>
                  </div>

                  {/* Controles */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {t.status !== 'concluida' && t.status !== 'cancelada' && (
                      <button
                        onClick={() => changeStatus(t, 'concluida')}
                        className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/40 transition-colors"
                        title="Concluir"
                      >
                        ✓ Concluir
                      </button>
                    )}
                    {t.status === 'concluida' && (
                      <button
                        onClick={() => changeStatus(t, 'pendente')}
                        className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-[var(--color-surface-700)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-600)] transition-colors"
                        title="Reabrir"
                      >
                        ↩ Reabrir
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(t)}
                      className="text-[11px] px-2 py-1 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors"
                      title="Excluir"
                    >
                      ✕
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
