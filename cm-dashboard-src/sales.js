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

/* ---------- REP BRIEF: the picture and text a rep gets on WhatsApp, same look as the pop-up ---------- */
const mixHex=(a,b,t)=>{const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),x=p(a),y=p(b);return'#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('');};
const cap=(s,n)=>{s=String(s);return s.length>n?s.slice(0,n-1)+'…':s;};
function briefData(rep){
  const d=entDetail('rep',rep,UI.sper);if(!d)return null;
  const o=repAgg().find(x=>String(x.rep).toLowerCase()===String(rep).toLowerCase()),f=repFacts(o||{rep,cats:new Map()});
  const bud=d.mode==='bud',e=d.e;
  return{d,f,e,bud,cats:d.cats.filter(c=>c.gap<0).slice(0,3),calls:d.custs.filter(c=>c.gap<0).slice(0,4),pdn:d.pdn.slice(0,3),pup:d.pup.slice(0,2),cup:d.cup.slice(0,2),nb:d.nb.slice(0,3)};
}
function briefSvg(rep){
  const B=briefData(rep);if(!B)return{svg:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',w:10,h:10};
  const{d,f,e,bud}=B,W=640,FONT="'Helvetica Neue',Helvetica,Arial,sans-serif",col=hcol(e.k),dark=mixHex(col,'#0D1B3E',.38),hot=e.gap<0,gc=hot?'#D63B3B':'#1A8F4C';
  const T=(x,yy,txt,sz,fill,wt,anchor,op)=>`<text x="${x}" y="${yy}" font-size="${sz}" fill="${fill}" font-weight="${wt||400}" text-anchor="${anchor||'start'}" ${op?`fill-opacity="${op}"`:''} font-family="${FONT}">${esc(txt)}</text>`;
  const per=SPER.find(x=>x[0]===UI.sper)[1],stc={ok:'#14733C',mid:'#A8650E',bad:'#C23030',na:'#5B667E'}[e.st.k];
  let out=`<defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
  out+=`<rect width="${W}" height="140" fill="url(#hg)"/><circle cx="62" cy="58" r="27" fill="#fff" fill-opacity=".22"/>`+T(62,64,ini(e.k),17,'#fff',800,'middle')
   +T(104,54,cap(e.k,24),26,'#fff',800)+T(104,76,`REP BRIEF · ${fmtD(D.max).toUpperCase()}`,11,'#fff',700,'start',.85)+T(104,96,cap(`${scopeName()} · ${per}`,50),12,'#fff',500,'start',.85);
  const sw=Math.max(80,e.st.t.length*8+26);out+=`<rect x="${W-32-sw}" y="28" width="${sw}" height="26" rx="13" fill="#fff"/>`+T(W-32-sw/2,45,e.st.t.toUpperCase(),11,stc,800,'middle');
  out+=T(W-32,96,J(Math.abs(e.gap)),30,'#fff',800,'end')+T(W-32,116,hot?(bud?'behind target so far':'down on last year'):(bud?'ahead of target so far':'up on last year'),12,'#fff',600,'end',.88);
  const tiles=[['ACTUAL',J(e.a),bud?`of ${J(e.b)} target`:`vs ${J(e.b)} last year`,'#3B63D4'],[bud?'GAP':'CHANGE',SJ(e.gap),bud?(hot?'behind':'ahead'):(e.pc==null?'':SP(e.pc)),gc],['MARGIN',e.gpp==null?'–':P(e.gpp),'','#7A4BC4'],['CUSTOMERS',bud?`${e.bo} of ${e.bt}`:String(e.bo),bud?(e.bt?P(e.bo/e.bt,0)+' bought':''):`vs ${e.bt} last year`,'#C47A1A']];
  const tw=(W-64-36)/4;let y=158;
  tiles.forEach(([l,v,sb,c],i)=>{const x=32+i*(tw+12);out+=`<rect x="${x}" y="${y}" width="${tw}" height="84" rx="14" fill="${c}"/>`+T(x+12,y+24,l,10,'#fff',700,'start',.88)+T(x+12,y+54,v,v.length>8?17:21,'#fff',800)+T(x+12,y+72,sb,10.5,'#fff',500,'start',.88);});
  y+=84+10;
  const sec=(title,color)=>{y+=14;const s=`<rect x="32" y="${y}" width="4" height="14" rx="2" fill="${color}"/>`+T(44,y+11,title,11,'#6B7894',800)+`<rect x="32" y="${y+22}" width="${W-64}" height="1" fill="#E3E9F4"/>`;y+=28;return s;};
  const row=(t,sub,v,vc)=>{let s=T(32,y+20,cap(t,40),14.5,'#1A2340',700)+T(W-32,y+20,v,14.5,vc,800,'end');if(sub)s+=T(32,y+37,cap(sub,64),11,'#6B7894',500);y+=sub?46:34;return s;};
  if(B.cats.length){out+=sec('CATEGORIES BEHIND','#D63B3B');B.cats.forEach(c=>{out+=row(c.c,c.b>0?`${Math.round(c.a/c.b*100)}% ${bud?'of target so far':'of last year'}`:'',SJ(c.gap),'#D63B3B');});}
  if(B.calls.length){out+=sec('CALL THESE CUSTOMERS','#D63B3B');B.calls.forEach(c=>{out+=row(c.n,`${c.last?'Last order '+daysAgo(c.last):'No recent order'}${c.t?' · '+c.t:''}`,SJ(c.gap),'#D63B3B');});}
  if(B.pdn.length){out+=sec('PRODUCTS DOWN FOR THEIR CUSTOMERS','#D63B3B');B.pdn.forEach(p=>{out+=row(p.n,p.c,SJ(p.d),'#D63B3B');});}
  if(B.pup.length||B.cup.length){out+=sec('WHAT IS GOING WELL','#1A8F4C');B.cup.forEach(c=>{out+=row(c.n,'Customer',SJ(c.gap),'#1A8F4C');});B.pup.forEach(p=>{out+=row(p.n,'Product',SJ(p.d),'#1A8F4C');});}
  if(B.nb.length){out+=sec(`${bud?'NOT BOUGHT YET':'STOPPED BUYING'} (${d.nb.length})`,'#C47A1A');out+=T(32,y+20,cap(B.nb.map(c=>c.n).join(' · ')+(d.nb.length>3?` · +${d.nb.length-3} more`:''),78),13,'#1A2340',600);y+=34;}
  if(f.ordN){out+=sec('ORDERS TO CHECK BEFORE THEY SHIP','#C47A1A');out+=T(32,y+20,`${f.ordN} open order${f.ordN===1?'':'s'} flagged${f.below?` · ${f.below} line${f.below===1?'':'s'} below cost (${J(f.loss)})`:''}`,13.5,'#1A2340',700);y+=34;}
  if(!B.cats.length&&!B.calls.length&&!B.pdn.length&&!f.ordN){out+=T(32,y+40,'Nothing flagged. Keep it up.',16,'#1A8F4C',700);y+=60;}
  y+=14;out+=`<rect y="${y}" width="${W}" height="46" fill="#F4F7FC"/>`+T(32,y+28,`${bud?'Month to date against target so far':'Against the same period last year'} · ${cap(scopeName(),36)}`,11,'#6B7894',500)+T(W-32,y+28,'DFL IMPORTERS',11,'#0D1B3E',800,'end');y+=46;
  return{svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}"><rect width="${W}" height="${y}" fill="#FFFFFF"/>${out}</svg>`,w:W,h:y};
}
function repText(rep){
  const B=briefData(rep);if(!B)return'';const{e,bud,f,d}=B;
  const L=[`*${e.k}* · Brief · ${fmtD(D.max)}`,`${bud?'Month to date':SPER.find(x=>x[0]===UI.sper)[1]}: ${J(e.a)} ${bud?'of '+J(e.b)+' target so far':'vs '+J(e.b)+' last year'}${e.b>0?` (${P(e.a/e.b,0)})`:''}`,`${e.gap<0?'Behind':'Ahead'} by ${J(Math.abs(e.gap))} · Margin ${e.gpp==null?'–':P(e.gpp)}${e.bt?` · ${e.bo} of ${e.bt} customers`:''}`];
  const sec=(t,rows)=>{if(rows.length){L.push('',`*${t}*`);rows.forEach(r=>L.push(`• ${r[0]}  ${r[1]}`));}};
  sec('Categories behind',B.cats.map(c=>[c.c,SJ(c.gap)]));sec('Call these customers',B.calls.map(c=>[c.n,SJ(c.gap)]));sec('Products down',B.pdn.map(p=>[p.n,SJ(p.d)]));sec('Going well',B.cup.map(c=>[c.n,SJ(c.gap)]).concat(B.pup.map(p=>[p.n,SJ(p.d)])));
  if(d.nb.length)L.push('',`*${bud?'Not bought yet':'Stopped buying'}:* ${B.nb.map(c=>c.n).join(', ')}${d.nb.length>3?` +${d.nb.length-3} more`:''}`);
  if(f.ordN)L.push('',`*Orders to check:* ${f.ordN} open order${f.ordN===1?'':'s'} flagged${f.below?`, ${f.below} line${f.below===1?'':'s'} below cost (${J(f.loss)})`:''}`);
  return L.join('\n');
}
async function svgPng(svg,w,h,fn,title){
  const img=new Image();await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});
  const cv=document.createElement('canvas'),k=2;cv.width=w*k;cv.height=h*k;const x=cv.getContext('2d');x.scale(k,k);x.drawImage(img,0,0,w,h);
  const blob=await new Promise(r=>cv.toBlob(r,'image/png'));
  try{const f=new File([blob],fn,{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title});return;}}catch(e){if(e&&e.name==='AbortError')return;}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast&&toast('Picture saved. Attach it in WhatsApp.');
}
async function repPng(rep){const{svg,w,h}=briefSvg(rep);await svgPng(svg,w,h,`${rep.replace(/\s+/g,'-')}-brief-${D.max}.png`,`${rep} brief`);}
