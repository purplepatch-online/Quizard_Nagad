import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import swc from 'next/dist/build/swc/index.js';
import { getQuestionPresentation } from '../src/utils/questionPresentation.js';

test('CMS image question separates caption, URL and prompt, including Bengali and CRLF', () => {
  assert.deepEqual(getQuestionPresentation('![খেলোয়াড়](https://example.test/ronaldo.jpg)\r\n\r\nছবির খেলোয়াড় কে?'), {
    imageUrl:'https://example.test/ronaldo.jpg', caption:'খেলোয়াড়', text:'ছবির খেলোয়াড় কে?',
  });
  for (const value of [null, '', 'কাতার ২০২২ বিশ্বকাপ কে জিতেছে?', '![x](javascript:alert)\nPrompt']) {
    assert.deepEqual(getQuestionPresentation(value), {imageUrl:'',caption:'',text:String(value??'').trim()});
  }
  assert.equal(getQuestionPresentation('![](https://example.test/image.png)\nPrompt').caption,'');
});

test('quiz displays image, caption and clean prompt; broken image preserves prompt and next image loads',async()=>{
  let failed='';
  const react={createElement:(type,props,...children)=>({type,props:{...props,children}}),useState:()=>[failed,value=>{failed=value}]};
  const context=vm.createContext({React:react});
  await swc.loadBindings();
  const {code}=await swc.transform(await readFile(new URL('../src/views/QuizPage/QuestionBody/QuizQuestionPrompt.jsx',import.meta.url),'utf8'),{filename:'QuizQuestionPrompt.jsx',jsc:{parser:{syntax:'ecmascript',jsx:true},target:'es2022'},module:{type:'es6'}});
  const module=new vm.SourceTextModule(code,{context});
  await module.link(name=>{
    const values=name==='react'?{default:react,useState:react.useState}:{getQuestionPresentation};
    return new vm.SyntheticModule(Object.keys(values),function(){for(const [k,v] of Object.entries(values))this.setExport(k,v);},{context});
  });
  await module.evaluate();
  const render=question=>module.namespace.default({question});
  const nodes=value=>!value||typeof value!=='object'?[]:Array.isArray(value)?value.flatMap(nodes):[value,...nodes(value.props?.children)];
  const question='![খেলোয়াড়](https://example.test/ronaldo.jpg)\n\nছবির খেলোয়াড় কে?';
  let tree=nodes(render(question));
  const image=tree.find(n=>n.type==='img');
  assert.equal(image.props.src,'https://example.test/ronaldo.jpg');
  assert.equal(image.props.loading,'eager');
  assert.equal(image.props.alt,'খেলোয়াড়');
  assert.deepEqual(tree.find(n=>n.type==='h1').props.children,['ছবির খেলোয়াড় কে?']);
  assert.ok(tree.some(n=>n.type==='figcaption'));
  image.props.onError();tree=nodes(render(question));
  assert.ok(tree.some(n=>n.props?.role==='status'));
  assert.ok(tree.some(n=>n.type==='h1'));
  assert.ok(!tree.some(n=>n.type==='img'));
  assert.ok(nodes(render('![](https://example.test/messi.jpg)\nNext question')).some(n=>n.type==='img'));
  assert.ok(!nodes(render('Text question')).some(n=>n.type==='img'));
});
