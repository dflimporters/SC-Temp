/* ---------- ORDERS: every order still to ship, and the one-order pop-up ---------- */
/* Lines come from the open order cache already loaded (D.lines). Values count only the lines in the categories in view. Quantities are cases. */
const OR_COL='#2F6FB0';
const omHead=(col,ic,title,sub)=>`<header><div class="ht">${hic(col,ic)}<div><h2>${title}</h2><p>${sub}</p></div></div></header>`;
const omTh=(t,DEFS)=>(k,l,cls,num)=>`<span class="${cls||''}">${xth(t,k,l,DEFS,num)}</span>`;
const omBanner=(col,vi,title,sub,stats)=>`<div class="xvh" style="--cc:${col}"><span class="vi">${esc(vi)}</span><div><h3>${title}</h3><p>${sub}</p></div><div class="xr2 xl">${stats.map(([l,v,s,c])=>`<span><small>${l}</small><b class="${c||''}">${v}</b>${s?`<em class="${c||''}">${s}</em>`:''}</span>`).join('')}</div></div>`;
const omPill=(k,t)=>`<span class="pill ${k}">${esc(t)}</span>`;
const omDays=(dt)=>dt?daysBetween(String(dt).slice(0,10),D.max):null;
const omStRank={'Credit Hold':0,'Back Order':1,'Open':2,'On Hold':3,'Shipping':4};

function omOrders(){
  const u=UI.ord,cs=new Set(scopeCats()),m=new Map(),q=u.q,ini=q&&fzInitials(q);
  /* How well a line fits the search: the customer name counts most, then the order number, rep and area, then the product.
     Letters like "d y" only look at names, never at products. */
  const rel=l=>{if(!q)return 1;let s=fzScore(q,l.cn);if(s)return s;s=fzScore(q,l.ord,l.rep,l.area)*.9;if(s)return s;if(ini)return 0;s=fzScore(q,l.sku,l.d);return s>=60?s*.6:0;};
  D.lines.filter(l=>cs.has(l.c)).forEach(l=>{const r=rel(l);if(r>0)(m.get(l.ord)||m.set(l.ord,[]).get(l.ord)).push({l,r});});
  return[...m.entries()].map(([o,a])=>{const ls=a.map(x=>x.l),score=Math.max(...a.map(x=>x.r));
    const h=ls[0],priced=ls.filter(l=>!l.nocost&&!l.zero),below=priced.some(l=>l.p<l.uc),low=!below&&priced.some(openFlag),ready=ls.every(l=>l.q>0&&l.oh>=l.q);
    const base=priced.reduce((a,l)=>a+l.val,0),gpJ=priced.reduce((a,l)=>a+l.q*(l.p-l.uc),0);
    return{o,ls,h,st:h.st,score,rep:h.rep||'No rep',area:h.area&&h.area!=='–'?h.area:'',val:ls.reduce((a,l)=>a+l.val,0),below,low,ready,age:omDays(h.dt),gpJ,gpp:base>0?gpJ/base:null,
      flag:below?3:low?2:h.st==='Credit Hold'?1.5:ready&&h.st==='Back Order'?1:0};});
}
const omFlag=(o)=>o.below?omPill('red','BELOW COST'):o.low?omPill('amber',`UNDER ${Math.round(S.t.gp*100)}% GP`):o.st==='Credit Hold'?omPill('amber','ON CREDIT HOLD'):o.ready&&o.st==='Back Order'?omPill('green','CAN SHIP NOW'):'';
const omSum=l=>l.reduce((a,o)=>a+o.val,0);

function vOrders(){
  const u=UI.ord,all=omOrders(),cats=scopeCats();
  const reps=['All',...new Set(all.map(o=>o.rep))].sort((a,b)=>a==='All'?-1:b==='All'?1:a.localeCompare(b)),areas=['All',...new Set(all.map(o=>o.area).filter(Boolean))].sort((a,b)=>a==='All'?-1:b==='All'?1:a.localeCompare(b));
  if(!reps.includes(u.rep))u.rep='All';if(!areas.includes(u.area))u.area='All';
  const base=all.filter(o=>(u.rep==='All'||o.rep===u.rep)&&(u.area==='All'||o.area===u.area)),sel=base.filter(o=>u.st==='all'||o.st===u.st);
  const cnt=k=>base.filter(o=>o.st===k).length;
  const bo=base.filter(o=>o.st==='Back Order'),look=sel.filter(o=>o.below||o.low);
  const DEFS={k:'val',d:-1};let body;
  if(u.view==='sku'){
    const m=new Map();sel.forEach(o=>o.ls.forEach(l=>{const r=m.get(l.sku)||m.set(l.sku,{sku:l.sku,d:l.d,c:l.c,q:0,val:0,oh:l.oh,ords:new Set()}).get(l.sku);r.q+=l.q;r.val+=l.val;r.ords.add(l.ord);}));
    const rows=[...m.values()],D2={k:'val',d:-1},th=omTh('ordS',D2);
    const sorted=sortRows(rows,'ordS',D2,(x,k)=>({n:lc(shortName(x.d)),c:x.c,q:x.q,val:x.val,oh:x.oh,ship:x.oh>=x.q?2:x.oh>0?1:0,on:x.ords.size})[k]),key='ordS',vis=UI.all[key]?sorted:sorted.slice(0,25);
    const hdr=`<div class="xr xr2s h">${th('n','Product')}${th('c','Category')}${th('q','Cases to ship','n',1)}${th('val','Value','n',1)}${th('oh','In stock','n',1)}${th('ship','Can ship now?','c')}${th('on','On orders','n',1)}</div>`;
    const row=r=>`<div class="xr xr2s" role="button" tabindex="0" data-open="sk|${esc(r.sku)}"><span class="nm"><b>${esc(shortName(r.d))}</b><small>${esc(r.sku)}</small></span><span>${esc(r.c)}</span><span class="n"><b>${NF(r.q)}</b></span><span class="n"><b>${J(r.val)}</b></span><span class="n"><b class="${r.oh<r.q?'dn':''}">${NF(r.oh)}</b></span><span class="c">${r.oh>=r.q?omPill('green','YES'):r.oh>0?omPill('amber','PART'):omPill('red','NO STOCK')}</span><span class="n">${r.ords.size}</span></div>`;
    body=`<div class="xscroll">${hdr}${vis.length?vis.map(row).join(''):'<div class="xr"><span>No products match.</span></div>'}</div>${skMore(key,sorted.length,'products')}`;
  }else{
    const th=omTh('ordO',DEFS);
    const sorted0=sortRows(sel,'ordO',DEFS,(x,k)=>({o:x.o,st:omStRank[x.st]??9,n:lc(x.h.cn),w:x.ls.length,val:x.val,age:x.age,flag:x.flag})[k]),sorted=u.q?sorted0.map((x,i)=>[x,i]).sort((a,b)=>(Math.round(b[0].score/10)-Math.round(a[0].score/10))||a[1]-b[1]).map(x=>x[0]):sorted0,key='ordO',vis=UI.all[key]?sorted:sorted.slice(0,25);
    const hdr=`<div class="xr xr2o h">${th('o','Order')}${th('st','Status','c')}${th('n','Customer')}${th('w','What is on it')}${th('val','Value','n',1)}${th('age','Waiting','n',1)}${th('flag','Heads-up','c')}</div>`;
    const row=o=>`<div class="xr xr2o" role="button" tabindex="0" data-open="ord|${esc(o.o)}"><span class="nm"><b>${esc(o.o)}</b></span><span class="c">${omPill(ordStCol[o.st]||'grey',((ORD_ST.find(x=>x[0]===o.st)||[0,o.st])[1]).toUpperCase())}</span><span class="nm"><b>${esc(tc(o.h.cn))}</b><small>${esc(o.rep)}${o.area?' · '+esc(o.area):''}</small></span><span class="nm"><b>${esc(shortName(o.ls[0].d))}</b><small>${o.ls.length===1?'1 line':`+ ${o.ls.length-1} more line${o.ls.length===2?'':'s'}`}</small></span><span class="n"><b>${J(o.val)}</b></span><span class="n">${o.age==null||o.st==='Shipping'?'–':`<b class="${o.age>=7?'dn':''}">${o.age}d</b>`}</span><span class="c">${omFlag(o)}</span></div>`;
    body=`<div class="xscroll">${hdr}${vis.length?vis.map(row).join(''):'<div class="xr"><span>No orders match. Try another status, or clear the search.</span></div>'}</div>${skMore(key,sorted.length,'orders')}`;
  }
  const sub=`${u.area==='All'?'All areas':u.area} · ${u.rep==='All'?'All reps':u.rep}`;
  const nOrd=sel.length;
  return`<div class="hcard sal xpage" style="--acc:${OR_COL}">${omHead(OR_COL,'orders','Open orders',`Every order still to ship for ${esc(scopeName())}. Values count only the order lines in your categories. Tap an order to see what is on it.`)}
   ${xbar(search('ord_q',u.q,'Search customer, product or order'),xseg('ui.ord.st',[['all','All open',base.length],...ORD_ST.map(([k,l])=>[k,l,cnt(k)])],u.st))}
   <div class="xbar two">${ddS('orep','Rep','ui.ord.rep',reps.map(r=>[r,r==='All'?'All reps':r]),u.rep)}${ddS('oarea','Area','ui.ord.area',areas.map(r=>[r,r==='All'?'All areas':r]),u.area)}${ddS('oview','View','ui.ord.view',[['ord','By order'],['sku','By product']],u.view)}</div>
   <div class="xbox">${omBanner(OR_COL,'OR','Open orders',esc(sub),[['Orders',String(nOrd)],['Value',J(omSum(sel))],['Waiting on stock',J(omSum(bo)),`${bo.length} back order${bo.length===1?'':'s'}`],['Needs a look',String(look.length),'below cost or low GP',look.length?'dn':'']])}
   ${body}<p class="xnote" style="padding:10px 20px">${u.q?'Best matches are listed first. ':''}Waiting is days since the order was placed. Below cost or under ${Math.round(S.t.gp*100)}% GP means a price needs a look before it ships. Can ship now means stock covers every line on a back order. <button type="button" class="btn sm" data-csv="ord">Download CSV</button></p></div></div>${extraModal()}`;
}

/* ---------- one order ---------- */
function omCalc(nbr){
  const cs=new Set(scopeCats()),ls=D.lines.filter(l=>l.ord===nbr&&cs.has(l.c));if(!ls.length)return null;
  const h=ls[0],val=ls.reduce((a,l)=>a+l.val,0),tot=D.lines.filter(l=>l.ord===nbr).reduce((a,l)=>a+l.val,0),cases=ls.reduce((a,l)=>a+l.q,0);
  const priced=ls.filter(l=>!l.nocost&&!l.zero),below=priced.filter(l=>l.p<l.uc),low=priced.filter(l=>l.p>=l.uc&&openFlag(l)),ready=ls.every(l=>l.q>0&&l.oh>=l.q);
  const base=priced.reduce((a,l)=>a+l.val,0),gpJ=priced.reduce((a,l)=>a+l.q*(l.p-l.uc),0),gpp=base>0?gpJ/base:null;
  const covered=ls.reduce((a,l)=>a+Math.min(l.q,Math.max(0,l.oh)),0),cov=cases>0?covered/cases:null;
  const age=omDays(h.dt),loss=-below.reduce((a,l)=>a+l.q*(l.p-l.uc),0),st=h.st;
  let tone='blue',head='Nothing wrong with this order',parts=[];
  if(below.length){tone='red';head='Priced below cost';parts.push(`${below.length===1?'One line is':below.length+' lines are'} priced under what the stock cost us.`);}
  else if(low.length){tone='amber';head=`Under ${Math.round(S.t.gp*100)}% GP`;parts.push(`${low.length===1?'One line is':low.length+' lines are'} under the ${Math.round(S.t.gp*100)}% floor.`);}
  else if(st==='Credit Hold'){tone='red';head='On credit hold';}
  else if(st==='Back Order'&&ready){tone='green';head='Stock is here';}
  else if(st==='Back Order'){tone='amber';head='Waiting on stock';}
  else if(age!=null&&age>=14&&st!=='Shipping'){tone='amber';head='Waiting a long time';}
  else if(st==='Shipping'){tone='green';head='On its way out';}
  if(st==='Credit Hold'&&(below.length||low.length))parts.push("It is also held on the customer's credit.");
  if(st==='Back Order')parts.push(ready?'Stock is now on hand for every line.':cov!=null&&cov>0?`Stock covers ${Math.round(cov*100)}% of it.`:'There is no stock for it yet.');
  if(age!=null&&age>=7&&st!=='Shipping')parts.push(`It has been waiting ${age} days.`);
  if(below.length&&loss>0)parts.push(`It will lose ${J(loss)} if it ships at this price.`);
  if(head==='Nothing wrong with this order')parts.push('Prices are above the floor and nothing is held up.');
  const todo={'Back Order':ready?'Stock is now on hand for every line. Release it so the customer is not left waiting.':'Check when stock is due. If it will be a while, tell the rep so the customer can be told.','Shipping':'This is on its way out. Nothing to do unless the customer asks about it.','Open':'Waiting to be picked. If it has been sitting for days, find out why.','On Hold':'Held on our side. Find out why, then release it or cancel it.','Credit Hold':"Held because of the customer's credit. Check with Accounts whether it can be released."}[st]||'Check the order and decide the next step.';
  const worst=below.length?below.slice().sort((a,b)=>(a.p-a.uc)*a.q-(b.p-b.uc)*b.q)[0]:null;
  const fix=worst?` Do not ship ${shortName(worst.d)} at ${Jf(worst.p)}. Ask ${(h.rep||'the rep').split(' ')[0]} to get a price above ${J2(worst.uc)}, or to have this price approved first.`:low.length?` ${low.length===1?'One line is':low.length+' lines are'} under ${Math.round(S.t.gp*100)}% GP, so the price may need a look.`:'';
  const others=[...D.lines.filter(l=>l.cid===h.cid&&l.ord!==nbr&&cs.has(l.c)).reduce((m,l)=>{const o=m.get(l.ord)||m.set(l.ord,{o:l.ord,st:l.st,val:0,dt:l.dt}).get(l.ord);o.val+=l.val;return m;},new Map()).values()].sort((a,b)=>b.val-a.val);
  return{nbr,ls,h,val,tot,cases,gpJ,gpp,cov,age,tone,head,msg:parts.join(' '),todo:(fix?fix.trim()+' ':'')+todo,below,low,ready,others,st,loss};
}
function omModal(nbr){
  const c=omCalc(nbr);if(!c)return'';
  const h=c.h,col=stTone[c.tone],stl=(ORD_ST.find(x=>x[0]===c.st)||[0,c.st])[1],gcol=c.gpJ<0?'#D63B3B':'#1A8F4C';
  const tiles=[['Order value',J(c.val),`${c.ls.length} line${c.ls.length===1?'':'s'} · ${NF(c.cases)} cases`,'#3B63D4'],['Gross profit',c.gpp==null?'–':SJ(c.gpJ),c.gpp==null?'cost not known':P(c.gpp)+' GP',gcol],['Waiting',c.age==null?'–':c.age+'d',h.dt?'placed '+fmtD(String(h.dt).slice(0,10)):'','#C47A1A'],['Stock covers',c.cov==null?'–':Math.round(c.cov*100)+'%',`${NF(c.ls.reduce((a,l)=>a+Math.min(l.q,Math.max(0,l.oh)),0))} of ${NF(c.cases)} cases on hand`,c.cov!=null&&c.cov<1?'#C47A1A':'#1A8F4C']];
  const sorted=c.ls.slice().sort((a,b)=>(a.gpp??9)-(b.gpp??9));
  const row=l=>`<div class="xsp xol"><span class="nm"><b title="${esc(l.d)}">${esc(shortName(l.d))}</b><small>${esc(l.sku)} · ${esc(l.c)}</small></span><span class="n"><b>${NF(l.q)}</b></span><span class="n"><b class="${l.oh<l.q?'dn':''}">${NF(l.oh)}</b></span><span class="n">${Jf(l.p)}${l.nocost||l.zero?'':`<small>cost ${J2(l.uc)}</small>`}</span><span class="n">${l.zero?'Free':l.nocost?'–':`<b class="${l.p<l.uc||openFlag(l)?'dn':''}">${P(l.gpp)}</b>`}</span><span class="c">${l.oh>=l.q?omPill('green','YES'):l.oh>0?omPill('amber','PART'):omPill('red','NO STOCK')}</span></div>`;
  const oth=c.others.length?`<h5>This customer's other open orders</h5><div class="xboxi"><div class="xsp xol h"><span>Order</span><span class="n">Status</span><span class="n">Value</span><span class="n">Waiting</span><span></span><span></span></div>${c.others.slice(0,5).map(x=>`<div class="xsp xol" role="button" tabindex="0" data-open="ord|${esc(x.o)}"><span><b>${esc(x.o)}</b></span><span class="n">${omPill(ordStCol[x.st]||'grey',((ORD_ST.find(y=>y[0]===x.st)||[0,x.st])[1]).toUpperCase())}</span><span class="n"><b>${J(x.val)}</b></span><span class="n">${omDays(x.dt)==null?'–':omDays(x.dt)+'d'}</span><span></span><span></span></div>`).join('')}</div>${c.others.length>5?`<p class="xnote">+ ${c.others.length-5} more.</p>`:''}`:'';
  const id='ord|'+nbr,note=NOTES()[id]||'',ref=esc(nbr);
  return`<div class="mback"><div class="modal wide" role="dialog" aria-modal="true" aria-label="Order ${esc(nbr)}" style="--ftc:${col}"><div class="mhd"><span class="ti xti" style="background:${hcol(h.cn)}">${esc(ini(tc(h.cn)))}</span><div class="mht"><div class="mtags"><span class="ty">Order ${esc(nbr)}</span>${omPill(ordStCol[c.st]||'grey',stl.toUpperCase())}</div><h3>${esc(tc(h.cn))}</h3><div class="xrep">Rep: ${esc(h.rep||'–')}${h.area&&h.area!=='–'?' · '+esc(h.area):''}${h.seg?' · '+esc(h.seg):''}</div></div><div class="mam"><small>Order value</small><b>${J(c.val)}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd st"><div class="mcol"><div class="xalert ${c.tone}"><i aria-hidden="true">${c.tone==='green'||c.tone==='blue'?'✓':'!'}</i><div><b>${esc(c.head)}.</b> ${esc(c.msg)}</div></div>
    <div class="xtiles">${tiles.map(([l,v,s,cc])=>`<div style="--tc:${cc}"><small>${l}</small><b>${v}</b><em>${s||'&nbsp;'}</em></div>`).join('')}</div>
    <h5>What is on it</h5><div class="xboxi"><div class="xsp xol h"><span>Product</span><span class="n">Cases</span><span class="n">In stock</span><span class="n">Price</span><span class="n">GP %</span><span class="c">Can ship?</span></div>${sorted.map(row).join('')}</div>${c.tot-c.val>1?`<p class="xnote">Your categories only. The whole order, all categories, is ${J(c.tot)}.</p>`:''}
    ${oth}</div>
    <div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${esc(c.todo)}</p><h5>Your notes</h5><textarea class="mnote" data-note="${esc(id)}" placeholder="Add a note, for example who approved the price">${esc(note)}</textarea>
     <div class="xbtns"><button type="button" class="lnk big" data-sendord="${ref}">Send to rep</button><button type="button" class="lnk big ghostl" data-copyord="${ref}">Copy as text</button></div><small class="mhint">The picture shows the order, any price problem and what to ask for. Attach it in WhatsApp for ${esc((h.rep||'the rep').split(' ')[0])}.</small>
     <a class="lnk big ghostl" style="margin-top:10px;text-align:center" href="${ACU}?ScreenId=SO301000&OrderType=SO&OrderNbr=${encodeURIComponent(nbr)}" target="_blank" rel="noopener">Open in Acumatica ↗</a></div></div></div></div>`;
}
function omText(nbr){
  const c=omCalc(nbr);if(!c)return'';const h=c.h,L=[];
  L.push(`*Order ${nbr}* · ${tc(h.cn)} · ${(ORD_ST.find(x=>x[0]===c.st)||[0,c.st])[1]}`);
  L.push(`${c.head}. ${c.msg}`);
  L.push(`Value ${J(c.val)} (${c.ls.length} line${c.ls.length===1?'':'s'}, ${NF(c.cases)} cases)${c.gpp==null?'':`, GP ${P(c.gpp)}`}${c.age==null?'':`, waiting ${c.age} days`}.`);
  c.ls.slice().sort((a,b)=>(a.gpp??9)-(b.gpp??9)).slice(0,6).forEach(l=>L.push(`• ${shortName(l.d)}: ${NF(l.q)} cases at ${Jf(l.p)}${l.nocost||l.zero?'':` (cost ${J2(l.uc)}, GP ${P(l.gpp)})`}, ${NF(l.oh)} in stock`));
  L.push(c.todo);return L.join('\n');
}
function omSvg(nbr){
  const c=omCalc(nbr);if(!c)return null;const h=c.h,W=640,FONT="'Helvetica Neue',Helvetica,Arial,sans-serif",col=stTone[c.tone],dark=mixHex(col,'#0D1B3E',.38),nm=tc(h.cn);
  const AL={red:['#FDECEC','#8E2424'],amber:['#FCF1DF','#7C4B0A'],green:['#E6F5EC','#14602F'],blue:['#E5EEFD','#23499E'],grey:['#EEF0F4','#44506B']}[c.tone];
  const T=(xx,yy,txt,sz,fill,wt,anchor,op)=>`<text x="${xx}" y="${yy}" font-size="${sz}" fill="${fill}" font-weight="${wt||400}" text-anchor="${anchor||'start'}" ${op?`fill-opacity="${op}"`:''} font-family="${FONT}">${esc(txt)}</text>`;
  let out=`<defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
  out+=`<rect width="${W}" height="140" fill="url(#hg)"/><circle cx="62" cy="58" r="27" fill="#fff" fill-opacity=".22"/>`+T(62,64,ini(nm),17,'#fff',800,'middle')
   +T(104,54,cap(nm,32),nm.length>22?20:25,'#fff',800)+T(104,76,`ORDER ${nbr} · ${fmtD(D.max).toUpperCase()}`,11,'#fff',700,'start',.85)+T(104,96,cap(`Rep: ${h.rep||'–'}${h.area&&h.area!=='–'?' · '+h.area:''}`,52),12,'#fff',500,'start',.85)+T(104,114,cap((ORD_ST.find(x=>x[0]===c.st)||[0,c.st])[1]+(c.age==null||c.st==='Shipping'?'':` · waiting ${c.age} days`),52),12,'#fff',500,'start',.85);
  const hw=Math.max(80,c.head.length*8+26);out+=`<rect x="${W-32-hw}" y="28" width="${hw}" height="26" rx="13" fill="#fff"/>`+T(W-32-hw/2,45,c.head.toUpperCase(),11,col,800,'middle');
  out+=T(W-32,96,J(c.val),30,'#fff',800,'end')+T(W-32,116,'order value',12,'#fff',600,'end',.88);
  let y=158;const lines=wrapT(`${c.head}. ${c.msg}`,78);
  out+=`<rect x="32" y="${y}" width="${W-64}" height="${16+lines.length*18}" rx="12" fill="${AL[0]}"/>`+lines.map((t,i)=>T(46,y+24+i*18,t,12.5,AL[1],i?500:700)).join('');y+=16+lines.length*18+12;
  const tiles=[['ORDER VALUE',J(c.val),`${c.ls.length} line${c.ls.length===1?'':'s'} · ${NF(c.cases)} cases`,'#3B63D4'],['GROSS PROFIT',c.gpp==null?'–':SJ(c.gpJ),c.gpp==null?'':P(c.gpp)+' GP',c.gpJ<0?'#D63B3B':'#1A8F4C'],['WAITING',c.age==null?'–':c.age+'d',h.dt?fmtD(String(h.dt).slice(0,10)):'','#C47A1A'],['STOCK COVERS',c.cov==null?'–':Math.round(c.cov*100)+'%','of the cases','#7A4BC4']],tw=(W-64-36)/4;
  tiles.forEach(([l,v,sb,cc],i)=>{const xx=32+i*(tw+12);out+=`<rect x="${xx}" y="${y}" width="${tw}" height="84" rx="14" fill="${cc}"/>`+T(xx+12,y+24,l,10,'#fff',700,'start',.88)+T(xx+12,y+54,v,v.length>8?17:21,'#fff',800)+T(xx+12,y+72,sb,10.5,'#fff',500,'start',.88);});
  y+=84+10;
  const sec=(title,color)=>{y+=14;const s=`<rect x="32" y="${y}" width="4" height="14" rx="2" fill="${color}"/>`+T(44,y+11,title,11,'#6B7894',800)+`<rect x="32" y="${y+22}" width="${W-64}" height="1" fill="#E3E9F4"/>`;y+=28;return s;};
  const row=(t,sub,v,vc)=>{let s=T(32,y+20,cap(t,40),14.5,'#1A2340',700)+T(W-32,y+20,v,14.5,vc,800,'end');if(sub)s+=T(32,y+37,cap(sub,64),11,'#6B7894',500);y+=sub?46:34;return s;};
  out+=sec('WHAT IS ON IT',col);
  c.ls.slice().sort((a,b)=>(a.gpp??9)-(b.gpp??9)).slice(0,6).forEach(l=>{out+=row(shortName(l.d),`${NF(l.q)} cases at ${Jf(l.p)}${l.nocost||l.zero?'':` · cost ${J2(l.uc)}`} · ${NF(l.oh)} in stock`,l.zero?'Free':l.nocost?'':P(l.gpp),l.p<l.uc?'#C23030':'#1A2340');});
  if(c.ls.length>6){out+=T(32,y+14,`+ ${c.ls.length-6} more lines`,11,'#6B7894',500);y+=26;}
  out+=sec('WHAT TO DO','#0D1B3E');const tl=wrapT(c.todo,80);out+=`<rect x="32" y="${y-4}" width="${W-64}" height="${16+tl.length*18}" rx="12" fill="#F4F7FC"/>`+tl.map((t,i)=>T(46,y+18+i*18,t,13,'#1A2340',500)).join('');y+=16+tl.length*18+8;
  y+=14;out+=`<rect y="${y}" width="${W}" height="46" fill="#F4F7FC"/>`+T(32,y+28,'Open order values, cases and GP at the last sync.',11,'#6B7894',500)+T(W-32,y+28,'DFL IMPORTERS',11,'#0D1B3E',800,'end');y+=46;
  return{svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}"><rect width="${W}" height="${y}" fill="#FFFFFF"/>${out}</svg>`,w:W,h:y};
}
async function omPng(nbr){const s=omSvg(nbr);if(!s)return;const c=omCalc(nbr);await svgPng(s.svg,s.w,s.h,`order-${nbr}-${tc(c.h.cn).replace(/[^A-Za-z0-9]+/g,'-')}-${D.max}.png`,`Order ${nbr}`);}
