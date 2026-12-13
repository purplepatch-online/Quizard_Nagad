import { sendStarcom, StarcomDeliveryError, starcomRetrySeconds } from './starcom'

export async function deliverStarcomJob(db: any, job: any, secret: string, transport: typeof fetch = fetch) {
  let status: string
  let httpStatus: number | null = null
  let conversionId: string | null = null
  let error: string | null = null
  try {
    const result = await sendStarcom(job.request_body, secret, transport)
    httpStatus = result.status
    conversionId = result.conversionId
    status = conversionId ? 'sent' : 'accepted_missing_receipt'
    if (!conversionId) error = 'HTTP 200 without a valid conversion_id; reconcile with Starcom; do not resend'
  } catch (failure) {
    if (!(failure instanceof StarcomDeliveryError)) throw failure
    httpStatus = failure.status
    error = failure.message
    status = failure.retryable ? 'queued' : 'failed'
  }
  // A received 200 never takes a retry path, including a malformed receipt.
  await db.begin(async (tx: any) => {
    await tx`insert into starcom_delivery_attempts(job_id, attempt, http_status, conversion_id, error)
      values (${job.id}, ${job.attempts}, ${httpStatus}, ${conversionId}, ${error}) on conflict do nothing`
    await tx`update starcom_conversion_jobs set status = case when ${status}='queued'
        and expires_at <= (now() at time zone 'Asia/Dhaka') + (${starcomRetrySeconds(job.attempts)} * interval '1 second')
        then 'expired' else ${status} end,
      conversion_id=${conversionId}, http_status=${httpStatus}, last_error=${error},
      available_at=(now() at time zone 'Asia/Dhaka') + (${starcomRetrySeconds(job.attempts)} * interval '1 second'),
      updated_at=(now() at time zone 'Asia/Dhaka') where id=${job.id} and status='sending'`
  })
}
