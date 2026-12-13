export const CONTENT_CATEGORY_IDS = [
  'nature_travel',
  'science_tech',
  'mystery_exploration',
  'economy_business',
  'earth_geography',
  'health_medicine',
  'bangladesh_current',
  'international_world',
  'history_heritage',
  'canaan_to_gaza',
] as const

export type ContentCategoryId = typeof CONTENT_CATEGORY_IDS[number]
