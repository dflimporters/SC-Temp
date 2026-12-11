/* ===== SALES: reps, areas, stores, products. One snapshot per page, a tabbed pop-up for the detail ===== */
const SPER=[['m','This month'],['q','Last 90 days'],['y','Year to date']];
const SPN={m:'this month',q:'the last 90 days',y:'this year'};
const SFLD={m:['mtd','ly_mtd'],q:['d90','ly90'],y:['ytd','lytd']};
const SCOL={ok:'#1A8F4C',mid:'#C47A1A',bad:'#D63B3B',na:'#6B7894'};
const lc=s=>String(s==null?'':s).toLowerCase();
const pmode=per=>per==='m'&&D.hasCat?'bud':'ly';
const xseg=(path,opts,cur)=>`<div class="xseg" role="group">${opts.map(([v,l,n])=>`<button type="button" data-set="${path}" data-val="${esc(v)}" aria-pressed="${String(cur)===String(v)}">${esc(l)}${n!=null?`<em>${n}</em>`:''}</button>`).join('')}</div>`;
const xpill=(k,t)=>`<span class="xpill ${k}">${esc(t)}</span>`;
const xgp=v=>v==null?'–':`<span class="xgp ${v<.2?'lo':v>=.4?'hi':''}">${(v*100).toFixed(1)}%</span>`;
const dAgo=d=>{if(!d)return'–';const n=daysBetween(String(d).slice(0,10),D.max);return n<=0?'Today':n+'d ago';};
const daysAgo=d=>{if(!d)return'–';const n=daysBetween(String(d).slice(0,10),D.max);return n<=0?'today':n===1?'1 day ago':n+' days ago';};

/* ---------- who is in the list, for a period ---------- */
function statusOf(e,mode){
  if(mode==='bud'){if(!(e.b>0))return{k:'na',t:'No budget'};const p=e.a/e.b;return p>=.97?{k:'ok',t:'On track'}:p>=MTDBEHIND?{k:'mid',t:'Slightly behind'}:{k:'bad',t:'Follow up'};}
  if(!(e.b>0))return e.a>0?{k:'ok',t:'New'}:{k:'na',t:'No sales'};const p=e.a/e.b-1;return p>=0?{k:'ok',t:'Growing'}:p>=-.10?{k:'mid',t:'Slightly down'}:{k:'bad',t:'Down'};
}
function whoSits(){ // which areas a rep sells in, and which reps sell in an area, from the customer list
  const rA=new Map(),aR=new Map();
  D.cust.forEach(r=>{const rp=r.rep||'Unassigned',ar=r.area||'Unassigned';
    (rA.get(lc(rp))||rA.set(lc(rp),new Map()).get(lc(rp))).set(ar,(rA.get(lc(rp)).get(ar)||0)+N(r.ytd)+N(r.lytd));
    (aR.get(lc(ar))||aR.set(lc(ar),new Map()).get(lc(ar))).set(rp,(aR.get(lc(ar)).get(rp)||0)+N(r.ytd)+N(r.lytd));});
  D.cr.forEach(r=>{const rp=r.rep,ar=r.area||'Unassigned';
    (rA.get(lc(rp))||rA.set(lc(rp),new Map()).get(lc(rp))).set(ar,(rA.get(lc(rp)).get(ar)||0)+1e9);
    (aR.get(lc(ar))||aR.set(lc(ar),new Map()).get(lc(ar))).set(rp,(aR.get(lc(ar)).get(rp)||0)+1e9);});
  return{rA,aR};
}
function entities(dim,per){
  const cats=new Set(scopeCats()),mode=pmode(per),M=new Map(),fl=SFLD[per],W=whoSits();
  const get=k=>{const id=lc(k);let o=M.get(id);if(!o){o={k,sub:'',a:0,b:0,full:0,gp:0,rev:0,bo:0,bt:0,cats:new Map(),act:0};M.set(id,o);}return o;};
  const cat=(o,c)=>o.cats.get(c)||(o.cats.set(c,{c,a:0,b:0,gp:0,rev:0}),o.cats.get(c));
  if(mode==='bud'){
    D.cr.filter(r=>cats.has(r.c)).forEach(r=>{const o=get(dim==='rep'?r.rep:(r.area||'Unassigned')),c=cat(o,r.c),a=N(r.actual_mtd),b=N(r.budget_mtd),g=N(r.gross_profit);
      o.a+=a;o.b+=b;o.full+=N(r.budget_full);o.gp+=g;o.rev+=a;o.bt+=N(r.budgeted_custs);o.bo+=N(r.active_custs);o.act++;c.a+=a;c.b+=b;c.gp+=g;c.rev+=a;});
  }else{
    D.rs.filter(r=>r.dim===dim&&cats.has(r.c)).forEach(r=>{const o=get(r.k),c=cat(o,r.c),a=N(r[fl[0]]),b=N(r[fl[1]]),g=N(r.gp_ytd);
      o.a+=a;o.b+=b;o.gp+=g;o.rev+=N(r.ytd);o.act+=N(r.ytd)+N(r.mtd)+N(r.d90);c.a+=a;c.b+=b;c.gp+=g;c.rev+=N(r.ytd);});
    const A=new Map(),B=new Map(),key=dim==='rep'?'rep':'area';
    D.cust.filter(r=>cats.has(r.c)).forEach(r=>{const k=lc(r[key]||'Unassigned'),cid=r.cid;if(N(r[fl[0]])>0)(A.get(k)||A.set(k,new Set()).get(k)).add(cid);if(N(r[fl[1]])>0)(B.get(k)||B.set(k,new Set()).get(k)).add(cid);});
    M.forEach((o,id)=>{o.bo=(A.get(id)||new Set()).size;o.bt=(B.get(id)||new Set()).size;});
  }
  /* Everyone and All categories: a rep's row is their whole monthly target and whole sales (every category, same as the Rep Tracker), not only the categories that have a manager. Target so far is re-spread over the dashboard's own working days. */
  if(mode==='bud'&&dim==='rep'&&S.cat==='All'&&S.mgr==='All'&&D.repTot&&D.repTot.size){
    const wt=N(D.meta.wd_total),fr=wt?Math.min(1,N(D.meta.wd_elapsed)/wt):1;
    M.forEach((o,id)=>{const t=D.repTot.get(id);if(t&&N(t.budget_full)>0){o.a=N(t.actual_mtd);o.full=N(t.budget_full);o.b=o.full*fr;}});
  }
  const sub=(m,id)=>[...(m.get(id)||new Map()).entries()].sort((x,y)=>y[1]-x[1]).slice(0,3).map(x=>x[0]);
  const budReps=dim==='rep'&&D.hasCat?new Set(D.cr.map(r=>lc(r.rep))):null; // the reps who carry a budget, so the list is the same for every period
  const out=[...M.values()].filter(o=>mode==='bud'?(o.a||o.b):(o.act>0&&(o.a||o.b)&&(!budReps||budReps.has(lc(o.k)))));
  out.forEach(o=>{o.sub=dim==='rep'&&REPAREA[o.k]?REPAREA[o.k]:(dim==='rep'?sub(W.rA,lc(o.k)):sub(W.aR,lc(o.k))).join(', ');o.gap=o.a-o.b;o.pc=o.b>0?o.a/o.b-1:null;o.st=statusOf(o,mode);o.gpp=div(o.gp,o.rev);o.mode=mode;});
  return out.sort((a,b)=>a.gap-b.gap);
}
/* ---------- everything the pop-up shows about one rep or area ---------- */
function entDetail(dim,k,per){
  const cats=new Set(scopeCats()),mode=pmode(per),fl=SFLD[per],e=entities(dim,per).find(x=>lc(x.k)===lc(k));if(!e)return null;
  const reps=new Set();if(dim==='rep')reps.add(lc(k));else{D.cr.forEach(r=>{if(lc(r.area||'Unassigned')===lc(k))reps.add(lc(r.rep));});}
  const mine=r=>dim==='rep'?lc(r.rep)===lc(k):(lc(r.area||'Unassigned')===lc(k)||reps.has(lc(r.rep)));
  const mineC=r=>dim==='rep'?lc(r.rep)===lc(k):(reps.has(lc(r.rep))||lc(r.area||'')===lc(k));
  const cu=new Map();
  if(mode==='bud'){D.cc.filter(r=>cats.has(r.c)&&mineC(r)).forEach(r=>{const x=cu.get(r.customer_id)||cu.set(r.customer_id,{cid:r.customer_id,n:tc(r.customer_name),t:r.tier||'',a:0,b:0,last:null,cats:[]}).get(r.customer_id);
      x.a+=N(r.actual_mtd);x.b+=N(r.budget_mtd);x.cats.push(r.c);if(r.last_purchase_date&&(!x.last||r.last_purchase_date>x.last))x.last=r.last_purchase_date;});}
  else{D.cust.filter(r=>cats.has(r.c)&&(dim==='rep'?lc(r.rep)===lc(k):lc(r.area||'Unassigned')===lc(k))).forEach(r=>{const x=cu.get(r.cid)||cu.set(r.cid,{cid:r.cid,n:tc(r.cn),t:r.seg||'',a:0,b:0,last:null,cats:[]}).get(r.cid);
      x.a+=N(r[fl[0]]);x.b+=N(r[fl[1]]);x.cats.push(r.c);if(r.last_sale&&(!x.last||r.last_sale>x.last))x.last=r.last_sale;});}
  const custs=[...cu.values()].filter(x=>x.b>0||x.a>0).map(x=>({...x,gap:x.a-x.b,pc:x.b>0?x.a/x.b-1:null,top:x.cats[0]}));
  const cuL=custs.filter(x=>x.b>0).sort((a,b)=>a.gap-b.gap);
  const nb=custs.filter(x=>x.b>0&&x.a<=0).sort((a,b)=>b.b-a.b);
  const pp=UI.mpp||per,fp=SFLD[pp],pm=new Map();D.rs.filter(r=>r.dim===dim&&lc(r.k)===lc(k)&&cats.has(r.c)&&skuOk(r.sku)).forEach(r=>{const x=pm.get(r.sku)||pm.set(r.sku,{sku:r.sku,c:r.c,a:0,b:0}).get(r.sku);x.a+=N(r[fp[0]]);x.b+=N(r[fp[1]]);});
  const prods=[...pm.values()].map(x=>{const s=D.skuBy.get(x.sku);return{...x,n:s?shortName(s.d):x.sku,d:x.a-x.b};}).filter(x=>Math.abs(x.d)>=5000);
  const pdn=prods.filter(x=>x.d<0).sort((a,b)=>a.d-b.d),pup=prods.filter(x=>x.d>0).sort((a,b)=>b.d-a.d);
  const cl2=[...e.cats.values()].filter(c=>c.a||c.b).map(c=>({...c,gap:c.a-c.b,gpp:div(c.gp,c.rev)})).sort((a,b)=>a.gap-b.gap);
  return{e,mode,per,pp,custs:cuL,cup:custs.filter(x=>x.b>0&&x.gap>0).sort((a,b)=>b.gap-a.gap),nb,pdn,pup,cats:cl2};
}
const WIN_ONE=100000,WIN_CAT=250000; // a win has to be this big before it is called a win
const GAPW=(m)=>m==='bud'?['Behind budget by','Ahead of budget by']:['Down on last year by','Up on last year by'];
function todoText(d){
  const p=[],c0=d.custs[0],c1=d.custs[1],pr=d.pdn[0];
  if(c0&&c0.gap<0)p.push(`Call ${esc(c0.n)}${c1&&c1.gap<0?' and '+esc(c1.n):''} first.`);
  if(pr)p.push(`Find out why ${esc(pr.n)} has slowed.`);
  if(d.nb.length)p.push(`${d.nb.length} customer${d.nb.length===1?' has':'s have'} not bought ${d.mode==='bud'?'yet this month':'in this period'}. Start with the biggest.`);
  return p.join(' ')||'Nothing is flagged here. Find out what is working and share it.';
}
/* sortable tables inside the pop-up */
const msortOf=(t,def)=>(UI.msort&&UI.msort[t])||def;
const sortRows=(rows,t,def,keyf)=>{const o=msortOf(t,def);return rows.slice().sort((a,b)=>{const x=keyf(a,o.k),y=keyf(b,o.k);const r=(typeof x==='string'||typeof y==='string')?String(x==null?'':x).localeCompare(String(y==null?'':y)):(x==null?-Infinity:x)-(y==null?-Infinity:y);return(r||0)*o.d;});};
const xth=(t,k,label,def,num)=>{const o=msortOf(t,def),on=o.k===k;return`<button type="button" class="xth ${on?'on':''}" data-msort="${t}|${k}" ${num?'data-num="1"':''} aria-label="Sort by ${esc(label)}">${label}<i>${on?(o.d>0?'▲':'▼'):'↕'}</i></button>`;};
function custExtra(dim,k,cats){ // gp % and what each customer normally buys, by customer
  const gp=new Map(),ny=new Map();
  D.cust.filter(r=>cats.has(r.c)).forEach(r=>{const x=gp.get(r.cid)||gp.set(r.cid,{gp:0,rev:0,ytd:0}).get(r.cid);x.gp+=N(r.gp_ytd);x.rev+=N(r.ytd);x.ytd+=N(r.ytd);});
  (D.ny||[]).filter(r=>cats.has(r.c)).forEach(r=>{const x=ny.get(r.customer_id)||ny.set(r.customer_id,{usual:0,items:[]}).get(r.customer_id);x.usual+=N(r.ytd_avg_rev);x.items.push([N(r.ytd_avg_rev),r.inventory_id]);});
  const ly=new Map(),f=UI.sper==='m'?['d30','ly30']:SFLD[UI.sper]; // cmd_cust has no month-to-date columns, so the month view uses the last 30 days
  D.cust.filter(r=>cats.has(r.c)).forEach(r=>{const x=ly.get(r.cid)||ly.set(r.cid,{a:0,b:0}).get(r.cid);x.a+=N(r[f[0]]);x.b+=N(r[f[1]]);});
  return{gp,ny,ly};
}
function entModal(dim,k){
  const per=UI.sper,d=entDetail(dim,k,per);if(!d)return'';
  const e=d.e,bud=d.mode==='bud',tab=UI.mtab||'ov',col=hcol(e.k),gw=GAPW(d.mode),name=dim==='rep'?e.k:tc(e.k),cats=new Set(scopeCats());
  const X=custExtra(dim,k,cats),sym=(t,l)=>l;
  const mc=D.cust.filter(r=>cats.has(r.c)&&(dim==='rep'?lc(r.rep)===lc(k):lc(r.area||'Unassigned')===lc(k)));
  const gs=(a,b)=>{let ra=0,ga=0;mc.forEach(r=>{ra+=N(r[a]);ga+=N(r[b]);});return ra>0?ga/ra:null;};
  const mNow=per==='m'?gs('mtd','gp_mtd'):per==='y'?gs('ytd','gp_ytd'):null,mThen=per==='m'?gs('ly_mtd','gp_ly_mtd'):per==='y'?gs('lytd','gp_lytd'):null,mDel=mNow!=null&&mThen!=null?mNow-mThen:null;
  const nbw=UI.nbw||'p';let nbL=d.nb;
  if(nbw!=='p'){const n0=Number(nbw),m=new Map();mc.forEach(r=>{const x=m.get(r.cid)||m.set(r.cid,{cid:r.cid,n:tc(r.cn),t:r.seg||'',a:0,b:0,last:null,cats:[]}).get(r.cid);x.b+=N(r.lytd);x.a+=N(r.ytd);x.cats.push(r.c);if(r.last_sale&&(!x.last||r.last_sale>x.last))x.last=r.last_sale;});
    nbL=[...m.values()].filter(x=>x.a+x.b>0&&x.b>0&&(!x.last||daysBetween(String(x.last).slice(0,10),D.max)>=n0)).map(x=>({...x,gap:0,top:x.cats[0]})).sort((p,q)=>q.b-p.b);}
  const A=bud?'Actual':'Actual',B=bud?'Target':'Last year',G=bud?'Gap':'Change';
  const hot=e.gap<0,gc=hot?'#D63B3B':'#1A8F4C';
  const tiles=[['Actual',J(e.a),bud?`of ${J(e.b)} target`:`vs ${J(e.b)} last year`,'#3B63D4'],[bud?'Gap':'Change',SJ(e.gap),bud?(e.gap<0?'behind target':'ahead of target'):(e.pc==null?'':SP(e.pc)),gc],['Margin',e.gpp==null?'–':P(e.gpp),mDel!=null?`<span class="dchip" style="color:${mDel<-.0005?'#FFB4B4':mDel>.0005?'#8FF5B5':'#E4E9F7'}">${mgPts(mDel)} on LY</span>`:(per==='q'?'last 90 days':''),'#7A4BC4'],bud?['Customers',`${e.bo} of ${e.bt}`,e.bt?P(e.bo/e.bt,0)+' have bought':'','#C47A1A']:['Customers',String(e.bo),`vs ${e.bt} last year`,'#C47A1A']];
  const tl=`<div class="xtiles">${tiles.map(([l,v,sb,c])=>`<div style="--tc:${c}"><small>${l}</small><b>${v}</b><em>${sb||'&nbsp;'}</em></div>`).join('')}</div>`;
  const ov=(h,a)=>`<div class="xov"><div class="xov-h"><span>Type</span><span>${h}</span><span>Status</span></div>${a.map(([l,t,p,c])=>`<div class="xov-r"><span class="il">${l}</span><span class="iv">${t}</span><span class="st"><span class="pill ${c}">${p}</span></span></div>`).join('')}</div>`;
  const totNeg=d.cats.filter(c=>c.gap<0).reduce((a,c)=>a+c.gap,0);
  const cB=d.cats[0],cW=d.cats[d.cats.length-1];
  const drag=[],win=[];
  if(cB&&cB.gap<0)drag.push(['Category',`${esc(cB.c)} is ${totNeg?Math.round(cB.gap/totNeg*100):0}% of the shortfall (${SJ(cB.gap)})`,'Behind','red']);
  if(d.custs[0]&&d.custs[0].gap<0)drag.push(['Customer',`${esc(d.custs[0].n)} is ${J(-d.custs[0].gap)} ${bud?'behind target so far':'down on last year'}`,'Dropping','red']);
  if(d.pdn[0])drag.push(['Product',`${esc(d.pdn[0].n)} is ${J(-d.pdn[0].d)} down ${bud?'on the same days last year':'on last year'}`,'Down','red']);
  if(cW&&cW.gap>=WIN_CAT&&cW!==cB)win.push(['Category',`${esc(cW.c)} is ahead by ${J(cW.gap)}`,'Strong','green']);
  if(d.cup[0]&&d.cup[0].gap>=WIN_ONE)win.push(['Customer',`${esc(d.cup[0].n)} is ${J(d.cup[0].gap)} ${bud?'ahead of target so far':'up on last year'}`,'Growing','green']);
  if(d.pup[0]&&d.pup[0].d>=WIN_ONE)win.push(['Product',`${esc(d.pup[0].n)} is ${J(d.pup[0].d)} up ${bud?'on the same days last year':'on last year'}`,'Up','green']);
  const lim=(key,l,n)=>UI.all[key]?l:l.slice(0,n),more=(key,n,max)=>n>max?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${n}`}</button></div>`:'';
  const dayOf=x=>x||'';
  let body,one=true;
  if(tab==='ov'){one=false;body=`${tl}<h5>Biggest drag</h5>${drag.length?ov('What is dragging',drag):'<p class="mtxt">Nothing is dragging.</p>'}<h5>Biggest win</h5>${win.length?ov('What is helping',win):`<p class="mtxt">No standout win yet. Only wins of ${J(WIN_ONE)} or more are listed.</p>`}`;}
  else if(tab==='ca'){
    body=`<div class="xboxi"><div class="xcat h"><span>Category</span><span>Achieved</span><span class="n">${A}</span><span class="n">${B}</span><span class="n">${G}</span><span class="n">Margin</span></div>${d.cats.map(c=>{const p=c.b>0?c.a/c.b:null,w=p==null?100:Math.max(0,Math.min(100,p*100)),cc=p==null||p>=1?SCOL.ok:p>=.9?SCOL.mid:SCOL.bad;return`<div class="xcat"><span class="nm"><i style="background:${catCol(c.c)}"></i><b>${esc(c.c)}</b></span><span class="bz"><i><u style="width:${w.toFixed(0)}%;background:${cc}"></u></i><b>${p==null?'New':Math.round(p*100)+'%'}</b></span><span class="n"><b>${J(c.a)}</b></span><span class="n">${J(c.b)}</span><span class="n"><b class="${cl(c.gap)}">${SJ(c.gap)}</b></span><span class="n">${c.gpp==null?'–':Math.round(c.gpp*100)+'%'}</span></div>`;}).join('')}</div>`;}
  else if(tab==='cu'){
    const DEF={k:'gap',d:1},rows=d.custs.map(x=>{const g=X.gp.get(x.cid),y=X.ly.get(x.cid),ta=bud?(y?y.a:0):x.a,tb=bud?(y?y.b:0):x.b,[tk,tt]=storeStatus(ta,tb);return{...x,gpp:g&&g.rev>0?g.gp/g.rev:null,tk,tt,tpc:tb>0?ta/tb-1:null,ta,tb};});
    const l=lim('mcu',sortRows(rows,'cu',DEF,(x,key)=>({n:lc(x.n),t:x.t,a:x.a,b:x.b,gap:x.gap,gp:x.gpp,tr:x.tpc==null?(x.tk==='n'?1e9:-1e9):x.tpc,last:x.last||''})[key]),15);
    body=`<div class="xboxi"><div class="xcu h"><span>${xth('cu','n','Customer',DEF)}</span><span class="c">${xth('cu','tr','Trend',DEF,1)}</span><span class="n">${xth('cu','a',A,DEF,1)}</span><span class="n">${xth('cu','b',B,DEF,1)}</span><span class="n">${xth('cu','gap',G,DEF,1)}</span><span class="n">${xth('cu','gp','GP %',DEF,1)}</span><span class="n">${xth('cu','last','Last order',DEF,1)}</span></div>${l.length?l.map(x=>`<div class="xcu"><span class="nm"><b title="${esc(x.n)}">${esc(x.n)}</b><small>${esc(x.t||'–')}</small></span><span class="c" title="${x.tk==='n'||x.tk==='l'?'':esc(J(x.ta)+' against '+J(x.tb)+(bud?' in the same 30 days last year':' last year'))}">${x.tt==='No sales'?'–':xpill(x.tk,x.tt)}</span><span class="n"><b>${J(x.a)}</b></span><span class="n">${J(x.b)}</span><span class="n"><b class="${cl(x.gap)}">${SJ(x.gap)}</b></span><span class="n">${xgp(x.gpp)}</span><span class="n">${daysAgo(x.last)}</span></div>`).join(''):'<div class="xcu"><span>No customers with a target.</span></div>'}${more('mcu',rows.length,15)}</div><p class="xnote">${bud?'Actual and target are month to date. Trend compares the last 30 days with the same 30 days last year. ':'Trend compares with the same period last year. '}GP % is for the year to date.</p>`;}
  else if(tab==='pr'){
    const DEF={k:'d',d:1},f=UI.mpf||'all',all=d.pdn.concat(d.pup).map(x=>{const[kk,t]=prodStatus(x.a,x.b,false);const s=D.rs.find(r=>r.dim===dim&&lc(r.k)===lc(k)&&r.sku===x.sku);return{...x,sk:kk,st:t,pc:x.b>0?x.a/x.b-1:null,buy:s?N(s.buyers_ytd):null,buyL:s&&s.buyers_lytd!=null?N(s.buyers_lytd):null,gpp:s&&N(s.ytd)>0?N(s.gp_ytd)/N(s.ytd):null};});
    const cnt={all:all.length,n:all.filter(x=>x.sk==='n').length,g:all.filter(x=>x.sk==='g').length,d:all.filter(x=>x.sk==='d').length,l:all.filter(x=>x.sk==='l').length};
    const rows=all.filter(x=>f==='all'||x.sk===f),l=lim('mpr',sortRows(rows,'pr',DEF,(x,key)=>({n:lc(x.n),k:x.st,a:x.a,b:x.b,d:x.d,pc:x.pc,buy:x.buy,gp:x.gpp})[key]),15);
    body=`<div class="xbar two" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:0;margin:0 0 10px">${ddS('mpp','Period','ui.mpp',SPER.map(x=>[x[0],x[0]==='m'?'Month to date':x[1]]),d.pp)}${xseg('ui.mpf',[['all','All',cnt.all],['n','New',cnt.n],['g','Growing',cnt.g],['d','Declining',cnt.d],['l','Lost',cnt.l]],f)}</div><div class="xboxi" style="margin-top:10px"><div class="xpr h"><span>${xth('pr','n','Product',DEF)}</span><span class="c">${xth('pr','k','Status',DEF)}</span><span class="n">${xth('pr','a',A,DEF,1)}</span><span class="n">${xth('pr','b','Last year',DEF,1)}</span><span class="n">${xth('pr','d','Change',DEF,1)}</span><span class="n">${xth('pr','pc','Change %',DEF,1)}</span><span class="n">${xth('pr','buy','Buyers',DEF,1)}</span><span class="n">${xth('pr','gp','GP %',DEF,1)}</span></div>${l.length?l.map(x=>`<div class="xpr"><span class="nm"><b title="${esc(x.n)}">${esc(x.n)}</b><small>${esc(x.sku)} · ${esc(x.c)}</small></span><span class="c">${xpill(x.sk,x.st)}</span><span class="n"><b>${J(x.a)}</b></span><span class="n">${J(x.b)}</span><span class="n"><b class="${cl(x.d)}">${SJ(x.d)}</b></span><span class="n"><b class="${x.sk==='n'?'blue':cl(x.d)}">${x.sk==='n'?'New':x.pc==null?'–':SP(x.pc)}</b></span><span class="n">${x.buy==null?'–':`<b>${x.buy}</b>${x.buyL==null||x.buy===x.buyL?'':` <i class="${x.buy>x.buyL?'up':'dn'}">${x.buy>x.buyL?'+':'−'}${Math.abs(x.buy-x.buyL)}</i>`}`}</span><span class="n">${xgp(x.gpp)}</span></div>`).join(''):'<div class="xpr"><span>No products match.</span></div>'}${more('mpr',rows.length,15)}</div><p class="xnote">${SPN[d.pp][0].toUpperCase()+SPN[d.pp].slice(1)} against the same period last year. Buyers and GP % are for the year to date; the +/− number shows buyers up or down on last year. Products with a change under J$5K are left out.</p>`;}
  else{
    const DEF={k:'b',d:-1},months=Math.max(1,D.curM-1+(N(D.meta.wd_total)?N(D.meta.wd_elapsed)/N(D.meta.wd_total):0));
    const rows=nbL.map(x=>{const ny=X.ny.get(x.cid),it=ny?ny.items.sort((p,q)=>q[0]-p[0]):[],g=X.gp.get(x.cid);return{...x,usual:ny?ny.usual:null,buys:it.slice(0,2).map(i=>{const s=D.skuBy.get(i[1]);return s?shortName(s.d):i[1];}),rest:it.slice(2,10).map(i=>{const s=D.skuBy.get(i[1]);return(s?shortName(s.d):i[1])+' | '+J(i[0])+'/mo';}),more:Math.max(0,it.length-2),avg:g?g.ytd/months:null};});
    const l=lim('mnb',sortRows(rows,'nb',DEF,(x,key)=>({n:lc(x.n),t:x.t,b:x.b,usual:x.usual==null?x.avg:x.usual,last:x.last||''})[key]),15);
    body=`${xseg('ui.nbw',[['p',bud?'This month':'This period'],['30','Last 30 days'],['90','3 months'],['180','6 months']],nbw)}<div class="xboxi" style="margin-top:10px"><div class="xcu nbr h"><span>${xth('nb','n','Customer',DEF)}</span><span>${xth('nb','t',bud?'Tier':'Type',DEF)}</span><span class="n">${xth('nb','b',nbw==='p'?B:'Last year',DEF,1)}</span><span class="n">${xth('nb','usual','Avg month',DEF,1)}</span><span>Usually buys</span><span class="n">${xth('nb','last','Last order',DEF,1)}</span></div>${l.length?l.map(x=>`<div class="xcu nbr"><span class="nm"><b title="${esc(x.n)}">${esc(x.n)}</b></span><span><i class="xtier">${esc(x.t||'–')}</i></span><span class="n"><b>${J(x.b)}</b></span><span class="n">${x.usual!=null?J(x.usual):x.avg!=null?J(x.avg):'–'}</span><span class="usu">${x.buys.length?x.buys.map(esc).join(', ')+(x.more?` <em class="xmore" tabindex="0" data-tip="${esc('Also usually buys\n'+x.rest.join('\n')+(x.more>x.rest.length?'\n+ '+(x.more-x.rest.length)+' more':''))}">+${x.more} more</em>`:''):'<em>No product history</em>'}</span><span class="n">${daysAgo(x.last)}</span></div>`).join(''):'<div class="xcu nbr"><span>Everyone with a target has bought.</span></div>'}${more('mnb',rows.length,15)}</div><p class="xnote">${nbw!=='p'?`Customers who bought in these categories before but have not ordered in the last ${nbw==='30'?'30 days':nbw==='90'?'3 months':'6 months'}. The amount is what they bought last year.`:bud?'Avg month is what they usually spend a month on the products they have not bought yet. Where there is no product history it is their average month in these categories this year.':''}</p>`;}
  const T=[['ov','Overview'],['ca','Categories',d.cats.length],['cu','Customers',d.custs.length],['pr','Products',d.pdn.length+d.pup.length],['nb','Not bought',nbL.length]];
  const tabs=`<div class="xtabs">${T.map(([v,l,n])=>`<button type="button" data-set="ui.mtab" data-val="${v}" aria-pressed="${v===tab}">${l}${n!=null?`<em>${n}</em>`:''}</button>`).join('')}</div>`;
  const id=(dim==='rep'?'rp|':'ar|area|')+e.k,isRep=dim==='rep',amt=J(Math.abs(e.gap));
  const side=one?'':`<div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${todoText(d)}</p><h5>Your notes</h5><textarea class="mnote" data-note="${esc(id)}" placeholder="Add a note, for example who you spoke to and what was agreed">${esc(NOTES()[id]||'')}</textarea>
    ${isRep?`<div class="xbtns"><button type="button" class="lnk big" data-reppng="${esc(e.k)}">Send to rep</button><button type="button" class="lnk big ghostl" data-copyrep="${esc(e.k)}">Copy as text</button></div><small class="mhint">The picture opens your share menu on a phone, or saves to your computer.</small>`:''}</div>`;
  return`<div class="mback"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(name)}" style="--ftc:${col}"><div class="mhd"><span class="ti xti" style="background:${col}">${esc(ini(name))}</span><div class="mht"><div class="mtags"><span class="ty">${isRep?'Rep overview':'Area overview'}</span><span class="cc" style="--cc:#51648C">${esc(scopeName())}</span><span class="cc" style="--cc:#51648C">${SPER.find(x=>x[0]===per)[1]}</span></div><h3>${esc(name)}</h3></div><div class="mam"><small>${hot?gw[0]:gw[1]}</small><b class="${hot?'dn':'up'}">${amt}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   ${tabs}<div class="mbd ${one?'one':''}"><div class="mcol">${body}</div>${side}</div></div></div>`;
}

/* ---------- shared bits for the pages ---------- */
const xvh=(col,ic,title,sub,stats)=>`<div class="xvh" style="--cc:${col}"><span class="vi">${esc(ic)}</span><div><h3>${title}</h3><p>${sub}</p></div><div class="xr2">${stats.map(([l,v])=>`<span><small>${l}</small><b>${v}</b></span>`).join('')}</div></div>`;
const xbar=(...x)=>`<div class="xbar">${x.join('')}</div>`;
const needSales=()=>D.hasCat?'':'';
function perBar(){return xseg('ui.sper',SPER,UI.sper);}
const early=()=>{const wt=N(D.meta.wd_total),we=N(D.meta.wd_elapsed);return wt&&we/wt<.3;};

/* ---------- REPS: one banner, a line per rep ---------- */
function vReps(){
  const per=UI.sper,mode=pmode(per),u=UI.reps,bud=mode==='bud';
  let all=entities('rep',per).filter(e=>e.k!=='Unassigned'||e.a||e.b);
  const areas=['All',...new Set(all.flatMap(e=>e.sub.split(', ').filter(Boolean)))].sort();
  all=all.filter(e=>qmatch(u.q,e.k,e.sub)&&(u.area==='All'||e.sub.split(', ').includes(u.area)));
  const list=u.show==='behind'?all.filter(e=>e.st.k==='bad'||e.st.k==='mid'):all,tot=list.reduce((a,e)=>a+e.gap,0);
  const WT=N(D.meta.wd_total),FR=WT?Math.min(1,N(D.meta.wd_elapsed)/WT):null;
  const line=e=>{const s=e.st,p=bud?(e.full>0?e.a/e.full:null):(e.b>0?e.a/e.b:null),w=p==null?100:Math.min(100,Math.max(0,p)*100),pc=p==null?'New':Math.round(p*100)+'%',mk=bud&&FR!=null&&e.full>0?`<s title="Where they should be by now: ${esc(J(e.b))} (${Math.round(FR*100)}% of the month)" style="left:${(FR*100).toFixed(1)}%"></s>`:'';
    return`<div class="xr xr1" role="button" tabindex="0" data-open="rp|${esc(e.k)}" style="--cc:${hcol(e.k)}"><span class="xav">${esc(ini(e.k))}</span><span class="nm"><b>${esc(e.k)}</b><small>${esc(e.sub||'–')}</small></span><span class="c">${xpill(s.k,s.t)}</span><span class="xlb"><i><u style="width:${w.toFixed(0)}%;background:${SCOL[s.k]}"></u>${mk}</i><b>${pc}</b></span><span class="n ctr"><b>${J(e.a)}</b></span><span class="n ctr">${bud?J(e.full):J(e.b)}</span><span class="n ctr">${bud?`<b class="${e.a-e.full>=0?'up':''}">${SJ(e.a-e.full)}</b>`:`<b class="${cl(e.gap)}">${SJ(e.gap)}</b>`}</span><span class="n ctr">${e.gpp==null?'–':P(e.gpp)}</span><span class="n ctr">${bud?`<b>${e.bo}</b> of ${e.bt} <i>(${e.bt?Math.round(e.bo/e.bt*100):0}%)</i>`:`<b>${e.bo}</b> <i>vs ${e.bt} last year</i>`}</span></div>`;};
  const DEFR={k:bud?'pace':'gap',d:1},RK={bad:0,mid:1,ok:2},th=(k,l,cls,num)=>`<span class="${cls||''}">${xth('rps',k,l,DEFR,num)}</span>`;
  const sortedR=sortRows(list,'rps',DEFR,(e,k)=>({rep:lc(e.k),st:RK[e.st.k]==null?3:RK[e.st.k],ach:bud?(e.full>0?e.a/e.full:-1):(e.b>0?e.a/e.b:-1),a:e.a,b:bud?e.full:e.b,gap:bud?e.a-e.full:e.gap,pace:e.gap,gpp:e.gpp==null?-1:e.gpp,cu:e.bo})[k]);
  const hdr=`<div class="xr xr1 h"><span></span>${th('rep','Rep')}${th('st','Status','c')}${th('ach',bud?'Achieved this month':'Of last year')}${th('a','Actual','n ctr',1)}${th('b',bud?'Target':'Last year','n ctr',1)}${th('gap',bud?'Gap':'Change','n ctr',1)}${th('gpp','Margin','n ctr',1)}${th('cu','Customers','n ctr',1)}</div>`;
  return`<div class="hcard sal xpage" style="--acc:${COL.blue}"><header><div class="ht">${hic(COL.blue,'users')}<div><h2>Reps</h2><p>One line per rep for ${esc(scopeName())}. Tap a rep for the full picture and to send their brief.</p></div></div></header>
   ${xbar(perBar(),search('reps_q',u.q,'Search rep'),ddS('rarea','Area','ui.reps.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area),ddS('rshow','Show','ui.reps.show',[['all','All reps'],['behind','Behind only']],u.show))}
   ${bud&&S.cat==='All'&&S.mgr==='All'&&D.repTot&&D.repTot.size?`<p class="note" style="margin:0 22px 8px">Each rep's target and sales are for the whole month and every category, the same as the Rep Tracker. Pick a category or a manager above to see only those categories.</p>`:''}
   ${bud&&early()?`<p class="sum"><b>Early in the month.</b> Target so far is a small number, so one order moves a rep a long way either way.</p>`:''}
   ${list.length?`<div class="xbox"><div class="xvh" style="--cc:${COL.blue}"><span class="vi">RP</span><div><h3>Reps</h3><p>${bud?'Sold so far against the full month target. The line marks where they should be by now.':`${SPN[per][0].toUpperCase()+SPN[per].slice(1)} against the same time last year`}</p></div><div class="xr2"><span><small>${bud?'Total gap':'Total change'}</small><b>${SJ(bud?list.reduce((s,e)=>s+e.a-e.full,0):tot)}</b></span></div></div><div class="xscroll">${hdr}${sortedR.map(line).join('')}</div></div>`:`<div class="empty" style="margin:6px 22px 0">No reps match.</div>`}</div>${extraModal()}`;
}
/* ---------- AREAS: a card per area ---------- */
function vMap(){
  const per=UI.sper,mode=pmode(per),bud=mode==='bud',u=UI.areas;
  const all=entities('area',per).filter(e=>qmatch(u.q,e.k,e.sub)),tot=all.reduce((a,e)=>a+e.gap,0);
  const card=e=>{const s=e.st,mx=Math.max(e.a,e.b,1),w=v=>Math.max(0,v/mx*100).toFixed(1);
    return`<div class="xrc" role="button" tabindex="0" data-open="ar|area|${esc(e.k)}" style="--cc:${hcol(e.k)}"><div class="xrch"><span class="av">${esc(ini(e.k))}</span><span><b>${esc(tc(e.k))}</b><small>${esc(e.sub||'–')}</small></span><span class="chip ${s.k}">${esc(s.t)}</span></div>
     <div class="xrcb"><span class="xbig ${cl(e.gap)}">${SJ(e.gap)}<small>${bud?(e.gap<0?'behind target':'ahead of target'):(e.gap<0?'down on last year':'up on last year')}</small></span>
     <span class="xvs"><span class="xvr"><small>${bud?'Sold so far':'This time'}</small><i><u style="width:${w(e.a)}%;background:${SCOL[s.k]==='#6B7894'?'#9AA6C0':SCOL[s.k]}"></u></i><b>${J(e.a)}</b></span><span class="xvr"><small>${bud?'Should be by now':'Last year'}</small><i><u style="width:${w(e.b)}%;background:#C9D3E8"></u></i><b>${J(e.b)}</b></span></span>
     <span class="xst"><span><small>${bud?'Full month target':'Change'}</small><b>${bud?J(e.full):(e.pc==null?'New':SP(e.pc))}</b></span><span><small>Margin</small><b>${e.gpp==null?'–':P(e.gpp)}</b></span><span><small>${bud?'Customers bought':'Customers buying'}</small><b>${e.bo}${bud?` <em>of ${e.bt}</em>`:` <em>vs ${e.bt}</em>`}</b></span></span></div>
     <div class="xrcf"><span>${esc(e.sub||'')}</span><i>Open area ▸</i></div></div>`;};
  return`<div class="hcard sal xpage" style="--acc:${COL.blue}"><header><div class="ht">${hic(COL.blue,'sales')}<div><h2>Areas</h2><p>One card per area for ${esc(scopeName())}. Tap an area for the category, customer and product detail.</p></div></div></header>
   ${xbar(perBar(),search('areas_q',u.q,'Search area'))}
   <p class="sum">${all.length} area${all.length===1?'':'s'}, <b class="${cl(tot)}">${SJ(tot)}</b> ${bud?'against target so far':'on last year'}, worst first.</p>
   ${all.length?`<div class="xg2">${all.map(card).join('')}</div>`:`<div class="empty" style="margin:6px 22px 0">No areas match.</div>`}</div>${extraModal()}`;
}
/* ---------- STORES: a banner per area, a line per store ---------- */
const STP={y:['ytd','lytd','this year','gp_ytd','ytd','tgt_ytd'],q:['lq','ly_lq','the last quarter','gp_lq','lq','tgt_lq'],m:['mtd','ly_mtd','this month','gp_mtd','mtd','tgt_mtd']};
const qLabel=()=>{let q=Math.floor((D.curM-1)/3)-1;if(q<0)q=3;return`${MONTHS[q*3]}–${MONTHS[q*3+2]}`;};
const STN={m:'This month so far against the target for the days gone.',q:'The last full quarter against its target.',y:'This year so far against the target for the days gone.'};
function storeStatus(a,b,per){if(b<=0)return a>0?['n','New']:['l','No sales'];if(a<=0)return['l',per==='m'?'No orders yet':'Lost'];const p=a/b-1;return p>=.05?['g','Growing']:p<=-.05?['d','Declining']:['s','Steady'];}
function vStores(){
  const u=UI.sto,cats=scopeCats(),cs=new Set(cats),f=STP[u.per]||STP.y,floor={y:250000,q:100000,m:25000}[u.per]||25000;
  const m=new Map();
  D.custAll.filter(r=>cs.has(r.c)).forEach(r=>{const x=m.get(r.cid)||m.set(r.cid,{cid:r.cid,n:tc(r.cn),rep:r.rep,area:r.area||'Unassigned',seg:r.seg,ina:D.inactC.has(r.cid),a:0,b:0,t:0,ht:0,gp:0,rev:0,last:null,tc:r.c,tcv:-1}).get(r.cid),a=N(r[f[0]]),b=N(r[f[1]]);
    x.a+=a;x.b+=b;if(r[f[5]]!=null){x.t+=N(r[f[5]]);x.ht=1;}x.gp+=N(r[f[3]]);x.rev+=N(r[f[4]]);if(r.last_sale&&(!x.last||r.last_sale>x.last))x.last=r.last_sale;if(a+b>x.tcv){x.tcv=a+b;x.tc=r.c;}});
  let rows=[...m.values()].filter(r=>Math.max(r.a,r.b)>=floor);
  if(u.seg==='kc')rows=rows.filter(r=>r.seg==='Key'||r.seg==='Chain');else if(u.seg!=='all')rows=rows.filter(r=>r.seg===u.seg);
  const areas=['All',...new Set(rows.map(r=>r.area))].sort(),reps=['All',...new Set(rows.map(r=>r.rep).filter(Boolean))].sort();
  if(u.area!=='All')rows=rows.filter(r=>r.area===u.area);if(u.rep!=='All')rows=rows.filter(r=>r.rep===u.rep);
  rows=rows.filter(r=>qmatch(u.q,r.n,r.cid,r.rep,r.area)).map(r=>{const[k,t]=storeStatus(r.a,r.b,u.per);const hasT=r.ht&&r.t>0;return{...r,sk:k,st:t,d:r.a-r.b,pc:r.b>0?r.a/r.b-1:null,hasT,gap:hasT?r.a-r.t:null,tp:hasT?r.a/r.t:null,gpp:div(r.gp,r.rev)};});
  /* stores that are no longer active in Acumatica are kept only so they can be seen as Lost; they never show under All, New, Growing or Declining */
  rows=rows.filter(r=>!r.ina||r.sk==='l');
  const cnt={a:rows.filter(r=>!r.ina).length,n:rows.filter(r=>r.sk==='n').length,g:rows.filter(r=>r.sk==='g').length,d:rows.filter(r=>r.sk==='d').length,l:rows.filter(r=>r.sk==='l').length};
  const shown=rows.filter(r=>u.st==='all'?!r.ina:r.sk===u.st);
  const anyT=shown.some(r=>r.hasT),DEFS={k:anyT?'gap':'d',d:u.st==='g'||u.st==='n'?-1:1},RK={l:0,d:1,s:2,g:3,n:4};
  const sorted=sortRows(shown,'sto',DEFS,(x,key)=>({n:lc(x.n),area:lc(x.area),st:RK[x.sk],a:x.a,t:x.hasT?x.t:(msortOf('sto',DEFS).d>0?1e15:-1e15),gap:x.gap==null?(msortOf('sto',DEFS).d>0?1e15:-1e15):x.gap,d:x.d,pc:x.pc==null?(x.sk==='n'?1e9:-1e9):x.pc,gp:x.gpp,last:x.last||''})[key]);
  const tot=shown.reduce((x,r)=>x+r.a,0),wt=shown.filter(r=>r.hasT),tA=wt.reduce((x,r)=>x+r.a,0),tT=wt.reduce((x,r)=>x+r.t,0),bad=shown.filter(r=>r.sk==='d'||r.sk==='l').length,key='stores',vis=UI.all[key]?sorted:sorted.slice(0,25);
  const th=(k,l,cls,num)=>`<span class="${cls||''}">${xth('sto',k,l,DEFS,num)}</span>`;
  const hdr=`<div class="xr xr2s h">${th('n','Store')}${th('area','Area')}${th('st','Status','c')}${th('a','Actual','n',1)}${th('t','Target','n',1)}${th('gap','Gap','n',1)}${th('gp','Margin','n',1)}${th('last','Last order','n',1)}</div>`;
  const row=r=>`<div class="xr xr2s" role="button" tabindex="0" data-open="sc|${esc(r.cid)}"><span class="nm"><b>${esc(r.n)}</b><small>${esc(r.rep||'')}${r.seg==='Key'||r.seg==='Chain'?' · '+r.seg:''}${r.ina?' · no longer active':''}</small></span><span class="ar"><span class="alnk" data-open="ar|area|${esc(r.area)}">${esc(tc(r.area))}</span></span><span class="c">${xpill(r.sk,r.st)}</span><span class="n"><b>${r.a?J(r.a):'–'}</b></span><span class="n">${r.hasT?`<b>${J(r.t)}</b>`:'–'}</span><span class="n">${r.hasT?`<b class="${cl(r.gap)}">${SJ(r.gap)}</b><small>${Math.round(r.tp*100)}% of target</small>`:'–'}</span><span class="n">${xgp(r.gpp)}</span><span class="n">${dAgo(r.last)}</span></div>`;
  const sub=[u.area==='All'?'All areas':tc(u.area),u.rep==='All'?'All reps':u.rep].join(' · ');
  const body=`<div class="xbox"><div class="xvh" style="--cc:#3B4FB0"><span class="vi">ST</span><div><h3>All stores</h3><p>${esc(sub)}</p></div><div class="xr2 xl"><span><small>Actual</small><b>${J(tot)}</b></span>${wt.length?`<span><small>Target</small><b>${J(tT)}</b></span><span><small>Gap</small><b class="${cl(tA-tT)}">${SJ(tA-tT)}</b></span>`:`<span><small>Stores</small><b>${shown.length}</b></span>`}<span><small>Declining or lost</small><b>${bad} <em>of ${shown.length}</em></b></span></div></div><div class="xscroll">${hdr}${vis.map(row).join('')}</div>${sorted.length>25?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${sorted.length} stores`}</button></div>`:''}</div>`;
  return`<div class="hcard sal xpage" style="--acc:${COL.purple}"><header><div class="ht">${hic(COL.purple,'users')}<div><h2>Stores</h2><p>Every store for ${esc(scopeName())}. ${STN[u.per]||''} ${anyT?'':'No target is set for this period. '}Tap a store for the full picture.</p></div></div></header>
   ${xbar(search('sto_q',u.q,'Search store'),xseg('ui.sto.st',[['all','All',cnt.a],['n','New',cnt.n],['g','Growing',cnt.g],['d','Declining',cnt.d],['l',u.per==='m'?'No orders yet':'Lost',cnt.l]],u.st))}
   <div class="xbar two">${ddS('sarea','Area','ui.sto.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area)}${ddS('srep','Rep','ui.sto.rep',reps.map(a=>[a,a==='All'?'All reps':a]),u.rep)}${ddS('sper','Period','ui.sto.per',[['m','Month to date'],['q','Last quarter ('+qLabel()+')'],['y','Year to date']],u.per)}${ddS('sseg','Who','ui.sto.seg',[['all','All customers'],['kc','Key + Chain'],['Key','Key only'],['Chain','Chain only']],u.seg)}</div>
   ${shown.length?body:`<div class="empty" style="margin:6px 22px 0">No stores match.</div>`}</div>${extraModal()}`;
}
/* ---------- PRODUCTS: a banner per category, a line per product ---------- */
function prodStatus(a,b,isNew){if(isNew)return['n','New'];if(b<=0)return a>0?['n','New']:['l','No sales'];if(a<=0)return['l','Lost'];const p=a/b-1;return p>=.05?['g','Growing']:p<=-.05?['d','Declining']:['s','Steady'];}
function vProd(){
  const u=UI.prod,cs=new Set(scopeCats()),lm=D.lastYm,ytdM=u.mode==='ytd',mtdM=u.mode==='mtd',wt0=N(D.meta.wd_total),frac=wt0?Math.min(1,Math.max(.05,N(D.meta.wd_elapsed)/wt0)):1,floor=ytdM?S.t.declMin*.5:mtdM?S.t.declMin/12*frac:S.t.declMin/12;
  let rows=D.skuAll.filter(s=>cs.has(s.c)).map(s=>{const m1=skuMon(s,mtdM?D.curYm:lm),m0=(mtdM?[0,1,2]:[1,2,3]).map(k=>skuMon(s,ymAdd(lm,-k))),prior=m0.reduce((a,r)=>a+N(r&&r.rev),0)/3*(mtdM?frac:1),ly=N(s.ly_rev),ytd=N(s.ytd_rev);
    const a=ytdM?ytd:N(m1&&m1.rev),b=ytdM?ly:prior,gp=ytdM?N(s.ytd_gp):N(m1&&m1.gp),qty=ytdM?N(s.ytd_qty):N(m1&&m1.qty);
    const[k,t]=prodStatus(a,b,!!s.first_sale&&(ytdM?ly<=0:prior<=0));const gpThen=ytdM?div(N(s.ly_gp),ly):div(m0.reduce((x,r)=>x+N(r&&r.gp),0),m0.reduce((x,r)=>x+N(r&&r.rev),0)),gpNow=a>0?gp/a:null;
    return{s,a,b,k,t,d:a-b,pc:b>0?a/b-1:null,gpp:gpNow,gpd:gpNow!=null&&gpThen!=null?gpNow-gpThen:null,qty,ina:!isAct(s)};})
    .filter(r=>Math.max(r.a,r.b)>=floor&&qmatch(u.q,r.s.sku,r.s.d,r.s.c)&&(!r.ina||r.k==='l')); // inactive products only show as Lost
  const cnt={a:rows.filter(r=>!r.ina).length,n:rows.filter(r=>r.k==='n').length,g:rows.filter(r=>r.k==='g').length,d:rows.filter(r=>r.k==='d').length,l:rows.filter(r=>r.k==='l').length};
  const shown=rows.filter(r=>u.st==='all'?!r.ina:r.k===u.st);
  const hdr=`<div class="xr xr2p h"><span>Product</span><span class="c">Status</span><span class="n">Sales</span><span class="n">Cases</span><span class="n">Margin</span><span class="n">${ytdM?'vs last year':mtdM?'vs normal so far':'vs normal'}</span><span class="n">${ytdM?'Last year':mtdM?'Normal so far':'Normal month'}</span></div>`;
  const row=r=>`<div class="xr xr2p" role="button" tabindex="0" data-open="pd|${esc(r.s.sku)}"><span class="nm"><b>${esc(shortName(r.s.d))}</b><small>${esc(r.s.sku)}${r.ina?' · no longer active':''}</small></span><span class="c">${xpill(r.k,r.t)}</span><span class="n"><b>${r.a?J(r.a):'–'}</b></span><span class="n">${r.qty?q1(r.qty):'–'}</span><span class="n">${xgp(r.gpp)}${r.gpd==null?'':`<small class="${r.gpd>.0005?'up':r.gpd<-.0005?'dn':''}">${mgPts(r.gpd)}</small>`}</span><span class="n"><b class="${r.k==='n'?'blue':cl(r.d)}">${r.k==='n'?'New':r.k==='l'?'No sales':SP(r.pc)}</b></span><span class="n">${r.b?J(r.b):'–'}</span></div>`;
  const body=scopeCats().map(c=>{const l=shown.filter(r=>r.s.c===c).sort((a,b)=>u.st==='g'||u.st==='n'?b.d-a.d:a.d-b.d);if(!l.length)return'';const key='pc:'+c,show=UI.all[key]?l:l.slice(0,8),t=l.reduce((x,r)=>x+r.a,0);
    return`<div class="xbox"><div class="xvh" style="--cc:${catCol(c)}"><span class="vi">${esc(c.slice(0,2))}</span><div><h3>${esc(c)}</h3><p>${esc(cmOf(c))}</p></div><div class="xr2"><span><small>Sales ${ytdM?'this year':mtdM?'this month':'last month'}</small><b>${J(t)}</b></span><span><small>Products</small><b>${l.length}</b></span><span><small>Declining</small><b>${l.filter(r=>r.k==='d').length}</b></span></div></div><div class="xscroll">${hdr}${show.map(row).join('')}</div>${l.length>8?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${l.length} products in ${esc(c)}`}</button></div>`:''}</div>`;}).join('');
  return`<div class="hcard sal xpage" style="--acc:${COL.teal}"><header><div class="ht">${hic(COL.teal,'stock')}<div><h2>Products</h2><p>Every product with real sales for ${esc(scopeName())}, grouped by category. ${ytdM?'This year against last year to date.':mtdM?`${ymLabL(D.curYm)} so far against a normal month (the average of the last 3 full months), counted for the working days gone.`:`${ymLabL(lm)} against the average of the 3 months before it.`}</p></div></div></header>
   ${xbar(search('prod_q',u.q,'Search product, code or category'),xseg('ui.prod.st',[['all','All',cnt.a],['n','New',cnt.n],['g','Growing',cnt.g],['d','Declining',cnt.d],['l','Lost',cnt.l]],u.st),xseg('ui.prod.mode',[['mtd','Month to date'],['mom','Last month'],['ytd','Year to date']],u.mode))}
   ${body||`<div class="empty" style="margin:6px 22px 0">No products match.</div>`}</div>${extraModal()}`;
}
