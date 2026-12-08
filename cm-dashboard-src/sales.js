/* ===== SALES: areas & reps, stores, products, not yet bought, rep briefs ===== */
const strip=h=>String(h).replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const chg=v=>`<b class="${cl(v)}">${SJ(v)}</b>`;
const pcTxt=(pc,stopped)=>stopped?'<span class="pill red">Stopped</span>':pc==null?'<span class="mut">–</span>':`<span class="${cl(pc)}">${SP(pc)}</span>`;
const sHead=(h,lead)=>`<h2>${h}</h2><p class="lead">${lead}</p>`;
const dexpBtn=(k,label,open)=>`<button type="button" class="linkish rx" data-dexp="${esc(k)}" aria-expanded="${!!open}"><i class="car">▸</i><b>${esc(label)}</b></button>`;

/* ---------- shared look: gradient cards, like the category cards on Today ---------- */
const hcol=n=>CATPAL[[...String(n)].reduce((a,c)=>a+c.charCodeAt(0),0)%CATPAL.length];
const ini=n=>{const w=String(n).trim().split(/\s+/);return(w.length>1?w[0][0]+w[1][0]:String(n).slice(0,2)).toUpperCase();};
const ddS=(key,label,path,opts,cur)=>{const on=opts.find(o=>String(o[0])===String(cur))||opts[0];
  return`<div class="dd ${UI.dd===key?'open':''}"><button type="button" class="ddb" data-dd="${key}" aria-haspopup="listbox" aria-expanded="${UI.dd===key}"><span class="ddl">${label}</span><span class="ddv">${esc(on[1])}</span><i aria-hidden="true">▾</i></button>${UI.dd===key?`<div class="ddm" role="listbox">${opts.map(([v,l])=>`<button type="button" class="ddo ${String(v)===String(cur)?'on':''}" data-set="${path}" data-val="${esc(v)}" role="option" aria-selected="${String(v)===String(cur)}"><span>${esc(l)}</span><em>${String(v)===String(cur)?'✓':''}</em></button>`).join('')}</div>`:''}</div>`;};
const vsBars=(a,b,col)=>{const m=Math.max(a,b,1),w=v=>Math.max(0,v/m*100).toFixed(1);
  return`<span class="vs"><span class="vr"><small>This year</small><i><u style="width:${w(a)}%;background:${col}"></u></i><b>${J(a)}</b></span><span class="vr"><small>Last year</small><i><u style="width:${w(b)}%;background:#C9D3E8"></u></i><b>${J(b)}</b></span></span>`;};
const scard=({col,name,sub,pill,pc,d,vs,foot,attr})=>`<div class="scard" role="button" tabindex="0" style="--cc:${col}" ${attr||''}><span class="cch"><span class="av2">${esc(ini(name))}</span><span class="nm"><b>${esc(name)}</b><small>${sub||''}</small></span>${pill?`<span class="rv ${pc||''}">${pill}</span>`:''}</span>
  <span class="scb"><span class="bigx ${cl(d)}">${SJ(d)}<small>on last year</small></span>${vs}</span>${foot?`<span class="scf">${foot}</span>`:''}</div>`;
const salPage=(col,ic,title,lead,act,bar,summary,body)=>`<div class="hcard sal" style="--acc:${col}"><header><div class="ht">${hic(col,ic)}<div><h2>${title}</h2><p>${lead}</p></div></div>${act?`<div class="hact">${act}</div>`:''}</header>${bar?`<div class="fbar">${bar}</div>`:''}${summary?`<p class="sum">${summary}</p>`:''}${body}</div>`;
const pctPill=pc=>pc==null?{pill:'New',pc:'pos2'}:{pill:SP(pc),pc:pc<0?'neg2':'pos2'};
const moreBtn=(key,n,max)=>n>max?`<div class="smore"><button type="button" class="btn" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${n}`}</button></div>`:'';

/* ---------- AREAS & REPS ---------- */
function dimRows(dim,per,cats){
  const keys=new Set();D.dim.forEach(r=>{if(r.dim===dim&&cats.includes(r.c))keys.add(r.k);});
  const reach=new Map();
  if(D.hasCat)D.cr.filter(r=>cats.includes(r.c)).forEach(r=>{const k=String(dim==='rep'?r.rep:r.area||'').toLowerCase();if(!k)return;const x=reach.get(k)||reach.set(k,{a:0,b:0}).get(k);x.b+=N(r.budgeted_custs);x.a+=N(r.active_custs);});
  return[...keys].map(k=>{const cs=cats.map(c=>{const a=dimSum(dim,c,k,per.cur),b=dimSum(dim,c,k,per.prev);return{c,a:a.rev,b:b.rev,d:a.rev-b.rev};}),a=cs.reduce((x,y)=>x+y.a,0),b=cs.reduce((x,y)=>x+y.b,0);
    const rc=reach.get(String(k).toLowerCase())||reach.get(String(normRep(k)).toLowerCase())||null;
    return{k,cs,a,b,d:a-b,pc:b>=50000?a/b-1:null,reach:rc&&rc.b>0?rc:null};}).filter(r=>r.a||r.b);
}
function areaItem(dim,k){
  const u=UI.decl,per=periodYms(u.per),r=dimRows(dim==='rep'?'rep':'area',per,scopeCats()).find(x=>x.k===k);if(!r)return null;
  const cats=r.cs.filter(c=>c.a||c.b).sort((a,b)=>a.d-b.d),worst=cats.find(c=>c.d<0);
  return{type:'area',mcol:hcol(k),id:'ar|'+dim+'|'+k,noStat:1,cat:null,t:esc(tc(k)),amt:SJ(r.d),
    facts:[[dim==='rep'?'Rep':'Area',tc(k)],['Change',r.pc==null?SJ(r.d):`${SJ(r.d)} (${SP(r.pc)})`],['This year',J(r.a)],['Last year',J(r.b)],D.hasCat&&r.reach?['Customers bought this month',`${r.reach.a} of ${r.reach.b}`]:['Compared',per.label.split(' vs ')[0]]],
    lines:{title:'By category',cls:'wide',head:['Category','This year','Last year','Change','%'],rows:cats.map(c=>[esc(c.c),J(c.a),J(c.b),`<b class="${cl(c.d)}">${SJ(c.d)}</b>`,c.b>=50000?`<span class="${cl(c.d)}">${SP(c.a/c.b-1)}</span>`:'–'])},
    todo:worst?`${esc(worst.c)} has fallen furthest (${SJ(worst.d)}). ${dim==='rep'?'Talk to the rep about it, and use the rep brief to choose who to call.':'Ask the reps covering this area what changed in '+esc(worst.c)+'.'}`:'Nothing is down here. Find out what is working.',
    att:dim==='rep'?goA('sales','reps','ui.reps.q',k):'',noAct:dim!=='rep',btn:'Rep briefs'};
}
function vMap(){
  const u=UI.decl,per=periodYms(u.per),cats=scopeCats(),dim=u.dim==='rep'?'rep':'area',noun=dim==='rep'?'rep':'area',up=u.show==='up';
  const rows=dimRows(dim,per,cats),list=rows.filter(r=>u.show==='both'?r.d!==0:up?r.d>0:r.d<0).sort((a,b)=>up?b.d-a.d:a.d-b.d),tot=list.reduce((a,r)=>a+r.d,0),max=UI.all.areas?9999:9;
  const cards=list.slice(0,max).map(r=>{const bc=r.cs.filter(c=>up?c.d>0:c.d<0).sort((a,b)=>up?b.d-a.d:a.d-b.d)[0],rc=r.reach,rp=rc?rc.a/rc.b:null,pp=pctPill(r.pc);
    return scard({col:hcol(r.k),name:tc(r.k),sub:dim==='rep'?'Rep':'Area',pill:pp.pill,pc:pp.pc,d:r.d,vs:vsBars(r.a,r.b,hcol(r.k)),attr:`data-open="ar|${dim}|${esc(r.k)}"`,
     foot:`${bc?`<span class="chp ${cl(bc.d)}"><em>${up?'Growing in':'Down in'}</em> ${esc(bc.c)} <b>${SJ(bc.d)}</b></span>`:'<span></span>'}${rc?`<span class="chp"><em>Bought</em> <b>${rc.a} of ${rc.b}</b> <i class="dot ${rp>=.7?'g':rp>=.5?'a':'r'}"></i></span>`:''}`});}).join('');
  return`${info('decl',`Which ${noun}s are selling less than the same time last year. ${esc(scopeName())}.`,`Compared with the same finished months last year: <b>${esc(per.label)}</b>. "Bought" is the number of budgeted customers who have ordered this month.`)}
  ${salPage(COL.blue,'sales','Areas & reps',`Where sales are up or down on last year. Tap a card for the category breakdown.`,segi('ui.decl.dim',[['area','By area'],['rep','By rep']],dim),
   ddS('show','Show','ui.decl.show',[['down','Down on last year'],['up','Up on last year'],['both','Both']],u.show)+ddS('per','Compare','ui.decl.per',Object.entries(PERS),u.per),
   list.length?`<b>${list.length}</b> of ${rows.length} ${noun}s ${up?'up':'down'}, <b class="${cl(tot)}">${SJ(tot)}</b> in total`:'',
   list.length?`<div class="sgal">${cards}</div>${moreBtn('areas',list.length,9)}`:`<div class="empty" style="margin:6px 22px 0">Nothing to show for this view.</div>`)}${extraModal()}`;
}

/* ---------- KEY & CHAIN STORES ---------- */
function vStores(){
  const u=UI.decl,cats=scopeCats(),fields={ytd:['ytd','lytd'],d90:['d90','ly90'],d30:['d30','ly30']}[u.bucket]||['ytd','lytd'],up=u.show==='up';
  let rows=D.cust.filter(r=>cats.includes(r.c)).map(r=>({...r,a:N(r[fields[0]]),b:N(r[fields[1]])}));
  if(u.seg==='kc')rows=rows.filter(r=>r.seg==='Key'||r.seg==='Chain');else if(u.seg!=='all')rows=rows.filter(r=>r.seg===u.seg);
  if(u.area!=='All')rows=rows.filter(r=>r.area===u.area);if(u.rep!=='All')rows=rows.filter(r=>r.rep===u.rep);
  rows=rows.filter(r=>qmatch(u.q,r.cn,r.cid,r.c,r.rep,r.area)).map(r=>({...r,d:r.a-r.b,pc:r.b>0?r.a/r.b-1:null,stopped:r.a<=0&&r.b>0,days:r.last_sale?daysBetween(String(r.last_sale).slice(0,10),D.max):null}));
  const stoppedN=rows.filter(r=>r.stopped).length,list=rows.filter(r=>u.status==='stopped'?r.stopped:up?r.d>0:r.d<0).sort((a,b)=>up?b.d-a.d:a.d-b.d),dsum=list.reduce((a,r)=>a+r.d,0),max=UI.all.stores?9999:12;
  const areas=['All',...new Set(D.cust.map(r=>r.area).filter(Boolean))].sort(),reps=['All',...new Set(D.cust.map(r=>r.rep).filter(Boolean))].sort();
  const win={ytd:'this year to date',d90:'the last 90 days',d30:'the last 30 days'}[u.bucket]||'this year to date';
  const cards=list.slice(0,max).map(r=>{const pp=r.stopped?{pill:'Stopped',pc:'neg2'}:pctPill(r.pc);
    return scard({col:catCol(r.c),name:tc(r.cn),sub:`${esc(r.rep||'')}${r.area?' · '+esc(r.area):''}`,pill:pp.pill,pc:pp.pc,d:r.d,vs:vsBars(r.a,r.b,catCol(r.c)),attr:`data-open="st|${esc(r.cid)}|${esc(r.c)}"`,
     foot:`<span class="chp cat" style="--cc:${catCol(r.c)}">${esc(r.c)}</span>${r.seg==='Key'||r.seg==='Chain'?`<span class="chp"><b>${r.seg}</b></span>`:''}<span class="chp"><em>Last bought</em> <b>${r.days==null?'–':r.days+'d ago'}</b></span>`});}).join('');
  return`${info('stores',`Key and Chain stores buying less than last year. ${esc(scopeName())}.`,`Each card is one store in one category, compared with the same period last year. Tap a card for possible reasons.`)}
  ${salPage(COL.purple,'users','Key & Chain stores',`Stores buying ${up?'more':'less'} than last year, biggest first. Tap a card for possible reasons.`,segi('ui.decl.show',[['down','Down'],['up','Up']],u.show),
   search('decl_q',u.q,'Search customer')+ddS('seg','Who','ui.decl.seg',[['kc','Key + Chain'],['Key','Key only'],['Chain','Chain only'],['all','All customers']],u.seg)+ddS('bucket','Period','ui.decl.bucket',[['ytd','Year to date'],['d90','Last 90 days'],['d30','Last 30 days']],u.bucket)+ddS('area','Area','ui.decl.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area)+ddS('rep','Rep','ui.decl.rep',reps.map(a=>[a,a==='All'?'All reps':a]),u.rep),
   `<b>${list.length}</b> store lines ${up?'up':'down'} in ${win}, <b class="${cl(dsum)}">${SJ(dsum)}</b> in total. ${stoppedN?`<button type="button" class="chip" data-set="ui.decl.status" data-val="${u.status==='stopped'?'all':'stopped'}" aria-pressed="${u.status==='stopped'}">${stoppedN} stopped buying</button>`:''}`,
   list.length?`<div class="sgal">${cards}</div>${moreBtn('stores',list.length,12)}`:`<div class="empty" style="margin:6px 22px 0">No stores match.</div>`)}${extraModal()}`;
}

/* ---------- PRODUCTS ---------- */
function vProd(){
  const u=UI.prod,cs=new Set(scopeCats()),lm=D.lastYm,up=u.show==='up',ytdM=u.mode==='ytd';
  let rows=D.sku.filter(s=>cs.has(s.c)).map(s=>{const i=stockInfo(s),ly=N(s.ly_rev),ytd=N(s.ytd_rev),m1=skuMon(s,lm),m0=[1,2,3].map(k=>skuMon(s,ymAdd(lm,-k)));
    const prior=m0.reduce((a,r)=>a+N(r&&r.rev),0)/3,last=N(m1&&m1.rev);
    return{s,i,a:ytdM?ytd:last,b:ytdM?ly:prior,d:ytdM?ytd-ly:last-prior,pc:ytdM?(ly>0?ytd/ly-1:null):(prior>0?last/prior-1:null),ly,prior};});
  rows=rows.filter(r=>qmatch(u.q,r.s.sku,r.s.d,r.s.c));
  const list=(ytdM?rows.filter(r=>up?r.d>0&&r.ly>=S.t.declMin*.4:r.ly>=S.t.declMin&&r.d<0&&-r.d/r.ly>=S.t.decl):rows.filter(r=>r.prior>=S.t.declMin/12&&(up?r.d>0:r.d<0&&r.pc<=-S.t.decl))).sort((a,b)=>up?b.d-a.d:a.d-b.d);
  const tot=list.reduce((a,r)=>a+r.d,0),max=UI.all.prods?9999:9;
  const cards=list.slice(0,max).map(r=>{const pp=pctPill(r.pc),rs=up?[]:whyChips(r.s,r.i).filter(w=>!/^Biggest drop/.test(w[1])).slice(0,2);
    return scard({col:catCol(r.s.c),name:shortName(r.s.d),sub:`${esc(r.s.sku)} · ${esc(r.s.c)}`,pill:pp.pill,pc:pp.pc,d:r.d,vs:vsBars(r.a,r.b,catCol(r.s.c)),attr:`data-open="pd|${esc(r.s.sku)}"`,
     foot:rs.map(([c,t])=>`<span class="pill ${c}">${esc(t)}</span>`).join('')});}).join('');
  return`${info('prd',`Products selling much less than before, and the likeliest reasons. ${esc(scopeName())}.`,`Compares each product's sales with last year (to today) or the last finished month with the 3 months before it. The reasons read the data for the likeliest causes: stock-outs, fewer buyers, lower volume, price and returns.`)}
  ${salPage(COL.teal,'stock','Products',`Products ${up?'selling more':'selling less'} than before. Tap a card for the full picture.`,segi('ui.prod.show',[['down','Down'],['up','Up']],u.show),
   search('prod_q',u.q,'Search product or code')+ddS('mode','Compare','ui.prod.mode',[['ytd','This year vs last year'],['mom','Last month vs prior 3 months']],u.mode),
   `<b>${list.length}</b> product${list.length===1?'':'s'} ${up?'up':'down'}, <b class="${cl(tot)}">${SJ(tot)}</b> in total ${ytdM?'on last year to date':'against the prior 3 months'}. <details class="fold inl"><summary>Thresholds</summary><div class="ctl" style="margin:6px 0 0">${sel('s.t.decl',[[.05,'5%'],[.10,'10%'],[.20,'20%'],[.30,'30%']],S.t.decl,'Down at least',true)}${sel('s.t.declMin',[[250000,'J$250K'],[500000,'J$500K'],[1000000,'J$1M'],[2500000,'J$2.5M']],S.t.declMin,'On products selling',true)}</div></details>`,
   list.length?`<div class="sgal">${cards}</div>${moreBtn('prods',list.length,9)}`:`<div class="empty" style="margin:6px 22px 0">No products meet the test for this scope. Lower the thresholds to see more.</div>`)}${extraModal()}`;
}

/* ---------- NOT YET BOUGHT ---------- */
function vPen(){
  if(!D.hasCat)return`<div class="hcard sal" style="--acc:${COL.amber}"><header><div class="ht"><div><h2>Not yet bought</h2></div></div></header><div class="empty" style="margin:6px 22px">The customer caches could not be read right now. Try Refresh.</div></div>`;
  const u=UI.pen,cs=new Set(scopeCats()),areas=['All',...[...new Set(D.ny.filter(r=>cs.has(r.c)).map(r=>r.area).filter(Boolean))].sort()];
  const m=new Map();D.ny.filter(r=>cs.has(r.c)&&(u.area==='All'||r.area===u.area)).forEach(r=>{const s=D.skuBy.get(r.inventory_id),d=s?s.d:r.inventory_id;if(!qmatch(u.q,r.inventory_id,d,r.customer_name))return;
    const o=m.get(r.inventory_id)||m.set(r.inventory_id,{sku:r.inventory_id,d,c:r.c,n:0,pot:0,custs:[]}).get(r.inventory_id);o.n++;o.pot+=N(r.ytd_avg_rev);o.custs.push(r);});
  const prods=[...m.values()].sort((a,b)=>b.pot-a.pot),max=UI.all.pen?9999:9,tot=prods.reduce((a,p)=>a+p.pot,0);
  const cards=prods.slice(0,max).map(p=>{const cu=p.custs.slice().sort((a,b)=>N(b.ytd_avg_rev)-N(a.ytd_avg_rev));
    return`<div class="scard nb" style="--cc:${catCol(p.c)}"><span class="cch"><span class="av2">${esc(ini(shortName(p.d)))}</span><span class="nm"><b>${esc(shortName(p.d))}</b><small>${esc(p.sku)} · ${esc(p.c)}</small></span><span class="rv">${p.n} to ask</span></span>
     <span class="scb"><span class="bigx up">${J(p.pot)}<small>a month if they order</small></span><span class="nbl">${cu.slice(0,4).map(r=>`<span><b>${esc(tc(r.customer_name))}</b><em>${J(N(r.ytd_avg_rev))}</em></span>`).join('')}${cu.length>4?`<small>+ ${cu.length-4} more</small>`:''}</span></span></div>`;}).join('');
  return`${salPage(COL.amber,'orders','Not yet bought','Customers who normally buy a product but have not bought it yet this month. Each is a quick call.',null,
   search('pen_q',u.q,'Search product or customer')+ddS('area','Area','ui.pen.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area),
   `<b>${prods.length}</b> product${prods.length===1?'':'s'} to ask about, worth <b class="up">${J(tot)}</b> a month if they order.`,
   prods.length?`<div class="sgal">${cards}</div>${moreBtn('pen',prods.length,9)}`:`<div class="empty" style="margin:6px 22px 0">Nothing to show for this scope.</div>`)}`;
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
function repModal(rep){
  const o=repAgg().find(x=>x.rep===rep);if(!o)return'';
  return`<div class="mback"><div class="modal rmod" role="dialog" aria-modal="true" aria-label="${esc(rep)} brief" style="--ftc:${COL.blue}"><div class="mhd"><span class="ti">${ico('users')}</span><div class="mht"><div class="mtags"><span class="ty">Rep brief</span></div><h3>${esc(rep)}</h3></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd rb"><div class="rsvg">${briefSvg(o).svg}</div><div class="mcol side"><h5>Send it</h5><p class="mtxt todo">Send the card as a picture on WhatsApp, or copy it as text.</p><button type="button" class="lnk big" data-reppng="${esc(rep)}">Send as picture</button><button type="button" class="lnk big ghostl" data-copyrep="${esc(rep)}">Copy as text</button><small class="mhint">The picture opens your share menu on a phone, or saves to your computer.</small></div></div></div></div>`;
}
function vReps(){
  if(!D.hasCat)return`<div class="hcard sal" style="--acc:${COL.blue}"><header><div class="ht"><div><h2>Rep briefs</h2></div></div></header><div class="empty" style="margin:6px 22px">The budget-pace caches could not be read right now, so rep briefs are not available. Try Refresh.</div></div>`;
  const u=UI.reps,all=repAgg().filter(o=>qmatch(u.q,o.rep,o.areaT)).sort((a,b)=>a.gap-b.gap),behind=all.filter(o=>o.pct!=null&&o.pct<MTDBEHIND),list=u.show==='behind'?behind:all;
  const el=N(D.meta.wd_total)?N(D.meta.wd_elapsed)/N(D.meta.wd_total):0,early=el<.3,max=UI.all.reps?9999:12;
  const cards=list.slice(0,max).map(o=>{const col=o.pct==null?COL.grey:o.pct>=.97?COL.green:o.pct>=MTDBEHIND?COL.amber:COL.red,k=hcol(o.rep);
    return`<div class="scard rp" role="button" tabindex="0" style="--cc:${k}" data-open="rp|${esc(o.rep)}"><span class="cch"><span class="av2">${esc(ini(o.rep))}</span><span class="nm"><b>${esc(o.rep)}</b><small>${esc(o.areaT||'–')}</small></span><span class="rv ${o.gap<0?'neg2':'pos2'}">${SJ(o.gap)}</span></span>
     <span class="ccb">${ring(o.pct==null?null:Math.min(1,o.pct),el,col,96)}<span class="ccs"><span><small>Month to date</small><b>${J(o.act)}</b></span><span><small>Budget so far</small><b class="tg">${J(o.bm)}</b></span><span><small>Customers bought</small><b>${o.bc?`${o.ac} of ${o.bc}`:'–'}</b></span></span></span>
     <span class="scf"><span class="chp"><em>GP</em> <b>${P(o.gpp)}</b></span><span class="chp">${[...o.cats.keys()].slice(0,3).map(esc).join(', ')}</span></span></div>`;}).join('');
  return`${salPage(COL.blue,'users','Rep briefs',`One card per rep for ${esc(scopeName())}. Open a rep to see their brief, then send it as a picture on WhatsApp.`,'<div class="chips">'+chip('ui.reps.show','behind','Behind pace',behind.length,u.show)+chip('ui.reps.show','all','All reps',all.length,u.show)+'</div>',search('reps_q',u.q,'Search rep or area'),
   early?`<b>Early in the month.</b> Budget so far is a small number, so one order moves a rep a long way either way.`:'',
   list.length?`<div class="sgal">${cards}</div>${moreBtn('reps',list.length,12)}`:`<div class="empty" style="margin:6px 22px 0">${u.show==='behind'?'No rep is behind pace right now.':'No reps match.'}</div>`)}${extraModal()}`;
}
