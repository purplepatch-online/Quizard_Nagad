'use client'

import { useState, useTransition, useOptimistic } from 'react'
import { getAdminQuestions, updateAdminQuestionStatus, deleteAdminQuestion } from '@/lib/adminAction'

export default function EditorialAuditQueue({ initialData = null }) {
  const [questions, setQuestions] = useState(initialData?.items ?? [])
  const [totalCount, setTotalCount] = useState(initialData?.totalCount ?? 0)
  const [page, setPage] = useState(initialData?.page ?? 1)
  const [pageSize] = useState(15)

  const [selectedStatus, setSelectedStatus] = useState('pending')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  const [isPending, startTransition] = useTransition()
  const [alert, setAlert] = useState(null)

  const [optimisticQuestions, setOptimisticQuestions] = useOptimistic(
    questions,
    (state, update) => {
      if (update.type === 'status') {
        return state.map((q) => (q.id === update.id ? { ...q, status: update.status } : q))
      }
      if (update.type === 'delete') {
        return state.filter((q) => q.id !== update.id)
      }
      return state
    }
  )

  const fetchFilteredQuestions = (statusVal, catVal, searchVal, pageNum = 1) => {
    startTransition(async () => {
      const res = await getAdminQuestions({
        status: statusVal === 'all' ? '' : statusVal,
        categoryId: catVal ? parseInt(catVal, 10) : null,
        search: searchVal,
        page: pageNum,
        pageSize,
      })

      if (res?.items) {
        setQuestions(res.items)
        setTotalCount(res.totalCount)
        setPage(res.page)
      }
    })
  }

  const handleStatusFilterChange = (status) => {
    setSelectedStatus(status)
    fetchFilteredQuestions(status, selectedCategory, searchQuery, 1)
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    fetchFilteredQuestions(selectedStatus, selectedCategory, searchQuery, 1)
  }

  const handleAuditAction = async (questionId, newStatus) => {
    startTransition(async () => {
      setOptimisticQuestions({ type: 'status', id: questionId, status: newStatus })
      const res = await updateAdminQuestionStatus(questionId, newStatus)
      if (res.error) {
        setAlert({ type: 'error', text: res.error })
        setQuestions((prev) => [...prev])
      } else {
        setAlert({
          type: 'success',
          text: `Question #${questionId} transitioned to '${newStatus.toUpperCase()}'.`,
        })
        setQuestions((prev) =>
          prev.map((q) => (q.id === questionId ? { ...q, status: newStatus } : q))
        )
      }
    })
  }

  const handleDelete = async (questionId) => {
    if (!confirm(`Permanently delete question #${questionId}?`)) return

    startTransition(async () => {
      setOptimisticQuestions({ type: 'delete', id: questionId })
      const res = await deleteAdminQuestion(questionId)
      if (res.error) {
        setAlert({ type: 'error', text: res.error })
        setQuestions((prev) => [...prev])
      } else {
        setAlert({ type: 'success', text: `Question #${questionId} deleted.` })
        setQuestions((prev) => prev.filter((q) => q.id !== questionId))
        setTotalCount((prev) => Math.max(0, prev - 1))
      }
    })
  }

  const totalPages = Math.ceil(totalCount / pageSize) || 1

  return (
    <div className="space-y-6">
      {/* Alert */}
      {alert && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-xs sm:text-sm font-medium shadow-md ${
            alert.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2">
            <span>{alert.type === 'success' ? '✓' : '⚠'}</span>
            <span>{alert.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setAlert(null)}
            className="text-xs opacity-70 hover:opacity-100 font-bold ml-4"
          >
            &times;
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-xl">
        {/* Status Pill Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { key: 'pending', label: 'Pending Review', badgeColor: 'bg-amber-400' },
            { key: 'approved', label: 'Approved Live', badgeColor: 'bg-emerald-400' },
            { key: 'rejected', label: 'Rejected', badgeColor: 'bg-rose-400' },
            { key: 'all', label: 'All Questions', badgeColor: 'bg-slate-400' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleStatusFilterChange(tab.key)}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-2 ${
                selectedStatus === tab.key
                  ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-slate-900 shadow-md shadow-indigo-600/30'
                  : 'bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${tab.badgeColor}`}></span>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search & Category Filter */}
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value)
              fetchFilteredQuestions(selectedStatus, e.target.value, searchQuery, 1)
            }}
            className="bg-slate-100 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-indigo-500 font-medium"
          >
            <option value="">All Categories</option>
            <option value="1">Cat 1: BCS Prep</option>
            <option value="2">Cat 2: General Knowledge</option>
            <option value="3">Cat 3: Science & Tech</option>
            <option value="4">Cat 4: Sports</option>
            <option value="5">Cat 5: Literature</option>
            <option value="6">Cat 6: International</option>
          </select>

          <div className="relative">
            <input
              type="text"
              placeholder="Search prompt or options..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-slate-100 border border-slate-300 rounded-xl pl-3 pr-8 py-2 text-xs text-slate-900 focus:outline-none focus:border-indigo-500 w-48 sm:w-64"
            />
            <button type="submit" className="absolute right-2.5 top-2 text-slate-600 hover:text-slate-900">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
          </div>
        </form>
      </div>

      {/* Counter Bar */}
      <div className="flex items-center justify-between text-xs text-slate-600 px-1">
        <span>
          Displaying <strong className="text-slate-900">{optimisticQuestions.length}</strong> of{' '}
          <strong className="text-slate-900">{totalCount}</strong> questions in queue
        </span>
        {isPending && <span className="text-indigo-400 font-semibold animate-pulse">Syncing pipeline...</span>}
      </div>

      {/* Questions Cards List */}
      <div className="space-y-4">
        {optimisticQuestions.map((q) => {
          const isAnsOpt1 = q.answer === 'Option1' || q.answer?.toLowerCase() === q.option1?.toLowerCase()
          const isAnsOpt2 = q.answer === 'Option2' || q.answer?.toLowerCase() === q.option2?.toLowerCase()
          const isAnsOpt3 = q.answer === 'Option3' || q.answer?.toLowerCase() === q.option3?.toLowerCase()
          const isAnsOpt4 = q.answer === 'Option4' || q.answer?.toLowerCase() === q.option4?.toLowerCase()

          return (
            <div
              key={q.id}
              className={`bg-white border rounded-3xl p-6 transition shadow-lg ${
                q.status === 'pending'
                  ? 'border-amber-500/30'
                  : q.status === 'approved'
                  ? 'border-emerald-500/30'
                  : 'border-rose-500/30'
              }`}
            >
              {/* Question Card Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                    #{q.id}
                  </span>
                  <span className="text-slate-600">
                    Category: <strong className="text-slate-800">Cat {q.categoryId || 1}</strong>
                  </span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-slate-600">
                    Portal: <strong className="text-slate-800">{q.companyId || 15}</strong>
                  </span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-slate-600">
                    Complexity: <strong className="text-indigo-700">Level {q.weightage || '1'}</strong>
                  </span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-slate-600">{q.timeAllocated || 15}s allocated</span>
                </div>

                <div>
                  <span
                    className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                      q.status === 'approved'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                        : q.status === 'rejected'
                        ? 'bg-rose-50 border border-rose-200 text-rose-700'
                        : 'bg-amber-50 border border-amber-200 text-amber-700'
                    }`}
                  >
                    {q.status}
                  </span>
                </div>
              </div>

              {/* Question Prompt */}
              <div className="py-4">
                <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed">{q.text}</p>
              </div>

              {/* 4 Options Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
                <div
                  className={`p-3.5 rounded-2xl border text-xs sm:text-sm flex items-center justify-between transition ${
                    isAnsOpt1
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-bold ring-1 ring-emerald-500/40'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full  bg-slate-200/60 flex items-center justify-center text-[10px] font-mono">A</span>
                    {q.option1}
                  </span>
                  {isAnsOpt1 && (
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full uppercase font-black tracking-wider border border-emerald-200">
                      ✓ Correct Answer
                    </span>
                  )}
                </div>

                <div
                  className={`p-3.5 rounded-2xl border text-xs sm:text-sm flex items-center justify-between transition ${
                    isAnsOpt2
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-bold ring-1 ring-emerald-500/40'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full  bg-slate-200/60 flex items-center justify-center text-[10px] font-mono">B</span>
                    {q.option2}
                  </span>
                  {isAnsOpt2 && (
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full uppercase font-black tracking-wider border border-emerald-200">
                      ✓ Correct Answer
                    </span>
                  )}
                </div>

                <div
                  className={`p-3.5 rounded-2xl border text-xs sm:text-sm flex items-center justify-between transition ${
                    isAnsOpt3
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-bold ring-1 ring-emerald-500/40'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full  bg-slate-200/60 flex items-center justify-center text-[10px] font-mono">C</span>
                    {q.option3 || '—'}
                  </span>
                  {isAnsOpt3 && (
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full uppercase font-black tracking-wider border border-emerald-200">
                      ✓ Correct Answer
                    </span>
                  )}
                </div>

                <div
                  className={`p-3.5 rounded-2xl border text-xs sm:text-sm flex items-center justify-between transition ${
                    isAnsOpt4
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-bold ring-1 ring-emerald-500/40'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full  bg-slate-200/60 flex items-center justify-center text-[10px] font-mono">D</span>
                    {q.option4 || '—'}
                  </span>
                  {isAnsOpt4 && (
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full uppercase font-black tracking-wider border border-emerald-200">
                      ✓ Correct Answer
                    </span>
                  )}
                </div>
              </div>

              {/* Action Bar */}
              <div className="mt-4 pt-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600">
                  Target Match: <span className="font-mono text-indigo-700 font-bold">{q.answer}</span>
                </div>

                <div className="flex items-center gap-2">
                  {q.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleAuditAction(q.id, 'approved')}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/30 transition disabled:opacity-50 inline-flex items-center gap-1.5"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                      </svg>
                      Approve for Live Play
                    </button>
                  )}

                  {q.status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleAuditAction(q.id, 'rejected')}
                      className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition disabled:opacity-50 inline-flex items-center gap-1.5"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      Reject
                    </button>
                  )}

                  {q.status !== 'pending' && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleAuditAction(q.id, 'pending')}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-300 transition"
                    >
                      Reset to Quarantine
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleDelete(q.id)}
                    className="px-3 py-2 text-xs text-slate-500 hover:text-rose-400 font-medium transition"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          )
        })}

        {optimisticQuestions.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-3xl p-16 text-center text-slate-600 shadow-lg">
            <svg className="w-14 h-14 mx-auto text-slate-600 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="text-base font-bold text-slate-900">No questions in this filter</div>
            <p className="text-xs text-slate-500 mt-1">
              All questions in this category or status have been verified, or try searching with different keywords.
            </p>
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 border-t border-slate-200 text-xs">
          <button
            type="button"
            disabled={page <= 1 || isPending}
            onClick={() => fetchFilteredQuestions(selectedStatus, selectedCategory, searchQuery, page - 1)}
            className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 transition font-semibold"
          >
            &larr; Previous Page
          </button>
          <span className="text-slate-600">
            Page <strong className="text-slate-900">{page}</strong> of <strong className="text-slate-900">{totalPages}</strong>
          </span>
          <button
            type="button"
            disabled={page >= totalPages || isPending}
            onClick={() => fetchFilteredQuestions(selectedStatus, selectedCategory, searchQuery, page + 1)}
            className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 transition font-semibold"
          >
            Next Page &rarr;
          </button>
        </div>
      )}
    </div>
  )
}
