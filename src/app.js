'use strict';

const $=id=>document.getElementById(id);
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const storageKey='ExamOptimizer-v1',historyStack=[];
const fresh=bank=>({bank,minutes:150,known:[],weights:bank.topics.map(t=>t[1]),mode:'exact'});
let state=fresh(course),result;
const solve=s=>Planner.solve(s.bank,s.minutes,s.known,s.weights);
try{
  const saved=JSON.parse(localStorage.getItem(storageKey));
  if(saved&&['exact','greedy','cover'].includes(saved.mode)){
    solve(saved);
    state=saved;
  }
}catch{ $('message').textContent='本地进度无法读取，已载入默认示例。'; }

function change(action,message=''){
  const next=structuredClone(state);
  action(next);
  const plan=solve(next);
  historyStack.push(state);
  if(historyStack.length>30) historyStack.shift();
  state=next;
  render(plan,message);
}

function render(plan=solve(state),message=''){
  result=plan;
  const {bank,minutes,weights,known,mode}=state;
  const {topics,questions}=bank,selected=plan[mode];
  const topic=i=>esc(topics[i][0]);
  $('subtitle').textContent=`${questions.length} 道练习 · ${topics.length} 个知识点 · 每个知识点只计一次权重`;
  $('minutes').value=minutes;
  $('slider').max=Math.max(360,minutes);
  $('slider').value=minutes;
  $('undo').disabled=!historyStack.length;
  $('known').textContent=`已掌握 ${known.length} / ${topics.length}`;
  $('topics').innerHTML=topics.map((t,i)=>`<div class="pref">
    <label><input type="checkbox" data-known="${i}" ${known.includes(i)?'checked':''}>${topic(i)}</label>
    <input type="number" min="1" max="9" aria-label="${topic(i)} 权重" value="${weights[i]}" data-weight="${i}"></div>`).join('');
  $('modes').querySelectorAll('button').forEach(b=>{
    b.classList.toggle('selected',b.dataset.key===mode);
    b.setAttribute('aria-pressed',b.dataset.key===mode);
  });
  const pct=plan.total?Math.round(selected.score*100/plan.total):100;
  $('percent').textContent=pct+'%';
  $('ring').style.setProperty('--angle',pct+'%');
  $('stats').innerHTML=[[selected.path.length,'道练习'],[selected.time,'分钟'],[`${selected.covered} / ${plan.count}`,'待复习知识点'],[`${selected.score} / ${plan.total}`,'权重得分']]
    .map(([n,label])=>`<span><b>${n}</b>${label}</span>`).join('');
  $('comparison').textContent=mode==='cover'
    ?`全覆盖方案优先最少题数，同题数取最短时间。${selected.time>minutes?'超预算 '+(selected.time-minutes)+' 分钟。':'当前预算足够。'}`
    :`同样给 ${minutes} 分钟，精确算法覆盖 ${plan.exact.score} 分，贪心覆盖 ${plan.greedy.score} 分。当前方案剩余 ${minutes-selected.time} 分钟。`;
  $('list').innerHTML=selected.path.map((q,i)=>`<div class="task">
    <div class="step">${String(i+1).padStart(2,'0')}</div>
    <div class="desc"><h3>${q.url?`<a target="_blank" rel="noopener noreferrer" href="${esc(q.url)}">${esc(q.title)} ↗</a>`:esc(q.title)}<small>${esc(q.id)}</small></h3>
    <div class="taglist">${q.tags.map(j=>`<span class="tag">${topic(j)}</span>`).join('')}</div>
    ${q.missing.length?`<p class="warn">建议先看 ${q.missing.map(topic).join('、')}</p>`:''}</div>
    <span class="time">${q.cost} 分钟</span>
    <div class="actions"><button data-done="${i}" title="标记本题所有知识点已掌握，并扣除预估用时">已掌握</button>
    <button data-hard="${i}" title="本题标签权重各加 1，不扣时间">卡住了</button></div></div>`).join('')||
    `<p class="empty">${plan.count?'当前预算不足以做一道能新增覆盖的题，请增加时间。':'所有知识点都已掌握。取消勾选可以重新安排。'}</p>`;
  $('gaps').textContent=plan.order.filter(i=>(plan.goal&~selected.mask)&(1<<i)).map(i=>topics[i][0]).join('、')||'剩余知识点已全部覆盖。';
  $('method').innerHTML=`<p>共保留 ${plan.states.toLocaleString()} 种预算内的覆盖状态。限时最优用状态压缩动态规划最大化得分，贪心每次选择新增权重除以耗时最大的题。全覆盖用分支限界搜索，不受预算限制。</p>
    <p>先修关系只用于安排顺序和提醒，未计入额外阅读时间。示例权重与用时均可调整，得分不代表考试成绩。</p>`+
    plan.order.filter(i=>topics[i][2].length).map(i=>`<div>${topics[i][2].map(topic).join('、')} → ${topic(i)}</div>`).join('');
  $('message').textContent=message;
  try{
    localStorage.setItem(storageKey,JSON.stringify(state));
    $('saveStatus').textContent='进度保存在当前浏览器。已掌握会扣除该题预估时间并勾选相关知识点，卡住了会提高相关权重。';
  }catch{ $('saveStatus').textContent='本地存储不可用，关闭页面前请导出计划。'; }
}

function download(name,content,type){
  const a=document.createElement('a');
  a.download=name;a.href=URL.createObjectURL(new Blob([content],{type}));a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$('slider').oninput=e=>{ $('minutes').value=e.target.value; };
$('slider').onchange=$('minutes').onchange=e=>{
  if(!e.target.value||!e.target.checkValidity()) return render(result,'时间应为 0 到 48000 的整数。');
  change(s=>s.minutes=+e.target.value);
};
$('shortcuts').onclick=e=>{
  if(e.target.matches('button')) change(s=>s.minutes=+e.target.textContent);
};
$('modes').onclick=e=>{
  if(e.target.dataset.key) change(s=>s.mode=e.target.dataset.key);
};
$('topics').onchange=e=>{
  const el=e.target;
  if(el.dataset.known!==undefined){
    const i=+el.dataset.known;
    change(s=>s.known=el.checked?[...s.known,i]:s.known.filter(j=>j!==i));
  }else if(el.value&&el.checkValidity()) change(s=>s.weights[+el.dataset.weight]=+el.value);
  else render(result,'权重应为 1 到 9 的整数。');
};
$('list').onclick=e=>{
  const {done,hard}=e.target.dataset;
  if(done===undefined&&hard===undefined) return;
  const q=result[state.mode].path[Number(done??hard)];
  if(done!==undefined) change(s=>{
    s.known=[...new Set([...s.known,...q.tags])];
    s.minutes=Math.max(0,s.minutes-q.cost);
  },`已记录 ${q.title}，相关知识点已掌握，已按预估用时更新剩余时间。`);
  else change(s=>{
    for(const t of q.tags){
      s.weights[t]=Math.min(9,s.weights[t]+1);
      s.known=s.known.filter(i=>i!==t);
    }
  },`${q.title} 已加入重点复习，每项权重增加 1，最高 9。`);
};
$('reset').onclick=()=>change(s=>Object.assign(s,fresh(s.bank)),'已重置时间、权重和学习进度。');
$('undo').onclick=()=>{if(historyStack.length){state=historyStack.pop();render(solve(state),'已撤销。');}};
$('export').onclick=()=>{
  const plan=result[state.mode];
  const lines=['# 刷题计划','',`预算 ${state.minutes} 分钟，预计 ${plan.time} 分钟，权重 ${plan.score}/${result.total}。`,''];
  for(const q of plan.path){
    const title=q.url?`[${q.title}](${q.url})`:q.title;
    lines.push(`- [ ] ${q.id} ${title} · ${q.cost} 分钟 · ${q.tags.map(i=>state.bank.topics[i][0]).join('、')}`);
    if(q.missing.length) lines.push(`  - 建议先看 ${q.missing.map(i=>state.bank.topics[i][0]).join('、')}`);
  }
  lines.push('','## 未覆盖项','',$('gaps').textContent);
  download('review-plan.md',lines.join('\n'),'text/markdown');
};
$('bankBtn').onclick=()=>{
  $('questions').innerHTML=state.bank.questions.map(([id,title,time],i)=>`<label class="row">${esc(id)}　${esc(title)}
    <input type="number" value="${time}" min="1" max="600" required data-time="${i}"></label>`).join('');
  $('editorStatus').textContent='每题用时为 1 到 600 分钟的整数。';
  $('editor').showModal();
};
$('close').onclick=()=>$('editor').close();
$('saveBank').onclick=()=>{
  const inputs=[...$('questions').querySelectorAll('input')];
  if(!inputs.every(el=>el.reportValidity())) return;
  change(s=>inputs.forEach((el,i)=>s.bank.questions[i][2]=+el.value),'已按新用时重新规划。');
  $('editor').close();
};
$('default').onclick=()=>{change(s=>Object.assign(s,fresh(course)));$('editor').close();};
$('download').onclick=()=>download('bank.json',JSON.stringify(state.bank,null,2),'application/json');
$('load').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const f=e.target.files[0];if(!f) return;
  try{
    if(f.size>500000) throw new Error('题库请控制在 500 KB 以内。');
    const bank=JSON.parse(await f.text());
    Planner.validate(bank);
    change(s=>Object.assign(s,fresh(bank)),'已导入题库。');
    $('editor').close();
  }catch(error){$('editorStatus').textContent='导入失败。'+error.message;}
  e.target.value='';
};
render();
