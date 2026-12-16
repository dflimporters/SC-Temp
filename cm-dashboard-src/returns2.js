/* ===== RETURN DETAIL: reason, invoice match and the credit pop-up =====
   The reason is not on the credit memo. It is on the Acumatica return order (order type RC: return code + description),
   the same place the Sales Support Hub reads it. cmd_ret_info (built by cmd_refresh_ret_info) links each credit memo to its return order. */
const RC_GRP={
 'CUSTOMER DNO':['Customer','blue','The customer says they did not order it.'],
 'CUSTOMER REFUSED ITEMS':['Customer','blue','The customer refused the delivery.'],
 'CUSTOMER ALREADY RECEIVED':['Customer','blue','The customer says they already had it.'],
 'CUSTOMER OVERSTOCK':['Customer','blue','The customer has too much of it.'],
 'CUSTOMER CLOSED':['Customer','blue','The store was closed at delivery.'],
 'SALESREP RETURN REQUEST':['Sales','purple','The rep asked for it to come back.'],
 'WRONG ITEM SENT':['Our error','red','The wrong item was sent.'],
 'OUT OF STOCK':['Our error','red','It was not in stock when it was picked.'],
 'NOT ON SYSTEM':['Our error','red','It was not on the system.'],
 'ITEMS DAMAGED':['Our error','red','The goods were damaged.'],
 'TRUCKER DNR ITEMS':['Delivery','amber','The trucker did not deliver it.'],
 'TRUCKER TO BE CHARGED':['Delivery','amber','The trucker is to be charged.'],
 'TRUCK OVERLOAD':['Delivery','amber','The truck was overloaded, so it was not delivered.'],
 'COULD NOT LOCATE':['Delivery','amber','The driver could not find the store.']};
const RC_TODO={Customer:'Ask the rep what the customer said and whether the order can be rebooked. Check the product can be resold.',
 Sales:'The rep asked for this. Check it was agreed with the customer and that the product can go back on sale.',
 'Our error':'This one is on us. Find out where the process failed with the warehouse or sales support, so the customer is not let down again.',
 Delivery:'The goods did not reach the customer. Check with the warehouse and fleet and get the order delivered again.'};
const rcLab=c=>c?c.toLowerCase().replace(/^./,x=>x.toUpperCase()).replace(/\bdno\b/,'did not order').replace(/\bdnr\b/,'did not deliver'):'';
const rcName=c=>({'CUSTOMER DNO':'Customer did not order','TRUCKER DNR ITEMS':'Trucker did not deliver'})[c]||rcLab(c);
const rcGrp=c=>RC_GRP[c]||['Other','grey',''];
function retInfo(ref,sku){return D.reti?D.reti.get(ref+'|'+(sku||'')):null;}
function retCalc(ref,sku){
  const ls=D.retl.filter(r=>r.ref===ref);let l=ls.find(r=>(r.sku||'')===(sku||''))||ls[0];if(!l)return null;
  const i=retInfo(ref,l.sku)||null,s=D.skuBy.get(l.sku),qty=Math.abs(N(l.qty)),amt=Math.abs(N(l.amt));
  const code=i&&i.rc_code,g=rcGrp(code),days=i&&i.inv_date?daysBetween(String(i.inv_date).slice(0,10),String(l.dt).slice(0,10)):null;
  const invQ=i&&i.inv_qty!=null?N(i.inv_qty):null,share=invQ?qty/invQ:null;
  const adj=!code&&(qty<=1||!l.sku);
  const oh=s?N(s.oh):null;
  const todo=code?RC_TODO[g[0]]||'Find out what happened and whether it can be resold.':adj?'No return order was found for this credit, so it looks like a price adjustment or billing correction rather than goods coming back. Ask the rep or accounts what it was for.':'No return order was found for this credit. Ask the rep why it was credited.';
  return{l,ls,i,s,qty,amt,code,g,days,invQ,share,adj,oh,todo,prior:i&&i.prior_n?N(i.prior_n):0,priorQ:i?N(i.prior_q):0};
}
const retTone=c=>c.code?c.g[1]:'grey';
const retHead=c=>c.code?rcName(c.code):c.adj?'No return order (price adjustment?)':'No reason recorded';
function retRows(c){const r=[],i=c.i;
  if(c.code)r.push({l:'Return code',v:rcName(c.code)+(c.g[2]?'. '+c.g[2]:''),p:[c.g[1],c.g[0]]});
  else r.push({l:'Return code',v:c.adj?'No return order found. This looks like a price adjustment or billing correction.':'No return order found for this credit.',p:['grey','Not recorded']});
  if(i&&i.rc_note)r.push({l:'Note on the order',v:i.rc_note});
  if(i&&i.rc_nbr)r.push({l:'Return order',v:i.rc_nbr+(i.rc_kind===2?'. Matched on customer and cases, so it is a likely match.':''),p:i.rc_kind===2?['amber','Likely']:null});
  if(i&&i.inv_ref)r.push({l:'Original invoice',v:`${i.inv_ref}, ${fmtD(String(i.inv_date).slice(0,10))}, ${NF(c.invQ)} cases of this product${c.days!=null?` (credited ${c.days} day${c.days===1?'':'s'} later)`:''}`,p:c.share!=null&&c.share>=.95?['red','Whole line back']:c.share!=null?['amber',P(c.share,0)+' came back']:null});
  if(c.prior)r.push({l:'Repeat',v:`${c.prior} other credit${c.prior===1?'':'s'} for this store on this product in the last 90 days (${NF(c.priorQ)} cases)`,p:['amber','Repeat']});
  if(c.oh!=null)r.push({l:'Stock now',v:`${NF(c.oh)} cases on hand`,p:c.oh>0?['green','Can resell']:['red','None in stock']});
  return r;}
function retModal(ref,sku,item){
  const c=retCalc(ref,sku);if(!c)return'';const l=c.l,col=COL[c.code?c.g[1]:'grey']||COL.grey,tone=c.code?c.g[1]:'grey';
  const id=item?item.id:'rt|'+ref+'|'+(l.sku||''),note=NOTES()[id]||'',st=item?statOf(item,TICKS(),BSTAT()):null,rf=esc(ref+'|'+(l.sku||''));
  const tiles=[['Credit',J(c.amt),`${esc(ref)} · ${fmtD(String(l.dt).slice(0,10))}`,'#7B4FD0'],['Cases credited',NF(c.qty),c.invQ!=null?`of ${NF(c.invQ)} invoiced`:'on the credit memo','#3B63D4'],['Share of that line',c.share==null?'–':P(c.share,0),c.share==null?'no invoice found':c.share>=.95?'the whole line came back':'part of the line','#C47A1A'],['Credited after',c.days==null?'–':c.days+(c.days===1?' day':' days'),c.i&&c.i.inv_date?'invoiced '+fmtD(String(c.i.inv_date).slice(0,10)):'','#127F8C']];
  const others=c.ls.filter(x=>x!==l);
  const oth=others.length?`<h5>Other lines on this credit memo</h5><div class="xboxi">${others.slice(0,6).map(x=>`<div class="xsp xol" role="button" tabindex="0" data-open="rt|${esc(ref)}|${esc(x.sku||'')}"><span class="nm"><b>${esc(shortName(x.d))}</b><small>${esc(x.sku||'')} · ${esc(x.c)}</small></span><span class="n">${NF(Math.abs(N(x.qty)))}</span><span class="n"><b class="dn">${J(Math.abs(N(x.amt)))}</b></span><span></span><span></span><span></span></div>`).join('')}</div>`:'';
  const rows=retRows(c).map(r=>`<div><span class="il">${esc(r.l)}</span><span class="iv">${esc(r.v)}</span>${r.p?`<span class="pill ${r.p[0]}">${esc(r.p[1])}</span>`:'<span></span>'}</div>`).join('');
  return`<div class="mback"><div class="modal wide" role="dialog" aria-modal="true" aria-label="Credit ${esc(ref)}" style="--ftc:${col}"><div class="mhd"><span class="ti xti" style="background:${hcol(l.cn)}">${esc(ini(tc(l.cn)))}</span><div class="mht"><div class="mtags"><span class="ty">Return</span><span class="cc" style="--cc:${catCol(l.c)}">${esc(l.c)}</span></div><h3>${esc(tc(l.cn))}</h3><div class="xrep">${esc(shortName(l.d))} · Rep: ${esc(l.rep||'–')}${l.area&&l.area!=='–'?' · '+esc(l.area):''}</div></div><div class="mam"><small>Credit</small><b class="dn">${J(c.amt)}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd st"><div class="mcol"><div class="xalert ${tone}"><i aria-hidden="true">${c.code?'!':'?'}</i><div><b>${esc(retHead(c))}.</b> ${c.i&&c.i.rc_note?esc(c.i.rc_note):esc(c.code?c.g[2]:'Acumatica has no reason on this credit memo.')}</div></div>
    <div class="xtiles">${tiles.map(([a,v,s,cc])=>`<div style="--tc:${cc}"><small>${a}</small><b>${v}</b><em>${s||'&nbsp;'}</em></div>`).join('')}</div>
    <h5>Why it came back</h5><div class="irows">${rows}</div>${oth}</div>
    <div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${esc(c.todo)}</p><h5>Your notes</h5><textarea class="mnote" data-note="${esc(id)}" placeholder="Add a note, for example what the rep said">${esc(note)}</textarea>
     <div class="xbtns"><button type="button" class="lnk big" data-sendret="${rf}">Send to rep</button><button type="button" class="lnk big ghostl" data-copyret="${rf}">Copy as text</button></div><small class="mhint">Send makes a picture to attach in WhatsApp for ${esc((l.rep||'the rep').split(' ')[0])}.</small>
     <a class="lnk big ghostl" style="margin-top:10px;text-align:center" href="${ACU}?ScreenId=AR301000&DocType=CRM&RefNbr=${encodeURIComponent(ref)}" target="_blank" rel="noopener">Open credit memo in Acumatica ↗</a></div></div>${item?`<div class="mft"><span class="mf">Status</span><div class="mseg">${COLS.map(([k,lb,cc])=>`<button type="button" data-mstat="${k}" aria-pressed="${st===k}" style="--sc:${cc}"><i></i>${lb}</button>`).join('')}</div></div>`:''}</div></div>`;
}
function retText(key){const[ref,...s]=String(key).split('|'),c=retCalc(ref,s.join('|'));if(!c)return'';const l=c.l,L=[];
  L.push(`*Credit ${ref}* · ${tc(l.cn)} · ${fmtD(String(l.dt).slice(0,10))}`);
  L.push(`${shortName(l.d)}: ${NF(c.qty)} cases credited, ${J(c.amt)}.`);
  L.push(`Reason: ${retHead(c)}${c.i&&c.i.rc_note?' ("'+c.i.rc_note+'")':''}.`);
  if(c.i&&c.i.inv_ref)L.push(`Invoice ${c.i.inv_ref} (${fmtD(String(c.i.inv_date).slice(0,10))}), ${NF(c.invQ)} cases invoiced.`);
  if(c.prior)L.push(`This store has had ${c.prior} other credit${c.prior===1?'':'s'} on this product in the last 90 days.`);
  L.push(c.todo);return L.join('\n');}
function retSvg(key){const[ref,...s]=String(key).split('|'),c=retCalc(ref,s.join('|'));if(!c)return null;const l=c.l,W=640,FONT="'Helvetica Neue',Helvetica,Arial,sans-serif",col=COL[c.code?c.g[1]:'grey']||COL.grey,dark=mixHex(col,'#0D1B3E',.38),nm=tc(l.cn);
  const T=(xx,yy,txt,sz,fill,wt,anchor,op)=>`<text x="${xx}" y="${yy}" font-size="${sz}" fill="${fill}" font-weight="${wt||400}" text-anchor="${anchor||'start'}" ${op?`fill-opacity="${op}"`:''} font-family="${FONT}">${esc(txt)}</text>`;
  let out=`<defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs><rect width="${W}" height="128" fill="url(#hg)"/>`
   +T(32,48,cap(nm,34),nm.length>24?19:24,'#fff',800)+T(32,70,`CREDIT ${ref} · ${fmtD(String(l.dt).slice(0,10)).toUpperCase()}`,11,'#fff',700,'start',.85)+T(32,92,cap(`${shortName(l.d)} · Rep: ${l.rep||'–'}`,60),12,'#fff',500,'start',.85)
   +T(W-32,92,J(c.amt),30,'#fff',800,'end')+T(W-32,112,'credited',12,'#fff',600,'end',.88);
  let y=146;const lines=wrapT(`${retHead(c)}.${c.i&&c.i.rc_note?' '+c.i.rc_note+'.':''}`,78);
  out+=`<rect x="32" y="${y}" width="${W-64}" height="${16+lines.length*18}" rx="12" fill="#F3F5FA"/>`+lines.map((t,i)=>T(46,y+24+i*18,t,12.5,'#1A2340',i?500:700)).join('');y+=16+lines.length*18+14;
  const tiles=[['CASES CREDITED',NF(c.qty),c.invQ!=null?'of '+NF(c.invQ)+' invoiced':'','#3B63D4'],['SHARE',c.share==null?'–':P(c.share,0),'of that line','#C47A1A'],['AFTER',c.days==null?'–':c.days+'d','invoiced '+(c.i&&c.i.inv_date?fmtD(String(c.i.inv_date).slice(0,10)):'–'),'#127F8C'],['REPEATS',String(c.prior),'last 90 days','#7B4FD0']],tw=(W-64-36)/4;
  tiles.forEach(([a,v,sb,cc],i)=>{const xx=32+i*(tw+12);out+=`<rect x="${xx}" y="${y}" width="${tw}" height="80" rx="14" fill="${cc}"/>`+T(xx+12,y+22,a,10,'#fff',700,'start',.88)+T(xx+12,y+50,v,v.length>8?17:21,'#fff',800)+T(xx+12,y+68,cap(sb,16),10.5,'#fff',500,'start',.88);});y+=80+12;
  wrapT('What to do: '+c.todo,80).forEach((t,i)=>{out+=T(32,y+16+i*17,t,12,'#44506B',i?400:600);y+=i?17:0;});y+=40;
  return{svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}"><rect width="${W}" height="${y}" fill="#FFFFFF"/>${out}</svg>`,w:W,h:y};}
async function retPng(key){const s=retSvg(key);if(!s)return;const[ref]=String(key).split('|'),c=retCalc(ref,String(key).split('|').slice(1).join('|'));await svgPng(s.svg,s.w,s.h,`credit-${ref}-${tc(c.l.cn).replace(/[^A-Za-z0-9]+/g,'-')}-${D.max}.png`,`Credit ${ref}`);}
