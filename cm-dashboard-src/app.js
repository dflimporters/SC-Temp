/* ===== shell ===== */
const NAV=[['today','Today'],['orders','Orders'],['sales','Sales'],['stock','Stock'],['margin','GP margin & returns']];
const SEGS={orders:[['open','Open orders']],sales:[['reps','Reps'],['stores','Stores'],['prod','Products'],['pnt','Penetration']],
  stock:[['all','All products'],['low','Reorder'],['slow','Excess stock']],margin:[['gp','Margin'],['ret','Returns'],['give','Giveaways']]};
const VIEWS={today:vToday,'orders.open':vOrders,'sales.pnt':vPenet,'sales.stores':vStores,'sales.prod':vProd,'sales.reps':vReps,'stock.low':vReorder,'stock.slow':vExcess,'stock.all':vAllProd,'margin.gp':vMargin,'margin.ret':vReturns,'margin.give':vGive};
const INPUTS={ord_q:['ord','q'],slip_q:['slip','q'],decl_q:['decl','q'],stock_q:['stock','q'],slow_q:['slow','q'],prod_q:['prod','q'],bo_q:['bo','q'],ret_q:['ret','q'],mg_q:['mg','q'],reps_q:['reps','q'],areas_q:['areas','q'],sto_q:['sto','q'],pen_q:['pen','q'],pn_q:['pn','q'],stk_q:['stk','q'],exs_q:['exs','q'],alp_q:['alp','q']};
const curSeg=t=>S.seg[t]||(SEGS[t]||[[]])[0][0];
const viewKey=()=>S.tab==='today'?'today':S.tab+'.'+curSeg(S.tab);
function setPath(path,val){const ROOT={ui:UI,s:S},p=path.split('.');let o=ROOT[p[0]];for(let i=1;i<p.length-1;i++)o=o[p[i]];o[p[p.length-1]]=val;if(p[0]==='s')saveS();}
function parseVal(v,num){if(v==='true')return true;if(v==='false')return false;return num?Number(v):v;}
function segCounts(X){
  const ordN=new Set([...X.below,...X.low].map(l=>l.ord)).size,cs=new Set(scopeCats()),sl=X.slipNeg.length;
  return{fix:ordN,slip:sl,gp:sl,bo:X.bo.length,low:X.out.length+X.lowStock.length,slow:X.slow.length,ret:X.retBig.length,prod:X.decl.length,stores:keyDown(new Set(scopeCats())).length};
}
const TITLES={today:'Today',orders:'Orders',sales:'Sales',stock:'Stock',margin:'GP margin & returns'};
const SUBS={today:'The most urgent things for your categories, and where to start',orders:'What is on hold, shipping or waiting on stock, and which orders need moving',sales:'Who is down, which products, who has not bought, and a brief for each rep',stock:'What is running out and what is not moving',margin:'Why margin moves, and what is coming back'};
function render(){
  const app=$('#app');
  if(LOADING){$('#ldr').hidden=false;return;}$('#ldr').hidden=true;
  if(ERR||!D){app.innerHTML=errHtml();$('#nav').innerHTML='';$('#scope').innerHTML='';$('#segs').innerHTML='';$('#asof').innerHTML='';return;}
  if(!SEGS[S.tab]&&S.tab!=='today')S.tab='today';
  if(SEGS[S.tab]&&!SEGS[S.tab].some(x=>x[0]===curSeg(S.tab)))S.seg[S.tab]=SEGS[S.tab][0][0];
  if(S.cat!=='All'&&!D.catSet.has(S.cat))S.cat='All';
  if(S.mgr!=='All'&&!D.mgrs.includes(S.mgr)&&S.mgr!=='No manager')S.mgr='All';
  CUR_INFO=null;const html=VIEWS[viewKey()](),X=computeExc(),C=segCounts(X);
    const badge={stock:X.out.length};
  $('#nav').innerHTML=NAV.map(([k,t])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${S.tab===k}">${ico(k)}<span>${t}</span>${badge[k]?`<span class="ct">${badge[k]}</span>`:''}</button>`).join('');
  const dw=d=>{const x=new Date(d+'T12:00:00');return`${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][x.getDay()]} ${x.getDate()} ${MONTHS[x.getMonth()]}`;};
  const rt=(()=>{const d=new Date(D.meta.refreshed_at);return isNaN(d)?'':d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Jamaica'}).replace(' ','').toLowerCase();})();
  $('#pgS').textContent=`${dw(D.max)} · sales to ${dw(D.max)} · history refreshed ${rt}, orders live`;
  { /* say so plainly if the history has not been rebuilt for a while */ const ag=(Date.now()-new Date(D.meta.refreshed_at).getTime())/36e5,jh=+new Date().toLocaleString('en-US',{hour:'numeric',hour12:false,timeZone:'America/Jamaica'}),jd=new Date().toLocaleString('en-US',{weekday:'short',timeZone:'America/Jamaica'});
    const work=jh>=7&&jh<20&&jd!=='Sun'; if(ag>2&&(work||ag>20))$('#pgS').innerHTML+=` · <b style="color:#b91c1c">figures may be out of date, last rebuilt ${ag>=24?Math.floor(ag/24)+' day(s)':Math.floor(ag)+' hours'} ago</b>`; }
  const wt=N(D.meta.wd_total),we=N(D.meta.wd_elapsed);
  $('#asof').innerHTML=`<span>Day ${we} of ${wt} working days, ${Math.max(0,wt-we)} left</span><span class="dot"></span><span>${new Date(D.curY,D.curM,0).getDate()} calendar days in ${['January','February','March','April','May','June','July','August','September','October','November','December'][D.curM-1]}</span>`;
  const mgrs=['All',...D.mgrs,...(D.cats.some(c=>cmOf(c)==='No manager')?['No manager']:[])],inMgr=D.cats.filter(c=>S.mgr==='All'||cmOf(c)===S.mgr);
  $('#scope').innerHTML=`<label>Category manager<select data-scope="mgr">${mgrs.map(m=>`<option value="${esc(m)}" ${m===S.mgr?'selected':''}>${m==='All'?'Everyone':esc(m)}</option>`).join('')}</select></label>
   <label>Category<select data-scope="cat"><option value="All">${S.mgr==='All'?'All categories':'All of '+esc(S.mgr)+"'s"}</option>${inMgr.map(c=>`<option ${c===S.cat?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`;
  $('#segs').innerHTML=SEGS[S.tab]&&(SEGS[S.tab].length>1||CUR_INFO)?`<div class="segrow">${SEGS[S.tab].length>1?`<div class="seg" role="tablist">${SEGS[S.tab].map(([k,t])=>{const n=C[k];return`<button type="button" role="tab" data-seg="${S.tab}|${k}" aria-selected="${curSeg(S.tab)===k}">${t}${n?` <span>${n}</span>`:''}</button>`;}).join('')}</div>`:''}${CUR_INFO?`<button type="button" class="info" data-info="${CUR_INFO.id}" aria-expanded="${!!UI.info[CUR_INFO.id]}" aria-label="About this page" title="${esc(CUR_INFO.text)}">i</button>`:''}</div>`:'';
  /* keep the page and the pop-up where they were when only a filter or tab inside the same view changed */
  const vk=viewKey(),mk=String(UI.modal||'')+'|'+UI.mtab,SCS='.mback,.mback .modal,.mback .mbd,.mback .mcol';
  const pre={y:window.scrollY,els:[...document.querySelectorAll(SCS)].map(e=>e.scrollTop),vk:window.__vk,mk:window.__mk};
  app.innerHTML=html;
  askDecorate();mobDecorate();
  if(pre.vk===vk&&pre.y)window.scrollTo(0,pre.y);
  if(pre.mk===mk&&UI.modal){document.querySelectorAll(SCS).forEach((e,i)=>{if(pre.els[i])e.scrollTop=pre.els[i];});}
  window.__vk=vk;window.__mk=mk;
  if(UI.focus){const e=document.getElementById(UI.focus);if(e){e.focus();try{e.setSelectionRange(e.value.length,e.value.length);}catch(x){}}UI.focus=null;}
}
function errHtml(){
  const e=ERR||{};
  if(e.status==='noaccess')return`<div class="card" style="max-width:720px;margin:30px auto"><h2>This dashboard is not open to your account yet</h2><p class="lead">It is open to the category managers and the people they work with. If you should have access, ask Scott to add you.</p></div>`;const missing=e.status==='empty'||/PGRST20[25]|relation "[^"]*cmd_[a-z_]*" does not exist|schema cache/i.test(e.body||'');
  return`<div class="card" style="max-width:720px;margin:30px auto"><h2>${missing?'The category caches are not set up yet':'Could not load the data'}</h2>
  <p class="lead">${missing?'This dashboard reads the cmd_* cache tables. They are created by the category_manager_dashboard migration and filled by <code>select cmd_refresh();</code>.':`The data service answered with an error (${esc(e.message||e.status||'unknown')}). This is usually temporary.`}</p>
  <p><button type="button" class="btn pri" data-reload="1">Try again</button></p></div>`;
}
function hashSet(){try{history.replaceState(null,'','#'+S.tab+(SEGS[S.tab]?'/'+curSeg(S.tab):''));}catch(x){}}
function jump(tab,seg){UI.modal=null;S.tab=tab;if(seg)S.seg[tab]=seg;saveS();render();window.scrollTo(0,0);hashSet();}
/* ===== events ===== */
let inT=null;
document.addEventListener('click',e=>{
  if(UI.dd&&!e.target.closest('.dd')){UI.dd=null;render();return;}
  const pr=e.target.closest('[data-prod]');if(pr){UI.ord.q=pr.dataset.prod;UI.ord.view='ord';UI.ord.st='all';render();return;}
  const oc=e.target.closest('[data-open]');if(oc&&!e.target.closest('button')){UI.modal=oc.dataset.open;UI.mtab='ov';{const keep=UI.msort&&UI.msort.sto;UI.msort=keep?{sto:keep}:{};}UI.mpf='all';render();return;}
  const b=e.target.closest('button,[data-tab]');if(!b)return;const d=b.dataset;
  if(d.mclose){UI.modal=null;render();return;}
  if(d.msort){const[t,k]=d.msort.split('|'),o=UI.msort[t];UI.msort[t]={k,d:o&&o.k===k?-o.d:(d.num?-1:1)};render();return;}
  if(d.mstat){setStat(UI.modal,d.mstat);render();return;}
  if(d.bmove){setStat(d.bid,d.bmove);render();return;}
  if(d.bcol){UI.bcol=d.bcol;render();return;}
  if(d.mfilt){document.body.classList.toggle('mfopen');render();return;}
  if(d.dd){UI.dd=UI.dd===d.dd?null:d.dd;render();return;}
  if(d.fclear){UI.bcat='All';UI.btype='all';render();return;}
  if(d.bcat){UI.bcat=UI.bcat===d.bcat&&d.bcat!=='All'&&!UI.dd?'All':d.bcat;UI.dd=null;render();return;}
  if(d.btype){UI.btype=d.btype;UI.dd=null;render();return;}
  if(d.tab){if(d.tab!==S.tab&&SEGS[d.tab])S.seg[d.tab]=SEGS[d.tab][0][0];jump(d.tab);return;} /* switching main tab: inner tabs start again at the first one */
  if(d.seg){const[t,k]=d.seg.split('|');jump(t,k);return;}
  if(d.go){UI.modal=null;const[t,k]=d.go.split('|');if(d.sp)setPath(d.sp,d.sv);if(d.sp2)setPath(d.sp2,d.sv2);if(d.gocat){S.cat=d.gocat;S.mgr=cmOf(d.gocat)==='No manager'?'All':S.mgr;}jump(t,k);return;}
  if(d.tick){const k=d.tick,t=TICKS();t[k]?delete t[k]:t[k]=1;saveTicks(t);render();return;}
  if(d.info){UI.info[d.info]=!UI.info[d.info];render();return;}
  if(d.dexp){const k=d.dexp;if(k.startsWith('pen:')){const p=k.slice(4);UI.pen.exp[p]=!UI.pen.exp[p];}else if(k.startsWith('rep:')){const p=k.slice(4);UI.reps.exp[p]=!UI.reps.exp[p];}else{const o=UI.decl.open||(UI.decl.open={});o[k]=!o[k];}render();return;}
  if(d.reppng){repPng(d.reppng).catch(()=>toast('Could not make the picture. Use Copy as text instead.'));return;}
  if(d.copyret){copyText(retText(d.copyret),'Copied. Paste it into WhatsApp.');return;}
  if(d.sendret){retPng(d.sendret).catch(()=>toast('Could not make the picture. Use Copy as text instead.'));return;}
  if(d.copyord){copyText(omText(d.copyord),'Copied. Paste it into WhatsApp.');return;}
  if(d.sendord){omPng(d.sendord).catch(()=>toast('Could not make the picture. Use Copy as text instead.'));return;}
  if(d.copysk){copyText(skText(d.copysk),'Copied. Paste it into WhatsApp.');return;}
  if(d.sendsk){skPng(d.sendsk).catch(()=>toast('Could not make the picture. Use Copy as text instead.'));return;}
  if(d.copypn){copyText(penText(d.copypn),'Copied. Paste it into WhatsApp.');return;}
  if(d.sendpn){penPng(d.sendpn).catch(()=>toast('Could not make the picture. Use Copy as text instead.'));return;}
  if(d.copystore){const[i,...c]=d.copystore.split('|');copyText(stText(i,c.join('|')),'Copied. Paste it into WhatsApp.');return;}
  if(d.sendstore){const[i,...c]=d.sendstore.split('|');stPng(i,c.join('|')).catch(()=>toast('Could not make the picture. Use Copy as text instead.'));return;}
  if(d.copyrep){copyText(repText(d.copyrep),'Copied. Paste it into WhatsApp.');return;}
  if(d.allcats){S.cat='All';S.mgr='All';saveS();render();window.scrollTo(0,0);return;}
  if(d.allrev){UI.allRev=!UI.allRev;render();return;}
  if(d.xcat){UI.openCat=d.xcat;render();return;}
  if(d.cat){S.cat=d.cat;S.mgr=cmOf(d.cat)==='No manager'?'All':S.mgr;saveS();render();window.scrollTo(0,0);return;}
  if(d.reload){loadAll();return;}
  if(d.sort){const[id,i]=d.sort.split('|'),s=UI.sort[id];UI.sort[id]={i:+i,d:s&&s.i===+i?-s.d:(b.closest('th').classList.contains('n')?-1:1)};render();return;}
  if(d.all){UI.all[d.all]=!UI.all[d.all];render();return;}
  if(d.set){UI.dd=null;setPath(d.set,parseVal(d.val));render();return;}
  if(d.csv){csvOut(d.csv);return;}
});
document.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.scope){if(t.dataset.scope==='mgr'){S.mgr=t.value;S.cat='All';}else S.cat=t.value;saveS();render();return;}
  if(t.dataset.sel){setPath(t.dataset.sel,parseVal(t.value,t.dataset.num));render();return;}
  if(t.dataset.chk){setPath(t.dataset.chk,t.checked);render();return;}
  if(t.dataset.chkVal){setPath(t.dataset.chkVal,t.checked?'stopped':'all');render();return;}});
document.addEventListener('input',e=>{const t=e.target,m=t.dataset&&INPUTS[t.dataset.in];if(!m)return;UI[m[0]][m[1]]=t.value;clearTimeout(inT);inT=setTimeout(()=>{UI.focus=t.id;render();},220);});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList&&e.target.classList.contains('oh'))e.target.click();});
function csvOut(w){
  const cs=new Set(scopeCats());
  if(w==='ord'){const ls=ordData().sel.flatMap(o=>o.ls);dlCsv('open-orders.csv',[['Order','Status','Customer','Rep','Area','Category','SKU','Product','Open qty','Price','Cost','Value','GP %','On hand']].concat(ls.map(l=>[l.ord,l.st,l.cn,l.rep,l.area,l.c,l.sku,l.d,l.q,l.p,l.uc,Math.round(l.val),l.gpp==null?'':(l.gpp*100).toFixed(1),l.oh])));}
  else if(w==='slip'){const ls=D.slip.filter(r=>cs.has(r.c)&&daysBetween(String(r.dt).slice(0,10),D.max)<UI.slip.days);dlCsv('slipped-through.csv',[['Date','Invoice','Customer','Rep','Area','Category','SKU','Product','Qty','Price','Cost','Sales','GP']].concat(ls.map(r=>[String(r.dt).slice(0,10),r.ref,r.cn,r.rep,r.area,r.c,r.sku,r.d,r.qty,r.price,r.cost,r.rev,r.gp])));}
  else if(w==='slow'){const X=computeExc();dlCsv('slow-movers.csv',[['SKU','Product','Category','Status','On hand','Stock value','Last sold','Sales LY','Sales YTD']].concat(X.slow.map(x=>[x.s.sku,x.s.d,x.s.c,x.s.status,x.s.oh,Math.round(x.i.val),x.s.last_sale||'',Math.round(N(x.s.ly_rev)),Math.round(N(x.s.ytd_rev))])));}
}
(function boot(){const h=(location.hash||'').slice(1).split('/');if(h[0]==='today'||SEGS[h[0]]){S.tab=h[0];if(h[1]&&SEGS[h[0]]&&SEGS[h[0]].some(x=>x[0]===h[1]))S.seg[h[0]]=h[1];}const go=()=>{loadAll();setInterval(()=>{if(D&&!LOADING){refreshOpen();staleReload();}},300000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&D&&!LOADING)staleReload();});};
  /* the portal guard fires dfl-auth-ready once the person is signed in and allowed on this page */
  if(window.DFL_PROFILE)go();else document.addEventListener('dfl-auth-ready',go,{once:true});
  if(window.self!==window.top)sb.auth.getSession().then(()=>{if(!window.DFL_PROFILE)go();}); /* framed: the guard stands down */})();
/* reload the whole history when the page has been open for 20+ minutes, unless someone is in the middle of a pop-up */
let LASTLOAD=Date.now();
function staleReload(){if(Date.now()-LASTLOAD<20*60000||UI.modal||document.hidden)return;LASTLOAD=Date.now();loadAll();}
async function refreshOpen(){ // keep open orders current without reloading the history
  try{const rows=await rest('rpc/cmd_open_orders',`select=${OPEN_COLS}`);D.open=rows;
    D.lines=rows.map(r=>{const c=foldC(r.item_class),p=N(r.unit_price),uc=N(r.unit_cost),q=N(r.open_qty);return{ord:r.order_nbr,st:r.order_status,cid:r.customer_id,cn:r.customer_name,sku:r.inventory_id,d:r.line_description,c,q,p,uc,oh:N(r.qty_on_hand),rep:normRep(r.salesperson,r.customer_id),area:r.sales_area||'–',dt:r.order_date,val:q*p,gp:q*(p-uc),gpp:p>0?(p-uc)/p:null,zero:p<=0,nocost:uc<=0,seg:D.keySeg.get(r.customer_id)||''};}).filter(l=>D.catSet.has(l.c));render();}catch(e){}
}

/* ===== look-up box (order, customer, product, rep) ===== */
let QI=null,QR=[];
function qIndex(){
  if(QI)return QI;const o=[],so=new Set(),sc=new Set(),sp=new Set(),sr=new Set();
  D.lines.forEach(l=>{if(!so.has(l.ord)){so.add(l.ord);o.push({t:'Order',l:l.ord,s:`${tc(l.cn)} · ${l.st} · ${l.rep}`,k:`${l.ord} ${l.cn} ${l.rep}`.toLowerCase(),go(){UI.ord.q=l.ord;UI.ord.st='all';UI.ord.view='ord';jump('orders','open');UI.modal='ord|'+l.ord;render();}});}});
  D.cust.forEach(r=>{if(!sc.has(r.cid)){sc.add(r.cid);o.push({t:'Customer',l:tc(r.cn),s:`${r.cid} · ${r.area||''}${r.seg==='Key'||r.seg==='Chain'?' · '+r.seg:''}`,k:`${r.cn} ${r.cid}`.toLowerCase(),go(){UI.sto.seg='all';UI.sto.area='All';UI.sto.rep='All';UI.sto.st='all';UI.sto.q=tc(r.cn);jump('sales','stores');}});}});
  D.sku.forEach(s=>{if(!sp.has(s.sku)){sp.add(s.sku);o.push({t:'Product',l:s.d,s:`${s.sku} · ${s.c}`,k:`${s.d} ${s.sku}`.toLowerCase(),go(){UI.prod.q=s.sku;UI.prod.st='all';jump('sales','prod');}});}});
  [...D.cr.map(r=>r.rep),...D.cust.map(r=>r.rep),...D.lines.map(l=>l.rep)].forEach(r=>{if(r&&r!=='Unassigned'&&!sr.has(r)){sr.add(r);o.push({t:'Rep',l:r,s:'Rep',k:r.toLowerCase(),go(){UI.reps.q='';UI.reps.show='all';UI.reps.area='All';jump('sales','reps');UI.modal='rp|'+r;UI.mtab='ov';UI.msort={};render();}});}});
  return QI=o;
}
function showQ(v){
  const box=$('#qres'),q=v.trim();if(!q||!D){box.hidden=true;return;}
  const per={},out=[],hits=[];
  for(const x of qIndex()){const sc=fzScore(q,x.l,x.k);if(sc>0)hits.push([sc,x]);}
  hits.sort((a,b)=>b[0]-a[0]);
  for(const[,x]of hits){per[x.t]=(per[x.t]||0)+1;if(per[x.t]<=4)out.push(x);if(out.length>=12)break;}
  QR=out;box.hidden=false;
  box.innerHTML=out.length?out.map((x,i)=>`<button type="button" class="qrow ${i===0?'on':''}" data-qi="${i}"><span class="qtag">${x.t}</span><span><b>${esc(x.l)}</b><small>${esc(x.s)}</small></span></button>`).join(''):`<div class="qnone">Nothing found for "${esc(v)}".</div>`;
}
function hideQ(){const b=$('#qres');if(b)b.hidden=true;}
function pickQ(i){const x=QR[i];if(!x)return;$('#gq').value='';hideQ();$('#gq').blur();x.go();}
document.addEventListener('input',e=>{if(e.target.id==='gq')showQ(e.target.value);});
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement||{}).tagName||'')){e.preventDefault();const g=$('#gq');g&&g.focus();return;}
  if(e.target.id==='gq'){if(e.key==='Enter')pickQ(0);else if(e.key==='Escape'){hideQ();e.target.blur();}}});
document.addEventListener('click',e=>{const r=e.target.closest&&e.target.closest('.qrow');if(r){pickQ(+r.dataset.qi);return;}if(!e.target.closest('.search'))hideQ();},true);

document.addEventListener('mousedown',e=>{if(e.target.classList&&e.target.classList.contains('mback')){UI.modal=null;render();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(UI.dd||UI.modal)){UI.dd=null;UI.modal=null;render();}else if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('.bcard,tr[data-open],.scard[data-open]')){e.preventDefault();UI.modal=e.target.dataset.open;render();}});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset&&t.dataset.note)saveNote(t.dataset.note,t.value);});
document.addEventListener('dragstart',e=>{const c=e.target.closest&&e.target.closest('[data-drag]');if(!c)return;e.dataTransfer.setData('text/plain',c.dataset.drag);e.dataTransfer.effectAllowed='move';setTimeout(()=>c.classList.add('drag'),0);});
document.addEventListener('dragend',()=>document.querySelectorAll('.drag,.over').forEach(n=>n.classList.remove('drag','over')));
document.addEventListener('dragover',e=>{const col=e.target.closest&&e.target.closest('[data-col]');if(col){e.preventDefault();col.classList.add('over');}});
document.addEventListener('dragleave',e=>{const col=e.target.closest&&e.target.closest('[data-col]');if(col&&!col.contains(e.relatedTarget))col.classList.remove('over');});
document.addEventListener('drop',e=>{const col=e.target.closest&&e.target.closest('[data-col]');if(!col)return;e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(id){setStat(id,col.dataset.col);render();}});

/* hover / focus / tap tooltip. Every title="" and every chart <title> is turned into the same themed pop-over; lines that start with "- " become bullets. */
(function(){let tb=null;const hide=()=>{if(tb){tb.remove();tb=null;}};
const tipOf=t=>{const L=String(t).split('\n').map(x=>x.trim()).filter(Boolean);let h='',rows=[];
  const flush=()=>{if(rows.length){h+=`<div class="tl">${rows.join('')}</div>`;rows=[];}};
  L.forEach((x,i)=>{
    if(x.includes(' | ')){const[n,v]=x.split(' | ');rows.push(`<span class="tr"><span>${esc(n)}</span><b>${esc(v)}</b></span>`);}
    else if(/^[-•]\s/.test(x)){rows.push(`<span class="tr"><span>${esc(x.replace(/^[-•]\s+/,''))}</span></span>`);}
    else{flush();h+=i===0&&L.length>1?`<p class="th">${esc(x)}</p>`:`<p>${esc(x)}</p>`;}});
  flush();return h;};
const find=t=>{let el=t.closest&&t.closest('[title],[data-tip]');
  if(el){if(el.hasAttribute('title')){const v=el.getAttribute('title');el.removeAttribute('title');if(v)el.setAttribute('data-tip',v);}return el.getAttribute('data-tip')?el:null;}
  const sv=t.closest&&t.closest('svg *');if(sv){const ti=[...sv.children].find(c=>c.tagName&&c.tagName.toLowerCase()==='title');if(ti){sv.setAttribute('data-tip',ti.textContent);ti.remove();return sv;}}
  return null;};
const show=el=>{hide();const t=el.getAttribute('data-tip');if(!t)return;tb=document.createElement('div');tb.className='xtipb';tb.innerHTML=tipOf(t);document.body.appendChild(tb);const r=el.getBoundingClientRect(),w=tb.offsetWidth,h=tb.offsetHeight;let x=Math.max(8,Math.min(r.left+r.width/2-w/2,innerWidth-w-8)),y=r.top-h-8;if(y<8)y=r.bottom+8;tb.style.left=x+'px';tb.style.top=y+'px';};
document.addEventListener('mouseover',e=>{const el=find(e.target);if(el)show(el);});
document.addEventListener('mouseout',e=>{if(e.target.closest&&e.target.closest('[data-tip],svg *'))hide();});
document.addEventListener('focusin',e=>{const el=find(e.target);if(el)show(el);});
document.addEventListener('focusout',hide);
document.addEventListener('click',e=>{const el=find(e.target);if(el&&el.matches&&el.matches('.xmore'))show(el);else hide();},true);
})();

/* loading screen: a friendly line that changes while the data loads */
{const L=['Bringing you all the good stuff','Crunching the numbers','Lining up your categories','Almost there'];let i=0;setInterval(()=>{const h=document.getElementById('ldrH'),l=document.getElementById('ldr');if(h&&l){if(l.hidden){i=0;h.textContent=L[0];}else{i=Math.min(i+1,L.length-1);h.textContent=L[i];}}},3500);}
