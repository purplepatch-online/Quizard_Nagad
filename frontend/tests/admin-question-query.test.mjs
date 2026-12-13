import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import swc from 'next/dist/build/swc/index.js';
import { parseAdminQuestionQuery, adminQuestionHref } from '../src/lib/adminQuestionQuery.js';

test('question query normalizes invalid values and preserves URL filters and pagination',()=>{
  const query=parseAdminQuestionQuery({search:[' ball ','ignored'],eventId:'75',categoryId:'2',status:'approved',level:'6',page:'3',pageSize:'50'});
  assert.equal(adminQuestionHref(query),'/admin/questions?search=ball&status=approved&eventId=75&categoryId=2&level=6&page=3&pageSize=50');
  assert.deepEqual(parseAdminQuestionQuery({page:'NaN',pageSize:'0',eventId:'-1',categoryId:'1.5',status:'x',level:'7'}),parseAdminQuestionQuery({}));
  assert.equal(adminQuestionHref({search:'a&b',level:'1'}),'/admin/questions?search=a%26b&level=1');
  assert.equal(adminQuestionHref({}),'/admin/questions');
});

async function loadPage(data) {
  const calls=[];
  const context=vm.createContext({React:{createElement:(type,props)=>({type,props})}});
  await swc.loadBindings();
  const {code}=await swc.transform(await readFile(new URL('../src/app/admin/questions/page.js',import.meta.url),'utf8'),{filename:'page.jsx',jsc:{parser:{syntax:'ecmascript',jsx:true},target:'es2022'},module:{type:'es6'}});
  const module=new vm.SourceTextModule(code,{context});
  await module.link(name=>{
    const mocks=name==='@/lib/adminAction'?{getAdminQuestions:async query=>{calls.push(query);return data;},getAdminRules:async()=>[],getAdminQuestionCategories:async()=>[]}:
      name==='@/lib/adminQuestionQuery'?{parseAdminQuestionQuery,adminQuestionHref}:
      name==='next/navigation'?{redirect:href=>{throw new Error(`redirect:${href}`);}}:{default:'QuestionAuditStudio'};
    return new vm.SyntheticModule(Object.keys(mocks),function(){for(const [key,value] of Object.entries(mocks))this.setExport(key,value);},{context});
  });
  await module.evaluate();
  return {render:query=>module.namespace.default({searchParams:Promise.resolve(query)}),calls};
}

test('server page fetches URL-selected questions and passes server results to controls',async()=>{
  const h=await loadPage({items:[{id:9}],total:80});
  const tree=await h.render({eventId:'75',level:'3',search:'ball',page:'2',pageSize:'50'});
  assert.equal(h.calls[0].page,2);assert.equal(h.calls[0].level,'3');assert.equal(h.calls[0].search,'ball');
  assert.equal(tree.props.initialQuestions[0].id,9);assert.equal(tree.props.initialQuery.pageSize,50);
});

test('server page redirects out-of-range pagination and surfaces fetch errors',async()=>{
  const h=await loadPage({items:[],total:21});
  await assert.rejects(h.render({page:'9',level:'2'}),/redirect:\/admin\/questions\?level=2&page=2/);
  const error=await loadPage({error:'Backend unavailable'});
  assert.equal((await error.render({page:'9'})).props.initialError,'Backend unavailable');
});

test('client filters and pagination navigate URL while same-query mutations refresh server props',async()=>{
  const paths=[],slots=[];let cursor=0;
  const react={createElement:(type,props,...children)=>({type,props:{...props,children}}),useState:value=>{const i=cursor++;if(!(i in slots))slots[i]=typeof value==='function'?value():value;return [slots[i],next=>{slots[i]=next;}];},useTransition:()=>[false,fn=>fn()]};
  const context=vm.createContext({React:react,Intl,Date,Number,JSON});
  const {code}=await swc.transform(await readFile(new URL('../src/components/Admin/QuestionAuditStudio.jsx',import.meta.url),'utf8'),{filename:'QuestionAuditStudio.jsx',jsc:{parser:{syntax:'ecmascript',jsx:true},target:'es2022'},module:{type:'es6'}});
  const module=new vm.SourceTextModule(code,{context});
  await module.link(name=>{
    const names=[...code.matchAll(new RegExp(`import\\s*\\{([^}]+)\\}\\s*from\\s*["']${name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}["']`,'g'))].flatMap(m=>m[1].split(',').map(n=>n.trim().split(' as ')[0]));
    const values=name==='react'?react:name==='next/navigation'?{useRouter:()=>({push:path=>paths.push(path),refresh:()=>paths.push('refresh')})}:name==='@/lib/adminQuestionQuery'?{adminQuestionHref}:Object.fromEntries(names.map(n=>[n,n]));
    return new vm.SyntheticModule(Object.keys(values),function(){for(const [key,value] of Object.entries(values))this.setExport(key,value);},{context});
  });await module.evaluate();
  const props={initialQuery:parseAdminQuestionQuery({level:'3',eventId:'75',page:'2'}),initialTotal:80};
  const nodes=value=>!value||typeof value!=='object'?[]:Array.isArray(value)?value.flatMap(nodes):[value,...nodes(value.props?.children)];
  const render=()=>{cursor=0;return nodes(module.namespace.default(props));};
  let tree=render();tree.find(n=>n.props?.['aria-label']==='Next page').props.onClick();
  assert.equal(paths.pop(),'/admin/questions?eventId=75&level=3&page=3');
  tree.find(n=>n.type==='select'&&n.props.name==='level').props.onChange({target:{value:'6'}});
  tree=render();tree.find(n=>n.type==='form').props.onSubmit({preventDefault(){}});
  assert.equal(paths.pop(),'/admin/questions?eventId=75&level=6');
});
