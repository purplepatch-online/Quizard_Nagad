import {beforeAll,expect,test} from 'bun:test'
import {initDatabaseSchema} from '../scripts/initTestDb'
import {buildReport} from '../src/analytics/reportService'
import {parseReportFilters} from '../src/analytics/filters'
beforeAll(async()=>{await initDatabaseSchema()})

test('concurrent equivalent subscription summary requests share one report result',async()=>{
 const f=parseReportFilters({from:'2039-01-01',to:'2039-01-01'},new Date('2039-01-02T12:00:00+06:00'))
 const user=1900000000+Math.floor(Math.random()*100000)
 const [a,b]=await Promise.all([buildReport('subscriptions/overview',f,user),buildReport('subscriptions/overview',{...f,page:5,pageSize:100,sort:'rating'},user)])
 expect(a).toBe(b)
 expect(a.scope).toMatchObject({from:'2039-01-01',to:'2039-01-01',page:1,pageSize:25})
 expect(a.metrics.find((m:any)=>m.key==='provisional_users')).toBeDefined()
})

test('failed report requests release shared work so a later retry starts afresh',async()=>{
 const f=parseReportFilters({from:'2039-01-01',to:'2039-01-01'},new Date('2039-01-02T12:00:00+06:00'))
 const user=1900100000+Math.floor(Math.random()*100000)
 const results=await Promise.allSettled([buildReport('missing-report',f,user),buildReport('missing-report',f,user)])
 expect(results[0].status).toBe('rejected')
 expect(results[1].status).toBe('rejected')
 const first=(results[0] as PromiseRejectedResult).reason
 expect((results[1] as PromiseRejectedResult).reason).toBe(first)
 const retry=await buildReport('missing-report',f,user).catch(error=>error)
 expect(retry).not.toBe(first)
 expect(retry.message).toBe('Report not found.')
})
