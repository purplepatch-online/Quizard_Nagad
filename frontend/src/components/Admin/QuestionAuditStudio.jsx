'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { adminQuestionHref } from '@/lib/adminQuestionQuery'
import { getQuestionPresentation } from '@/utils/questionPresentation'
import { AlertCircle, Check, ChevronLeft, ChevronRight, Edit3, FileJson, Filter, MoreHorizontal, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import {
  bulkCreateAdminQuestions,
  bulkModerateAdminQuestions,
  createAdminQuestion,
  deleteAdminQuestion,
  updateAdminQuestion,
  updateAdminQuestionStatus,
} from '@/lib/adminAction'

const emptyForm = {
  question: '', option1: '', option2: '', option3: '', option4: '', explanation: '',
  answer: 'Option1', categoryId: '', companyId: 15, status: 'pending',
  timeAllocated: 30, weightage: '2', optionsNumber: 4,
}

const statusTone = {
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  inactive: 'border-slate-300 bg-slate-100 text-slate-600',
  pending: 'border-amber-200 bg-amber-50 text-amber-700',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
}

const getDhakaDateTimeLocal = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

const BULK_QUESTION_LIMIT = 1000
const bulkExample = JSON.stringify({ questions: [{
  question: 'প্রশ্নের লেখা',
  options_nub: 4,
  option1: 'বিকল্প ক',
  option2: 'বিকল্প খ',
  option3: 'বিকল্প গ',
  option4: 'বিকল্প ঘ',
  ans: 'option2',
  explanation: 'সঠিক উত্তরের সংক্ষিপ্ত ব্যাখ্যা ও সূত্র লিখুন।',
  category_id: 46,
  status: 'pending',
  time_allocated: 10,
  weightage: 2,
}] }, null, 2)

function normalizeBulkAnswer(value) {
  const answer = String(value ?? '').trim().toLowerCase().replace(/\s+/g, '')
  const match = answer.match(/^(?:option)?([1-4])$/) || answer.match(/^([a-d])$/)
  if (!match) return null
  return `option${/^[1-4]$/.test(match[1]) ? match[1] : match[1].charCodeAt(0) - 96}`
}

function validateBulkQuestions(raw, defaults) {
  let parsed
  try { parsed = JSON.parse(raw) } catch (error) { return { questions: [], errors: [`Invalid JSON: ${error.message}`] } }
  const rows = Array.isArray(parsed) ? parsed : parsed?.questions
  if (!Array.isArray(rows)) return { questions: [], errors: ['JSON must be a question array or an object with a questions array.'] }
  if (!rows.length) return { questions: [], errors: ['Add at least one question to the JSON.'] }
  if (rows.length > BULK_QUESTION_LIMIT) return { questions: [], errors: [`A batch can contain at most ${BULK_QUESTION_LIMIT.toLocaleString()} questions.`] }

  const questions = []
  const errors = []
  rows.forEach((item, index) => {
    const row = index + 1
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`Row ${row}: each question must be a JSON object.`)
      return
    }
    let question = String(item.question ?? item.text ?? '').trim()
    const optionCount = Number(item.options_nub ?? item.optionsNumber ?? 4)
    const options = [1, 2, 3, 4].map((number) => String(item[`option${number}`] ?? '').trim())
    const answer = normalizeBulkAnswer(item.ans ?? item.answer)
    const explanation = String(item.explanation ?? '').trim()
    const categoryId = Number(item.category_id ?? item.categoryId ?? defaults.categoryId)
    const companyId = Number(item.company_id ?? item.companyId ?? 15)
    const timeAllocated = Number(item.time_allocated ?? item.timeAllocated ?? defaults.timeAllocated)
    const status = String(item.status ?? defaults.status).trim().toLowerCase()
    const scheduledAt = String(item.scheduled_at ?? item.scheduledAt ?? defaults.scheduledAt ?? '').trim()
    const weightage = item.weightage ?? 2
    const rowErrors = []

    if (item.image_url ?? item.imageUrl) {
      const imageUrl = String(item.image_url ?? item.imageUrl).trim()
      try {
        const url = new URL(imageUrl)
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error()
        if (!question.includes('![')) {
          const caption = String(item.image_caption ?? item.imageCaption ?? 'Question image').replace(/[\[\]\r\n]/g, ' ').trim()
          question = `![${caption}](${url.toString()})\n\n${question}`
        }
      } catch { rowErrors.push('image_url must be a valid HTTP or HTTPS URL.') }
    }
    if (!question) rowErrors.push('question is required.')
    if (![2, 4].includes(optionCount)) rowErrors.push('options_nub must be 2 or 4.')
    for (let index = 0; index < optionCount; index += 1) if (!options[index]) rowErrors.push(`option${index + 1} is required.`)
    const requiredOptions = options.slice(0, optionCount).filter(Boolean)
    if (new Set(requiredOptions.map((option) => option.toLocaleLowerCase())).size !== requiredOptions.length) rowErrors.push('Options must be distinct.')
    if (!answer) rowErrors.push('ans must be option1–option4 or A–D.')
    else if (Number(answer.slice(-1)) > optionCount) rowErrors.push(`ans must point to one of the ${optionCount} options.`)
    if (!explanation) rowErrors.push('explanation is required.')
    if (!Number.isSafeInteger(categoryId) || categoryId < 1) rowErrors.push('category_id must be a positive integer.')
    if (!Number.isSafeInteger(companyId) || companyId < 1) rowErrors.push('company_id must be a positive integer.')
    if (!Number.isInteger(timeAllocated) || timeAllocated < 1 || timeAllocated > 3600) rowErrors.push('time_allocated must be between 1 and 3,600.')
    if (!['pending', 'approved', 'rejected'].includes(status)) rowErrors.push('status must be pending, approved, or rejected.')
    if (scheduledAt && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(scheduledAt)) rowErrors.push('scheduled_at must be a local date and time in YYYY-MM-DDTHH:mm format (Asia/Dhaka).')
    if (!(typeof weightage === 'number' && Number.isFinite(weightage) && weightage > 0) && !(Array.isArray(weightage) && weightage.length && weightage.every((value) => typeof value === 'number' && Number.isFinite(value)))) rowErrors.push('weightage must be a positive number or an array of numbers.')
    if (rowErrors.length) {
      errors.push(...rowErrors.map((error) => `Row ${row}: ${error}`))
      return
    }

    questions.push({
      question, options_nub: optionCount,
      option1: options[0], option2: options[1], option3: options[2] || null, option4: options[3] || null,
      ans: answer, explanation, category_id: categoryId, company_id: companyId,
      status, time_allocated: timeAllocated, weightage, scheduled_at: scheduledAt || null,
    })
  })
  return { questions, errors }
}

const formatDate = (value) => {
  if (!value) return '—'
  const raw = String(value)
  const hasTimezone = raw.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(raw)
  const date = new Date(hasTimezone ? raw : `${raw.replace(' ', 'T')}+06:00`)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' }).format(date)
}

export default function QuestionAuditStudio({ initialQuestions = [], initialTotal = 0, initialExplanationCoverage = null, initialQuery = { page: 1, pageSize: 20, search: '', status: '', eventId: '', categoryId: '', level: '' }, initialError = '', events = [], categories = [] }) {
  const router = useRouter()
  const questions = initialQuestions
  const total = initialTotal
  const explanationCoverage = initialExplanationCoverage
  const { page, pageSize, ...filters } = initialQuery
  const [draftFilters, setDraftFilters] = useState(filters)
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [bulkCategoryId, setBulkCategoryId] = useState(() => String(categories.find((category) => category.name === 'কানআন থেকে গাজা')?.id ?? 40))
  const [bulkStatus, setBulkStatus] = useState('approved')
  const [bulkTimeAllocated, setBulkTimeAllocated] = useState('10')
  const [bulkScheduledAt, setBulkScheduledAt] = useState(getDhakaDateTimeLocal)
  const [bulkPreview, setBulkPreview] = useState(null)
  const [message, setMessage] = useState(initialError ? { type: 'error', text: initialError } : null)
  const [isPending, startTransition] = useTransition()
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false)

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const loadQuestions = (nextFilters = filters, nextPage = page, nextSize = pageSize) => {
    const href = adminQuestionHref({ ...nextFilters, page: nextPage, pageSize: nextSize })
    startTransition(() => {
      if (href === adminQuestionHref(initialQuery)) router.refresh()
      else router.push(href, { scroll: false })
    })
  }

  const applyFilters = (event) => {
    event.preventDefault()
    loadQuestions(draftFilters, 1)
  }

  const clearFilters = () => {
    const next = { search: '', status: '', eventId: '', categoryId: '', level: '' }
    setDraftFilters(next)
    loadQuestions(next, 1)
  }

  const openCreate = () => {
    setForm({ ...emptyForm, eventId: filters.eventId })
    setEditingId(null)
    setModalOpen(true)
  }

  const openBulkAdd = () => {
    setBulkCategoryId(filters.categoryId || '40')
    setBulkStatus('approved')
    setBulkTimeAllocated('10')
    setBulkScheduledAt(getDhakaDateTimeLocal())
    setBulkText('')
    setBulkPreview(null)
    setBulkOpen(true)
  }

  const readBulkFile = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      setBulkPreview({ questions: [], errors: ['JSON file must be 10 MB or smaller.'] })
      event.target.value = ''
      return
    }
    setBulkText(await file.text())
    setBulkPreview(null)
    event.target.value = ''
  }

  const previewBulk = () => {
    const result = validateBulkQuestions(bulkText, {
      categoryId: Number(bulkCategoryId),
      status: bulkStatus,
      timeAllocated: Number(bulkTimeAllocated),
      scheduledAt: bulkScheduledAt,
    })
    setBulkPreview(result)
  }

  const submitBulk = () => {
    if (!bulkPreview || bulkPreview.errors.length || !bulkPreview.questions.length) return
    setMessage(null)
    startTransition(async () => {
      const result = await bulkCreateAdminQuestions(bulkPreview.questions)
      if (result?.error) {
        const details = result.rowErrors?.slice(0, 5).map((item) => `Row ${item.row}: ${item.message}`) ?? []
        setMessage({ type: 'error', text: [result.error, ...details].join(' ') })
        return
      }
      setBulkOpen(false)
      setBulkText('')
      setBulkPreview(null)
      setMessage({ type: 'success', text: `Added ${Number(result.result?.created ?? 0).toLocaleString()} questions.` })
      loadQuestions(filters, 1)
    })
  }

  const openEdit = (question) => {
    setForm({
      question: question.question ?? '', option1: question.option1 ?? '', option2: question.option2 ?? '',
      option3: question.option3 ?? '', option4: question.option4 ?? '', answer: question.ans ?? question.answer ?? 'Option1',
      explanation: question.explanation ?? '',
      categoryId: question.category_id ?? question.categoryId ?? '', companyId: question.company_id ?? 15,
      status: question.status ?? 'pending', timeAllocated: question.time_allocated ?? 30,
      weightage: Array.isArray(question.weightage) ? question.weightage.join(',') : question.weightage ?? '2', optionsNumber: question.options_nub ?? 4,
    })
    setEditingId(question.id)
    setModalOpen(true)
  }

  const submitForm = (event) => {
    event.preventDefault()
    setMessage(null)
    startTransition(async () => {
      const payload = {
        ...form,
        categoryId: Number(form.categoryId) || null,
        companyId: Number(form.companyId) || 15,
        timeAllocated: Number(form.timeAllocated) || 30,
        optionsNumber: Number(form.optionsNumber) || 4,
        weightage: String(form.weightage).split(',').map((item) => Number(item.trim())).filter(Boolean),
      }
      const result = editingId ? await updateAdminQuestion(editingId, payload) : await createAdminQuestion(payload)
      if (result?.error) return setMessage({ type: 'error', text: result.error })
      setModalOpen(false)
      setMessage({ type: 'success', text: editingId ? 'Question updated.' : 'Question created.' })
      loadQuestions(filters, editingId ? page : 1)
    })
  }

  const changeStatus = (question, status) => {
    startTransition(async () => {
      const result = await updateAdminQuestionStatus(question.id, status)
      if (result?.error) return setMessage({ type: 'error', text: result.error })
      setMessage({ type: 'success', text: `Question #${question.id} marked ${status}.` })
      loadQuestions(filters, page)
    })
  }

  const removeQuestion = (question) => {
    if (!window.confirm(`Delete question #${question.id}? This cannot be undone.`)) return
    startTransition(async () => {
      const result = await deleteAdminQuestion(question.id)
      if (result?.error) return setMessage({ type: 'error', text: result.error })
      setMessage({ type: 'success', text: `Question #${question.id} deleted.` })
      loadQuestions(filters, page > 1 && questions.length === 1 ? page - 1 : page)
    })
  }

  const runBulkAction = (action) => {
    const scope = [
      filters.search ? `search “${filters.search}”` : null,
      filters.status ? `status ${filters.status}` : null,
      filters.categoryId ? `category #${filters.categoryId}` : null,
      filters.eventId ? `event #${filters.eventId}` : null,
      filters.level ? `level L${filters.level}` : null,
    ].filter(Boolean).join(', ') || 'all questions'
    const verb = action === 'approve' ? 'approve' : 'permanently delete'
    if (!window.confirm(`This will ${verb} all questions matching ${scope}, across every page. Continue?`)) return
    setMoreOptionsOpen(false)
    startTransition(async () => {
      const result = await bulkModerateAdminQuestions({ action, filters })
      if (result?.error) return setMessage({ type: 'error', text: result.error })
      setMessage({ type: 'success', text: `${Number(result.affected ?? 0).toLocaleString()} matching questions ${action === 'approve' ? 'approved' : 'deleted'}.` })
      loadQuestions(filters, 1)
    })
  }

  return (
    <div className="space-y-5">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end">
        <div><div className="mb-2 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-700"><Filter className="h-3.5 w-3.5" /> Editorial workspace</div><h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Question Audit</h1><p className="mt-1 text-sm text-slate-500">Search, verify, edit, and moderate the complete question bank.</p>{explanationCoverage && <p className="mt-2 text-xs font-semibold text-slate-600">Explanations: {Number(explanationCoverage.completed).toLocaleString()} / {Number(explanationCoverage.total).toLocaleString()} complete · {Number(explanationCoverage.missing).toLocaleString()} still need review</p>}</div>
        <div className="flex flex-wrap gap-2">
          <button onClick={openBulkAdd} className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-bold text-indigo-700 transition hover:bg-indigo-50"><Upload className="h-4 w-4" />Bulk add</button>
          <button onClick={openCreate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/15 transition hover:bg-indigo-700"><Plus className="h-4 w-4" />New question</button>
        </div>
      </div>

      {message && <div className={`rounded-xl border px-4 py-3 text-sm ${message.type === 'error' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-700'}`}>{message.text}</div>}

      <form action="/admin/questions" method="GET" onSubmit={applyFilters} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-black/10">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[minmax(180px,1.6fr)_repeat(4,minmax(100px,1fr))_auto_auto_auto]">
          <label className="relative block"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" /><input name="search" value={draftFilters.search} onChange={(e) => setDraftFilters({ ...draftFilters, search: e.target.value })} placeholder="Search question text…" className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 outline-none ring-indigo-500 placeholder:text-slate-500 focus:ring-2" /></label>
          <select name="eventId" value={draftFilters.eventId} onChange={(e) => setDraftFilters({ ...draftFilters, eventId: e.target.value })} className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"><option value="">All events</option>{events.map((event) => <option key={event.id} value={event.id}>{event.events || event.name || `Event #${event.id}`}</option>)}</select>
          <select name="status" value={draftFilters.status} onChange={(e) => setDraftFilters({ ...draftFilters, status: e.target.value })} className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"><option value="">All statuses</option><option value="approved">Approved</option><option value="inactive">Inactive</option><option value="pending">Pending</option><option value="rejected">Rejected</option></select>
          <select name="categoryId" value={draftFilters.categoryId} onChange={(e) => setDraftFilters({ ...draftFilters, categoryId: e.target.value })} aria-label="Filter by category" className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name} · #{category.id}</option>)}</select>
          <select name="level" aria-label="Question difficulty" value={draftFilters.level} onChange={(e) => setDraftFilters({ ...draftFilters, level: e.target.value })} className="h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900"><option value="">All levels</option>{[1,2,3,4,5,6].map(level => <option key={level} value={level}>L{level}</option>)}</select>
          <input type="hidden" name="pageSize" value={pageSize} />
          <button type="submit" className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white hover:bg-indigo-700" disabled={isPending}>Apply</button><button type="button" onClick={clearFilters} className="h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">Clear</button>
          <div className="relative">
            <button type="button" onClick={() => setMoreOptionsOpen((open) => !open)} aria-expanded={moreOptionsOpen} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"><MoreHorizontal className="h-4 w-4" />More options</button>
            {moreOptionsOpen && <div className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              <button type="button" disabled={isPending} onClick={() => runBulkAction('approve')} className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">Approve all matching questions</button>
              <button type="button" disabled={isPending} onClick={() => runBulkAction('delete')} className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Delete all matching questions</button>
              <p className="px-3 pb-1 pt-2 text-xs text-slate-500">Uses the applied filters and includes every page.</p>
            </div>}
          </div>
        </div>
      </form>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-black/10">
        <div className="flex flex-col justify-between gap-2 border-b bg-white border-slate-200 px-5 py-4 sm:flex-row sm:items-center"><div><h2 className="font-bold text-slate-900">Question bank</h2><p className="mt-1 text-xs text-slate-500">{total.toLocaleString()} matching questions · page {page} of {totalPages}</p></div>{isPending && <span className="text-xs font-semibold text-indigo-700">Updating…</span>}</div>
        <div className="hidden overflow-x-auto lg:block"><table className="w-full min-w-[1120px] text-left text-sm"><thead className="bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Question</th><th className="px-4 py-3">Options</th><th className="px-4 py-3">Correct</th><th className="px-4 py-3">Meta</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-slate-200">{questions.map((question) => <AuditRow key={question.id} question={question} onEdit={openEdit} onDelete={removeQuestion} onStatus={changeStatus} />)}</tbody></table></div>
        <div className="divide-y divide-slate-200 lg:hidden">{questions.map((question) => <AuditCard key={question.id} question={question} onEdit={openEdit} onDelete={removeQuestion} onStatus={changeStatus} />)}</div>
        {!questions.length && <div className="px-5 py-16 text-center"><p className="font-semibold text-slate-700">No questions found</p><p className="mt-1 text-sm text-slate-500">Try clearing the filters or create a new question.</p></div>}
        <div className="flex items-center justify-between border-t bg-white border-slate-200 px-5 py-3"><span className="text-xs text-slate-500">Showing {questions.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, total)} of {total}</span><div className="flex items-center gap-2"><select aria-label="Questions per page" value={pageSize} onChange={e => loadQuestions(filters, 1, Number(e.target.value))} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs">{[20,50,100].map(size => <option key={size} value={size}>{size} per page</option>)}</select><button aria-label="Previous page" onClick={() => loadQuestions(filters, page - 1)} disabled={page <= 1 || isPending} className="rounded-lg border border-slate-300 p-2 text-slate-700 disabled:cursor-not-allowed disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button><button aria-label="Next page" onClick={() => loadQuestions(filters, page + 1)} disabled={page >= totalPages || isPending} className="rounded-lg border border-slate-300 p-2 text-slate-700 disabled:cursor-not-allowed disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button></div></div>
      </section>

      {modalOpen && <QuestionModal form={form} setForm={setForm} editingId={editingId} categories={categories} onClose={() => setModalOpen(false)} onSubmit={submitForm} pending={isPending} />}
      {bulkOpen && <BulkQuestionModal
        text={bulkText}
        categories={categories}
        setText={(value) => { setBulkText(value); setBulkPreview(null) }}
        categoryId={bulkCategoryId}
        setCategoryId={(value) => { setBulkCategoryId(value); setBulkPreview(null) }}
        status={bulkStatus}
        setStatus={(value) => { setBulkStatus(value); setBulkPreview(null) }}
        timeAllocated={bulkTimeAllocated}
        setTimeAllocated={(value) => { setBulkTimeAllocated(value); setBulkPreview(null) }}
        scheduledAt={bulkScheduledAt}
        setScheduledAt={(value) => { setBulkScheduledAt(value); setBulkPreview(null) }}
        onFile={readBulkFile}
        preview={bulkPreview}
        onPreview={previewBulk}
        onSubmit={submitBulk}
        onClose={() => setBulkOpen(false)}
        pending={isPending}
      />}
    </div>
  )
}

function BulkQuestionModal({ text, setText, categoryId, setCategoryId, categories, status, setStatus, timeAllocated, setTimeAllocated, scheduledAt, setScheduledAt, onFile, preview, onPreview, onSubmit, onClose, pending }) {
  const hasErrors = Boolean(preview?.errors?.length)
  const questions = preview?.questions ?? []
  const categoryOptions = categories.length ? categories : [{ id: 40, name: 'Islamic' }]
  const hasCurrentCategory = categoryOptions.some((category) => String(category.id) === String(categoryId))
  return <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-5">
    <section role="dialog" aria-modal="true" aria-labelledby="bulk-question-title" className="flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl">
      <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-7">
        <div><h2 id="bulk-question-title" className="text-xl font-bold text-slate-900">Bulk add questions</h2><p className="mt-1 text-sm text-slate-500">Import up to {BULK_QUESTION_LIMIT.toLocaleString()} questions from JSON. New questions default to pending review.</p></div>
        <button type="button" onClick={onClose} aria-label="Close bulk add" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
      </header>
      <div className="space-y-4 overflow-y-auto px-5 py-4 sm:px-7">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-semibold text-slate-700">Default category<select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"><option value="" disabled>Select a category</option>{!hasCurrentCategory && categoryId && <option value={categoryId}>Category #{categoryId}</option>}{categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.name} · #{category.id}</option>)}</select><span className="mt-1 block text-xs font-normal text-slate-500">Used only when a JSON row has no category_id.</span></label>
          <label className="text-sm font-semibold text-slate-700">Default status<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"><option value="pending">Pending review</option><option value="approved">Approved</option></select></label>
          <label className="text-sm font-semibold text-slate-700">Default time (seconds)<input type="number" min="1" max="3600" value={timeAllocated} onChange={(event) => setTimeAllocated(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500" /></label>
          <label className="text-sm font-semibold text-slate-700">Schedule release (Asia/Dhaka)<input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500" /><span className="mt-1 block text-xs font-normal text-slate-500">Optional. Approved questions become available at this time.</span></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs leading-5 text-slate-500">Accepts a JSON array or <code className="rounded bg-slate-100 px-1">&#123; "questions": [...] &#125;</code>. Each row needs a question, options, answer, and explanation. Image URLs are embedded in the question text.</p>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><FileJson className="h-4 w-4" />Choose JSON file<input type="file" accept=".json,application/json" onChange={onFile} className="sr-only" /></label>
        </div>
        <textarea value={text} onChange={(event) => setText(event.target.value)} spellCheck={false} placeholder={bulkExample} rows={13} className="w-full rounded-xl border border-slate-300 bg-slate-950 p-4 font-mono text-xs leading-5 text-slate-100 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-indigo-500" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">Maximum JSON file size: 10 MB. Validate first; the entire batch is checked before any question is inserted.</p>
          <button type="button" onClick={onPreview} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white hover:bg-indigo-700"><Check className="h-4 w-4" />Validate and preview</button>
        </div>
        {preview && <div className={`rounded-xl border p-4 ${hasErrors ? 'border-rose-200 bg-rose-50' : 'border-emerald-200 bg-emerald-50'}`}>
          {hasErrors ? <>
            <p className="flex items-center gap-2 font-bold text-rose-800"><AlertCircle className="h-4 w-4" />Fix {preview.errors.length} issue{preview.errors.length === 1 ? '' : 's'} before import</p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm text-rose-700">{preview.errors.slice(0, 30).map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}</ul>
            {preview.errors.length > 30 && <p className="mt-2 text-xs text-rose-700">Showing 30 of {preview.errors.length} issues.</p>}
          </> : <>
            <p className="font-bold text-emerald-800">Ready to add {questions.length.toLocaleString()} questions</p>
            <div className="mt-3 divide-y divide-emerald-200/80 rounded-lg border border-emerald-200 bg-white">{questions.slice(0, 4).map((question, index) => <div key={`${index}-${question.question}`} className="px-3 py-2 text-sm"><p className="line-clamp-2 font-semibold text-slate-800">{index + 1}. {question.question.replace(/^!\[[^\]]*\]\([^)]*\)\s*/, '')}</p><p className="mt-1 text-xs text-slate-500">Answer: {question.ans} · Category {question.category_id} · {question.status}{question.scheduled_at ? ` · Releases ${question.scheduled_at.replace('T', ' ')} (Asia/Dhaka)` : ''}</p></div>)}</div>
            {questions.length > 4 && <p className="mt-2 text-xs text-emerald-800">And {(questions.length - 4).toLocaleString()} more.</p>}
          </>}
        </div>}
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
        <button type="button" onClick={onClose} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
        <button type="button" onClick={onSubmit} disabled={pending || !preview || hasErrors || !questions.length} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"><Upload className="h-4 w-4" />{pending ? 'Adding…' : `Add ${questions.length.toLocaleString()} questions`}</button>
      </footer>
    </section>
  </div>
}

function OptionList({ question }) { return <div className="grid gap-1.5 text-xs">{[1, 2, 3, 4].map((number) => <div key={number} className={`rounded-md px-2 py-1 ${String(question.ans ?? '').toLowerCase() === `option${number}` ? 'bg-emerald-400/10 text-emerald-700' : 'bg-slate-50/60 text-slate-500'}`}><span className="mr-1.5 font-bold">{String.fromCharCode(64 + number)}.</span>{question[`option${number}`] || '—'}</div>)}</div> }
function Status({ question, onStatus }) { const value = String(question.status || 'pending').toLowerCase(); return <select value={value} onChange={(e) => onStatus(question, e.target.value)} className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase outline-none ${statusTone[value] || 'border-slate-300 bg-slate-50 text-slate-700'}`}><option value="approved">Approved</option><option value="inactive">Inactive</option><option value="pending">Pending</option><option value="rejected">Rejected</option></select> }
function Actions({ question, onEdit, onDelete }) { return <div className="flex items-center justify-end gap-2"><button onClick={() => onEdit(question)} className="rounded-lg p-2 text-indigo-700 hover:bg-indigo-50" title="Edit"><Edit3 className="h-4 w-4" /></button><button onClick={() => onDelete(question)} className="rounded-lg p-2 text-rose-700 hover:bg-rose-50" title="Delete"><Trash2 className="h-4 w-4" /></button></div> }
function Explanation({ question }) { return <details className="mt-2 text-xs leading-5 text-slate-600"><summary className={`cursor-pointer font-semibold ${question.explanation?.trim() ? 'text-indigo-700' : 'text-amber-700'}`}>{question.explanation?.trim() ? 'View explanation' : 'Explanation needed'}</summary><p className="mt-2 whitespace-pre-wrap">{question.explanation?.trim() || 'No explanation has been added yet.'}</p></details> }

function QuestionPrompt({ question, compact = false }) {
  const { imageUrl, caption, text } = getQuestionPresentation(question.question)
  return <div className={compact ? 'min-w-0' : ''}>
    {imageUrl && <figure className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <a href={imageUrl} target="_blank" rel="noreferrer" className="block" aria-label={`Open image: ${caption || 'question image'}`}>
        <img src={imageUrl} alt={caption || 'Question image'} loading="lazy" className="max-h-52 w-full bg-white object-contain sm:max-h-60" />
      </a>
      {caption && <figcaption className="border-t border-slate-200 px-3 py-1.5 text-[11px] font-medium text-slate-500">{caption}</figcaption>}
    </figure>}
    <div className="whitespace-pre-wrap font-semibold leading-6 text-slate-900">{text || question.question || '—'}</div>
  </div>
}

function AuditRow({ question, onEdit, onDelete, onStatus }) { return <tr className="align-top hover:bg-slate-100/30"><td className="max-w-[340px] px-5 py-4"><QuestionPrompt question={question} /><div className="mt-1 text-xs text-slate-500">#{question.id} · created {formatDate(question.created_at)}</div><Explanation question={question} /></td><td className="w-[320px] px-4 py-4"><OptionList question={question} /></td><td className="px-4 py-4 font-mono text-xs font-bold text-emerald-700">{question.ans || question.answer || '—'}</td><td className="px-4 py-4 text-xs leading-5 text-slate-500">Category {question.category_id ?? '—'}<br />{question.time_allocated ?? 30}s · L{question.difficulty_level ?? (Array.isArray(question.weightage) ? question.weightage.join(',') : question.weightage || '—')}</td><td className="px-4 py-4"><Status question={question} onStatus={onStatus} /></td><td className="px-4 py-4"><Actions question={question} onEdit={onEdit} onDelete={onDelete} /></td></tr> }
function AuditCard({ question, onEdit, onDelete, onStatus }) { return <article className="space-y-3 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1"><QuestionPrompt question={question} compact /><div className="mt-1 text-xs text-slate-500">#{question.id} · Category {question.category_id ?? '—'}</div></div><Actions question={question} onEdit={onEdit} onDelete={onDelete} /></div><OptionList question={question} /><Explanation question={question} /><div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs font-bold text-emerald-700">Correct: {question.ans || question.answer || '—'}</span><Status question={question} onStatus={onStatus} /></div></article> }

function QuestionModal({ form, setForm, editingId, categories = [], onClose, onSubmit, pending }) {
  const categoryOptions = categories.length ? categories : [{ id: 40, name: 'Islamic' }]
  const hasCurrentCategory = categoryOptions.some((category) => String(category.id) === String(form.categoryId))
  const update = (key, value) => setForm({ ...form, [key]: value })
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-50/80 p-0 backdrop-blur-sm sm:items-center sm:p-6"><div className="max-h-[95vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl border border-slate-300 bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-7"><div className="mb-5 flex items-start justify-between"><div><h2 className="text-xl font-bold text-slate-900">{editingId ? `Edit question #${editingId}` : 'Create question'}</h2><p className="mt-1 text-sm text-slate-500">Keep the prompt, options, answer, and explanation audit-ready.</p></div><button onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X className="h-5 w-5" /></button></div><form onSubmit={onSubmit} className="space-y-4"><label className="block text-sm font-semibold text-slate-700">Question prompt<textarea required value={form.question} onChange={(e) => update('question', e.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500" /></label><div className="grid gap-3 sm:grid-cols-2">{[1, 2, 3, 4].map((number) => <label key={number} className="text-sm font-semibold text-slate-700">Option {String.fromCharCode(64 + number)}<input required={number < 3} value={form[`option${number}`]} onChange={(e) => update(`option${number}`, e.target.value)} className="mt-2 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500" /></label>)}</div><label className="block text-sm font-semibold text-slate-700">Explanation<textarea required value={form.explanation} onChange={(e) => update('explanation', e.target.value)} rows={4} placeholder="Explain briefly why the selected answer is correct." className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm leading-6 text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500" /><span className="mt-1 block text-xs font-normal text-slate-500">This will be shown after the answer and included in question review.</span></label><div className="grid gap-3 sm:grid-cols-4"><label className="text-sm font-semibold text-slate-700">Correct answer<select value={form.answer} onChange={(e) => update('answer', e.target.value)} className="mt-2 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-2 text-sm text-slate-900"><option>Option1</option><option>Option2</option><option>Option3</option><option>Option4</option></select></label><label className="text-sm font-semibold text-slate-700">Category<select value={form.categoryId} onChange={(e) => update('categoryId', e.target.value)} className="mt-2 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-2 text-sm text-slate-900"><option value="">Select category</option>{!hasCurrentCategory && form.categoryId && <option value={form.categoryId}>Category #{form.categoryId}</option>}{categoryOptions.map((category) => <option key={category.id} value={category.id}>{category.name} · #{category.id}</option>)}</select></label><label className="text-sm font-semibold text-slate-700">Time (sec)<input type="number" value={form.timeAllocated} onChange={(e) => update('timeAllocated', e.target.value)} className="mt-2 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900" /></label><label className="text-sm font-semibold text-slate-700">Status<select value={form.status} onChange={(e) => update('status', e.target.value)} className="mt-2 h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-2 text-sm text-slate-900"><option>pending</option><option>approved</option><option>rejected</option><option>inactive</option></select></label></div><div className="flex justify-end gap-2 border-t bg-white border-slate-200 pt-4"><button type="button" onClick={onClose} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">Cancel</button><button disabled={pending} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Check className="h-4 w-4" />{pending ? 'Saving…' : editingId ? 'Save changes' : 'Create question'}</button></div></form></div></div>
}
