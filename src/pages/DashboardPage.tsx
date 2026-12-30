import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { getOrders, getReminders } from '../lib/storage'
import { getTasks, getCampaigns, type Task, type Campaign } from '../lib/central'
import { type Order } from '../lib/supabase'
import { getDeadlineInfo } from '../utils/deadline'
import AlertsBanner from '../components/AlertsBanner'
import OrderCard from '../components/OrderCard'

const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']

export default function DashboardPage() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState<Order[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [pendingReminders, setPendingReminders] = useState(0)
  const [loading, setLoading] = useState(true)
  const [dbError, setDbError] = useState('')

  useEffect(() => {
    loadAll()
  }, [])

  async function loadAll() {
    try {
      const [o, r, t, c] = await Promise.all([
        getOrders(),
        getReminders(),
        getTasks().catch(() => [] as Task[]),
        getCampaigns().catch(() => [] as Campaign[])
      ])
      setOrders(o)
      setPendingReminders(r.filter((x) => !x.completed).length)
      setTasks(t)
      setCampaigns(c)
    } catch (err: unknown) {
      setDbError(err instanceof Error ? err.message : 'Erro ao carregar dados')
    } finally {
      setLoading(false)
    }
  }

  const today = new Date()
  const activeOrders = orders.filter((o) => o.status !== 'entregue')
  const lateOrders = activeOrders.filter((o) => {
    const info = getDeadlineInfo(o.delivery_date)
    return info.days < 0
  })
  const todayOrders = activeOrders.filter((o) => {
    const info = getDeadlineInfo(o.delivery_date)
    return info.days === 0
  })

  const todayKey = today.toISOString().slice(0, 10)
  const todayTasks = tasks
    .filter((t) => t.status !== 'concluida' && t.status !== 'cancelada' && t.due_date === todayKey)
    .slice(0, 8)
  const overdueTasks = tasks.filter(
    (t) =>
      t.status !== 'concluida' &&
      t.status !== 'cancelada' &&
      t.due_date != null &&
      t.due_date < todayKey
  ).length

  const activeCampaigns = campaigns.filter((c) => c.status === 'ativa' || c.status === 'planejada')

  const kpis = [
    { label: 'Pedidos ativos', value: activeOrders.length, icon: '📦', onClick: () => navigate('/pedidos') },
    { label: 'Entregas hoje', value: todayOrders.length, icon: '🚚', onClick: () => navigate('/pedidos') },
    { label: 'Atrasados', value: lateOrders.length, icon: '⚠️', danger: lateOrders.length > 0, onClick: () => navigate('/pedidos') },
    { label: 'Lembretes', value: pendingReminders, icon: '📝', onClick: () => navigate('/lembretes') },
    { label: 'Tarefas hoje', value: todayTasks.length, icon: '✅', onClick: () => navigate('/central/tarefas') },
    { label: 'Campanhas', value: activeCampaigns.length, icon: '🚀', onClick: () => navigate('/central/campanhas') }
  ]

  const quickActions = [
    { label: 'Nova encomenda', icon: '➕', to: '/pedidos/novo', primary: true },
    { label: 'Gerar orçamento', icon: '📐', to: '/orcamento' },
    { label: 'Central Inteligente', icon: '🧠', to: '/central' },
    { label: 'Ver relatório', icon: '📋', to: '/relatorio' }
  ]

  const recentOrders = activeOrders
    .slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 4)

  return (
    <div className="min-h-screen pb-24">
      {/* Saudação */}
      <header className="px-4 sm:px-6 pt-6 pb-2">
        <p className="text-sm text-[var(--color-surface-300)]">
          {WEEKDAYS[today.getDay()]}, {today.toLocaleDateString('pt-BR')}
        </p>
        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-0.5">
          Olá, Axiom 👋
        </h1>
        <p className="text-sm text-[var(--color-surface-300)] mt-1">
          Aqui está o resumo do seu negócio hoje.
        </p>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
        {dbError && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-400">
            {dbError}
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="card h-20 skeleton" />
              ))
            : kpis.map((k) => (
                <button
                  key={k.label}
                  onClick={k.onClick}
                  className="card text-left p-3 hover:border-blue-500/50 transition-colors cursor-pointer"
                >
                  <div className="text-lg leading-none">{k.icon}</div>
                  <div
                    className={`text-2xl font-black mt-1.5 ${
                      'danger' in k && k.danger ? 'text-red-400' : 'text-white'
                    }`}
                  >
                    {k.value}
                  </div>
                  <div className="text-[11px] text-[var(--color-surface-300)] uppercase tracking-wide">
                    {k.label}
                  </div>
                </button>
              ))}
        </div>

        {/* Alertas de prazo */}
        {!loading && activeOrders.length > 0 && (
          <AlertsBanner orders={orders} onSelectOrder={(o) => navigate(`/pedidos/${o.id}`)} />
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Tarefas de hoje */}
          <section className="lg:col-span-2 card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                ✅ Tarefas de hoje
              </h2>
              <button
                onClick={() => navigate('/central/tarefas')}
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                Ver todas →
              </button>
            </div>
            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-10 rounded-lg skeleton" />
                ))}
              </div>
            ) : todayTasks.length === 0 ? (
              <p className="text-sm text-[var(--color-surface-300)] py-4">
                Nenhuma tarefa para hoje. 🎉
                {overdueTasks > 0 && ` (${overdueTasks} atrasada(s) — veja em Tarefas)`}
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
                    <span className="text-[10px] uppercase tracking-wide text-[var(--color-surface-400)]">
                      {t.category}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Ações rápidas */}
          <section className="card p-4">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider mb-3">
              ⚡ Ações rápidas
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {quickActions.map((a) => (
                <button
                  key={a.label}
                  onClick={() => navigate(a.to)}
                  className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl text-xs font-semibold transition-colors border ${
                    a.primary
                      ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
                      : 'bg-[var(--color-surface-700)] border-[var(--color-surface-600)] text-[var(--color-surface-100)] hover:bg-[var(--color-surface-600)]'
                  }`}
                >
                  <span className="text-xl">{a.icon}</span>
                  {a.label}
                </button>
              ))}
            </div>

            {activeCampaigns.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[var(--color-surface-700)]">
                <p className="text-[11px] font-bold text-[var(--color-surface-400)] uppercase tracking-wider mb-2">
                  Campanhas ativas
                </p>
                {activeCampaigns.slice(0, 3).map((c) => (
                  <button
                    key={c.id}
                    onClick={() => navigate('/central/campanhas')}
                    className="w-full text-left text-sm px-3 py-2 rounded-lg bg-[var(--color-surface-700)] border border-[var(--color-surface-600)] mb-1.5 hover:bg-[var(--color-surface-600)] transition-colors"
                  >
                    <span className="text-blue-400">🚀</span>{' '}
                    <span className="text-[var(--color-surface-100)]">{c.name}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Últimas encomendas */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              📦 Encomendas recentes
            </h2>
            <button
              onClick={() => navigate('/pedidos')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Ver todas →
            </button>
          </div>
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-28 skeleton rounded-xl" />
              ))}
            </div>
          ) : recentOrders.length === 0 ? (
            <div className="card text-center py-8">
              <p className="text-sm text-[var(--color-surface-300)]">Nenhuma encomenda ativa.</p>
              <button
                onClick={() => navigate('/pedidos/novo')}
                className="mt-3 btn-primary text-sm inline-block"
              >
                Criar primeira encomenda
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {recentOrders.map((o) => (
                <OrderCard key={o.id} order={o} onSelect={(x) => navigate(`/pedidos/${x.id}`)} />
              ))}
            </div>
          )}
        </section>

        {/* Próximos eventos */}
        <section className="card p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              📅 Próximos eventos
            </h2>
            <button
              onClick={() => navigate('/central/calendario')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Ver calendário →
            </button>
          </div>
          <p className="text-sm text-[var(--color-surface-300)]">
            Consulte datas comemorativas, lançamentos e tendências na{' '}
            <button
              onClick={() => navigate('/central/calendario')}
              className="text-blue-400 hover:text-blue-300 font-medium"
            >
              Central Inteligente
            </button>
            .
          </p>
        </section>
      </div>
    </div>
  )
}
