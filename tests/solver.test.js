'use strict';
const {solve,maskOf,validate}=require('../src/solver.js');
const bank=require('../src/bank.js');
const test=require('node:test');
const assert=require('node:assert/strict');

test('25 道题，最少题数和最短用时是不同目标',()=>{
  const a=solve(bank,150),b=solve(bank,1000);
  assert.equal(bank.questions.length,25);
  assert.deepEqual([a.exact.score,a.greedy.score,a.total],[59,56,65]);
  assert.ok(a.exact.path.every(q=>!q.missing.length));
  assert.deepEqual([a.cover.path.length,a.cover.time,a.cover.score],[7,215,65]);
  assert.deepEqual([b.exact.path.length,b.exact.time,b.exact.score],[8,200,65]);
});
test('时间为零、已全部掌握',()=>{
  assert.equal(solve(bank,0).exact.time,0);
  const all=solve(bank,100,bank.topics.map((_,i)=>i));
  assert.equal(all.total,0);
  assert.deepEqual(all.cover.path,[]);
});
test('贪心会错过全覆盖',()=>{
  const sample={topics:Array.from({length:6},(_,i)=>[String(i),1,[]]),
    questions:[['1','A',1,[0,1,2,3]],['2','B',1,[0,1,4]],['3','C',1,[2,3,5]]]};
  const r=solve(sample,2);
  assert.equal(r.greedy.score,5);
  assert.equal(r.exact.score,6);
  assert.equal(r.cover.path.length,2);
});
test('先修顺序合法，拒绝循环、自环、越界、无题可练和重复编号',()=>{
  const order=validate(bank);
  bank.topics.forEach((t,i)=>{for(const j of t[2])assert.ok(order.indexOf(j)<order.indexOf(i));});
  for(const edit of [
    b=>b.topics[0][2].push(1),b=>b.topics[0][2].push(0),b=>b.questions[0][3].push(24),
    b=>b.questions.push(b.questions[0]),b=>b.questions[0][2]=0,b=>b.questions[0][4]='javascript:bad',
    b=>b.questions=b.questions.slice(0,1)
  ]){const copy=structuredClone(bank);edit(copy);assert.throws(()=>validate(copy));}
  assert.throws(()=>solve(bank,-1));assert.throws(()=>solve(bank,1,[],[1]));
});
test('300 组小题库独立枚举子集，对照限时得分、用时、最少题数和同题数最短时间',()=>{
  let seed=1203;
  const rand=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(n*seed/2**32);};
  for(let round=0;round<300;round++){
    const topics=Array.from({length:1+rand(6)},(_,i)=>['T'+i,1+rand(9),[]]);
    const ids=topics.map((_,i)=>i),known=ids.filter(()=>!rand(5)),budget=rand(50);
    const questions=Array.from({length:topics.length+rand(5)},(_,i)=>['Q'+i,'题',1+rand(20),
      [...new Set([i%topics.length,...ids.filter(()=>!rand(5))])]]);
    const r=solve({topics,questions},budget,known);
    let best=-1,cost=Infinity,minCount=Infinity,minTime=Infinity;
    for(let bits=0;bits<2**questions.length;bits++){
      const selected=questions.filter((_,i)=>bits&(1<<i));
      const time=selected.reduce((v,q)=>v+q[2],0);
      const tags=new Set(selected.flatMap(q=>q[3]).filter(i=>!known.includes(i)));
      const value=Array.from(tags).reduce((s,t)=>s+topics[t][1],0);
      if(time<=budget&&(value>best||(value===best&&time<cost))){best=value;cost=time;}
      if(tags.size===topics.length-known.length&&(selected.length<minCount||selected.length===minCount&&time<minTime)){
        minCount=selected.length;minTime=time;
      }
    }
    assert.deepEqual([r.exact.score,r.exact.time,r.cover.path.length,r.cover.time],[best,cost,minCount,minTime]);
    assert.ok(r.greedy.time<=budget&&r.greedy.score<=best);
    assert.equal(maskOf(r.cover.path.flatMap(q=>q.tags))&r.goal,r.goal);
  }
});
