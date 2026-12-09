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
  const sub=(m,id)=>[...(m.get(id)||new Map()).entries()].sort((x,y)=>y[1]-x[1]).slice(0,3).map(x=>x[0]);
  const budReps=dim==='rep'&&D.hasCat?new Set(D.cr.map(r=>lc(r.rep))):null; // the reps who carry a budget, so the list is the same for every period
  const out=[...M.values()].filter(o=>mode==='bud'?(o.a||o.b):(o.act>0&&(o.a||o.b)&&(!budReps||budReps.has(lc(o.k)))));
  out.forEach(o=>{o.sub=(dim==='rep'?sub(W.rA,lc(o.k)):sub(W.aR,lc(o.k))).join(', ');o.gap=o.a-o.b;o.pc=o.b>0?o.a/o.b-1:null;o.st=statusOf(o,mode);o.gpp=div(o.gp,o.rev);o.mode=mode;});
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
  const pm=new Map();D.rs.filter(r=>r.dim===dim&&lc(r.k)===lc(k)&&cats.has(r.c)).forEach(r=>{const x=pm.get(r.sku)||pm.set(r.sku,{sku:r.sku,c:r.c,a:0,b:0}).get(r.sku);x.a+=N(r[fl[0]]);x.b+=N(r[fl[1]]);});
  const prods=[...pm.values()].map(x=>{const s=D.skuBy.get(x.sku);return{...x,n:s?shortName(s.d):x.sku,d:x.a-x.b};}).filter(x=>Math.abs(x.d)>=5000);
  const pdn=prods.filter(x=>x.d<0).sort((a,b)=>a.d-b.d),pup=prods.filter(x=>x.d>0).sort((a,b)=>b.d-a.d);
  const cl2=[...e.cats.values()].filter(c=>c.a||c.b).map(c=>({...c,gap:c.a-c.b,gpp:div(c.gp,c.rev)})).sort((a,b)=>a.gap-b.gap);
  return{e,mode,per,custs:cuL,cup:custs.filter(x=>x.b>0&&x.gap>0).sort((a,b)=>b.gap-a.gap),nb,pdn,pup,cats:cl2};
}
const GAPW=(m)=>m==='bud'?['Behind budget by','Ahead of budget by']:['Down on last year by','Up on last year by'];
function todoText(d){
  const p=[],c0=d.custs[0],c1=d.custs[1],pr=d.pdn[0];
  if(c0&&c0.gap<0)p.push(`Call ${esc(c0.n)}${c1&&c1.gap<0?' and '+esc(c1.n):''} first.`);
  if(pr)p.push(`Find out why ${esc(pr.n)} has slowed.`);
  if(d.nb.length)p.push(`${d.nb.length} customer${d.nb.length===1?' has':'s have'} not bought ${d.mode==='bud'?'yet this month':'in this period'}. Start with the biggest.`);
  return p.join(' ')||'Nothing is flagged here. Find out what is working and share it.';
}
function entModal(dim,k){
  const per=UI.sper,d=entDetail(dim,k,per);if(!d)return'';
  const e=d.e,bud=d.mode==='bud',tab=UI.mtab||'ov',col=hcol(e.k),gw=GAPW(d.mode),name=dim==='rep'?e.k:tc(e.k);
  const tiles=[[bud?'Sold so far':'Sold',J(e.a),bud?`of ${J(e.b)}`:`vs ${J(e.b)} last year`],[bud?'Gap':'Change',SJ(e.gap),bud?(e.gap<0?'behind':'ahead'):(e.pc==null?'':SP(e.pc))],['Margin',e.gpp==null?'–':P(e.gpp),per==='y'||bud?'':'year to date'],bud?['Customers bought',`${e.bo} of ${e.bt}`,e.bt?P(e.bo/e.bt,0):'']:['Customers buying',String(e.bo),`vs ${e.bt} last year`]];
  const tl=`<div class="xtiles">${tiles.map(([l,v,s])=>`<div><small>${l}</small><b>${v}</b><em>${s||'&nbsp;'}</em></div>`).join('')}</div>`;
  const rows=(a,cls)=>`<div class="irows">${a.map(([l,t,p,c])=>`<div><span class="il">${l}</span><span class="iv">${t}</span><span class="pill ${c}">${p}</span></div>`).join('')}</div>`;
  const totNeg=d.cats.filter(c=>c.gap<0).reduce((a,c)=>a+c.gap,0),vsw=bud?'against target so far':'on last year';
  const cB=d.cats[0],cW=d.cats[d.cats.length-1];
  const drag=[],win=[];
  if(cB&&cB.gap<0)drag.push(['Category',`${esc(cB.c)} is ${totNeg?Math.round(cB.gap/totNeg*100):0}% of the shortfall (${SJ(cB.gap)})`,'Behind','red']);
  if(d.custs[0]&&d.custs[0].gap<0)drag.push(['Customer',`${esc(d.custs[0].n)} is ${J(-d.custs[0].gap)} ${bud?'behind target so far':'down on last year'}`,'Dropping','red']);
  if(d.pdn[0])drag.push(['Product',`${esc(d.pdn[0].n)} is ${J(-d.pdn[0].d)} down ${bud?'on the same days last year':'on last year'}`,'Down','red']);
  if(cW&&cW.gap>0&&cW!==cB)win.push(['Category',`${esc(cW.c)} is ahead by ${J(cW.gap)}`,'Strong','green']);
  if(d.cup[0])win.push(['Customer',`${esc(d.cup[0].n)} is ${J(d.cup[0].gap)} ${bud?'ahead of target so far':'up on last year'}`,'Growing','green']);
  if(d.pup[0])win.push(['Product',`${esc(d.pup[0].n)} is ${J(d.pup[0].d)} up ${bud?'on the same days last year':'on last year'}`,'Up','green']);
  const lim=(key,l,n)=>UI.all[key]?l:l.slice(0,n),more=(key,n,max)=>n>max?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${n}`}</button></div>`:'';
  const rank=(h,l,up)=>`<div class="mrank ${up?'up':''}"><h5>${h}</h5>${l.length?l.map(([a,b],i)=>`<div><em>${i+1}</em><span>${a}</span><b class="${up?'':'dn'}">${b}</b></div>`).join(''):'<div><em>·</em><span>None</span><b></b></div>'}</div>`;
  let body;
  if(tab==='ov')body=`${tl}<h5>Biggest drag</h5>${drag.length?rows(drag):'<p class="mtxt">Nothing is dragging.</p>'}<h5>Biggest win</h5>${win.length?rows(win):'<p class="mtxt">No standout win yet.</p>'}`;
  else if(tab==='ca')body=`<div class="xboxi" style="margin-top:8px"><div class="xcat h"><span>Category</span><span>${bud?'Sold vs target so far':'Sold vs last year'}</span><span class="n">Sold</span><span class="n">${bud?'Gap':'Change'}</span><span class="n">Margin</span></div>${d.cats.map(c=>{const p=c.b>0?c.a/c.b:null,w=p==null?100:Math.min(100,p*100),cc=p==null||p>=1?SCOL.ok:p>=.9?SCOL.mid:SCOL.bad;return`<div class="xcat"><span class="nm"><i style="background:${catCol(c.c)}"></i><b>${esc(c.c)}</b></span><span class="bz"><i><u style="width:${w.toFixed(0)}%;background:${cc}"></u></i><b>${p==null?'New':Math.round(p*100)+'%'}</b></span><span class="n"><b>${J(c.a)}</b></span><span class="n"><b class="${cl(c.gap)}">${SJ(c.gap)}</b></span><span class="n">${c.gpp==null?'–':Math.round(c.gpp*100)+'%'}</span></div>`;}).join('')}</div>`;
  else if(tab==='cu'){const l=lim('mcu',d.custs,12);body=`<div class="xboxi" style="margin-top:8px"><div class="xcu h"><span>Customer</span><span>${bud?'Tier':'Type'}</span><span class="n">Sold</span><span class="n">${bud?'Target so far':'Last year'}</span><span class="n">${bud?'Gap':'Change'}</span><span class="n">Last order</span></div>${l.length?l.map(x=>`<div class="xcu"><span class="nm"><b>${esc(x.n)}</b></span><span><i class="xtier">${esc(x.t||'–')}</i></span><span class="n"><b>${J(x.a)}</b></span><span class="n">${J(x.b)}</span><span class="n"><b class="${cl(x.gap)}">${SJ(x.gap)}</b></span><span class="n">${daysAgo(x.last)}</span></div>`).join(''):'<div class="xcu"><span>No customers with a target.</span></div>'}${more('mcu',d.custs.length,12)}</div>`;}
  else if(tab==='pr'){const dn=lim('mpr',d.pdn,8).map(x=>[esc(x.n),SJ(x.d)]),up=lim('mpr',d.pup,8).map(x=>[esc(x.n),SJ(x.d)]);body=`<div class="mpair" style="margin-top:8px">${rank(`Products down for ${dim==='rep'?'their':'its'} customers`,dn)}${rank('Products up',up,1)}</div>${more('mpr',Math.max(d.pdn.length,d.pup.length),8)}<p class="xnote">${bud?'This month against the same days last year.':`${SPN[per][0].toUpperCase()+SPN[per].slice(1)} against the same period last year.`} Products with a change under J$5K are left out.</p>`;}
  else{const l=lim('mnb',d.nb,12);body=`<div class="xboxi" style="margin-top:8px"><div class="xcu nbr h"><span>Customer</span><span>${bud?'Tier':'Type'}</span><span class="n">${bud?'Target so far':'Last year'}</span><span class="n">Last order</span></div>${l.length?l.map(x=>`<div class="xcu nbr"><span class="nm"><b>${esc(x.n)}</b></span><span><i class="xtier">${esc(x.t||'–')}</i></span><span class="n"><b>${J(x.b)}</b></span><span class="n">${daysAgo(x.last)}</span></div>`).join(''):'<div class="xcu nbr"><span>Everyone with a target has bought.</span></div>'}${more('mnb',d.nb.length,12)}</div>`;}
  const T=[['ov','Overview'],['ca','Categories',d.cats.length],['cu','Customers',d.custs.length],['pr','Products',d.pdn.length+d.pup.length],['nb',bud?'Not bought':'Stopped buying',d.nb.length]];
  const tabs=`<div class="xtabs">${T.map(([v,l,n])=>`<button type="button" data-set="ui.mtab" data-val="${v}" aria-pressed="${v===tab}">${l}${n!=null?`<em>${n}</em>`:''}</button>`).join('')}</div>`;
  const id=(dim==='rep'?'rp|':'ar|area|')+e.k,isRep=dim==='rep';
  const amt=J(Math.abs(e.gap)),hot=e.gap<0;
  return`<div class="mback"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(name)}" style="--ftc:${col}"><div class="mhd"><span class="ti xti" style="background:${col}">${esc(ini(name))}</span><div class="mht"><div class="mtags"><span class="ty">${isRep?'Rep overview':'Area overview'}</span><span class="cc" style="--cc:#51648C">${esc(scopeName())}</span><span class="cc" style="--cc:#51648C">${SPER.find(x=>x[0]===per)[1]}</span></div><h3>${esc(name)}</h3></div><div class="mam"><small>${hot?gw[0]:gw[1]}</small><b class="${hot?'dn':'up'}">${amt}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   ${tabs}<div class="mbd"><div class="mcol">${body}</div><div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${todoText(d)}</p><h5>Your notes</h5><textarea class="mnote" data-note="${esc(id)}" placeholder="Add a note, for example who you spoke to and what was agreed">${esc(NOTES()[id]||'')}</textarea>
    ${isRep?`<button type="button" class="lnk big" data-reppng="${esc(e.k)}">Send as picture</button><button type="button" class="lnk big ghostl" data-copyrep="${esc(e.k)}">Copy as text</button><small class="mhint">The picture opens your share menu on a phone, or saves to your computer.</small>`:''}</div></div></div></div>`;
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
  const line=e=>{const s=e.st,p=e.b>0?e.a/e.b:null,w=p==null?100:Math.min(100,p*100),pc=p==null?'New':Math.round(p*100)+'%';
    return`<div class="xr xr1" role="button" tabindex="0" data-open="rp|${esc(e.k)}" style="--cc:${hcol(e.k)}"><span class="xav">${esc(ini(e.k))}</span><span class="nm"><b>${esc(e.k)}</b><small>${esc(e.sub||'–')}</small></span><span class="c">${xpill(s.k,s.t)}</span><span class="xlb"><i><u style="width:${w.toFixed(0)}%;background:${SCOL[s.k]}"></u></i><b>${pc}</b></span><span class="n"><b>${J(e.a)}</b></span><span class="n">${J(e.b)}</span><span class="n"><b class="${cl(e.gap)}">${SJ(e.gap)}</b></span><span class="n">${e.gpp==null?'–':P(e.gpp)}</span><span class="n">${bud?`<b>${e.bo}</b> of ${e.bt} <i>(${e.bt?Math.round(e.bo/e.bt*100):0}%)</i>`:`<b>${e.bo}</b> <i>vs ${e.bt} last year</i>`}</span></div>`;};
  const hdr=`<div class="xr xr1 h"><span></span><span>Rep</span><span class="c">Status</span><span>${bud?'Sold vs target so far':'Sold vs last year'}</span><span class="n">Sold</span><span class="n">${bud?'Target so far':'Last year'}</span><span class="n">${bud?'Gap':'Change'}</span><span class="n">Margin</span><span class="n">${bud?'Customers bought':'Customers buying'}</span></div>`;
  return`<div class="hcard sal xpage" style="--acc:${COL.blue}"><header><div class="ht">${hic(COL.blue,'users')}<div><h2>Reps</h2><p>One line per rep for ${esc(scopeName())}. Tap a rep for the full picture and to send their brief.</p></div></div></header>
   ${xbar(perBar(),search('reps_q',u.q,'Search rep'),ddS('rarea','Area','ui.reps.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area),ddS('rshow','Show','ui.reps.show',[['all','All reps'],['behind','Behind only']],u.show))}
   ${bud&&early()?`<p class="sum"><b>Early in the month.</b> Target so far is a small number, so one order moves a rep a long way either way.</p>`:''}
   ${list.length?`<div class="xbox"><div class="xvh" style="--cc:${COL.blue}"><span class="vi">RP</span><div><h3>Reps</h3><p>${bud?'This month against target so far':`${SPN[per][0].toUpperCase()+SPN[per].slice(1)} against the same time last year`}</p></div><div class="xr2"><span><small>${bud?'Total gap':'Total change'}</small><b>${SJ(tot)}</b></span></div></div><div class="xscroll">${hdr}${list.map(line).join('')}</div></div>`:`<div class="empty" style="margin:6px 22px 0">No reps match.</div>`}</div>${extraModal()}`;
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
const STP={y:['ytd','lytd','this year'],q:['d90','ly90','the last 90 days'],m:['d30','ly30','the last 30 days']};
function storeStatus(a,b){if(b<=0)return a>0?['n','New']:['l','No sales'];if(a<=0)return['l','Lost'];const p=a/b-1;return p>=.05?['g','Growing']:p<=-.05?['d','Declining']:['s','Steady'];}
function vStores(){
  const u=UI.sto,cats=scopeCats(),cs=new Set(cats),f=STP[u.per]||STP.y,floor={y:250000,q:100000,m:50000}[u.per]||250000;
  const m=new Map();
  D.cust.filter(r=>cs.has(r.c)).forEach(r=>{const x=m.get(r.cid)||m.set(r.cid,{cid:r.cid,n:tc(r.cn),rep:r.rep,area:r.area||'Unassigned',seg:r.seg,a:0,b:0,gp:0,rev:0,last:null,tc:r.c,tcv:-1}).get(r.cid),a=N(r[f[0]]),b=N(r[f[1]]);
    x.a+=a;x.b+=b;x.gp+=N(r.gp_ytd);x.rev+=N(r.ytd);if(r.last_sale&&(!x.last||r.last_sale>x.last))x.last=r.last_sale;if(a+b>x.tcv){x.tcv=a+b;x.tc=r.c;}});
  let rows=[...m.values()].filter(r=>Math.max(r.a,r.b)>=floor);
  if(u.seg==='kc')rows=rows.filter(r=>r.seg==='Key'||r.seg==='Chain');else if(u.seg!=='all')rows=rows.filter(r=>r.seg===u.seg);
  const areas=['All',...new Set(rows.map(r=>r.area))].sort(),reps=['All',...new Set(rows.map(r=>r.rep).filter(Boolean))].sort();
  if(u.area!=='All')rows=rows.filter(r=>r.area===u.area);if(u.rep!=='All')rows=rows.filter(r=>r.rep===u.rep);
  rows=rows.filter(r=>qmatch(u.q,r.n,r.cid,r.rep,r.area)).map(r=>{const[k,t]=storeStatus(r.a,r.b);return{...r,sk:k,st:t,d:r.a-r.b,pc:r.b>0?r.a/r.b-1:null,gpp:div(r.gp,r.rev)};});
  const cnt={a:rows.length,n:rows.filter(r=>r.sk==='n').length,g:rows.filter(r=>r.sk==='g').length,d:rows.filter(r=>r.sk==='d').length,l:rows.filter(r=>r.sk==='l').length};
  const shown=rows.filter(r=>u.st==='all'||r.sk===u.st);
  const byArea=new Map();shown.forEach(r=>(byArea.get(r.area)||byArea.set(r.area,[]).get(r.area)).push(r));
  const banners=[...byArea.entries()].map(([ar,l])=>({ar,l:l.sort((a,b)=>u.st==='g'||u.st==='n'?b.d-a.d:a.d-b.d),t:l.reduce((x,r)=>x+r.a,0),bad:l.filter(r=>r.sk==='d'||r.sk==='l').length})).sort((a,b)=>b.bad-a.bad||b.t-a.t);
  const hdr=`<div class="xr xr2s h"><span>Store</span><span class="c">Status</span><span class="n">Sales</span><span class="n">vs last year</span><span class="n">Margin</span><span class="n">Last order</span></div>`;
  const row=r=>`<div class="xr xr2s" role="button" tabindex="0" data-open="st|${esc(r.cid)}|${esc(r.tc)}"><span class="nm"><b>${esc(r.n)}</b><small>${esc(r.rep||'')}${r.seg==='Key'||r.seg==='Chain'?' · '+r.seg:''}</small></span><span class="c">${xpill(r.sk,r.st)}</span><span class="n"><b>${r.a?J(r.a):'–'}</b></span><span class="n"><b class="${r.sk==='n'?'blue':cl(r.d)}">${r.sk==='n'?'New':r.sk==='l'?'No sales':SP(r.pc)}</b></span><span class="n">${xgp(r.gpp)}</span><span class="n">${daysAgo(r.last)}</span></div>`;
  const body=banners.map(b=>{const key='sa:'+b.ar,show=UI.all[key]?b.l:b.l.slice(0,8);
    return`<div class="xbox"><div class="xvh" style="--cc:${hcol(b.ar)}"><span class="vi">${esc(ini(b.ar))}</span><div><h3>${esc(tc(b.ar))}</h3><p>${esc([...new Set(b.l.map(r=>r.rep).filter(Boolean))].slice(0,3).join(' · '))}</p></div><div class="xr2"><span><small>Sales</small><b>${J(b.t)}</b></span><span><small>Stores</small><b>${b.l.length}</b></span><span><small>Declining or lost</small><b>${b.bad}</b></span></div></div><div class="xscroll">${hdr}${show.map(row).join('')}</div>${b.l.length>8?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${b.l.length} stores in ${esc(tc(b.ar))}`}</button></div>`:''}</div>`;}).join('');
  return`<div class="hcard sal xpage" style="--acc:${COL.purple}"><header><div class="ht">${hic(COL.purple,'users')}<div><h2>Stores</h2><p>Key and Chain stores by area, compared with last year for ${esc(scopeName())}. Tap a store for possible reasons.</p></div></div></header>
   ${xbar(search('sto_q',u.q,'Search store'),xseg('ui.sto.st',[['all','All',cnt.a],['n','New',cnt.n],['g','Growing',cnt.g],['d','Declining',cnt.d],['l','Lost',cnt.l]],u.st),ddS('sper','Period','ui.sto.per',[['y','Year to date'],['q','Last 90 days'],['m','Last 30 days']],u.per),ddS('sseg','Who','ui.sto.seg',[['kc','Key + Chain'],['Key','Key only'],['Chain','Chain only'],['all','All customers']],u.seg),ddS('sarea','Area','ui.sto.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area),ddS('srep','Rep','ui.sto.rep',reps.map(a=>[a,a==='All'?'All reps':a]),u.rep))}
   ${banners.length?body:`<div class="empty" style="margin:6px 22px 0">No stores match.</div>`}</div>${extraModal()}`;
}
/* ---------- PRODUCTS: a banner per category, a line per product ---------- */
function prodStatus(a,b,isNew){if(isNew)return['n','New'];if(b<=0)return a>0?['n','New']:['l','No sales'];if(a<=0)return['l','Lost'];const p=a/b-1;return p>=.05?['g','Growing']:p<=-.05?['d','Declining']:['s','Steady'];}
function vProd(){
  const u=UI.prod,cs=new Set(scopeCats()),lm=D.lastYm,ytdM=u.mode==='ytd',floor=ytdM?S.t.declMin*.5:S.t.declMin/12;
  let rows=D.sku.filter(s=>cs.has(s.c)).map(s=>{const m1=skuMon(s,lm),m0=[1,2,3].map(k=>skuMon(s,ymAdd(lm,-k))),prior=m0.reduce((a,r)=>a+N(r&&r.rev),0)/3,ly=N(s.ly_rev),ytd=N(s.ytd_rev);
    const a=ytdM?ytd:N(m1&&m1.rev),b=ytdM?ly:prior,gp=ytdM?N(s.ytd_gp):N(m1&&m1.gp),qty=ytdM?N(s.ytd_qty):N(m1&&m1.qty);
    const[k,t]=prodStatus(a,b,!!s.first_sale&&(ytdM?ly<=0:prior<=0));return{s,a,b,k,t,d:a-b,pc:b>0?a/b-1:null,gpp:a>0?gp/a:null,qty};})
    .filter(r=>Math.max(r.a,r.b)>=floor&&qmatch(u.q,r.s.sku,r.s.d,r.s.c));
  const cnt={a:rows.length,n:rows.filter(r=>r.k==='n').length,g:rows.filter(r=>r.k==='g').length,d:rows.filter(r=>r.k==='d').length,l:rows.filter(r=>r.k==='l').length};
  const shown=rows.filter(r=>u.st==='all'||r.k===u.st);
  const hdr=`<div class="xr xr2p h"><span>Product</span><span class="c">Status</span><span class="n">Sales</span><span class="n">Cases</span><span class="n">Margin</span><span class="n">${ytdM?'vs last year':'vs normal'}</span><span class="n">${ytdM?'Last year':'Normal month'}</span></div>`;
  const row=r=>`<div class="xr xr2p" role="button" tabindex="0" data-open="pd|${esc(r.s.sku)}"><span class="nm"><b>${esc(shortName(r.s.d))}</b><small>${esc(r.s.sku)}</small></span><span class="c">${xpill(r.k,r.t)}</span><span class="n"><b>${r.a?J(r.a):'–'}</b></span><span class="n">${r.qty?q1(r.qty):'–'}</span><span class="n">${xgp(r.gpp)}</span><span class="n"><b class="${r.k==='n'?'blue':cl(r.d)}">${r.k==='n'?'New':r.k==='l'?'No sales':SP(r.pc)}</b></span><span class="n">${r.b?J(r.b):'–'}</span></div>`;
  const body=scopeCats().map(c=>{const l=shown.filter(r=>r.s.c===c).sort((a,b)=>u.st==='g'||u.st==='n'?b.d-a.d:a.d-b.d);if(!l.length)return'';const key='pc:'+c,show=UI.all[key]?l:l.slice(0,8),t=l.reduce((x,r)=>x+r.a,0);
    return`<div class="xbox"><div class="xvh" style="--cc:${catCol(c)}"><span class="vi">${esc(c.slice(0,2))}</span><div><h3>${esc(c)}</h3><p>${esc(cmOf(c))}</p></div><div class="xr2"><span><small>Sales ${ytdM?'this year':'last month'}</small><b>${J(t)}</b></span><span><small>Products</small><b>${l.length}</b></span><span><small>Declining</small><b>${l.filter(r=>r.k==='d').length}</b></span></div></div><div class="xscroll">${hdr}${show.map(row).join('')}</div>${l.length>8?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${l.length} products in ${esc(c)}`}</button></div>`:''}</div>`;}).join('');
  return`<div class="hcard sal xpage" style="--acc:${COL.teal}"><header><div class="ht">${hic(COL.teal,'stock')}<div><h2>Products</h2><p>Every product with real sales for ${esc(scopeName())}, grouped by category. ${ytdM?'This year against last year to date.':`${ymLabL(lm)} against the average of the 3 months before it.`}</p></div></div></header>
   ${xbar(search('prod_q',u.q,'Search product, code or category'),xseg('ui.prod.st',[['all','All',cnt.a],['n','New',cnt.n],['g','Growing',cnt.g],['d','Declining',cnt.d],['l','Lost',cnt.l]],u.st),xseg('ui.prod.mode',[['mom','Last month'],['ytd','Year to date']],u.mode))}
   ${body||`<div class="empty" style="margin:6px 22px 0">No products match.</div>`}</div>${extraModal()}`;
}
