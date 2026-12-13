export const toRows = (value) => {
  if (Array.isArray(value)) return value;
  return value?.results || value?.data || value?.payments || value?.paymentHistory || [];
};

export const normalizePayment = (payment, index) => {
  const serviceType = payment?.serviceType
    ?? payment?.service_type
    ?? payment?.subs_type
    ?? payment?.subscriptionType
    ?? payment?.subscription_type;
  const rawStatus = String(
    payment?.status
      ?? payment?.transactionStatus
      ?? payment?.transaction_status
      ?? ''
  ).toLowerCase();
  const paymentDate = (['cancelled', 'canceled', 'expired', 'failed', 'rejected', 'unregistered'].includes(rawStatus)
    ? (payment?.cancelledTime ?? payment?.cancelled_time ?? payment?.statusDate ?? payment?.status_date)
    : null) ?? payment?.paymentDate
    ?? payment?.payment_date
    ?? payment?.date_time
    ?? payment?.date
    ?? payment?.createdAt
    ?? payment?.created_at;
  const duration = payment?.duration
    ?? payment?.weekDuration
    ?? payment?.week_duration
    ?? payment?.days
    ?? payment?.subscriptionDuration
    ?? payment?.subscription_duration;
  const paymentStatus = String(
    payment?.paymentStatus
      ?? payment?.payment_status
      ?? ''
  ).toLowerCase();
  const status = rawStatus;

  return {
    ...payment,
    id: payment?.id ?? payment?.paymentId ?? payment?.pk ?? `${serviceType || "payment"}-${paymentDate || index}`,
    serviceType: serviceType || "সাবস্ক্রিপশন",
    amount: payment?.amount ?? payment?.payment_amount ?? payment?.price ?? 0,
    paymentDate,
    duration,
    paymentStatus,
    status,
  };
};

export const isSuccessfulPayment = (payment) => {
  const pStatus = (payment.paymentStatus || '').toLowerCase();
  const sStatus = (payment.status || '').toLowerCase();

  const successValues = ['succeeded_payment', 'succeeded', 'success', 'successful', 'paid', 'completed'];

  // If paymentStatus is present, only succeeded payment counts as real paid money
  if (pStatus) {
    return successValues.includes(pStatus);
  }

  // Fallback to status if paymentStatus is not provided
  if (!sStatus) return true;
  return [...successValues, 'active', 'subscribed'].includes(sStatus);
};

export const isCancellationRecord = (payment) => [
  'cancelled', 'canceled', 'expired', 'failed', 'rejected', 'unregistered'
].includes(String(payment.status || '').toLowerCase());


// Naive database timestamps are Bangladesh-local values, independent of the browser timezone.
export function getPaymentTimestamp(value) {
  if (!value) return 0;
  const text = String(value).trim();
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00+06:00`
    : /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(text)
      ? `${text.replace(' ', 'T')}+06:00` : text;
  return Date.parse(normalized) || 0;
}

export function getVisiblePayments(payments) {
  return [...payments].filter(payment => isSuccessfulPayment(payment) || isCancellationRecord(payment))
    .sort((a, b) => getPaymentTimestamp(b.paymentDate) - getPaymentTimestamp(a.paymentDate));
}

export function formatPaymentDate(value) {
  const timestamp = getPaymentTimestamp(value);
  if (!timestamp) return 'তারিখ পাওয়া যায়নি';
  return new Intl.DateTimeFormat('bn-BD', {timeZone: 'Asia/Dhaka', day: 'numeric', month: 'long', year: 'numeric'}).format(new Date(timestamp));
}
