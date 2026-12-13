import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import swc from 'next/dist/build/swc/index.js';
import {analyticsHref} from '../src/lib/analyticsQuery.js';

const initial={summary:{totalUsers:1,avgRating:45,activeStreaks:1,subscribedUsers:0},users:[{id:1,nickname:'Player One',username:'01712345678',rating:45,ratingBand:'Expert',activeServices:[],dateJoined:'2026-10-12T09:30:00'}],pagination:{page:1,limit:10,total:1,totalPages:1}};
async function harness(initialData=initial,initialQuery={},initialUserDetail=null) {
 const slots=[],paths=[];let cursor=0,tree;
 const react={createElement:(type,props,...children)=>({type,props:{...props,children}}),useState:value=>{const i=cursor++;if(!(i in slots))slots[i]=value;return[slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}];},useMemo:fn=>fn(),useTransition:()=>[false,fn=>fn()]};
 const context=vm.createContext({Intl,Date,React:react});await swc.loadBindings();
 const {code}=await swc.transform(await readFile(new URL('../src/components/Admin/UserAnalyticsTab.jsx',import.meta.url),'utf8'),{filename:'UserAnalyticsTab.jsx',jsc:{parser:{syntax:'ecmascript',jsx:true},target:'es2022'},module:{type:'es6'}});
 const module=new vm.SourceTextModule(code,{context});
 await module.link(name=>{
  const names=[...code.matchAll(new RegExp(`import\\s*\\{([^}]+)\\}\\s*from\\s*["']${name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}["']`,'g'))].flatMap(m=>m[1].split(',').map(n=>n.trim().split(' as ')[0]));
  const values=name==='react'?react:name==='next/navigation'?{useRouter:()=>({push:path=>paths.push(path),refresh:()=>paths.push('refresh')})}:name==='@/lib/analyticsQuery'?{analyticsHref}:name==='@/utils/avatar'?{getUserAvatarSrc:()=>'/avatar.png',getDefaultAvatarSrc:()=>'/avatar1.png'}:name==='@/components/AvatarImage'?{default:'AvatarImage'}:Object.fromEntries(names.map(n=>[n,n]));
  return new vm.SyntheticModule(Object.keys(values),function(){for(const[k,v]of Object.entries(values))this.setExport(k,v);},{context});
 });await module.evaluate();
 const nodes=value=>!value||typeof value!=='object'?[]:Array.isArray(value)?value.flatMap(nodes):[value,...nodes(value.props?.children)];
 const render=()=>{cursor=0;tree=module.namespace.default({initialUserData:initialData,initialQuery,initialUserDetail});return nodes(tree);};
 render();return{render,nodes:()=>nodes(tree),paths};
}

test('player filters use URL navigation only after Apply, and details open through query parameters',async()=>{
 const h=await harness(initial,{section:'users',page:'2',band:'Expert'});
 h.nodes().find(n=>n.type==='select'&&n.props.value==='Expert').props.onChange({target:{value:'Master'}});
 h.render();assert.equal(h.paths.length,0);
 h.nodes().find(n=>n.type==='form').props.onSubmit({preventDefault(){}});
 const query=new URL(h.paths.pop(),'https://quizard.live').searchParams;
 assert.equal(query.get('band'),'Master');assert.equal(query.get('page'),null);
 h.nodes().find(n=>n.type==='tr'&&n.props.onClick).props.onClick();
 assert.match(h.paths.pop(),/user_id=1&detail_tab=rating/);
});
test('analytics dates retain Bangladesh wall time and server errors remain visible',async()=>{
 const h=await harness();const expected=new Intl.DateTimeFormat('bn-BD',{timeZone:'Asia/Dhaka',month:'short',day:'numeric',year:'numeric'}).format(new Date('2026-10-12T09:30:00+06:00'));
 assert.ok(h.nodes().some(n=>n.props.children?.includes(expected)));
 const error=await harness({error:'Access denied'});
 assert.ok(error.nodes().some(n=>n.props?.role==='alert'&&n.props.children.includes('Access denied')));
 assert.equal(error.nodes().filter(n=>n.props.children?.includes('—')).length,4);
});
test('initial player rendering sends no browser list or detail request',async()=>{
 const h=await harness();assert.equal(h.paths.length,0);
 const source=await readFile(new URL('../src/components/Admin/UserAnalyticsTab.jsx',import.meta.url),'utf8');
 assert.ok(!source.includes('getUserAnalytics'));assert.ok(!source.includes('useEffect'));
});
test('server-loaded player details preserve quiz names, platform, QCID and URL tab state',async()=>{
 const detail={user:{id:1,name:'Player One',rating:45,ratingBand:'Expert',peakRating:46,dateJoined:'2026-10-12T09:30:00'},streak:{currentStreak:1,longestStreak:1,totalXp:10},playingStats:{totalPlays:1,bestScore:12},subscriptions:[],recentPlays:[],xpLedger:[],ratingHistory:[{id:1,eventId:150,eventName:'টুর্নামেন্ট কুইজ',qcid:150,platformName:'Quizard',questionCount:20,roundScore:12,ratingBefore:40,ratingDelta:5,ratingAfter:45,bandTitle:'Expert',createdAt:'2026-10-12T09:30:00'}]};
 const h=await harness(initial,{section:'users',user_id:'1',detail_tab:'rating'},detail);
 const text=h.nodes().flatMap(n=>n.props.children||[]).filter(v=>typeof v==='string'||typeof v==='number').join(' ');
 assert.ok(text.includes('টুর্নামেন্ট কুইজ'));assert.match(text,/QCID\s+150/);assert.match(text,/Quizard/);assert.match(text,/12\s*\/\s*20/);
 h.nodes().find(n=>n.type==='Dialog').props.onOpenChange(false);
 assert.equal(new URL(h.paths.pop(),'https://quizard.live').searchParams.get('user_id'),null);
});
