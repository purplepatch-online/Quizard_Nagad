'use client'

import { useMemo, useState, useTransition } from 'react'
import { createAdminRule, deleteAdminRule, updateAdminRule } from '@/lib/adminAction'
import { normalizeEvent } from '@/lib/eventCatalog'
import RuleInformation from '@/components/Common/RuleInformation'

const value = (rule, ...keys) => keys.map((key) => rule?.[key]).find((item) => item !== undefined && item !== null) ?? ''

function toForm(rule) {
  const dateValue = (...keys) => {
    const raw = value(rule, ...keys)
    return raw ? String(raw).slice(0, 10) : ''
  }
  let theme = {}
  try { theme = JSON.parse(rule?.theme || '{}') } catch {}
  const roundXp = value(rule, 'round_xp', 'roundXp')
  return {
    bannerUrl: value(rule, 'banner_url', 'bannerUrl'),
    category: Array.isArray(rule?.category) ? rule.category.join(', ') : '',
    icon: normalizeEvent(rule || {}).icon, color: normalizeEvent(rule || {}).color, displayOrder: theme.order ?? '',
    questionSelectionMode: theme.questionSelectionMode || rule?.question_selection_mode || 'adaptive',
    events: value(rule, 'events'),
    eventType: value(rule, 'eventType', 'event_type'),
    round: value(rule, 'round'),
    questionSet: value(rule, 'question_set', 'questionSet'),
    passingScore: value(rule, 'passing_score', 'passingScore'),
    allocatedTime: value(rule, 'allocated_time', 'allocatedTime'),
    roundXp: roundXp === '' ? 10 : roundXp,
    status: value(rule, 'status') || 'active',
    language: value(rule, 'language'),
    sDate: dateValue('sdate', 'sDate'),
    eDate: dateValue('edate', 'eDate'),
    leaderboardDuration: value(rule, 'leaderboardDuration'),
    prize1: value(rule, 'prize1'),
    prize2: value(rule, 'prize2'),
    prize3: value(rule, 'prize3'),
    termsConditions: value(rule, 'termsConditions'),
    subscriptionPrice: value(rule, 'subscription_price', 'subscriptionPrice'),
    subscriptionCurrency: value(rule, 'subscription_currency', 'subscriptionCurrency') || 'BDT',
    subscriptionFrequency: value(rule, 'subscription_frequency', 'subscriptionFrequency') || 'WEEKLY',
    subscriptionServiceType: value(rule, 'subscription_service_type', 'subscriptionServiceType'),
  }
}

function Field({ label, name, form, setForm, type = 'text', multiline = false, ...props }) {
  const Control = multiline ? 'textarea' : 'input'
  return (
    <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-600">
      {label}
      <Control aria-label={label} {...props} {...(multiline ? { rows: 4 } : { type })} name={name} value={form[name]} onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none transition focus:border-indigo-500" />
    </label>
  )
}

export default function RulesStudio({ initialRules = [], initialError = null }) {
  const [rules, setRules] = useState(initialRules)
  const [creating, setCreating] = useState(false)
  const [selectedId, setSelectedId] = useState(initialRules[0]?.id ?? null)
  const [form, setForm] = useState(() => toForm(initialRules[0]))
  const [isPending, startTransition] = useTransition()
  const [isDeleting, setIsDeleting] = useState(false)
  const [message, setMessage] = useState(initialError ? { type: 'error', text: initialError } : null)
  const selectedRule = useMemo(() => rules.find((rule) => Number(rule.id) === Number(selectedId)), [rules, selectedId])

  function selectRule(rule) {
    setCreating(false)
    setSelectedId(rule.id)
    setForm(toForm(rule))
    setMessage(null)
  }

  function newTournament() {
    setCreating(true); setSelectedId(null); setMessage(null)
    setForm(toForm({ event_type: 'Tournament', status: 'inactive', round: 2, question_set: 60, passing_score: 30, allocated_time: 180, language: 'Bengali', leaderboardDuration: 'Weekly' }))
  }

  async function handleDelete() {
    if (!selectedRule || creating) return
    const name = selectedRule.events || `Rule #${selectedRule.id}`
    const confirmed = typeof window !== 'undefined'
      ? window.confirm(`Are you sure you want to delete tournament "${name}" (#${selectedRule.id})? This cannot be undone.`)
      : false
    if (!confirmed) return

    setMessage(null)
    setIsDeleting(true)
    try {
      const result = await deleteAdminRule(selectedRule.id)
      if (result?.error) {
        setMessage({ type: 'error', text: result.error })
        return
      }
      const remaining = rules.filter((rule) => Number(rule.id) !== Number(selectedRule.id))
      setRules(remaining)
      if (remaining.length > 0) {
        selectRule(remaining[0])
      } else {
        newTournament()
      }
      setMessage({ type: 'success', text: `Tournament "${name}" (#${selectedRule.id}) deleted successfully.` })
    } finally {
      setIsDeleting(false)
    }
  }

  function save(event) {
    event.preventDefault()
    if (!selectedRule && !creating) return
    setMessage(null)
    startTransition(async () => {
      const payload = {
        ...form,
        category: form.category.split(/[ ,]+/).filter(Boolean).map(Number),
        theme: JSON.stringify({icon: form.icon, color: form.color, questionSelectionMode: form.questionSelectionMode,...(form.displayOrder===''?{}:{order:Number(form.displayOrder)})}),
        questionSet: Number(form.questionSet),
        round: form.round === '' ? null : Number(form.round),
        passingScore: form.passingScore === '' ? null : Number(form.passingScore),
        allocatedTime: form.allocatedTime === '' ? null : Number(form.allocatedTime),
        subscriptionPrice: form.subscriptionPrice === '' ? null : Number(form.subscriptionPrice),
        sDate: form.sDate || null,
        eDate: form.eDate || null,
      }
      const result = creating ? await createAdminRule(payload) : await updateAdminRule(selectedRule.id, payload)
      if (result?.error) {
        setMessage({ type: 'error', text: result.error })
        return
      }
      setRules(current => creating ? [result.rule, ...current] : current.map(rule => Number(rule.id) === Number(result.id) ? result.rule : rule))
      selectRule(result.rule)
      setMessage({ type: 'success', text: `Rule #${result.id} saved successfully.` })
    })
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3">
        <button type="button" onClick={newTournament} disabled={isPending || isDeleting} className="w-full rounded-xl bg-indigo-600 px-3 py-3 text-sm font-bold text-white disabled:opacity-50">+ Create new tournament</button>
        <div className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-500">Quiz events ({rules.length})</div>
        {rules.map((rule) => (
          <button key={rule.id} type="button" disabled={isPending || isDeleting} onClick={() => selectRule(rule)} className={`w-full rounded-xl px-3 py-3 text-left transition ${Number(selectedId) === Number(rule.id) ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
            <div className="font-bold">{rule.events || `Rule #${rule.id}`}</div>
            <div className="mt-1 text-xs opacity-70">#{rule.id} · {rule.status || 'active'}</div>
          </button>
        ))}
        {rules.length === 0 && <p className="px-3 py-6 text-sm text-slate-500">No rules found.</p>}
      </aside>

      <form onSubmit={save} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
        {message && <div className={`rounded-xl border px-4 py-3 text-sm ${message.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{message.text}</div>}
        {!selectedRule && !creating ? <p className="text-slate-600">Select a quiz event to edit its rules.</p> : <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-xl font-black text-slate-900">{form.events || (creating ? 'New tournament' : `Rule #${selectedRule.id}`)}</h2>
              <p className="text-xs text-slate-500">{creating ? 'New tournament' : `Rule ID: ${selectedRule.id}`}</p>
            </div>
            <div className="flex items-center gap-2">
              {!creating && selectedRule && (
                <button
                  type="button"
                  disabled={isPending || isDeleting}
                  onClick={handleDelete}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                >
                  {isDeleting ? 'Deleting…' : 'Delete tournament'}
                </button>
              )}
              <button
                disabled={isPending || isDeleting}
                type="submit"
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {isPending ? 'Saving…' : creating ? 'Create tournament' : 'Save changes'}
              </button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Quiz name" name="events" required form={form} setForm={setForm} />
            <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-600">Gameplay<select value={form.eventType} onChange={e=>setForm(current=>({...current,eventType:e.target.value}))} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"><option>Tournament</option><option>Daily</option><option>Event</option></select></label>
            <Field label="Banner image URL or /path" name="bannerUrl" form={form} setForm={setForm} />
            <Field label="Question category IDs (comma separated; empty = all)" name="category" form={form} setForm={setForm} />
            <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-600">
              Question difficulty
              <select value={form.questionSelectionMode} onChange={event => setForm(current => ({...current, questionSelectionMode: event.target.value}))} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500">
                <option value="adaptive">Adapt to each player’s event rating</option>
                <option value="balanced">Same difficulty mix for everyone</option>
                <option value="random">Same mix without freshness priority</option>
              </select>
              <span className="font-normal text-slate-500">Adaptive and balanced modes favor newer questions. Use balanced for prizes ranked by raw score.</span>
            </label>
            <Field label="Display order (optional)" name="displayOrder" type="number" min="0" form={form} setForm={setForm} />
            <Field label="Icon" name="icon" form={form} setForm={setForm} />
            <Field label="Color" name="color" type="color" form={form} setForm={setForm} />
            <Field label="Language" name="language" form={form} setForm={setForm} />
            <Field label="Rounds per day" name="round" type="number" min="0" form={form} setForm={setForm} />
            <Field label="Question count" name="questionSet" type="number" min="1" max="1000" form={form} setForm={setForm} />
            <Field label="Passing score" name="passingScore" type="number" min="0" form={form} setForm={setForm} />
            <Field label="Time per round (seconds)" name="allocatedTime" type="number" min="0" form={form} setForm={setForm} />
            <Field label="XP per round" name="roundXp" type="number" min="0" form={form} setForm={setForm} />
            <Field label="Start date" name="sDate" type="date" form={form} setForm={setForm} />
            <Field label="End date" name="eDate" type="date" form={form} setForm={setForm} />
            <Field label="Leaderboard duration" name="leaderboardDuration" form={form} setForm={setForm} />
            <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-600">Status<select aria-label="Status" name="status" value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
          </div>
          <div className="grid gap-4 lg:grid-cols-3"><Field label="Daily prize (Prize 1 · Markdown)" name="prize1" multiline form={form} setForm={setForm} /><Field label="Weekly prize (Prize 2 · Markdown)" name="prize2" multiline form={form} setForm={setForm} /><Field label="Mega prize (Prize 3 · Markdown)" name="prize3" multiline form={form} setForm={setForm} /></div>
          <div className="grid gap-4 sm:grid-cols-3"><Field label="Subscription price" name="subscriptionPrice" type="number" min="0" step="0.01" form={form} setForm={setForm} /><Field label="Currency" name="subscriptionCurrency" form={form} setForm={setForm} /><Field label="Frequency" name="subscriptionFrequency" form={form} setForm={setForm} /></div>
          <Field label="Subscription service (blank = independent event subscription)" name="subscriptionServiceType" form={form} setForm={setForm} />
          <label className="flex flex-col gap-1.5 text-xs font-bold text-slate-600">Terms and conditions (Markdown)<textarea aria-label="Terms and conditions (Markdown)" name="termsConditions" value={form.termsConditions} onChange={(event) => setForm((current) => ({ ...current, termsConditions: event.target.value }))} rows={12} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500" /><span className="text-xs font-normal text-slate-500">Dynamic values: {'{{campaignPeriod}}'}, {'{{campaignStartDate}}'}, {'{{campaignEndDate}}'}, {'{{questionCount}}'}, {'{{duration}}'} seconds, {'{{roundsPerDay}}'}, {'{{xpPerRound}}'} XP, {'{{subscriptionPrice}}'}, {'{{subscriptionFrequency}}'}.</span></label>
          <section className="rounded-xl border border-slate-200 p-4"><h3 className="mb-4 text-sm font-bold text-slate-900">Information preview</h3><RuleInformation rule={form} /></section>
        </>}
      </form>
    </div>
  )
}
