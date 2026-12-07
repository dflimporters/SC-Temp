/* ===== shell ===== */
const NAV=[['today','Today'],['orders','Orders'],['sales','Sales'],['stock','Stock'],['margin','Margin & returns']];
const SEGS={orders:[['fix','Fix before shipping'],['slip','Slipped through'],['bo','Back orders']],sales:[['down','Down & growing'],['prod','Products'],['pen','Penetration'],['reps','Rep briefs']],
  stock:[['low','Low & out of stock'],['slow','Slow movers']],margin:[['gp','GP tracker'],['ret','Returns']]};
const VIEWS={today:vToday,'orders.fix':vOrders,'orders.slip':vSlip,'orders.bo':vBo,'sales.down':vDecl,'sales.prod':vProd,'sales.pen':vPen,'sales.reps':vReps,'stock.low':vStock,'stock.slow':vSlow,'margin.gp':vGp,'margin.ret':vRet};
const INPUTS={ord_q:['ord','q'],slip_q:['slip','q'],decl_q:['decl','q'],stock_q:['stock','q'],slow_q:['slow','q'],prod_q:['prod','q'],bo_q:['bo','q'],ret_q:['ret','q'],reps_q:['reps','q'],pen_q:['pen','q']};
const curSeg=t=>S.seg[t]||(SEGS[t]||[[]])[0][0];
const viewKey=()=>S.tab==='today'?'today':S.tab+'.'+curSeg(S.tab);
function setPath(path,val){const ROOT={ui:UI,s:S},p=path.split('.');let o=ROOT[p[0]];for(let i=1;i<p.length-1;i++)o=o[p[i]];o[p[p.length-1]]=val;if(p[0]==='s')saveS();}
function parseVal(v,num){if(v==='true')return true;if(v==='false')return false;return num?Number(v):v;}
function segCounts(X){
  const ordN=new Set([...X.below,...X.low].map(l=>l.ord)).size,cs=new Set(scopeCats()),sl=X.slipNeg.length;
  return{fix:ordN,slip:sl,bo:X.bo.length,low:X.out.length+X.lowStock.length,slow:X.slow.length,ret:X.retBig.length,prod:X.decl.length};
}
const TITLES={today:'Today',orders:'Orders',sales:'Sales',stock:'Stock',margin:'Margin & returns'};
const SUBS={today:'The most urgent things for your categories, and where to start',orders:'Fix prices before goods ship, and look back at what slipped through',sales:'Who is down, which products, who has not bought, and a brief for each rep',stock:'What is running out and what is not moving',margin:'Why margin moves, and what is coming back'};
function stripHtml(X){
  const y=X.y,pr=projFor(scopeCats()),pv=projVal(pr,UI.proj.method),k=(l,v)=>`<div><div class="k">${l}</div><div class="v">${v}</div></div>`;
  return[k('Sales year to date',`${J(y.rev)} <small class="${y.yoy>=0?'up':'dn'}">${y.yoy==null?'':SP(y.yoy,1)}</small>`),
   k('GP % year to date',`${P(y.gpp)} <small class="${y.gpp-y.lgpp>=0?'up':'dn'}">${y.lgpp==null?'':PTS(y.gpp-y.lgpp)}</small>`),
   k(`${MONTHS[D.curM-1]} projected`,pv==null?'–':`${J(pv)} <small>${pr.bud?P(pv/pr.bud,0)+' of budget':''}</small>`),
   k('Open orders below cost',`<span class="${X.below.length?'dn':''}">${X.below.length}</span> <small>${J(X.belowLoss)} at stake</small>`),
   k('On back order',J(X.boVal)),k('Slow-moving stock',J(X.slowVal))].join('');
}
function render(){
  const app=$('#app');
  if(LOADING){$('#ldr').hidden=false;return;}$('#ldr').hidden=true;
  if(ERR||!D){app.innerHTML=errHtml();$('#nav').innerHTML='';$('#scope').innerHTML='';$('#segs').innerHTML='';$('#strip').innerHTML='';return;}
  if(!SEGS[S.tab]&&S.tab!=='today')S.tab='today';
  if(SEGS[S.tab]&&!SEGS[S.tab].some(x=>x[0]===curSeg(S.tab)))S.seg[S.tab]=SEGS[S.tab][0][0];
  if(S.cat!=='All'&&!D.catSet.has(S.cat))S.cat='All';
  if(S.mgr!=='All'&&!D.mgrs.includes(S.mgr)&&S.mgr!=='No manager')S.mgr='All';
  const X=computeExc(),C=segCounts(X);
  $('#meta').innerHTML=`Data to ${esc(fmtD(D.max))}<br>Cache ${esc(fmtT(D.meta.refreshed_at))}`;
  const badge={orders:C.fix,stock:X.out.length};
  $('#nav').innerHTML=NAV.map(([k,t])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${S.tab===k}">${ico(k)}<span>${t}</span>${badge[k]?`<span class="ct">${badge[k]}</span>`:''}</button>`).join('');
  $('#pgS').textContent=SUBS[S.tab];$('#strip').innerHTML=stripHtml(X);
  const mgrs=['All',...D.mgrs,...(D.cats.some(c=>cmOf(c)==='No manager')?['No manager']:[])],inMgr=D.cats.filter(c=>S.mgr==='All'||cmOf(c)===S.mgr);
  $('#scope').innerHTML=`<label>Category manager<select data-scope="mgr">${mgrs.map(m=>`<option value="${esc(m)}" ${m===S.mgr?'selected':''}>${m==='All'?'Everyone':esc(m)}</option>`).join('')}</select></label>
   <label>Category<select data-scope="cat"><option value="All">${S.mgr==='All'?'All categories':'All of '+esc(S.mgr)+"'s"}</option>${inMgr.map(c=>`<option ${c===S.cat?'selected':''}>${esc(c)}</option>`).join('')}</select></label><span class="note">${scopeCats().length} categor${scopeCats().length===1?'y':'ies'}: ${esc(scopeCats().join(', '))}</span>`;
  $('#segs').innerHTML=SEGS[S.tab]?`<div class="seg" role="tablist">${SEGS[S.tab].map(([k,t])=>{const n=C[k];return`<button type="button" role="tab" data-seg="${S.tab}|${k}" aria-selected="${curSeg(S.tab)===k}">${t}${n?` <span>${n}</span>`:''}</button>`;}).join('')}</div>`:'';
  app.innerHTML=VIEWS[viewKey()]();
  if(UI.focus){const e=document.getElementById(UI.focus);if(e){e.focus();try{e.setSelectionRange(e.value.length,e.value.length);}catch(x){}}UI.focus=null;}
}
function errHtml(){
  const e=ERR||{};const missing=e.status===404||e.status==='empty'||/PGRST20[0-9]|does not exist|schema cache/i.test(e.body||'');
  return`<div class="card" style="max-width:720px;margin:30px auto"><h2>${missing?'The category caches are not set up yet':'Could not load the data'}</h2>
  <p class="lead">${missing?'This dashboard reads the cmd_* cache tables. They are created by the category_manager_dashboard migration and filled by <code>select cmd_refresh();</code>.':`The data service answered with an error (${esc(e.status||e.message||'unknown')}). This is usually temporary.`}</p>
  <p><button type="button" class="btn pri" data-reload="1">Try again</button></p></div>`;
}
function hashSet(){try{history.replaceState(null,'','#'+S.tab+(SEGS[S.tab]?'/'+curSeg(S.tab):''));}catch(x){}}
function jump(tab,seg){S.tab=tab;if(seg)S.seg[tab]=seg;saveS();render();window.scrollTo(0,0);hashSet();}
/* ===== events ===== */
let inT=null;
document.addEventListener('click',e=>{
  const b=e.target.closest('button,[data-tab]');if(!b)return;const d=b.dataset;
  if(d.tab){jump(d.tab);return;}
  if(d.seg){const[t,k]=d.seg.split('|');jump(t,k);return;}
  if(d.go){const[t,k]=d.go.split('|');if(d.sp)setPath(d.sp,d.sv);if(d.sp2)setPath(d.sp2,d.sv2);if(d.gocat){S.cat=d.gocat;S.mgr=cmOf(d.gocat)==='No manager'?'All':S.mgr;}jump(t,k);return;}
  if(d.tick){const k=d.tick,t=TICKS();t[k]?delete t[k]:t[k]=1;saveTicks(t);render();return;}
  if(d.info){UI.info[d.info]=!UI.info[d.info];render();return;}
  if(d.pexp){UI.pen.exp[d.pexp]=!UI.pen.exp[d.pexp];render();return;}
  if(d.rexp){UI.reps.exp[d.rexp]=!UI.reps.exp[d.rexp];render();return;}
  if(d.copyrep){const o=repAgg().find(x=>x.rep===d.copyrep);if(o)copyText(repText(o),'Copied. Paste it into WhatsApp.');return;}
  if(d.cat){S.cat=d.cat;S.mgr=cmOf(d.cat)==='No manager'?'All':S.mgr;saveS();render();window.scrollTo(0,0);return;}
  if(d.reload){loadAll();return;}
  if(d.sort){const[id,i]=d.sort.split('|'),s=UI.sort[id];UI.sort[id]={i:+i,d:s&&s.i===+i?-s.d:(b.closest('th').classList.contains('n')?-1:1)};render();return;}
  if(d.all){UI.all[d.all]=!UI.all[d.all];render();return;}
  if(d.set){setPath(d.set,parseVal(d.val));render();return;}
  if(d.exp){UI.ord.exp[d.exp]=!UI.ord.exp[d.exp];render();return;}
  if(d.copyord){copyText(ordText(),'Copied. Paste it into WhatsApp.');return;}
  if(d.csv){csvOut(d.csv);return;}
});
document.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.scope){if(t.dataset.scope==='mgr'){S.mgr=t.value;S.cat='All';}else S.cat=t.value;saveS();render();return;}
  if(t.dataset.sel){setPath(t.dataset.sel,parseVal(t.value,t.dataset.num));render();return;}
  if(t.dataset.chk){setPath(t.dataset.chk,t.checked);render();return;}
  if(t.dataset.chkVal){setPath(t.dataset.chkVal,t.checked?'stopped':'all');render();return;}});
document.addEventListener('input',e=>{const t=e.target,m=t.dataset&&INPUTS[t.dataset.in];if(!m)return;UI[m[0]][m[1]]=t.value;clearTimeout(inT);inT=setTimeout(()=>{UI.focus=t.id;render();},220);});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList&&e.target.classList.contains('oh'))e.target.click();});
function ordText(){
  const cs=new Set(scopeCats()),ls=D.lines.filter(l=>cs.has(l.c)&&!l.nocost&&!l.zero&&(l.p<l.uc||openFlag(l))&&(UI.ord.st==='all'||l.st===UI.ord.st)&&(!UI.ord.below||l.p<l.uc));
  const by=new Map();ls.forEach(l=>(by.get(l.ord)||by.set(l.ord,[]).get(l.ord)).push(l));
  return`Open orders under ${P(S.t.gp,0)} GP (${scopeName()}), ${fmtD(D.max)}\n\n`+[...by.entries()].map(([o,a])=>`${o} · ${tc(a[0].cn)} · ${a[0].rep} · ${a[0].st}\n`+a.map(l=>`  - ${l.d}: price ${Jf(l.p)}, cost ${Jf(l.uc)}, GP ${P(l.gpp)}`).join('\n')).join('\n\n');
}
function csvOut(w){
  const cs=new Set(scopeCats());
  if(w==='ord'){const ls=D.lines.filter(l=>cs.has(l.c)&&!l.nocost&&!l.zero&&(l.p<l.uc||openFlag(l)));dlCsv('open-orders-low-gp.csv',[['Order','Status','Customer','Rep','Area','Category','SKU','Product','Open qty','Price','Cost','GP %','GP']].concat(ls.map(l=>[l.ord,l.st,l.cn,l.rep,l.area,l.c,l.sku,l.d,l.q,l.p,l.uc,l.gpp==null?'':(l.gpp*100).toFixed(1),Math.round(l.gp)])));}
  else if(w==='slip'){const ls=D.slip.filter(r=>cs.has(r.c)&&daysBetween(String(r.dt).slice(0,10),D.max)<UI.slip.days);dlCsv('slipped-through.csv',[['Date','Invoice','Customer','Rep','Area','Category','SKU','Product','Qty','Price','Cost','Sales','GP']].concat(ls.map(r=>[String(r.dt).slice(0,10),r.ref,r.cn,r.rep,r.area,r.c,r.sku,r.d,r.qty,r.price,r.cost,r.rev,r.gp])));}
  else if(w==='slow'){const X=computeExc();dlCsv('slow-movers.csv',[['SKU','Product','Category','Status','On hand','Stock value','Last sold','Sales LY','Sales YTD']].concat(X.slow.map(x=>[x.s.sku,x.s.d,x.s.c,x.s.status,x.s.oh,Math.round(x.i.val),x.s.last_sale||'',Math.round(N(x.s.ly_rev)),Math.round(N(x.s.ytd_rev))])));}
}
(function boot(){const h=(location.hash||'').slice(1).split('/');if(h[0]==='today'||SEGS[h[0]]){S.tab=h[0];if(h[1]&&SEGS[h[0]]&&SEGS[h[0]].some(x=>x[0]===h[1]))S.seg[h[0]]=h[1];}loadAll();setInterval(()=>{if(D&&!LOADING)refreshOpen();},300000);})();
async function refreshOpen(){ // keep open orders current without reloading the history
  try{const rows=await rest('so_ordered_items',`select=${OPEN_COLS}&order_type=eq.SO&open_qty=gt.0&order_status=in.(${OPEN_ST.map(encodeURIComponent).join(',')})&order=order_nbr.asc,line_nbr.asc`);D.open=rows;
    D.lines=rows.map(r=>{const c=foldC(r.item_class),p=N(r.unit_price),uc=N(r.unit_cost),q=N(r.open_qty);return{ord:r.order_nbr,st:r.order_status,cid:r.customer_id,cn:r.customer_name,sku:r.inventory_id,d:r.line_description,c,q,p,uc,oh:N(r.qty_on_hand),rep:normRep(r.salesperson),area:r.sales_area||'–',dt:r.order_date,val:q*p,gp:q*(p-uc),gpp:p>0?(p-uc)/p:null,zero:p<=0,nocost:uc<=0,seg:D.keySeg.get(r.customer_id)||''};}).filter(l=>D.catSet.has(l.c));render();}catch(e){}
}
