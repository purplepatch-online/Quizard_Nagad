import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import swc from 'next/dist/build/swc/index.js';
import { createAvatarHandler } from '../src/lib/avatarProxy.js';

async function loadAvatar() {
  let now=1000, state=null;
  const react={createElement:(type,props)=>({type,props}),useState:()=>[state,value=>{state=value}]};
  const context=vm.createContext({React:react,Date:{now:()=>now},URLSearchParams});
  await swc.loadBindings();
  const {code}=await swc.transform(await readFile(new URL('../src/components/AvatarImage.jsx',import.meta.url),'utf8'),{filename:'AvatarImage.jsx',jsc:{parser:{syntax:'ecmascript',jsx:true},target:'es2022'},module:{type:'es6'}});
  const module=new vm.SourceTextModule(code,{context});
  await module.link(name=>new vm.SyntheticModule(name==='react'?['useState']:['default'],function(){this.setExport(name==='react'?'useState':'default',name==='react'?react.useState:'Image')},{context}));
  await module.evaluate();
  return {render:props=>module.namespace.default(props),remount:()=>{state=null},advance:ms=>{now+=ms}};
}

test('avatar failures use fallback across mounts, expire, and allow new source',async()=>{
  const h=await loadAvatar();const props={src:'https://example.test/missing.jpg',fallbackSrc:'/avatar3.png',width:32,height:32};
  let image=h.render(props);assert.equal(new URL(image.props.src,'https://quizard.live').searchParams.get('src'),props.src);
  assert.equal(image.props.placeholder,undefined);
  assert.equal(image.props.unoptimized,true);
  image.props.onError({target:{}});
  assert.equal(h.render(props).props.src,'/avatar3.png');
  h.remount();assert.equal(h.render(props).props.src,'/avatar3.png');
  assert.equal(new URL(h.render({...props,src:'https://example.test/new.jpg'}).props.src,'https://quizard.live').searchParams.get('src'),'https://example.test/new.jpg');
  h.advance(300001);h.remount();assert.equal(new URL(h.render(props).props.src,'https://quizard.live').searchParams.get('src'),props.src);
});

test('fallback failures do not loop and blob previews bypass optimization',async()=>{
  const h=await loadAvatar();let errors=0;
  const props={src:'https://example.test/missing.jpg',fallbackSrc:'/avatar2.png',onError:()=>errors++};
  h.render(props).props.onError({target:{}});
  const fallback=h.render(props);fallback.props.onError({target:{}});
  assert.equal(errors,1);assert.equal(h.render(props).props.src,'/avatar2.png');
  h.remount();assert.equal(h.render({src:'blob:preview'}).props.unoptimized,true);
  assert.equal(h.render({src:'/avatar1.png',placeholder:'blur',blurDataURL:'data:image/png;base64,abc'}).props.placeholder,undefined);
});

const source = 'https://dotnet.quizard.live/images/missing.jpg';
const request = (src = source, fallback = '/avatar1.png') => new Request(`https://quizard.live/api/avatar?${new URLSearchParams({src,fallback})}`);

test('missing uploads share one upstream request, retain selected fallback and recover after cache expiry',async()=>{
  let calls=0,now=1000,missing=true;
  const handler=createAvatarHandler({now:()=>now,fetchImage:async()=>{
    calls++;await Promise.resolve();
    return missing?new Response(null,{status:404}):new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/jpeg'}});
  }});
  const fallback='/_next/static/media/avatar3.abcdef.png';
  const results=await Promise.all([handler(request(source,fallback)),handler(request(source,fallback))]);
  assert.equal(calls,1);
  for(const result of results){assert.equal(result.status,307);assert.equal(result.headers.get('location'),fallback);}
  await handler(request());assert.equal(calls,1);
  now+=300001;missing=false;
  const recovered=await handler(request());assert.equal(recovered.status,200);assert.equal(calls,2);
  assert.equal(recovered.headers.get('content-type'),'image/jpeg');
  assert.deepEqual([...new Uint8Array(await recovered.arrayBuffer())],[1,2,3]);
  await handler(request());assert.equal(calls,2);
});

test('avatar route rejects arbitrary URLs and fallback redirects without fetching them',async()=>{
  let calls=0;const handler=createAvatarHandler({fetchImage:async()=>{calls++;throw new Error('must not fetch');}});
  for(const url of ['http://127.0.0.1/private','https://dotnet.quizard.live/api/login','https://dotnet.quizard.live@evil.test/images/a.jpg','https://s3.quizard.live/other-bucket/file','https://dotnet.quizard.live:444/images/a.jpg']){
    const response=await handler(request(url,'//evil.test/avatar.png'));
    assert.equal(response.status,307);assert.equal(response.headers.get('location'),'/avatar1.png');
  }
  assert.equal(calls,0);
});

test('avatar route falls back on redirects, nonimages, oversized images and network failures',async()=>{
  for(const fetchImage of [
    async()=>new Response(null,{status:302,headers:{location:'http://127.0.0.1/private'}}),
    async()=>new Response('html',{headers:{'Content-Type':'text/html'}}),
    async()=>new Response(new Uint8Array(2*1024*1024+1),{headers:{'Content-Type':'image/png'}}),
    async()=>{throw new Error('network failure');},
  ]){
    const response=await createAvatarHandler({fetchImage})(request());
    assert.equal(response.status,307);assert.equal(response.headers.get('location'),'/avatar1.png');
  }
});
