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
const ACU='https://dflimporters.acumatica.com/Main';
/* long Acumatica descriptions: drop the supplier codes and trim, the product ID carries the rest */
function shortName(d){let t=String(d||'').replace(/\s+/g,' ').trim();
  t=t.replace(/\b[A-Z0-9]{2,}(?:-[A-Z0-9]{2,}){1,}\b/g,'').replace(/\b[A-Z]{2,5}\d{5,}[A-Z0-9]*\b/g,'').replace(/\s+/g,' ').replace(/[\s\-,/]+$/,'').trim();
  if(t.length>44){t=t.slice(0,44);t=t.slice(0,Math.max(20,t.lastIndexOf(' ')))+'…';}
  return t||String(d||'');}
const prodCell=(d,sku)=>`${esc(shortName(d))}<small>${esc(sku)}</small>`;
const dPill=(v,bad)=>[bad?(v<-.3?'red':'amber'):'grey',(v>0?'+':'−')+P(Math.abs(v),0)];
/* why a Key/Chain store is down: built from the store's own recent trend, its other categories and the category as a whole */
function storeWhy(r){
  const rows=[],cat=r.c,y=ytdPart([cat]),gap=r.last_sale?days0(r.last_sale):null;
  const d30=N(r.d30),l30=N(r.ly30),d90=N(r.d90),l90=N(r.ly90);
  let verdict='Looks specific to this store and this category.';
  if(gap!=null)rows.push({l:'Last order',v:`${fmtD(String(r.last_sale).slice(0,10))} · ${gap} day${gap===1?'':'s'} ago`,p:gap>=30?['red','Not ordering']:null});
  if(l30>0)rows.push({l:'Last 30 days',v:`${J(d30)} against ${J(l30)} last year`,p:dPill(d30/l30-1,d30<l30*.7)});
  if(l90>0)rows.push({l:'Last 90 days',v:`${J(d90)} against ${J(l90)} last year`,p:dPill(d90/l90-1,d90<l90*.8)});
  const oth=D.cust.filter(x=>x.cid===r.cid&&x.c!==cat&&N(x.lytd)>0),othDown=oth.filter(x=>N(x.ytd)<N(x.lytd)*.9);
  if(oth.length&&!othDown.length)rows.push({l:'Other categories',v:`Still buying ${oth.map(x=>x.c).join(', ')}`,p:['blue',`Only ${cat}`]});
  else if(othDown.length){rows.push({l:'Other categories',v:`Also down in ${othDown.map(x=>`${x.c} (${SP(N(x.ytd)/N(x.lytd)-1)})`).join(', ')}`,p:['amber','Whole store']});verdict='The store is buying less across the board, not just in '+cat+'.';}
  if(y.yoy!=null){const catDown=y.yoy<-.05;rows.push({l:`${cat} overall`,v:`${SP(y.yoy)} on last year`,p:catDown?['amber','Category-wide']:['blue','Store-specific']});if(catDown)verdict='Part of this is the category, which is down overall.';}
  const g1=N(r.ytd)?N(r.gp_ytd)/N(r.ytd):null,g0=N(r.lytd)?N(r.gp_lytd)/N(r.lytd):null;
  if(g1!=null&&g0!=null&&g1<g0-.03)rows.push({l:'Margin',v:`GP ${P(g0)} last year, ${P(g1)} now`,p:['amber','Lower margin']});
  if(gap!=null&&gap>=45)verdict='The store may have stopped ordering altogether. Find out if it has moved to another supplier.';
  return{h:'Possible reasons',summary:verdict,rows};
}
const top3=a=>a.slice(0,3);
function repsBehind(c){return top3((D.cr||[]).filter(r=>r.c===c&&N(r.budget_mtd)>0&&N(r.actual_mtd)/N(r.budget_mtd)<MTDBEHIND).sort((a,b)=>(N(a.actual_mtd)-N(a.budget_mtd))-(N(b.actual_mtd)-N(b.budget_mtd)))).map(r=>[r.rep,SJ(N(r.actual_mtd)-N(r.budget_mtd))]);}
function custsBehind(c){return top3((D.cc||[]).filter(r=>r.c===c&&N(r.budget_mtd)>0&&N(r.gap_mtd)<0).sort((a,b)=>N(a.gap_mtd)-N(b.gap_mtd))).map(r=>[tc(r.customer_name),SJ(N(r.gap_mtd))]);}
function storesDown(c){return keyDown(new Set([c])).slice(0,3).map(({r,drop})=>[tc(r.cn),'−'+J(drop).replace(MIN,'')]);}
function paceWhy(c,p,pv){
  const rows=[],left=p.wt-p.we,per=p.we?p.mtd/p.we:0,need=left>0?Math.max(0,(p.bud-p.mtd)/left):0;
  if(left>0&&p.bud)rows.push({l:'Daily pace',v:`${J(per)} a day so far, needs ${J(need)} a day for the ${left} days left`,p:per<need?[per<need*.7?'red':'amber','Short '+J(need-per)+' a day']:['green','On track']});
  if(N(p.ly)>0)rows.push({l:'Against last year',v:`${J(p.mtd)} against ${J(p.ly)} in the same days`,p:dPill(p.mtd/p.ly-1,p.mtd<p.ly)});
  const outN=D.sku.filter(s=>s.c===c&&stockInfo(s).out).length;if(outN)rows.push({l:'Out of stock',v:`${outN} product${outN===1?'':'s'} that normally sell`,p:['red',outN+' out']});
  return{h:'What is behind',rows};
}
function storeBody(r,drop){return{
    t:`${tc(r.cn)} (${r.seg}) is down in ${r.c}`,w:`${J(N(r.ytd))} this year against ${J(N(r.lytd))} last year (${SP(N(r.ytd)/N(r.lytd)-1)}) · ${esc(r.rep||'')}${r.area?' · '+esc(r.area):''}${r.last_sale?` · last bought ${fmtD(String(r.last_sale).slice(0,10))}`:''}`,
  amt:'−'+J(drop).replace(MIN,''),facts:[['Customer',tc(r.cn)],['Salesperson',r.rep||'–'],['Type',r.seg],['Area',r.area||'–'],['This year',J(N(r.ytd))],['Last year',J(N(r.lytd))],['Down by',J(drop)],['Last bought',r.last_sale?fmtD(String(r.last_sale).slice(0,10)):'–']],why:storeWhy(r),todo:'Ask the rep what changed. Is the store buying from a competitor, or has an order been lost? Plan a visit or a special.',btn:'See the store',att:goA('sales','stores','ui.decl.q',tc(r.cn))};}
function prodBody(s,i,drop){return{
    t:`${shortName(s.d)} is down ${P(drop/N(s.ly_rev),0)} on last year`,w:[`${J(N(s.ytd_rev))} against ${J(N(s.ly_rev))}`].concat(whyChips(s,i).slice(0,2).map(([c,m])=>esc(m))).join(' · '),
    amt:'−'+J(drop).replace(MIN,''),facts:[['Product',shortName(s.d)],['Product ID',s.sku],['Category',s.c],['This year',J(N(s.ytd_rev))],['Last year',J(N(s.ly_rev))],['Drop',J(drop)],['Buyers (last year to now)',N(s.buyers_ly)+' to '+N(s.buyers_ytd)]],why:{h:'Why it is down',pills:whyChips(s,i).filter(w=>!/^Biggest drop/.test(w[1]))},tab:{h:'Biggest customer drops',rows:(s.losers||[]).slice(0,3).map(l=>[tc(l[0]),SJ(N(l[1]))])},todo:'Work out which cause matters most, then decide whether to push it, reprice or let it go.',btn:'See why',att:goA('sales','prod','ui.prod.q',s.sku)};}
/* Only items that matter commercially reach Today. Starting values (J$), easy to change: */
const IMPACT={fixLoss:10000,fixShort:25000,slipLoss:5000};
/* extra detail for the Review pop-ups */
function fixTiles(x){const all=D.lines.filter(l=>l.ord===x.o),cases=all.reduce((t,l)=>t+l.q,0),flag=x.a.reduce((t,l)=>t+l.q,0),val=all.reduce((t,l)=>t+l.val,0),age=x.h.dt?days0(x.h.dt):null,cov=all.reduce((t,l)=>t+Math.min(l.q,Math.max(0,l.oh)),0);
  return[['Cases on the order',q1(cases),`${all.length} line${all.length===1?'':'s'} · ${q1(flag)} flagged`,COL.blue],['In stock for it',cases?P(cov/cases,0):'–',`${q1(cov)} of ${q1(cases)} cases on hand`,cov<cases?COL.amber:COL.green],['Order value',J(val),'your categories',COL.grey],['Waiting',age==null?'–':age+(age===1?' day':' days'),x.h.dt?'placed '+fmtD(String(x.h.dt).slice(0,10)):'',COL.amber]];}
function outWait(o){const ls=D.lines.filter(l=>l.sku===o.s.sku&&l.q>0),cases=ls.reduce((t,l)=>t+l.q,0),by=new Map();ls.forEach(l=>by.set(l.cn,(by.get(l.cn)||0)+l.q));
  const top=[...by.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([n,q])=>[tc(n),q1(q)+' cases']);const cover=o.i.wk>0?cases/o.i.wk:null;
  return{tiles:[['In stock now',q1(N(o.s.oh)),'cases on hand',COL.red],['Cases waiting',q1(cases),`${new Set(ls.map(l=>l.ord)).size} open order${new Set(ls.map(l=>l.ord)).size===1?'':'s'}`,COL.blue],['Sells a week',q1(o.i.wk),'average of recent weeks',COL.teal],['Weeks to catch up',cover==null?'–':cover.toFixed(1),'waiting cases ÷ weekly sales',COL.amber]],tab:{h:'Who is waiting',rows:top}};}
function boWait(ship,v){const by=new Map();ship.forEach(l=>{const k=l.ord+' · '+tc(l.cn);by.set(k,(by.get(k)||0)+l.q);});const cases=ship.reduce((t,l)=>t+l.q,0);
  return{tiles:[['Lines that can ship',String(ship.length),`${new Set(ship.map(l=>l.ord)).size} orders`,COL.teal],['Cases waiting',q1(cases),'all in stock now',COL.blue],['Value',J(v),'waiting to be released',COL.green],['Oldest',q1(Math.max(...ship.map(l=>l.dt?days0(l.dt):0)))+' days','since the order was placed',COL.amber]],tab:{h:'Biggest orders waiting',rows:[...by.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,q])=>[k,q1(q)+' cases'])}};}
function retItem(r){const c=retCalc(r.ref,r.sku);if(!c)return{facts:[['Customer',tc(r.cn)]],todo:'Find out why it came back.'};
  return{retKey:[r.ref,r.sku||''],tiles:[['Credit',J(c.amt),esc(r.ref),COL.purple],['Cases credited',NF(c.qty),c.invQ!=null?'of '+NF(c.invQ)+' invoiced':'on the credit memo',COL.blue],['Share of that line',c.share==null?'–':P(c.share,0),c.share==null?'no invoice found':c.share>=.95?'the whole line':'part of it',COL.amber],['Credited after',c.days==null?'–':c.days+(c.days===1?' day':' days'),c.i&&c.i.inv_date?'invoiced '+fmtD(String(c.i.inv_date).slice(0,10)):'',COL.teal]],
   facts:[['Customer',tc(r.cn)],['Salesperson',r.rep||'–'],['Product',shortName(r.d||r.sku)],['Reason',retHead(c)],['Date',fmtD(String(r.dt).slice(0,10))],['Credit memo',r.ref]],why:{h:'Why it came back',rows:retRows(c)},todo:c.todo};}
function todayItems(X){
  const cs=new Set(scopeCats()),it=[],we=N(D.meta.wd_elapsed);
  /* 1. open orders that would lose money or sit under the floor: always first, because they can still be fixed */
  fixOrders(cs).filter(x=>x.loss>=IMPACT.fixLoss||x.short>=IMPACT.fixShort).slice(0,10).forEach(x=>{const w=x.worst;it.push({type:'fix',cat:w.c,color:x.below.length?COL.red:COL.amber,score:1e12+x.loss*3+x.short,
    t:`${x.o} · ${tc(x.h.cn)} ${x.below.length?'is priced below cost':'is under '+P(S.t.gp,0)+' GP'}`,
    w:`${esc(x.h.rep)} · ${esc(x.h.st)} · ${esc(shortName(w.d))}: ${q1(w.q)} on order at ${Jf(w.p)}, cost ${Jf(w.uc)}, GP ${P(w.gpp)}`,
    amt:x.below.length?'−'+J(x.loss).replace(MIN,''):J(x.short)+' short',facts:[['Customer',tc(x.h.cn)],['Salesperson',x.h.rep],['Order status',x.h.st],['Order number',x.o],x.below.length?['Lost if the whole order ships',J(x.loss)]:['Margin shortfall on the order',J(x.short)]],tiles:fixTiles(x),lines:{head:['Item','Cases','In stock','Price','Cost','GP %','Lost'],rows:x.a.slice().sort((p,q)=>p.gp-q.gp).map(l=>[prodCell(l.d,l.sku),q1(l.q),`<span class="${l.oh<l.q?'dn':''}">${q1(l.oh)}</span>`,Jf(l.p),Jf(l.uc),P(l.gpp),l.p<l.uc?'−'+J(-l.gp).replace(MIN,''):'–'])},ext:{href:ACU+'?ScreenId=SO301000&OrderType=SO&OrderNbr='+encodeURIComponent(x.o),label:'Open order '+x.o+' in Acumatica'},todo:'Flagged for review. Speak to the rep about the right price before this order ships.',btn:'Review order',att:goA('orders','open','ui.ord.q',x.o)});});
  /* 2. slipped through in the last 7 days */
  const byR=new Map();D.slip.filter(r=>cs.has(r.c)&&days0(r.dt)<7&&N(r.gp)<0).forEach(r=>(byR.get(r.ref)||byR.set(r.ref,[]).get(r.ref)).push(r));
  [...byR.entries()].map(([ref,a])=>({ref,a,loss:-a.reduce((x,r)=>x+N(r.gp),0)})).filter(x=>x.loss>=IMPACT.slipLoss).sort((x,y)=>y.loss-x.loss).slice(0,4).forEach(x=>it.push({type:'slip',cat:x.a[0].c,color:COL.amber,score:x.loss*2,
    t:`Invoice ${x.ref} went out below cost`,w:`${esc(tc(x.a[0].cn))} · ${esc(x.a[0].rep)} · ${fmtD(String(x.a[0].dt).slice(0,10))} · ${x.a.length} line${x.a.length===1?'':'s'} below cost`,
    amt:'−'+J(x.loss).replace(MIN,''),facts:[['Customer',tc(x.a[0].cn)],['Salesperson',x.a[0].rep],['Invoice',x.ref]],tiles:[['Cases on the invoice',q1(x.a.reduce((t,r)=>t+N(r.qty),0)),x.a.length+' line'+(x.a.length===1?'':'s')+' below cost',COL.blue],['Sold for',J(x.a.reduce((t,r)=>t+N(r.rev),0)),'on those lines',COL.teal],['Lost',J(x.loss),'below cost',COL.red],['Days ago',String(days0(x.a[0].dt)),fmtD(String(x.a[0].dt).slice(0,10)),COL.amber]],lines:{head:['Item','Cases','Price','Cost','Lost'],rows:x.a.map(r=>[prodCell(r.d||r.sku,r.sku),q1(N(r.qty)),Jf(N(r.price)),Jf(N(r.cost)),'−'+J(-N(r.gp)).replace(MIN,'')])},ext:{href:ACU+'?ScreenId=AR301000&DocType=INV&RefNbr='+encodeURIComponent(x.ref),label:'Open invoice '+x.ref+' in Acumatica'},todo:'Find out how it got through: wrong price, missed approval or a cost change? Then speak to the rep so it does not repeat.',btn:'Look back',att:goA('margin','gp','ui.mg.q',x.ref)}));
  /* 3. products out of stock that normally sell */
  X.out.map(o=>({o,wkRev:o.i.wk*(o.i.price||0)})).sort((a,b)=>b.wkRev-a.wkRev).slice(0,3).forEach(({o,wkRev})=>it.push({type:'out',cat:o.s.c,color:COL.purple,score:wkRev*4,
    t:`${shortName(o.s.d)} is out of stock`,w:`Sells about ${q1(o.i.wk)} a week (${J(wkRev)})${N(o.s.bo_qty)>0?` · ${q1(o.s.bo_qty)} on back order`:''}`,
    amt:J(wkRev*4)+' a month',...outWait(o),facts:[['Product',shortName(o.s.d)],['Product ID',o.s.sku],['Category',o.s.c],['Worth',J(wkRev)+' a week'],['On back order',q1(o.s.bo_qty||0)+' cases']],todo:'Check when more is due and warn the reps so they stop promising it. Look for a substitute.',btn:'See stock',att:goA('stock','low','ui.stock.q',o.s.sku)}));
  /* 4. Key and Chain stores going backwards */
  keyDown(cs).slice(0,3).forEach(({r,drop})=>it.push({type:'down',cat:r.c,color:COL.blue,score:drop,
    ...storeBody(r,drop)}));
  /* 5. products in major decline */
  X.decl.map(x=>({x,drop:N(x.s.ly_rev)-N(x.s.ytd_rev)})).sort((a,b)=>b.drop-a.drop).slice(0,2).forEach(({x,drop})=>it.push({type:'decl',cat:x.s.c,color:COL.blue,score:drop*.8,
    ...prodBody(x.s,x.i,drop)}));
  /* 6. back orders that can ship now */
  const ship=X.bo.filter(l=>l.oh>=l.q&&l.q>0);
  if(ship.length){const v=ship.reduce((a,l)=>a+l.val,0);it.push({type:'bo',color:COL.teal,score:v*.1,t:`${ship.length} back-order line${ship.length===1?'':'s'} can ship now`,
    w:`Stock is on hand for ${J(v)} of waiting orders`,amt:J(v),...boWait(ship,v),todo:'Release these now. Stock is here, and customers may cancel or buy elsewhere if they wait.',btn:'Open back orders',att:goA('orders','open','ui.ord.st','Back Order')});}
  /* 7. slow movers */
  X.slow.slice().sort((a,b)=>b.i.val-a.i.val).slice(0,2).forEach(x=>it.push({type:'slow',cat:x.s.c,color:COL.grey,score:x.i.val*.15,
    t:`${shortName(x.s.d)}: ${x.i.days==null?'never sold':'no sale for '+x.i.days+' days'}`,w:`${J(x.i.val)} of stock sitting on the shelf`,amt:J(x.i.val),facts:[['Product',shortName(x.s.d)],['Product ID',x.s.sku],['Category',x.s.c],['Stock value',J(x.i.val)],['Days since last sale',x.i.days==null?'Never sold':x.i.days]],todo:'Run a special, move it to a customer who buys it, or delist it so the stock does not sit.',btn:'See stock',att:goA('stock','slow','ui.slow.q',x.s.sku)}));
  /* 8. big returns */
  X.retBig.slice().sort((a,b)=>Math.abs(N(b.amt))-Math.abs(N(a.amt))).slice(0,2).forEach(r=>it.push({type:'ret',cat:r.c,color:COL.purple,score:Math.abs(N(r.amt))*.5,
    t:`${J(Math.abs(N(r.amt)))} credit to ${tc(r.cn)}`,w:`${esc(shortName(r.d||r.sku))} · ${esc(r.rep||'')} · ${fmtD(String(r.dt).slice(0,10))}`,amt:J(Math.abs(N(r.amt))),...retItem(r),btn:'See returns',att:goA('margin','ret','ui.ret.q',r.ref)}));
  /* 9. categories heading under budget */
  if(we>=3)scopeCats().forEach(c=>{const p=projFor([c]),pv=projVal(p,UI.proj.method);if(p.bud&&pv!=null&&pv/p.bud<.85)it.push({type:'pace',cat:c,color:COL.amber,score:(p.bud-pv)*.3,
    t:`${c} is heading for ${P(pv/p.bud,0)} of its ${MONTHS[D.curM-1]} target`,w:`${J(p.mtd)} so far · on pace for ${J(pv)} against a target of ${J(p.bud)}`,amt:'−'+J(p.bud-pv).replace(MIN,''),facts:[['Category',c],['Manager',cmOf(c)],['Target',J(p.bud)],['So far',J(p.mtd)],['On pace for',J(pv)],['Short by',J(p.bud-pv)]],why:paceWhy(c,p,pv),tab:{h:'Reps furthest behind',rows:repsBehind(c)},tab2:{h:'Customers furthest behind',rows:custsBehind(c)},todo:'Use the reps and customers below to set a plan to close the gap before month end.',btn:'Rep briefs',att:goA('sales','reps',null,null,c)});});
  const per={},out=[];it.sort((a,b)=>b.score-a.score).forEach(x=>{per[x.type]=(per[x.type]||0)+1;if(per[x.type]<=(x.type==='fix'?10:4))out.push(x);});
  return out.slice(0,30);
}
const TYPE_LAB={fix:'Orders to fix',slip:'Slipped through',out:'Out of stock',down:'Stores down',decl:'Products down',bo:'Back orders',slow:'Slow movers',ret:'Returns',pace:'Behind target'};
const TYPE_ONE={ord:'Open order',area:'Sales',fix:'Order to fix',slip:'Slipped through',out:'Out of stock',down:'Store down',decl:'Product down',bo:'Back orders',slow:'Slow mover',ret:'Return',pace:'Behind target'};
const paceCls=r=>r==null?'':r>=.97?'ok':r>=.85?'mid':'low';
const CATPAL=[COL.blue,COL.purple,COL.teal,COL.amber,COL.green,'#C0446B','#3F4FB5','#4B6584','#8B5A2B'];
let _cc=null,_ccKey='';
function catColors(){const key=D.cats.join('|');if(_cc&&_ccKey===key)return _cc;const m=new Map(),by=new Map();
  D.cats.forEach((c,i)=>{const mg=cmOf(c),mine=by.get(mg)||by.set(mg,[]).get(mg),used=new Set(mine);[D.cats[i-1],D.cats[i-2]].forEach(n=>{if(n&&m.has(n))used.add(m.get(n));});
    const pick=CATPAL.find(p=>!used.has(p))||CATPAL.find(p=>!mine.includes(p))||CATPAL[i%CATPAL.length];m.set(c,pick);mine.push(pick);});
  _cc=m;_ccKey=key;return m;}
const TYPE_ICO={ord:'orders',area:'sales',fix:'orders',slip:'undo',out:'stock',down:'users',decl:'sales',bo:'orders',slow:'stock',ret:'undo',pace:'margin'};
const TYPE_COL={fix:COL.red,slip:COL.amber,out:COL.purple,down:COL.blue,decl:COL.blue,bo:COL.teal,slow:COL.grey,ret:COL.purple,pace:COL.amber};
const catCol=c=>catColors().get(c)||COL.grey;
const hic=(c,k)=>`<span class="hic" style="--ftc:${c}">${ico(k)}</span>`;
const ring3=(done,el,col,sz)=>{const r=40,C=2*Math.PI*r,p=Math.min(1,done||0);
 return`<svg class="ring" viewBox="0 0 100 100" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="#E6EBF5" stroke-width="10"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(C*p).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/><text x="50" y="52" text-anchor="middle" font-family="Montserrat,sans-serif" font-weight="800" font-size="21" fill="#1A2340">${done==null?'–':P(done,0)}</text><text x="50" y="66" text-anchor="middle" font-family="Open Sans,sans-serif" font-weight="600" font-size="9.5" fill="#6B7894">pace ${P(el,0)}</text></svg>`;};
const ring=(done,el,col,sz)=>{const r=40,C=2*Math.PI*r,p=Math.min(1,done||0),a=el*2*Math.PI-Math.PI/2,x1=50+Math.cos(a)*32,y1=50+Math.sin(a)*32,x2=50+Math.cos(a)*48,y2=50+Math.sin(a)*48;
 return`<svg class="ring" viewBox="0 0 100 100" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="#E6EBF5" stroke-width="10"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(C*p).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/><line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#1A2340" stroke-width="2.5" stroke-linecap="round"/><circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="4.6" fill="#1A2340" stroke="#fff" stroke-width="1.6"/><text x="50" y="${sz>60?57:56}" text-anchor="middle" font-family="Montserrat,sans-serif" font-weight="800" font-size="${sz>60?21:24}" fill="#1A2340">${done==null?'–':P(done,0)}</text></svg>`;};
const pcol=pc=>pc==='ok'?COL.green:pc==='mid'?COL.amber:pc==='low'?COL.red:COL.grey;
const catStats=c=>{const y=ytdPart([c]),p=projFor([c]),pv=projVal(p,UI.proj.method),el=p.wt?p.we/p.wt:0,done=p.bud?p.mtd/p.bud:null,r2=p.bud&&pv!=null?pv/p.bud:null;return{y,p,pv,el,done,r2,pc:paceCls(r2),dgp:y.gpp!=null&&y.lgpp!=null?y.gpp-y.lgpp:null};};
const typeCounts=mine=>{const m={};mine.forEach(a=>m[a.type]=(m[a.type]||0)+1);return Object.entries(m);};
const icard=(a,tk,sc)=>{a.id=a.type+'|'+a.t;const dn=!!tk[a.id],hot=(a.type==='fix'||a.type==='slip')&&a.amt.startsWith('−');return`<div class="icard ${dn?'done':''}" style="--ftc:${TYPE_COL[a.type]}"><div class="ic1"><span class="ti">${ico(TYPE_ICO[a.type])}</span><span class="ty">${TYPE_ONE[a.type]}</span>${sc&&a.cat?`<span class="cc" style="--cc:${catCol(a.cat)}">${esc(a.cat)}</span>`:''}<span class="amt ${hot?'dn':''}">${a.amt}</span></div><div class="tt">${a.t}</div><p class="iw">${a.w}</p><div class="iact"><button type="button" class="lnk" ${a.att}>${a.btn} <span aria-hidden="true">→</span></button><button type="button" class="dn2" data-tick="${esc(a.id)}" aria-pressed="${dn}">${dn?'↺ Put back':'✓ Done'}</button></div></div>`;};
const pickOpen=(cs,items)=>{if(UI.openCat===undefined)UI.openCat=(cs.map(c=>[c,items.filter(a=>a.cat===c).length]).sort((a,b)=>b[1]-a[1])[0]||[])[0]||null;};
const BKEY=()=>`cmd.board.${D.max}`,NKEY=()=>`cmd.notes.${D.max}`;
const BSTAT=()=>{try{return JSON.parse(localStorage.getItem(BKEY())||'{}');}catch(e){return{};}};
const NOTES=()=>{try{return JSON.parse(localStorage.getItem(NKEY())||'{}');}catch(e){return{};}};
const statOf=(a,tk,bs)=>tk[a.id]?'done':(bs[a.id]==='prog'?'prog':'todo');
function setStat(id,s){const bs=BSTAT(),tk=TICKS();if(s==='todo')delete bs[id];else bs[id]=s;if(s==='done')tk[id]=1;else delete tk[id];try{localStorage.setItem(BKEY(),JSON.stringify(bs));}catch(e){}saveTicks(tk);}
function saveNote(id,v){const n=NOTES();if(v)n[id]=v;else delete n[id];try{localStorage.setItem(NKEY(),JSON.stringify(n));}catch(e){}}
const COLS=[['todo','To review',COL.amber],['prog','In progress',COL.blue],['done','Done',COL.green]];
const bcard=(a,st)=>{const hot=(a.type==='fix'||a.type==='slip')&&a.amt.startsWith('−');return`<div class="bcard ${st}" draggable="true" data-drag="${esc(a.id)}" data-open="${esc(a.id)}" style="--ftc:${TYPE_COL[a.type]}" tabindex="0" role="button" aria-label="${esc(TYPE_ONE[a.type])}: open details">
  <div class="bc1"><span class="ti">${ico(TYPE_ICO[a.type])}</span><span class="ty">${TYPE_ONE[a.type]}</span><span class="amt ${hot?'dn':''}">${a.amt}</span></div>
  <div class="tt">${a.t}</div>
  <div class="bc2">${a.cat?`<span class="cc" style="--cc:${catCol(a.cat)}">${esc(a.cat)}</span>`:'<span class="cc" style="--cc:#6B7894">All categories</span>'}<span class="grip" aria-hidden="true">⋮⋮</span></div>
  <div class="bmv"><span class="bo">Open</span>${st==='todo'?`<button type="button" class="bgo" data-bmove="prog" data-bid="${esc(a.id)}">Start →</button>`:st==='prog'?`<button type="button" data-bmove="todo" data-bid="${esc(a.id)}">← Back</button><button type="button" class="bdone" data-bmove="done" data-bid="${esc(a.id)}">✓ Done</button>`:`<button type="button" data-bmove="todo" data-bid="${esc(a.id)}">Undo</button>`}</div></div>`;};
const WHYC={red:COL.red,amber:COL.amber,blue:COL.blue,purple:COL.purple,grey:'#8A95B0',green:COL.green};
function modalHtml(a,tk,bs){
  if(a.retKey){const h=retModal(a.retKey[0],a.retKey[1],a);if(h)return h;}
  const st=statOf(a,tk,bs),note=NOTES()[a.id]||'',hot=(a.type==='fix'||a.type==='slip')&&a.amt.startsWith('−');
  const tab=t=>t&&t.rows&&t.rows.length?`<div class="mrank"><h5>${esc(t.h)}</h5>${t.rows.map(([k,v],i)=>`<div><em>${i+1}</em><span>${esc(k)}</span><b class="dn">${esc(v)}</b></div>`).join('')}</div>`:'';
  const pair=(a.tab&&a.tab.rows&&a.tab.rows.length&&a.tab2&&a.tab2.rows&&a.tab2.rows.length)?`<div class="mpair">${tab(a.tab)}${tab(a.tab2)}</div>`:tab(a.tab)+tab(a.tab2);
  const who=['fix','slip','down','ord','area'].includes(a.type);
  const facts=a.facts?`<dl class="facts">${a.facts.map(([k,v],i)=>`<div class="${i<2&&who?'who':''}"><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl>`:'';
  const lines=a.lines?`<h5>${a.lines.title||(a.type==='fix'?'Flagged lines on this order':'Lines sold below cost')}</h5><table class="ltab ${a.lines.cls||''}"><thead><tr>${a.lines.head.map((h,i)=>`<th class="${i?'r':''}">${h}</th>`).join('')}</tr></thead><tbody>${a.lines.rows.map(r=>`<tr>${r.map((c,i)=>`<td class="${i?'r':''}${i===r.length-1&&a.lines.head[i]==='Lost'?' dn':''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`:'';
  const w=a.why,pill=([c,t])=>`<span class="pill ${c}">${esc(t)}</span>`;
  const why=!w?'':w.pills&&w.pills.length?`<h5>${esc(w.h)}</h5><div class="wpills">${w.pills.map(pill).join('')}</div>`:w.rows&&w.rows.length?`<h5>${esc(w.h)}</h5>${w.summary?`<p class="wsum">${esc(w.summary)}</p>`:''}<div class="irows">${w.rows.map(r=>`<div><span class="il">${esc(r.l)}</span><span class="iv">${esc(r.v)}</span>${r.p?`<span class="pill ${r.p[0]}">${esc(r.p[1])}</span>`:'<span></span>'}</div>`).join('')}</div>`:'';
  const act=a.noAct?'':a.ext?`<a class="lnk big" href="${a.ext.href}" target="_blank" rel="noopener">${esc(a.ext.label)} ↗</a><small class="mhint">Opens in Acumatica in a new tab.</small>`:`<button type="button" class="lnk big ghostl" ${a.att}>${({'See why':'Open the full product page','Rep briefs':'Open rep briefs','See the store':'Open the store page','See stock':'Open in Stock','See returns':'Open returns','Look back':'Open in Slipped through'})[a.btn]||a.btn} <span aria-hidden="true">→</span></button><small class="mhint">Opens the full page. This window closes.</small>`;
  return`<div class="mback"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(strip(a.t))}" style="--ftc:${a.mcol||TYPE_COL[a.type]}">
   <div class="mhd"><span class="ti">${ico(TYPE_ICO[a.type])}</span><div class="mht"><div class="mtags"><span class="ty">${TYPE_ONE[a.type]}</span>${a.cat?`<span class="cc" style="--cc:${catCol(a.cat)}">${esc(a.cat)}</span>`:''}</div><h3>${a.t}</h3></div><div class="mam"><small>${a.type==='fix'||a.type==='slip'?'At stake':a.type==='ord'?'Order value':'Value'}</small><b class="${hot?'dn':''}">${a.amt}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd"><div class="mcol"><h5>The details</h5>${a.tiles?`<div class="xtiles">${a.tiles.map(([k,v,sb,cc])=>`<div style="--tc:${cc}"><small>${esc(k)}</small><b>${v}</b><em>${sb||'&nbsp;'}</em></div>`).join('')}</div>`:''}${facts}${lines}${why}${pair}${a.facts||a.tiles?'':`<p class="mtxt">${a.w}</p>`}</div>
    <div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${a.todo||'Have a look and decide the next step.'}</p>
     <h5>Your notes</h5><textarea class="mnote" data-note="${esc(a.id)}" placeholder="Add a note, for example who you spoke to and what was agreed">${esc(note)}</textarea>${act}</div></div>
   ${a.noStat?'':`<div class="mft"><span class="mf">Status</span><div class="mseg">${COLS.map(([k,l,c])=>`<button type="button" data-mstat="${k}" aria-pressed="${st===k}" style="--sc:${c}"><i></i>${l}</button>`).join('')}</div></div>`}</div></div>`;}
function storeItem(cid,cat){const r=D.cust.find(x=>x.cid===cid&&x.c===cat);if(!r)return null;const drop=Math.max(0,N(r.lytd)-N(r.ytd));return{type:'down',cat:r.c,id:'st|'+cid+'|'+cat,noStat:1,noAct:1,...storeBody(r,drop)};}
function prodItem(sku){const s=D.skuBy.get(sku);if(!s)return null;const i=stockInfo(s),ly=N(s.ly_rev),drop=ly-N(s.ytd_rev),b=prodBody(s,i,drop);
  if(drop<0){b.t=`${esc(shortName(s.d))} is up ${P(-drop/(ly||1),0)} on last year`;b.amt='+'+J(-drop);b.why=null;b.todo='Find out what is working and whether stock and pricing can keep it going.';}
  return{type:'decl',cat:s.c,id:'pd|'+sku,noStat:1,noAct:1,...b};}
function extraModal(){const k=String(UI.modal||'').split('|');let a=null;
  if(k[0]==='rt')return retModal(k[1],k.slice(2).join('|'));else if(k[0]==='ord')return omModal(k[1]);else if(k[0]==='st')return stModal(k[1],k.slice(2).join('|'));else if(k[0]==='sc')return stModal(k[1],'');else if(k[0]==='pn')return penModal(k.slice(1).join('|'));else if(k[0]==='sk')return skModal(k.slice(1).join('|'));else if(k[0]==='pd')return pdModal(k[1]);else if(k[0]==='ar')return entModal(k[1],k.slice(2).join('|'));else if(k[0]==='rp')return entModal('rep',k.slice(1).join('|'));
  return a?modalHtml(a,TICKS(),BSTAT()):'';}
/* Category card body: the dial with the month so far (pace) under the big number, and a bar each for the month elapsed, where it is against the target, and where it is heading. Year in sales and cases below. */
/* Year-to-date target: the budgets of the finished months plus this month's budget for the days elapsed (the same pacing as the dial). */
function ytdTarget(c,p){const b=D.bud.get(c)||{};let t=0;for(let m=1;m<D.curM;m++)t+=b[m]||0;t+=(b[D.curM]||0)*(p.wt?p.we/p.wt:0);let full=0;for(let m=1;m<=12;m++)full+=b[m]||0;return{t,full};}
function ytdTargetHtml(c,rev,p){const{t,full}=ytdTarget(c,p);if(!(t>0))return'';const r=rev/t,cls=r>=.97?'up':r>=.85?'':'dn';
  return`<span title="Budget for the finished months plus this month's target for the days so far. Full-year target ${J(full)}."><small>Target to date</small><b>${J(t)}</b> <em class="${cls}">${P(r,0)}</em></span>`;}
function ccBody(c,k,col,mn){
  const bud=k.p.bud,so=k.p.mtd,done=bud?so/bud:null,pv=k.pv,pr=bud&&pv!=null?pv/bud:null;
  const bar=(w,colr)=>`<span class="pb2"><i style="width:${Math.max(0,Math.min(100,w)).toFixed(1)}%;background:${colr}"></i></span>`;
  const y=k.y,fin=ytdYms(D.curY,D.curM-1),lfin=ytdYms(D.curY-1,D.curM-1),q=sumMon([c],fin,'qty'),lq=sumMon([c],lfin,'qty'),qc=lq>0?q/lq-1:null;
  return`<span class="ccb">${ring3(k.done,k.el,col,104)}<span class="ccs">
   <span class="rw"><span class="rt"><small>${mn} target</small><b class="tg">${bud?J(bud):'–'}</b></span>${bar(k.el*100,'#5E6E91')}</span>
   <span class="rw"><span class="rt"><small>MTD sales</small><b>${J(so)}</b></span>${bar(done==null?0:done*100,col)}</span>
   <span class="rw"><span class="rt"><small>Projected finish</small><b style="color:${col}">${pv==null?'–':J(pv)}</b></span>${bar(pr==null?0:pr*100,col)}</span></span></span>
   <span class="ccf2"><span><small>Year to date</small><b>${J(y.rev)}</b> <em class="${cl(y.yoy)}">${y.yoy==null?'New':SP(y.yoy)}</em></span>${ytdTargetHtml(c,y.rev,k.p)}<span><small>Cases to ${MONTHS[D.curM-2<0?11:D.curM-2]}</small><b>${NF(q)}</b> <em class="${cl(qc)}">${qc==null?'New':SP(qc)}</em></span><span><small>GP</small><b>${P(y.gpp)}</b></span></span>`;
}
function catGlance(items,tk){
  const mn=MONTHS[D.curM-1],cs=D.cats.filter(inScope),bs=BSTAT();
  if(UI.bcat===undefined||(UI.bcat!=='All'&&!cs.includes(UI.bcat)))UI.bcat='All';if(UI.btype===undefined)UI.btype='all';
  const cols=cs.length<=1?1:cs.length===2?2:cs.length===4?2:3;
  const inView=items.filter(a=>!a.cat||cs.includes(a.cat));inView.forEach(a=>a.id=a.type+'|'+a.t);
  const open=a=>statOf(a,tk,bs)!=='done';
  const cards=cs.map(c=>{const k=catStats(c),mine=inView.filter(a=>a.cat===c),left=mine.filter(open).length,sel=UI.bcat===c,col=pcol(k.pc);
    return`<button type="button" class="ccard ${sel?'sel':''}" style="--cc:${catCol(c)}" data-bcat="${esc(c)}" aria-pressed="${sel}">
     <span class="cch"><span class="av2">${esc(c.slice(0,2))}</span><span class="nm"><b>${esc(c)}</b><small>${esc(cmOf(c))}</small></span><span class="rv ${left?'':'ok'}">${left?left+' to review':'All clear'}</span></span>
     ${ccBody(c,k,col,mn)}</button>`;}).join('');
  const typesIn=Object.keys(TYPE_LAB).filter(t=>inView.some(a=>a.type===t));
  const base=inView.filter(a=>UI.bcat==='All'||a.cat===UI.bcat);
  const shown=base.filter(a=>UI.btype==='all'||a.type===UI.btype);
  const optB=(attr,col,text,n,sel)=>`<button type="button" class="ddo ${sel?'on':''}" ${attr} role="option" aria-selected="${sel}"><i style="background:${col}"></i><span>${text}</span><b>${n}</b><em>${sel?'✓':''}</em></button>`;
  const ddW=(key,label,val,opts)=>`<div class="dd ${UI.dd===key?'open':''}"><button type="button" class="ddb" data-dd="${key}" aria-haspopup="listbox" aria-expanded="${UI.dd===key}"><span class="ddl">${label}</span><span class="ddv">${val}</span><i aria-hidden="true">▾</i></button>${UI.dd===key?`<div class="ddm" role="listbox">${opts}</div>`:''}</div>`;
  const filtered=UI.bcat!=='All'||UI.btype!=='all';
  const catVal=UI.bcat==='All'?'All categories':`<s style="background:${catCol(UI.bcat)}"></s>${esc(UI.bcat)}`,typeVal=UI.btype==='all'?'All types':`<s style="background:${TYPE_COL[UI.btype]}"></s>${TYPE_LAB[UI.btype]}`;
  const fbar=`<div class="fbar">${cs.length>1?ddW('cat','Category',catVal,optB('data-bcat="All"','#8A95B0','All categories',inView.length,UI.bcat==='All')+cs.map(c=>optB(`data-bcat="${esc(c)}"`,catCol(c),esc(c),inView.filter(a=>a.cat===c).length,UI.bcat===c)).join('')):''}
   ${ddW('type','Type',typeVal,optB('data-btype="all"','#8A95B0','All types',base.length,UI.btype==='all')+typesIn.map(t=>optB(`data-btype="${t}"`,TYPE_COL[t],TYPE_LAB[t],base.filter(a=>a.type===t).length,UI.btype===t)).join(''))}
   <span class="fcount">Showing <b>${shown.length}</b> of ${inView.length}</span>${filtered?'<button type="button" class="fclear" data-fclear="1">Clear filters</button>':''}</div>`;
  const board=COLS.map(([k,l,c])=>{const list=shown.filter(a=>statOf(a,tk,bs)===k);return`<section class="bcol ${k}${(UI.bcol||'todo')===k?' mshow':''}" style="--sc:${c}" data-col="${k}"><header><i></i><b>${l}</b><span>${list.length}</span></header><div class="bbody">${list.map(a=>bcard(a,k)).join('')||`<div class="bempty">${k==='todo'?'Nothing waiting. Nice.':k==='prog'?'<span class="dsk">Drag a card here when you start on it</span><span class="mob">Nothing in progress. Tap Start on a card.</span>':'<span class="dsk">Drag a card here when it is done</span><span class="mob">Nothing done yet.</span>'}</div>`}</div></section>`;}).join('');
  const m=UI.modal&&inView.find(a=>a.id===UI.modal);
  return`<div class="hcard cats flat"><header><div class="ht">${hic(COL.blue,'stock')}<div><h2>Categories</h2><p>${mn} progress against target. Tap a category to show only its items on the board below.</p></div></div>
   <div class="hact"><span class="plab">Pace based on</span>${segi('ui.proj.method',[['pace','Month to date'],['seas','Last year']],UI.proj.method)}</div></header>
   <div class="cgal c${cols}" style="--cols:${cols}">${cards}</div></div>
  <div class="hcard board"><header><div class="ht">${hic(COL.red,'orders')}<div><h2>Review board</h2><p><span class="dsk">Drag a card across as you work on it, or open it to see everything you need.</span><span class="mob">Tap Start on a card as you work on it, or open it to see everything you need.</span> Done items clear tomorrow.</p></div></div></header>${fbar}<div class="bmtabs">${COLS.map(([k,l])=>`<button type="button" data-bcol="${k}" aria-pressed="${(UI.bcol||'todo')===k}">${l}<em>${shown.filter(a=>statOf(a,tk,bs)===k).length}</em></button>`).join('')}</div><div class="bgrid">${board}</div></div>${m?modalHtml(m,tk,bs):''}`;
}
function vToday(){
  const X=computeExc(),cats=scopeCats(),pr=projFor(cats),pj=projVal(pr,UI.proj.method),mn=MONTHS[D.curM-1],y=X.y,tk=TICKS();
  const items=todayItems(X),pc=pr.bud&&pj!=null?pj/pr.bud:null,el=pr.wt?pr.we/pr.wt:0;
  return`<div class="tstack">${catGlance(items,tk)}</div>`;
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
