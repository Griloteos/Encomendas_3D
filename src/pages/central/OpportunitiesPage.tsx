import { useEffect, useState } from 'react'
import {
  getOpportunities,
  createOpportunity,
  updateOpportunity,
  deleteOpportunity,
  logAutomation,
  runCentralAnalyze,
  generateCampaignFromOpportunity,
  getCampaigns,
  testCentralLlm,
  type Opportunity,
  type OpportunityStatus
} from '../../lib/central'

const CRITERIA: Array<{ key: string; label: string; weight: number }> = [
  { key: 'procura', label: 'Potencial de procura', weight: 30 },
  { key: 'margem', label: 'Margem de lucro', weight: 25 },
  { key: 'producao', label: 'Facilidade de produção', weight: 15 },
  { key: 'alcance', label: 'Alcance do público', weight: 15 },
  { key: 'tempo', label: 'Tempo disponível', weight: 15 }
]

const STATUS_TABS: Array<{ key: OpportunityStatus; label: string }> = [
  { key: 'analise', label: 'Em análise' },
  { key: 'aprovada', label: 'Aprovadas' },
  { key: 'rejeitada', label: 'Rejeitadas' }
]

function scoreColor(score: number): string {
  if (score >= 80) return 'text-emerald-400 border-emerald-500'
  if (score >= 60) return 'text-blue-400 border-blue-500'
  if (score >= 40) return 'text-amber-400 border-amber-500'
  return 'text-red-400 border-red-500'
}

export default function OpportunitiesPage() {
  const [opps, setOpps] = useState<Opportunity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<OpportunityStatus>('analise')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ description: '', notes: '', score: 50, products: '' })
  const [saving, setSaving] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [analyzeMsg, setAnalyzeMsg] = useState('')
  const [planMsg, setPlanMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)
  const [pendingGen, setPendingGen] = useState<Opportunity[]>([])
  const [generating, setGenerating] = useState(false)

  async function handleAnalyze() {
    try {
      setAnalyzing(true)
      setAnalyzeMsg('')
      const created = await runCentralAnalyze()
      setAnalyzeMsg(
        created > 0
          ? `${created} nova(s) oportunidade(s) encontrada(s)`
          : 'Nada novo — todos os eventos já foram analisados (use 🧪 LLM para validar o modelo)'
      )
      await loadOpps()
    } catch (err: unknown) {
      setAnalyzeMsg(err instanceof Error ? err.message : 'Erro ao analisar')
    } finally {
      setAnalyzing(false)
    }
  }

  const [testingLlm, setTestingLlm] = useState(false)

  async function handleTestLlm() {
    try {
      setTestingLlm(true)
      setAnalyzeMsg('')
      const t = await testCentralLlm()
      if (!t.configured) {
        setAnalyzeMsg('❌ LLM não configurada — crie o segredo LLM_API_KEY no Supabase')
      } else if (t.ok) {
        setAnalyzeMsg(
          `✅ LLM OK (${t.model}) — score ${t.score}/100 em "${t.event}". ${
            t.notes?.[0] ?? ''
          }`.trim()
        )
      } else {
        setAnalyzeMsg(`⚠️ LLM configurada mas falhou: ${t.error}`)
      }
    } catch (err: unknown) {
      setAnalyzeMsg(err instanceof Error ? err.message : 'Erro ao testar a LLM')
    } finally {
      setTestingLlm(false)
    }
  }

  useEffect(() => {
    loadOpps()
  }, [])

  async function loadOpps() {
    try {
      const list = await getOpportunities()
      setOpps(list)
      // Recuperação: oportunidades aprovadas sem campanha vinculada (ex.: aprovadas
      // antes da Fase 7 ou quando a geração falhou) — §3.1
      try {
        const campaigns = await getCampaigns()
        const withCampaign = new Set(
          campaigns.map((c) => c.opportunity_id).filter(Boolean)
        )
        setPendingGen(
          list.filter((o) => o.status === 'aprovada' && !withCampaign.has(o.id))
        )
      } catch {
        setPendingGen([])
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? `${err.message}. Verifique se a migration central_inteligente foi executada.`
          : 'Erro ao carregar oportunidades.'
      )
    } finally {
      setLoading(false)
    }
  }

  async function setStatus(id: string, status: OpportunityStatus) {
    try {
      const updated = await updateOpportunity(id, { status })
      setOpps((prev) => prev.map((o) => (o.id === id ? updated : o)))
      await logAutomation(
        `oportunidade_${status}`,
        updated.description.slice(0, 80)
      )

      // Fase 7: ao aprovar, gera campanha + plano de tarefas automaticamente
      if (status === 'aprovada') {
        try {
          const plan = await generateCampaignFromOpportunity(updated)
          setPendingGen((prev) => prev.filter((o) => o.id !== id))
          setPlanMsg({
            tone: 'ok',
            text: plan.reused
              ? `Campanha existente vinculada: ${plan.campaign.name}`
              : `🚀 Campanha "${plan.campaign.name}" criada com ${plan.tasks.length} tarefas encadeadas — veja em Campanhas e Tarefas`
          })
        } catch (genErr: unknown) {
          setPlanMsg({
            tone: 'warn',
            text: `Oportunidade aprovada, mas a geração da campanha falhou: ${
              genErr instanceof Error ? genErr.message : 'erro desconhecido'
            }`
          })
        }
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao atualizar')
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Descartar esta oportunidade?')) return
    try {
      await deleteOpportunity(id)
      setOpps((prev) => prev.filter((o) => o.id !== id))
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao excluir')
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!form.description.trim()) return
    try {
      setSaving(true)
      const created = await createOpportunity({
        description: form.description.trim(),
        notes: form.notes.trim() || null,
        score: Math.max(0, Math.min(100, Number(form.score))),
        suggested_products: form.products
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean),
        origin: 'manual',
        status: 'analise'
      })
      setOpps((prev) => [created, ...prev])
      setShowForm(false)
      setForm({ description: '', notes: '', score: 50, products: '' })
      setTab('analise')
      await logAutomation('oportunidade_manual', created.description.slice(0, 80))
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao criar oportunidade')
    } finally {
      setSaving(false)
    }
  }

  async function handleGeneratePending() {
    if (pendingGen.length === 0) return
    setGenerating(true)
    let ok = 0
    let fail = 0
    for (const opp of pendingGen) {
      try {
        await generateCampaignFromOpportunity(opp)
        ok++
      } catch {
        fail++
      }
    }
    setGenerating(false)
    setPlanMsg({
      tone: fail === 0 ? 'ok' : 'warn',
      text:
        fail === 0
          ? `🚀 ${ok} campanha(s) gerada(s) com plano de tarefas — veja em Campanhas`
          : `${ok} campanha(s) gerada(s), ${fail} falha(ram) — tente novamente`
    })
    await loadOpps()
  }

  const visible = opps.filter((o) => o.status === tab)

  return (
    <div className="min-h-screen pb-24">
      <header className="px-4 sm:px-6 pt-6 pb-1 max-w-4xl mx-auto flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            💡 Oportunidades
          </h1>
          <p className="text-sm text-[var(--color-surface-300)] mt-1">
            Pontuação de 0 a 100: procura (30%), margem (25%), produção (15%), alcance (15%) e
            tempo (15%).
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            onClick={handleTestLlm}
            disabled={testingLlm}
            className="btn-secondary text-xs py-2 px-3 disabled:opacity-50"
            title="Testa a conexão com a LLM (Gemini/OpenAI) usando 1 evento real"
          >
            {testingLlm ? '⏳ Testando…' : '🧪 LLM'}
          </button>
          <button
            onClick={handleAnalyze}
            disabled={analyzing}
            className="btn-secondary text-xs py-2 px-3 disabled:opacity-50"
            title="Roda a IA sobre os eventos futuros e sugere novas oportunidades"
          >
            {analyzing ? '⏳ Analisando…' : '🧠 Analisar agora'}
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="btn-primary text-xs py-2 px-3 shrink-0"
          >
            {showForm ? 'Cancelar' : '+ Nova'}
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-5 mt-4">
        {analyzeMsg && (
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg text-sm text-blue-300 flex items-center justify-between gap-3">
            <span>{analyzeMsg}</span>
            <button onClick={() => setAnalyzeMsg('')} className="text-blue-400 hover:text-white">
              ✕
            </button>
          </div>
        )}
        {pendingGen.length > 0 && (
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg text-sm text-blue-200 flex items-center justify-between gap-3">
            <span>
              🚀 {pendingGen.length} oportunidade(s) aprovada(s) ainda sem campanha —
              gerar o plano de tarefas agora?
            </span>
            <button
              onClick={handleGeneratePending}
              disabled={generating}
              className="btn-primary text-xs py-1.5 px-3 shrink-0 disabled:opacity-50"
            >
              {generating ? '⏳ Gerando…' : 'Gerar campanhas'}
            </button>
          </div>
        )}
        {planMsg && (
          <div
            className={`p-3 rounded-lg text-sm flex items-center justify-between gap-3 border ${
              planMsg.tone === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
            }`}
          >
            <span>{planMsg.text}</span>
            <button onClick={() => setPlanMsg(null)} className="opacity-70 hover:opacity-100">
              ✕
            </button>
          </div>
        )}
        {error && (
          <div
            role="status"
            aria-live="polite"
            className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-sm text-amber-300"
          >
            {error}
          </div>
        )}

        {/* Formulário manual */}
        {showForm && (
          <form onSubmit={handleCreate} className="card p-4 space-y-3">
            <p className="text-xs font-bold text-[var(--color-surface-400)] uppercase tracking-wider">
              Nova oportunidade (manual)
            </p>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Ex.: Porta-troféus para times do Brasileirão"
              aria-label="Descrição da oportunidade"
              className="input-field text-sm"
              required
              maxLength={500}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">
                  Pontuação: <strong className="text-white">{form.score}</strong>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={form.score}
                  onChange={(e) => setForm({ ...form, score: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                  aria-label="Pontuação de 0 a 100"
                />
              </div>
              <div>
                <label className="text-xs text-[var(--color-surface-300)]">
                  Produtos sugeridos (separados por vírgula)
                </label>
                <input
                  type="text"
                  value={form.products}
                  onChange={(e) => setForm({ ...form, products: e.target.value })}
                  placeholder="chaveiro, bandeija"
              aria-label="Produtos sugeridos separados por vírgula"
                  className="input-field text-sm"
                />
              </div>
            </div>
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Justificativa / observações (ex.: margem pode ser baixa, evento muito próximo...)"
              aria-label="Justificativas e observações"
              className="input-field text-sm"
              rows={2}
            />
            <button type="submit" disabled={saving} className="btn-primary text-sm">
              {saving ? 'Salvando...' : 'Salvar oportunidade'}
            </button>
          </form>
        )}

        {/* Abas de status */}
        <div className="flex gap-2">
          {STATUS_TABS.map((t) => {
            const count = opps.filter((o) => o.status === t.key).length
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === t.key
                    ? 'bg-blue-600 text-white'
                    : 'bg-[var(--color-surface-800)] border border-[var(--color-surface-600)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-700)]'
                }`}
              >
                {t.label} ({count})
              </button>
            )
          })}
        </div>

        {/* Lista */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-40 skeleton rounded-xl" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="card text-center py-10">
            <p className="text-4xl mb-2">💡</p>
            <p className="text-sm text-[var(--color-surface-300)]">
              {tab === 'analise'
                ? 'Nenhuma oportunidade em análise. A IA preencherá esta lista quando a fase de automação (Fase 2) estiver ativa — até lá, você pode cadastrar manualmente.'
                : 'Nada aqui ainda.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((o) => (
              <article key={o.id} className="card p-4">
                <div className="flex gap-4">
                  {/* Score */}
                  <div
                    className={`w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center shrink-0 ${scoreColor(
                      o.score
                    )}`}
                  >
                    <span className="text-xl font-black leading-none">{o.score}</span>
                    <span className="text-[9px] uppercase opacity-70">/100</span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-white">{o.description}</h3>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--color-surface-700)] border border-[var(--color-surface-600)] text-[var(--color-surface-300)] shrink-0">
                        {o.origin === 'ia' ? '🤖 IA' : '✋ manual'}
                      </span>
                    </div>

                    {/* Critérios */}
                    {o.score_breakdown && Object.keys(o.score_breakdown).length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 mt-2">
                        {CRITERIA.filter((c) => o.score_breakdown[c.key] !== undefined).map((c) => (
                          <div key={c.key} className="flex items-center gap-2 text-[11px]">
                            <span className="text-[var(--color-surface-300)] w-32 truncate">
                              {c.label} ({c.weight}%)
                            </span>
                            <div className="flex-1 h-1.5 rounded-full bg-[var(--color-surface-700)] overflow-hidden">
                              <div
                                className="h-full bg-blue-500 rounded-full"
                                style={{ width: `${o.score_breakdown[c.key]}%` }}
                              />
                            </div>
                            <span className="text-[var(--color-surface-200)] w-6 text-right">
                              {o.score_breakdown[c.key]}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {o.suggested_products.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {o.suggested_products.map((p) => (
                          <span
                            key={p}
                            className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    )}

                    {o.notes && (
                      <p className="text-xs text-amber-300/90 mt-2 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">
                        🤖 {o.notes}
                      </p>
                    )}

                    {/* Ações */}
                    <div className="flex flex-wrap gap-2 mt-3">
                      {o.status === 'analise' && (
                        <>
                          <button
                            onClick={() => setStatus(o.id, 'aprovada')}
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                          >
                            ✓ Aprovar
                          </button>
                          <button
                            onClick={() => setStatus(o.id, 'rejeitada')}
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-surface-700)] border border-[var(--color-surface-500)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-600)] transition-colors"
                          >
                            ✗ Rejeitar
                          </button>
                        </>
                      )}
                      {o.status === 'aprovada' && (
                        <button
                          onClick={() => setStatus(o.id, 'analise')}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-surface-700)] border border-[var(--color-surface-500)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-600)] transition-colors"
                        >
                          ↩ Voltar para análise
                        </button>
                      )}
                      {o.status === 'rejeitada' && (
                        <button
                          onClick={() => setStatus(o.id, 'analise')}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--color-surface-700)] border border-[var(--color-surface-500)] text-[var(--color-surface-200)] hover:bg-[var(--color-surface-600)] transition-colors"
                        >
                          ↩ Reavaliar
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(o.id)}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        Descartar
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
