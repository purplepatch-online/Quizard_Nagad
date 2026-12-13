'use client'

import { useState, useTransition } from 'react'
import { createAdminQuestion, bulkCreateAdminQuestions, deleteAdminQuestion, updateAdminQuestion } from '@/lib/adminAction'
import { uploadImage } from '@/lib/action'

export default function QuestionAuthoringStudio({ initialQuestions = [], totalCount = 0 }) {
  const [activeTab, setActiveTab] = useState('single') // 'single' | 'bulk' | 'list'
  const [isPending, startTransition] = useTransition()
  const [questionsList, setQuestionsList] = useState(initialQuestions)
  const [message, setMessage] = useState(null) // { type: 'success' | 'error', text: '' }
  const [editingId, setEditingId] = useState(null)

  // Single Question Form State
  const [formData, setFormData] = useState({
    companyId: 15,
    categoryId: 1,
    weightage: '2',
    text: '',
    option1: '',
    option2: '',
    option3: '',
    option4: '',
    explanation: '',
    answer: 'Option1',
    timeAllocated: 15,
    status: 'pending',
  })

  // MinIO Image Upload state
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [imageUrl, setImageUrl] = useState('')

  // Bulk Upload State
  const [bulkJsonText, setBulkJsonText] = useState('')
  const [bulkResult, setBulkResult] = useState(null)

  const handleSingleSubmit = async (e) => {
    e.preventDefault()
    setMessage(null)

    if (!formData.text.trim() || !formData.option1.trim() || !formData.option2.trim() || !formData.answer || !formData.explanation.trim()) {
      setMessage({ type: 'error', text: 'Please fill in the question, required options, correct answer, and explanation.' })
      return
    }

    startTransition(async () => {
      const payload = {
        ...formData,
        companyId: parseInt(formData.companyId, 10),
        categoryId: parseInt(formData.categoryId, 10),
        timeAllocated: parseInt(formData.timeAllocated, 10),
        optionsNumber: 4,
      }

      const res = editingId
        ? await updateAdminQuestion(editingId, payload)
        : await createAdminQuestion(payload)
      if (res.error) {
        setMessage({ type: 'error', text: res.error })
      } else {
        setMessage({
          type: 'success',
          text: editingId
            ? `Question #${res.question.id} updated successfully.`
            : `Question #${res.question.id} saved in '${res.question.status}' quarantine!`,
        })
        setFormData((prev) => ({
          ...prev,
          text: '',
          option1: '',
          option2: '',
          option3: '',
          option4: '',
          explanation: '',
        }))
        setEditingId(null)
        setImageUrl('')
        setQuestionsList((prev) => [res.question, ...prev])
      }
    })
  }

  const handleEdit = (question) => {
    setEditingId(question.id)
    setFormData({
      companyId: question.company_id ?? question.companyId ?? 15,
      categoryId: question.category_id ?? question.categoryId ?? 1,
      weightage: Array.isArray(question.weightage) ? String(question.weightage[0] ?? 2) : String(question.weightage ?? 2),
      text: question.question ?? question.text ?? '',
      option1: question.option1 ?? '',
      option2: question.option2 ?? '',
      option3: question.option3 ?? '',
      option4: question.option4 ?? '',
      explanation: question.explanation ?? '',
      answer: question.ans ?? question.answer ?? 'Option1',
      timeAllocated: question.time_allocated ?? question.timeAllocated ?? 15,
      status: question.status ?? 'pending',
    })
    setImageUrl('')
    setActiveTab('single')
    setMessage({ type: 'success', text: `Editing Question #${question.id}.` })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setFormData((prev) => ({ ...prev, text: '', option1: '', option2: '', option3: '', option4: '', explanation: '' }))
  }

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploadingImage(true)
    setMessage(null)
    try {
      const uploadRes = await uploadImage(file, 'questions')
      if (uploadRes.success && uploadRes.url) {
        setImageUrl(uploadRes.url)
        setFormData((prev) => ({
          ...prev,
          text: prev.text ? `${prev.text}\n![Question Asset](${uploadRes.url})` : `![Question Asset](${uploadRes.url})`,
        }))
        setMessage({ type: 'success', text: 'Asset uploaded to MinIO S3 and linked to question prompt.' })
      } else {
        setMessage({ type: 'error', text: uploadRes.error || 'Failed to upload image.' })
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.message || 'Image upload error' })
    } finally {
      setIsUploadingImage(false)
    }
  }

  const handleBulkSubmit = async () => {
    setMessage(null)
    setBulkResult(null)

    if (!bulkJsonText.trim()) {
      setMessage({ type: 'error', text: 'Please paste a valid JSON array of questions.' })
      return
    }

    let parsed = []
    try {
      parsed = JSON.parse(bulkJsonText)
      if (!Array.isArray(parsed)) {
        throw new Error('Payload must be a JSON array of question objects.')
      }
    } catch (err) {
      setMessage({ type: 'error', text: `Invalid JSON format: ${err.message}` })
      return
    }

    startTransition(async () => {
      const res = await bulkCreateAdminQuestions(parsed)
      if (res.error) {
        setMessage({ type: 'error', text: res.error })
      } else {
        setBulkResult(res.result)
        setMessage({
          type: 'success',
          text: `Batch complete! Inserted ${res.result.created} of ${parsed.length} questions; ${res.result.skipped} were skipped. Include a non-empty explanation on every imported question.`,
        })
        setBulkJsonText('')
      }
    })
  }

  const handleDelete = async (id) => {
    if (!confirm(`Are you sure you want to permanently delete Question #${id}?`)) return

    startTransition(async () => {
      const res = await deleteAdminQuestion(id)
      if (res.error) {
        setMessage({ type: 'error', text: res.error })
      } else {
        setQuestionsList((prev) => prev.filter((q) => q.id !== id))
        setMessage({ type: 'success', text: `Question #${id} deleted successfully.` })
      }
    })
  }

  return (
    <div className="space-y-6">
      {/* Alert Banner */}
      {message && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-xs sm:text-sm font-medium shadow-md ${
            message.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
              : 'bg-rose-950/60 border-rose-800 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <span>{message.type === 'success' ? '✓' : '⚠'}</span>
            <span>{message.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-xs opacity-70 hover:opacity-100 font-bold ml-4"
          >
            &times;
          </button>
        </div>
      )}

      {/* Studio Sub-Navigation */}
      <div className="flex items-center gap-2 bg-slate-900/90 p-1.5 rounded-2xl border border-slate-800/80 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('single')}
          className={`px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition flex items-center gap-2 ${
            activeTab === 'single'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
          </svg>
          Single Authoring
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bulk')}
          className={`px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition flex items-center gap-2 ${
            activeTab === 'bulk'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
          </svg>
          Bulk Import (JSON)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('list')}
          className={`px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition flex items-center gap-2 ${
            activeTab === 'list'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
          </svg>
          Session Drafts ({questionsList.length})
        </button>
      </div>

      {/* Tab 1: Single Question Authoring */}
      {activeTab === 'single' && (
        <form onSubmit={handleSingleSubmit} className="bg-slate-900/90 border border-slate-800/80 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
          {/* 4 Metadata Selectors Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-800/50 p-3.5 rounded-2xl border border-slate-700/60">
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                Target Category
              </label>
              <select
                value={formData.categoryId}
                onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-indigo-500 font-medium"
              >
                <option value="1">BCS Prep (Cat 1)</option>
                <option value="2">General Knowledge (Cat 2)</option>
                <option value="3">Science & Tech (Cat 3)</option>
                <option value="4">Sports & Cricket (Cat 4)</option>
                <option value="5">Bangla Literature (Cat 5)</option>
                <option value="6">International Affairs (Cat 6)</option>
              </select>
            </div>

            <div className="bg-slate-800/50 p-3.5 rounded-2xl border border-slate-700/60">
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                Tenant Portal
              </label>
              <select
                value={formData.companyId}
                onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-indigo-500 font-medium"
              >
                <option value="15">Portal 15 (Nagad Web)</option>
                <option value="16">Portal 16 (Banglalink DOB)</option>
                <option value="17">Portal 17 (Grameenphone DOB)</option>
                <option value="21">Portal 21 (Robi DOB)</option>
              </select>
            </div>

            <div className="bg-slate-800/50 p-3.5 rounded-2xl border border-slate-700/60">
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                Complexity Weightage
              </label>
              <select
                value={formData.weightage}
                onChange={(e) => setFormData({ ...formData, weightage: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-indigo-500 font-medium"
              >
                <option value="1">Level 1 - Foundational (Easy)</option>
                <option value="2">Level 2 - Standard</option>
                <option value="3">Level 3 - Intermediate</option>
                <option value="4">Level 4 - Advanced</option>
                <option value="5">Level 5 - Expert / BCS Tier</option>
                <option value="6">Level 6 - Grandmaster</option>
              </select>
            </div>

            <div className="bg-slate-800/50 p-3.5 rounded-2xl border border-slate-700/60">
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                Allocated Time (Sec)
              </label>
              <input
                type="number"
                min="5"
                max="60"
                value={formData.timeAllocated}
                onChange={(e) => setFormData({ ...formData, timeAllocated: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-indigo-500 font-mono font-bold"
              />
            </div>
          </div>

          {/* Question Text & MinIO S3 Attachment */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                Question Prompt (Bengali / English) <span className="text-rose-400">*</span>
              </label>
              <label className="text-xs text-indigo-400 hover:text-indigo-300 cursor-pointer inline-flex items-center gap-1.5 font-semibold bg-indigo-950/60 border border-indigo-800/50 px-3 py-1 rounded-lg transition">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                {isUploadingImage ? 'Uploading to MinIO S3...' : 'Upload Diagram to MinIO'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  disabled={isUploadingImage}
                  className="hidden"
                />
              </label>
            </div>
          <textarea
            rows="3"
              required
              placeholder="e.g. বাংলাদেশের জাতীয় সংসদের স্থপতি কে?"
              value={formData.text}
              onChange={(e) => setFormData({ ...formData, text: e.target.value })}
              className="w-full bg-slate-800/80 border border-slate-700/80 rounded-2xl px-4 py-3.5 text-sm text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            {imageUrl && (
              <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-950/30 border border-emerald-800/40 px-3 py-1.5 rounded-lg">
                <span>✓ MinIO Asset Attached:</span>
                <a href={imageUrl} target="_blank" rel="noreferrer" className="underline truncate max-w-md">
                  {imageUrl}
                </a>
              </div>
            )}
          </div>

          <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
            Answer Explanation <span className="text-rose-400">*</span>
            <textarea
              rows="3"
              required
              value={formData.explanation}
              onChange={(e) => setFormData({ ...formData, explanation: e.target.value })}
              placeholder="Explain briefly why the selected answer is correct."
              className="mt-2 w-full rounded-2xl border border-slate-700/80 bg-slate-800/80 px-4 py-3.5 text-sm font-normal leading-6 text-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </label>

          {/* 4 Options Grid */}
          <div>
            <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
              Question Options & Correct Choice
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Option 1 */}
              <div
                className={`p-4 rounded-2xl border transition ${
                  formData.answer === 'Option1'
                    ? 'bg-emerald-950/30 border-emerald-600/80 ring-1 ring-emerald-500/30'
                    : 'bg-slate-800/40 border-slate-700/60'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center text-[10px] font-mono text-white">
                      A
                    </span>
                    Option 1 <span className="text-rose-400">*</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, answer: 'Option1' })}
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md transition ${
                      formData.answer === 'Option1'
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white bg-slate-800'
                    }`}
                  >
                    {formData.answer === 'Option1' ? '✓ Correct Answer' : 'Set as Correct'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Option 1 text"
                  value={formData.option1}
                  onChange={(e) => setFormData({ ...formData, option1: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Option 2 */}
              <div
                className={`p-4 rounded-2xl border transition ${
                  formData.answer === 'Option2'
                    ? 'bg-emerald-950/30 border-emerald-600/80 ring-1 ring-emerald-500/30'
                    : 'bg-slate-800/40 border-slate-700/60'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center text-[10px] font-mono text-white">
                      B
                    </span>
                    Option 2 <span className="text-rose-400">*</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, answer: 'Option2' })}
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md transition ${
                      formData.answer === 'Option2'
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white bg-slate-800'
                    }`}
                  >
                    {formData.answer === 'Option2' ? '✓ Correct Answer' : 'Set as Correct'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Option 2 text"
                  value={formData.option2}
                  onChange={(e) => setFormData({ ...formData, option2: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Option 3 */}
              <div
                className={`p-4 rounded-2xl border transition ${
                  formData.answer === 'Option3'
                    ? 'bg-emerald-950/30 border-emerald-600/80 ring-1 ring-emerald-500/30'
                    : 'bg-slate-800/40 border-slate-700/60'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center text-[10px] font-mono text-white">
                      C
                    </span>
                    Option 3
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, answer: 'Option3' })}
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md transition ${
                      formData.answer === 'Option3'
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white bg-slate-800'
                    }`}
                  >
                    {formData.answer === 'Option3' ? '✓ Correct Answer' : 'Set as Correct'}
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Option 3 text"
                  value={formData.option3}
                  onChange={(e) => setFormData({ ...formData, option3: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Option 4 */}
              <div
                className={`p-4 rounded-2xl border transition ${
                  formData.answer === 'Option4'
                    ? 'bg-emerald-950/30 border-emerald-600/80 ring-1 ring-emerald-500/30'
                    : 'bg-slate-800/40 border-slate-700/60'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center text-[10px] font-mono text-white">
                      D
                    </span>
                    Option 4
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, answer: 'Option4' })}
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md transition ${
                      formData.answer === 'Option4'
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white bg-slate-800'
                    }`}
                  >
                    {formData.answer === 'Option4' ? '✓ Correct Answer' : 'Set as Correct'}
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Option 4 text"
                  value={formData.option4}
                  onChange={(e) => setFormData({ ...formData, option4: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Bottom Bar: Status Selection & Submit */}
          <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Initial Pipeline Status:
              </span>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none font-semibold"
              >
                <option value="pending">Pending (Quarantine)</option>
                <option value="approved">Approved (Direct Live Bypass)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 transition transform active:scale-95 disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {isPending ? (editingId ? 'Updating Question...' : 'Saving Question...') : (editingId ? 'Update Question' : 'Save Question to Quarantine')}
              <span>&rarr;</span>
            </button>
            {editingId && (
              <button type="button" onClick={cancelEdit} className="px-4 py-3 rounded-xl border border-slate-700 text-slate-300 font-bold text-sm hover:bg-slate-800">
                Cancel edit
              </button>
            )}
          </div>
        </form>
      )}

      {/* Tab 2: Bulk JSON Import */}
      {activeTab === 'bulk' && (
        <div className="bg-slate-900/90 border border-slate-800/80 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">Bulk Question Import</h2>
              <p className="text-xs text-slate-400">
                Paste JSON array of questions to batch insert into editorial quarantine.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setBulkJsonText(
                  JSON.stringify(
                    [
                      {
                        companyId: 15,
                        categoryId: 1,
                        weightage: '2',
                        text: 'What is the highest mountain peak in the world?',
                        option1: 'Mount Everest',
                        option2: 'K2',
                        option3: 'Kangchenjunga',
                        option4: 'Lhotse',
                        answer: 'Option1',
                        explanation: 'Mount Everest is the highest mountain on Earth, measured by elevation above sea level.',
                        timeAllocated: 15,
                        status: 'pending',
                      },
                      {
                        companyId: 15,
                        categoryId: 2,
                        weightage: '3',
                        text: 'Who wrote the national anthem of Bangladesh?',
                        option1: 'Rabindranath Tagore',
                        option2: 'Kazi Nazrul Islam',
                        option3: 'Jibananda Das',
                        option4: 'Michael Madhusudan Dutt',
                        answer: 'Option1',
                        explanation: 'Rabindranath Tagore wrote the lyrics and composed the music for Bangladesh’s national anthem, “Amar Sonar Bangla.”',
                        timeAllocated: 15,
                        status: 'pending',
                      },
                    ],
                    null,
                    2
                  )
                )
              }
              className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold underline"
            >
              Load Sample Template
            </button>
          </div>

          <textarea
            rows="10"
            placeholder="Paste JSON array here..."
            value={bulkJsonText}
            onChange={(e) => setBulkJsonText(e.target.value)}
            className="w-full font-mono bg-slate-800/80 border border-slate-700 rounded-2xl p-4 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          />

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">
              Default quarantine: <code className="text-amber-400 font-bold">status = &apos;pending&apos;</code>
            </span>
            <button
              type="button"
              disabled={isPending || !bulkJsonText.trim()}
              onClick={handleBulkSubmit}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-md shadow-indigo-600/30 transition disabled:opacity-50"
            >
              {isPending ? 'Processing Batch...' : 'Import Batch into Quarantine'}
            </button>
          </div>

          {bulkResult && (
            <div className="p-4 bg-slate-800/80 rounded-2xl border border-slate-700 text-xs space-y-2">
              <div className="font-semibold text-white">Batch Result Summary:</div>
              <div className="flex gap-4">
                <span>Submitted: <strong className="text-white">{bulkResult.totalSubmitted}</strong></span>
                <span>Inserted: <strong className="text-emerald-400">{bulkResult.totalInserted}</strong></span>
                <span>Errors: <strong className="text-rose-400">{bulkResult.errors?.length || 0}</strong></span>
              </div>
              {bulkResult.errors?.length > 0 && (
                <ul className="list-disc pl-5 text-rose-300 space-y-1 mt-2">
                  {bulkResult.errors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Session Drafts Explorer */}
      {activeTab === 'list' && (
        <div className="bg-slate-900/90 border border-slate-800/80 rounded-3xl overflow-hidden shadow-xl">
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Recent Drafts in Session ({questionsList.length})</h2>
            <span className="text-xs text-slate-400 font-semibold">Total Question Bank: {totalCount}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3.5">ID</th>
                  <th className="px-5 py-3.5">Question Prompt</th>
                  <th className="px-5 py-3.5">Designated Correct</th>
                  <th className="px-5 py-3.5">Complexity</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {questionsList.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-800/40 transition">
                    <td className="px-5 py-3.5 font-mono text-slate-400">#{q.id}</td>
                    <td className="px-5 py-3.5 font-medium text-white max-w-sm truncate">{q.question ?? q.text}</td>
                    <td className="px-5 py-3.5 text-emerald-400 font-bold">{q.ans ?? q.answer}</td>
                    <td className="px-5 py-3.5">Level {q.weightage || '1'}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          q.status === 'approved'
                            ? 'bg-emerald-950 border border-emerald-800 text-emerald-300'
                            : q.status === 'rejected'
                            ? 'bg-rose-950 border border-rose-800 text-rose-300'
                            : 'bg-amber-950 border border-amber-800 text-amber-300'
                        }`}
                      >
                        {q.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button type="button" onClick={() => handleEdit(q)} className="text-indigo-400 hover:text-indigo-300 font-semibold mr-4">
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(q.id)}
                        className="text-rose-400 hover:text-rose-300 font-semibold"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {questionsList.length === 0 && (
                  <tr>
                    <td colSpan="6" className="px-5 py-10 text-center text-slate-500">
                      No questions drafted in this session yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
