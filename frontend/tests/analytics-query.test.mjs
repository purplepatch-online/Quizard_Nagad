import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import swc from 'next/dist/build/swc/index.js';
import {analyticsQuery,analyticsHref,reportPath,ANALYTICS_SECTIONS} from '../src/lib/analyticsQuery.js';

test('analytics query supports every section and retains only valid URL state',()=>{
 assert.equal(analyticsQuery({section:'bad',page:'NaN',user_id:'-1',limit:'1000'}).section,'overview');
 assert.equal(analyticsQuery({limit:'1000'}).limit,'100');
 const current={section:'users',band:'Expert',user_id:'10',page:'2',from:'2026-10-01',to:'2026-10-14'};
 const next=new URL(analyticsHref(current,{section:'revenue'}),'https://quizard.live').searchParams;
 assert.equal(next.get('band'),null);assert.equal(next.get('user_id'),null);assert.equal(next.get('page'),null);assert.equal(next.get('from'),'2026-10-01');
 assert.equal(analyticsQuery({section:['content','users'],category:'sports'}).section,'content');
 const paged=new URL(analyticsHref({section:'content',category:'sports',page_size:'10'},{page:'2'}),'https://quizard.live').searchParams;assert.equal(paged.get('category'),'sports');assert.equal(paged.get('page'),'2');assert.equal(paged.get('page_size'),'10');
});

async function serverHarness() {
 const calls=[];
 const context=vm.createContext({Intl,Date,React:{createElement:(type,props)=>({type,props})}});
 await swc.loadBindings();
 const {code}=await swc.transform(await readFile(new URL('../src/app/admin/analytics/page.js',import.meta.url),'utf8'),{filename:'page.jsx',jsc:{parser:{syntax:'ecmascript',jsx:true},target:'es2022'},module:{type:'es6'}});
 const module=new vm.SourceTextModule(code,{context});
 await module.link(name=>{
  const values=name==='@/lib/adminAction'?{
   getAnalyticsMetadata:async()=>{calls.push(['metadata']);return {reports:[]};},
   getUnifiedAnalyticsReport:async(...args)=>{calls.push(['report',...args]);return {items:[],pagination:{page:Number(args[1].page||1),pageSize:25,total:100}};},
   getUserAnalytics:async args=>{calls.push(['users',args]);return {users:[],pagination:{page:args.page,limit:args.limit,total:100}};},
   getUserAnalyticsDetail:async id=>{calls.push(['detail',id]);return {user:{id}};},
  }:name==='@/lib/analyticsQuery'?{analyticsQuery,analyticsHref,reportPath}:name==='next/navigation'?{redirect:href=>{throw new Error(`redirect:${href}`);}}:{default:'AnalyticsStudio'};
  return new vm.SyntheticModule(Object.keys(values),function(){for(const [k,v]of Object.entries(values))this.setExport(k,v);},{context});
 });await module.evaluate();return {render:query=>module.namespace.default({searchParams:Promise.resolve(query)}),calls};
}
test('every analytics section loads only its selected dataset on the server',async()=>{
 for(const section of ANALYTICS_SECTIONS){
  const h=await serverHarness();const result=await h.render({section,page:'2'});
  assert.equal(result.props.initialSection,section);
  assert.equal(h.calls.length,2);
  assert.equal(h.calls[1][0],section==='users'?'users':'report');
  if(section!=='users')assert.equal(h.calls[1][1],reportPath({section}));
 }
});
test('server loading preserves subsection, report filters, player drilldown and revenue preview state',async()=>{
 const report=await serverHarness();await report.render({section:'revenue',topic:'transactions',event_id:'75',page:'2',daily_date:'2026-10-13',email_preview:'1'});
 assert.equal(report.calls[1][1],'revenue/transactions');assert.equal(report.calls[1][2].event_id,'75');assert.equal(report.calls[1][2].email_preview,'1');assert.equal(report.calls[1][2].daily_date,'2026-10-13');assert.equal(report.calls.length,2);
 const users=await serverHarness();const tree=await users.render({section:'users',search:'player',band:'Master',sort_by:'xp',sort_order:'asc',user_id:'12',detail_tab:'xp'});
 assert.equal(users.calls.length,3);assert.equal(users.calls[1][1].sortOrder,'asc');assert.equal(users.calls[2][1],12);assert.equal(tree.props.initialUserDetail.user.id,12);
 await assert.rejects(users.render({section:'users',page:'999'}),/redirect:/);
});

test('report filters stage changes and apply them together on button submit',async()=>{
 let state;const applied=[];
 const react={createElement:(type,props,...children)=>({type,props:{...props,children}}),useState:initial=>{state??=initial;return [state,next=>{state=typeof next==='function'?next(state):next;}];}};
 const context=vm.createContext({React:react,Intl,Date});
 const {code}=await swc.transform(await readFile(new URL('../src/components/Admin/Analytics/AnalyticsFilterBar.jsx',import.meta.url),'utf8'),{filename:'AnalyticsFilterBar.jsx',jsc:{parser:{syntax:'ecmascript',jsx:true},target:'es2022'},module:{type:'es6'}});
 const module=new vm.SourceTextModule(code,{context});
 await module.link(name=>{
  const values=name==='react'?react:name.endsWith('button')?{Button:'Button'}:{Input:'Input'};
  return new vm.SyntheticModule(Object.keys(values),function(){for(const[k,v]of Object.entries(values))this.setExport(k,v);},{context});
 });await module.evaluate();
 const nodes=value=>!value||typeof value!=='object'?[]:Array.isArray(value)?value.flatMap(nodes):[value,...nodes(value.props?.children)];
 const render=()=>nodes(module.namespace.default({from:'2026-10-01',to:'2026-10-14',queryEntries:{section:'gameplay'},supportedFilters:['from','to','event_id','status','page_size'],events:[{id:75,name:'Sports'}],onApply:updates=>applied.push(updates)}));
 let tree=render();tree.find(n=>n.type==='select'&&n.props.name==='event_id').props.onChange({target:{value:'75'}});
 assert.equal(applied.length,0);tree=render();tree.find(n=>n.type==='form').props.onSubmit({preventDefault(){}});
 assert.equal(applied.length,1);assert.equal(applied[0].event_id,'75');assert.equal(applied[0].from,'2026-10-01');
});
