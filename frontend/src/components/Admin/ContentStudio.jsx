'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Compass,
  Copy,
  Cpu,
  Download,
  FileDown,
  Flag,
  Globe,
  HeartPulse,
  Landmark,
  LoaderCircle,
  Palmtree,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { deleteAdminContent, filterAdminContent, generateAdminStory, getNextAdminContentTopic, saveAdminContentEdits, uploadAdminContent, updateAdminContentStatus } from '@/lib/adminAction'
import MarkdownInstructions from '@/components/Common/MarkdownInstructions'
import md5 from 'crypto-js/md5'

function resolveContentImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return ''
  const trimmed = rawUrl.trim()
  const wikiMatch = trimmed.match(/commons\.wikimedia\.org\/wiki\/File:(.+)$/i)
  if (wikiMatch) {
    try {
      const rawFile = decodeURIComponent(wikiMatch[1].split('?')[0]).replace(/ /g, '_')
      const hash = md5(rawFile).toString()
      const encodedFile = encodeURIComponent(rawFile)
      return `https://upload.wikimedia.org/wikipedia/commons/${hash[0]}/${hash.slice(0, 2)}/${encodedFile}`
    } catch {
      return trimmed
    }
  }
  return trimmed
}

const TOPIC_ICONS = { Palmtree, Cpu, Compass, TrendingUp, Globe, HeartPulse, Flag, Landmark }
const TOPIC_BADGES = {
  nature_travel: 'ট্যুর ও ট্রাভেল', science_tech: 'AI ও টেক', mystery_exploration: 'রহস্য ও অনুসন্ধান',
  economy_business: 'মার্কেট ও বাণিজ্য', earth_geography: 'পৃথিবী ও ভূগোল', health_medicine: 'স্বাস্থ্য ও চিকিৎসা',
  bangladesh_current: 'জাতীয় সংবাদ', international_world: 'বিশ্ব সংবাদ', history_heritage: 'ইতিহাস ও ঐতিহ্য',
  canaan_to_gaza: 'ফিলিস্তিন',
}

const getDhakaDateTimeLocal = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

const countWords = (value = '') => {
  const articleBody = value.split(/^###\s+(?:ব্যবহৃত উৎস|অনলাইন গবেষণা-সূত্র)\s*$/mu, 1)[0]
  return (articleBody.trim().match(/\S+/gu) || []).length
}

const triggerFileDownload = (content, fileName) => {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName || 'topic-news.md'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export default function ContentStudio({ initialItems = [], initialPagination = {}, initialAuthoring = {}, initialTopicId = '' }) {
  const [items, setItems] = useState(initialItems)
  const [listFilters, setListFilters] = useState({ search: '', status: '', category: '' })
  const [page, setPage] = useState(initialPagination.page || 1)
  const [totalPages, setTotalPages] = useState(initialPagination.totalPages || 1)
  const [listBusy, setListBusy] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [deleteMessage, setDeleteMessage] = useState('')
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopicId)
  const [customKeyword, setCustomKeyword] = useState('')
  const [generating, setGenerating] = useState(false)
  const [resultMessage, setResultMessage] = useState('')
  const [generatedMarkdown, setGeneratedMarkdown] = useState('')
  const [lastFileName, setLastFileName] = useState('')
  const [copied, setCopied] = useState(false)

  // Bottom JSON Story Editor state
  const [raw, setRaw] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [contentCategorySlug, setContentCategorySlug] = useState(initialTopicId)
  const [scheduledAt, setScheduledAt] = useState(getDhakaDateTimeLocal)
  const editorPreviewRef = useRef(null)
  const randomTopicInitialized = useRef(false)
  const categories = initialAuthoring.categories || []
  const categoryBySlug = Object.fromEntries(categories.map((category) => [category.slug, category]))
  const topics = (initialAuthoring.topics || []).map((topic) => {
    const category = categoryBySlug[topic.id]
    return {
      ...topic,
      title: category?.title || topic.title,
      titleEn: category?.titleEn || topic.titleEn,
      subtitle: category?.description || topic.description,
      badge: TOPIC_BADGES[topic.id] || category?.titleEn || topic.titleEn,
      icon: TOPIC_ICONS[topic.icon] || Globe,
    }
  })

  useEffect(() => {
    if (!topics.length || randomTopicInitialized.current) return
    randomTopicInitialized.current = true

    let previousTopicId = ''
    try {
      previousTopicId = window.sessionStorage.getItem('admin-content-random-topic') || ''
    } catch {
      // Storage may be unavailable in restricted browser contexts.
    }

    const candidates = topics.filter((topic) => topic.id !== previousTopicId)
    const nextTopicId = candidates[Math.floor(Math.random() * candidates.length)]?.id || topics[0].id
    setSelectedTopicId(nextTopicId)
    setContentCategorySlug(nextTopicId)

    try {
      window.sessionStorage.setItem('admin-content-random-topic', nextTopicId)
    } catch {
      // The random selection still works when storage is unavailable.
    }
  }, [initialAuthoring.topics])

  let parsedContent = null
  let hasInvalidJson = false
  if (raw.trim()) {
    try { parsedContent = JSON.parse(raw) } catch { hasInvalidJson = true }
  }
  const preview = parsedContent || items[0] || null
  const previewImage = preview?.front_image || preview?.frontImage || {}
  const previewImageUrl = resolveContentImageUrl(previewImage?.source_url || previewImage?.sourceUrl || previewImage?.local_path || previewImage?.localPath)
  const previewNothi = preview?.nothi || preview?.nothi_markdown || ''
  const previewQuizzes = Array.isArray(preview?.quizzes) ? preview.quizzes : []

  const handleGenerateAndDownload = async (topicIdToUse) => {
    const topicId = topicIdToUse || selectedTopicId
    setGenerating(true)
    setResultMessage('')
    setCopied(false)

    try {
      if (topicId === 'history_heritage') {
        const result = await getNextAdminContentTopic(topicId)
        if (result.error) {
          setResultMessage(`ব্যর্থ: ${result.error}`)
          return
        }
        setGeneratedMarkdown(result.markdown || '')
        setLastFileName(result.fileName || 'topic.md')
        triggerFileDownload(result.markdown || '', result.fileName)
        setResultMessage(`বিষয় #${result.topicNumber} বরাদ্দ ও ডাউনলোড হয়েছে: ${result.title} · ডেটাবেজে written হিসেবে চিহ্নিত।`)
        return
      }

      const result = await generateAdminStory({
        topicId,
        query: customKeyword.trim() || undefined,
      })

      if (result.error) {
        setResultMessage(`ব্যর্থ: ${result.error}`)
        setGenerating(false)
        return
      }

      const mdContent = result.markdown || ''
      const fileName = result.fileName || `${topicId}.md`

      setGeneratedMarkdown(mdContent)
      setLastFileName(fileName)

      // Automatically trigger file download
      triggerFileDownload(mdContent, fileName)

      setResultMessage(`সফলভাবে সংকলিত হয়েছে: ${result.totalArticles || 0}টি তাজা আর্টিকেল · ${result.topicTitle || 'বিষয়'} (.md ফাইল ডাউনলোড শুরু হয়েছে)`)
    } catch (err) {
      setResultMessage(err.message || 'সংবাদ মার্জ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।')
    } finally {
      setGenerating(false)
    }
  }

  const handleCopyMarkdown = async () => {
    if (!generatedMarkdown) return
    try {
      await navigator.clipboard.writeText(generatedMarkdown)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // Fallback
    }
  }

  const readJsonFile = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.json')) {
      setMessage('শুধু .json ফাইল নির্বাচন করুন।')
      event.target.value = ''
      return
    }
    try {
      const text = await file.text()
      JSON.parse(text)
      setRaw(text)
      setMessage(`${file.name} ফাইলটি লোড হয়েছে। আপলোডের আগে JSON সম্পাদনা করতে পারবেন।`)
    } catch {
      setMessage('ফাইলটিতে বৈধ JSON নেই।')
    }
    event.target.value = ''
  }

  const upload = async () => {
    setMessage('')
    let payload
    try { payload = JSON.parse(raw) } catch { setMessage('বৈধ JSON দিন।'); return }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) { setMessage('JSON-এর মূল অংশে একটি কনটেন্ট অবজেক্ট দিন।'); return }
    setBusy(true)
    payload = { ...payload, category_slug: contentCategorySlug, scheduled_at: scheduledAt || null }
    if (payload.front_image?.source_url) {
      payload.front_image.source_url = resolveContentImageUrl(payload.front_image.source_url)
    }
    const result = editingId ? await saveAdminContentEdits(editingId, payload) : await uploadAdminContent(payload)
    setBusy(false)
    if (result.error) { setMessage(result.errors?.map((item) => `${item.path}: ${item.message}`).join(' • ') || result.error); return }
    setItems((current) => editingId ? current.map((item) => item.id === result.id ? result : item) : [result, ...current])
    setRaw('')
    setMessage(editingId ? 'পরিবর্তন সফলভাবে সংরক্ষিত হয়েছে।' : 'ড্রাফট সফলভাবে সংরক্ষিত হয়েছে।')
    setEditingId(null)
    setScheduledAt(getDhakaDateTimeLocal())
  }

  const editItem = (item) => {
    const image = item.frontImage || {}
    setEditingId(item.id)
    setScheduledAt(String(item.scheduledAt || '').replace(' ', 'T').slice(0, 16))
    setContentCategorySlug(item.categorySlug || 'uncategorized')
    setRaw(JSON.stringify({
      slug: item.slug || '',
      title: item.title,
      category_slug: item.categorySlug || 'uncategorized',
      front_image: { title: image.title || '', source_url: image.sourceUrl || '', local_path: image.localPath || '', caption: image.caption || '' },
      nothi: item.nothi || '',
      quizzes: (item.quizzes || []).map((quiz) => ({ question: quiz.question, options: quiz.options, correct_answer: quiz.correctAnswer, explanation: quiz.explanation })),
    }, null, 2))
    setMessage(`#${item.id} সম্পাদনা মোডে খোলা হয়েছে।`)
    requestAnimationFrame(() => editorPreviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const cancelEdit = () => {
    setEditingId(null)
    setScheduledAt('')
    setRaw('')
    setMessage('সম্পাদনা বাতিল করা হয়েছে।')
  }

  const changeStatus = async (id, action) => {
    const result = await updateAdminContentStatus(id, action)
    if (result.error) { setMessage(result.error); return }
    setItems((current) => current.map((item) => item.id === id ? result : item))
  }

  const loadContentPage = async (nextPage = 1) => {
    setListBusy(true)
    const result = await filterAdminContent({ ...listFilters, page: nextPage, pageSize: 20 })
    setListBusy(false)
    if (result.error) { setMessage(result.error); return }
    setItems(result.items || [])
    setPage(result.page || nextPage)
    setTotalPages(result.totalPages || 1)
  }

  const removeContent = async (item) => {
    if (deletingId !== null || !window.confirm(`“${item.title}” এবং এর সব কুইজ স্থায়ীভাবে মুছে ফেলবেন? এই কাজটি আর ফিরিয়ে আনা যাবে না।`)) return
    setDeletingId(item.id)
    setDeleteMessage('')
    try {
      const result = await deleteAdminContent(item.id)
      if (result.error) { setDeleteMessage(result.error); return }
      setItems((current) => current.filter((content) => content.id !== item.id))
      if (editingId === item.id) cancelEdit()
      try { window.sessionStorage.removeItem('quizard:content-feed:v3') } catch {}
      await loadContentPage(items.length === 1 && page > 1 ? page - 1 : page)
      setDeleteMessage('কনটেন্ট ও এর সব কুইজ স্থায়ীভাবে মুছে ফেলা হয়েছে।')
    } finally {
      setDeletingId(null)
    }
  }

  const currentTopic = topics.find((t) => t.id === selectedTopicId) || topics[0] || { id: 'nature_travel', title: 'বিষয়', icon: Globe }

  return (
    <div className="space-y-8 font-ador">
      {/* Topic Feeds & Merged Markdown Studio Header */}
      <section className="rounded-3xl border border-violet-100 bg-gradient-to-br from-white via-violet-50/70 to-fuchsia-50/60 p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-800">
              <Sparkles size={14} /> {selectedTopicId === 'history_heritage' ? 'Series Topic Queue' : 'Topic Feeds & Merged Markdown Studio'}
            </p>
            <h1 className="mt-3 text-2xl font-black text-slate-950">
              {selectedTopicId === 'history_heritage' ? 'ইতিহাস ও ঐতিহ্য — ধারাবাহিক বিষয় তালিকা' : 'টপিক সংবাদ ও মার্জড Markdown সংকলন'}
            </h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
              {selectedTopicId === 'history_heritage'
                ? 'CSV থেকে বিষয়গুলো ডেটাবেজে সংরক্ষণ করুন। প্রতিবার ডাউনলোডে একটি এলোমেলো অব্যবহৃত বিষয় বরাদ্দ হবে এবং সেটি written হিসেবে চিহ্নিত হবে।'
                : <>যেকোনো বিষয়ে ক্লিক করে রিয়েল-টাইম RSS ও XML সংবাদ সংকলন করুন। এক ক্লিকেই সমস্ত প্রাসঙ্গিক তথ্য, হেডলাইন, লিংক ও বিবরণ মার্জ হয়ে সরাসরি <strong>.md</strong> ফাইলে ডাউনলোড হবে। কোনো AI API বা পেইড সার্ভিসের প্রয়োজন নেই।</>}
            </p>
          </div>
          {selectedTopicId !== 'history_heritage' && (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
              ✓ 100% Free Live Feeds · Zero API Keys
            </span>
          )}
        </div>

        {/* Feed topics are served by the backend authoring registry. */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-extrabold text-slate-800">বিষয় নির্বাচন করুন</h2>
            <span className="text-xs text-slate-500">টপিক বেছে নিয়ে নিচের বাটনে চাপুন</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {topics.map((topic) => {
              const Icon = topic.icon
              const isSelected = selectedTopicId === topic.id
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setSelectedTopicId(topic.id)}
                  className={`relative flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-violet-600 bg-white ring-2 ring-violet-400 shadow-md'
                      : 'border-slate-200 bg-white/80 hover:border-violet-300 hover:bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex p-2 rounded-xl ${isSelected ? 'bg-violet-600 text-white' : 'bg-violet-100 text-violet-700'}`}>
                        <Icon size={18} />
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {topic.badge}
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-black text-slate-900 leading-tight">
                      {topic.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-500 leading-5">
                      {topic.subtitle}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-extrabold text-violet-700">
                      ✓ নির্বাচিত
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Custom Keyword / Filter */}
        {selectedTopicId !== 'history_heritage' && (
          <div className="mt-5 rounded-2xl border border-violet-100 bg-white p-4">
            <label className="block text-xs font-bold text-slate-700">
              অতিরিক্ত কোনো কি-ওয়ার্ড বা নির্দিষ্ট জায়গা খুঁজতে চান? (ঐচ্ছিক)
              <input
                type="text"
                value={customKeyword}
                onChange={(e) => setCustomKeyword(e.target.value)}
                placeholder="উদাহরণ: Sajek Valley, সুন্দরবন, AI chips, Inflation, National Parks..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
              />
            </label>
          </div>
        )}

        {/* Generate & Download Action Button */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => handleGenerateAndDownload(selectedTopicId)}
            disabled={generating}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-violet-700 px-6 py-3 text-sm font-black text-white shadow-lg shadow-violet-700/20 transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {generating ? (
              <>
                <LoaderCircle size={18} className="animate-spin" />
                {selectedTopicId === 'history_heritage' ? 'অব্যবহৃত বিষয় বরাদ্দ করা হচ্ছে…' : 'XML ফিড সংকলন ও মার্জ করা হচ্ছে…'}
              </>
            ) : (
              <>
                <FileDown size={18} />
                {selectedTopicId === 'history_heritage' ? 'পরবর্তী অব্যবহৃত বিষয় ডাউনলোড করুন (.md)' : `${currentTopic.title} — তৈরি ও ডাউনলোড করুন (.md)`}
              </>
            )}
          </button>

          {resultMessage && (
            <p className="text-sm font-bold text-violet-900 bg-violet-100/80 px-4 py-2.5 rounded-xl border border-violet-200">
              {resultMessage}
            </p>
          )}
        </div>

        {/* Live Preview of Generated Merged Markdown */}
        {generatedMarkdown && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  মার্জ করা Markdown প্রিভিউ: {lastFileName}
                </h3>
                <p className="text-xs text-slate-500">
                  ব্রাউজারে সরাসরি ডাউনলোড সম্পন্ন হয়েছে। প্রয়োজনে নিচে প্রিভিউ দেখুন বা পুনরায় কপি/ডাউনলোড করুন।
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  {copied ? 'কপি হয়েছে!' : 'কপি করুন'}
                </button>
                <button
                  type="button"
                  onClick={() => triggerFileDownload(generatedMarkdown, lastFileName)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-violet-700"
                >
                  <Download size={14} /> পুনরায় ডাউনলোড
                </button>
              </div>
            </div>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-mono text-xs leading-6 text-slate-700">
              {generatedMarkdown}
            </pre>
          </div>
        )}
      </section>

      {/* Bottom Content Management & Stories JSON Editor */}
      <div ref={editorPreviewRef} className="scroll-mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
        <section id="content-json-editor" className="scroll-mt-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-black text-slate-900">
            {editingId ? `কনটেন্ট সম্পাদনা · #${editingId}` : 'স্টোরি JSON আপলোড'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            স্টোরি ও কুইজ সংরক্ষণ করতে JSON পেস্ট করুন বা ফাইল আপলোড করুন। {editingId ? 'লাইভ প্রিভিউ দেখে প্রকাশিত কনটেন্টও নিরাপদে আপডেট করুন।' : ''}
          </p>
          <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-bold text-indigo-700 transition hover:bg-indigo-100">
            <span aria-hidden="true">↑</span>
            JSON ফাইল নির্বাচন করুন
            <input type="file" accept=".json,application/json" onChange={readJsonFile} className="sr-only" />
          </label>
          <label className="mt-4 block text-sm font-bold text-slate-700">
            কনটেন্টের বিষয়
            <select value={contentCategorySlug} onChange={(event) => setContentCategorySlug(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100">
              {categories.map((category) => <option key={category.slug} value={category.slug}>{category.title}</option>)}
            </select>
          </label>
          <label className="mt-4 block text-sm font-bold text-slate-700">
            প্রকাশের সময় নির্ধারণ (Asia/Dhaka)
            <input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
            <span className="mt-1 block text-xs font-normal text-slate-500">খালি রাখলে ড্রাফট থাকবে। নির্ধারিত সময়ে স্বয়ংক্রিয়ভাবে প্রকাশ হবে।</span>
          </label>
          <textarea
            value={raw}
            onChange={(event) => setRaw(event.target.value)}
            rows={14}
            spellCheck="false"
            className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs outline-none ring-indigo-500 focus:ring-2"
            placeholder='{"title":"...","front_image":{...},"nothi":"# ...","quizzes":[...]}'
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={upload}
              disabled={busy || !raw.trim()}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 disabled:opacity-50"
            >
              {busy ? 'সংরক্ষণ হচ্ছে…' : editingId ? 'পরিবর্তন সংরক্ষণ করুন' : 'ড্রাফট সংরক্ষণ করুন'}
            </button>
            {editingId && (
              <button type="button" onClick={cancelEdit} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600">
                সম্পাদনা বাতিল
              </button>
            )}
            {message && <p className="max-w-full text-sm font-semibold text-slate-600">{message}</p>}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-black text-slate-900">লাইভ প্রিভিউ</h2>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">রিয়েল-টাইম</span>
          </div>
          <div className="h-[85vh] min-h-[560px] space-y-4 overflow-y-auto pr-1 lg:h-[900px]">
            {hasInvalidJson && <p className="rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-800">JSON ঠিক না হওয়া পর্যন্ত প্রিভিউ দেখানো যাবে না।</p>}
            {!preview && !hasInvalidJson && (
              <div className="flex min-h-[390px] items-center justify-center rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm leading-7 text-slate-500">
                JSON পেস্ট করুন বা ফাইল নির্বাচন করুন। এখানে প্রশ্ন, ছবি এবং মার্কডাউন লেখার প্রিভিউ দেখা যাবে।
              </div>
            )}
            {preview && !hasInvalidJson && (
              <>
                {previewQuizzes.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-black text-slate-800">কুইজ · {previewQuizzes.length}টি</h3>
                    {previewQuizzes.map((quiz, index) => (
                      <div key={quiz.id || index} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <p className="text-sm font-extrabold leading-6 text-slate-900">{quiz.question || 'প্রশ্নের লেখা এখানে দেখা যাবে'}</p>
                        <div className="mt-3 grid gap-2">
                          {Object.entries(quiz.options || {}).map(([key, value]) => (
                            <div key={key} className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-6 text-slate-700">
                              <span className="mr-2 font-black text-indigo-600">{key}</span>{value}
                            </div>
                          ))}
                        </div>
                        {(quiz.explanation || quiz.correct_answer || quiz.correctAnswer) && (
                          <details className="mt-3 text-xs text-slate-600">
                            <summary className="cursor-pointer font-bold text-indigo-700">উত্তর ও ব্যাখ্যা</summary>
                            <p className="mt-2 font-bold">সঠিক উত্তর: {quiz.correct_answer || quiz.correctAnswer}</p>
                            <div className="mt-1"><MarkdownInstructions content={quiz.explanation} /></div>
                          </details>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {previewImageUrl && (
                  <img src={previewImageUrl} alt={previewImage.title || preview.title || 'প্রচ্ছদ ছবি'} className="aspect-[16/8] w-full rounded-2xl bg-white object-cover" />
                )}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h3 className="text-lg font-black leading-8 text-slate-900">{preview.title || 'শিরোনাম এখানে দেখা যাবে'}</h3>
                  {(previewImage.caption || previewImage.title) && <p className="mt-1 text-xs leading-6 text-slate-500">{previewImage.caption || previewImage.title}</p>}
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    {previewNothi ? <MarkdownInstructions content={previewNothi} /> : <p className="text-sm text-slate-400">লেখার মার্কডাউন এখানে দেখা যাবে।</p>}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Recent Published Content Table */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-slate-900">কনটেন্ট তালিকা</h2>
          <div className="flex flex-wrap gap-2">
            <input aria-label="শিরোনাম দিয়ে খুঁজুন" value={listFilters.search} onChange={(event) => setListFilters((filters) => ({ ...filters, search: event.target.value }))} onKeyDown={(event) => event.key === 'Enter' && loadContentPage(1)} placeholder="শিরোনাম খুঁজুন" className="h-10 rounded-xl border border-slate-200 px-3 text-sm" />
            <select aria-label="স্ট্যাটাস ফিল্টার" value={listFilters.status} onChange={(event) => setListFilters((filters) => ({ ...filters, status: event.target.value }))} className="h-10 rounded-xl border border-slate-200 px-3 text-sm"><option value="">সব স্ট্যাটাস</option><option value="published">প্রকাশিত</option><option value="draft">খসড়া</option><option value="archived">আর্কাইভ</option></select>
            <select aria-label="বিষয় ফিল্টার" value={listFilters.category} onChange={(event) => setListFilters((filters) => ({ ...filters, category: event.target.value }))} className="h-10 max-w-56 rounded-xl border border-slate-200 px-3 text-sm"><option value="">সব বিষয়</option>{categories.map((category) => <option key={category.slug} value={category.slug}>{category.title}</option>)}</select>
            <button type="button" onClick={() => loadContentPage(1)} disabled={listBusy} className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white disabled:opacity-50">{listBusy ? 'লোড হচ্ছে…' : 'ফিল্টার'}</button>
          </div>
        </div>
        {deleteMessage && <p role="status" className="mb-3 text-sm font-semibold text-slate-700">{deleteMessage}</p>}
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-bold text-slate-900">{item.title}</p>
                <p className="mt-1 text-xs text-slate-500"><span className="font-bold text-violet-700">{item.categoryTitle || categories.find((category) => category.slug === item.categorySlug)?.title || 'বিষয় নির্ধারিত নয়'}</span> · {item.quizzes?.length || 0}টি কুইজ · <span className="font-semibold text-emerald-700">{(item.readCount || 0).toLocaleString()}টি পাঠ</span> · #{item.id} · {item.status === 'published' ? 'প্রকাশিত' : item.status === 'archived' ? 'আর্কাইভ' : item.scheduledAt ? 'নির্ধারিত প্রকাশ' : 'খসড়া'}{item.publishedAt ? ` · প্রকাশ: ${formatDhakaDateTime(item.publishedAt)}` : ''}{item.scheduledAt ? ` · সময়: ${formatDhakaDateTime(item.scheduledAt)}` : ''}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button type="button" onClick={() => editItem(item)} className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700">সম্পাদনা ও প্রিভিউ</button>
                <button type="button" onClick={() => changeStatus(item.id, 'publish')} className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">{item.status === 'published' ? 'পুনঃপ্রকাশ' : 'প্রকাশ'}</button>
                {item.status === 'published' && <button type="button" onClick={() => changeStatus(item.id, 'unpublish')} className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">খসড়া</button>}
                {item.status !== 'archived' && <button type="button" onClick={() => changeStatus(item.id, 'archive')} className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">আর্কাইভ</button>}
                <button type="button" onClick={() => removeContent(item)} disabled={deletingId !== null} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50">{deletingId === item.id ? 'মুছে ফেলা হচ্ছে…' : 'মুছে ফেলুন'}</button>
              </div>
            </div>
          ))}
          {!items.length && <p className="text-sm text-slate-500">এখনও কোনো কনটেন্ট নেই।</p>}
        </div>
        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
          <button type="button" onClick={() => loadContentPage(Math.max(1, page - 1))} disabled={page <= 1 || listBusy} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-40">আগের পৃষ্ঠা</button>
          <span className="text-sm text-slate-500">পৃষ্ঠা {page} / {totalPages}</span>
          <button type="button" onClick={() => loadContentPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages || listBusy} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-40">পরের পৃষ্ঠা</button>
        </div>
      </section>
    </div>
  )
}

function formatDhakaDateTime(value) {
  if (!value) return ''
  const raw = String(value)
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw.replace(' ', 'T')}+06:00`)
  return Number.isNaN(date.getTime()) ? raw : new Intl.DateTimeFormat('bn-BD', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
