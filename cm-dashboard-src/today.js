/* ===== icons ===== */
const ICON={
 today:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',
 orders:'<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
 sales:'<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
 stock:'<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
 margin:'<line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
 users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
 undo:'<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>'
};
const ico=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
/* attributes that jump to a section (and optionally set a search box) */
const goA=(tab,seg,sp,sv,cat,sp2,sv2)=>`data-go="${tab}${seg?'|'+seg:''}"${sp?` data-sp="${sp}" data-sv="${esc(sv??'')}"`:''}${sp2?` data-sp2="${sp2}" data-sv2="${esc(sv2??'')}"`:''}${cat?` data-gocat="${esc(cat)}"`:''}`;
const COL={red:'#D63B3B',amber:'#C47A1A',purple:'#7B4FD0',blue:'#326BD3',teal:'#127F8C',navy:'#0D1B3E',grey:'#6B7894',green:'#1A8F4C'};
const ftile=(color,ic,label,n,x,att)=>`<button type="button" class="ft" style="--ftc:${color}" ${att}><span class="ic">${ico(ic)}</span><span class="l">${label}</span><span class="n">${n}</span><span class="x">${x}</span></button>`;
const days0=d=>daysBetween(String(d).slice(0,10),D.max);

/* ===== TODAY ===== */
function keyDown(cs,minDrop){ // Key and Chain customer x category lines that are down on last year
  return D.cust.filter(r=>cs.has(r.c)&&(r.seg==='Key'||r.seg==='Chain')&&N(r.lytd)>0).map(r=>({r,drop:N(r.lytd)-N(r.ytd)}))
    .filter(x=>x.drop>=(minDrop??100000)&&x.drop/N(x.r.lytd)>=.2).sort((a,b)=>b.drop-a.drop);
}
const tickKey=()=>`cmd.ticks.${D.max}`;
const TICKS=()=>{try{return JSON.parse(localStorage.getItem(tickKey())||'{}');}catch(e){return{};}};
const saveTicks=t=>{try{localStorage.setItem(tickKey(),JSON.stringify(t));}catch(e){}};
function fixOrders(cs){
  const byO=new Map();D.lines.filter(l=>cs.has(l.c)&&!l.nocost&&!l.zero&&(l.p<l.uc||openFlag(l))).forEach(l=>(byO.get(l.ord)||byO.set(l.ord,[]).get(l.ord)).push(l));
  return[...byO.entries()].map(([o,a])=>{const below=a.filter(l=>l.p<l.uc),loss=-below.reduce((x,l)=>x+l.gp,0),short=a.reduce((x,l)=>x+Math.max(0,l.val*S.t.gp-l.gp),0),worst=a.slice().sort((x,y)=>(x.gpp??9)-(y.gpp??9))[0];return{o,a,below,loss,short,h:a[0],worst};})
   .sort((x,y)=>(y.loss*3+y.short)-(x.loss*3+x.short));
}
function todayItems(X){
  const cs=new Set(scopeCats()),it=[],we=N(D.meta.wd_elapsed);
  /* 2. slipped through in the last 7 days */
  const byR=new Map();D.slip.filter(r=>cs.has(r.c)&&days0(r.dt)<7&&N(r.gp)<0).forEach(r=>(byR.get(r.ref)||byR.set(r.ref,[]).get(r.ref)).push(r));
  [...byR.entries()].map(([ref,a])=>({ref,a,loss:-a.reduce((x,r)=>x+N(r.gp),0)})).sort((x,y)=>y.loss-x.loss).slice(0,2).forEach(x=>it.push({type:'slip',color:COL.amber,score:x.loss*2,
    t:`Invoice ${x.ref} went out below cost`,w:`${esc(tc(x.a[0].cn))} · ${esc(x.a[0].rep)} · ${fmtD(String(x.a[0].dt).slice(0,10))}. <b>${J(x.loss)} lost</b> on ${x.a.length} line${x.a.length===1?'':'s'}. Find out how it got through.`,
    amt:'−'+J(x.loss).replace(MIN,''),btn:'Look back',att:goA('orders','slip','ui.slip.q',x.ref)}));
  /* 3. products out of stock that normally sell */
  X.out.map(o=>({o,wkRev:o.i.wk*(o.i.price||0)})).sort((a,b)=>b.wkRev-a.wkRev).slice(0,3).forEach(({o,wkRev})=>it.push({type:'out',color:COL.purple,score:wkRev*4,
    t:`${o.s.d} is out of stock`,w:`${esc(o.s.c)} · sells about <b>${q1(o.i.wk)} a week</b> (${J(wkRev)} a week).${N(o.s.bo_qty)>0?` ${q1(o.s.bo_qty)} already on back order.`:''} Check when more is due and warn the reps.`,
    amt:J(wkRev*4)+' a month',btn:'See stock',att:goA('stock','low','ui.stock.q',o.s.sku)}));
  /* 4. Key and Chain stores going backwards */
  keyDown(cs).slice(0,3).forEach(({r,drop})=>it.push({type:'down',color:COL.blue,score:drop,
    t:`${tc(r.cn)} (${r.seg}) is down in ${r.c}`,w:`<b>${J(N(r.ytd))}</b> this year against ${J(N(r.lytd))} last year (${SP(N(r.ytd)/N(r.lytd)-1)}). ${esc(r.rep||'')} · ${esc(r.area||'')}${r.last_sale?` · last bought ${fmtD(String(r.last_sale).slice(0,10))}`:''}.`,
    amt:'−'+J(drop).replace(MIN,''),btn:'See the store',att:goA('sales','stores','ui.decl.q',tc(r.cn))}));
  /* 5. products in major decline */
  X.decl.map(x=>({x,drop:N(x.s.ly_rev)-N(x.s.ytd_rev)})).sort((a,b)=>b.drop-a.drop).slice(0,2).forEach(({x,drop})=>it.push({type:'decl',color:COL.blue,score:drop*.8,
    t:`${x.s.d} is down ${P(drop/N(x.s.ly_rev),0)} on last year`,w:`${esc(x.s.c)} · ${J(N(x.s.ytd_rev))} against ${J(N(x.s.ly_rev))}. <span class="why">${whyChips(x.s,x.i).slice(0,3).map(([c,m])=>`<span class="pill ${c}">${esc(m)}</span>`).join('')}</span>`,
    amt:'−'+J(drop).replace(MIN,''),btn:'See why',att:goA('sales','prod','ui.prod.q',x.s.sku)}));
  /* 6. back orders that can ship now */
  const ship=X.bo.filter(l=>l.oh>=l.q&&l.q>0);
  if(ship.length){const v=ship.reduce((a,l)=>a+l.val,0);it.push({type:'bo',color:COL.teal,score:v*.1,t:`${ship.length} back-order line${ship.length===1?'':'s'} can ship now`,
    w:`Stock is on hand for <b>${J(v)}</b> of waiting orders. Release them before customers cancel or buy elsewhere.`,amt:J(v),btn:'Open back orders',att:goA('orders','bo')});}
  /* 7. slow movers */
  X.slow.slice().sort((a,b)=>b.i.val-a.i.val).slice(0,2).forEach(x=>it.push({type:'slow',color:COL.grey,score:x.i.val*.15,
    t:`${x.s.d}: ${x.i.days==null?'never sold':'no sale for '+x.i.days+' days'}`,w:`${esc(x.s.c)} · <b>${J(x.i.val)}</b> of stock sitting on the shelf. Run a special, delist it or clear it.`,amt:J(x.i.val),btn:'See stock',att:goA('stock','slow','ui.slow.q',x.s.sku)}));
  /* 8. big returns */
  X.retBig.slice().sort((a,b)=>N(a.amt)-N(b.amt)).slice(0,2).forEach(r=>it.push({type:'ret',color:COL.purple,score:Math.abs(N(r.amt))*.5,
    t:`${J(-N(r.amt))} credit to ${tc(r.cn)}`,w:`${esc(r.d||r.sku)} · ${esc(r.c)} · ${esc(r.rep||'')} · ${fmtD(String(r.dt).slice(0,10))}. Why did it come back, and can it be resold?`,amt:J(-N(r.amt)),btn:'See returns',att:goA('margin','ret','ui.ret.q',r.ref)}));
  /* 9. categories heading under budget */
  if(we>=3)scopeCats().forEach(c=>{const p=projFor([c]),pv=projVal(p,UI.proj.method);if(p.bud&&pv!=null&&pv/p.bud<.85)it.push({type:'pace',color:COL.amber,score:(p.bud-pv)*.3,
    t:`${c} is heading for ${P(pv/p.bud,0)} of ${MONTHS[D.curM-1]} budget`,w:`${J(p.mtd)} so far, ${J(pv)} projected against ${J(p.bud)}. <b>${J(p.bud-pv)}</b> short. See which reps and customers are behind.`,amt:'−'+J(p.bud-pv).replace(MIN,''),btn:'Rep briefs',att:goA('sales','reps',null,null,c)});});
  const per={},out=[];it.sort((a,b)=>b.score-a.score).forEach(x=>{per[x.type]=(per[x.type]||0)+1;if(per[x.type]<=(x.type==='fix'?4:3))out.push(x);});
  return out.slice(0,12);
}
function vToday(){
  const X=computeExc(),cats=scopeCats(),cs=new Set(cats),pr=projFor(cats),pj=projVal(pr,UI.proj.method),mn=MONTHS[D.curM-1],y=X.y;
  const ordN=new Set([...X.below,...X.low].map(l=>l.ord)).size;
  const sl7=D.slip.filter(r=>cs.has(r.c)&&days0(r.dt)<7),sl7n=sl7.filter(r=>N(r.gp)<0),sl7loss=-sl7n.reduce((a,r)=>a+N(r.gp),0);
  const kd=keyDown(cs),kdSum=kd.reduce((a,x)=>a+x.drop,0),retS=X.retBig.reduce((a,r)=>a+Math.abs(N(r.amt)),0);
  const items=todayItems(X),show=UI.all.todo?items:items.slice(0,6),early=pr.we/pr.wt<.3,tk=TICKS();
  const pc=pr.bud&&pj!=null?pj/pr.bud:null,pcol=pc==null?COL.grey:pc>=.97?COL.green:pc>=.85?COL.amber:COL.red;
  const rows=D.cats.filter(inScope).map(c=>{const p=projFor([c]),pv=projVal(p,UI.proj.method),el=p.wt?p.we/p.wt:0,done=p.bud?p.mtd/p.bud:null,r2=p.bud&&pv!=null?pv/p.bud:null;
    const col=r2==null?COL.grey:r2>=.97?COL.green:r2>=.85?COL.amber:COL.red,lines=D.lines.filter(l=>l.c===c),below=lines.filter(l=>!l.nocost&&!l.zero&&l.p<l.uc).length,low=lines.filter(l=>openFlag(l)&&l.p>=l.uc).length;
    const out=D.sku.filter(s=>s.c===c&&stockInfo(s).out).length,dn=keyDown(new Set([c])).length;
    return`<button type="button" class="prow" data-cat="${esc(c)}"><div><b>${esc(c)}</b><small>${esc(cmOf(c))}</small></div>
     <div><div class="bt" aria-label="${esc(c)} month to date against budget"><i style="width:${Math.min(100,(done||0)*100).toFixed(1)}%;background:${col}"></i><u style="left:${Math.min(100,el*100).toFixed(1)}%" title="Share of the month gone"></u></div>
      <div class="sm2"><b>${J(p.mtd)}</b> so far${pv!=null?` · projected <b>${J(pv)}</b>`:''}</div>
      <div class="pf">${below?`<span class="pill red">${below} below cost</span>`:''}${low?`<span class="pill amber">${low} under ${P(S.t.gp,0)}</span>`:''}${out?`<span class="pill purple">${out} out of stock</span>`:''}${dn?`<span class="pill blue">${dn} key/chain down</span>`:''}${!(below||low||out||dn)?'<span class="pill green">Nothing flagged</span>':''}</div></div>
     <div class="pct" style="color:${col}">${r2==null?'–':P(r2,0)}</div></button>`;}).join('');
  const fo=fixOrders(cs),foLoss=fo.reduce((a,x)=>a+x.loss,0),ready=X.bo.filter(l=>l.oh>=l.q&&l.q>0),readyV=ready.reduce((a,l)=>a+l.val,0);
  const pill=(color,n,label,sub,att)=>`<button type="button" class="pill2" style="--c:${color}" ${att}><b>${n}</b><span>${label}</span>${sub?`<small>${sub}</small>`:''}</button>`;
  return`<div class="kstrip">
   <div><span>${mn} budget</span><b>${pr.bud?J(pr.bud):'–'}</b><small>day ${pr.we} of ${pr.wt}</small></div>
   <div><span>Sales this month</span><b>${J(pr.mtd)}</b><small>${pr.bud?P(pr.mtd/pr.bud,0)+' of budget':''}${pr.ly?' · LY same days '+J(pr.ly):''}</small></div>
   <div><span>Projected month-end</span><b style="color:${pcol}">${pj==null?'–':J(pj)}</b><small>${pc==null?'no budget':P(pc,0)+' of budget'}</small></div>
   <div><span>GP % year to date</span><b>${P(y.gpp)}</b><small>${y.lgpp==null?'':PTS(y.gpp-y.lgpp)+' vs last year'}</small></div></div>
  <div class="hcard catch ${fo.length?'bad':'ok'}"><header><div><h2>Catch before it ships</h2><p>${fo.length?`<b>${fo.length}</b> open order${fo.length===1?'':'s'} priced under ${P(S.t.gp,0)} GP or below cost${foLoss?` · <b>${J(foLoss)}</b> lost if shipped as keyed`:''}. Fix the price while it can still be changed.`:`No open order is under ${P(S.t.gp,0)} GP right now.`}</p></div>
   ${fo.length?`<div class="hact"><button type="button" class="btn ghost sm" ${goA('orders','fix','ui.ord.q','')}>See all ${fo.length}</button></div>`:''}</header>
   ${fo.slice(0,4).map((x,i)=>{const w=x.worst,need=w.uc/(1-S.t.gp);return`<div class="row" style="--ac:${x.below.length?COL.red:COL.amber}"><span class="num">${i+1}</span><div class="t">${esc(x.o)} · ${esc(tc(x.h.cn))} ${segPill(x.h.seg)}</div>
    <div class="w">${esc(x.h.rep)} · ${esc(x.h.st)} · worst line <b>${esc(w.d)}</b>: price ${Jf(w.p)}, cost ${Jf(w.uc)}, GP ${P(w.gpp)}${w.p<w.uc?'':''}. Needs <b>${Jf(need)}</b> for ${P(S.t.gp,0)}.</div>
    <div class="go"><span class="amt ${x.below.length?'dn':''}">${x.below.length?'−'+J(x.loss):J(x.short)+' short'}</span><button type="button" class="btn pri sm" ${goA('orders','fix','ui.ord.q',x.o)}>Review order</button></div></div>`;}).join('')}</div>
  <div class="pills">
   ${pill(sl7n.length?COL.amber:COL.green,sl7n.length,'slipped through (7 days)',`${J(sl7loss)} lost`,goA('orders','slip','ui.slip.q',''))}
   ${pill(X.out.length?COL.purple:COL.green,X.out.length,'out of stock',`${X.lowStock.length} more running low`,goA('stock','low','ui.stock.q',''))}
   ${pill(kd.length?COL.blue:COL.green,kd.length,'Key and Chain stores down',`${J(kdSum)} vs last year`,goA('sales','stores','ui.decl.q',''))}
   ${pill(X.retBig.length?COL.navy:COL.green,X.retBig.length,'big returns (30 days)',`${J(retS)} in credits`,goA('margin','ret','ui.ret.q',''))}
   ${pill(ready.length?COL.teal:COL.grey,ready.length,'back-order lines can ship now',`${J(readyV)} waiting`,goA('orders','bo'))}
  </div>
  <div class="hcard"><header><div><h2>Do these first</h2><p>Ranked by money at stake. Each one opens the exact thing to look at.</p></div>${items.length>6?`<div class="hact"><button type="button" class="btn ghost sm" data-all="todo">${UI.all.todo?'Show fewer':`Show ${items.length-6} more`}</button></div>`:''}</header>
   ${items.length?show.map((a,i)=>{a.id=a.type+'|'+a.t;const dn=!!tk[a.id];return`<div class="row ${dn?'done':''}" style="--ac:${a.color}"><span class="num">${i+1}</span><div class="t">${a.t}</div><div class="w">${a.w}</div>
    <div class="go"><span class="amt">${a.amt}</span><button type="button" class="btn pri sm" ${a.att}>${a.btn}</button><button type="button" class="tick" data-tick="${esc(a.id)}" aria-pressed="${dn}">${dn?'↺ Undo':'✓ Done'}</button></div></div>`;}).join('')
    :`<div class="empty" style="margin:0 20px 16px">Nothing urgent for ${esc(scopeName())} today. Orders are priced above the floor, nothing important is out of stock and no Key or Chain store has dropped.</div>`}</div>
  <div class="hcard"><header><div><h2>${mn} pace by category</h2><p>The bar is sales against the month's budget; the black mark is how much of the month has gone. Click a category to focus on it.</p></div>
   <div class="hact">${segi('ui.proj.method',[['pace','Current pace'],['seas','Same month last year']],UI.proj.method)}</div></header>
   ${early?`<div class="call warn" style="margin:0 20px 8px"><b>Early in the month.</b> Only ${pr.we} of ${pr.wt} working days are in, so one big order can swing these. Treat them as a direction, not a forecast.</div>`:''}
   ${rows}</div>`;
}

/* ===== REP BRIEFS ===== */
const MTDBEHIND=.9;
function repAgg(){
  const cs=new Set(scopeCats()),m=new Map();
  D.cr.filter(r=>cs.has(r.c)).forEach(r=>{const o=m.get(r.rep)||m.set(r.rep,{rep:r.rep,areas:new Set(),cats:new Map(),act:0,bm:0,bf:0,gp:0,bc:0,ac:0}).get(r.rep);
    if(r.area)o.areas.add(r.area);const c=o.cats.get(r.c)||o.cats.set(r.c,{c:r.c,act:0,bm:0,bf:0,bc:0,ac:0}).get(r.c);
    [o,c].forEach(t=>{t.act+=N(r.actual_mtd);t.bm+=N(r.budget_mtd);t.bf+=N(r.budget_full);t.bc+=N(r.budgeted_custs);t.ac+=N(r.active_custs);});o.gp+=N(r.gross_profit);});
  return[...m.values()].map(o=>({...o,gap:o.act-o.bm,pct:div(o.act,o.bm),gpp:div(o.gp,o.act),pen:div(o.ac,o.bc),areaT:[...o.areas].join(', ')}));
}
function repFacts(o){
  const cs=new Set(scopeCats()),rep=o.rep,f={};
  f.behindCats=[...o.cats.values()].filter(c=>c.bm>0&&c.act/c.bm<MTDBEHIND).sort((a,b)=>(a.act-a.bm)-(b.act-b.bm)).slice(0,3);
  f.calls=D.cc.filter(r=>r.rep===rep&&cs.has(r.c)&&N(r.budget_mtd)>0&&N(r.gap_mtd)<0).sort((a,b)=>N(a.gap_mtd)-N(b.gap_mtd)).slice(0,5);
  f.down=D.cust.filter(r=>r.rep===rep&&cs.has(r.c)&&(r.seg==='Key'||r.seg==='Chain')&&N(r.lytd)-N(r.ytd)>=100000&&N(r.lytd)>0).sort((a,b)=>(N(b.lytd)-N(b.ytd))-(N(a.lytd)-N(a.ytd))).slice(0,3);
  const ls=D.lines.filter(l=>l.rep===rep&&cs.has(l.c)&&!l.nocost&&!l.zero&&(l.p<l.uc||openFlag(l)));
  f.ordN=new Set(ls.map(l=>l.ord)).size;f.below=ls.filter(l=>l.p<l.uc).length;f.loss=-ls.filter(l=>l.p<l.uc).reduce((a,l)=>a+l.gp,0);
  const sl=D.slip.filter(r=>r.rep===rep&&cs.has(r.c)&&days0(r.dt)<30&&N(r.gp)<0);f.slipN=sl.length;f.slipLoss=-sl.reduce((a,r)=>a+N(r.gp),0);
  f.pen=D.cr.filter(r=>r.rep===rep&&cs.has(r.c)&&N(r.budgeted_custs)>0&&N(r.penetration_pct)<50);
  return f;
}
function briefLines(o,f){
  const L=[];
  L.push(`Month to date <b>${J(o.act)}</b> against <b>${J(o.bm)}</b> budget so far (${P(o.pct,0)}). GP ${P(o.gpp)}. ${o.bc?`Buying ${o.ac} of ${o.bc} budgeted customers (${P(o.pen,0)}).`:''}`);
  if(f.behindCats.length)L.push(`Behind in: ${f.behindCats.map(c=>`<b>${esc(c.c)}</b> ${J(c.act-c.bm)}`).join(', ')}.`);
  if(f.calls.length)L.push(`Customers to call: ${f.calls.map(r=>`<b>${esc(tc(r.customer_name))}</b> (${esc(r.c)}, ${J(N(r.gap_mtd))})`).join('; ')}.`);
  if(f.down.length)L.push(`Key and Chain stores down on last year: ${f.down.map(r=>`<b>${esc(tc(r.cn))}</b> (${esc(r.c)}, ${J(N(r.ytd)-N(r.lytd))})`).join('; ')}.`);
  if(f.ordN)L.push(`<b>${f.ordN}</b> open order${f.ordN===1?'':'s'} to fix before shipping${f.below?`, ${f.below} line${f.below===1?'':'s'} below cost (${J(f.loss)} at stake)`:''}.`);
  if(f.slipN)L.push(`${f.slipN} line${f.slipN===1?'':'s'} invoiced below cost in the last 30 days (${J(f.slipLoss)} lost).`);
  if(f.pen.length)L.push(`Thin reach: ${f.pen.slice(0,3).map(r=>`${esc(r.c)} ${P(N(r.penetration_pct)/100,0)} of budgeted customers`).join('; ')}.`);
  return L;
}
const strip=h=>h.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
function repText(o){const f=repFacts(o);return`${o.rep}: ${scopeName()} brief, ${fmtD(D.max)}\n`+briefLines(o,f).map(l=>'- '+strip(l)).join('\n');}
function vReps(){
  if(!D.hasCat)return`<h2>Rep briefs</h2><div class="empty">The budget-pace caches (cat_rep_cache and cat_cust_cache) could not be read, so rep briefs are not available right now. Try Refresh.</div>`;
  const u=UI.reps,all=repAgg().filter(o=>qmatch(u.q,o.rep,o.areaT)).sort((a,b)=>a.gap-b.gap),behind=all.filter(o=>o.pct!=null&&o.pct<MTDBEHIND),list=u.show==='behind'?behind:all;
  const early=N(D.meta.wd_elapsed)/N(D.meta.wd_total)<.3;
  return`<h2>Rep briefs</h2><p class="lead">One short brief per rep for ${esc(scopeName())}: where they are behind, which customers to call, what to fix, in the order that matters. Open a rep to read it, or copy it to send on WhatsApp.</p>
  ${early?`<div class="call warn"><b>Early in the month.</b> Month-to-date budget is a small number so far, so one order moves a rep a long way either way.</div>`:''}
  <div class="ctl"><div class="chips">${chip('ui.reps.show','behind','Behind pace',behind.length,u.show)}${chip('ui.reps.show','all','All reps',all.length,u.show)}</div>${search('reps_q',u.q,'Search rep or area')}</div>
  ${list.length?`<div class="grp">${list.map(o=>{const open=u.exp[o.rep],col=o.pct==null?'grey':o.pct>=.97?'green':o.pct>=MTDBEHIND?'amber':'red',f=open?repFacts(o):null;
    return`<div class="brief"><div class="rh"><button type="button" class="linkish" data-rexp="${esc(o.rep)}" aria-expanded="${!!open}"><b>${esc(o.rep)}</b></button><span class="pill ${col}">${o.pct==null?'No budget':P(o.pct,0)+' of month-to-date budget'}</span><span class="mut" style="font-size:12px">${esc(o.areaT)} · ${[...o.cats.keys()].map(esc).join(', ')}</span>
     <span style="margin-left:auto;font-family:var(--head);font-weight:700" class="${o.gap<0?'dn':'up'}">${SJ(o.gap)}</span></div>
     ${open?`<ul>${briefLines(o,f).map(l=>`<li>${l}</li>`).join('')}</ul><p style="margin:8px 0 0"><button type="button" class="btn sm" data-copyrep="${esc(o.rep)}">Copy brief for WhatsApp</button></p>`:''}</div>`;}).join('')}</div>`:`<div class="empty">${u.show==='behind'?'No rep is behind pace right now.':'No reps match.'}</div>`}`;
}

/* ===== PENETRATION ===== */
function vPen(){
  if(!D.hasCat)return`<h2>Penetration</h2><div class="empty">The penetration caches could not be read right now. Try Refresh.</div>`;
  const u=UI.pen,cs=new Set(scopeCats());
  const rr=D.cr.filter(r=>cs.has(r.c)&&N(r.budgeted_custs)>0);const rm=new Map();
  rr.forEach(r=>{const k=r.rep+'|'+r.c,o=rm.get(k)||rm.set(k,{rep:r.rep,c:r.c,area:new Set(),bc:0,ac:0,act:0,bm:0}).get(k);if(r.area)o.area.add(r.area);o.bc+=N(r.budgeted_custs);o.ac+=N(r.active_custs);o.act+=N(r.actual_mtd);o.bm+=N(r.budget_mtd);});
  let reach=[...rm.values()].map(o=>({...o,pen:div(o.ac,o.bc),miss:o.bc-o.ac,areaT:[...o.area].join(', ')}));if(u.under)reach=reach.filter(o=>o.pen!=null&&o.pen<.5);
  const areas=['All',...[...new Set(D.ny.filter(r=>cs.has(r.c)).map(r=>r.area).filter(Boolean))].sort()];
  const m=new Map();D.ny.filter(r=>cs.has(r.c)&&(u.area==='All'||r.area===u.area)).forEach(r=>{const s=D.skuBy.get(r.inventory_id),d=s?s.d:r.inventory_id;if(!qmatch(u.q,r.inventory_id,d,r.customer_name))return;
    const o=m.get(r.inventory_id)||m.set(r.inventory_id,{sku:r.inventory_id,d,c:r.c,n:0,pot:0,custs:[]}).get(r.inventory_id);o.n++;o.pot+=N(r.ytd_avg_rev);o.custs.push(r);});
  const prods=[...m.values()].sort((a,b)=>b.pot-a.pot),shown=UI.all.pen?prods:prods.slice(0,12);
  return`<h2>Penetration</h2><p class="lead">Two questions: are reps reaching the customers they should, and which usual buyers have not bought a product this month. Both are quick calls to make.</p>
  <div class="sec" style="margin-top:8px"><h3>Customer reach by rep and category</h3><p class="note" style="margin:0 0 6px">Budgeted customers who have bought this month, against those who should have. Low reach means customers not yet ordered.</p>
  <div class="ctl"><label><input type="checkbox" data-chk="ui.pen.under" ${u.under?'checked':''}> Under 50% reach only</label></div>
  ${tbl('penR',[{h:'Rep',v:r=>r.rep,f:r=>esc(r.rep)+`<small>${esc(r.areaT)}</small>`},{h:'Category',v:r=>r.c,f:r=>esc(r.c)},{h:'Budgeted',n:1,v:r=>r.bc,f:r=>r.bc},{h:'Bought',n:1,v:r=>r.ac,f:r=>r.ac},
   {h:'Not yet',n:1,v:r=>r.miss,f:r=>r.miss>0?`<b>${r.miss}</b>`:'–'},{h:'Reach',n:1,v:r=>r.pen,f:r=>r.pen==null?'–':`<span class="pill ${r.pen>=.7?'green':r.pen>=.5?'amber':'red'}">${P(r.pen,0)}</span>`},
   {h:'MTD vs budget',n:1,v:r=>div(r.act,r.bm),f:r=>r.bm?`<span class="${r.act<r.bm*MTDBEHIND?'dn':''}">${P(r.act/r.bm,0)}</span>`:'–'}],reach,{si:4,max:12,empty:'No rep and category matches.'})}</div>
  <div class="sec"><h3>Usual buyers who have not bought it this month</h3><p class="note" style="margin:0 0 6px">Customers who bought the product earlier this year but not yet this month. The J$ is what they normally spend on it in a month.</p>
  <div class="ctl">${sel('ui.pen.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area,'Area')}${search('pen_q',u.q,'Search product or customer')}</div>
  ${prods.length?`${shown.map(p=>{const open=u.exp[p.sku];return`<div class="ord"><button type="button" class="oh" data-pexp="${esc(p.sku)}" aria-expanded="${!!open}"><div><span class="t">${esc(p.d)}</span><small>${esc(p.sku)} · ${esc(p.c)}</small></div>
    <div class="mut" style="font-size:12.5px">${p.n} customer${p.n===1?'':'s'} to ask</div><div style="text-align:right"><b>${J(p.pot)}</b><small>a month if they order</small></div><div></div></button>
    ${open?`<div class="ob">${tbl('pen_'+p.sku,[{h:'Customer',v:r=>r.customer_name,f:r=>esc(tc(r.customer_name))+`<small>${esc(r.area||'')}</small>`},{h:'Tier',v:r=>r.tier||'',f:r=>esc(r.tier||'–')},{h:'Usual a month',n:1,v:r=>N(r.ytd_avg_rev),f:r=>J(N(r.ytd_avg_rev))},{h:'Usual cases',n:1,v:r=>N(r.ytd_avg_cases),f:r=>q1(N(r.ytd_avg_cases))},{h:'Last bought',v:r=>r.last_purchase_date||'',f:r=>r.last_purchase_date?fmtD(String(r.last_purchase_date).slice(0,10)):'–'}],p.custs,{si:2,max:10})}</div>`:''}</div>`;}).join('')}
   ${prods.length>12?`<p><button type="button" class="btn sm" data-all="pen">${UI.all.pen?'Show fewer':`Show all ${prods.length}`}</button></p>`:''}`:`<div class="empty">Nothing to show for this scope.</div>`}</div>`;
}
