'use strict';

const Planner = (() => {
  const bit=i=>1<<i;
  const maskOf=indices=>indices.reduce((m,i)=>m|bit(i),0);
  function count(mask){
    let n=0;
    while(mask){mask&=mask-1;n++;}
    return n;
  }

  function validate(bank){
    function requireValue(ok,msg){if(!ok) throw new Error(msg);}
    const {topics,questions}=bank||{};
    requireValue(Array.isArray(topics)&&topics.length>0&&topics.length<=17,'知识点数量应为 1 到 17。');
    requireValue(Array.isArray(questions)&&questions.length>0&&questions.length<=80,'题目数量应为 1 到 80。');
    const name=s=>typeof s==='string'&&s.trim().length>0&&s.length<=100;
    const indices=a=>Array.isArray(a)&&a.every(i=>Number.isInteger(i)&&i>=0&&i<topics.length)&&new Set(a).size===a.length;
    const ids=new Set(),names=new Set();
    topics.forEach(([title,w,pre])=>{
      requireValue(name(title)&&!names.has(title)&&Number.isInteger(w)&&w>=1&&w<=9&&indices(pre),'知识点名称、权重或先修编号有误。');
      names.add(title);
    });
    questions.forEach(([id,title,cost,tags,url])=>{
      requireValue(name(id)&&!ids.has(id)&&name(title)&&Number.isInteger(cost)&&cost>=1&&cost<=600&&indices(tags)&&tags.length,'题号、标题、耗时或标签有误。');
      requireValue(!url||typeof url==='string'&&/^https?:\/\/[^\s]+$/.test(url),'链接仅允许 http 或 https。');
      ids.add(id);
    });
    requireValue(maskOf(questions.flatMap(q=>q[3]))===bit(topics.length)-1,'每个知识点至少需要一道可选题。');
    return topo(topics);
  }

  function topo(topics){
    const degree=topics.map(t=>t[2].length),next=topics.map(()=>[]),order=[];
    topics.forEach((t,i)=>{
      t[2].forEach(j=>next[j].push(i));
      if(!degree[i]) order.push(i);
    });
    for(const i of order) for(const j of next[i]) if(--degree[j]===0) order.push(j);
    if(order.length!==topics.length) throw new Error('先修关系中有环。');
    return order;
  }

  // 同一覆盖集合只需保留时间最短的一条路径。路径不可变，避免重建时跟错前驱。
  function budgetDP(items,limit,value){
    const states=new Map([[0,{mask:0,time:0,size:0,prev:null}]]);
    for(const q of items){
      const before=Array.from(states.values());
      for(const prev of before){
        const time=prev.time+q.cost,mask=prev.mask|q.mask;
        if(time>limit||mask===prev.mask) continue;
        const old=states.get(mask);
        if(!old||old.time>time||(old.time===time&&old.size>prev.size+1))
          states.set(mask,{mask,time,size:prev.size+1,prev,q});
      }
    }
    let best=states.get(0);
    for(const s of states.values()){
      const gap=value(s.mask)-value(best.mask);
      if(gap>0||(gap===0&&(s.time<best.time||(s.time===best.time&&s.size<best.size)))) best=s;
    }
    const picked=[];
    for(let s=best;s.prev;s=s.prev) picked.push(s.q);
    return {picked:picked.reverse(),states:states.size};
  }

  function greedy(items,limit,value){
    const picks=[];
    let mask=0,time=0;
    while(true){
      let best,score=0;
      for(const q of items){
        if(time+q.cost>limit) continue;
        const gain=value(q.mask&~mask)/q.cost;
        if(gain>score){score=gain;best=q;}
      }
      if(!best) return picks;
      mask|=best.mask;
      time+=best.cost;
      picks.push(best);
    }
  }

  // 先分支到可选题最少的未覆盖知识点。每个合法解都必须经过其中一个分支。
  function minimumCover(items,goal,seed){
    let best=seed,minutes=seed.reduce((s,q)=>s+q.cost,0);
    const path=[],seen=new Map();
    function visit(mask,time){
      if(mask===goal){
        if(path.length<best.length||(path.length===best.length&&time<minutes)){
          best=path.slice();minutes=time;
        }
        return;
      }
      const old=seen.get(mask);
      if(old&&(old.size<path.length||old.size===path.length&&old.time<=time)) return;
      seen.set(mask,{size:path.length,time});
      const remaining=goal&~mask;
      const maxGain=Math.max(...items.map(q=>count(q.mask&remaining)));
      if(path.length+Math.ceil(count(remaining)/maxGain)>best.length) return;
      let choices;
      for(let m=remaining;m;m&=m-1){
        const options=items.filter(q=>q.mask&(m&-m));
        if(!choices||options.length<choices.length) choices=options;
      }
      for(const q of choices){
        path.push(q);visit(mask|q.mask,time+q.cost);path.pop();
      }
    }
    visit(0,0);
    return best;
  }

  function solve(bank,minutes,known=[],weights=null){
    const order=validate(bank);
    const {topics,questions}=bank;
    if(!Number.isInteger(minutes)||minutes<0||minutes>48000) throw new Error('预算应为 0 到 48000 分钟。');
    if(!Array.isArray(known)||known.some(i=>!order.includes(i))) throw new Error('已掌握的知识点编号无效。');
    const w=weights??topics.map(t=>t[1]);
    if(!Array.isArray(w)||w.length!==topics.length||w.some(v=>!Number.isInteger(v)||v<1||v>9)) throw new Error('权重应为 1 到 9 的整数。');
    const goal=(bit(topics.length)-1)&~maskOf(known);
    const items=questions.map(([id,title,cost,tags,url])=>({id,title,cost,tags,url,mask:maskOf(tags)&goal})).filter(q=>q.mask);
    const values=new Uint16Array(bit(topics.length));
    for(let m=1;m<values.length;++m) values[m]=values[m&(m-1)]+w[31-Math.clz32(m&-m)];
    const value=m=>values[m];
    function pack(picked){
      const path=[];
      let mask=0,time=0;
      // 按先修顺序为选出的题安排首次练习。先修建议不额外消耗预算。
      const rank=q=>Math.max(...q.tags.map(t=>order.indexOf(t)));
      const pending=picked.slice().sort((a,b)=>rank(a)-rank(b));
      // 一题可能跨越多个层次，优先选外部先修缺口最少的题，再按拓扑位置打破平局。
      const gaps=q=>order.filter(k=>(goal&~mask&~q.mask&bit(k))&&q.tags.some(t=>
        (goal&~mask&bit(t))&&topics[t][2].includes(k)));
      while(pending.length){
        const q=pending.reduce((a,b)=>gaps(a).length<=gaps(b).length?a:b);
        pending.splice(pending.indexOf(q),1);
        const gain=value(q.mask&~mask);
        const missing=gaps(q);
        path.push({...q,gain,missing});
        mask|=q.mask;time+=q.cost;
      }
      return {path,time,mask,score:value(mask),covered:count(mask)};
    }
    const exact=budgetDP(items,minutes,value);
    return {exact:pack(exact.picked),greedy:pack(greedy(items,minutes,value)),
      cover:pack(minimumCover(items,goal,greedy(items,Infinity,count))),states:exact.states,
      total:value(goal),count:count(goal),goal,order};
  }
  return {solve,validate,count,maskOf};
})();
if(typeof module!=='undefined') module.exports=Planner;
