import sql from '../db'
import type {ReportFilters} from './filters'
export type Metric={key:string;label:string;value:number|string|null;unit:'count'|'money'|'percent'|'seconds'|'rating'|'xp';description:string;reason?:string;change?:number|null}
export type Column={key:string;label:string;unit?:string}
export type ReportData={metrics:Metric[];series:any[];items:any[];total:number;columns:Column[];warnings:string[];source:string;extra?:any}
export const metric=(key:string,label:string,value:any,unit:Metric['unit']='count',description='',reason?:string):Metric=>({key,label,value:value==null?null:unit==='money'?String(value):Number(value),unit,description,...(reason?{reason}:{})})
export const empty=(source:string,warnings:string[]=[]):ReportData=>({metrics:[],series:[],items:[],total:0,columns:[],warnings,source})
export const columns=(...keys:string[]):Column[]=>keys.map(key=>({key,label:key.replace(/_/g,' ')}))
export const playerFilter=(f:ReportFilters,alias='u')=>sql.unsafe(`${alias}.is_staff=false and ${alias}.is_superuser=false ${f.includeTest?'':`and not exists (select 1 from analytics_test_accounts test where test.user_id=${alias}.id)`}`)
export async function pageRows(query:any,f:ReportFilters,database:any=sql,order:any=sql`date desc nulls last,id desc`){const r=(await database`with scoped as (${query}), page as (select * from scoped order by ${order} limit ${f.pageSize} offset ${(f.page-1)*f.pageSize}) select (select count(*)::int from scoped) as total,coalesce((select jsonb_agg(to_jsonb(page)) from page),'[]'::jsonb) as items`)[0];return {items:r.items,total:Number(r.total)}}
export function band(rating:number){return rating<=19?'Brainy':rating<=29?'Thinker':rating<=39?'Specialist':rating<=49?'Expert':rating<=59?'Master':'Grandmaster'}
