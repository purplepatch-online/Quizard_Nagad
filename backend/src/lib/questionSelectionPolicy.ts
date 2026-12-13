export type QuestionSelectionMode = 'adaptive' | 'balanced' | 'random'

// CMS already uses six complexity levels. Legacy arrays are interpreted as
// their rounded mean; malformed legacy labels fall back to Standard (level 2).
export function questionDifficultyLevels(value: unknown): number[] | null {
  let parsed = value
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed) } catch { return null }
  }
  const levels = Array.isArray(parsed) ? parsed : [parsed]
  if (!levels.length || levels.some(level => !Number.isInteger(level) || Number(level) < 1 || Number(level) > 6)) return null
  return levels as number[]
}

export function normalizeQuestionDifficulty(value: unknown): number {
  const levels = questionDifficultyLevels(value)
  return levels ? Math.round(levels.reduce((sum, level) => sum + level, 0) / levels.length) : 2
}

export function selectionMode(theme: unknown, defaultMode: unknown = 'adaptive'): QuestionSelectionMode {
  try {
    const parsed = typeof theme === 'string' ? JSON.parse(theme) : theme
    const mode = (parsed as any)?.questionSelectionMode ?? defaultMode
    return ['adaptive', 'balanced', 'random'].includes(mode) ? mode : 'adaptive'
  } catch { return ['balanced', 'random'].includes(String(defaultMode)) ? defaultMode as QuestionSelectionMode : 'adaptive' }
}

// One or two rounds are insufficient to treat an extreme rating as reliable.
// Start a new event at 30, then progressively trust its latest three ratings.
export function selectionRating(recentRatings: Array<{ rating_after: unknown }>): number {
  const values = recentRatings.filter(row => row.rating_after != null && Number.isFinite(Number(row.rating_after)))
  if (!values.length) return 30
  const confidence = Math.min(values.length / 3, 1)
  const latest = Math.max(0, Math.min(60, Number(values[0].rating_after)))
  return 30 + confidence * (latest - 30)
}

export function difficultyMix(rating: number, trial = false, mode: QuestionSelectionMode = 'adaptive'): number[] {
  if (trial) return [0.7, 0.3, 0, 0, 0, 0]
  if (mode !== 'adaptive') return [1, 1, 1, 1, 1, 1]
  const value = Number.isFinite(rating) ? Math.max(0, Math.min(60, rating)) : 30
  if (value < 20) return [0.60, 0.25, 0.10, 0.04, 0.01, 0]
  if (value < 30) return [0.30, 0.40, 0.20, 0.08, 0.02, 0]
  if (value < 40) return [0.10, 0.20, 0.40, 0.20, 0.08, 0.02]
  if (value < 50) return [0.05, 0.10, 0.20, 0.40, 0.20, 0.05]
  if (value < 60) return [0.02, 0.05, 0.10, 0.23, 0.40, 0.20]
  return [0.01, 0.02, 0.07, 0.15, 0.25, 0.50]
}

export function difficultyQuotas(count: number, weights: number[]): number[] {
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid question count')
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const exact = weights.map(weight => count * weight / total)
  const quotas = exact.map(Math.floor)
  const remaining = count - quotas.reduce((sum, quota) => sum + quota, 0)
  const order = exact.map((quota, i) => ({ i, fraction: quota - quotas[i] }))
    .sort((a, b) => b.fraction - a.fraction || a.i - b.i)
  for (let i = 0; i < remaining; i++) quotas[order[i].i]++
  return quotas
}

export type QuestionCandidate = { id: number | string; difficulty: number; recently_seen: boolean }

export function chooseQuestionCandidates<T extends QuestionCandidate>(candidates: T[], quotas: number[], random = Math.random): T[] {
  const chosen: T[] = []
  const selectedIds = new Set<number>()
  const vacancies: number[] = []
  // Take exact difficulty quotas from the unseen pool first.
  for (let i = 0; i < quotas.length; i++) {
    let needed = quotas[i]
    for (const candidate of candidates) {
      if (!needed) break
      if (candidate.difficulty !== i + 1 || candidate.recently_seen || selectedIds.has(Number(candidate.id))) continue
      chosen.push(candidate); selectedIds.add(Number(candidate.id)); needed--
    }
    for (let j = 0; j < needed; j++) vacancies.push(i + 1)
  }
  // Exhaust unseen questions, widening to the nearest difficulty, before
  // recycling any recently presented questions. Never duplicate an ID.
  for (const recentlySeen of [false, true]) {
    for (let i = 0; i < vacancies.length;) {
      const desired = vacancies[i]
      let best: T | undefined
      for (const candidate of candidates) {
        if (candidate.recently_seen !== recentlySeen || selectedIds.has(Number(candidate.id))) continue
        if (!best || Math.abs(candidate.difficulty - desired) < Math.abs(best.difficulty - desired)) best = candidate
      }
      if (!best) break
      chosen.push(best); selectedIds.add(Number(best.id)); vacancies.splice(i, 1)
    }
  }
  // Difficulty should not dictate question order inside a round.
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[chosen[i], chosen[j]] = [chosen[j], chosen[i]]
  }
  return chosen
}
