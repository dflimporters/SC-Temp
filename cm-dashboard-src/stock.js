/* ---------- STOCK: reorder, excess stock, and every active product with its price and margin ---------- */
/* Numbers come from cmd_sku (on hand, cost, list price, pace over the last 13 weeks). One product's stock by warehouse and its stock level
   over the last 90 days are read from cmd_sku_wh and cmd_sku_snap when its pop-up opens. Quantities are cases. */
const J2=v=>v==null||isNaN(v)?'–':(v<0?MIN:'')+'J$'+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const isAct=s=>!s.status||s.status==='Active';
const skPill=(k,t)=>`<span class="pill ${k}">${esc(t)}</span>`;
const skTone={red:'red',amber:'amber',grey:'grey',green:'green',blue:'blue'};
function skBoMap(){const m=new Map();D.lines.forEach(l=>{if(l.st!=='Back Order')return;const o=m.get(l.sku)||m.set(l.sku,{q:0,cust:new Set(),rows:[]}).get(l.sku);o.q+=l.q;o.cust.add(l.cid);o.rows.push(l);});return m;}
function skLoad(sku){
  const k='k|'+sku;if(STC[k])return STC[k];
  const o=STC[k]={state:'loading',wh:[],snap:[]},q=encodeURIComponent(sku);
  Promise.all([rest('cmd_sku_wh','select=*&sku=eq.'+q),rest('cmd_sku_snap','select=*&sku=eq.'+q+'&order=d')])
    .then(([a,b])=>{o.wh=a.filter(r=>r.sku===sku);o.snap=b.filter(r=>r.sku===sku);o.state='ok';}).catch(()=>{o.state='err';})
    .finally(()=>{if(String(UI.modal||'').split('|')[1]===sku)render();});
  return o;
}
const skTargetWeeks=()=>Number(UI.stk.weeks)||8;
function skBase(s,bo){ // the numbers every stock screen shares
  const i=stockInfo(s),W=skTargetWeeks(),price=i.price||N(s.list_price)||0,b=bo.get(s.sku),boq=N(s.bo_qty),oh=N(s.oh);
  const cost=N(s.avg_cost),list=N(s.list_price),gpd=list>0&&cost>0?list-cost:null,gpp=gpd==null?null:gpd/list;
  return{s,i,sku:s.sku,n:shortName(s.d),c:s.c,oh,wk:i.wk,cover:i.cover,boq,cust:b?b.cust.size:0,price,risk:i.wk*price,sug:i.wk>0?Math.max(0,Math.ceil(i.wk*W+boq-oh)):0,cost,list,gpd,gpp,val:i.val,act:isAct(s)};
}
const skCats=()=>scopeCats();
const skQ=(u,r)=>qmatch(u.q,r.sku,r.n,r.c);
function skHead(title,sub){return`<header><div class="ht">${hic('#6B3FB5','stock')}<div><h2>${title}</h2><p>${sub}</p></div></div></header>`;}
const skTh=(t,DEFS)=>(k,l,cls,num)=>`<span class="${cls||''}">${xth(t,k,l,DEFS,num)}</span>`;
const skMore=(key,total,noun,n=25)=>total>n?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${total} ${noun}`}</button></div>`:'';

/* ===== REORDER ===== */
function vReorder(){
  const u=UI.stk,X=computeExc(),bo=skBoMap(),cats=skCats();
  let rows=X.out.concat(X.lowStock).map(x=>skBase(x.s,bo));
  if(u.cat!=='All'&&cats.includes(u.cat))rows=rows.filter(r=>r.c===u.cat);
  rows=rows.filter(r=>skQ(u,r));
  const cnt={a:rows.length,o:rows.filter(r=>r.i.out).length,l:rows.filter(r=>!r.i.out).length,b:rows.filter(r=>r.boq>0).length};
  const shown=rows.filter(r=>u.st==='all'||(u.st==='o'&&r.i.out)||(u.st==='l'&&!r.i.out)||(u.st==='b'&&r.boq>0));
  const DEFS={k:'risk',d:-1};
  const sorted=sortRows(shown,'skr',DEFS,(x,k)=>({n:lc(x.n),st:x.i.out?0:1,oh:x.oh,cover:x.cover==null?-1:x.cover,wk:x.wk,boq:x.boq,risk:x.risk,sug:x.sug})[k]),key='skr',vis=UI.all[key]?sorted:sorted.slice(0,25);
  const waiting=new Set();shown.forEach(r=>{const b=bo.get(r.sku);if(b)b.cust.forEach(c=>waiting.add(c));});
  const th=skTh('skr',DEFS);
  const hdr=`<div class="xr xr2k h">${th('n','Product')}${th('st','Status','c')}${th('oh','On hand','n',1)}${th('cover','Cover','n',1)}${th('wk','Selling / week','n',1)}${th('boq','Back orders','n',1)}${th('risk','Sales at risk / wk','n',1)}${th('sug','Suggest ordering','n',1)}</div>`;
  const row=r=>{const out=r.i.out,col=out||r.cover<1.5?'#D63B3B':'#C47A1A';
    return`<div class="xr xr2k" role="button" tabindex="0" data-open="sk|${esc(r.sku)}"><span class="nm"><b>${esc(r.n)}</b><small>${esc(r.c)}</small></span><span class="c">${out?skPill('red','OUT OF STOCK'):skPill('amber','RUNNING LOW')}</span><span class="n"><b>${NF(r.oh)}</b></span><span class="n"><b style="color:${col}">${r.cover==null?'–':r.cover.toFixed(1)+' wks'}</b>${out?(r.i.days!=null?`<small>last sold ${r.i.days}d ago</small>`:''):`<span class="cbar"><i style="width:${Math.min(100,(r.cover||0)/Math.max(1,Number(S.t.cover))*100)}%;background:${col}"></i></span>`}</span><span class="n">${NF(r.wk)}</span><span class="n">${r.boq>0?`<b class="dn">${NF(r.boq)}</b><small>${r.cust} customer${r.cust===1?'':'s'}</small>`:'–'}</span><span class="n"><b>${J(r.risk)}</b></span><span class="n">${r.sug>0?`<b>${NF(r.sug)}</b><small>cases</small>`:'–'}</span></div>`;};
  const body=`<div class="xbox"><div class="xvh" style="--cc:#6B3FB5"><span class="vi">RO</span><div><h3>To reorder</h3><p>${esc(u.cat==='All'?scopeName():u.cat)}</p></div><div class="xr2 xl"><span><small>Out of stock</small><b>${shown.filter(r=>r.i.out).length}</b></span><span><small>Running low</small><b>${shown.filter(r=>!r.i.out).length}</b></span><span><small>Sales at risk a week</small><b>${J(shown.reduce((t,r)=>t+r.risk,0))}</b></span><span><small>Customers waiting</small><b>${waiting.size} <em>on back order</em></b></span></div></div><div class="xscroll">${hdr}${vis.map(row).join('')}</div>${skMore(key,sorted.length,'products')}<p class="xnote" style="padding:10px 20px">Cases. Cover is on hand divided by the average weekly sales of the last 13 weeks. Suggested order is enough for ${skTargetWeeks()} weeks of sales plus back orders, less what is on hand. Incoming containers are not counted yet. Products marked inactive in Acumatica are left out.</p></div>`;
  return`<div class="hcard sal xpage" style="--acc:#6B3FB5">${skHead('Reorder','Products that are selling but out of stock or running short, with how much to order. Tap a product for the full picture.')}
   ${xbar(search('stk_q',u.q,'Search product or code'),xseg('ui.stk.st',[['all','All',cnt.a],['o','Out of stock',cnt.o],['l','Running low',cnt.l],['b','With back orders',cnt.b]],u.st))}
   <div class="xbar two">${cats.length>1?ddS('kcat','Category','ui.stk.cat',['All',...cats].map(a=>[a,a==='All'?'All categories':a]),u.cat):''}${ddS('klow','Running low means under','s.t.cover',[[2,'2 weeks of cover'],[3,'3 weeks of cover'],[4,'4 weeks of cover'],[6,'6 weeks of cover'],[8,'8 weeks of cover']],S.t.cover)}${ddS('kord','Order enough for','ui.stk.weeks',[[4,'4 weeks'],[6,'6 weeks'],[8,'8 weeks'],[10,'10 weeks'],[12,'12 weeks']],u.weeks)}</div>
   ${shown.length?body:`<div class="empty" style="margin:6px 22px 0">Nothing to reorder. Every selling product has enough cover.</div>`}</div>${extraModal()}`;
}

/* ===== EXCESS STOCK ===== */
const skExAct=r=>r.i.dormant?'Delist':r.i.slow?(r.val>=2e6&&!r.act?'Clear or write off':r.i.days==null||r.i.days>=365?'Delist or clear':r.val>=1e6?'Run a special':'Special or delist'):(r.val>=1e6?'Run a special':'Hold off ordering');
function vExcess(){
  const u=UI.exs,X=computeExc(),bo=skBoMap(),cats=skCats(),months=Math.round(Number(S.t.slow)/30);
  let rows=X.sk.filter(x=>x.i.slow||x.i.over||x.i.dormant).map(x=>{const r=skBase(x.s,bo);r.fk=x.i.dormant?'d':x.i.slow?'n':'o';r.ex=skExAct(r);r.ytd=N(x.s.ytd_rev);r.ly=N(x.s.ly_rev);return r;});
  if(u.cat!=='All'&&cats.includes(u.cat))rows=rows.filter(r=>r.c===u.cat);
  rows=rows.filter(r=>skQ(u,r));
  const cnt={a:rows.length,n:rows.filter(r=>r.fk==='n').length,o:rows.filter(r=>r.fk==='o').length,d:rows.filter(r=>r.fk==='d').length};
  const shown=rows.filter(r=>u.st==='all'||r.fk===u.st);
  const DEFS={k:'val',d:-1};
  const sorted=sortRows(shown,'ske',DEFS,(x,k)=>({n:lc(x.n),st:x.fk,oh:x.oh,val:x.val,cover:x.cover==null?-1:x.cover,last:x.i.days==null?1e9:x.i.days,ytd:x.ytd,ex:lc(x.ex)})[k]),key='ske',vis=UI.all[key]?sorted:sorted.slice(0,25);
  const th=skTh('ske',DEFS);
  const hdr=`<div class="xr xr2e h">${th('n','Product')}${th('st','Status','c')}${th('oh','On hand','n',1)}${th('val','Stock value','n',1)}${th('cover','Cover','n',1)}${th('last','Last sold','n',1)}${th('ytd','Sales this year','n',1)}${th('ex','Suggest','c')}</div>`;
  const stp=r=>r.fk==='o'?skPill('amber','OVER-STOCKED'):r.fk==='d'?skPill('grey','DORMANT'):skPill('grey','NOT MOVING');
  const row=r=>`<div class="xr xr2e" role="button" tabindex="0" data-open="sk|${esc(r.sku)}"><span class="nm"><b>${esc(r.n)}</b><small>${esc(r.c)}${r.act?'':' · inactive'}</small></span><span class="c">${stp(r)}</span><span class="n"><b>${NF(r.oh)}</b></span><span class="n"><b>${r.val?J(r.val):'–'}</b></span><span class="n">${r.cover==null?'–':r.cover>=8.7?Math.round(r.cover/4.33)+' mths':r.cover.toFixed(1)+' wks'}</span><span class="n">${r.i.days==null?'–':`<b>${r.i.days}d ago</b>`}</span><span class="n"><b>${J(r.ytd)}</b><small class="${cl(r.ytd-r.ly)}">${r.ly>0?SP(r.ytd/r.ly-1):'New'}</small></span><span class="c"><span class="pill grey">${esc(r.ex.toUpperCase())}</span></span></div>`;
  const body=`<div class="xbox"><div class="xvh" style="--cc:#B0392E"><span class="vi">EX</span><div><h3>Excess stock</h3><p>${esc(u.cat==='All'?scopeName():u.cat)}</p></div><div class="xr2 xl"><span><small>Stock value tied up</small><b>${J(shown.reduce((t,r)=>t+r.val,0))}</b></span><span><small>Not moving</small><b>${shown.filter(r=>r.fk==='n').length} <em>no sale in ${months}+ months</em></b></span><span><small>Over-stocked</small><b>${shown.filter(r=>r.fk==='o').length} <em>over a year of cover</em></b></span><span><small>Dormant</small><b>${shown.filter(r=>r.fk==='d').length}</b></span></div></div><div class="xscroll">${hdr}${vis.map(row).join('')}</div>${skMore(key,sorted.length,'products')}<p class="xnote" style="padding:10px 20px">Cases. Stock value uses average cost (or 70% of list price where cost is missing). Last sold is the most recent invoice with a positive sale. Over-stocked means more than a year of cover at the current pace. Dormant means no stock and no recent sales.</p></div>`;
  return`<div class="hcard sal xpage" style="--acc:#B0392E">${skHead('Excess stock','Stock we hold that is not selling, or is far more than we need. Decide for each: run a special, hold off ordering, or clear it. Tap a product for the full picture.')}
   ${xbar(search('exs_q',u.q,'Search product or code'),xseg('ui.exs.st',[['all','All',cnt.a],['n','Not moving',cnt.n],['o','Over-stocked',cnt.o],['d','Dormant',cnt.d]],u.st))}
   <div class="xbar two">${cats.length>1?ddS('xcat','Category','ui.exs.cat',['All',...cats].map(a=>[a,a==='All'?'All categories':a]),u.cat):''}${ddS('xno','No sale for','s.t.slow',[[90,'3 months'],[180,'6 months'],[270,'9 months'],[365,'12 months']],S.t.slow)}</div>
   ${shown.length?body:`<div class="empty" style="margin:6px 22px 0">No excess stock found for this scope.</div>`}</div>${extraModal()}`;
}

/* ===== ALL PRODUCTS ===== */
function vAllProd(){
  const u=UI.alp,cats=skCats(),bo=new Map(),cs=new Set(cats);
  let rows=D.sku.filter(s=>cs.has(s.c)&&isAct(s)).map(s=>{const r=skBase(s,bo);r.fk=r.i.out?'o':r.i.low?'l':r.oh>0?'i':'z';r.lowgp=r.gpp!=null&&r.gpp<S.t.gpFloor;return r;});
  if(u.cat!=='All'&&cats.includes(u.cat))rows=rows.filter(r=>r.c===u.cat);
  rows=rows.filter(r=>skQ(u,r));
  const cnt={a:rows.length,i:rows.filter(r=>r.fk==='i').length,l:rows.filter(r=>r.fk==='l').length,o:rows.filter(r=>r.fk==='o').length,g:rows.filter(r=>r.lowgp).length};
  const shown=rows.filter(r=>u.st==='all'||(u.st==='g'?r.lowgp:r.fk===u.st));
  const DEFS={k:'n',d:1};
  const sorted=sortRows(shown,'ska',DEFS,(x,k)=>({n:lc(x.n),st:x.fk,oh:x.oh,cost:x.cost,list:x.list,gpd:x.gpd==null?-1e12:x.gpd,gpp:x.gpp==null?-9:x.gpp})[k]),key='ska',vis=UI.all[key]?sorted:sorted.slice(0,25);
  const th=skTh('ska',DEFS);
  const hdr=`<div class="xr xr2a h">${th('n','Product')}${th('st','Status','c')}${th('oh','On hand','n',1)}${th('cost','Avg cost','n',1)}${th('list','List price','n',1)}${th('gpd','GP J$','n',1)}${th('gpp','GP %','n',1)}</div>`;
  const stp=r=>r.fk==='o'?skPill('red','OUT OF STOCK'):r.fk==='l'?skPill('amber','RUNNING LOW'):r.fk==='i'?skPill('green','IN STOCK'):skPill('grey','NO STOCK');
  const row=r=>`<div class="xr xr2a" role="button" tabindex="0" data-open="sk|${esc(r.sku)}"><span class="nm"><b>${esc(r.n)}</b><small>${esc(r.sku)} · ${esc(r.c)}</small></span><span class="c">${stp(r)}</span><span class="n"><b>${NF(r.oh)}</b></span><span class="n">${r.cost>0?J2(r.cost):'–'}</span><span class="n">${r.list>0?J2(r.list):'–'}</span><span class="n">${r.gpd==null?'–':`<b>${J2(r.gpd)}</b>`}</span><span class="n">${r.gpp==null?'–':`<b class="${r.lowgp?'dn':''}">${P(r.gpp)}</b>`}</span></div>`;
  const withGp=rows.filter(r=>r.gpp!=null),avg=withGp.length?withGp.reduce((t,r)=>t+r.gpp,0)/withGp.length:null;
  const body=`<div class="xbox"><div class="xvh" style="--cc:#2F6FB0"><span class="vi">AP</span><div><h3>All products</h3><p>${esc(u.cat==='All'?scopeName():u.cat)} · active products only</p></div><div class="xr2 xl"><span><small>Products</small><b>${shown.length}</b></span><span><small>Stock value</small><b>${J(shown.reduce((t,r)=>t+r.val,0))}</b></span><span><small>Average GP %</small><b>${avg==null?'–':P(avg)}</b></span><span><small>GP under ${Math.round(S.t.gpFloor*100)}%</small><b>${shown.filter(r=>r.lowgp).length}</b></span></div></div><div class="xscroll">${hdr}${vis.map(row).join('')}</div>${skMore(key,sorted.length,'products')}<p class="xnote" style="padding:10px 20px">Cases. Avg cost is Acumatica's average cost. GP is list price less average cost. Tap a product for stock by warehouse and a price and margin calculator.</p></div>`;
  return`<div class="hcard sal xpage" style="--acc:#2F6FB0">${skHead('All products','Every active product in your categories with its stock, cost, list price and margin. Tap a product to quote a price.')}
   ${xbar(search('alp_q',u.q,'Search product or code'),xseg('ui.alp.st',[['all','All',cnt.a],['i','In stock',cnt.i],['l','Running low',cnt.l],['o','Out of stock',cnt.o],['g','Low GP',cnt.g]],u.st))}
   <div class="xbar two">${cats.length>1?ddS('acat','Category','ui.alp.cat',['All',...cats].map(a=>[a,a==='All'?'All categories':a]),u.cat):''}</div>
   ${shown.length?body:`<div class="empty" style="margin:6px 22px 0">No products match.</div>`}</div>${extraModal()}`;
}

/* ===== ONE PRODUCT ===== */
function skCalc(sku){
  const s=D.skuBy.get(sku);if(!s)return null;
  const bo=skBoMap(),r=skBase(s,bo),i=r.i,X=skLoad(sku),W=skTargetWeeks(),b=bo.get(sku);
  const wh=X.wh.slice().sort((a,c)=>N(c.on_hand)-N(a.on_hand));
  const dem=N(s.q13)>0||N(s.open_qty)>0;
  let tone,head,msg;
  const sold=i.days!=null?` Last sold ${i.days}d ago.`:'';
  if(!r.act){tone='grey';head='Inactive';msg=`Marked ${esc(s.status)} in Acumatica.${r.oh>0?` ${NF(r.oh)} cases still on hand.`:''}`;}
  else if(i.out){tone='red';head='Out of stock';msg=`${r.boq>0?`${NF(r.boq)} cases are on back order${r.cust?` from ${r.cust} customer${r.cust===1?'':'s'}`:''}. `:''}It normally sells ${NF(r.wk)} cases a week.${sold}`;}
  else if(i.low){tone='amber';head='Running low';msg=`${r.cover.toFixed(1)} weeks of cover at ${NF(r.wk)} cases a week.${r.boq>0?` ${NF(r.boq)} cases are on back order.`:''}`;}
  else if(i.dormant){tone='grey';head='Dormant';msg=`No stock and no recent sales.${sold}`;}
  else if(i.slow){tone='amber';head='Not moving';msg=`${NF(r.oh)} cases worth ${J(r.val)} with no sale for ${i.days==null?'a long time':i.days+' days'}.`;}
  else if(i.over){tone='amber';head='Over-stocked';msg=`${Math.round(r.cover/4.33)} months of cover at ${NF(r.wk)} cases a week. ${J(r.val)} of stock.`;}
  else if(r.oh>0){tone='green';head='In stock';msg=r.cover==null?`${NF(r.oh)} cases on hand. No sales in the last 13 weeks.`:`${r.cover.toFixed(1)} weeks of cover at ${NF(r.wk)} cases a week.`;}
  else{tone='grey';head='No stock';msg='Nothing on hand and nothing selling.';}
  let todo;
  if(tone==='red'&&i.out)todo=`${r.cust>0?`${r.cust} customer${r.cust===1?' is':'s are'} waiting. `:''}Check when the next container lands.${r.sug>0?` Order about ${NF(r.sug)} cases to cover ${W} weeks.`:''} If it is more than two weeks away, tell the reps so they can offer a substitute.`;
  else if(i.low)todo=`Order about ${NF(r.sug)} cases to cover ${W} weeks. Check the incoming containers first.`;
  else if(i.slow||i.dormant)todo=`${skExAct({i,val:r.val,act:r.act})}. ${r.val?`${J(r.val)} is tied up in this product.`:''}`.trim();
  else if(i.over)todo=`Hold off ordering. There is more than a year of cover. Ask the reps to push it if it is tying up money.`;
  else todo=r.gpp!=null&&r.gpp<S.t.gpFloor?`Margin is under ${Math.round(S.t.gpFloor*100)}%. Check the list price against the cost.`:'Nothing to do. Stock and margin look fine.';
  const T=[],L=[],m0=D.curM,sm=D.skum.get(sku)||{};
  for(let m=1;m<=12;m++){const ty=N((sm[D.curY*100+m]||{}).rev),ly=N((sm[(D.curY-1)*100+m]||{}).rev);T.push(m<=m0?ty:null);L.push(ly);}
  const tag=m=>T[m]!=null&&L[m]>0?(T[m]/L[m]<.7?'r':T[m]/L[m]>1.15?'g':'b'):'b';
  return{r,s,i,X,W,tone,head,msg,todo,wh,bo:b,T,L,tag,m0,fell:-1,state:X.state,scope:s.c};
}
function skChart(c){
  const rows=c.X.snap;if(c.state==='loading')return'<p class="mtxt">Loading the stock history…</p>';
  if(c.state==='err')return'<p class="mtxt">Could not load the stock history.</p>';
  if(rows.length<5)return'<p class="mtxt">Stock history is only kept for key items.</p>';
  const W=590,H=130,vals=rows.map(r=>N(r.oh)),thr=c.r.wk*Number(S.t.cover),mx=Math.max(1,...vals,thr*1.1),n=rows.length;
  const xy=vals.map((v,k)=>[8+k*(W/Math.max(1,n-1)),10+H-v/mx*H]),d=xy.map((p,k)=>(k?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
  let zero='',st=null;vals.forEach((v,k)=>{if(v<=0&&st==null)st=k;if((v>0||k===n-1)&&st!=null){const e=v<=0?k:k-1;zero+=`<rect x="${8+st*(W/Math.max(1,n-1))}" y="10" width="${Math.max(3,(e-st)*(W/Math.max(1,n-1)))}" height="${H}" fill="#D63B3B" opacity=".12"/>`;st=null;}});
  const out=vals.filter(v=>v<=0).length,ty=10+H-thr/mx*H;
  let lab='',lastM=-1;rows.forEach((r,k)=>{const m=+String(r.d).slice(5,7);if(m!==lastM){lastM=m;lab+=`<text x="${xy[k][0]}" y="${H+30}" font-size="10.5" fill="#6A7694" font-family="Inter,sans-serif">${MONTHS[m-1]}</text>`;}});
  return`<div class="xchart"><div class="xleg"><span><i style="background:#3B63D4"></i>Cases on hand</span><span><i style="background:#D63B3B;opacity:.4"></i>Out of stock</span>${thr>0?`<span><i style="background:#C47A1A"></i>${S.t.cover} weeks of cover</span>`:''}</div><svg viewBox="0 0 ${W+16} ${H+36}" width="100%" role="img" aria-label="Cases on hand, last 90 days">${zero}<path d="${d} L${xy[n-1][0]} ${10+H} L8 ${10+H} Z" fill="#3B63D4" opacity=".14"/><path d="${d}" fill="none" stroke="#3B63D4" stroke-width="2.2"/>${thr>0?`<line x1="8" y1="${ty}" x2="${W+8}" y2="${ty}" stroke="#C47A1A" stroke-dasharray="4 4"/>`:''}${lab}</svg></div><p class="xnote">${out?`Out of stock on ${out} of the last ${n} days we have a record for.`:`In stock on every one of the last ${n} days we have a record for.`}</p>`;
}
function skMonthChart(c){
  const W=590,H=110,gw=W/12,mx=Math.max(1,...c.T.map(x=>x||0),...c.L.map(x=>x||0));let g='';
  for(let m=0;m<12;m++){const bw=Math.min(17,gw*.36),x=8+m*gw+(gw-bw*2-3)/2,hl=c.L[m]/mx*H,ht=(c.T[m]||0)/mx*H,t=c.tag(m),col=t==='r'?'#D63B3B':t==='g'?'#1A8F4C':'#3B63D4';
    g+=`<g><title>${MONTHS[m]}: ${c.T[m]==null?'–':J(c.T[m])} this year, ${J(c.L[m])} last year</title><rect x="${x}" y="${16+H-hl}" width="${bw}" height="${Math.max(hl,0)}" rx="3" fill="#C9D2E6"/>${c.T[m]!=null?`<rect x="${x+bw+3}" y="${16+H-Math.max(ht,1.5)}" width="${bw}" height="${Math.max(ht,1.5)}" rx="3" fill="${col}"/>`:''}<text x="${x+bw+1.5}" y="${H+32}" text-anchor="middle" font-size="10.5" fill="${m===c.m0-1?'#0D1B3E':'#6A7694'}" font-weight="${m===c.m0-1?800:500}" font-family="Inter,sans-serif">${'JFMAMJJASOND'[m]}</text></g>`;}
  return`<div class="xchart"><div class="xleg"><span><i style="background:#C9D2E6"></i>Last year</span><span><i style="background:#3B63D4"></i>This year</span></div><svg viewBox="0 0 ${W+16} ${H+40}" width="100%" role="img" aria-label="Sales by month">${g}</svg></div><p class="xnote">${MONTHS[c.m0-1]} is the month so far. Sales in J$.</p>`;
}
function skCalcBox(c){
  const r=c.r;if(!(r.cost>0))return'<p class="mtxt">No average cost on record for this product, so the price calculator is not available.</p>';
  const p0=r.list>0?r.list:Math.round(r.cost/.75*100)/100,gp0=(p0-r.cost)/p0,min=Math.floor(r.cost),max=Math.ceil(p0*1.5);
  return`<div class="xcalc" data-calc data-cost="${r.cost}" data-list="${p0}"><div class="xct"><div><small>Avg cost</small><b>${J2(r.cost)}</b></div><div><small>List price</small><b>${r.list>0?J2(r.list):'–'}</b></div><div><small>Current GP %</small><b>${r.list>0?P(gp0):'–'}</b></div></div>
   <label>New list price</label><div class="xin"><span>J$</span><input type="number" inputmode="decimal" step="0.01" min="0" value="${p0.toFixed(2)}" data-calc-price></div><input type="range" min="${min}" max="${max}" step="1" value="${Math.round(p0)}" data-calc-range aria-label="New list price">
   <label>Target GP %</label><div class="xin"><input type="number" inputmode="decimal" step="0.1" min="0" max="99" value="${(gp0*100).toFixed(1)}" data-calc-gp><span>%</span></div><div class="gpbar"><i data-calc-bar style="width:${Math.max(0,Math.min(100,gp0*200))}%"></i></div><div class="gpl"><span>0%</span><span>15%</span><span>28%</span><span>50%+</span></div>
   <div class="xct out"><div><small>New GP J$</small><b data-calc-out="gpd">${J2(p0-r.cost)}</b></div><div><small>Price change</small><b data-calc-out="pc">+J$0.00</b><em data-calc-out="pp">(+0.0%)</em></div><div><small>GP % change</small><b data-calc-out="gpc">+0.0 pts</b></div></div>
   <button type="button" class="lnk big ghostl" data-calc-reset>Reset to current list price</button></div>`;
}
function skModal(sku){
  const c=skCalc(sku);if(!c)return'';
  const r=c.r,s=c.s,col=stTone[c.tone],risky=c.i.out||c.i.low;
  const tiles=[['On hand',NF(r.oh),c.X.wh.length?`cases in ${c.X.wh.length} warehouse${c.X.wh.length===1?'':'s'}`:'cases','#3B63D4'],['Selling a week',NF(r.wk),'average of the last 13 weeks','#7A4BC4'],
    ['Cover',r.cover==null?'–':r.cover.toFixed(1)+' wks',`low is under ${S.t.cover} weeks`,r.i.out||r.i.low?'#D63B3B':'#1A8F4C'],
    r.sug>0?['Suggest ordering',NF(r.sug),`cases, enough for ${c.W} weeks`,'#C47A1A']:['Stock value',r.val?J(r.val):'–','at average cost','#C47A1A']];
  const whB=c.state==='loading'?'<p class="mtxt">Loading the warehouses…</p>':c.state==='err'?'<p class="mtxt">Could not load the warehouses.</p>':!c.wh.length?'<p class="mtxt">Nothing on hand in any warehouse.</p>':
    `<div class="xboxi"><div class="xsp xwh h"><span>Warehouse</span><span class="n">On hand</span><span class="n">Available</span></div>${c.wh.map(w=>`<div class="xsp xwh"><span><b>${esc(w.wh_name||w.wh)}</b></span><span class="n"><b>${NF(w.on_hand)}</b></span><span class="n">${NF(w.available)}</span></div>`).join('')}</div>`;
  const waitRows=c.bo?c.bo.rows.slice().sort((a,b)=>String(a.dt).localeCompare(String(b.dt))):[];
  const waitB=waitRows.length?`<h5>Who is waiting</h5><div class="xboxi"><div class="xsp xwt h"><span>Customer</span><span>Rep</span><span class="n">Cases</span><span class="n">Waiting</span></div>${waitRows.slice(0,8).map(l=>`<div class="xsp xwt"><span class="nm"><b>${esc(tc(l.cn))}</b><small>${esc(l.ord)}</small></span><span>${esc(l.rep||'–')}</span><span class="n"><b>${NF(l.q)}</b></span><span class="n">${l.dt?daysBetween(String(l.dt).slice(0,10),D.max)+'d':'–'}</span></div>`).join('')}</div>${waitRows.length>8?`<p class="xnote">+ ${waitRows.length-8} more on the Orders tab.</p>`:''}`:'';
  const pStock=`<h5>Stock level, last 90 days</h5>${skChart(c)}`,pWh=`<h5>Where it sits</h5>${whB}`,pWait=waitB,pSales=`<h5>Sales by month</h5>${skMonthChart(c)}`,pCalc=`<h5>Price and margin</h5>${skCalcBox(c)}`;
  /* opened from All products the price calculator comes first; from Reorder and Excess stock the stock picture does */
  const parts=curSeg('stock')==='all'?[pCalc,pWh,pStock,pWait,pSales]:[pStock,pWh,pWait,pSales,pCalc];
  const id='sk|'+sku,note=NOTES()[id]||'';
  return`<div class="mback"><div class="modal wide" role="dialog" aria-modal="true" aria-label="${esc(r.n)}" style="--ftc:${col}"><div class="mhd"><span class="ti xti" style="background:${hcol(r.n)}">${esc(ini(r.n))}</span><div class="mht"><div class="mtags"><span class="ty">Product</span></div><h3>${esc(r.n)}</h3><div class="xrep">${esc(r.c)} · ${esc(sku)} · ${esc(s.status||'Active')}</div></div><div class="mam"><small>${risky?'Sales at risk a week':'Stock value'}</small><b class="${risky?'dn':''}">${risky?J(r.risk):r.val?J(r.val):'–'}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd st"><div class="mcol"><div class="xalert ${c.tone}"><i aria-hidden="true">${c.tone==='green'?'✓':'!'}</i><div><b>${esc(c.head)}.</b> ${c.msg}</div></div>
    <div class="xtiles">${tiles.map(([l,v,sb,cc])=>`<div style="--tc:${cc}"><small>${l}</small><b>${v}</b><em>${sb}</em></div>`).join('')}</div>
    ${parts.join('')}</div>
    <div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${esc(c.todo)}</p><h5>Your notes</h5><textarea class="mnote" data-note="${esc(id)}" placeholder="Add a note, for example the container number or who you spoke to">${esc(note)}</textarea>
     <div class="xbtns"><button type="button" class="lnk big" data-sendsk="${esc(sku)}">Send to rep</button><button type="button" class="lnk big ghostl" data-copysk="${esc(sku)}">Copy as text</button></div><small class="mhint">Sends a picture with the stock and price. Attach it in WhatsApp for the rep.</small></div></div></div></div>`;
}
/* the price calculator: typing in one box moves the others, without redrawing the pop-up */
(function(){
  const fm=n=>'J$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  function upd(box,price){
    const cost=+box.dataset.cost,list=+box.dataset.list,q=s=>box.querySelector(s);
    const gp=price>0?(price-cost)/price:0,gp0=(list-cost)/list,pc=price-list,pp=list>0?pc/list:0,gc=(gp-gp0)*100;
    q('[data-calc-bar]').style.width=Math.max(0,Math.min(100,gp*200))+'%';
    const set=(k,t,cls)=>{const e=q(`[data-calc-out="${k}"]`);e.textContent=t;if(cls!=null)e.className=cls;};
    set('gpd',(price-cost<0?'−':'')+fm(price-cost),price-cost<0?'dn':'');
    set('pc',(pc<0?'−':'+')+fm(pc),pc<0?'dn':pc>0?'up':'');set('pp',`(${pp<0?'−':'+'}${Math.abs(pp*100).toFixed(1)}%)`);
    set('gpc',(gc<0?'−':'+')+Math.abs(gc).toFixed(1)+' pts',gc<0?'dn':gc>0?'up':'');
  }
  document.addEventListener('input',e=>{
    const t=e.target,box=t.closest&&t.closest('[data-calc]');if(!box)return;const cost=+box.dataset.cost;let price;
    if(t.hasAttribute('data-calc-price')){price=parseFloat(t.value);if(!(price>0))return;box.querySelector('[data-calc-gp]').value=((price-cost)/price*100).toFixed(1);}
    else if(t.hasAttribute('data-calc-range')){price=parseFloat(t.value);box.querySelector('[data-calc-price]').value=price.toFixed(2);box.querySelector('[data-calc-gp]').value=((price-cost)/price*100).toFixed(1);}
    else if(t.hasAttribute('data-calc-gp')){const g=parseFloat(t.value);if(!(g>=0&&g<99))return;price=cost/(1-g/100);box.querySelector('[data-calc-price]').value=price.toFixed(2);}
    else return;
    const rg=box.querySelector('[data-calc-range]');rg.value=Math.min(+rg.max,Math.max(+rg.min,Math.round(price)));
    upd(box,price);
  });
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-calc-reset]');if(!b)return;const box=b.closest('[data-calc]'),list=+box.dataset.list,cost=+box.dataset.cost;
    box.querySelector('[data-calc-price]').value=list.toFixed(2);box.querySelector('[data-calc-range]').value=Math.round(list);box.querySelector('[data-calc-gp]').value=((list-cost)/list*100).toFixed(1);upd(box,list);});
})();
/* ---------- text and picture to send ---------- */
const skText=sku=>{const c=skCalc(sku);if(!c)return'';const r=c.r,L=[];
  L.push(`*${r.n}* (${r.c} · ${sku}): ${c.head}`);
  L.push(`On hand ${NF(r.oh)} cases${c.wh.length?' ('+c.wh.slice(0,3).map(w=>`${w.wh_name||w.wh} ${NF(w.on_hand)}`).join(', ')+')':''}. Selling ${NF(r.wk)} a week${r.cover==null?'':`, ${r.cover.toFixed(1)} weeks of cover`}.`);
  if(r.boq>0)L.push(`Back orders: ${NF(r.boq)} cases from ${r.cust} customer${r.cust===1?'':'s'}.`);
  if(r.list>0)L.push(`List price ${J2(r.list)}${r.gpp==null?'':`, margin ${P(r.gpp)}`}.`);
  L.push(c.todo);return L.join('\n');};
function skSvg(sku){
  const c=skCalc(sku);if(!c)return null;const r=c.r;
  const W=640,FONT="'Helvetica Neue',Helvetica,Arial,sans-serif",col=stTone[c.tone],dark=mixHex(col,'#0D1B3E',.38);
  const AL={red:['#FDECEC','#8E2424'],amber:['#FCF1DF','#7C4B0A'],green:['#E6F5EC','#14602F'],blue:['#E5EEFD','#23499E'],grey:['#EEF0F4','#44506B']}[c.tone];
  const T=(xx,yy,txt,sz,fill,wt,anchor,op)=>`<text x="${xx}" y="${yy}" font-size="${sz}" fill="${fill}" font-weight="${wt||400}" text-anchor="${anchor||'start'}" ${op?`fill-opacity="${op}"`:''} font-family="${FONT}">${esc(txt)}</text>`;
  const risky=c.i.out||c.i.low;
  let out=`<defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
  out+=`<rect width="${W}" height="140" fill="url(#hg)"/><circle cx="62" cy="58" r="27" fill="#fff" fill-opacity=".22"/>`+T(62,64,ini(r.n),17,'#fff',800,'middle')
   +T(104,54,cap(r.n,32),r.n.length>22?20:25,'#fff',800)+T(104,76,`STOCK BRIEF · ${fmtD(D.max).toUpperCase()}`,11,'#fff',700,'start',.85)+T(104,96,cap(`${r.c} · ${r.sku}`,52),12,'#fff',500,'start',.85);
  const hw=Math.max(80,c.head.length*8+26);out+=`<rect x="${W-32-hw}" y="28" width="${hw}" height="26" rx="13" fill="#fff"/>`+T(W-32-hw/2,45,c.head.toUpperCase(),11,col,800,'middle');
  out+=T(W-32,96,risky?J(r.risk):r.val?J(r.val):'–',30,'#fff',800,'end')+T(W-32,116,risky?'sales at risk a week':'stock value',12,'#fff',600,'end',.88);
  let y=158;const lines=wrapT(`${c.head}. ${c.msg.replace(/<[^>]+>/g,'')}`,78);
  out+=`<rect x="32" y="${y}" width="${W-64}" height="${16+lines.length*18}" rx="12" fill="${AL[0]}"/>`+lines.map((t,i)=>T(46,y+24+i*18,t,12.5,AL[1],i?500:700)).join('');y+=16+lines.length*18+12;
  const tiles=[['ON HAND',NF(r.oh),'cases','#3B63D4'],['SELLING A WEEK',NF(r.wk),'cases','#7A4BC4'],['COVER',r.cover==null?'–':r.cover.toFixed(1)+' wks','','#C47A1A'],['LIST PRICE',r.list>0?J2(r.list):'–',r.gpp==null?'':`GP ${P(r.gpp)}`,'#1A8F4C']],tw=(W-64-36)/4;
  tiles.forEach(([l,v,sb,cc],i)=>{const xx=32+i*(tw+12);out+=`<rect x="${xx}" y="${y}" width="${tw}" height="84" rx="14" fill="${cc}"/>`+T(xx+12,y+24,l,10,'#fff',700,'start',.88)+T(xx+12,y+54,v,v.length>8?17:21,'#fff',800)+T(xx+12,y+72,sb,10.5,'#fff',500,'start',.88);});
  y+=84+10;
  const sec=(title,color)=>{y+=14;const s=`<rect x="32" y="${y}" width="4" height="14" rx="2" fill="${color}"/>`+T(44,y+11,title,11,'#6B7894',800)+`<rect x="32" y="${y+22}" width="${W-64}" height="1" fill="#E3E9F4"/>`;y+=28;return s;};
  const row=(t,sub,v,vc)=>{let s=T(32,y+20,cap(t,40),14.5,'#1A2340',700)+T(W-32,y+20,v,14.5,vc,800,'end');if(sub)s+=T(32,y+37,cap(sub,64),11,'#6B7894',500);y+=sub?46:34;return s;};
  if(c.wh.length){out+=sec('WHERE IT SITS',col);c.wh.slice(0,5).forEach(w=>{out+=row(w.wh_name||w.wh,'',NF(w.on_hand)+' cases','#1A2340');});}
  const wr=c.bo?c.bo.rows.slice(0,6):[];
  if(wr.length){out+=sec('CUSTOMERS WAITING','#C47A1A');wr.forEach(l=>{out+=row(tc(l.cn),`${l.rep||'No rep'} · ${l.ord}`,NF(l.q)+' cases','#C23030');});}
  out+=sec('WHAT TO DO','#0D1B3E');const tl=wrapT(c.todo,80);out+=`<rect x="32" y="${y-4}" width="${W-64}" height="${16+tl.length*18}" rx="12" fill="#F4F7FC"/>`+tl.map((t,i)=>T(46,y+18+i*18,t,13,'#1A2340',500)).join('');y+=16+tl.length*18+8;
  y+=14;out+=`<rect y="${y}" width="${W}" height="46" fill="#F4F7FC"/>`+T(32,y+28,'Stock at the last sync. Pace is the last 13 weeks.',11,'#6B7894',500)+T(W-32,y+28,'DFL IMPORTERS',11,'#0D1B3E',800,'end');y+=46;
  return{svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}"><rect width="${W}" height="${y}" fill="#FFFFFF"/>${out}</svg>`,w:W,h:y};
}
async function skPng(sku){
  const X=skLoad(sku);if(X.state==='loading'){toast('Still loading this product. Try again in a moment.');return;}
  const s=skSvg(sku);if(!s)return;const c=skCalc(sku);
  await svgPng(s.svg,s.w,s.h,`${c.r.n.replace(/[^A-Za-z0-9]+/g,'-')}-stock-${D.max}.png`,`${c.r.n} stock`);
}
