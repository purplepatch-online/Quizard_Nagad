import sql from '../../db'
import { recordLedgerEvent } from '../paymentLedger'
import { sendSms, type SmsPurpose } from '../reveSms'
import { DEAD_TOKEN_REASONS, NagadClient, NagadPurpose, newOrderId, parseNagadTime, type NagadPlaceOrder } from './client'
import { renewalConfig } from './config'
import { protectToken, unprotectToken } from './tokenVault'

/**
 * Quizard subscriptions paid with Nagad Direct Debit, in place of bKash's recurring subscriptions.
 *
 * One game/tournament: Nagad's consent page (number, OTP, PIN) gives a token (Authorization), the first week is
 * charged with that token, and every period the renewal job charges it again, with a reminder SMS the day before.
 * Consent and payment are separate Nagad calls (DIRECT_DEBIT_TOKEN_GEN, then DIRECT_DEBIT_TOKEN_TXN).
 *
 * The rest of Quizard reads the bKash-era ledger (subscription_subscriptions + subscription_webhook_events).
 * Every Nagad event is written there in the shape bKash used: SUCCEEDED after consent, SUCCEEDED_PAYMENT for every
 * paid period, FAILED_PAYMENT for a failed debit, CANCELLED when the player unsubscribes or renewals keep failing.
 */

export const SubStatus = { PendingAuthorization: 1, Active: 2, PastDue: 3, Cancelled: 4, Expired: 5, Failed: 6 } as const
export const PaymentKind = { Authorization: 1, Charge: 2 } as const
export const PaymentState = { Pending: 1, Succeeded: 2, Failed: 3 } as const

const LIVE = [SubStatus.PendingAuthorization, SubStatus.Active, SubStatus.PastDue]

export type NagadSubscription = {
  id: number
  user_id: number
  msisdn: string
  event_id: number
  service_type: string
  game_name: string
  weekly_fee: string | number
  first_payment_amount: string | number | null
  period_days: number
  nagad_customer_id: string
  subscription_request_id: string
  ledger_subscription_id: number | null
  status: number
  created_at: Date
  activated_at: Date | null
  paid_until: Date | null
  next_charge_at: Date | null
  reminder_sent_for: Date | null
  failed_renewals: number
  cancelled_at: Date | null
  cancel_reason: string | null
}

export type NagadPaymentRow = {
  id: number
  subscription_id: number
  kind: number
  order_id: string
  payment_reference_id: string
  amount: string | number
  period_start: Date | null
  period_end: Date | null
  status: number
  status_code: string | null
  message: string | null
  nagad_txn_id: string | null
  created_at: Date
  completed_at: Date | null
}

export type Outcome = 'SUCCEEDED' | 'PENDING' | 'CANCELLED' | 'FAILED'

/**
 * The Nagad customerId for one player and one game (5 to 50 characters). Each game has its own customerId,
 * so each game gets its own Nagad approval and token: approving one game never lets another be charged.
 */
export const customerIdFor = (userId: number, eventId: number) => `QZ${userId}E${eventId}`

export const newSubscriptionRequestId = (msisdn: string, eventId: number) =>
  `QZ-${String(msisdn).replace(/\D/g, '')}-${eventId}-${crypto.randomUUID()}`

/** A short message for the player from a Nagad error code (guide 5.9.3), or null for the generic one. */
export const friendlyError = (reason: string | null | undefined): string | null => {
  switch (reason) {
    case '16_0006_106': case '50_0026_851': return 'Not enough balance in your Nagad account.'
    case '16_0006_078': return 'Your Nagad account is suspended.'
    case '16_0006_079': return 'This Nagad account cannot be used.'
    case '16_0006_090': case '16_0006_091': return 'Your Nagad approval has expired. Please approve again.'
    case '16_0006_098': return "The amount is below Nagad's minimum."
    case '16_0006_099': case '50_0026_838': return 'The amount is above your Nagad limit.'
    case '16_0006_101': case '16_0006_102': return 'Your daily Nagad limit is reached. Please try again tomorrow.'
    case '16_0006_103': case '16_0006_104': return 'Your monthly Nagad limit is reached.'
    case '16_0006_118': return 'Nagad already has an approval for this account. Please contact support.'
    case '16_0003_016': return 'The Nagad session expired. Please try again.'
    case '16_0003_072': return 'Too many wrong PIN attempts on Nagad.'
    case '1012': return 'Too many wrong OTP attempts on Nagad.'
    case '9999': return "You cancelled on Nagad's page."
    default: return null
  }
}

const money = (value: unknown) => Number(Number(value).toFixed(2))
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86400_000)
const addHours = (date: Date, hours: number) => new Date(date.getTime() + hours * 3600_000)

/** Bangladesh calendar date (yyyy-mm-dd) of an instant. */
const dhakaDate = (date: Date) => new Date(date.getTime() + 6 * 3600_000).toISOString().slice(0, 10)

/** "15 Dec 2026" in Bangladesh time. */
export const formatDhakaDate = (date: Date | null | undefined) => date
  ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' }).format(date)
  : ''

/** When the reminder for a renewal at `nextCharge` is due: the day before, at hh:mm, Bangladesh time. */
export const reminderDueAt = (nextCharge: Date, timeOfDay = renewalConfig().reminderTimeOfDay) => {
  const [hour, minute] = timeOfDay.split(':').map(Number)
  const dayBefore = dhakaDate(addDays(nextCharge, -1))
  const hh = String(Number.isFinite(hour) ? hour : 10).padStart(2, '0')
  const mm = String(Number.isFinite(minute) ? minute : 0).padStart(2, '0')
  return new Date(`${dayBefore}T${hh}:${mm}:00+06:00`)
}

export class NagadSubscriptionService {
  constructor(
    readonly nagad: NagadClient = new NagadClient(),
    private readonly clock: () => Date = () => new Date(),
    private readonly sms: (phone: string, text: string, purpose: SmsPurpose) => Promise<unknown> = sendSms,
  ) {}

  // ------------------------------------------------------------------ reads

  async byId(id: number) {
    return (await sql<NagadSubscription[]>`select * from nagad_subscriptions where id = ${id}`)[0] ?? null
  }

  async byRequestId(requestId: string) {
    return (await sql<NagadSubscription[]>`select * from nagad_subscriptions where subscription_request_id = ${requestId}`)[0] ?? null
  }

  /** The newest live (pending, active or past-due) Nagad subscription of a player for one service. */
  async liveFor(userId: number, serviceType: string) {
    return (await sql<NagadSubscription[]>`
      select * from nagad_subscriptions
      where user_id = ${userId} and lower(service_type) = lower(${serviceType}) and status = any(${LIVE})
      order by id desc limit 1
    `)[0] ?? null
  }

  private async activeToken(customerId: string) {
    const now = this.clock()
    return (await sql`
      select * from nagad_tokens
      where nagad_customer_id = ${customerId} and revoked_at is null and (expires_at is null or expires_at > ${now})
      order by created_at desc limit 1
    `)[0] ?? null
  }

  // ------------------------------------------------------------------ start (consent)

  /**
   * Starts a subscription and returns the URL of Nagad's consent page. The ledger row
   * (subscription_subscriptions, status PENDING) is created by the caller and linked here.
   */
  async start(args: {
    userId: number
    msisdn: string
    eventId: number
    serviceType: string
    gameName: string
    weeklyFee: number
    firstPaymentAmount: number | null
    periodDays: number
    subscriptionRequestId: string
    ledgerSubscriptionId: number | null
  }): Promise<{ redirectUrl: string; subscriptionId: number } | { error: string; subscriptionId?: number }> {
    const now = this.clock()
    const live = await this.liveFor(args.userId, args.serviceType)
    if (live && (live.status === SubStatus.Active || live.status === SubStatus.PastDue)) {
      return { error: 'You already have this subscription.', subscriptionId: live.id }
    }
    // An earlier attempt the player did not finish on Nagad's page.
    if (live) await sql`update nagad_subscriptions set status = ${SubStatus.Failed} where id = ${live.id} and status = ${SubStatus.PendingAuthorization}`

    const customerId = customerIdFor(args.userId, args.eventId)
    const sub = (await sql<NagadSubscription[]>`
      insert into nagad_subscriptions
        (user_id, msisdn, event_id, service_type, game_name, weekly_fee, first_payment_amount, period_days,
         nagad_customer_id, subscription_request_id, ledger_subscription_id, status, created_at)
      values
        (${args.userId}, ${args.msisdn}, ${args.eventId}, ${args.serviceType}, ${args.gameName.slice(0, 200)},
         ${money(args.weeklyFee)}, ${args.firstPaymentAmount ? money(args.firstPaymentAmount) : null}, ${args.periodDays},
         ${customerId}, ${args.subscriptionRequestId}, ${args.ledgerSubscriptionId}, ${SubStatus.PendingAuthorization}, ${now})
      returning *
    `)[0]

    // Every new subscription asks for consent. A leftover approval for this game (its cancel did not reach
    // Nagad) is cancelled first: Nagad refuses a second approval for the same customerId (16_0006_118).
    const leftover = await this.activeToken(customerId)
    if (leftover) {
      try {
        if (leftover.masked_account_no) {
          await this.nagad.cancelAuthorization(customerId, leftover.masked_account_no, unprotectToken(leftover.protected_token))
        }
      } catch (error: any) {
        console.warn('[nagad] could not cancel the old approval', { customerId, message: error?.message })
      }
      await sql`update nagad_tokens set revoked_at = ${this.clock()} where id = ${leftover.id}`
    }

    let authorizationId: number | null = null
    let error: string | null = null
    try {
      const init = await this.nagad.initialize(NagadPurpose.TokenGen, newOrderId('AU'))
      authorizationId = (await sql`
        insert into nagad_payments (subscription_id, kind, order_id, payment_reference_id, amount, status, created_at)
        values (${sub.id}, ${PaymentKind.Authorization}, ${init.orderId}, ${init.paymentReferenceId}, 0, ${PaymentState.Pending}, ${this.clock()})
        returning id
      `)[0].id
      const order = await this.nagad.placeOrder(init, 0, customerId, null)
      const page = order.success ? this.nagad.isNagadPage(order.redirectUrl) : null
      if (page) return { redirectUrl: page.toString(), subscriptionId: sub.id }
      if (order.success) console.error('[nagad] Nagad returned an authorization page we do not trust', { url: order.redirectUrl })
      await sql`update nagad_payments set status_code = ${order.statusCode}, message = ${(order.message ?? '').slice(0, 300) || null} where id = ${authorizationId}`
      error = friendlyError(order.reason ?? order.statusCode)
    } catch (failure: any) {
      console.error('[nagad] could not start authorization', { subscriptionId: sub.id, message: failure?.message })
      error = friendlyError(failure?.reason)
      if (authorizationId) await sql`update nagad_payments set message = ${String(failure?.message ?? '').slice(0, 300)} where id = ${authorizationId}`
    }

    if (authorizationId) {
      await sql`update nagad_payments set status = ${PaymentState.Failed}, completed_at = ${this.clock()} where id = ${authorizationId}`
    }
    await sql`update nagad_subscriptions set status = ${SubStatus.Failed} where id = ${sub.id}`
    await this.ledger(sub, { subscriptionStatus: 'FAILED' }, 'start-failed')
    return { error: error ?? 'Nagad is not available right now. Please try again.', subscriptionId: sub.id }
  }

  // ------------------------------------------------------------------ callback

  /**
   * Nagad's browser redirect after its consent / OTP / PIN pages. The query is not trusted on its own: the payment
   * must be one we started, the customer must match, and the token must decrypt with our symmetric key (only Nagad
   * has it). Safe to call more than once.
   */
  async handleCallback(query: Record<string, string>): Promise<{ sub: NagadSubscription; outcome: Outcome } | null> {
    const q = (key: string) => {
      const value = query[key] ?? query[key.toLowerCase()]
      return typeof value === 'string' && value.trim() ? value.trim() : null
    }
    const paymentRef = q('payment_ref_id')
    if (!this.nagad.isOurMerchant(q('merchant')) || !paymentRef) return null
    const payment = (await sql<NagadPaymentRow[]>`select * from nagad_payments where payment_reference_id = ${paymentRef} order by id desc limit 1`)[0]
    if (!payment) return null
    if (q('order_id') && q('order_id') !== payment.order_id) {
      console.warn('[nagad] callback order id does not match', { paymentRef })
      return null
    }
    let sub = await this.byId(payment.subscription_id)
    if (!sub) return null

    // A direct debit result: the query is not proof, ask Nagad (Check Payment Status).
    if (payment.kind === PaymentKind.Charge) {
      if (payment.status === PaymentState.Pending) await this.reconcileCharge(payment)
      sub = (await this.byId(sub.id))!
      return { sub, outcome: this.outcome(sub) }
    }
    if (payment.status !== PaymentState.Pending) return { sub, outcome: this.outcome(sub) }

    const now = this.clock()
    const statusCode = q('status_code')
    let plainToken: string | null = null
    if (q('status') === 'Success' && q('token') && q('customer_id') === sub.nagad_customer_id) {
      try { plainToken = this.nagad.decryptToken(q('token')!) }
      catch { console.warn('[nagad] callback token did not decrypt', { paymentRef }) }
    }

    if (!plainToken) {
      const aborted = q('status') === 'Aborted' || statusCode === '9999'
      const message = q('status') === 'Success'
        ? "Nagad's answer could not be verified. Please try again."
        : friendlyError(statusCode) ?? (aborted ? "You cancelled on Nagad's page." : 'Nagad approval did not go through.')
      const claimed = await sql`
        update nagad_payments set status = ${PaymentState.Failed}, status_code = ${statusCode}, message = ${message.slice(0, 300)},
          nagad_txn_id = ${q('issuer_payment_ref')}, completed_at = ${now}
        where id = ${payment.id} and status = ${PaymentState.Pending} returning id
      `
      if (claimed.length) {
        await sql`update nagad_subscriptions set status = ${SubStatus.Failed} where id = ${sub.id} and status = ${SubStatus.PendingAuthorization}`
        await this.ledger(sub, { subscriptionStatus: 'FAILED' }, `consent-${payment.id}`)
      }
      sub = (await this.byId(sub.id))!
      return { sub, outcome: aborted ? 'CANCELLED' : 'FAILED' }
    }

    // Claim the authorization once: a second callback (refresh) must not save a second token or charge twice.
    const claimed = await sql`
      update nagad_payments set status = ${PaymentState.Succeeded}, status_code = ${statusCode}, message = 'Approved',
        nagad_txn_id = ${q('issuer_payment_ref')}, completed_at = ${now}
      where id = ${payment.id} and status = ${PaymentState.Pending} returning id
    `
    if (!claimed.length) {
      sub = (await this.byId(sub.id))!
      return { sub, outcome: this.outcome(sub) }
    }
    await sql.begin(async (tx) => {
      await tx`update nagad_tokens set revoked_at = ${now} where nagad_customer_id = ${sub!.nagad_customer_id} and revoked_at is null`
      await tx`
        insert into nagad_tokens (user_id, nagad_customer_id, protected_token, masked_account_no, expires_at, created_at)
        values (${sub!.user_id}, ${sub!.nagad_customer_id}, ${protectToken(plainToken!)}, ${q('account_no')},
                ${parseNagadTime(q('token_expiry_dt'))}, ${now})
      `
    })

    await this.charge(sub)
    sub = (await this.byId(sub.id))!
    return { sub, outcome: this.outcome(sub) }
  }

  outcome(sub: NagadSubscription): Outcome {
    if (sub.status === SubStatus.Active || sub.status === SubStatus.PastDue) return 'SUCCEEDED'
    if (sub.status === SubStatus.PendingAuthorization) return 'PENDING'
    return 'FAILED'
  }

  // ------------------------------------------------------------------ charges

  /** Charges one period with the saved token: the first payment and every renewal. */
  async charge(sub: NagadSubscription): Promise<NagadPaymentRow | null> {
    const now = this.clock()
    const first = !sub.paid_until
    const amount = money(first && sub.first_payment_amount ? sub.first_payment_amount : sub.weekly_fee)
    const token = await this.activeToken(sub.nagad_customer_id)
    if (!token) {
      await this.failCharge(sub, first)
      return null
    }
    const plainToken = unprotectToken(token.protected_token)

    // Renewals: ask Nagad first whether the debit can go through, so a known "no" does not create a failed transaction.
    if (!first && token.masked_account_no) {
      let eligible: boolean | null = null
      try { eligible = await this.nagad.checkEligibility(sub.nagad_customer_id, token.masked_account_no, amount, plainToken) }
      catch (error: any) { console.warn('[nagad] eligibility check failed', { subscriptionId: sub.id, message: error?.message }) }
      if (eligible === false) {
        await this.failCharge(sub, first)
        return null
      }
    }

    // Claim the charge before talking to Nagad: the unique index allows one unsettled charge per subscription,
    // so two jobs or a job and a callback can never charge the same subscription at once.
    const orderId = newOrderId('DD')
    // A scheduled renewal continues the paid period exactly (no drift from the 15-minute job). After failed
    // renewals the player had no access, so the new period starts now.
    const paidUntil = sub.paid_until ? new Date(sub.paid_until) : null
    const periodStart = paidUntil && (paidUntil > now || sub.failed_renewals === 0) ? paidUntil : now
    let payment: NagadPaymentRow
    try {
      payment = (await sql<NagadPaymentRow[]>`
        insert into nagad_payments (subscription_id, kind, order_id, payment_reference_id, amount, period_start, period_end, status, created_at)
        values (${sub.id}, ${PaymentKind.Charge}, ${orderId}, '', ${amount}, ${periodStart}, ${addDays(periodStart, sub.period_days)}, ${PaymentState.Pending}, ${now})
        returning *
      `)[0]
    } catch (error: any) {
      if (error?.code === '23505') return null // another charge for this subscription is still unsettled
      throw error
    }

    try {
      const init = await this.nagad.initialize(NagadPurpose.TokenTxn, orderId)
      await sql`update nagad_payments set payment_reference_id = ${init.paymentReferenceId} where id = ${payment.id}`
      payment.payment_reference_id = init.paymentReferenceId
      let result: NagadPlaceOrder
      try {
        result = await this.nagad.placeOrder(init, amount, null, plainToken)
      } catch (error: any) {
        // Failed before the request was sent (signing / keys): nothing was charged.
        console.error('[nagad] place order could not be sent', { subscriptionId: sub.id, message: error?.message })
        result = { success: false, definitive: true, redirectUrl: null, status: null, statusCode: null, message: error?.message ?? null, txnId: null, reason: null }
      }
      const message = friendlyError(result.reason ?? result.statusCode) ?? result.message
      await sql`update nagad_payments set status_code = ${result.statusCode}, message = ${message ? message.slice(0, 300) : null},
        nagad_txn_id = ${result.txnId} where id = ${payment.id}`
      payment = { ...payment, status_code: result.statusCode, message, nagad_txn_id: result.txnId }

      if (!result.definitive) {
        // We do not know whether Nagad took the money. Ask now; otherwise the renewal job asks again later.
        await this.reconcileCharge(payment)
        return payment
      }
      if (!result.success && result.reason && DEAD_TOKEN_REASONS.has(result.reason)) {
        await sql`update nagad_tokens set revoked_at = ${this.clock()} where id = ${token.id}`
      }
      await this.settleCharge(payment, result.success)
      return payment
    } catch (error: any) {
      // Initialize failed: it only opens a session, nothing was charged.
      console.error('[nagad] initialize for a charge failed', { subscriptionId: sub.id, message: error?.message })
      await sql`update nagad_payments set message = ${String(error?.message ?? 'Initialize failed').slice(0, 300)} where id = ${payment.id}`
      await this.settleCharge(payment, false)
      return payment
    }
  }

  /** Marks a charge paid or failed (once) and updates its subscription: paid period, retries, ledger, SMS. */
  async settleCharge(payment: NagadPaymentRow, success: boolean) {
    const now = this.clock()
    const settled = await sql`
      update nagad_payments set status = ${success ? PaymentState.Succeeded : PaymentState.Failed}, completed_at = ${now}
      where id = ${payment.id} and status = ${PaymentState.Pending} returning id
    `
    if (!settled.length) return // already settled by someone else
    const sub = (await this.byId(payment.subscription_id))!
    const first = !(await sql`
      select 1 from nagad_payments where subscription_id = ${sub.id} and kind = ${PaymentKind.Charge}
        and status = ${PaymentState.Succeeded} and id <> ${payment.id} limit 1
    `).length

    if (!success) {
      await this.ledger(sub, { paymentStatus: 'FAILED_PAYMENT', paymentId: payment.id, amount: Number(payment.amount), firstPayment: first }, `pay-${payment.id}`)
      if (sub.status !== SubStatus.Cancelled) await this.failCharge(sub, first)
      return
    }

    const periodEnd = payment.period_end ? new Date(payment.period_end) : addDays(now, sub.period_days)
    const paidUntil = sub.paid_until && new Date(sub.paid_until) > periodEnd ? new Date(sub.paid_until) : periodEnd
    // A late success after the player cancelled still gives the paid period, without restarting renewals.
    const stillLive = sub.status !== SubStatus.Cancelled && sub.status !== SubStatus.Expired
    const updated = (await sql<NagadSubscription[]>`
      update nagad_subscriptions set
        status = ${stillLive ? SubStatus.Active : sub.status},
        next_charge_at = ${stillLive ? periodEnd : null},
        activated_at = coalesce(activated_at, ${now}),
        paid_until = ${paidUntil},
        failed_renewals = 0
      where id = ${sub.id} returning *
    `)[0]
    if (!sub.activated_at) {
      // bKash sent SUBSCRIPTION/SUCCEEDED once the customer approved.
      await this.ledger(updated, { subscriptionStatus: 'SUCCEEDED' }, `activated-${sub.id}`)
    }
    await this.ledger(updated, {
      paymentStatus: 'SUCCEEDED_PAYMENT',
      paymentId: payment.id,
      trxId: payment.nagad_txn_id ?? payment.order_id,
      amount: Number(payment.amount),
      dueDate: (payment.period_start ? new Date(payment.period_start) : now).toISOString(),
      nextPaymentDate: stillLive ? periodEnd.toISOString() : null,
      firstPayment: first,
    }, `pay-${payment.id}`)
    await this.notify(updated, renewalConfig().paidTemplate, stillLive ? periodEnd : null, first ? 'PaymentResult' : 'RenewalResult', Number(payment.amount))
  }

  /**
   * Settles a pending charge with Check Payment Status: after a Place Order without a clear answer,
   * on a direct-debit callback, and from the renewal job. Leaves it pending while Nagad is still processing.
   */
  async reconcileCharge(payment: NagadPaymentRow) {
    if (payment.kind !== PaymentKind.Charge || payment.status !== PaymentState.Pending) return
    const status = payment.payment_reference_id ? await this.nagad.verifyPayment(payment.payment_reference_id) : null
    if (status?.orderId && status.orderId !== payment.order_id) {
      console.error('[nagad] status is for another order', { ref: payment.payment_reference_id })
      return
    }
    const age = this.clock().getTime() - new Date(payment.created_at).getTime()
    if (status?.isSuccess) {
      await sql`update nagad_payments set nagad_txn_id = coalesce(nagad_txn_id, ${status.issuerPaymentRef}),
        status_code = coalesce(${status.statusCode}, status_code), message = 'Successful Transaction' where id = ${payment.id}`
      await this.settleCharge({ ...payment, nagad_txn_id: payment.nagad_txn_id ?? status.issuerPaymentRef }, true)
    } else if (status?.isFinalFailure || age > 24 * 3600_000) {
      // A day without a final answer: Nagad's sessions are long gone, treat it as not paid.
      await sql`update nagad_payments set status_code = coalesce(${status?.statusCode ?? null}, status_code),
        message = coalesce(message, ${status ? `Nagad status: ${status.status}` : 'No answer from Nagad.'}) where id = ${payment.id}`
      await this.settleCharge(payment, false)
    }
  }

  /** Settles charges left pending, and authorizations whose player never came back from Nagad. */
  async reconcilePending() {
    const now = this.clock()
    const charges = await sql<NagadPaymentRow[]>`
      select * from nagad_payments
      where kind = ${PaymentKind.Charge} and status = ${PaymentState.Pending} and created_at < ${new Date(now.getTime() - 120_000)}
      order by created_at limit 200
    `
    for (const payment of charges) {
      try { await this.reconcileCharge(payment) }
      catch (error: any) { console.error('[nagad] reconcile failed', { paymentId: payment.id, message: error?.message }) }
    }
    // Without the callback there is no token, so an old pending authorization is a failure.
    await sql`
      update nagad_payments set status = ${PaymentState.Failed}, completed_at = ${now}, message = 'Not completed on Nagad''s page.'
      where kind = ${PaymentKind.Authorization} and status = ${PaymentState.Pending} and created_at < ${addHours(now, -1)}
    `
  }

  // ------------------------------------------------------------------ cancel

  /** Unsubscribe: no more charges, no more reminders, and this game's Nagad approval is revoked. */
  async cancel(sub: NagadSubscription, reason: string | null, cancelledBy = 'USER') {
    const now = this.clock()
    await sql`
      update nagad_subscriptions set status = ${SubStatus.Cancelled}, cancelled_at = ${now},
        cancel_reason = ${reason ? reason.slice(0, 300) : null}, next_charge_at = null
      where id = ${sub.id}
    `
    await this.ledger(sub, { subscriptionStatus: 'CANCELLED', cancelledBy, timeStamp: now.toISOString() }, `cancel-${sub.id}`)

    const stillLive = (await sql`
      select 1 from nagad_subscriptions where nagad_customer_id = ${sub.nagad_customer_id} and status = any(${LIVE}) limit 1
    `).length > 0
    const token = stillLive ? null : await this.activeToken(sub.nagad_customer_id)
    if (!token) return
    try {
      if (token.masked_account_no && await this.nagad.cancelAuthorization(sub.nagad_customer_id, token.masked_account_no, unprotectToken(token.protected_token))) {
        await sql`update nagad_tokens set revoked_at = ${this.clock()} where id = ${token.id}`
      }
    } catch (error: any) {
      // Renewals already stopped. The next subscription to this game cancels the leftover approval first.
      console.warn('[nagad] could not cancel the approval at Nagad', { customerId: sub.nagad_customer_id, message: error?.message })
    }
  }

  // ------------------------------------------------------------------ jobs

  /** The day-before reminder SMS ("tomorrow BDT X will be taken"). Each renewal is reminded once. */
  async sendReminders() {
    const now = this.clock()
    const { reminderTemplate, reminderTimeOfDay } = renewalConfig()
    const candidates = await sql<NagadSubscription[]>`
      select * from nagad_subscriptions
      where status = ${SubStatus.Active} and period_days >= 2
        and next_charge_at > ${now} and next_charge_at <= ${addDays(now, 2)}
        and (reminder_sent_for is null or reminder_sent_for <> next_charge_at)
    `
    let sent = 0
    for (const candidate of candidates) {
      if (reminderDueAt(new Date(candidate.next_charge_at!), reminderTimeOfDay) > now) continue
      // Reload right before sending: a player who unsubscribed since the list was read gets no reminder.
      // The update claims the reminder, so two runs never send it twice.
      const claimed = (await sql<NagadSubscription[]>`
        update nagad_subscriptions set reminder_sent_for = next_charge_at
        where id = ${candidate.id} and status = ${SubStatus.Active} and next_charge_at is not null
          and next_charge_at > ${now}
          and (reminder_sent_for is null or reminder_sent_for <> next_charge_at)
        returning *
      `)[0]
      if (!claimed) continue
      await this.notify(claimed, reminderTemplate, new Date(claimed.next_charge_at!), 'RenewalReminder', Number(claimed.weekly_fee))
      sent++
    }
    return sent
  }

  /** Charges every subscription whose renewal (or retry) is due. */
  async renewDue() {
    // First settle charges whose result we did not get, so nobody is charged twice.
    await this.reconcilePending()
    const now = this.clock()
    const due = await sql<{ id: number }[]>`
      select id from nagad_subscriptions
      where status in (${SubStatus.Active}, ${SubStatus.PastDue}) and next_charge_at <= ${now}
      order by next_charge_at limit 500
    `
    let charged = 0
    for (const { id } of due) {
      const sub = await this.byId(id)
      if (!sub || (sub.status !== SubStatus.Active && sub.status !== SubStatus.PastDue) || !sub.next_charge_at || new Date(sub.next_charge_at) > now) continue
      try {
        if (await this.charge(sub)) charged++
      } catch (error: any) {
        console.error('[nagad] renewal failed', { subscriptionId: id, message: error?.message })
      }
    }
    // Players who never finished Nagad's pages (and no first charge is still being settled).
    await sql`
      update nagad_subscriptions s set status = ${SubStatus.Failed}
      where s.status = ${SubStatus.PendingAuthorization} and s.created_at < ${addHours(now, -1)}
        and not exists (select 1 from nagad_payments p where p.subscription_id = s.id and p.kind = ${PaymentKind.Charge} and p.status = ${PaymentState.Pending})
    `
    return charged
  }

  private async failCharge(sub: NagadSubscription, first: boolean) {
    if (first) {
      await sql`update nagad_subscriptions set status = ${SubStatus.Failed}, next_charge_at = null where id = ${sub.id}`
      await this.ledger(sub, { subscriptionStatus: 'FAILED' }, `first-failed-${sub.id}`)
      return
    }
    const { retryAfterHours, failedTemplate } = renewalConfig()
    const failures = sub.failed_renewals + 1
    if (failures <= retryAfterHours.length) {
      const retryAt = addHours(this.clock(), retryAfterHours[failures - 1])
      const updated = (await sql<NagadSubscription[]>`
        update nagad_subscriptions set status = ${SubStatus.PastDue}, failed_renewals = ${failures}, next_charge_at = ${retryAt}
        where id = ${sub.id} and status in (${SubStatus.Active}, ${SubStatus.PastDue}) returning *
      `)[0]
      if (updated) await this.notify(updated, failedTemplate, retryAt, 'RenewalResult', Number(sub.weekly_fee))
      return
    }
    await sql`
      update nagad_subscriptions set status = ${SubStatus.Expired}, failed_renewals = ${failures}, next_charge_at = null
      where id = ${sub.id}
    `
    await this.ledger(sub, { subscriptionStatus: 'CANCELLED', cancelledBy: 'RENEWAL_FAILED', timeStamp: this.clock().toISOString() }, `expired-${sub.id}`)
  }

  // ------------------------------------------------------------------ helpers

  /** Writes one event to the bKash-era ledger, in the shape bKash sent it. */
  private async ledger(sub: NagadSubscription, event: Record<string, unknown>, key: string) {
    try {
      await recordLedgerEvent({
        subscriptionRequestId: sub.subscription_request_id,
        subscriptionId: sub.id,
        subscriptionReference: 'NAGAD',
        payer: sub.msisdn,
        nextPaymentDate: sub.next_charge_at ? new Date(sub.next_charge_at).toISOString() : null,
        // The EventKey is built from these fields, so a retry of the same event is ignored and
        // each payment (its own paymentId) is a new event.
        ...event,
      } as any)
    } catch (error: any) {
      console.error('[nagad] ledger write failed', { subscriptionId: sub.id, key, message: error?.message })
    }
  }

  private async notify(sub: NagadSubscription, template: string, date: Date | null, purpose: SmsPurpose, amount: number) {
    const text = template
      .replaceAll('{amount}', Number(amount).toFixed(2).replace(/\.00$/, ''))
      .replaceAll('{game}', sub.game_name)
      .replaceAll('{tournament}', sub.game_name)
      .replaceAll('{date}', formatDhakaDate(date))
      .replaceAll('{url}', renewalConfig().manageUrl)
    try { await this.sms(sub.msisdn, text, purpose) }
    catch (error: any) { console.error('[nagad] SMS failed', { subscriptionId: sub.id, message: error?.message }) }
  }
}

let shared: NagadSubscriptionService | null = null
export const nagadSubscriptions = () => (shared ??= new NagadSubscriptionService())
