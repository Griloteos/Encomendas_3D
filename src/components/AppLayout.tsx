import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { useAuth } from '../lib/auth'
import { subscribeUserToPush } from '../lib/push'

interface NavItem {
  to: string
  label: string
  icon: string
}

interface NavSection {
  title: string
  items: NavItem[]
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Principal',
    items: [
      { to: '/', label: 'Início', icon: '🏠' },
      { to: '/pedidos', label: 'Encomendas', icon: '📦' },
      { to: '/lembretes', label: 'Lembretes', icon: '📝' }
    ]
  },
  {
    title: 'Ferramentas',
    items: [
      { to: '/orcamento', label: 'Orçamento', icon: '📐' },
      { to: '/relatorio', label: 'Relatório', icon: '📋' },
      { to: '/notificacoes', label: 'Notificações', icon: '🔔' }
    ]
  },
  {
    title: 'Central Inteligente',
    items: [
      { to: '/central', label: 'Visão geral', icon: '🧠' },
      { to: '/central/calendario', label: 'Calendário', icon: '📅' },
      { to: '/central/oportunidades', label: 'Oportunidades', icon: '💡' },
      { to: '/central/tarefas', label: 'Tarefas', icon: '✅' },
      { to: '/central/campanhas', label: 'Campanhas', icon: '🚀' }
    ]
  }
]

function NavSections({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto">
      {NAV_SECTIONS.map((section) => (
        <div key={section.title}>
          <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-surface-400)]">
            {section.title}
          </p>
          <ul className="space-y-1">
            {section.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)] hover:text-white'
                    }`
                  }
                >
                  <span className="text-base leading-none">{item.icon}</span>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

export default function AppLayout() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [pushLoading, setPushLoading] = useState(false)

  async function handleEnablePush() {
    try {
      setPushLoading(true)
      await subscribeUserToPush()
      alert('Lembretes diários ativados com sucesso!')
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao ativar lembretes')
    } finally {
      setPushLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--color-surface-900)] text-[var(--color-surface-100)]">
      {/* ---------- Sidebar (desktop) ---------- */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col bg-[var(--color-surface-800)] border-r border-[var(--color-surface-600)] z-30">
        <div className="px-4 py-5 border-b border-[var(--color-surface-600)]">
          <p className="text-lg font-black tracking-tight text-white leading-none">AXIOM 3D</p>
          <p className="text-[11px] text-[var(--color-surface-300)] mt-1">Encomendas 3D</p>
        </div>

        <NavSections />

        <div className="px-3 py-4 border-t border-[var(--color-surface-600)] space-y-1">
          <button
            onClick={handleEnablePush}
            disabled={pushLoading}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)] hover:text-white transition-colors disabled:opacity-50"
            title="Ativar notificações push diárias às 08:00"
          >
            <span>🔔</span> {pushLoading ? 'Ativando...' : 'Ativar Push'}
          </button>
          <button
            onClick={() => signOut()}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)] hover:text-white transition-colors"
          >
            <span>↩️</span> Sair
          </button>
        </div>
      </aside>

      {/* ---------- Top bar (mobile) ---------- */}
      <div className="lg:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-[var(--color-surface-800)] border-b border-[var(--color-surface-600)]">
        <button
          onClick={() => setDrawerOpen(true)}
          className="p-2 -ml-2 rounded-lg text-[var(--color-surface-200)] hover:text-white hover:bg-[var(--color-surface-700)]"
          aria-label="Abrir menu"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <div className="text-center">
          <p className="text-sm font-black text-white leading-none">AXIOM 3D</p>
          <p className="text-[10px] text-[var(--color-surface-300)]">Encomendas 3D</p>
        </div>
        <button
          onClick={() => navigate('/')}
          className="p-2 -mr-2 rounded-lg text-[var(--color-surface-200)] hover:text-white hover:bg-[var(--color-surface-700)]"
          aria-label="Início"
        >
          🏠
        </button>
      </div>

      {/* ---------- Drawer (mobile) ---------- */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] flex flex-col bg-[var(--color-surface-800)] border-r border-[var(--color-surface-600)] shadow-2xl">
            <div className="px-4 py-5 border-b border-[var(--color-surface-600)] flex items-center justify-between">
              <div>
                <p className="text-lg font-black tracking-tight text-white leading-none">AXIOM 3D</p>
                <p className="text-[11px] text-[var(--color-surface-300)] mt-1">Encomendas 3D</p>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-2 -mr-2 rounded-lg text-[var(--color-surface-300)] hover:text-white hover:bg-[var(--color-surface-700)]"
                aria-label="Fechar menu"
              >
                ✕
              </button>
            </div>

            <NavSections onNavigate={() => setDrawerOpen(false)} />

            <div className="px-3 py-4 border-t border-[var(--color-surface-600)] space-y-1">
              <button
                onClick={handleEnablePush}
                disabled={pushLoading}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)] hover:text-white transition-colors disabled:opacity-50"
              >
                <span>🔔</span> {pushLoading ? 'Ativando...' : 'Ativar Push'}
              </button>
              <button
                onClick={() => signOut()}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)] hover:text-white transition-colors"
              >
                <span>↩️</span> Sair
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Content ---------- */}
      <main className="lg:pl-60">
        <Outlet />
      </main>
    </div>
  )
}
