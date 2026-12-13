import {describe,it,expect} from 'bun:test'
import {campaignInput,campaignState,dateTime,landingConfig,recipients} from '../src/lib/campaignValidation'
describe('campaign safety and business boundaries',()=>{
 const draft={name:'Example',slug:'quiz-offer',event_id:150,landing_id:1,lookback_days:30}
 it('rejects invalid QCID resources and ambiguous identifiers',()=>{
  expect(()=>campaignInput({...draft,slug:'../admin'})).toThrow()
  expect(()=>campaignInput({...draft,event_id:-1})).toThrow()
  expect(()=>campaignInput({...draft,lookback_days:0})).toThrow()
 })
 it('rejects impossible dates and reversed campaign intervals',()=>{
  expect(()=>dateTime('2026-02-30T12:00')).toThrow()
  expect(()=>campaignInput({...draft,start_at:'2026-10-09T10:00',end_at:'2026-10-08T10:00'})).toThrow()
 })
 it('uses Bangladesh instants and an exclusive end boundary',()=>{
  const c={lifecycle:'published',start_at:'2026-10-08T00:00',end_at:'2026-10-09T00:00'}
  expect(campaignState(c,Date.parse('2026-10-07T17:59:59Z'))).toBe('upcoming')
  expect(campaignState(c,Date.parse('2026-10-07T18:00:00Z'))).toBe('active')
  expect(campaignState(c,Date.parse('2026-10-08T18:00:00Z'))).toBe('ended')
  expect(campaignState({...c,lifecycle:'paused'})).toBe('unavailable')
 })
 it('rejects executable media URLs and invalid accent values',()=>{
  expect(()=>landingConfig({layout:'image',image:'javascript:alert(1)'})).toThrow()
  expect(()=>landingConfig({layout:'image',image:'//evil.example/file.png'})).toThrow()
  expect(()=>landingConfig({layout:'image',accent:'red;display:none'})).toThrow()
 })
 it('validates and deduplicates delivery recipients',()=>{
  expect(recipients('Example@example.com, example@example.com')).toEqual(['example@example.com'])
  expect(()=>recipients('bad-address')).toThrow()
  expect(()=>recipients([])).toThrow()
 })
})
