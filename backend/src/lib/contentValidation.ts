import crypto from 'node:crypto'
import { CONTENT_CATEGORY_IDS } from './contentCategoryIds'

export type ContentQuizInput = {
  id?: number | string
  question?: unknown
  options?: unknown
  correct_answer?: unknown
  explanation?: unknown
}

export type ContentInput = {
  slug?: unknown
  title?: unknown
  front_image?: {
    title?: unknown
    source_url?: unknown
    local_path?: unknown
    caption?: unknown
  }
  nothi?: unknown
  quizzes?: unknown
  category_slug?: unknown
  categorySlug?: unknown
}

export type NormalizedContent = {
  title: string
  slug: string
  categorySlug: string
  nothi: string
  image: { title: string | null; sourceUrl: string | null; localPath: string | null; caption: string | null }
  quizzes: Array<{ position: number; question: string; options: Record<string, string>; correctAnswer: string; explanation: string }>
}

const clean = (value: unknown) => typeof value === 'string' ? value.trim() : ''

const slugify = (value: string) => {
  const ascii = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return ascii || `content-${Date.now()}`
}

export const validateContentJson = (value: unknown): { ok: true; content: NormalizedContent } | { ok: false; errors: Array<{ path: string; message: string }> } => {
  const body = (value && typeof value === 'object' ? value : {}) as ContentInput
  const errors: Array<{ path: string; message: string }> = []
  const title = clean(body.title)
  const requestedSlug = clean(body.slug)
  const slug = requestedSlug
    ? requestedSlug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '') || slugify(title)
    : slugify(title)
  const nothi = clean(body.nothi)
  const categorySlug = clean(body.category_slug ?? body.categorySlug) || 'uncategorized'
  if (!title) errors.push({ path: 'title', message: 'Title is required.' })
  if (!nothi) errors.push({ path: 'nothi', message: 'nothi markdown is required.' })
  if (categorySlug !== 'uncategorized' && !CONTENT_CATEGORY_IDS.includes(categorySlug as typeof CONTENT_CATEGORY_IDS[number])) errors.push({ path: 'category_slug', message: 'Choose a supported content category.' })
  const image = body.front_image && typeof body.front_image === 'object' ? body.front_image : {}
  const quizzes = Array.isArray(body.quizzes) ? body.quizzes as ContentQuizInput[] : []
  if (quizzes.length < 1 || quizzes.length > 10) errors.push({ path: 'quizzes', message: 'At least 1 and at most 10 quizzes are required.' })

  const normalizedQuizzes = quizzes.map((quiz, index) => {
    const path = `quizzes[${index}]`
    const question = clean(quiz?.question)
    const explanation = clean(quiz?.explanation)
    const rawOptions = quiz?.options && typeof quiz.options === 'object' ? quiz.options as Record<string, unknown> : {}
    const options: Record<string, string> = {}
    for (const key of ['A', 'B', 'C', 'D']) options[key] = clean(rawOptions[key])
    const correctAnswer = clean(quiz?.correct_answer).toUpperCase()
    if (!question) errors.push({ path: `${path}.question`, message: 'Question is required.' })
    for (const key of ['A', 'B', 'C', 'D']) if (!options[key]) errors.push({ path: `${path}.options.${key}`, message: `Option ${key} is required.` })
    if (!['A', 'B', 'C', 'D'].includes(correctAnswer)) errors.push({ path: `${path}.correct_answer`, message: 'Correct answer must be A, B, C, or D.' })
    if (!explanation) errors.push({ path: `${path}.explanation`, message: 'Explanation is required.' })
    return { position: index + 1, question, options, correctAnswer, explanation }
  })

  if (errors.length) return { ok: false, errors }
  const rawSourceUrl = clean(image.source_url)
  let normalizedSourceUrl = rawSourceUrl || null
  if (rawSourceUrl) {
    const match = rawSourceUrl.trim().match(/commons\.wikimedia\.org\/wiki\/File:(.+)$/i)
    if (match) {
      try {
        const rawFile = decodeURIComponent(match[1].split('?')[0]).replace(/ /g, '_')
        const hash = crypto.createHash('md5').update(rawFile).digest('hex')
        const encodedFile = encodeURIComponent(rawFile)
        normalizedSourceUrl = `https://upload.wikimedia.org/wikipedia/commons/${hash[0]}/${hash.slice(0, 2)}/${encodedFile}`
      } catch {}
    }
  }
  return {
    ok: true,
    content: {
      title, slug, categorySlug, nothi,
      image: { title: clean(image.title) || null, sourceUrl: normalizedSourceUrl, localPath: clean(image.local_path) || null, caption: clean(image.caption) || null },
      quizzes: normalizedQuizzes,
    },
  }
}
