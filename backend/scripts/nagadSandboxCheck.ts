/**
 * Checks the Nagad keys and crypto against the configured Nagad server without charging anyone:
 * Initialize (DIRECT_DEBIT_TOKEN_GEN) + Place Order with amount 0 returns the consent page URL.
 * Nothing is saved. Run: bun --env-file=.env run scripts/nagadSandboxCheck.ts
 */
import { NagadClient, NagadPurpose, newOrderId } from '../src/lib/nagad/client'

const client = new NagadClient()
const init = await client.initialize(NagadPurpose.TokenGen, newOrderId('AU'))
console.log('initialize ok: paymentReferenceId received, Nagad signature verified')
const order = await client.placeOrder(init, 0, `QZCHECK${Date.now()}`, null)
const page = client.isNagadPage(order.redirectUrl)
console.log('place order:', { success: order.success, status: order.status, statusCode: order.statusCode, consentPageHost: page?.host ?? null })
if (!order.success || !page) process.exit(1)
