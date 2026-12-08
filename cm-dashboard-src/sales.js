/* ===== SALES: areas & reps, stores, products, not yet bought, rep briefs ===== */
const strip=h=>String(h).replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const chg=v=>`<b class="${cl(v)}">${SJ(v)}</b>`;
const pcTxt=(pc,stopped)=>stopped?'<span class="pill red">Stopped</span>':pc==null?'<span class="mut">–</span>':`<span class="${cl(pc)}">${SP(pc)}</span>`;
const sHead=(h,lead)=>`<h2>${h}</h2><p class="lead">${lead}</p>`;
const dexpBtn=(k,label,open)=>`<button type="button" class="linkish rx" data-dexp="${esc(k)}" aria-expanded="${!!open}"><i class="car">▸</i><b>${esc(label)}</b></button>`;

/* ---------- AREAS & REPS ---------- */
function dimRows(dim,per,cats){
  const keys=new Set();D.dim.forEach(r=>{if(r.dim===dim&&cats.includes(r.c))keys.add(r.k);});
  const reach=new Map();
  if(D.hasCat)D.cr.filter(r=>cats.includes(r.c)).forEach(r=>{const k=String(dim==='rep'?r.rep:r.area||'').toLowerCase();if(!k)return;const x=reach.get(k)||reach.set(k,{a:0,b:0}).get(k);x.b+=N(r.budgeted_custs);x.a+=N(r.active_custs);});
  return[...keys].map(k=>{const cs=cats.map(c=>{const a=dimSum(dim,c,k,per.cur),b=dimSum(dim,c,k,per.prev);return{c,a:a.rev,b:b.rev,d:a.rev-b.rev};}),a=cs.reduce((x,y)=>x+y.a,0),b=cs.reduce((x,y)=>x+y.b,0);
    const rk=String(k).toLowerCase(),rc=reach.get(rk)||reach.get(String(normRep(k)).toLowerCase())||null;
    return{k,cs,a,b,d:a-b,pc:b>=50000?a/b-1:null,reach:rc&&rc.b>0?rc:null};}).filter(r=>r.a||r.b);
}
function vMap(){
  const u=UI.decl,per=periodYms(u.per),cats=scopeCats(),dim=u.dim==='rep'?'rep':'area',noun=dim==='rep'?'rep':'area',up=u.show==='up';
  const rows=dimRows(dim,per,cats),list=rows.filter(r=>u.show==='both'?r.d!==0:up?r.d>0:r.d<0).sort((a,b)=>up?b.d-a.d:a.d-b.d);
  const tot=list.reduce((a,r)=>a+r.d,0);let worst=null;
  list.forEach(r=>r.cs.forEach(c=>{if(!worst||(up?c.d>worst.c.d:c.d<worst.c.d))worst={k:r.k,c};}));
  const max=UI.all.areas?9999:12,open=u.open||(u.open={});
  const head=`<tr><th>${dim==='rep'?'Rep':'Area'}</th><th class="n">This year</th><th class="n">Last year</th><th class="n">Change</th><th class="n">%</th><th>${up?'Growing most in':'Down most in'}</th>${D.hasCat?'<th class="ctr" title="Budgeted customers who have bought this month">Customers bought</th>':''}</tr>`;
  const body=list.slice(0,max).map(r=>{const o=!!open[r.k],bc=r.cs.filter(c=>up?c.d>0:c.d<0).sort((a,b)=>up?b.d-a.d:a.d-b.d)[0],rc=r.reach,rp=rc?rc.a/rc.b:null;
    const main=`<tr><td>${dexpBtn(r.k,tc(r.k),o)}</td><td class="n">${J(r.a)}</td><td class="n">${J(r.b)}</td><td class="n">${chg(r.d)}</td><td class="n">${pcTxt(r.pc)}</td><td>${bc?`<span class="catx">${esc(bc.c)}</span> <span class="${cl(bc.d)}">${SJ(bc.d)}</span>`:'<span class="mut">–</span>'}</td>${D.hasCat?`<td class="ctr">${rc?`${rc.a} of ${rc.b} <span class="pill ${rp>=.7?'green':rp>=.5?'amber':'red'}">${P(rp,0)}</span>`:'<span class="mut">–</span>'}</td>`:''}</tr>`;
    const sub=o?`<tr class="subr"><td colspan="${D.hasCat?7:6}"><table class="mini2"><thead><tr><th>Category</th><th class="n">This year</th><th class="n">Last year</th><th class="n">Change</th><th class="n">%</th></tr></thead><tbody>${r.cs.filter(c=>c.a||c.b).sort((a,b)=>a.d-b.d).map(c=>`<tr><td>${esc(c.c)}</td><td class="n">${J(c.a)}</td><td class="n">${J(c.b)}</td><td class="n">${chg(c.d)}</td><td class="n">${pcTxt(c.b>=50000?c.a/c.b-1:null)}</td></tr>`).join('')}</tbody></table></td></tr>`:'';
    return main+sub;}).join('');
  return`${info('decl',`Which ${noun}s are selling less than the same time last year. ${esc(scopeName())}.`,`Compared with the same finished months last year: <b>${esc(per.label)}</b>. Customers bought is the number of budgeted customers who have ordered this month.`)}
  ${sHead('Areas & reps',`Where sales are up or down on last year. Tap a ${noun} to see which categories are behind it.`)}
  <div class="ctl">${segi('ui.decl.dim',[['area','By area'],['rep','By rep']],dim)}${segi('ui.decl.show',[['down','Down'],['up','Up'],['both','Both']],u.show)}${sel('ui.decl.per',Object.entries(PERS),u.per,'Compare')}</div>
  ${list.length?`<p class="sum"><b>${list.length}</b> of ${rows.length} ${noun}s are ${up?'up':'down'} on last year, <b class="${cl(tot)}">${SJ(tot)}</b> in total.${worst?` Biggest: <b>${esc(tc(worst.k))}</b> in <b>${esc(worst.c.c)}</b> <span class="${cl(worst.c.d)}">${SJ(worst.c.d)}</span>.`:''}</p>
  <div class="otbl"><div class="tbl"><table class="calm"><thead>${head}</thead><tbody>${body}</tbody></table>${list.length>12?`<div class="tfoot"><button type="button" class="btn sm" data-all="areas">${UI.all.areas?'Show fewer':`Show all ${list.length}`}</button></div>`:''}</div></div>`:`<div class="empty">Nothing to show for this view.</div>`}`;
}

/* ---------- KEY & CHAIN STORES ---------- */
function vStores(){
  const u=UI.decl,cats=scopeCats(),fields={ytd:['ytd','lytd'],d90:['d90','ly90'],d30:['d30','ly30']}[u.bucket]||['ytd','lytd'],up=u.show==='up';
  let rows=D.cust.filter(r=>cats.includes(r.c)).map(r=>({...r,a:N(r[fields[0]]),b:N(r[fields[1]])}));
  if(u.seg==='kc')rows=rows.filter(r=>r.seg==='Key'||r.seg==='Chain');else if(u.seg!=='all')rows=rows.filter(r=>r.seg===u.seg);
  if(u.area!=='All')rows=rows.filter(r=>r.area===u.area);if(u.rep!=='All')rows=rows.filter(r=>r.rep===u.rep);
  rows=rows.filter(r=>qmatch(u.q,r.cn,r.cid,r.c,r.rep,r.area)).map(r=>({...r,d:r.a-r.b,pc:r.b>0?r.a/r.b-1:null,stopped:r.a<=0&&r.b>0,days:r.last_sale?daysBetween(String(r.last_sale).slice(0,10),D.max):null}));
  const stoppedN=rows.filter(r=>r.stopped).length,list=rows.filter(r=>u.status==='stopped'?r.stopped:up?r.d>0:r.d<0),dsum=list.reduce((a,r)=>a+r.d,0);
  const areas=['All',...new Set(D.cust.map(r=>r.area).filter(Boolean))].sort(),reps=['All',...new Set(D.cust.map(r=>r.rep).filter(Boolean))].sort();
  const win={ytd:'this year to date',d90:'the last 90 days',d30:'the last 30 days'}[u.bucket]||'this year to date';
  const more=u.area!=='All'||u.rep!=='All';
  return`${info('stores',`Key and Chain stores buying less than last year. ${esc(scopeName())}.`,`Each row is one store in one category, compared with the same period last year. Tap a row for possible reasons.`)}
  ${sHead('Key & Chain stores',`Stores buying ${up?'more':'less'} than last year, biggest first. Tap a store to see possible reasons.`)}
  <div class="ctl">${search('decl_q',u.q,'Search customer')}${sel('ui.decl.seg',[['kc','Key + Chain'],['Key','Key only'],['Chain','Chain only'],['all','All customers']],u.seg,'Who')}${sel('ui.decl.bucket',[['ytd','Year to date'],['d90','Last 90 days'],['d30','Last 30 days']],u.bucket,'Period')}${segi('ui.decl.show',[['down','Down'],['up','Up']],u.show)}</div>
  <details class="fold" ${more?'open':''}><summary>More filters</summary><div class="ctl" style="margin:6px 0 0">${sel('ui.decl.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area,'Area')}${sel('ui.decl.rep',reps.map(a=>[a,a==='All'?'All reps':a]),u.rep,'Rep')}</div></details>
  <p class="sum"><b>${list.length}</b> store lines ${up?'up':'down'} in ${win}, <b class="${cl(dsum)}">${SJ(dsum)}</b> in total. ${stoppedN?`<button type="button" class="chip" data-set="ui.decl.status" data-val="${u.status==='stopped'?'all':'stopped'}" aria-pressed="${u.status==='stopped'}">${stoppedN} stopped buying</button>`:''}</p>
  <div class="otbl">${tbl('decC',[{h:'Customer',v:r=>r.cn,f:r=>`<b>${esc(tc(r.cn))}</b> ${segPill(r.seg)}<small>${esc(r.rep||'')}${r.area?' · '+esc(r.area):''}</small>`},{h:'Category',v:r=>r.c,f:r=>`<span class="catx">${esc(r.c)}</span>`},
   {h:'This year',n:1,v:r=>r.a,f:r=>J(r.a)},{h:'Last year',n:1,v:r=>r.b,f:r=>J(r.b)},{h:'Change',n:1,v:r=>r.d,f:r=>chg(r.d)},{h:'%',n:1,v:r=>r.pc,f:r=>pcTxt(r.pc,r.stopped)},
   {h:'Last bought',c:1,v:r=>r.days,f:r=>r.days==null?'–':`${fmtD(String(r.last_sale).slice(0,10))}<small>${r.days}d ago</small>`}],list,{si:4,sd:up?-1:1,max:25,row:r=>`class="clk" data-open="st|${esc(r.cid)}|${esc(r.c)}" tabindex="0"`,empty:'No stores match.'})}</div>${extraModal()}`;
}

/* ---------- PRODUCTS ---------- */
function vProd(){
  const u=UI.prod,cs=new Set(scopeCats()),lm=D.lastYm,up=u.show==='up';
  let rows=D.sku.filter(s=>cs.has(s.c)).map(s=>{const i=stockInfo(s),ly=N(s.ly_rev),ytd=N(s.ytd_rev),m1=skuMon(s,lm),m0=[1,2,3].map(k=>skuMon(s,ymAdd(lm,-k)));
    const prior=m0.reduce((a,r)=>a+N(r&&r.rev),0)/3,last=N(m1&&m1.rev);
    return{s,i,ly,ytd,d:ytd-ly,pc:ly>0?ytd/ly-1:null,last,prior,mom:prior>0?last/prior-1:null,dm:last-prior};});
  rows=rows.filter(r=>qmatch(u.q,r.s.sku,r.s.d,r.s.c));
  const list=u.mode==='ytd'?rows.filter(r=>up?r.d>0&&r.ly>=S.t.declMin*.4:r.ly>=S.t.declMin&&r.d<0&&-r.d/r.ly>=S.t.decl):rows.filter(r=>r.prior>=S.t.declMin/12&&(up?r.dm>0:r.dm<0&&r.mom<=-S.t.decl));
  const tot=list.reduce((a,r)=>a+(u.mode==='ytd'?r.d:r.dm),0),ytdM=u.mode==='ytd';
  return`${info('prd',`Products selling much less than before, and the likeliest reasons. ${esc(scopeName())}.`,`Compares each product's sales with last year (to today) or the last finished month with the 3 months before it. The reasons read the data for the likeliest causes: stock-outs, fewer buyers, lower volume, price and returns.`)}
  ${sHead('Products',`Products ${up?'selling more':'selling less'} than before. Tap a product for the full picture.`)}
  <div class="ctl">${search('prod_q',u.q,'Search product or code')}${sel('ui.prod.mode',[['ytd','This year vs last year'],['mom','Last month vs prior 3 months']],u.mode,'Compare')}${segi('ui.prod.show',[['down','Down'],['up','Up']],u.show)}</div>
  <details class="fold"><summary>Thresholds</summary><div class="ctl" style="margin:6px 0 0">${sel('s.t.decl',[[.05,'5%'],[.10,'10%'],[.20,'20%'],[.30,'30%']],S.t.decl,'Down at least',true)}${sel('s.t.declMin',[[250000,'J$250K'],[500000,'J$500K'],[1000000,'J$1M'],[2500000,'J$2.5M']],S.t.declMin,'On products selling',true)}</div></details>
  <p class="sum"><b>${list.length}</b> product${list.length===1?'':'s'} ${up?'up':'down'}, <b class="${cl(tot)}">${SJ(tot)}</b> in total ${ytdM?'on last year to date':'against the prior 3 months'}.</p>
  <div class="otbl">${tbl('prd',[{h:'Product',v:r=>r.s.d,f:r=>`<b>${esc(shortName(r.s.d))}</b><small>${esc(r.s.sku)} · ${esc(r.s.c)}</small>`},
   ...(ytdM?[{h:'This year',n:1,v:r=>r.ytd,f:r=>J(r.ytd)},{h:'Last year',n:1,v:r=>r.ly,f:r=>J(r.ly)},{h:'Change',n:1,v:r=>r.d,f:r=>chg(r.d)},{h:'%',n:1,v:r=>r.pc,f:r=>r.pc==null?'New':pcTxt(r.pc)}]
    :[{h:ymLab(lm),n:1,v:r=>r.last,f:r=>J(r.last)},{h:'Prior 3-mo avg',n:1,v:r=>r.prior,f:r=>J(r.prior)},{h:'Change',n:1,v:r=>r.dm,f:r=>chg(r.dm)},{h:'%',n:1,v:r=>r.mom,f:r=>pcTxt(r.mom)}]),
   {h:up?'':'Main reasons',v:r=>0,f:r=>up?'':`<div class="why">${whyChips(r.s,r.i).filter(w=>!/^Biggest drop/.test(w[1])).slice(0,2).map(([c,t])=>`<span class="pill ${c}">${esc(t)}</span>`).join('')}</div>`}],list,
   {si:ytdM?3:2,sd:up?-1:1,max:20,row:r=>`class="clk" data-open="pd|${esc(r.s.sku)}" tabindex="0"`,empty:'No products meet the test for this scope. Lower the thresholds above to see more.'})}</div>${extraModal()}`;
}

/* ---------- NOT YET BOUGHT (was Penetration) ---------- */
function vPen(){
  if(!D.hasCat)return`${sHead('Not yet bought','')}<div class="empty">The customer caches could not be read right now. Try Refresh.</div>`;
  const u=UI.pen,cs=new Set(scopeCats()),areas=['All',...[...new Set(D.ny.filter(r=>cs.has(r.c)).map(r=>r.area).filter(Boolean))].sort()];
  const m=new Map();D.ny.filter(r=>cs.has(r.c)&&(u.area==='All'||r.area===u.area)).forEach(r=>{const s=D.skuBy.get(r.inventory_id),d=s?s.d:r.inventory_id;if(!qmatch(u.q,r.inventory_id,d,r.customer_name))return;
    const o=m.get(r.inventory_id)||m.set(r.inventory_id,{sku:r.inventory_id,d,c:r.c,n:0,pot:0,custs:[]}).get(r.inventory_id);o.n++;o.pot+=N(r.ytd_avg_rev);o.custs.push(r);});
  const prods=[...m.values()].sort((a,b)=>b.pot-a.pot),shown=UI.all.pen?prods:prods.slice(0,12);
  const rowsH=shown.map(p=>{const o=u.exp[p.sku];
    return`<tr><td>${dexpBtn('pen:'+p.sku,shortName(p.d),o)}<small class="ind">${esc(p.sku)}</small></td><td><span class="catx">${esc(p.c)}</span></td><td class="ctr">${p.n}</td><td class="n"><b>${J(p.pot)}</b></td></tr>`+
    (o?`<tr class="subr"><td colspan="4"><table class="mini2"><thead><tr><th>Customer</th><th>Area</th><th class="n">Usual a month</th><th class="ctr">Last bought</th></tr></thead><tbody>${p.custs.slice().sort((a,b)=>N(b.ytd_avg_rev)-N(a.ytd_avg_rev)).slice(0,10).map(r=>`<tr><td>${esc(tc(r.customer_name))}${r.tier?` <span class="mut">· ${esc(r.tier)}</span>`:''}</td><td>${esc(r.area||'–')}</td><td class="n">${J(N(r.ytd_avg_rev))}</td><td class="ctr">${r.last_purchase_date?fmtD(String(r.last_purchase_date).slice(0,10)):'–'}</td></tr>`).join('')}</tbody></table></td></tr>`:'');}).join('');
  return`${sHead('Not yet bought','Customers who normally buy a product but have not bought it yet this month. Each is a quick call. Tap a product to see who to ask.')}
  <div class="ctl">${search('pen_q',u.q,'Search product or customer')}${sel('ui.pen.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area,'Area')}</div>
  ${prods.length?`<div class="otbl"><div class="tbl"><table class="calm"><thead><tr><th>Product</th><th>Category</th><th class="ctr">Customers to ask</th><th class="n">Worth a month if they order</th></tr></thead><tbody>${rowsH}</tbody></table>${prods.length>12?`<div class="tfoot"><button type="button" class="btn sm" data-all="pen">${UI.all.pen?'Show fewer':`Show all ${prods.length}`}</button></div>`:''}</div></div>`:`<div class="empty">Nothing to show for this scope.</div>`}`;
}

/* ---------- REP BRIEFS ---------- */
function briefData(o){
  const f=repFacts(o),cs=new Set(scopeCats()),rep=o.rep,B={o,f};
  const calls=new Map();D.cc.filter(r=>r.rep===rep&&cs.has(r.c)&&N(r.budget_mtd)>0&&N(r.gap_mtd)<0).forEach(r=>{const x=calls.get(r.customer_name)||calls.set(r.customer_name,{n:tc(r.customer_name),gap:0,cats:[]}).get(r.customer_name);x.gap+=N(r.gap_mtd);x.cats.push(r.c);});
  B.calls=[...calls.values()].sort((a,b)=>a.gap-b.gap).slice(0,4);
  const dn=new Map();D.cust.filter(r=>r.rep===rep&&cs.has(r.c)&&(r.seg==='Key'||r.seg==='Chain')&&N(r.lytd)>0&&N(r.lytd)-N(r.ytd)>=100000).forEach(r=>{const x=dn.get(r.cid)||dn.set(r.cid,{n:tc(r.cn),gap:0,cats:[]}).get(r.cid);x.gap-=N(r.lytd)-N(r.ytd);x.cats.push(r.c);});
  B.stores=[...dn.values()].sort((a,b)=>a.gap-b.gap).slice(0,3);
  B.behind=[...o.cats.values()].filter(c=>c.bm>0&&c.act/c.bm<MTDBEHIND).sort((a,b)=>(a.act-a.bm)-(b.act-b.bm)).slice(0,4).map(c=>({n:c.c,gap:c.act-c.bm}));
  B.thin=f.pen.slice(0,2).map(r=>`${r.c} ${P(N(r.penetration_pct)/100,0)}`);
  return B;
}
const cap=(s,n)=>{s=String(s);return s.length>n?s.slice(0,n-1)+'…':s;};
function briefSvg(o){
  const B=briefData(o),W=640,FONT="'Helvetica Neue',Helvetica,Arial,sans-serif",pc=o.pct,col=pc==null?'#6B7894':pc>=.97?'#1A8F4C':pc>=MTDBEHIND?'#C47A1A':'#D63B3B';
  let y=0,out='';const T=(x,yy,txt,sz,fill,wt,anchor)=>`<text x="${x}" y="${yy}" font-size="${sz}" fill="${fill}" font-weight="${wt||400}" text-anchor="${anchor||'start'}" font-family="${FONT}">${esc(txt)}</text>`;
  out+=`<rect width="${W}" height="104" fill="#0D1B3E"/><rect y="100" width="${W}" height="4" fill="${col}"/>`+T(32,36,'DFL IMPORTERS · REP BRIEF',11,'#9FB3E8',700)+T(32,72,cap(o.rep,28),28,'#FFFFFF',800)+T(W-32,72,fmtD(D.max),13,'#B8C5EA',600,'end');
  y=104;
  const pw=Math.min(1,(o.act/(o.bm||1))),bx=32,bw=W-64;
  out+=`<rect y="${y}" width="${W}" height="150" fill="#F4F7FC"/>`+T(32,y+34,'MONTH TO DATE',11,'#6B7894',700)+T(32,y+80,J(o.act),38,'#1A2340',800)+T(32,y+104,`against ${J(o.bm)} budget so far`,13,'#6B7894',500)
   +`<rect x="${W-168}" y="${y+26}" width="136" height="34" rx="17" fill="${col}"/>`+T(W-100,y+49,pc==null?'No budget':P(pc,0)+' of budget',14,'#FFFFFF',700,'middle')
   +`<rect x="${bx}" y="${y+118}" width="${bw}" height="10" rx="5" fill="#DDE5F4"/><rect x="${bx}" y="${y+118}" width="${Math.max(10,bw*pw)}" height="10" rx="5" fill="${col}"/>`
   +T(W-32,y+84,`GP ${P(o.gpp)}`,14,'#1A2340',700,'end')+(o.bc?T(W-32,y+104,`${o.ac} of ${o.bc} customers bought`,12,'#6B7894',500,'end'):'');
  y+=150;
  const sec=(title,rows,sub)=>{if(!rows.length)return'';let s=T(32,y+36,title,11,'#6B7894',700)+`<rect x="32" y="${y+46}" width="${W-64}" height="1" fill="#E3E9F4"/>`;y+=56;
    rows.forEach(r=>{s+=T(32,y+22,cap(r.n,34),15,'#1A2340',700)+T(W-32,y+22,SJ(r.gap),15,'#D63B3B',800,'end');
      if(sub&&r.cats)s+=T(32,y+40,cap([...new Set(r.cats)].join(', '),52),11,'#6B7894',500);y+=(sub&&r.cats)?50:36;});return s+(y+=8,'');};
  out+=sec('BEHIND THIS MONTH',B.behind)+sec('CALL THESE CUSTOMERS',B.calls,1)+sec('KEY AND CHAIN STORES DOWN ON LAST YEAR',B.stores,1);
  if(B.f.ordN){out+=T(32,y+34,'ORDERS TO CHECK BEFORE THEY SHIP',11,'#6B7894',700)+`<rect x="32" y="${y+44}" width="${W-64}" height="1" fill="#E3E9F4"/>`+T(32,y+74,`${B.f.ordN} open order${B.f.ordN===1?'':'s'} flagged${B.f.below?` · ${B.f.below} line${B.f.below===1?'':'s'} below cost (${J(B.f.loss)})`:''}`,15,'#1A2340',700);y+=96;}
  if(B.thin.length){out+=T(32,y+34,'THIN REACH',11,'#6B7894',700)+`<rect x="32" y="${y+44}" width="${W-64}" height="1" fill="#E3E9F4"/>`+T(32,y+74,B.thin.join('  ·  ')+' of budgeted customers',15,'#1A2340',700);y+=96;}
  if(!B.behind.length&&!B.calls.length&&!B.stores.length&&!B.f.ordN){out+=T(32,y+50,'Nothing flagged. Keep it up.',16,'#1A8F4C',700);y+=80;}
  out+=`<rect y="${y+8}" width="${W}" height="44" fill="#F4F7FC"/>`+T(32,y+35,`Budget pace for the working days so far · ${scopeName()}`,11,'#6B7894',500);y+=52;
  return{svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}"><rect width="${W}" height="${y}" fill="#FFFFFF"/>${out}</svg>`,w:W,h:y};
}
function repText(o){
  const B=briefData(o),L=[`*${o.rep}* · Brief · ${fmtD(D.max)}`,`Month to date: ${J(o.act)} of ${J(o.bm)} budget so far${o.pct==null?'':` (${P(o.pct,0)})`}`,`GP ${P(o.gpp)}${o.bc?` · ${o.ac} of ${o.bc} customers bought`:''}`];
  const sec=(t,rows,sub)=>{if(rows.length){L.push('',`*${t}*`);rows.forEach(r=>L.push(`• ${r.n}${sub&&r.cats?' ('+[...new Set(r.cats)].join(', ')+')':''}  ${SJ(r.gap)}`));}};
  sec('Behind this month',B.behind);sec('Call these customers',B.calls,1);sec('Key and Chain stores down on last year',B.stores,1);
  if(B.f.ordN)L.push('',`*Orders to check:* ${B.f.ordN} open order${B.f.ordN===1?'':'s'} flagged${B.f.below?`, ${B.f.below} line${B.f.below===1?'':'s'} below cost (${J(B.f.loss)})`:''}`);
  if(B.thin.length)L.push('',`*Thin reach:* ${B.thin.join(', ')} of budgeted customers`);
  return L.join('\n');
}
async function repPng(rep){
  const o=repAgg().find(x=>x.rep===rep);if(!o)return;const{svg,w,h}=briefSvg(o);
  const img=new Image();await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});
  const cv=document.createElement('canvas'),k=2;cv.width=w*k;cv.height=h*k;const x=cv.getContext('2d');x.scale(k,k);x.drawImage(img,0,0,w,h);
  const blob=await new Promise(r=>cv.toBlob(r,'image/png')),fn=`${rep.replace(/\s+/g,'-')}-brief-${D.max}.png`;
  try{const f=new File([blob],fn,{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:`${rep} brief`});return;}}catch(e){if(e&&e.name==='AbortError')return;}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast&&toast('Picture saved. Attach it in WhatsApp.');
}
function vReps(){
  if(!D.hasCat)return`${sHead('Rep briefs','')}<div class="empty">The budget-pace caches could not be read right now, so rep briefs are not available. Try Refresh.</div>`;
  const u=UI.reps,all=repAgg().filter(o=>qmatch(u.q,o.rep,o.areaT)).sort((a,b)=>a.gap-b.gap),behind=all.filter(o=>o.pct!=null&&o.pct<MTDBEHIND),list=u.show==='behind'?behind:all;
  const early=N(D.meta.wd_elapsed)/N(D.meta.wd_total)<.3;
  return`${sHead('Rep briefs',`One card per rep for ${esc(scopeName())}: where they are behind and who to call. Open a rep to see the card, then send it as a picture on WhatsApp.`)}
  ${early?`<p class="sum"><b>Early in the month.</b> Budget so far is a small number, so one order moves a rep a long way either way.</p>`:''}
  <div class="ctl"><div class="chips">${chip('ui.reps.show','behind','Behind pace',behind.length,u.show)}${chip('ui.reps.show','all','All reps',all.length,u.show)}</div>${search('reps_q',u.q,'Search rep or area')}</div>
  ${list.length?`<div class="otbl"><div class="tbl rlist">${list.map(o=>{const open=u.exp[o.rep],col=o.pct==null?'grey':o.pct>=.97?'green':o.pct>=MTDBEHIND?'amber':'red';
    return`<div class="rrow"><div class="rr1">${dexpBtn('rep:'+o.rep,o.rep,open)}<span class="mut rar">${esc(o.areaT)}</span><span class="pill ${col}">${o.pct==null?'No budget':P(o.pct,0)+' of budget'}</span><b class="${cl(o.gap)} rgap">${SJ(o.gap)}</b></div>
     ${open?`<div class="rcard"><div class="rsvg">${briefSvg(o).svg}</div><div class="ract"><button type="button" class="btn" data-reppng="${esc(o.rep)}">Send as picture</button><button type="button" class="btn sm" data-copyrep="${esc(o.rep)}">Copy as text</button><small class="mut">The picture opens your share menu on a phone, or saves to your computer.</small></div></div>`:''}</div>`;}).join('')}</div></div>`:`<div class="empty">${u.show==='behind'?'No rep is behind pace right now.':'No reps match.'}</div>`}`;
}
