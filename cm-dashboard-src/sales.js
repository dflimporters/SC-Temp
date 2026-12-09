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
