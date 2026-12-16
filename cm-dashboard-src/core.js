'use strict';
/* ===== config ===== */
/* Runs inside the DFL portal: /shared/supabase-client.js gives `sb` and SUPABASE_URL, and /shared/auth-guard.js signs the person in.
   Every request carries the signed-in user's token (never the anon key); the database only answers for the approved viewer. */
const SB=SUPABASE_URL;
async function authHdr(){
  const r=await sb.auth.getSession(),s=r&&r.data&&r.data.session;
  if(!s)throw Object.assign(new Error('not signed in'),{status:401});
  return{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+s.access_token};
}
const OPEN_ST=['Open','Back Order','Shipping','On Hold','Credit Hold'];
const NONPROD=new Set(['0','Z-NONSTOCK','SALES']);
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
/* ===== helpers ===== */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=v=>v==null||v===''||isNaN(+v)?0:+v;
const MIN='−';
const J=(v,dp)=>{ if(v==null||isNaN(v))return'–'; const s=v<0?MIN:'',a=Math.abs(v);
  if(a>=1e9)return`${s}J$${(a/1e9).toFixed(2)}B`; if(a>=1e6)return`${s}J$${(a/1e6).toFixed(dp??(a>=1e7?1:2))}M`; if(a>=1e3)return`${s}J$${(a/1e3).toFixed(0)}K`; return`${s}J$${Math.round(a)}`; };
const Jf=v=>v==null||isNaN(v)?'–':(v<0?MIN:'')+'J$'+Math.round(Math.abs(v)).toLocaleString('en-US');
const P=(v,dp=1)=>v==null||!isFinite(v)?'–':(v<0?MIN:'')+Math.abs(v*100).toFixed(dp)+'%';
const SP=(v,dp=0)=>v==null||!isFinite(v)?'–':(v>0?'+':v<0?MIN:'')+Math.abs(v*100).toFixed(dp)+'%';
const PTS=v=>v==null||!isFinite(v)?'–':(v>0?'+':v<0?MIN:'')+Math.abs(v*100).toFixed(1)+' pts';
const SJ=v=>v==null||isNaN(v)?'–':(v>0?'+':'')+J(v);
const cl=v=>v>0?'up':v<0?'dn':'';
const q1=v=>v==null||isNaN(v)?'–':Math.round(v).toLocaleString('en-US');
const div=(a,b)=>b?a/b:null;
const tc=s=>String(s||'').toLowerCase().replace(/(^|[\s(\-/&.])([a-z])/g,(m,a,b)=>a+b.toUpperCase());
const fmtD=d=>{if(!d)return'–';const x=new Date(d+(String(d).length===10?'T12:00:00':''));return isNaN(x)?'–':`${x.getDate()} ${MONTHS[x.getMonth()]} ${x.getFullYear()}`;};
const daysBetween=(a,b)=>Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5);
const ymAdd=(ym,n)=>{let y=Math.floor(ym/100),m=ym%100-1+n;y+=Math.floor(m/12);m=((m%12)+12)%12;return y*100+m+1;};
const ymLab=ym=>`${MONTHS[ym%100-1]} ${String(Math.floor(ym/100)).slice(2)}`;
const ymLabL=ym=>`${MONTHS[ym%100-1]} ${Math.floor(ym/100)}`;
const foldC=c=>c&&String(c).startsWith('STAT')?'STAT':c;
const key=(...a)=>a.join('\u0001');
const REPMAP={'Kimberly Brown':'Oniel Carby','Shallet Marsh.':'Shallet Marsh','SHALLET ROUTE SALES':'Shallet Marsh','Tashelle Wilson':'Phobea Whorms','0':'Unassigned'};
let DEPT=new Set(),REAS=new Map(); // REAS: store id -> the current rep its customer record lists, for stores that were invoiced under a departed rep
 // reps who have left the company (inactive in Acumatica): their stores show as Unassigned and they are not listed as reps
const normRep=(r,cid)=>{if(!r)return'Unassigned';const n=REPMAP[r]||r;return DEPT.has(n)?(REAS.get(cid)||'Unassigned'):n;};
/* the one area each rep belongs to, as set by the sales manager; reps not listed keep the areas of the stores they sell to */
const REPAREA={'Desrick Simpson':'South West','Damita Samuels-Foster':'South West','Eric Smith':'South West','Sheldon Brown':'South West',
  'Yanique Desouza':'South Central','Clerett Holness':'South Central','Rejene Henry':'North West','Dionne Rerrie':'North West','Oniel Carby':'North West',
  'Ruth Ann Lewis':'North East','Kimmone Campbell':'North East','Petronia Tinglin':'South East','Garreth Brown':'South East','Everton Green':'South East',
  'Antonio Williams':'South East','Tudi-ann Lammie':'South East','Kawayne Evans':'South East','Stacy-Ann Bennett Edwards':'Hospitality','Phobea Whorms':'Hospitality'};
function toast(m){const e=document.createElement('div');e.className='toast';e.textContent=m;document.body.appendChild(e);setTimeout(()=>e.remove(),2400);}

/* ===== state ===== */
const DEF={t:{gp:.15,cover:3,slow:180,decl:.10,declMin:500000,retMin:100000,gpFloor:.20},mgr:'All',cat:'All',tab:'today',seg:{}};
const S=Object.assign(JSON.parse(JSON.stringify(DEF)),(()=>{try{return JSON.parse(localStorage.getItem('cmd.v2')||'{}');}catch(e){return{};}})());
S.t=Object.assign({},DEF.t,S.t||{});S.seg=S.seg||{};
S.tab='today'; /* a fresh open always lands on Today (a link with #tab/… in it still goes where it points) */
const saveS=()=>{try{localStorage.setItem('cmd.v2',JSON.stringify({t:S.t,mgr:S.mgr,cat:S.cat,tab:S.tab,seg:S.seg}));}catch(e){}};
const UI={todoF:'all',info:{},sort:{},all:{},ord:{q:'',st:'all',view:'ord',rep:'All',area:'All'},mg:{q:'',days:30,view:'b'},slip:{q:'',days:30,below:false,view:'lines'},
  decl:{open:{},sub:'map',dim:'area',per:'ytd',show:'down',seg:'kc',area:'All',rep:'All',bucket:'ytd',q:'',group:'cc',status:'all'},
  stock:{q:'',view:'out'},slow:{q:'',view:'stock'},prod:{q:'',st:'all',mode:'mom'},
  bo:{q:'',view:'sku',st:'Back Order'},ret:{q:'',days:120,view:'l',per:'y'},proj:{method:'pace'},reps:{exp:{},q:'',show:'all',area:'All'},areas:{q:''},sper:'m',mtab:'ov',msort:{},mpf:'all',pn:{q:'',st:'all',area:'All',seg:'all',cat:'All',view:'p',sst:'all',rst:'all',rprod:'all'},stk:{q:'',st:'all',cat:'All',weeks:8},exs:{q:'',st:'all',cat:'All'},alp:{q:'',st:'all',cat:'All'},pnt:'stop',sto:{q:'',st:'all',per:'m',seg:'all',area:'All',rep:'All'},pen:{q:'',area:'All',exp:{},under:false},gp:{view:'month',a:null,b:null,preset:'prior'}};
let D=null, LOADING=true, ERR=null;
const PEN={state:'idle',rows:[]}; // penetration roll-up, read the first time the tab opens
const STC={}; // one store's product and month detail, read when its pop-up opens

/* ===== data loading ===== */
async function restPage(tbl,q,off,limit,count){
  const H=await authHdr();
  const r=await fetch(`${SB}/rest/v1/${tbl}?${q}${q?'&':''}limit=${limit}&offset=${off}`,{headers:count?{...H,Prefer:'count=exact'}:H});
  if(!r.ok){const e=new Error(`${tbl} ${r.status}`);e.status=r.status;e.body=await r.text().catch(()=>'');throw e;}
  const rows=await r.json(); return{rows,total:count?+((r.headers.get('content-range')||'').split('/')[1]):null};
}
async function rest(tbl,q='',pageSize=1000){
  const first=await restPage(tbl,q,0,pageSize,true); let out=first.rows;
  if(first.rows.length<pageSize||!first.total||first.total<=pageSize)return out;
  const offs=[];for(let o=pageSize;o<first.total;o+=pageSize)offs.push(o);
  for(let i=0;i<offs.length;i+=5){const part=await Promise.all(offs.slice(i,i+5).map(o=>restPage(tbl,q,o,pageSize,false)));part.forEach(p=>out=out.concat(p.rows));}
  return out;
}
/* cmd_open_orders() already limits to open sales-order lines and sorts by order and line, so no filter or order is sent:
   PostgREST rejects a sort or filter on a column that is not in the select list of a function call (HTTP 400). */
const OPEN_COLS='order_nbr,order_status,order_date,customer_id,customer_name,inventory_id,line_description,item_class,open_qty,unit_price,unit_cost,qty_on_hand,salesperson,sales_area,latency_days';
async function loadAll(){
  LOADING=true;ERR=null;for(const k in STC)delete STC[k];PEN.state='idle';PEN.rows=[];render();
  const step=t=>{const e=$('#ldrMsg');if(e)e.textContent=t;};
  try{
    const ok=await sb.rpc('can_view_cmd'); // only the approved viewer gets past here (the tables enforce it too)
    if(ok.error||ok.data!==true)throw Object.assign(new Error('noaccess'),{status:'noaccess'});
    const meta=await rest('cmd_meta','select=*'); if(!meta.length)throw Object.assign(new Error('empty'),{status:'empty'});
    const R={meta:meta[0]}; let n=0; const tot=13;
    const job=(k,tbl,q)=>rest(tbl,q).then(rows=>{R[k]=rows;step(`Loading ${++n} of ${tot}…`);});
    await Promise.all([
      job('cm','cmd_cm','select=*'),job('month','cmd_month','select=*'),job('dim','cmd_dim_month','select=*'),job('week','cmd_week','select=*'),
      job('cust','cmd_cust','select=*'),job('sku','cmd_sku','select=*'),job('skumr','cmd_sku_month','select=*'),job('slip','cmd_slip','select=*'),
      job('retl','cmd_ret_line','select=*'),rest('cmd_rep_sku','select=*').then(rows=>{R.rs=rows;step(`Loading ${++n} of ${tot}…`);}).catch(()=>{R.rs=[];step(`Loading ${++n} of ${tot}…`);}),job('budget','cmd_budget','select=*'),job('mtd','cmd_mtd','select=*'),
      rest('rpc/cmd_open_orders',`select=${OPEN_COLS}`).then(rows=>{R.open=rows;step(`Loading ${++n} of ${tot}…`);})
    ]);
    R.keyc=await rest('customers','select=customer_id,segment&segment=in.(Key,Chain)').catch(()=>[]);
    R.dept=await rest('rpc/cmd_departed_reps','select=name').catch(()=>[]); // salespeople who have left
    R.reas=await rest('rpc/cmd_rep_reassign','select=cid,rep').catch(()=>[]); // who those stores belong to now
    R.reti=await rest('cmd_ret_info','select=*').catch(()=>[]); // return reason + invoice match for each credit memo line
    R.give=await rest('cmd_give','select=*').catch(()=>[]); // giveaway accounts by type and category
    R.reptot=await rest('cmd_rep_total','select=*').catch(()=>[]); // each rep's whole-month target and sales (all categories), same as the Rep Tracker
    R.inact=await rest('rpc/cmd_inactive_cust','select=cid').catch(()=>[]); // customers that are no longer active in Acumatica
    // budget-pace caches already used by the old dashboard; optional, the page still works without them
    const fp=String(Number(String(R.meta.maxdate).slice(0,4))*100+Number(String(R.meta.maxdate).slice(5,7)));R.fp=fp;
    try{const f=`&financial_period=eq.${fp}`;
      [R.crep,R.ccust,R.cny,R.csum]=await Promise.all([
        rest('cat_rep_cache','select=item_class,salesperson,area,budget_full,budget_mtd,actual_mtd,pct_to_budget,gap_mtd,gross_profit,gp_pct,budgeted_custs,active_custs,penetration_pct'+f),
        rest('cat_cust_cache','select=item_class,customer_id,customer_name,salesperson,area,tier,budget_full,budget_mtd,actual_mtd,pct_to_budget,gap_mtd,last_purchase_date'+f),
        rest('cat_sku_not_yet_cache','select=inventory_id,item_class,customer_id,customer_name,area,tier,ytd_avg_rev,ytd_avg_cases,last_purchase_date'+f),
        rest('cat_summary_cache','select=item_class,budget_full,budget_mtd,actual_mtd,pct_to_budget,gap_mtd,pct_month_elapsed,pace_gap_pct,pace_status'+f)]);
    }catch(e){R.crep=R.ccust=R.cny=R.csum=null;}
    D=prep(R);indexDim();QI=null;
  }catch(e){ERR=e;D=null;}
  LOADING=false;if(typeof LASTLOAD!=='undefined')LASTLOAD=Date.now();render();
}

/* ===== derived data ===== */
function prep(R){
  const d=R;
  d.max=String(R.meta.maxdate).slice(0,10); d.curY=+d.max.slice(0,4); d.curM=+d.max.slice(5,7); d.curYm=d.curY*100+d.curM; d.lastYm=ymAdd(d.curYm,-1);
  d.mon=new Map(); R.month.forEach(r=>{(d.mon.get(r.c)||d.mon.set(r.c,new Map()).get(r.c)).set(r.ym,r);});
  d.mtdBy=new Map(R.mtd.map(r=>[r.c,r]));
  d.bud=new Map(); R.budget.forEach(r=>{(d.bud.get(r.c)||d.bud.set(r.c,{}).get(r.c))[r.month_number]=N(r.budget);});
  d.reti=new Map((R.reti||[]).map(r=>[r.ref+'|'+(r.sku||''),r]));
  d.cmOf=new Map(); R.cm.forEach(r=>d.cmOf.set(r.cls,r.manager)); d.cmSort=new Map(R.cm.map(r=>[r.manager,r.sort]));
  d.give=R.give||[];d.repTot=new Map((R.reptot||[]).map(r=>[String(r.rep).toLowerCase(),r]));d.skuBy=new Map(R.sku.map(s=>[s.sku,s]));d.rs=R.rs||[];
  /* Only active customers and active products are listed anywhere on the dashboard. Money totals (cmd_month, cmd_sku_month) still
     include everything that was sold, so they match Acumatica. skuAll keeps every product for the GP bridge, which adds up to those totals. */
  DEPT=new Set((R.dept||[]).map(r=>r.name));REAS=new Map((R.reas||[]).map(r=>[r.cid,r.rep]));
  const fxR=r=>DEPT.has(r.rep)?{...r,rep:REAS.get(r.cid)||'Unassigned'}:r;
  R.cust=R.cust.map(fxR);R.slip=R.slip.map(fxR);R.retl=R.retl.map(fxR);R.rs=(R.rs||[]).map(r=>r.dim==='rep'&&DEPT.has(r.k)?{...r,k:'Unassigned'}:r);
  d.skuAll=R.sku;d.custAll=R.cust;d.inactC=new Set((R.inact||[]).map(r=>r.cid));
  const skOk=sku=>{const s=d.skuBy.get(sku);return !s||!s.status||s.status==='Active';};
  d.sku=R.sku.filter(s=>!s.status||s.status==='Active');d.cust=R.cust.filter(r=>!d.inactC.has(r.cid));
  d.slip=R.slip.filter(r=>!d.inactC.has(r.cid)&&skOk(r.sku));d.retl=R.retl.filter(r=>!d.inactC.has(r.cid)&&skOk(r.sku));
  d.skum=new Map(); R.skumr.forEach(r=>{(d.skum.get(r.sku)||d.skum.set(r.sku,{}).get(r.sku))[r.ym]=r;});
  d.keySeg=new Map(R.keyc.map(r=>[r.customer_id,r.segment]));
  // category order: by this year's sales
  const ytdOf=c=>[...(d.mon.get(c)||new Map()).values()].filter(r=>Math.floor(r.ym/100)===d.curY).reduce((a,r)=>a+N(r.rev),0);
  d.cats=[...d.mon.keys()].sort((a,b)=>ytdOf(b)-ytdOf(a));
  d.catSet=new Set(d.cats);
  d.mgrs=[...new Set(R.cm.map(r=>r.manager))].sort((a,b)=>(d.cmSort.get(a)??99)-(d.cmSort.get(b)??99));
  // open order lines
  d.lines=R.open.map(r=>{const c=foldC(r.item_class),p=N(r.unit_price),uc=N(r.unit_cost),q=N(r.open_qty);
    return{ord:r.order_nbr,st:r.order_status,cid:r.customer_id,cn:r.customer_name,sku:r.inventory_id,d:r.line_description,c,q,p,uc,oh:N(r.qty_on_hand),rep:normRep(r.salesperson,r.customer_id),area:r.sales_area||'–',dt:r.order_date,
      val:q*p,gp:q*(p-uc),gpp:p>0?(p-uc)/p:null,zero:p<=0,nocost:uc<=0,seg:d.keySeg.get(r.customer_id)||''};}).filter(l=>d.catSet.has(l.c));
  /* The rep, store and category targets for the month come from older caches that spread each budget over the shared working-days calendar
     (December: 22 days). The dashboard's own count (cmd_meta, December: 17 days) is the one to use, so re-spread the full-month budget here. */
  const wtM=N(R.meta.wd_total),weM=N(R.meta.wd_elapsed),frM=wtM?Math.min(1,weM/wtM):null;
  const pace=r=>{if(frM==null)return r;const bm=N(r.budget_full)*frM;return{...r,budget_mtd:bm,gap_mtd:N(r.actual_mtd)-bm};};
  R.crep=(R.crep||[]).map(pace);R.ccust=(R.ccust||[]).map(pace);R.csum=(R.csum||[]).map(r=>frM==null?r:{...pace(r),pct_month_elapsed:frM*100});
  const fold=r=>({...r,c:foldC(r.item_class),rep:normRep(r.salesperson,r.customer_id)});
  d.hasCat=!!(R.crep&&R.crep.length);
  d.cr=(R.crep||[]).map(fold).filter(r=>d.catSet.has(r.c));d.cc=(R.ccust||[]).map(fold).filter(r=>d.catSet.has(r.c));
  d.ny=(R.cny||[]).map(fold).filter(r=>d.catSet.has(r.c));
  d.cs=new Map();(R.csum||[]).forEach(r=>{const c=foldC(r.item_class);if(!d.catSet.has(c))return;const o=d.cs.get(c)||d.cs.set(c,{c,budget_full:0,budget_mtd:0,actual_mtd:0,pct_month_elapsed:N(r.pct_month_elapsed)}).get(c);o.budget_full+=N(r.budget_full);o.budget_mtd+=N(r.budget_mtd);o.actual_mtd+=N(r.actual_mtd);});
  d.skuMonthsList=[...new Set(R.skumr.map(r=>r.ym))].sort();
  return d;
}
const skuOk=sku=>{const s=D.skuBy.get(sku);return !s||!s.status||s.status==='Active';};
const cmOf=c=>D.cmOf.get(c)||'No manager';
const inScope=c=>S.cat!=='All'?c===S.cat:(S.mgr==='All'||cmOf(c)===S.mgr);
const scopeCats=()=>D.cats.filter(inScope);
const scopeName=()=>S.cat!=='All'?S.cat:S.mgr==='All'?'All categories':`${S.mgr}'s categories`;

/* ===== period maths ===== */
function monthsOf(c){return D.mon.get(c)||new Map();}
function sumMon(cats,yms,f){let t=0;for(const c of cats){const m=D.mon.get(c);if(!m)continue;for(const y of yms){const r=m.get(y);if(r)t+=N(r[f]);}}return t;}
function ytdYms(y,lastM){const o=[];for(let m=1;m<=lastM;m++)o.push(y*100+m);return o;}
/* day-aligned YTD: finished months + month-to-date (and the same days last year) */
function ytdPart(cats){
  const fin=ytdYms(D.curY,D.curM-1),lfin=ytdYms(D.curY-1,D.curM-1);let rev=sumMon(cats,fin,'rev'),gp=sumMon(cats,fin,'gp'),lrev=sumMon(cats,lfin,'rev'),lgp=sumMon(cats,lfin,'gp');
  for(const c of cats){const m=D.mtdBy.get(c);if(m){rev+=N(m.rev);gp+=N(m.gp);lrev+=N(m.ly_rev);lgp+=N(m.ly_gp);}}
  return{rev,gp,lrev,lgp,gpp:div(gp,rev),lgpp:div(lgp,lrev),yoy:lrev?rev/lrev-1:null};
}
const PERS={ytd:'Year to date (finished months)',l3m:'Last 3 finished months',l1m:'Last finished month',l12m:'Last 12 finished months'};
function periodYms(k){const lm=D.lastYm;let cur;
  if(k==='ytd'){cur=ytdYms(Math.floor(lm/100),lm%100);} else{const n=k==='l3m'?3:k==='l1m'?1:12;cur=[];for(let i=n-1;i>=0;i--)cur.push(ymAdd(lm,-i));}
  return{cur,prev:cur.map(y=>ymAdd(y,-12)),label:`${ymLabL(cur[0])}${cur.length>1?' – '+ymLabL(cur[cur.length-1]):''} vs same months last year`};}
function dimSum(dim,c,k,yms){let t={rev:0,gp:0};const rows=D.dimIdx[dim+'|'+c+'|'+k];if(!rows)return t;for(const y of yms){const r=rows[y];if(r){t.rev+=N(r.rev);t.gp+=N(r.gp);}}return t;}
function indexDim(){D.dimIdx={};D.dim.forEach(r=>{const k=r.dim+'|'+r.c+'|'+r.k;(D.dimIdx[k]||(D.dimIdx[k]={}))[r.ym]=r;});}

/* ===== exceptions (feed the Overview) ===== */
function openFlag(l){return !l.nocost&&!l.zero&&l.gpp!=null&&l.gpp<S.t.gp;}
function stockInfo(s){
  const wk=N(s.q13)/13, cover=wk>0?N(s.oh)/wk:null, active=!s.status||s.status==='Active';
  const days=s.last_sale?daysBetween(String(s.last_sale).slice(0,10),D.max):null;
  const demand=N(s.q13)>0||N(s.open_qty)>0;
  const out=active&&N(s.oh)<=0&&demand, low=active&&N(s.oh)>0&&cover!=null&&cover<S.t.cover;
  const val=Math.max(0,N(s.oh))*(N(s.avg_cost)||N(s.list_price)*.7||0);
  const slow=N(s.oh)>0&&(days==null||days>=S.t.slow);
  const dormant=active&&N(s.oh)<=0&&(days==null||days>=S.t.slow)&&!demand&&N(s.ytd_rev)+N(s.ly_rev)>0;
  const over=!slow&&N(s.oh)>0&&cover!=null&&cover>52&&N(s.q13)>0;
  return{wk,cover,active,days,out,low,val,slow,dormant,over,price:div(N(s.ytd_rev),N(s.ytd_qty))};
}
function computeExc(){
  const cats=scopeCats(),cs=new Set(cats),X={};
  const ol=D.lines.filter(l=>cs.has(l.c));
  X.below=ol.filter(l=>!l.nocost&&!l.zero&&l.p<l.uc);X.low=ol.filter(l=>openFlag(l)&&l.p>=l.uc);
  X.belowOrders=new Set(X.below.map(l=>l.ord)).size;X.lowOrders=new Set(X.low.map(l=>l.ord)).size;
  X.belowLoss=-X.below.reduce((a,l)=>a+l.gp,0);
  const sl=D.slip.filter(r=>cs.has(r.c)&&daysBetween(String(r.dt).slice(0,10),D.max)<30);X.slipNeg=sl.filter(r=>N(r.gp)<0);X.slipLow=sl.filter(r=>N(r.gp)>=0&&N(r.rev)>0&&N(r.gp)/N(r.rev)<S.t.gp);
  X.slipLoss=-X.slipNeg.reduce((a,r)=>a+N(r.gp),0);
  const sk=D.sku.filter(s=>cs.has(s.c)).map(s=>({s,i:stockInfo(s)}));X.sk=sk;
  X.out=sk.filter(x=>x.i.out);X.lowStock=sk.filter(x=>x.i.low);X.slow=sk.filter(x=>x.i.slow);X.slowVal=X.slow.reduce((a,x)=>a+x.i.val,0);
  X.dormant=sk.filter(x=>x.i.dormant);
  X.decl=sk.filter(x=>declMajor(x.s));
  const bo=ol.filter(l=>l.st==='Back Order');X.bo=bo;X.boVal=bo.reduce((a,l)=>a+l.val,0);X.openVal=ol.reduce((a,l)=>a+l.val,0);
  X.retBig=D.retl.filter(r=>cs.has(r.c)&&daysBetween(String(r.dt).slice(0,10),D.max)<30&&N(r.amt)>=S.t.retMin);
  const y=ytdPart(cats);X.y=y;
  return X;
}
function declMajor(s){const ly=N(s.ly_rev),ytd=N(s.ytd_rev),d=ytd-ly;return ly>=S.t.declMin&&d<0&&-d/ly>=S.t.decl&&-d>=S.t.declMin*.2;}

/* ===== projection ===== */
function projFor(cats){
  const wt=N(D.meta.wd_total),we=N(D.meta.wd_elapsed),m=D.curM;let mtd=0,gp=0,ly=0,lyf=0,lygp=0,lyfgp=0,bud=0;
  for(const c of cats){const r=D.mtdBy.get(c);if(r){mtd+=N(r.rev);gp+=N(r.gp);ly+=N(r.ly_rev);lyf+=N(r.ly_full_rev);lygp+=N(r.ly_gp);lyfgp+=N(r.ly_full_gp);}bud+=(D.bud.get(c)||{})[m]||0;}
  const pace=we>0?mtd/we*wt:null;
  let ratio=ly>0?mtd/ly:null; if(ratio!=null)ratio=Math.min(4,Math.max(.25,ratio));
  const seas=ratio!=null?mtd+Math.max(0,lyf-ly)*ratio:null;
  const gpp=div(gp,mtd);
  // year view
  const fin=ytdYms(D.curY,m-1),finLy=ytdYms(D.curY-1,m-1),fullLy=ytdYms(D.curY-1,12);
  const ytdFin=sumMon(cats,fin,'rev'),ytdFinGp=sumMon(cats,fin,'gp'),lyYear=sumMon(cats,fullLy,'rev'),lyYearGp=sumMon(cats,fullLy,'gp');
  let budYear=0;for(const c of cats){const b=D.bud.get(c)||{};for(let k=1;k<=12;k++)budYear+=b[k]||0;}
  return{wt,we,mtd,gp,gpp,pace,seas,ly,lyf,bud,ytdFin,ytdFinGp,lyYear,lyYearGp,budYear,lyfgp,lygp};
}
const projVal=(p,method)=>method==='seas'?p.seas:p.pace;
