/* ===== STOCK ===== */
function vStock(){
  const u=UI.stock,X=computeExc();let list=(u.view==='out'?X.out:u.view==='low'?X.lowStock:X.out.concat(X.lowStock)).filter(x=>qmatch(u.q,x.s.sku,x.s.d,x.s.c));
  const wk=x=>x.i.wk*(x.i.price||N(x.s.list_price)||0);
  return`<h2>Stock: out of stock and running low</h2><p class="lead">Products that are selling but have no stock, or less than ${S.t.cover} weeks of cover at the pace of the last 13 weeks. Use it to decide what to order and when it has to land. ${esc(scopeName())}.</p>
  <div class="ctl">${sel('s.t.cover',[[2,'2 weeks'],[3,'3 weeks'],[4,'4 weeks'],[6,'6 weeks'],[8,'8 weeks']],S.t.cover,'Low means under',true)}${search('stock_q',u.q,'Search product or code')}</div>
  <div class="chips" style="margin-bottom:10px">${chip('ui.stock.view','out','Out of stock',X.out.length,u.view)}${chip('ui.stock.view','low','Running low',X.lowStock.length,u.view)}${chip('ui.stock.view','both','Both',X.out.length+X.lowStock.length,u.view)}</div>
  <div class="tiles">${tile('Out of stock',X.out.length,`${X.out.filter(x=>N(x.s.bo_qty)>0).length} with back orders waiting`,X.out.length?'dn':'')}${tile('Running low',X.lowStock.length,`under ${S.t.cover} weeks cover`)}${tile('Sales at risk / week',J(X.out.concat(X.lowStock).reduce((a,x)=>a+wk(x),0)),'what these sell in a typical week')}</div>
  ${tbl('stk',[{h:'Product',v:x=>x.s.d,f:x=>`${esc(x.s.d)}<small>${esc(x.s.sku)} · ${esc(x.s.c)}</small>`},{h:'Status',v:x=>x.i.out?0:1,f:x=>x.i.out?'<span class="pill red">Out of stock</span>':'<span class="pill amber">Low</span>'},
   {h:'On hand',n:1,v:x=>N(x.s.oh),f:x=>q1(x.s.oh)},{h:'Selling / week',n:1,t:'Average over the last 13 weeks',v:x=>x.i.wk,f:x=>q1(x.i.wk)},{h:'Weeks of cover',n:1,v:x=>x.i.cover??-1,f:x=>x.i.cover==null?'–':`<b class="${x.i.cover<1?'dn':''}">${x.i.cover.toFixed(1)}</b>`},
   {h:'On open orders',n:1,v:x=>N(x.s.open_qty),f:x=>N(x.s.open_qty)?q1(x.s.open_qty):'–'},{h:'On back order',n:1,v:x=>N(x.s.bo_qty),f:x=>N(x.s.bo_qty)?`<b class="dn">${q1(x.s.bo_qty)}</b>`:'–'},
   {h:'Out of stock days',n:1,t:'Days at zero stock in the last 90 days we have a snapshot for',v:x=>N(x.s.oos_days),f:x=>N(x.s.snap_days)?`${N(x.s.oos_days)} of ${x.s.snap_days}`:'–'},{h:'Sales / week',n:1,v:wk,f:x=>J(wk(x))},{h:'Last sold',n:1,v:x=>x.i.days??9999,f:x=>x.s.last_sale?fmtD(String(x.s.last_sale).slice(0,10)):'–'}],list,{si:8,max:25,empty:'Nothing is out of stock or low for this scope.'})}
  <p class="note">On hand is the total across warehouses at the last stock sync. Incoming containers and purchase orders are not in the data yet, so check them before ordering. Products marked inactive in Acumatica are left out.</p>`;
}

/* ===== SLOW MOVERS ===== */
function vSlow(){
  const u=UI.slow,X=computeExc(),months=Math.round(S.t.slow/30);
  const views={stock:['Stock not moving',X.sk.filter(x=>x.i.slow)],dormant:['Dormant lines (no stock, no sales)',X.dormant],over:['Over-stocked (1 year+ of cover)',X.sk.filter(x=>x.i.over)]};
  const cur=views[u.view]||views.stock,list=cur[1].filter(x=>qmatch(u.q,x.s.sku,x.s.d,x.s.c));
  const act=x=>x.i.val>=2e6&&(x.s.status&&x.s.status!=='Active')?'Clear or write off':x.i.days==null||x.i.days>=365?'Delist or clear':x.i.val>=1e6?'Run a special':'Special or delist';
  return`<h2>Slow-moving products</h2><p class="lead">No sale for ${months} months or more while we still hold stock. Decide for each: run a special, take it out of the line-up, or clear it. ${esc(scopeName())}.</p>
  <div class="ctl">${sel('s.t.slow',[[90,'3 months'],[180,'6 months'],[270,'9 months'],[365,'12 months']],S.t.slow,'No sale for',true)}${search('slow_q',u.q,'Search product or code')}</div>
  <div class="chips" style="margin-bottom:10px">${Object.entries(views).map(([k,v])=>chip('ui.slow.view',k,v[0],v[1].length,u.view)).join('')}</div>
  <div class="tiles">${tile('Stock value tied up',J(X.slowVal),`${X.slow.length} products with no sale in ${months}+ months`,X.slowVal?'dn':'')}${tile('Dormant lines',X.dormant.length,'active in Acumatica, nothing sold, no stock')}${tile('Listed',list.length,'in this view')}</div>
  ${tbl('slw',[{h:'Product',v:x=>x.s.d,f:x=>`${esc(x.s.d)}<small>${esc(x.s.sku)} · ${esc(x.s.c)} · ${esc(x.s.status||'Active')}</small>`},{h:'On hand',n:1,v:x=>N(x.s.oh),f:x=>q1(x.s.oh)},{h:'Stock value',t:'On hand × average cost',n:1,v:x=>x.i.val,f:x=>J(x.i.val)},
   {h:'Last sold',n:1,v:x=>x.i.days??99999,f:x=>x.s.last_sale?`${fmtD(String(x.s.last_sale).slice(0,10))}<small>${x.i.days} days ago</small>`:'<span class="mut">Not since early 2023</span>'},
   {h:'Sales LY',n:1,v:x=>N(x.s.ly_rev),f:x=>J(N(x.s.ly_rev))},{h:'Sales YTD',n:1,v:x=>N(x.s.ytd_rev),f:x=>J(N(x.s.ytd_rev))},{h:'Cover',n:1,v:x=>x.i.cover??99999,f:x=>x.i.cover==null?'–':x.i.cover>260?'5 yrs+':`${Math.round(x.i.cover)} wks`},
   {h:'Suggested',v:x=>act(x),f:x=>`<span class="pill ${x.i.val>=1e6?'amber':'grey'}">${esc(act(x))}</span>`}],list,{si:2,max:25,empty:'No slow-moving products for this scope.'})}
  <p class="note">Last sold is the most recent invoice with a positive sale, across all years. Stock value uses average cost (or 70% of list price where cost is missing). <button type="button" class="btn sm" data-csv="slow">Download CSV</button></p>`;
}

/* ===== PRODUCTS (declines and why) ===== */
function skuMon(s,ym){return(D.skum.get(s.sku)||{})[ym];}
function whyChips(s,i){
  const w=[],ly=N(s.ly_rev),ytd=N(s.ytd_rev),qv=N(s.ly_qty)?N(s.ytd_qty)/N(s.ly_qty)-1:null,pa=div(ytd,N(s.ytd_qty)),pb=div(ly,N(s.ly_qty)),pc=pa&&pb?pa/pb-1:null;
  if(N(s.snap_days)&&N(s.oos_days)>=7)w.push(['red',`Out of stock ${s.oos_days} of last ${s.snap_days} days`]);
  if(N(s.buyers_ly)&&N(s.buyers_ytd)/N(s.buyers_ly)<.85)w.push(['amber',`Buyers ${s.buyers_ly} → ${s.buyers_ytd}`]);
  if(s.losers&&s.losers[0])w.push(['grey',`Biggest drop: ${tc(s.losers[0][0])} ${SJ(N(s.losers[0][1]))}`]);
  if(qv!=null&&qv<-.05)w.push(['amber',`Volume ${SP(qv)}`]);
  if(pc!=null&&Math.abs(pc)>=.04)w.push([pc>0?'blue':'amber',`Price per unit ${SP(pc)}`]);
  if(N(s.ytd_rev)>0&&-N(s.ret_ytd)/(N(s.ytd_rev)-N(s.ret_ytd))>.05)w.push(['purple',`Returns ${P(-N(s.ret_ytd)/(N(s.ytd_rev)-N(s.ret_ytd)),0)} of sales`]);
  if(i.days!=null&&i.days>=60)w.push(['red',`Not sold for ${i.days} days`]);
  if(s.status&&s.status!=='Active')w.push(['grey','Marked '+s.status.toLowerCase()]);
  if(!w.length)w.push(['grey','Broad-based: no single cause in the data']);
  return w;
}
function vProd(){
  const u=UI.prod,cs=new Set(scopeCats()),lm=D.lastYm;
  let rows=D.sku.filter(s=>cs.has(s.c)).map(s=>{const i=stockInfo(s),ly=N(s.ly_rev),ytd=N(s.ytd_rev),m1=skuMon(s,lm),m0=[1,2,3].map(k=>skuMon(s,ymAdd(lm,-k))),mLy=skuMon(s,ymAdd(lm,-12));
    const prior=m0.reduce((a,r)=>a+N(r&&r.rev),0)/3,last=N(m1&&m1.rev),lyM=N(mLy&&mLy.rev);
    return{s,i,ly,ytd,d:ytd-ly,pc:ly>0?ytd/ly-1:null,last,prior,lyM,mom:prior>0?last/prior-1:null,moy:lyM>0?last/lyM-1:null,dm:last-prior,gpa:div(N(s.ytd_gp),ytd),gpb:div(N(s.ly_gp),ly)};});
  rows=rows.filter(r=>qmatch(u.q,r.s.sku,r.s.d,r.s.c));
  const list=u.mode==='ytd'?rows.filter(r=>u.show==='up'?r.d>0&&r.ly>=S.t.declMin*.4:r.ly>=S.t.declMin&&r.d<0&&-r.d/r.ly>=S.t.decl):rows.filter(r=>r.prior>=S.t.declMin/12&&(u.show==='up'?r.dm>0:r.dm<0&&r.mom<=-S.t.decl));
  const tot=list.reduce((a,r)=>a+(u.mode==='ytd'?r.d:r.dm),0);
  return`<h2>Products: major decline and why</h2><p class="lead">Compares each product's sales with last year (to today) or the last finished month with the 3 months before it. The "why" column reads the data for the likeliest causes. ${esc(scopeName())}.</p>
  <div class="ctl">${sel('ui.prod.mode',[['ytd','Year to date vs last year'],['mom','Last finished month vs prior 3 months']],u.mode,'Compare')}${sel('ui.prod.show',[['down','Declines'],['up','Growth']],u.show,'Show')}${sel('s.t.decl',[[.05,'5%'],[.10,'10%'],[.20,'20%'],[.30,'30%']],S.t.decl,'Down at least',true)}${sel('s.t.declMin',[[250000,'J$250K'],[500000,'J$500K'],[1000000,'J$1M'],[2500000,'J$2.5M']],S.t.declMin,'On products selling',true)}${search('prod_q',u.q,'Search product or code')}</div>
  <div class="tiles">${tile('Products listed',list.length,u.mode==='ytd'?`of ${rows.filter(r=>r.ly>0).length} that sold last year`:'finished month vs prior 3-month average')}${tile('Total change',SJ(tot),u.mode==='ytd'?'year to date':ymLabL(lm)+' vs prior 3 months',cl(tot))}</div>
  ${tbl('prd',[{h:'Product',v:r=>r.s.d,f:r=>`${esc(r.s.d)}<small>${esc(r.s.sku)} · ${esc(r.s.c)}</small>`},
   ...(u.mode==='ytd'?[{h:'Last year',n:1,v:r=>r.ly,f:r=>J(r.ly)},{h:'This year',n:1,v:r=>r.ytd,f:r=>J(r.ytd)},{h:'Change',n:1,v:r=>r.d,f:r=>`<b class="${cl(r.d)}">${SJ(r.d)}</b>`},{h:'%',n:1,v:r=>r.pc,f:r=>r.pc==null?'New':`<span class="${cl(r.pc)}">${SP(r.pc)}</span>`}]
    :[{h:'Prior 3-mo avg',n:1,v:r=>r.prior,f:r=>J(r.prior)},{h:ymLab(lm),n:1,v:r=>r.last,f:r=>J(r.last)},{h:'Change',n:1,v:r=>r.dm,f:r=>`<b class="${cl(r.dm)}">${SJ(r.dm)}</b>`},{h:'%',n:1,v:r=>r.mom,f:r=>`<span class="${cl(r.mom)}">${SP(r.mom)}</span>`},{h:'vs '+ymLab(ymAdd(lm,-12)),n:1,v:r=>r.moy,f:r=>r.moy==null?'–':`<span class="${cl(r.moy)}">${SP(r.moy)}</span>`}]),
   {h:'GP %',n:1,v:r=>r.gpa,f:r=>`${gppHtml(r.gpa,S.t.gpFloor)}<small>${r.gpb==null?'':'LY '+P(r.gpb)}</small>`},{h:'Why',v:r=>0,f:r=>`<div class="why">${whyChips(r.s,r.i).slice(0,4).map(([c,t])=>`<span class="pill ${c}">${esc(t)}</span>`).join('')}</div>`}],list,{si:u.mode==='ytd'?3:3,sd:u.show==='up'?-1:1,max:20,empty:'No products meet the decline test for this scope. Lower the thresholds above to see more.'})}`;
}

/* ===== BACK ORDERS AND OPEN ORDERS ===== */
function vBo(){
  const u=UI.bo,cs=new Set(scopeCats()),all=D.lines.filter(l=>cs.has(l.c)),sts=['all',...OPEN_ST];
  const ln=all.filter(l=>(u.st==='all'||l.st===u.st)&&qmatch(u.q,l.ord,l.cn,l.sku,l.d,l.rep,l.area)),val=ln.reduce((a,l)=>a+l.val,0);
  const byCat=new Map();all.filter(l=>l.st==='Back Order').forEach(l=>byCat.set(l.c,(byCat.get(l.c)||0)+l.val));
  const agg=f=>{const m=new Map();ln.forEach(l=>{const k=f(l),o=m.get(k)||m.set(k,{k,l0:l,q:0,val:0,ords:new Set(),custs:new Set(),old:null,oh:l.oh}).get(k);o.q+=l.q;o.val+=l.val;o.ords.add(l.ord);o.custs.add(l.cid);if(l.dt&&(!o.old||l.dt<o.old))o.old=l.dt;});return[...m.values()];};
  const views=[['sku','By product'],['cust','By customer'],['ord','By order'],['lines','All lines']];
  let body;
  if(u.view==='sku')body=tbl('boS',[{h:'Product',v:r=>r.l0.d,f:r=>`${esc(r.l0.d)}<small>${esc(r.l0.sku)} · ${esc(r.l0.c)}</small>`},{h:'Qty owed',n:1,v:r=>r.q,f:r=>q1(r.q)},{h:'Value',n:1,v:r=>r.val,f:r=>J(r.val)},{h:'On hand',n:1,v:r=>r.oh,f:r=>`<span class="${r.oh<r.q?'dn':'up'}">${q1(r.oh)}</span>`},{h:'Can ship now?',v:r=>r.oh>=r.q?1:0,f:r=>r.oh>=r.q?'<span class="pill green">Yes, stock is in</span>':r.oh>0?'<span class="pill amber">Part</span>':'<span class="pill red">No stock</span>'},{h:'Orders',n:1,v:r=>r.ords.size,f:r=>r.ords.size},{h:'Customers',n:1,v:r=>r.custs.size,f:r=>r.custs.size},{h:'Oldest',n:1,v:r=>r.old||'',f:r=>r.old?`${fmtD(String(r.old).slice(0,10))}<small>${daysBetween(String(r.old).slice(0,10),D.max)}d</small>`:'–'}],agg(l=>l.sku),{si:2});
  else if(u.view==='cust')body=tbl('boC',[{h:'Customer',v:r=>r.l0.cn,f:r=>`${esc(tc(r.l0.cn))} ${segPill(r.l0.seg)}<small>${esc(r.l0.rep)} · ${esc(r.l0.area)}</small>`},{h:'Value',n:1,v:r=>r.val,f:r=>J(r.val)},{h:'Orders',n:1,v:r=>r.ords.size,f:r=>r.ords.size},{h:'Oldest',n:1,v:r=>r.old||'',f:r=>r.old?`${fmtD(String(r.old).slice(0,10))}<small>${daysBetween(String(r.old).slice(0,10),D.max)}d</small>`:'–'}],agg(l=>l.cid),{si:1});
  else if(u.view==='ord')body=tbl('boO',[{h:'Order',v:r=>r.k,f:r=>`<b>${esc(r.k)}</b> <span class="pill ${r.l0.st==='Back Order'?'amber':r.l0.st==='Open'?'blue':'grey'}">${esc(r.l0.st)}</span><small>${esc(tc(r.l0.cn))}</small>`},{h:'Rep',v:r=>r.l0.rep,f:r=>esc(r.l0.rep)},{h:'Lines',n:1,v:r=>0,f:r=>ln.filter(l=>l.ord===r.k).length},{h:'Value',n:1,v:r=>r.val,f:r=>J(r.val)},{h:'Ordered',n:1,v:r=>r.old||'',f:r=>r.old?`${fmtD(String(r.old).slice(0,10))}<small>${daysBetween(String(r.old).slice(0,10),D.max)}d ago</small>`:'–'}],agg(l=>l.ord),{si:3});
  else body=tbl('boL',[{h:'Order',v:l=>l.ord,f:l=>`${esc(l.ord)}<small>${esc(l.st)}</small>`},{h:'Customer',v:l=>l.cn,f:l=>esc(tc(l.cn))},{h:'Product',v:l=>l.d,f:l=>`${esc(l.d)}<small>${esc(l.sku)}</small>`},{h:'Open qty',n:1,v:l=>l.q,f:l=>q1(l.q)},{h:'Value',n:1,v:l=>l.val,f:l=>J(l.val)},{h:'On hand',n:1,v:l=>l.oh,f:l=>`<span class="${l.oh<l.q?'dn':''}">${q1(l.oh)}</span>`},{h:'GP %',n:1,v:l=>l.gpp,f:l=>gppHtml(l.gpp)},{h:'Rep',v:l=>l.rep,f:l=>esc(l.rep)}],ln,{si:4});
  return`<h2>Back orders and open orders</h2><p class="lead">What we owe customers and what is still open, read live from Acumatica. Search by order, customer, product or rep. ${esc(scopeName())}.</p>
  <div class="ctl">${search('bo_q',u.q,'Search order, customer, product or rep')}</div>
  <div class="chips" style="margin-bottom:8px">${sts.map(s=>chip('ui.bo.st',s,s==='all'?'All open':s,all.filter(l=>s==='all'||l.st===s).length,u.st)).join('')}</div>
  <div class="chips" style="margin-bottom:12px">${views.map(([v,l])=>chip('ui.bo.view',v,l,null,u.view)).join('')}</div>
  <div class="tiles">${tile('Value in view',J(val),`${ln.length.toLocaleString()} lines · ${new Set(ln.map(l=>l.ord)).size} orders`)}${tile('On back order',J(all.filter(l=>l.st==='Back Order').reduce((a,l)=>a+l.val,0)),`${new Set(all.filter(l=>l.st==='Back Order').map(l=>l.ord)).size} orders`,'dn')}${tile('Back order, stock now in',J(all.filter(l=>l.st==='Back Order'&&l.oh>=l.q).reduce((a,l)=>a+l.val,0)),'lines where on-hand covers the quantity: ready to release')}</div>
  ${byCat.size>1?`<div class="card" style="margin-bottom:14px"><h3>Back order value by category</h3>${bars([...byCat.entries()].sort((a,b)=>b[1]-a[1]).map(([n,v])=>({n,v})))}</div>`:''}
  ${body}`;
}

/* ===== RETURNS ===== */
function vRet(){
  const u=UI.ret,cs=scopeCats(),csS=new Set(cs),ytd=ytdYms(D.curY,D.curM),lytd=ytdYms(D.curY-1,D.curM-1);
  const ret=sumMon(cs,ytd,'ret_rev'),rev=sumMon(cs,ytd,'rev'),gross=rev-ret,lret=sumMon(cs,lytd,'ret_rev'),lgross=sumMon(cs,lytd,'rev')-lret;
  const months=[];for(let i=11;i>=0;i--)months.push(ymAdd(D.curYm,-i));
  const mret=months.map(y=>-sumMon(cs,[y],'ret_rev')),mrate=months.map(y=>{const r=sumMon(cs,[y],'ret_rev'),g=sumMon(cs,[y],'rev')-r;return g?-r/g*100:null;});
  const lines=D.retl.filter(r=>csS.has(r.c)&&daysBetween(String(r.dt).slice(0,10),D.max)<u.days&&N(r.amt)>=S.t.retMin&&qmatch(u.q,r.ref,r.cn,r.sku,r.d,r.rep));
  const skus=D.sku.filter(s=>csS.has(s.c)&&N(s.ret_ytd)<0).map(s=>({s,v:-N(s.ret_ytd),rate:div(-N(s.ret_ytd),N(s.ytd_rev)-N(s.ret_ytd)),q:N(s.ret_ytd_qty),lv:-N(s.ret_ly)})).filter(r=>qmatch(u.q,r.s.sku,r.s.d));
  const custs=(()=>{const m=new Map();D.cust.filter(r=>csS.has(r.c)&&N(r.ret_ytd)<0).forEach(r=>{const o=m.get(r.cid)||m.set(r.cid,{cn:r.cn,seg:r.seg,rep:r.rep,v:0,sales:0}).get(r.cid);o.v+=-N(r.ret_ytd);o.sales+=N(r.ytd);});return[...m.values()].map(o=>({...o,rate:div(o.v,o.sales+o.v)})).filter(r=>qmatch(u.q,r.cn));})();
  const views=[['lines','Large credits'],['sku','By product'],['cust','By customer']];
  const body=u.view==='lines'?tbl('retL',[{h:'Date',v:r=>r.dt,f:r=>fmtD(String(r.dt).slice(0,10))},{h:'Credit memo',v:r=>r.ref,f:r=>esc(r.ref)},{h:'Customer',v:r=>r.cn,f:r=>`${esc(tc(r.cn))} ${segPill(r.seg)}<small>${esc(r.area)}</small>`},{h:'Product',v:r=>r.d,f:r=>`${esc(r.d)}<small>${esc(r.sku)} · ${esc(r.c)}</small>`},{h:'Qty',n:1,v:r=>N(r.qty),f:r=>q1(r.qty)},{h:'Value',n:1,v:r=>N(r.amt),f:r=>`<b class="dn">${J(N(r.amt))}</b>`},{h:'Rep',v:r=>r.rep,f:r=>esc(r.rep)}],lines,{si:5,empty:`No credit memos of ${J(S.t.retMin)} or more in this period.`})
   :u.view==='sku'?tbl('retS',[{h:'Product',v:r=>r.s.d,f:r=>`${esc(r.s.d)}<small>${esc(r.s.sku)} · ${esc(r.s.c)}</small>`},{h:'Returned YTD',n:1,v:r=>r.v,f:r=>`<b>${J(r.v)}</b>`},{h:'Units',n:1,v:r=>r.q,f:r=>q1(r.q)},{h:'% of sales',n:1,v:r=>r.rate,f:r=>`<span class="${r.rate>.05?'dn':''}">${P(r.rate)}</span>`},{h:'Last year',n:1,v:r=>r.lv,f:r=>J(r.lv)},{h:'Sales YTD',n:1,v:r=>N(r.s.ytd_rev),f:r=>J(N(r.s.ytd_rev))}],skus,{si:1})
   :tbl('retC',[{h:'Customer',v:r=>r.cn,f:r=>`${esc(tc(r.cn))} ${segPill(r.seg)}<small>${esc(r.rep)}</small>`},{h:'Returned YTD',n:1,v:r=>r.v,f:r=>`<b>${J(r.v)}</b>`},{h:'% of their sales',n:1,v:r=>r.rate,f:r=>`<span class="${r.rate>.05?'dn':''}">${P(r.rate)}</span>`}],custs,{si:1});
  return`<h2>Returns and credits</h2><p class="lead">Credit memos on product lines. High-impact means large in value or a big share of a product's or customer's sales. ${esc(scopeName())}.</p>
  <div class="ctl">${sel('ui.ret.days',[[30,'Last 30 days'],[60,'Last 60 days'],[120,'Last 120 days']],u.days,'Large credits in',true)}${sel('s.t.retMin',[[20000,'J$20K'],[50000,'J$50K'],[100000,'J$100K'],[250000,'J$250K']],S.t.retMin,'Large means',true)}${search('ret_q',u.q,'Search credit, customer or product')}</div>
  <div class="tiles">${tile('Returned YTD',J(-ret),`${P(div(-ret,gross))} of invoiced sales`,'dn')}${tile('Same period last year',J(-lret),`${P(div(-lret,lgross))} of sales`)}${tile('Change',SJ(-ret-(-lret)),'in credits vs last year',cl(-(-ret-(-lret))))}${tile('Large credits',lines.length,`${J(lines.reduce((a,r)=>a+N(r.amt),0))} in this period`)}</div>
  <div class="card" style="margin-bottom:14px"><h3>Returns by month, J$M and as % of sales</h3>${lineChart('ret',[{name:'Returned, J$M',color:'#D63B3B',pts:mret.map(v=>v/1e6)},{name:'% of sales',color:'#7B4FD0',dash:1,pts:mrate}],{labels:months.map(ymLab),fmt:v=>v.toFixed(1),aria:'Returns by month',min:0})}
   <p class="note">Return reasons are not captured in the data feed, so "why" comes from where the credits concentrate: products, customers and reps below.</p></div>
  <div class="chips" style="margin-bottom:10px">${views.map(([v,l])=>chip('ui.ret.view',v,l,null,u.view)).join('')}</div>${body}`;
}

/* ===== PROJECTION ===== */
function vProj(){
  const u=UI.proj,cats=scopeCats(),p=projFor(cats),mn=MONTHS[D.curM-1],early=p.we/p.wt<.3;
  const val=projVal(p,u.method),fyProj=p.ytdFin+val,gpProj=val!=null&&p.gpp!=null?val*p.gpp:null;
  const perDay=p.bud&&p.wt>p.we?Math.max(0,(p.bud-p.mtd)/(p.wt-p.we)):null,curDay=p.we?p.mtd/p.we:null;
  const rows=cats.map(c=>{const x=projFor([c]),v=projVal(x,u.method);return{c,x,v,bi:x.bud&&v!=null?v/x.bud:null,vsLy:x.lyf&&v!=null?v/x.lyf-1:null,need:x.bud&&x.wt>x.we?Math.max(0,(x.bud-x.mtd)/(x.wt-x.we)):null,cur:x.we?x.mtd/x.we:null};});
  const lyYear=p.lyYear;
  return`<h2>Where we're projected to finish</h2><p class="lead">${mn} ${D.curY}: ${p.we} of ${p.wt} working days done. ${esc(scopeName())}.</p>
  ${early?`<div class="call warn"><b>Early in the month.</b> Only ${p.we} of ${p.wt} working days are in, so one big order can swing this. Treat it as a direction, not a forecast.</div>`:''}
  <div class="ctl">${sel('ui.proj.method',[['pace','Current pace (sales per working day)'],['seas','Seasonal (last year\'s shape for the rest of the month)']],u.method,'Method')}</div>
  <div class="tiles">${tile(`${mn} so far`,J(p.mtd),`${P(div(p.gp,p.mtd))} GP · LY same days ${J(p.ly)}`)}${tile(`${mn} projected`,val==null?'–':J(val),p.bud?`<span class="${val>=p.bud?'up':'dn'}">${P(val/p.bud,0)} of budget ${J(p.bud)}</span>`:'no budget set')}${tile('Projected GP',gpProj==null?'–':J(gpProj),`at ${P(p.gpp)} GP so far`)}${tile('Needed per working day',perDay==null?'–':J(perDay),curDay==null?'':`running at ${J(curDay)} a day`)}
   ${tile(`${D.curY} full year`,J(fyProj),`${p.budYear?`<span class="${fyProj>=p.budYear?'up':'dn'}">${P(fyProj/p.budYear,0)} of budget ${J(p.budYear)}</span> · `:''}${lyYear?`<span class="${cl(fyProj-lyYear)}">${SP(fyProj/lyYear-1)}</span> vs ${D.curY-1}`:''}`)}</div>
  ${tbl('proj',[{h:'Category',v:r=>r.c,f:r=>`<button type="button" class="linkish" data-cat="${esc(r.c)}">${esc(r.c)}</button><small>${esc(cmOf(r.c))}</small>`},{h:mn+' so far',n:1,v:r=>r.x.mtd,f:r=>J(r.x.mtd)},{h:'Projected',n:1,v:r=>r.v,f:r=>r.v==null?'–':`<b>${J(r.v)}</b>`},{h:'Budget',n:1,v:r=>r.x.bud,f:r=>r.x.bud?J(r.x.bud):'–'},
   {h:'% of budget',n:1,v:r=>r.bi,f:r=>r.bi==null?'–':`<b class="${r.bi>=1?'up':r.bi>=.9?'':'dn'}">${P(r.bi,0)}</b>`},{h:'Gap',n:1,v:r=>r.x.bud&&r.v!=null?r.v-r.x.bud:null,f:r=>r.x.bud&&r.v!=null?`<span class="${cl(r.v-r.x.bud)}">${SJ(r.v-r.x.bud)}</span>`:'–'},{h:'vs '+mn+' last year',n:1,v:r=>r.vsLy,f:r=>r.vsLy==null?'–':`<span class="${cl(r.vsLy)}">${SP(r.vsLy)}</span>`},
   {h:'Per day now / needed',n:1,v:r=>r.need,f:r=>r.cur==null?'–':`${J(r.cur)}<small>${r.need==null?'':`need ${J(r.need)}`}</small>`}],rows,{si:2,max:30})}
  <p class="note">Pace = sales so far ÷ working days done × working days in the month. Seasonal = sales so far + what last year added for the rest of the month, scaled by how this month is running against last year (kept between 0.25× and 4×). Budget comes from the budget file by category. Working days come from the working-days calendar.</p>`;
}

/* ===== GP TRACKER ===== */
function bridge(cats,ymA,ymB){
  const cs=new Set(cats);let A={rev:0,gp:0},B={rev:0,gp:0},vol=0,price=0,cost=0;const sk=[];
  for(const s of D.sku){if(!cs.has(s.c))continue;const m=D.skum.get(s.sku)||{},a=m[ymA],b=m[ymB];const ra=N(a&&a.rev),ga=N(a&&a.gp),qa=N(a&&a.qty),rb=N(b&&b.rev),gb=N(b&&b.gp),qb=N(b&&b.qty);
    A.rev+=ra;A.gp+=ga;B.rev+=rb;B.gp+=gb;if(!a&&!b)continue;let v=0,pp=0,cc=0;
    if(qa>0&&qb>0){const pa=ra/qa,pb=rb/qb,ca=(ra-ga)/qa,cb=(rb-gb)/qb;v=(qa-qb)*(pb-cb);pp=qa*(pa-pb);cc=-qa*(ca-cb);sk.push({s,pa,pb,ca,cb,qa,qb,pp,cc,v,ga,gb,ra,rb});}else v=ga-gb;
    vol+=v;price+=pp;cost+=cc;}
  // mix vs rate on GP %
  let rate=0,mix=0;const gA=div(A.gp,A.rev),gB=div(B.gp,B.rev);
  if(A.rev>0&&B.rev>0)for(const s of D.sku){if(!cs.has(s.c))continue;const m=D.skum.get(s.sku)||{},a=m[ymA],b=m[ymB];const ra=N(a&&a.rev),rb=N(b&&b.rev),ga=N(a&&a.gp),gb=N(b&&b.gp);
    const sa=ra/A.rev,sb=rb/B.rev,ma=ra?ga/ra:0,mb=rb?gb/rb:0;if(ra&&rb){rate+=sa*(ma-mb);mix+=(sa-sb)*mb;}else if(ra)mix+=sa*ma;else if(rb)mix-=sb*mb;}
  return{A,B,vol,price,cost,rate,mix,gA,gB,sk};
}
function vGp(){
  const u=UI.gp,cats=scopeCats(),lm=D.lastYm,yms=[];for(let i=23;i>=0;i--)yms.push(ymAdd(D.curYm,-i));
  const gpm=y=>{const r=sumMon(cats,[y],'rev');return r>0?sumMon(cats,[y],'gp')/r*100:null;};
  const mon=yms.map(gpm),negs=yms.map(y=>sumMon(cats,[y],'neg_rev')/1e6);
  const ws=[...new Set(D.week.map(r=>r.wk))].sort().slice(-53);const wcs=new Set(cats);
  const wk=ws.map(w=>{let rv=0,gp=0;D.week.forEach(r=>{if(r.wk===w&&wcs.has(r.c)){rv+=N(r.rev);gp+=N(r.gp);}});return rv>0?gp/rv*100:null;});
  const wv=wk.filter(v=>v!=null),avg=wv.length?wv.reduce((a,v)=>a+v,0)/wv.length:0,sd=wv.length?Math.sqrt(wv.reduce((a,v)=>a+(v-avg)**2,0)/wv.length):0;
  let a=u.a||lm,b=u.b||ymAdd(lm,-1);if(u.preset==='ly'){b=ymAdd(a,-12);}else if(u.preset==='prior'){b=ymAdd(a,-1);}
  const br=bridge(cats,a,b),dG=br.A.gp-br.B.gp,dP=br.gA!=null&&br.gB!=null?br.gA-br.gB:null;
  const opts=D.skuMonthsList.slice().reverse().map(y=>[y,ymLabL(y)+(y===D.curYm?' (month so far)':'')]);
  const topSk=(f,dir,n)=>br.sk.filter(x=>dir>0?f(x)>0:f(x)<0).sort((x,y)=>dir*(f(y)-f(x))).slice(0,n);
  const pdrop=topSk(x=>x.pp,-1,6),cup=topSk(x=>x.cc,-1,6);
  const skTab=(list,f,label)=>list.length?tbl('gp'+label,[{h:'Product',v:x=>x.s.d,f:x=>`${esc(x.s.d)}<small>${esc(x.s.sku)} · ${esc(x.s.c)}</small>`},{h:'Selling price / unit',n:1,v:x=>x.pa,f:x=>`${Jf(x.pb)} → <b>${Jf(x.pa)}</b><small class="${cl(x.pa-x.pb)}">${SP(x.pa/x.pb-1,1)}</small>`},{h:'Cost / unit',n:1,v:x=>x.ca,f:x=>`${Jf(x.cb)} → <b>${Jf(x.ca)}</b><small class="${cl(-(x.ca-x.cb))}">${SP(x.ca/x.cb-1,1)}</small>`},{h:'GP impact',n:1,v:x=>f(x),f:x=>`<b class="${cl(f(x))}">${SJ(f(x))}</b>`}],list,{si:3,sd:1,max:6}):'<div class="empty">Nothing material.</div>';
  const cu=D.cust.filter(r=>wcs.has(r.c)&&N(r.ytd)>=500000&&N(r.lytd)>=500000).map(r=>({r,pa:div(N(r.gp_ytd),N(r.ytd)),pb:div(N(r.gp_lytd),N(r.lytd))})).filter(x=>x.pa!=null&&x.pb!=null).map(x=>({...x,d:x.pa-x.pb,imp:(x.pa-x.pb)*N(x.r.ytd)})).filter(x=>x.d<=-.03).sort((x,y)=>x.imp-y.imp);
  const negNow=sumMon(cats,[D.curYm],'neg_rev'),negGp=sumMon(cats,[D.curYm],'neg_gp');
  const yy=ytdPart(cats);
  return`<h2>GP margin tracker</h2><p class="lead">GP % over time for ${esc(scopeName())}, and what moved it between two months: volume, selling price, product cost and mix. GP here is product GP on invoiced lines, after credits, before freight and commission.</p>
  <div class="tiles">${tile('GP % year to date',P(yy.gpp),`<span class="${cl(yy.gpp-yy.lgpp)}">${PTS(yy.gpp-yy.lgpp)}</span> vs last year`)}${tile(ymLab(lm)+' GP %',P(div(sumMon(cats,[lm],'gp'),sumMon(cats,[lm],'rev'))),`${ymLab(ymAdd(lm,-1))}: ${P(div(sumMon(cats,[ymAdd(lm,-1)],'gp'),sumMon(cats,[ymAdd(lm,-1)],'rev')))}`)}
   ${tile('Week-to-week swing',`±${sd.toFixed(1)} pts`,`GP % ranged ${wv.length?Math.min(...wv).toFixed(1)+'% to '+Math.max(...wv).toFixed(1)+'%':'–'} over ${wv.length} weeks`)}${tile('Sold below cost, '+ymLab(D.curYm),J(-negGp),`${J(negNow)} of sales`,negGp<0?'dn':'')}</div>
  <div class="cols2"><div class="card"><h3>Monthly GP %</h3>${lineChart('gpm',[{name:'GP %',color:'#326BD3',pts:mon}],{labels:yms.map(ymLab),fmt:v=>v.toFixed(1)+'%',refs:[{v:S.t.gpFloor*100,label:'Floor '+P(S.t.gpFloor,0)}],aria:'Monthly GP %'})}</div>
   <div class="card"><h3>Weekly GP %</h3>${lineChart('gpw',[{name:'GP %',color:'#1A8F4C',pts:wk},{name:'Average',color:'#8A95B0',dash:1,pts:wk.map(()=>avg)}],{labels:ws.map(w=>fmtD(String(w).slice(0,10)).slice(0,6)),fmt:v=>v.toFixed(1)+'%',aria:'Weekly GP %'})}</div></div>
  <div class="card" style="margin-top:16px"><h3>Why did GP move?</h3><div class="ctl">${sel('ui.gp.a',opts,a,'Month',true)}${sel('ui.gp.preset',[['prior','vs the month before'],['ly','vs the same month last year']],u.preset,'Compare')}<span class="mut">${esc(ymLabL(a))} against ${esc(ymLabL(b))}</span></div>
   ${br.B.gp?`<div class="bridge"><div class="b"><div class="k">GP ${esc(ymLab(b))}</div><div class="v">${J(br.B.gp)}</div><div class="s">${P(br.gB)}</div></div>
   <div class="b"><div class="k">Volume</div><div class="v ${cl(br.vol)}">${SJ(br.vol)}</div></div><div class="b"><div class="k">Selling price</div><div class="v ${cl(br.price)}">${SJ(br.price)}</div></div><div class="b"><div class="k">Product cost</div><div class="v ${cl(br.cost)}">${SJ(br.cost)}</div></div>
   <div class="b tot"><div class="k">GP ${esc(ymLab(a))}</div><div class="v">${J(br.A.gp)}</div><div class="s">${P(br.gA)}</div></div></div>
   <p class="lead" style="margin-top:10px">${dP==null?'':`GP % moved <b class="${cl(dP)}">${PTS(dP)}</b>: <b>${PTS(br.rate)}</b> from margins on the same products (prices and costs) and <b>${PTS(br.mix)}</b> from what we sold (mix).`} ${a===D.curYm?'The latest month is only part-way through.':''}</p>
   <div class="cols2"><div><h3>Biggest price drops</h3>${skTab(pdrop,x=>x.pp,'P')}</div><div><h3>Biggest cost increases</h3>${skTab(cup,x=>x.cc,'C')}</div></div>`:'<div class="empty">No sales to compare in those months.</div>'}</div>
  <div class="sec"><h3>Customers whose GP % has fallen (year to date vs last year)</h3>${tbl('gpc',[{h:'Customer',v:x=>x.r.cn,f:x=>`${esc(tc(x.r.cn))} ${segPill(x.r.seg)}<small>${esc(x.r.c)} · ${esc(x.r.rep)}</small>`},{h:'GP % LY',n:1,v:x=>x.pb,f:x=>P(x.pb)},{h:'GP % now',n:1,v:x=>x.pa,f:x=>`<b class="dn">${P(x.pa)}</b>`},{h:'Change',n:1,v:x=>x.d,f:x=>`<span class="dn">${PTS(x.d)}</span>`},{h:'GP given up',n:1,t:'Change in GP % × this year\'s sales',v:x=>x.imp,f:x=>`<b class="dn">${J(x.imp)}</b>`},{h:'Sales YTD',n:1,v:x=>N(x.r.ytd),f:x=>J(N(x.r.ytd))}],cu,{si:4,sd:1,empty:'No customer with J$500K+ sales has lost 3 points of GP.'})}</div>`;
}
