/* ---------- PENETRATION: how many stores buy each product, this year against last year ---------- */
/* One row per product, area and segment comes from cmd_prod_pen (read the first time the tab opens). A buyer is a store with at least
   J$1,000 of the product in the period. One product's stores are read from cmd_cust_sku when its pop-up opens. */
const NF=n=>Math.round(N(n)).toLocaleString('en-US');
const segOk=(seg,v)=>v==='all'||(v==='kc'?(seg==='Key'||seg==='Chain'):seg===v);
function penLoad(){
  if(PEN.state!=='idle')return;
  PEN.state='loading';
  Promise.all([rest('cmd_prod_pen','select=*'),rest('cmd_store_pen','select=*').catch(()=>[])]).then(([a,b])=>{PEN.rows=a.filter(r=>skuOk(r.sku));PEN.sp=b;PEN.state='ok';}).catch(()=>{PEN.state='err';})
    .finally(()=>{if(S.tab==='sales'&&curSeg('sales')==='pnt'||/^(pn|sc|st)\|/.test(String(UI.modal||'')))render();});
}
function penLoadSku(sku){
  const k='p|'+sku;if(STC[k])return STC[k];
  const o=STC[k]={state:'loading',rows:[]};
  rest('cmd_cust_sku','select=*&sku=eq.'+encodeURIComponent(sku)).then(a=>{o.rows=a.filter(r=>r.sku===sku&&!D.inactC.has(r.cid));o.state='ok';}).catch(()=>{o.state='err';})
    .finally(()=>{if(String(UI.modal||'').split('|')[1]===sku||(S.tab==='sales'&&curSeg('sales')==='pnt'&&UI.pn.view==='r'&&UI.pn.rprod===sku))render();});
  return o;
}
/* growing or losing stores, or the same stores ordering less? [pill colour, label, filter key] */
function penStatus(b1,b0,a1,a0){
  if(b0<=0)return b1>0?['n','New','n']:null;
  if(b1<=0)return['d','Losing stores','l'];
  const db=b1-b0,rb=db/b0,ra=a0>0?a1/a0-1:0;
  if(db<=-2&&rb<=-.1)return['d','Losing stores','l'];
  if(db>=2&&rb>=.1)return['g','Gaining stores','g'];
  if(ra<=-.1)return['d','Smaller orders','o'];
  return['s','Steady','s'];
}
function penAgg(){ // totals per product under the current filters, and the stores that buy anything in each category
  const u=UI.pn,cs=new Set(scopeCats()),m=new Map(),den=new Map();
  D.cust.forEach(r=>{if(!cs.has(r.c)||(u.area!=='All'&&(r.area||'Unassigned')!==u.area)||!segOk(r.seg,u.seg))return;
    const o=den.get(r.c)||den.set(r.c,{y:new Set(),l:new Set()}).get(r.c);if(N(r.ytd)>0)o.y.add(r.cid);if(N(r.lytd)>0)o.l.add(r.cid);});
  PEN.rows.forEach(r=>{if(!cs.has(r.c)||(u.area!=='All'&&(r.area||'Unassigned')!==u.area)||!segOk(r.seg,u.seg))return;
    const x=m.get(r.sku)||m.set(r.sku,{sku:r.sku,c:r.c,b1:0,b0:0,a1:0,a0:0,q1:0,q0:0}).get(r.sku);
    x.b1+=N(r.b1);x.b0+=N(r.b0);x.a1+=N(r.a1);x.a0+=N(r.a0);x.q1+=N(r.q1);x.q0+=N(r.q0);});
  return{m,den};
}
function penRows(){
  const{m,den}=penAgg(),out=[];
  m.forEach(x=>{if(Math.max(x.a1,x.a0)<100000)return;const st=penStatus(x.b1,x.b0,x.a1,x.a0);if(!st)return;
    const s=D.skuBy.get(x.sku),dn=den.get(x.c)||{y:new Set(),l:new Set()};
    out.push({...x,n:s?shortName(s.d):x.sku,full:s?s.d:x.sku,sk:st[0],st:st[1],fk:st[2],db:x.b1-x.b0,den:dn.y.size,pen:dn.y.size?Math.min(1,x.b1/dn.y.size):null,pen0:dn.l.size?Math.min(1,x.b0/dn.l.size):null,
      ac:x.a0>0?x.a1/x.a0-1:null,qc:x.q0>0?x.q1/x.q0-1:null});});
  return out;
}
const PNK={l:'Losing stores',g:'Gaining stores',o:'Smaller orders',s:'Steady',n:'New'};
function vPenet(){
  penLoad();
  const u=UI.pn,head=`<header><div class="ht">${hic('#2FA3B8','sales')}<div><h2>Penetration</h2><p>How many stores buy each product, this year against last year. Tap a product to see who stopped and who to ask.</p></div></div></header>`;
  if(PEN.state==='err')return`<div class="hcard sal xpage" style="--acc:#2FA3B8">${head}<div class="empty" style="margin:6px 22px 0">Could not read the penetration numbers. Try Refresh.</div></div>${extraModal()}`;
  if(PEN.state!=='ok')return`<div class="hcard sal xpage" style="--acc:#2FA3B8">${head}<div class="empty" style="margin:6px 22px 0">Loading the product detail…</div></div>${extraModal()}`;
  if(u.view==='s')return vPenStore(head);
  if(u.view==='r')return vPenRep(head);
  const cats=scopeCats(),areas=['All',...[...new Set(PEN.rows.filter(r=>cats.includes(r.c)).map(r=>r.area||'Unassigned'))].sort()];
  let rows=penRows();if(u.cat!=='All'&&cats.includes(u.cat))rows=rows.filter(r=>r.c===u.cat);
  rows=rows.filter(r=>qmatch(u.q,r.sku,r.n,r.c));
  const cnt={a:rows.length};Object.keys(PNK).forEach(k=>cnt[k]=rows.filter(r=>r.fk===k).length);
  const shown=rows.filter(r=>u.st==='all'||r.fk===u.st);
  const DEFS={k:'db',d:1},RK={l:0,d:1,s:2,g:3,n:4};
  const sorted=sortRows(shown,'pn',DEFS,(x,k)=>({n:lc(x.n),st:RK[x.sk]*10+(x.fk==='o'?1:0),b1:x.b1,db:x.db,b0:x.b0,pen:x.pen==null?-1:x.pen,q:x.q1,a:x.a1})[k]);
  const key='pen',vis=UI.all[key]?sorted:sorted.slice(0,25);
  const losing=shown.filter(r=>r.fk==='l').length,cs2=new Set(u.cat!=='All'&&cats.includes(u.cat)?[u.cat]:cats),sy=new Set(),sl=new Set();
  D.custAll.forEach(r=>{if(!cs2.has(r.c)||(u.area!=='All'&&(r.area||'Unassigned')!==u.area)||!segOk(r.seg,u.seg))return;if(N(r.ytd)>0)sy.add(r.cid);if(N(r.lytd)>0)sl.add(r.cid);});
  const th=(k,l,cls,num)=>`<span class="${cls||''}">${xth('pn',k,l,DEFS,num)}</span>`;
  const hdr=`<div class="xr xr2p h">${th('n','Product')}${th('st','Status','c')}${th('db','Buyers','n',1)}${th('b0','Last year','n',1)}${th('pen','Penetration','n',1)}${th('q','Cases','n',1)}${th('a','Sales','n',1)}</div>`;
  const row=r=>`<div class="xr xr2p" role="button" tabindex="0" data-open="pn|${esc(r.sku)}"><span class="nm"><b title="${esc(r.full)}">${esc(r.n)}</b><small>${esc(r.sku)} · ${esc(r.c)}</small></span><span class="c">${xpill(r.sk,r.st)}</span><span class="n"><b>${r.b1}</b><small class="${cl(r.db)}">${r.db?(r.db>0?'+':'−')+Math.abs(r.db):'no change'}</small></span><span class="n">${r.b0||'–'}</span><span class="n">${r.pen==null?'–':`<b>${Math.round(r.pen*100)}%</b><small>${r.pen0==null?'':'was '+Math.round(r.pen0*100)+'%'}</small><span class="pbar"><i style="width:${Math.round(r.pen*100)}%;background:${r.sk==='d'?'#D63B3B':r.sk==='g'?'#1A8F4C':'#3B63D4'}"></i></span>`}</span><span class="n"><b>${NF(r.q1)}</b><small>${r.q0>0?`<span class="${cl(r.qc)}">${SP(r.qc)}</span> on ${NF(r.q0)}`:'new'}</small></span><span class="n"><b>${J(r.a1)}</b><small>${r.a0>0?`<span class="${cl(r.ac)}">${SP(r.ac)}</span> on ${J(r.a0)}`:'New'}</small></span></div>`;
  const sub=[u.cat==='All'?(cats.length>1?'All categories':cats[0]):u.cat,u.area==='All'?'All areas':tc(u.area)].join(' · ');
  const body=`<div class="xbox"><div class="xvh" style="--cc:#1E8CA3"><span class="vi">PN</span><div><h3>All products</h3><p>${esc(sub)}</p></div><div class="xr2 xl"><span><small>Stores buying this year</small><b>${NF(sy.size)}</b><em>bought anything</em></span><span><small>Last year</small><b>${NF(sl.size)}</b><em>same period</em></span><span><small>Change</small><b class="${cl(sy.size-sl.size)}">${sy.size-sl.size>0?'+':sy.size-sl.size<0?'−':''}${NF(Math.abs(sy.size-sl.size))}</b><em>stores</em></span><span><small>Products losing stores</small><b>${losing}</b><em>of ${shown.length} products</em></span></div></div><div class="xscroll">${hdr}${vis.map(row).join('')}</div>${sorted.length>25?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${sorted.length} products`}</button></div>`:''}<p class="xnote" style="padding:10px 20px">The numbers in the banner are stores, each counted once however many products they buy. A product's buyers are stores with at least J$1K of that product. Penetration is buyers as a share of the stores that buy anything in that category. Cases are the cases sold. All year to date against the same period last year. Products under J$100K are left out.</p></div>`;
  return`<div class="hcard sal xpage" style="--acc:#2FA3B8">${head}
   ${xbar(xseg('ui.pn.view',[['p','By product'],['s','By store'],['r','By rep']],u.view),search('pn_q',u.q,'Search product'),xseg('ui.pn.st',[['all','All',cnt.a],['l','Losing stores',cnt.l],['g','Gaining stores',cnt.g],['o','Smaller orders',cnt.o],['n','New',cnt.n]],u.st))}
   <div class="xbar two">${cats.length>1?ddS('pcat','Category','ui.pn.cat',['All',...cats].map(a=>[a,a==='All'?'All categories':a]),u.cat):''}${ddS('parea','Area','ui.pn.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area)}${ddS('pseg','Who','ui.pn.seg',[['all','All customers'],['kc','Key + Chain'],['Key','Key only'],['Chain','Chain only']],u.seg)}</div>
   ${shown.length?body:`<div class="empty" style="margin:6px 22px 0">No products match.</div>`}</div>${extraModal()}`;
}
/* ---------- one product: who stopped, who still buys, who to ask ---------- */
function penCalc(sku){
  const cs=new Set(scopeCats()),u=UI.pn,{m,den}=penAgg();let x=m.get(sku);if(!x){const s0=D.skuBy.get(sku);if(!s0)return null;x={sku,c:s0.c,b1:0,b0:0,a1:N(s0.ytd_rev),a0:N(s0.ly_rev),q1:N(s0.ytd_qty),q0:0,synth:1};} // a product that is not in the penetration list: build its buyer counts from its own stores
 
  const s=D.skuBy.get(sku),n=s?shortName(s.d):sku,dn=den.get(x.c)||{y:new Set(),l:new Set()};
  const X=penLoadSku(sku),ok=X.state==='ok';
  const CU=new Map();D.cust.forEach(r=>{if(!CU.has(r.cid))CU.set(r.cid,r);});
  const area=a=>u.area==='All'||(a||'Unassigned')===u.area;
  const rows=ok?X.rows.filter(r=>cs.has(r.c)).map(r=>{const c=CU.get(r.cid)||{};return{cid:r.cid,n:tc(c.cn||r.cid),rep:c.rep||'',area:c.area||'Unassigned',seg:c.seg||'',y:N(r.ytd),l:N(r.lytd),last:r.last_sale||'',avg:0};}).filter(r=>area(r.area)&&segOk(r.seg,u.seg)):[];
  if(x.synth&&ok){x.b1=rows.filter(r=>r.y>=1000).length;x.b0=rows.filter(r=>r.l>=1000).length;}
  const st=penStatus(x.b1,x.b0,x.a1,x.a0)||['s','Steady','s'];
  const stop=rows.filter(r=>r.l>=1000&&r.y<1000),still=rows.filter(r=>r.l>=1000&&r.y>=1000),neu=rows.filter(r=>r.y>=1000&&r.l<1000);
  const lastBy=new Map(rows.map(r=>[r.cid,r.last]));
  const nyb=D.ny.filter(r=>r.inventory_id===sku&&cs.has(r.c)).map(r=>{const c=CU.get(r.customer_id)||{};return{cid:r.customer_id,n:tc(r.customer_name||c.cn||r.customer_id),rep:c.rep||'',area:r.area||c.area||'Unassigned',seg:c.seg||'',y:0,l:0,last:lastBy.get(r.customer_id)||r.last_purchase_date||'',avg:N(r.ytd_avg_rev)};}).filter(r=>area(r.area)&&segOk(r.seg,u.seg));
  const sum=(a,f)=>a.reduce((t,r)=>t+f(r),0),dStop=sum(stop,r=>r.y-r.l),dStill=sum(still,r=>r.y-r.l),dNew=sum(neu,r=>r.y-r.l);
  const db=x.b1-x.b0,ac=x.a0>0?x.a1/x.a0-1:null,stillRel=sum(still,r=>r.l)>0?dStill/sum(still,r=>r.l):0;
  const top=stop.slice().sort((a,b)=>b.l-a.l).slice(0,3).map(r=>r.n),names=top.join(', ');
  let msg;
  if(st[2]==='l')msg=`${stop.length||x.b0-x.b1} stores that bought this last year have not bought it this year. ${stillRel<-.05?'The stores still buying are ordering less each.':'The stores still buying are ordering about the same.'}`;
  else if(st[2]==='o')msg=`About the same stores are buying it, but sales are down ${pcs(ac)}. Each store is ordering less.`;
  else if(st[2]==='g')msg=`${neu.length||x.b1-x.b0} more stores are buying this than last year.${stop.length?` ${stop.length} stopped.`:''}`;
  else if(st[2]==='n')msg=`New this year. ${x.b1} stores have bought it so far.`;
  else msg='About the same stores are buying it as last year.';
  let todo;
  if(st[2]==='l')todo=`${stop.length||x.b0-x.b1} stores stopped buying this. Ask the reps to check the biggest first${names?` (${names})`:''}: find out whether they changed to another product or stopped selling it.`;
  else if(st[2]==='o')todo='The same stores are still buying, but less each. Ask the reps whether these stores are overstocked or moved part of the volume to another brand.';
  else if(st[2]==='g')todo='More stores are buying this. Find out what is working and see whether the reps can open it in more stores.';
  else if(st[2]==='n')todo='A new product. Ask the reps to offer it to more stores this week.';
  else todo='Nothing urgent. Ask the reps to offer it to stores that do not buy it yet.';
  if(nyb.length)todo+=` ${nyb.length} store${nyb.length===1?'':'s'} that usually buy it have not bought it this month.`;
  return{x,n,sku,st,ok,state:X.state,db,ac,den:dn.y.size,pen:dn.y.size?Math.min(1,x.b1/dn.y.size):null,pen0:dn.l.size?Math.min(1,x.b0/dn.l.size):null,stop,still,neu,nyb,dStop,dStill,dNew,msg,todo,names,
    scope:u.area==='All'?'All areas':tc(u.area)};
}
const PNT={l:'d',g:'g',o:'d',s:'s',n:'n'};
const penTone=c=>({d:'red',g:'green',s:'grey',n:'blue'})[c.st[0]];
function penModal(sku){
  const c=penCalc(sku);if(!c)return'';
  const x=c.x,col=stTone[penTone(c)],tab=UI.pnt||'stop',s=D.skuBy.get(sku);
  const amt=c.db?`${c.db>0?'+':'−'}${Math.abs(c.db)} stores`:SJ(x.a1-x.a0),lab=c.db<0?'Fewer stores buying than last year':c.db>0?'More stores buying than last year':'Sales against last year',dn=c.db<0;
  const tiles=[['Buyers this year',String(x.b1),`vs ${x.b0} last year`,'#3B63D4'],['Change',amt,c.x.b0>0?`${c.db<0?'down':c.db>0?'up':'same'} ${c.db?pcs(c.db/x.b0):''} vs last year`.replace('  ',' '):'new this year',c.db<0?'#D63B3B':c.db>0?'#1A8F4C':'#6B7894'],
    ['Penetration',c.pen==null?'–':Math.round(c.pen*100)+'%',`of ${c.den} ${x.c} stores${c.pen0==null?'':' · was '+Math.round(c.pen0*100)+'%'}`,'#7A4BC4'],['Cases',NF(x.q1),x.q0>0?`vs ${NF(x.q0)} last year`:'new this year','#C47A1A']];
  const ws=[['Stores that stopped',`${c.stop.length} store${c.stop.length===1?'':'s'}, bought ${J(c.stop.reduce((t,r)=>t+r.l,0))} last year`,c.dStop],['Stores still buying',`${c.still.length} store${c.still.length===1?'':'s'}${c.dStill<0?', each ordering a little less':''}`,c.dStill],['New stores',`${c.neu.length} store${c.neu.length===1?'':'s'} that did not buy last year`,c.dNew]],mx=Math.max(1,...ws.map(w=>Math.abs(w[2])));
  const why=c.state==='loading'?'<p class="mtxt">Loading the stores…</p>':c.state==='err'?'<p class="mtxt">Could not load the stores. Close this and try again.</p>':
   `<div class="xboxi pwhy">${ws.map(([t,sb,v])=>`<div class="wr"><span><b>${t}</b><small>${esc(sb)}</small></span><span style="display:block"><i class="pb" style="display:block;width:${Math.max(2,Math.abs(v)/mx*100)}%;background:${v<0?'#D63B3B':'#1A8F4C'}"></i></span><span class="v ${cl(v)}">${SJ(v)}</span></div>`).join('')}</div><p class="xnote">Year to date ${J(x.a1)} against ${J(x.a0)} last year${x.a1-x.a0?`, ${x.a1<x.a0?'down':'up'} ${J(Math.abs(x.a1-x.a0))}`:''}.</p>`;
  const TABS={stop:c.stop,nyb:c.nyb,still:c.still,new:c.neu};
  const CFG={stop:['Last bought','Last year',r=>dAgoL(r.last),r=>J(r.l),r=>r.last||'',r=>r.l],nyb:['Last bought','Usually a month',r=>r.last?dAgoL(r.last):'–',r=>J(r.avg),r=>r.last||'',r=>r.avg],still:['This year','Last year',r=>J(r.y),r=>J(r.l),r=>r.y,r=>r.l],new:['Last bought','This year',r=>dAgoL(r.last),r=>J(r.y),r=>r.last||'',r=>r.y]}[tab];
  const DEF={k:'c4',d:-1},key='pnl',list=sortRows(TABS[tab],'pnl',DEF,(r,k)=>({n:lc(r.n),rep:lc(r.rep),c3:CFG[4](r),c4:CFG[5](r)})[k]),vis=UI.all[key]?list:list.slice(0,8);
  const lrow=r=>`<div class="xsp xpl"><span class="nm"><b title="${esc(r.n)}">${esc(r.n)}</b><small>${esc(tc(r.area))} · ${esc(r.cid)}</small></span><span>${esc(r.rep||'–')}</span><span class="n">${CFG[2](r)}</span><span class="n"><b>${CFG[3](r)}</b></span></div>`;
  const who=c.state==='loading'?'':`${xseg('ui.pnt',[['stop','Stopped buying',c.stop.length],['nyb','Not yet bought',c.nyb.length],['still','Still buying',c.still.length],['new','New',c.neu.length]],tab)}<div class="xboxi" style="margin-top:10px"><div class="xsp xpl h"><span>${xth('pnl','n','Store',DEF)}</span><span>${xth('pnl','rep','Rep',DEF)}</span><span class="n">${xth('pnl','c3',CFG[0],DEF,1)}</span><span class="n">${xth('pnl','c4',CFG[1],DEF,1)}</span></div>${vis.length?vis.map(lrow).join(''):'<div class="xsp xpl"><span>No stores here.</span></div>'}${list.length>8?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${list.length} stores`}</button></div>`:''}</div>`;
  const id='pn|'+sku,note=NOTES()[id]||'';
  return`<div class="mback"><div class="modal wide" role="dialog" aria-modal="true" aria-label="${esc(c.n)}" style="--ftc:${col}"><div class="mhd"><span class="ti xti" style="background:${hcol(c.n)}">${esc(ini(c.n))}</span><div class="mht"><div class="mtags"><span class="ty">Product</span></div><h3>${esc(c.n)}</h3><div class="xrep">${esc(x.c)} · ${esc(sku)} · ${esc(c.scope)}</div></div><div class="mam"><small>${lab}</small><b class="${dn?'dn':c.db>0?'up':''}">${amt}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd st"><div class="mcol"><div class="xalert ${penTone(c)}"><i aria-hidden="true">${c.st[0]==='g'||c.st[0]==='n'?'↑':'!'}</i><div><b>${esc(c.st[1])}.</b> ${esc(c.msg)}</div></div>
    <div class="xtiles">${tiles.map(([l,v,sb,cc])=>`<div style="--tc:${cc}"><small>${l}</small><b>${v}</b><em>${sb||'&nbsp;'}</em></div>`).join('')}</div>
    <h5>Why sales moved</h5>${why}
    <h5>Who to ask</h5>${who}</div>
    <div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${esc(c.todo)}</p><h5>Your notes</h5><textarea class="mnote" data-note="${esc(id)}" placeholder="Add a note, for example which stores you chased and what they said">${esc(note)}</textarea>
     <div class="xbtns"><button type="button" class="lnk big" data-sendpn="${esc(sku)}">Send to rep</button><button type="button" class="lnk big ghostl" data-copypn="${esc(sku)}">Copy as text</button></div><small class="mhint">Sends a picture with the stores for each rep to call.</small></div></div></div></div>`;
}
/* stores worth a call: the ones that stopped, else the ones not yet bought this month, else the biggest still buying */
function penCall(c){const a=c.stop.length?c.stop.slice().sort((p,q)=>q.l-p.l).map(r=>({...r,v:r.l,sub:`bought ${J(r.l)} last year`})):c.nyb.length?c.nyb.slice().sort((p,q)=>q.avg-p.avg).map(r=>({...r,v:r.avg,sub:`usually ${J(r.avg)} a month`})):[];return a;}
const penText=sku=>{const c=penCalc(sku);if(!c)return'';const x=c.x,L=[];
  L.push(`*${c.n}* (${x.c} · ${sku}): ${c.st[1]}`);
  L.push(`Buyers: ${x.b1} this year against ${x.b0} last year${c.db?` (${c.db>0?'+':'−'}${Math.abs(c.db)} stores)`:''}.${c.pen==null?'':` Penetration ${Math.round(c.pen*100)}%${c.pen0==null?'':` (was ${Math.round(c.pen0*100)}%)`}.`}`);
  L.push(`Sales: ${J(x.a1)} against ${J(x.a0)} last year${c.ac==null?'':` (${SP(c.ac)})`}.`);
  const call=penCall(c).slice(0,8);if(call.length)L.push((c.stop.length?'Stopped buying: ':'Not yet bought this month: ')+call.map(r=>`${r.n}${r.rep?' ('+r.rep+')':''}`).join('; ')+'.');
  L.push(c.todo);return L.join('\n');};
function penSvg(sku){
  const c=penCalc(sku);if(!c)return null;
  const x=c.x,W=640,FONT="'Helvetica Neue',Helvetica,Arial,sans-serif",col=stTone[penTone(c)],dark=mixHex(col,'#0D1B3E',.38);
  const AL={red:['#FDECEC','#8E2424'],amber:['#FCF1DF','#7C4B0A'],green:['#E6F5EC','#14602F'],blue:['#E5EEFD','#23499E'],grey:['#EEF0F4','#44506B']}[penTone(c)];
  const T=(xx,yy,txt,sz,fill,wt,anchor,op)=>`<text x="${xx}" y="${yy}" font-size="${sz}" fill="${fill}" font-weight="${wt||400}" text-anchor="${anchor||'start'}" ${op?`fill-opacity="${op}"`:''} font-family="${FONT}">${esc(txt)}</text>`;
  const amt=c.db?`${Math.abs(c.db)} stores`:J(Math.abs(x.a1-x.a0)),lab=c.db<0?'fewer stores buying than last year':c.db>0?'more stores buying than last year':'sales against last year';
  let out=`<defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
  out+=`<rect width="${W}" height="140" fill="url(#hg)"/><circle cx="62" cy="58" r="27" fill="#fff" fill-opacity=".22"/>`+T(62,64,ini(c.n),17,'#fff',800,'middle')
   +T(104,54,cap(c.n,32),c.n.length>22?20:25,'#fff',800)+T(104,76,`PRODUCT BRIEF · ${fmtD(D.max).toUpperCase()}`,11,'#fff',700,'start',.85)+T(104,96,cap(`${x.c} · ${sku}`,52),12,'#fff',500,'start',.85)+T(104,114,cap(c.scope,52),12,'#fff',500,'start',.85);
  const hw=Math.max(80,c.st[1].length*8+26);out+=`<rect x="${W-32-hw}" y="28" width="${hw}" height="26" rx="13" fill="#fff"/>`+T(W-32-hw/2,45,c.st[1].toUpperCase(),11,col,800,'middle');
  out+=T(W-32,96,(c.db?(c.db<0?'−':'+'):'')+amt,30,'#fff',800,'end')+T(W-32,116,lab,12,'#fff',600,'end',.88);
  let y=158;const lines=wrapT(`${c.st[1]}. ${c.msg}`,78);
  out+=`<rect x="32" y="${y}" width="${W-64}" height="${16+lines.length*18}" rx="12" fill="${AL[0]}"/>`+lines.map((t,i)=>T(46,y+24+i*18,t,12.5,AL[1],i?500:700)).join('');y+=16+lines.length*18+12;
  const tiles=[['BUYERS THIS YEAR',String(x.b1),`vs ${x.b0} last year`,'#3B63D4'],['CHANGE',c.db?`${c.db>0?'+':'−'}${Math.abs(c.db)}`:'0',x.b0>0&&c.db?`${c.db<0?'down':'up'} ${pcs(c.db/x.b0)}`:'',c.db<0?'#D63B3B':c.db>0?'#1A8F4C':'#6B7894'],
    ['PENETRATION',c.pen==null?'–':Math.round(c.pen*100)+'%',c.pen0==null?'':`was ${Math.round(c.pen0*100)}%`,'#7A4BC4'],['CASES',NF(x.q1),x.q0>0?`vs ${NF(x.q0)} last year`:'new','#C47A1A']];
  const tw=(W-64-36)/4;
  tiles.forEach(([l,v,sb,cc],i)=>{const xx=32+i*(tw+12);out+=`<rect x="${xx}" y="${y}" width="${tw}" height="84" rx="14" fill="${cc}"/>`+T(xx+12,y+24,l,10,'#fff',700,'start',.88)+T(xx+12,y+54,v,v.length>8?17:21,'#fff',800)+T(xx+12,y+72,sb,10.5,'#fff',500,'start',.88);});
  y+=84+10;
  const sec=(title,color)=>{y+=14;const s=`<rect x="32" y="${y}" width="4" height="14" rx="2" fill="${color}"/>`+T(44,y+11,title,11,'#6B7894',800)+`<rect x="32" y="${y+22}" width="${W-64}" height="1" fill="#E3E9F4"/>`;y+=28;return s;};
  const row=(t,sub,v,vc)=>{let s=T(32,y+20,cap(t,40),14.5,'#1A2340',700)+T(W-32,y+20,v,14.5,vc,800,'end');if(sub)s+=T(32,y+37,cap(sub,64),11,'#6B7894',500);y+=sub?46:34;return s;};
  out+=sec('WHY SALES MOVED',col);
  out+=row('Stores that stopped',`${c.stop.length} stores`,SJ(c.dStop),'#D63B3B');out+=row('Stores still buying',`${c.still.length} stores`,SJ(c.dStill),c.dStill<0?'#D63B3B':'#1A8F4C');out+=row('New stores',`${c.neu.length} stores`,SJ(c.dNew),'#1A8F4C');
  const call=penCall(c).slice(0,8);
  if(call.length){out+=sec(c.stop.length?'STORES TO CALL, THAT STOPPED BUYING':'STORES TO CALL, NOT YET BOUGHT THIS MONTH','#C47A1A');call.forEach(r=>{out+=row(r.n,`${r.rep||'No rep'} · ${r.sub}`,r.last?dAgoL(r.last):'–','#44506B');});}
  out+=sec('WHAT TO DO','#0D1B3E');const tl=wrapT(c.todo,80);out+=`<rect x="32" y="${y-4}" width="${W-64}" height="${16+tl.length*18}" rx="12" fill="#F4F7FC"/>`+tl.map((t,i)=>T(46,y+18+i*18,t,13,'#1A2340',500)).join('');y+=16+tl.length*18+8;
  y+=14;out+=`<rect y="${y}" width="${W}" height="46" fill="#F4F7FC"/>`+T(32,y+28,`Year to date against the same period last year · ${cap(c.scope,34)}`,11,'#6B7894',500)+T(W-32,y+28,'DFL IMPORTERS',11,'#0D1B3E',800,'end');y+=46;
  return{svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}"><rect width="${W}" height="${y}" fill="#FFFFFF"/>${out}</svg>`,w:W,h:y};
}
async function penPng(sku){
  const X=penLoadSku(sku);if(X.state==='loading'){toast('Still loading this product. Try again in a moment.');return;}
  const s=penSvg(sku);if(!s)return;const c=penCalc(sku);
  await svgPng(s.svg,s.w,s.h,`${c.n.replace(/[^A-Za-z0-9]+/g,'-')}-brief-${D.max}.png`,`${c.n} brief`);
}

/* ---------- BY STORE: how wide a range each store buys, against the stores like it ---------- */
function vPenStore(head){
  const u=UI.pn,cats=scopeCats(),cs=new Set(u.cat!=='All'&&cats.includes(u.cat)?[u.cat]:cats),m=new Map();
  const info=new Map();D.cust.forEach(r=>{if(!info.has(r.cid))info.set(r.cid,r);});
  (PEN.sp||[]).forEach(r=>{if(!cs.has(r.c)||!info.has(r.cid))return;const x=m.get(r.cid)||m.set(r.cid,{cid:r.cid,n1:0,n0:0,lost:0,nw:0,cm:0,c1:0}).get(r.cid);x.n1+=r.n1;x.n0+=r.n0;x.lost+=r.lost;x.nw+=r.new;x.cm+=r.common;x.c1+=r.common1;});
  const areas=['All',...new Set([...m.values()].map(x=>(info.get(x.cid).area||'Unassigned')))].sort();
  let rows=[...m.values()].map(x=>{const r=info.get(x.cid);return{...x,n:tc(r.cn),rep:r.rep||'',area:r.area||'Unassigned',seg:r.seg||'',gap:Math.max(0,x.cm-x.c1),rng:x.cm?x.c1/x.cm:null,dn:x.n1-x.n0};})
    .filter(x=>x.n1+x.n0>0&&(u.area==='All'||x.area===u.area)&&segOk(x.seg,u.seg)&&qmatch(u.q,x.n,x.cid,x.rep,x.area));
  const cnt={a:rows.length,l:rows.filter(x=>x.lost>=2||x.dn<=-2).length,g:rows.filter(x=>x.gap>=3).length,w:rows.filter(x=>x.rng!=null&&x.rng>=.75).length};
  const shown=rows.filter(x=>u.sst==='all'||(u.sst==='l'&&(x.lost>=2||x.dn<=-2))||(u.sst==='g'&&x.gap>=3)||(u.sst==='w'&&x.rng!=null&&x.rng>=.75));
  const DEFS={k:'gap',d:-1},th=(k,l,cls,num)=>`<span class="${cls||''}">${xth('pns',k,l,DEFS,num)}</span>`;
  const sorted=sortRows(shown,'pns',DEFS,(x,k)=>({n:lc(x.n),area:lc(x.area),rng:x.rng==null?-1:x.rng,n1:x.n1,n0:x.n0,lost:x.lost,gap:x.gap})[k]),key='pens',vis=UI.all[key]?sorted:sorted.slice(0,25);
  const hdr=`<div class="xr xr2q h">${th('n','Store')}${th('area','Area')}${th('rng','Range','n',1)}${th('n1','Products','n',1)}${th('n0','Last year','n',1)}${th('lost','Stopped','n',1)}${th('gap','Not yet buying','n',1)}</div>`;
  const row=x=>`<div class="xr xr2q" role="button" tabindex="0" data-open="sc|${esc(x.cid)}"><span class="nm"><b title="${esc(x.n)}">${esc(x.n)}</b><small>${esc(x.rep||'No rep')} · ${esc(x.cid)}</small></span><span class="ar">${esc(tc(x.area))}</span><span class="n">${x.rng==null?'–':`<b>${x.c1} of ${x.cm}</b><span class="pbar"><i style="width:${Math.round(x.rng*100)}%;background:${x.rng>=.75?'#1A8F4C':x.rng>=.4?'#3B63D4':'#C47A1A'}"></i></span>`}</span><span class="n"><b>${x.n1}</b><small class="${cl(x.dn)}">${x.dn?(x.dn>0?'+':'−')+Math.abs(x.dn):'no change'}</small></span><span class="n">${x.n0||'–'}</span><span class="n">${x.lost?`<b class="dn">${x.lost}</b>`:'–'}</span><span class="n">${x.gap?`<b>${x.gap}</b>`:'–'}</span></div>`;
  const sub=[u.cat==='All'?(cats.length>1?'All categories':cats[0]):u.cat,u.area==='All'?'All areas':tc(u.area)].join(' · ');
  const avg=shown.filter(x=>x.rng!=null).reduce((a,x)=>a+x.rng,0)/Math.max(1,shown.filter(x=>x.rng!=null).length),stopped=shown.reduce((a,x)=>a+x.lost,0);
  const body=`<div class="xbox"><div class="xvh" style="--cc:#1E8CA3"><span class="vi">PN</span><div><h3>All stores</h3><p>${esc(sub)}</p></div><div class="xr2 xl"><span><small>Stores</small><b>${NF(shown.length)}</b><em>buying this range</em></span><span><small>Average range</small><b>${Math.round(avg*100)}%</b><em>of the common products</em></span><span><small>Products stopped</small><b>${NF(stopped)}</b><em>across these stores</em></span><span><small>Stores that dropped</small><b>${cnt.l}</b><em>2 or more products</em></span></div></div><div class="xscroll">${hdr}${vis.map(row).join('')}</div>${sorted.length>25?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${sorted.length} stores`}</button></div>`:''}<p class="xnote" style="padding:10px 20px">Products are the ones a store buys with at least J$1K this year. Common products are the ones a quarter or more of the stores buying that category buy. Range is how many of those common products this store buys, for example 4 of 12, and the bar shows the same thing (green is three quarters or more). Not yet buying is the rest. Tap a store to see which products and the cases.</p></div>`;
  return`<div class="hcard sal xpage" style="--acc:#2FA3B8">${head}
   ${xbar(xseg('ui.pn.view',[['p','By product'],['s','By store'],['r','By rep']],u.view),search('pn_q',u.q,'Search store, rep or ID'),xseg('ui.pn.sst',[['all','All',cnt.a],['l','Dropped products',cnt.l],['g','Room to grow',cnt.g],['w','Full range',cnt.w]],u.sst))}
   <div class="xbar two">${cats.length>1?ddS('pcat','Category','ui.pn.cat',['All',...cats].map(a=>[a,a==='All'?'All categories':a]),u.cat):''}${ddS('parea','Area','ui.pn.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area)}${ddS('pseg','Who','ui.pn.seg',[['all','All customers'],['kc','Key + Chain'],['Key','Key only'],['Chain','Chain only']],u.seg)}</div>
   ${shown.length?body:`<div class="empty" style="margin:6px 22px 0">No stores match.</div>`}</div>${extraModal()}`;
}

/* ---------- BY REP: how many of each rep's stores buy the category (or one product), against last year ---------- */
function vPenRep(head){
  const u=UI.pn,cats=scopeCats(),cs=new Set(u.cat!=='All'&&cats.includes(u.cat)?[u.cat]:cats);
  const inArea=r=>(u.area==='All'||(r.area||'Unassigned')===u.area)&&segOk(r.seg,u.seg);
  /* a rep's book: every active store of theirs that bought anything in the managed categories this year or last */
  const book=new Map(),catY=new Map(),catL=new Map(),info=new Map();
  D.cust.forEach(r=>{if(!r.rep||!inArea(r))return;const k=r.rep;
    if(N(r.ytd)>0||N(r.lytd)>0)(book.get(k)||book.set(k,new Set()).get(k)).add(r.cid);
    if(!cs.has(r.c))return;
    if(N(r.ytd)>0)(catY.get(k)||catY.set(k,new Set()).get(k)).add(r.cid);
    if(N(r.lytd)>0)(catL.get(k)||catL.set(k,new Set()).get(k)).add(r.cid);
    if(!info.has(k))info.set(k,new Set());info.get(k).add(r.area||'Unassigned');});
  const repOf=new Map();D.cust.forEach(r=>{if(r.rep&&!repOf.has(r.cid))repOf.set(r.cid,r.rep);});
  /* products in this category, biggest first, for the picker */
  const plist=penRows().filter(r=>cs.has(r.c)).sort((a,b)=>b.a1-a.a1).slice(0,80);
  let sku=u.rprod&&u.rprod!=='all'?u.rprod:null;if(sku&&!plist.some(r=>r.sku===sku))sku=null;
  const prodName=sku?(plist.find(r=>r.sku===sku)||{}).n||sku:null;
  let X=null;if(sku){X=penLoadSku(sku);}
  const loading=sku&&X.state==='loading',failed=sku&&X.state==='err';
  const per=new Map();const get=k=>per.get(k)||per.set(k,{rep:k,y:0,l:0,stop:0,neu:0,base:0,rng:0,rn:0,room:0,areas:[...(info.get(k)||[])]}).get(k);
  if(!sku){
    const spBy=new Map();(PEN.sp||[]).forEach(r=>{if(!cs.has(r.c))return;const x=spBy.get(r.cid)||spBy.set(r.cid,{cm:0,c1:0}).get(r.cid);x.cm+=r.common;x.c1+=r.common1;});
    book.forEach((set,k)=>{const o=get(k),y=catY.get(k)||new Set(),l=catL.get(k)||new Set();o.base=set.size;o.y=y.size;o.l=l.size;
      l.forEach(c=>{if(!y.has(c))o.stop++;});y.forEach(c=>{if(!l.has(c))o.neu++;});
      y.forEach(c=>{const s=spBy.get(c);if(s&&s.cm>0){o.rng+=s.c1/s.cm;o.rn++;if(s.cm-s.c1>=3)o.room++;}});});
  }else if(!loading&&!failed){
    const yb=new Set(),lb=new Set();X.rows.forEach(r=>{if(N(r.ytd)>=1000)yb.add(r.cid);if(N(r.lytd)>=1000)lb.add(r.cid);});
    book.forEach((set,k)=>{const o=get(k),cy=catY.get(k)||new Set(),cl2=catL.get(k)||new Set();
      const base=new Set([...cy,...cl2]);o.base=base.size;base.forEach(c=>{const y=yb.has(c),l=lb.has(c);if(y)o.y++;if(l)o.l++;if(l&&!y)o.stop++;if(y&&!l)o.neu++;});});
  }
  let rows=[...per.values()].filter(o=>o.base>0&&qmatch(u.q,o.rep,...o.areas)).map(o=>({...o,pen:o.y/o.base,pen0:o.l/o.base,dn:o.y-o.l,notyet:o.base-o.y,ar:o.rn?o.rng/o.rn:null,name:o.rep}));
  const totB=rows.reduce((a,o)=>a+o.base,0),totY=rows.reduce((a,o)=>a+o.y,0),totL=rows.reduce((a,o)=>a+o.l,0),totS=rows.reduce((a,o)=>a+o.stop,0),avg=totB?totY/totB:0;
  const cnt={a:rows.length,b:rows.filter(o=>o.pen<avg-.05).length,d:rows.filter(o=>o.stop>=3&&o.l&&o.stop/o.l>=.1).length,s:rows.filter(o=>o.pen>=avg+.05).length};
  const rst=u.rst||'all',shown=rows.filter(o=>rst==='all'||(rst==='b'&&o.pen<avg-.05)||(rst==='d'&&o.stop>=3&&o.l&&o.stop/o.l>=.1)||(rst==='s'&&o.pen>=avg+.05));
  const DEFP={k:'pen',d:1},th=(k,l,cls,num)=>`<span class="${cls||''}">${xth('pnr',k,l,DEFP,num)}</span>`;
  const sorted=sortRows(shown,'pnr',DEFP,(o,k)=>({rep:lc(o.rep),y:o.y,pen:o.pen,l:o.l,stop:o.stop,ar:o.ar==null?-1:o.ar,room:o.room,notyet:o.notyet,neu:o.neu})[k]);
  const hdr=`<div class="xr xr2q h">${th('rep','Rep')}${th('y','Stores buying','n',1)}${th('pen','Penetration','n',1)}${th('l','Last year','n',1)}${th('stop','Stopped','n',1)}${sku?th('notyet','Not yet buying','n',1)+th('neu','New buyers','n',1):th('ar','Range','n',1)+th('room','Room to grow','n',1)}</div>`;
  const col=o=>o.pen>=avg+.05?'#1A8F4C':o.pen>=avg-.05?'#3B63D4':'#C47A1A';
  const row=o=>`<div class="xr xr2q" role="button" tabindex="0" data-open="rp|${esc(o.rep)}"><span class="nm"><b>${esc(o.rep)}</b><small>${esc(REPAREA[o.rep]||o.areas.slice(0,2).join(', ')||'–')}</small></span><span class="n"><b>${o.y} of ${o.base}</b><span class="pbar"><i style="width:${Math.round(o.pen*100)}%;background:${col(o)}"></i></span></span><span class="n"><b>${Math.round(o.pen*100)}%</b><small class="${o.dn<0?'dn':o.dn>0?'up':''}">${o.dn?(o.dn>0?'+':'−')+Math.abs(o.dn)+' stores':'no change'}</small></span><span class="n">${o.l||'–'}</span><span class="n">${o.stop?`<b class="dn">${o.stop}</b>`:'–'}</span>${sku?`<span class="n"><b>${o.notyet}</b></span><span class="n">${o.neu||'–'}</span>`:`<span class="n">${o.ar==null?'–':`<b>${Math.round(o.ar*100)}%</b>`}</span><span class="n">${o.room||'–'}</span>`}</div>`;
  const catName=u.cat==='All'?(cats.length>1?'All categories':cats[0]):u.cat;
  const sub=[catName,sku?prodName:'all products',u.area==='All'?'All areas':tc(u.area)].join(' · ');
  const msg=loading?'Loading this product’s stores…':failed?'Could not read this product. Try again.':'';
  const body=`<div class="xbox"><div class="xvh" style="--cc:#1E8CA3"><span class="vi">PN</span><div><h3>${sku?esc(prodName):'All reps'}</h3><p>${esc(sub)}</p></div><div class="xr2 xl"><span><small>Stores buying${sku?' it':''}</small><b>${NF(totY)}</b><em>of ${NF(totB)} ${sku?'stores that buy the category':'stores'}</em></span><span><small>Penetration</small><b>${Math.round(avg*100)}%</b><em>across these reps</em></span><span><small>Last year</small><b>${totB?Math.round(totL/totB*100):0}%</b><em>${NF(totL)} stores</em></span><span><small>Stopped buying</small><b>${NF(totS)}</b><em>stores across reps</em></span></div></div>${msg?`<div class="empty" style="margin:14px 20px">${msg}</div>`:`<div class="xscroll">${hdr}${sorted.map(row).join('')}</div>`}<p class="xnote" style="padding:10px 20px">${sku?'Pick a product and each row shows how many of that rep’s stores buy it. A buyer is a store with at least J$1K of the product this year. The base is the rep’s stores that buy the category. Tap a rep for the stores to visit.':'Penetration is how many of a rep’s stores buy the category this year, out of all the stores that rep sells to. Range is how many of the common products their stores buy on average, and Room to grow counts stores that buy 3 or more fewer than the common products. Bars are green when a rep is 5 points or more above the average for these reps, amber when 5 points or more below. Tap a rep for the stores to visit.'}</p></div>`;
  const areas=['All',...new Set(D.cust.filter(r=>cs.has(r.c)).map(r=>r.area||'Unassigned'))].sort();
  return`<div class="hcard sal xpage" style="--acc:#2FA3B8">${head}
   ${xbar(xseg('ui.pn.view',[['p','By product'],['s','By store'],['r','By rep']],u.view),search('pn_q',u.q,'Search rep'),xseg('ui.pn.rst',[['all','All',cnt.a],['b','Below average',cnt.b],['d','Dropped stores',cnt.d],['s','Strongest',cnt.s]],rst))}
   <div class="xbar two">${cats.length>1?ddS('pcat','Category','ui.pn.cat',['All',...cats].map(a=>[a,a==='All'?'All categories':a]),u.cat):''}${ddS('rprod','Product','ui.pn.rprod',[['all','All products'],...plist.map(r=>[r.sku,r.n])],sku||'all')}${ddS('parea','Area','ui.pn.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area)}${ddS('pseg','Who','ui.pn.seg',[['all','All customers'],['kc','Key + Chain'],['Key','Key only'],['Chain','Chain only']],u.seg)}</div>
   ${shown.length||msg?body:`<div class="empty" style="margin:6px 22px 0">No reps match.</div>`}</div>${extraModal()}`;
}
