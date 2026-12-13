const first = value => Array.isArray(value) ? value[0] : value;
const positive = (value, fallback) => /^\d+$/.test(String(value ?? '')) && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : fallback;

export function parseAdminQuestionQuery(params = {}) {
  const level = positive(first(params.level), 0);
  const pageSize = positive(first(params.pageSize), 20);
  return {
    search: String(first(params.search) ?? '').trim(),
    status: ['pending','approved','rejected','inactive'].includes(first(params.status)) ? first(params.status) : '',
    eventId: String(positive(first(params.eventId), 0) || ''),
    categoryId: String(positive(first(params.categoryId), 0) || ''),
    level: level <= 6 ? String(level || '') : '',
    page: Math.min(positive(first(params.page), 1), 100000),
    pageSize: [20,50,100].includes(pageSize) ? pageSize : 20,
  };
}

export function adminQuestionHref(query) {
  const values = parseAdminQuestionQuery(query);
  const params = new URLSearchParams();
  for (const key of ['search','status','eventId','categoryId','level']) if (values[key]) params.set(key,values[key]);
  if (values.page !== 1) params.set('page',String(values.page));
  if (values.pageSize !== 20) params.set('pageSize',String(values.pageSize));
  return `/admin/questions${params.size ? `?${params}` : ''}`;
}
