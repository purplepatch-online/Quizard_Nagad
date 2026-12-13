export async function readAnalyticsResponse(response) {
  const timedOut = [408, 504, 524].includes(response.status)
  const fallback = timedOut
    ? 'The report took too long to generate. Choose a shorter date range or retry.'
    : `The analytics service could not return the report (HTTP ${response.status}). Please retry.`
  let data
  try { data = await response.json() } catch { return { error: response.ok ? 'The analytics service returned an invalid response. Please retry.' : fallback } }
  return response.ok ? data : { error: data?.error || fallback }
}
