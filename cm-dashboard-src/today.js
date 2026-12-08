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
/* Only items that matter commercially reach Today. Starting values (J$), easy to change: */
const IMPACT={fixLoss:10000,fixShort:25000,slipLoss:5000};
function todayItems(X){
  const cs=new Set(scopeCats()),it=[],we=N(D.meta.wd_elapsed);
  /* 1. open orders that would lose money or sit under the floor: always first, because they can still be fixed */
  fixOrders(cs).filter(x=>x.loss>=IMPACT.fixLoss||x.short>=IMPACT.fixShort).slice(0,10).forEach(x=>{const w=x.worst;it.push({type:'fix',cat:w.c,color:x.below.length?COL.red:COL.amber,score:1e12+x.loss*3+x.short,
    t:`${x.o} · ${tc(x.h.cn)} ${x.below.length?'is priced below cost':'is under '+P(S.t.gp,0)+' GP'}`,
    w:`${esc(x.h.rep)} · ${esc(x.h.st)} · ${esc(shortName(w.d))}: ${q1(w.q)} on order at ${Jf(w.p)}, cost ${Jf(w.uc)}, GP ${P(w.gpp)}`,
    amt:x.below.length?'−'+J(x.loss).replace(MIN,''):J(x.short)+' short',facts:[['Customer',tc(x.h.cn)],['Salesperson',x.h.rep],['Order status',x.h.st],['Order number',x.o],['Flagged lines',x.a.length+(x.below.length?' ('+x.below.length+' below cost)':'')],x.below.length?['Lost if the whole order ships',J(x.loss)]:['Margin shortfall on the order',J(x.short)]],lines:{head:['Item','Qty','Price','Cost','GP %','Lost'],rows:x.a.slice().sort((p,q)=>p.gp-q.gp).map(l=>[prodCell(l.d,l.sku),q1(l.q),Jf(l.p),Jf(l.uc),P(l.gpp),l.p<l.uc?'−'+J(-l.gp).replace(MIN,''):'–'])},ext:{href:ACU+'?ScreenId=SO301000&OrderType=SO&OrderNbr='+encodeURIComponent(x.o),label:'Open order '+x.o+' in Acumatica'},todo:'Flagged for review. Speak to the rep about the right price before this order ships.',btn:'Review order',att:goA('orders','open','ui.ord.q',x.o)});});
  /* 2. slipped through in the last 7 days */
  const byR=new Map();D.slip.filter(r=>cs.has(r.c)&&days0(r.dt)<7&&N(r.gp)<0).forEach(r=>(byR.get(r.ref)||byR.set(r.ref,[]).get(r.ref)).push(r));
  [...byR.entries()].map(([ref,a])=>({ref,a,loss:-a.reduce((x,r)=>x+N(r.gp),0)})).filter(x=>x.loss>=IMPACT.slipLoss).sort((x,y)=>y.loss-x.loss).slice(0,4).forEach(x=>it.push({type:'slip',cat:x.a[0].c,color:COL.amber,score:x.loss*2,
    t:`Invoice ${x.ref} went out below cost`,w:`${esc(tc(x.a[0].cn))} · ${esc(x.a[0].rep)} · ${fmtD(String(x.a[0].dt).slice(0,10))} · ${x.a.length} line${x.a.length===1?'':'s'} below cost`,
    amt:'−'+J(x.loss).replace(MIN,''),facts:[['Customer',tc(x.a[0].cn)],['Salesperson',x.a[0].rep],['Invoice',x.ref],['Date',fmtD(String(x.a[0].dt).slice(0,10))],['Lines below cost',x.a.length],['Lost',J(x.loss)]],lines:{head:['Item','Qty','Price','Cost','Lost'],rows:x.a.map(r=>[prodCell(r.d||r.sku,r.sku),q1(N(r.qty)),Jf(N(r.price)),Jf(N(r.cost)),'−'+J(-N(r.gp)).replace(MIN,'')])},ext:{href:ACU+'?ScreenId=AR301000&DocType=INV&RefNbr='+encodeURIComponent(x.ref),label:'Open invoice '+x.ref+' in Acumatica'},todo:'Find out how it got through: wrong price, missed approval or a cost change? Then speak to the rep so it does not repeat.',btn:'Look back',att:goA('margin','slip','ui.slip.q',x.ref)}));
  /* 3. products out of stock that normally sell */
  X.out.map(o=>({o,wkRev:o.i.wk*(o.i.price||0)})).sort((a,b)=>b.wkRev-a.wkRev).slice(0,3).forEach(({o,wkRev})=>it.push({type:'out',cat:o.s.c,color:COL.purple,score:wkRev*4,
    t:`${shortName(o.s.d)} is out of stock`,w:`Sells about ${q1(o.i.wk)} a week (${J(wkRev)})${N(o.s.bo_qty)>0?` · ${q1(o.s.bo_qty)} on back order`:''}`,
    amt:J(wkRev*4)+' a month',facts:[['Product',shortName(o.s.d)],['Product ID',o.s.sku],['Category',o.s.c],['In stock now',q1(N(o.s.oh))],['Sells about',q1(o.i.wk)+' a week'],['Worth',J(wkRev)+' a week'],['On back order',q1(o.s.bo_qty||0)]],todo:'Check when more is due and warn the reps so they stop promising it. Look for a substitute.',btn:'See stock',att:goA('stock','low','ui.stock.q',o.s.sku)}));
  /* 4. Key and Chain stores going backwards */
  keyDown(cs).slice(0,3).forEach(({r,drop})=>it.push({type:'down',cat:r.c,color:COL.blue,score:drop,
    t:`${tc(r.cn)} (${r.seg}) is down in ${r.c}`,w:`${J(N(r.ytd))} this year against ${J(N(r.lytd))} last year (${SP(N(r.ytd)/N(r.lytd)-1)}) · ${esc(r.rep||'')}${r.area?' · '+esc(r.area):''}${r.last_sale?` · last bought ${fmtD(String(r.last_sale).slice(0,10))}`:''}`,
    amt:'−'+J(drop).replace(MIN,''),facts:[['Customer',tc(r.cn)],['Salesperson',r.rep||'–'],['Type',r.seg],['Area',r.area||'–'],['This year',J(N(r.ytd))],['Last year',J(N(r.lytd))],['Down by',J(drop)],['Last bought',r.last_sale?fmtD(String(r.last_sale).slice(0,10)):'–']],why:storeWhy(r),todo:'Ask the rep what changed. Is the store buying from a competitor, or has an order been lost? Plan a visit or a special.',btn:'See the store',att:goA('sales','stores','ui.decl.q',tc(r.cn))}));
  /* 5. products in major decline */
  X.decl.map(x=>({x,drop:N(x.s.ly_rev)-N(x.s.ytd_rev)})).sort((a,b)=>b.drop-a.drop).slice(0,2).forEach(({x,drop})=>it.push({type:'decl',cat:x.s.c,color:COL.blue,score:drop*.8,
    t:`${shortName(x.s.d)} is down ${P(drop/N(x.s.ly_rev),0)} on last year`,w:[`${J(N(x.s.ytd_rev))} against ${J(N(x.s.ly_rev))}`].concat(whyChips(x.s,x.i).slice(0,2).map(([c,m])=>esc(m))).join(' · '),
    amt:'−'+J(drop).replace(MIN,''),facts:[['Product',shortName(x.s.d)],['Product ID',x.s.sku],['Category',x.s.c],['This year',J(N(x.s.ytd_rev))],['Last year',J(N(x.s.ly_rev))],['Drop',J(drop)],['Buyers (last year to now)',N(x.s.buyers_ly)+' to '+N(x.s.buyers_ytd)]],why:{h:'Why it is down',pills:whyChips(x.s,x.i).filter(w=>!/^Biggest drop/.test(w[1]))},tab:{h:'Biggest customer drops',rows:(x.s.losers||[]).slice(0,3).map(l=>[tc(l[0]),SJ(N(l[1]))])},todo:'Work out which cause matters most, then decide whether to push it, reprice or let it go.',btn:'See why',att:goA('sales','prod','ui.prod.q',x.s.sku)}));
  /* 6. back orders that can ship now */
  const ship=X.bo.filter(l=>l.oh>=l.q&&l.q>0);
  if(ship.length){const v=ship.reduce((a,l)=>a+l.val,0);it.push({type:'bo',color:COL.teal,score:v*.1,t:`${ship.length} back-order line${ship.length===1?'':'s'} can ship now`,
    w:`Stock is on hand for ${J(v)} of waiting orders`,amt:J(v),facts:[['Lines that can ship',ship.length],['Value waiting',J(v)]],todo:'Release these now. Stock is here, and customers may cancel or buy elsewhere if they wait.',btn:'Open back orders',att:goA('orders','open','ui.ord.st','Back Order')});}
  /* 7. slow movers */
  X.slow.slice().sort((a,b)=>b.i.val-a.i.val).slice(0,2).forEach(x=>it.push({type:'slow',cat:x.s.c,color:COL.grey,score:x.i.val*.15,
    t:`${shortName(x.s.d)}: ${x.i.days==null?'never sold':'no sale for '+x.i.days+' days'}`,w:`${J(x.i.val)} of stock sitting on the shelf`,amt:J(x.i.val),facts:[['Product',shortName(x.s.d)],['Product ID',x.s.sku],['Category',x.s.c],['Stock value',J(x.i.val)],['Days since last sale',x.i.days==null?'Never sold':x.i.days]],todo:'Run a special, move it to a customer who buys it, or delist it so the stock does not sit.',btn:'See stock',att:goA('stock','slow','ui.slow.q',x.s.sku)}));
  /* 8. big returns */
  X.retBig.slice().sort((a,b)=>N(a.amt)-N(b.amt)).slice(0,2).forEach(r=>it.push({type:'ret',cat:r.c,color:COL.purple,score:Math.abs(N(r.amt))*.5,
    t:`${J(-N(r.amt))} credit to ${tc(r.cn)}`,w:`${esc(shortName(r.d||r.sku))} · ${esc(r.rep||'')} · ${fmtD(String(r.dt).slice(0,10))}`,amt:J(-N(r.amt)),facts:[['Customer',tc(r.cn)],['Product',shortName(r.d||r.sku)],['Product ID',r.sku||'–'],['Category',r.c],['Salesperson',r.rep||'–'],['Date',fmtD(String(r.dt).slice(0,10))],['Credit',J(-N(r.amt))]],todo:'Find out why it came back and whether it can be resold. Log the reason so it does not repeat.',btn:'See returns',att:goA('margin','ret','ui.ret.q',r.ref)}));
  /* 9. categories heading under budget */
  if(we>=3)scopeCats().forEach(c=>{const p=projFor([c]),pv=projVal(p,UI.proj.method);if(p.bud&&pv!=null&&pv/p.bud<.85)it.push({type:'pace',cat:c,color:COL.amber,score:(p.bud-pv)*.3,
    t:`${c} is heading for ${P(pv/p.bud,0)} of its ${MONTHS[D.curM-1]} target`,w:`${J(p.mtd)} so far · on pace for ${J(pv)} against a target of ${J(p.bud)}`,amt:'−'+J(p.bud-pv).replace(MIN,''),facts:[['Category',c],['Manager',cmOf(c)],['Target',J(p.bud)],['So far',J(p.mtd)],['On pace for',J(pv)],['Short by',J(p.bud-pv)]],why:paceWhy(c,p,pv),tab:{h:'Reps furthest behind',rows:repsBehind(c)},tab2:{h:'Customers furthest behind',rows:custsBehind(c)},todo:'Use the reps and customers below to set a plan to close the gap before month end.',btn:'Rep briefs',att:goA('sales','reps',null,null,c)});});
  const per={},out=[];it.sort((a,b)=>b.score-a.score).forEach(x=>{per[x.type]=(per[x.type]||0)+1;if(per[x.type]<=(x.type==='fix'?10:4))out.push(x);});
  return out.slice(0,30);
}
const TYPE_LAB={fix:'Orders to fix',slip:'Slipped through',out:'Out of stock',down:'Stores down',decl:'Products down',bo:'Back orders',slow:'Slow movers',ret:'Returns',pace:'Behind target'};
const TYPE_ONE={ord:'Open order',fix:'Order to fix',slip:'Slipped through',out:'Out of stock',down:'Store down',decl:'Product down',bo:'Back orders',slow:'Slow mover',ret:'Return',pace:'Behind target'};
const paceCls=r=>r==null?'':r>=.97?'ok':r>=.85?'mid':'low';
const CATPAL=[COL.blue,COL.purple,COL.teal,COL.amber,COL.green,'#C0446B','#3F4FB5','#4B6584','#8B5A2B'];
let _cc=null,_ccKey='';
function catColors(){const key=D.cats.join('|');if(_cc&&_ccKey===key)return _cc;const m=new Map(),by=new Map();
  D.cats.forEach((c,i)=>{const mg=cmOf(c),mine=by.get(mg)||by.set(mg,[]).get(mg),used=new Set(mine);[D.cats[i-1],D.cats[i-2]].forEach(n=>{if(n&&m.has(n))used.add(m.get(n));});
    const pick=CATPAL.find(p=>!used.has(p))||CATPAL.find(p=>!mine.includes(p))||CATPAL[i%CATPAL.length];m.set(c,pick);mine.push(pick);});
  _cc=m;_ccKey=key;return m;}
const TYPE_ICO={ord:'orders',fix:'orders',slip:'undo',out:'stock',down:'users',decl:'sales',bo:'orders',slow:'stock',ret:'undo',pace:'margin'};
const TYPE_COL={fix:COL.red,slip:COL.amber,out:COL.purple,down:COL.blue,decl:COL.blue,bo:COL.teal,slow:COL.grey,ret:COL.purple,pace:COL.amber};
const catCol=c=>catColors().get(c)||COL.grey;
const hic=(c,k)=>`<span class="hic" style="--ftc:${c}">${ico(k)}</span>`;
const ring=(done,el,col,sz)=>{const r=40,C=2*Math.PI*r,p=Math.min(1,done||0),a=el*2*Math.PI-Math.PI/2,x1=50+Math.cos(a)*32,y1=50+Math.sin(a)*32,x2=50+Math.cos(a)*48,y2=50+Math.sin(a)*48;
 return`<svg class="ring" viewBox="0 0 100 100" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="#E6EBF5" stroke-width="10"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(C*p).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/><line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#1A2340" stroke-width="2.5" stroke-linecap="round"/><text x="50" y="${sz>60?57:56}" text-anchor="middle" font-family="Montserrat,sans-serif" font-weight="800" font-size="${sz>60?21:24}" fill="#1A2340">${done==null?'–':P(done,0)}</text></svg>`;};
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
  <div class="bc2">${a.cat?`<span class="cc" style="--cc:${catCol(a.cat)}">${esc(a.cat)}</span>`:'<span class="cc" style="--cc:#6B7894">All categories</span>'}<span class="grip" aria-hidden="true">⋮⋮</span></div></div>`;};
const WHYC={red:COL.red,amber:COL.amber,blue:COL.blue,purple:COL.purple,grey:'#8A95B0',green:COL.green};
function modalHtml(a,tk,bs){
  const st=statOf(a,tk,bs),note=NOTES()[a.id]||'',hot=(a.type==='fix'||a.type==='slip')&&a.amt.startsWith('−');
  const tab=t=>t&&t.rows&&t.rows.length?`<div class="mrank"><h5>${esc(t.h)}</h5>${t.rows.map(([k,v],i)=>`<div><em>${i+1}</em><span>${esc(k)}</span><b class="dn">${esc(v)}</b></div>`).join('')}</div>`:'';
  const pair=(a.tab&&a.tab.rows&&a.tab.rows.length&&a.tab2&&a.tab2.rows&&a.tab2.rows.length)?`<div class="mpair">${tab(a.tab)}${tab(a.tab2)}</div>`:tab(a.tab)+tab(a.tab2);
  const who=['fix','slip','down','ord'].includes(a.type);
  const facts=a.facts?`<dl class="facts">${a.facts.map(([k,v],i)=>`<div class="${i<2&&who?'who':''}"><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl>`:'';
  const lines=a.lines?`<h5>${a.lines.title||(a.type==='fix'?'Flagged lines on this order':'Lines sold below cost')}</h5><table class="ltab"><thead><tr>${a.lines.head.map((h,i)=>`<th class="${i?'r':''}">${h}</th>`).join('')}</tr></thead><tbody>${a.lines.rows.map(r=>`<tr>${r.map((c,i)=>`<td class="${i?'r':''}${i===r.length-1&&a.lines.head[i]==='Lost'?' dn':''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`:'';
  const w=a.why,pill=([c,t])=>`<span class="pill ${c}">${esc(t)}</span>`;
  const why=!w?'':w.pills&&w.pills.length?`<h5>${esc(w.h)}</h5><div class="wpills">${w.pills.map(pill).join('')}</div>`:w.rows&&w.rows.length?`<h5>${esc(w.h)}</h5>${w.summary?`<p class="wsum">${esc(w.summary)}</p>`:''}<div class="irows">${w.rows.map(r=>`<div><span class="il">${esc(r.l)}</span><span class="iv">${esc(r.v)}</span>${r.p?`<span class="pill ${r.p[0]}">${esc(r.p[1])}</span>`:'<span></span>'}</div>`).join('')}</div>`:'';
  const act=a.ext?`<a class="lnk big" href="${a.ext.href}" target="_blank" rel="noopener">${esc(a.ext.label)} ↗</a><small class="mhint">Opens in Acumatica in a new tab.</small>`:`<button type="button" class="lnk big ghostl" ${a.att}>${({'See why':'Open the full product page','Rep briefs':'Open rep briefs','See the store':'Open the store page','See stock':'Open in Stock','See returns':'Open returns','Look back':'Open in Slipped through'})[a.btn]||a.btn} <span aria-hidden="true">→</span></button><small class="mhint">Opens the full page. This window closes.</small>`;
  return`<div class="mback"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(strip(a.t))}" style="--ftc:${a.mcol||TYPE_COL[a.type]}">
   <div class="mhd"><span class="ti">${ico(TYPE_ICO[a.type])}</span><div class="mht"><div class="mtags"><span class="ty">${TYPE_ONE[a.type]}</span>${a.cat?`<span class="cc" style="--cc:${catCol(a.cat)}">${esc(a.cat)}</span>`:''}</div><h3>${a.t}</h3></div><div class="mam"><small>${a.type==='fix'||a.type==='slip'?'At stake':a.type==='ord'?'Order value':'Value'}</small><b class="${hot?'dn':''}">${a.amt}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd"><div class="mcol"><h5>The details</h5>${facts}${lines}${why}${pair}${a.facts?'':`<p class="mtxt">${a.w}</p>`}</div>
    <div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${a.todo||'Have a look and decide the next step.'}</p>
     <h5>Your notes</h5><textarea class="mnote" data-note="${esc(a.id)}" placeholder="Add a note, for example who you spoke to and what was agreed">${esc(note)}</textarea>${act}</div></div>
   ${a.noStat?'':`<div class="mft"><span class="mf">Status</span><div class="mseg">${COLS.map(([k,l,c])=>`<button type="button" data-mstat="${k}" aria-pressed="${st===k}" style="--sc:${c}"><i></i>${l}</button>`).join('')}</div></div>`}</div></div>`;}
function catGlance(items,tk){
  const mn=MONTHS[D.curM-1],cs=D.cats.filter(inScope),bs=BSTAT();
  if(UI.bcat===undefined||(UI.bcat!=='All'&&!cs.includes(UI.bcat)))UI.bcat='All';if(UI.btype===undefined)UI.btype='all';
  const cols=cs.length<=1?1:cs.length===2?2:cs.length===4?2:3;
  const inView=items.filter(a=>!a.cat||cs.includes(a.cat));inView.forEach(a=>a.id=a.type+'|'+a.t);
  const open=a=>statOf(a,tk,bs)!=='done';
  const cards=cs.map(c=>{const k=catStats(c),mine=inView.filter(a=>a.cat===c),left=mine.filter(open).length,sel=UI.bcat===c,col=pcol(k.pc);
    return`<button type="button" class="ccard ${sel?'sel':''}" style="--cc:${catCol(c)}" data-bcat="${esc(c)}" aria-pressed="${sel}">
     <span class="cch"><span class="av2">${esc(c.slice(0,2))}</span><span class="nm"><b>${esc(c)}</b><small>${esc(cmOf(c))}</small></span><span class="rv ${left?'':'ok'}">${left?left+' to review':'All clear'}</span></span>
     <span class="ccb">${ring(k.done,k.el,col,104)}<span class="ccs"><span><small>${mn} target</small><b class="tg">${k.p.bud?J(k.p.bud):'–'}</b></span><span><small>So far</small><b>${J(k.p.mtd)}</b></span><span><small>On pace for</small><b style="color:${col}">${k.pv==null?'–':J(k.pv)}</b></span></span></span>
     <span class="ccf"><span>Year <b>${J(k.y.rev)}</b> <em class="${cl(k.y.yoy)}">${k.y.yoy==null?'New':SP(k.y.yoy)}</em></span><span>GP <b>${P(k.y.gpp)}</b></span></span></button>`;}).join('');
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
  const board=COLS.map(([k,l,c])=>{const list=shown.filter(a=>statOf(a,tk,bs)===k);return`<section class="bcol ${k}" style="--sc:${c}" data-col="${k}"><header><i></i><b>${l}</b><span>${list.length}</span></header><div class="bbody">${list.map(a=>bcard(a,k)).join('')||`<div class="bempty">${k==='todo'?'Nothing waiting. Nice.':k==='prog'?'Drag a card here when you start on it':'Drag a card here when it is done'}</div>`}</div></section>`;}).join('');
  const m=UI.modal&&inView.find(a=>a.id===UI.modal);
  return`<div class="hcard cats flat"><header><div class="ht">${hic(COL.blue,'stock')}<div><h2>Categories</h2><p>${mn} progress against target. Tap a category to show only its items on the board below.</p></div></div>
   <div class="hact"><span class="plab">Pace based on</span>${segi('ui.proj.method',[['pace','Month to date'],['seas','Last year']],UI.proj.method)}</div></header>
   <div class="cgal c${cols}" style="--cols:${cols}">${cards}</div></div>
  <div class="hcard board"><header><div class="ht">${hic(COL.red,'orders')}<div><h2>Review board</h2><p>Drag a card across as you work on it, or open it to see everything you need. Done items clear tomorrow.</p></div></div></header>${fbar}<div class="bgrid">${board}</div></div>${m?modalHtml(m,tk,bs):''}`;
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
