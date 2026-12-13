import { expect, test } from 'bun:test'
import { starcomOfferAmount } from '../src/lib/starcomOffer'

test('301 Tournament uses BDT 40 without changing another source or game', () => {
  expect(starcomOfferAmount({ campaign_id: 301 }, 150, 30)).toBe(40)
  expect(starcomOfferAmount({ campaign_id: 295 }, 150, 30)).toBe(30)
  expect(starcomOfferAmount({ campaign_id: 301 }, 149, 30)).toBe(30)
  expect(starcomOfferAmount(null, 150, 30)).toBe(30)
})
