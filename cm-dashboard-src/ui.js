/* ===== generic bits ===== */
function tbl(id,cols,rows,o={}){
  const st=UI.sort[id]||(UI.sort[id]={i:o.si??0,d:o.sd??-1});
  const c=cols[st.i]||cols[0];
  const sorted=rows.slice().sort((a,b)=>{const va=c.v?c.v(a):0,vb=c.v?c.v(b):0;if(va===vb)return 0;
    if(typeof va==='string'||typeof vb==='string')return String(va??'').localeCompare(String(vb??''))*st.d;
    return((va??-Infinity)-(vb??-Infinity))*st.d||0;});
  const max=o.max??15,all=UI.all[id],shown=all?sorted:sorted.slice(0,max);
  if(!rows.length)return`<div class="empty">${o.empty||'Nothing to show for this scope.'}</div>`;
  return`<div class="tbl"><table><thead><tr>${cols.map((k,i)=>`<th class="${k.n?'n':''}" ${k.t?`title="${esc(k.t)}"`:''}><button type="button" data-sort="${id}|${i}">${esc(k.h)}${st.i===i?`<span class="ar">${st.d<0?'↓':'↑'}</span>`:''}</button></th>`).join('')}</tr></thead>
  <tbody>${shown.map(r=>`<tr ${o.row?o.row(r):''}>${cols.map(k=>`<td class="${k.n?'n':''}">${k.f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table>
  ${rows.length>max?`<div class="tfoot"><button type="button" class="btn sm" data-all="${id}">${all?'Show fewer':`Show all ${rows.length.toLocaleString()}`}</button><span>Showing ${shown.length.toLocaleString()} of ${rows.length.toLocaleString()}</span></div>`:''}</div>`;
}
const chip=(path,val,label,cnt,cur)=>`<button type="button" class="chip" data-set="${path}" data-val="${esc(val)}" aria-pressed="${cur===val}">${esc(label)}${cnt!=null?` <b>${cnt}</b>`:''}</button>`;
const sel=(path,opts,cur,label,num)=>`<label>${label?esc(label):''}<select data-sel="${path}" ${num?'data-num="1"':''}>${opts.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(cur)?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
const search=(id,val,ph)=>`<input type="search" id="${id}" data-in="${id}" value="${esc(val)}" placeholder="${esc(ph)}" aria-label="${esc(ph)}">`;
const tile=(k,v,s,cls)=>`<div class="tile"><div class="k">${esc(k)}</div><div class="v ${cls||''}">${v}</div>${s?`<div class="s">${s}</div>`:''}</div>`;
const gpPills=[[.05,'5%'],[.10,'10%'],[.15,'15%'],[.20,'20%'],[.25,'25%']];
const gpSel=()=>sel('s.t.gp',gpPills,S.t.gp,'Low GP means under',true);
const gppHtml=(g,floor)=>g==null?'–':`<span class="${g<0?'dn':g<(floor??S.t.gp)?'dn':''}"><b>${P(g)}</b></span>`;
const segPill=s=>s==='Key'?'<span class="pill purple">Key</span>':s==='Chain'?'<span class="pill blue">Chain</span>':'';
const qmatch=(q,...f)=>{if(!q)return true;const t=q.toLowerCase().trim();return t.split(/\s+/).every(w=>f.some(x=>String(x??'').toLowerCase().includes(w)));};
const goto=(tab,extra)=>`data-goto="${tab}" ${extra||''}`;
function lineChart(id,series,o={}){
  // series: [{name,color,dash,pts:[v|null],labels?}] same length; o.fmt, o.labels (x labels), o.h
  const W=720,H=o.h||230,L=46,R=14,T=12,B=26,n=series[0].pts.length;
  const all=series.flatMap(s=>s.pts).filter(v=>v!=null&&isFinite(v));if(!all.length)return'<div class="empty">No data for this scope.</div>';
  let mx=Math.max(...all),mn=Math.min(...all);if(o.min!=null)mn=Math.min(mn,o.min);if(o.max!=null)mx=Math.max(mx,o.max);if(mx===mn){mx+=1;mn-=1;}
  const pad=(mx-mn)*.08;mx+=pad;mn-=pad;const x=i=>L+i*(W-L-R)/Math.max(1,n-1),y=v=>T+(mx-v)/(mx-mn)*(H-T-B);
  const fmt=o.fmt||(v=>v.toFixed(1));let grid='';
  for(let k=0;k<=4;k++){const v=mn+(mx-mn)*k/4;grid+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#EEF1F6"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end" font-size="10" fill="#8A95B0">${esc(fmt(v))}</text>`;}
  const step=Math.ceil(n/12);const xl=o.labels.map((t,i)=>i%step===0||i===n-1?`<text x="${x(i)}" y="${H-8}" text-anchor="middle" font-size="10" fill="#8A95B0">${esc(t)}</text>`:'').join('');
  const path=s=>s.pts.map((v,i)=>v==null?'':`${s.pts.slice(0,i).some(q=>q!=null)?'L':'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const ref=(o.refs||[]).map(r=>`<line x1="${L}" x2="${W-R}" y1="${y(r.v)}" y2="${y(r.v)}" stroke="${r.color||'#C47A1A'}" stroke-dasharray="5 4"/><text x="${W-R}" y="${y(r.v)-4}" text-anchor="end" font-size="10" fill="${r.color||'#C47A1A'}">${esc(r.label)}</text>`).join('');
  const lines=series.map(s=>`<path d="${path(s)}" fill="none" stroke="${s.color}" stroke-width="2.2" ${s.dash?'stroke-dasharray="5 4"':''}/>`).join('');
  const dots=series.map(s=>s.pts.map((v,i)=>v==null||n>30?'':`<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${s.color}" stroke="#fff" stroke-width="1.5"/>`).join('')).join('');
  const hits=o.labels.map((t,i)=>`<rect x="${x(i)-(W-L-R)/(2*Math.max(1,n-1))}" y="${T}" width="${(W-L-R)/Math.max(1,n-1)}" height="${H-T-B}" fill="transparent" data-tipx="${i}"/>`).join('');
  CH[id]={series,labels:o.labels,fmt,x,W};
  const leg=series.map(s=>`<span style="display:inline-flex;gap:5px;align-items:center;margin-right:12px;font-size:12px"><i style="width:14px;height:3px;background:${s.color};display:inline-block;${s.dash?'opacity:.7':''}"></i>${esc(s.name)}</span>`).join('');
  return`<div class="chart" data-chart="${id}">${leg}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria||'Chart')}">${grid}${xl}${ref}${lines}${dots}${hits}</svg></div>`;
}
const CH={};
document.addEventListener('mouseover',e=>{const r=e.target.closest&&e.target.closest('rect[data-tipx]');if(!r)return;const box=r.closest('.chart'),c=CH[box.dataset.chart];if(!c)return;
  const i=+r.dataset.tipx;let tip=box.querySelector('.tip');if(!tip){tip=document.createElement('div');tip.className='tip';box.appendChild(tip);}
  tip.innerHTML=`<b>${esc(c.labels[i])}</b>`+c.series.map(s=>s.pts[i]==null?'':` · ${esc(s.name)} ${esc(c.fmt(s.pts[i]))}`).join('');
  const bw=box.getBoundingClientRect().width,sc=bw/c.W;tip.style.left=Math.min(Math.max(c.x(i)*sc,100),bw-100)+'px';tip.style.top='34px';});
document.addEventListener('mouseout',e=>{const r=e.target.closest&&e.target.closest('rect[data-tipx]');if(r){const t=r.closest('.chart').querySelector('.tip');t&&t.remove();}});
function bars(rows,fmt){const mx=Math.max(...rows.map(r=>Math.abs(r.v)),1e-9);return`<div class="bars">${rows.map(r=>`<div class="br"><span class="nm" title="${esc(r.n)}">${esc(r.n)}</span><span class="tr"><i style="width:${(Math.abs(r.v)/mx*100).toFixed(1)}%;${r.c?`background:${r.c}`:''}"></i></span><span class="v">${esc(fmt?fmt(r.v):J(r.v))}</span></div>`).join('')}</div>`;}
function heatColor(v){ // v = fractional change, green up / red down
  if(v==null||!isFinite(v))return'background:#F5F7FA;color:#8A95B0';const a=Math.min(1,Math.abs(v)/.4);
  return v<0?`background:rgba(214,59,59,${(.1+a*.7).toFixed(2)});color:${a>.55?'#fff':'#7A1F1F'}`:`background:rgba(26,143,76,${(.1+a*.65).toFixed(2)});color:${a>.6?'#fff':'#0F5A30'}`;}
function copyText(t,msg){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast(msg||'Copied'),()=>toast('Copy did not work here. Select the text and copy it.'));}
function dlCsv(name,rows){const csv=rows.map(r=>r.map(v=>{v=v==null?'':String(v);return/[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(',')).join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=name;document.body.appendChild(a);a.click();a.remove();}

/* ===== OVERVIEW ===== */
function vOverview(){
  const X=computeExc(),cats=scopeCats(),pr=projFor(cats),pj=projVal(pr,UI.proj.method);
  const al=(cls,n,l,d,tab,extra)=>`<button type="button" class="al ${cls}" ${goto(tab,extra)}><span class="n">${n}</span><span class="l">${l}</span><span class="d">${d}</span></button>`;
  const rows=D.cats.filter(inScope).map(c=>{const y=ytdPart([c]),p=projFor([c]),pv=projVal(p,UI.proj.method),lines=D.lines.filter(l=>l.c===c),
    sk=D.sku.filter(s=>s.c===c).map(s=>({s,i:stockInfo(s)}));
    return{c,y,p,pv,bi:p.bud?pv/p.bud:null,below:lines.filter(l=>!l.nocost&&!l.zero&&l.p<l.uc).length,low:lines.filter(l=>openFlag(l)&&l.p>=l.uc).length,out:sk.filter(x=>x.i.out).length,slow:sk.filter(x=>x.i.slow).reduce((a,x)=>a+x.i.val,0),
      ret:div(-sumMon([c],ytdYms(D.curY,D.curM),'ret_rev'),sumMon([c],ytdYms(D.curY,D.curM),'rev')-sumMon([c],ytdYms(D.curY,D.curM),'ret_rev'))};});
  return`<h2>What needs attention</h2><p class="lead">${esc(scopeName())}. Each card is something a category manager can act on today. Click one to open it.</p>
  <div class="alerts">
   ${al(X.below.length?'red':'green',X.below.length,'Open orders below cost',`${X.belowOrders} orders · ${J(X.belowLoss)} loss if shipped as keyed`,'orders','data-preset="below"')}
   ${al(X.low.length?'amber':'green',X.low.length,'Open orders under '+P(S.t.gp,0)+' GP',`${X.lowOrders} orders · fix the price before it ships`,'orders','data-preset="low"')}
   ${al(X.slipNeg.length?'red':'green',X.slipNeg.length,'Invoiced below cost (30 days)',`${J(X.slipLoss)} lost · ${X.slipLow.length} more under ${P(S.t.gp,0)} GP`,'slip')}
   ${al('amber',D.lines.filter(l=>inScope(l.c)&&l.st==='Back Order').length?J(X.boVal):'J$0','On back order',`${X.bo.length} lines · ${new Set(X.bo.map(l=>l.sku)).size} products`,'bo')}
   ${al(X.out.length?'red':'green',X.out.length,'Products out of stock',`${X.lowStock.length} more under ${S.t.cover} weeks of cover`,'stock')}
   ${al(X.slow.length?'amber':'green',X.slow.length,`Slow movers (${Math.round(S.t.slow/30)}+ months)`,`${J(X.slowVal)} of stock tied up · ${X.dormant.length} dormant lines`,'slow')}
   ${al(X.decl.length?'amber':'green',X.decl.length,'Products in major decline',`vs last year, down ${P(S.t.decl,0)}+ and ${J(S.t.declMin*.2)}+`,'prod')}
   ${al(X.retBig.length?'purple':'green',X.retBig.length,`Large returns (30 days)`,`${J(X.retBig.reduce((a,r)=>a+N(r.amt),0))} in credits of ${J(S.t.retMin)}+`,'ret')}
  </div>
  <div class="sec"><h3>Category scorecard</h3><p class="lead">Year to date to ${fmtD(D.max)}, against the same days last year. Click a category to focus the whole dashboard on it.</p>
  ${tbl('sc',[
   {h:'Category',v:r=>r.c,f:r=>`<button type="button" class="linkish" data-cat="${esc(r.c)}">${esc(r.c)}</button><small>${esc(cmOf(r.c))}</small>`},
   {h:'Sales YTD',n:1,v:r=>r.y.rev,f:r=>J(r.y.rev)},{h:'vs LY',n:1,v:r=>r.y.yoy,f:r=>`<span class="${cl(r.y.yoy)}">${r.y.yoy==null?'New':SP(r.y.yoy)}</span>`},
   {h:'GP %',n:1,v:r=>r.y.gpp,f:r=>gppHtml(r.y.gpp,S.t.gpFloor)},{h:'GP vs LY',n:1,v:r=>r.y.gpp!=null&&r.y.lgpp!=null?r.y.gpp-r.y.lgpp:null,f:r=>{const d=r.y.gpp!=null&&r.y.lgpp!=null?r.y.gpp-r.y.lgpp:null;return`<span class="${cl(d)}">${PTS(d)}</span>`;}},
   {h:`${MONTHS[D.curM-1]} projected`,n:1,t:'Where the month finishes at the current pace, against budget',v:r=>r.bi,f:r=>r.pv==null?'–':`${J(r.pv)}<small>${r.bi==null?'no budget':`<span class="${r.bi>=1?'up':r.bi>=.9?'':'dn'}">${P(r.bi,0)} of budget</span>`}</small>`},
   {h:'Open <'+P(S.t.gp,0)+' GP',n:1,v:r=>r.below*1000+r.low,f:r=>r.below||r.low?`${r.below?`<span class="pill red">${r.below} below cost</span> `:''}${r.low?`<span class="pill amber">${r.low}</span>`:''}`:'<span class="mut">–</span>'},
   {h:'Out of stock',n:1,v:r=>r.out,f:r=>r.out?`<span class="pill red">${r.out}</span>`:'<span class="mut">–</span>'},
   {h:'Slow stock',n:1,v:r=>r.slow,f:r=>r.slow?J(r.slow):'<span class="mut">–</span>'},
   {h:'Returns',n:1,t:'Credit memos as a share of invoiced sales, year to date',v:r=>r.ret,f:r=>r.ret==null?'–':P(r.ret)}
  ],rows,{si:1,max:30})}</div>
  <div class="sec"><div class="call"><b>How to read this.</b> Sales and GP come from invoiced lines (invoices, credit memos and debit memos; the two USD accounts are excluded). Open orders are read live from Acumatica every few minutes. Sales history, stock and the lists of slipped-through invoices, returns and slow movers refresh from the cache at <b>${esc(fmtT(D.meta.refreshed_at))}</b>.</div></div>`;
}
const fmtT=t=>{const d=new Date(t);return isNaN(d)?'–':d.toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'America/Jamaica'});};

/* ===== OPEN ORDERS (before they ship) ===== */
function vOrders(){
  const u=UI.ord,cs=new Set(scopeCats());let ln=D.lines.filter(l=>cs.has(l.c));
  const sts=['all',...OPEN_ST];
  const flag=l=>!l.nocost&&!l.zero&&((u.below?l.p<l.uc:openFlag(l)||l.p<l.uc));
  const base=ln.filter(l=>qmatch(u.q,l.ord,l.cn,l.sku,l.d,l.rep,l.area));
  const stCount=s=>base.filter(l=>flag(l)&&(s==='all'||l.st===s)).length;
  const fl=base.filter(l=>flag(l)&&(u.st==='all'||l.st===u.st));
  const orders=new Map();base.filter(l=>u.st==='all'||l.st===u.st).forEach(l=>{(orders.get(l.ord)||orders.set(l.ord,[]).get(l.ord)).push(l);});
  const cards=[...orders.entries()].map(([o,ls])=>{const f=ls.filter(flag),h=ls[0];return{o,ls,f,h,loss:f.reduce((a,l)=>a+Math.min(0,l.gp),0),short:f.reduce((a,l)=>a+Math.max(0,l.q*l.p*S.t.gp-l.gp),0),val:ls.reduce((a,l)=>a+l.val,0),
    worst:Math.min(...f.map(l=>l.gpp??1)),below:f.some(l=>l.p<l.uc)};}).filter(c=>c.f.length).sort((a,b)=>(b.below-a.below)||(a.worst-b.worst));
  const zero=ln.filter(l=>l.zero&&(u.st==='all'||l.st===u.st));
  const belowN=fl.filter(l=>l.p<l.uc),loss=-belowN.reduce((a,l)=>a+l.gp,0),short=fl.reduce((a,l)=>a+Math.max(0,l.q*l.p*S.t.gp-l.gp),0);
  const nocost=ln.filter(l=>l.nocost&&!l.zero).length;
  return`<h2>Open orders that are low in GP or below cost</h2><p class="lead">These are still open, so the price can be fixed before the goods ship. Cost is the item cost on the order line. Showing ${esc(scopeName())}.</p>
  <div class="ctl">${gpSel()}${search('ord_q',u.q,'Search order, customer, product or rep')}
   <label><input type="checkbox" data-chk="ui.ord.below" ${u.below?'checked':''}> Below cost only</label></div>
  <div class="chips" style="margin-bottom:12px">${sts.map(s=>chip('ui.ord.st',s,s==='all'?'All statuses':s,stCount(s),u.st)).join('')}</div>
  <div class="tiles">${tile('Orders affected',cards.length,`${fl.length} lines`)}${tile('Below cost',belowN.length,`${J(loss)} loss if shipped`,belowN.length?'dn':'')}
   ${tile('GP short of '+P(S.t.gp,0),J(short),'raise prices by this much to reach the floor')}${tile('Value of flagged lines',J(fl.reduce((a,l)=>a+l.val,0)),'at current prices')}</div>
  ${cards.length?`<div>${cards.slice(0,UI.all.ord?9999:40).map(c=>ordCard(c)).join('')}</div>${cards.length>40&&!UI.all.ord?`<button type="button" class="btn" data-all="ord">Show all ${cards.length} orders</button>`:''}
   <p class="note"><button type="button" class="btn sm" data-copyord="1">Copy list for WhatsApp</button> <button type="button" class="btn sm" data-csv="ord">Download CSV</button></p>`:`<div class="empty">No open order lines are under ${P(S.t.gp,0)} GP${u.q?' for this search':''}. Nice.</div>`}
  ${zero.length||nocost?`<div class="sec"><div class="call warn"><b>Check these too.</b> ${zero.length?`${zero.length} open lines have a zero price (free goods, or a price that was never keyed). `:''}${nocost?`${nocost} open lines have no cost on file, so their margin can't be judged. `:''}${zero.length?`<button type="button" class="btn sm" data-set="ui.ord.zero" data-val="${!u.zero}">${u.zero?'Hide':'Show'} zero-price lines</button>`:''}</div>
   ${u.zero?tbl('ordzero',[{h:'Order',v:r=>r.ord,f:r=>esc(r.ord)},{h:'Customer',v:r=>r.cn,f:r=>esc(tc(r.cn))},{h:'Product',v:r=>r.d,f:r=>`${esc(r.d)}<small>${esc(r.sku)}</small>`},{h:'Open qty',n:1,v:r=>r.q,f:r=>q1(r.q)},{h:'Cost / unit',n:1,v:r=>r.uc,f:r=>Jf(r.uc)},{h:'Cost value',n:1,v:r=>r.q*r.uc,f:r=>J(r.q*r.uc)},{h:'Status',v:r=>r.st,f:r=>esc(r.st)},{h:'Rep',v:r=>r.rep,f:r=>esc(r.rep)}],zero,{si:5}):''}</div>`:''}`;
}
function ordCard(c){
  const h=c.h,open=UI.ord.exp[c.o],age=h.dt?daysBetween(String(h.dt).slice(0,10),D.max):null;
  const stc=h.st==='Back Order'?'amber':h.st==='Open'?'blue':h.st==='Shipping'?'green':'grey';
  return`<div class="ord ${c.below?'red':''}"><button type="button" class="oh" data-exp="${esc(c.o)}" aria-expanded="${!!open}">
   <div><span class="t">${esc(c.o)}</span> <span class="pill ${stc}">${esc(h.st)}</span> ${segPill(h.seg)}<small>${esc(tc(h.cn))} · ${esc(h.rep)} · ${esc(h.area)}${age!=null?` · ${age}d old`:''}</small></div>
   <div class="mut" style="font-size:12.5px">${c.f.length} of ${c.ls.length} lines flagged<small>${J(c.val)} order value</small></div>
   <div style="text-align:right"><b class="${c.below?'dn':''}">${P(c.worst)}</b><small>worst line</small></div>
   <div style="text-align:right"><b class="${c.loss<0?'dn':''}">${c.loss<0?J(c.loss):J(-c.short)}</b><small>${c.loss<0?'loss':'GP short'}</small></div></button>
   ${open?`<div class="ob"><div class="tbl" style="box-shadow:none;border:1px solid var(--line2)"><table><thead><tr><th>Product</th><th class="n">Open qty</th><th class="n">Price</th><th class="n">Cost</th><th class="n">GP %</th><th class="n">GP</th><th class="n">Price for ${P(S.t.gp,0)}</th><th class="n">On hand</th></tr></thead><tbody>
   ${c.ls.slice().sort((a,b)=>(a.gpp??9)-(b.gpp??9)).map(l=>{const f=!l.nocost&&!l.zero&&(openFlag(l)||l.p<l.uc),need=l.uc/(1-S.t.gp);return`<tr style="${f?'background:#FFF8F1':''}"><td>${esc(l.d)}<small>${esc(l.sku)} · ${esc(l.c)}</small></td><td class="n">${q1(l.q)}</td><td class="n">${Jf(l.p)}</td><td class="n">${Jf(l.uc)}</td><td class="n">${l.gpp==null?'–':`<b class="${f?'dn':''}">${P(l.gpp)}</b>`}</td><td class="n ${l.gp<0?'dn':''}">${J(l.gp)}</td><td class="n">${f?Jf(need):'–'}</td><td class="n ${l.oh<l.q?'dn':''}">${q1(l.oh)}</td></tr>`;}).join('')}</tbody></table></div></div>`:''}</div>`;
}

/* ===== SLIPPED THROUGH ===== */
function vSlip(){
  const u=UI.slip,cs=new Set(scopeCats());
  let rows=D.slip.filter(r=>cs.has(r.c)&&daysBetween(String(r.dt).slice(0,10),D.max)<u.days);
  rows=rows.filter(r=>N(r.gp)<0||(!u.below&&N(r.rev)>0&&N(r.gp)/N(r.rev)<S.t.gp)).filter(r=>qmatch(u.q,r.ref,r.cn,r.sku,r.d,r.rep,r.area)).map(r=>{
    const s=D.skuBy.get(r.sku),usual=s?div(N(s.ytd_rev),N(s.ytd_qty)):null,pd=usual?N(r.price)/usual-1:null,cd=s&&N(s.avg_cost)?N(r.cost)/N(s.avg_cost)-1:null;
    let why='Thin margin at the usual price';if(pd!=null&&pd<-.08)why=`Priced ${P(-pd,0)} below this product's usual price`;else if(cd!=null&&cd>.1)why=`Cost ${P(cd,0)} above current stock cost`;
    return{...r,gpp:N(r.rev)?N(r.gp)/N(r.rev):null,pd,why,margin:N(r.gp)};});
  const neg=rows.filter(r=>r.margin<0),loss=-neg.reduce((a,r)=>a+r.margin,0),short=rows.reduce((a,r)=>a+Math.max(0,N(r.rev)*S.t.gp-r.margin),0);
  const agg=(k,f)=>{const m=new Map();rows.forEach(r=>{const x=f(r),o=m.get(x)||m.set(x,{k:x,n:0,rev:0,gp:0,neg:0,loss:0,inv:new Set()}).get(x);o.n++;o.rev+=N(r.rev);o.gp+=r.margin;o.inv.add(r.ref);if(r.margin<0){o.neg++;o.loss-=r.margin;}});return[...m.values()];};
  const grp=(id,label,list)=>tbl(id,[{h:label,v:r=>r.k,f:r=>esc(r.k)},{h:'Lines',n:1,v:r=>r.n,f:r=>r.n},{h:'Invoices',n:1,v:r=>r.inv.size,f:r=>r.inv.size},{h:'Sales',n:1,v:r=>r.rev,f:r=>J(r.rev)},{h:'GP %',n:1,v:r=>div(r.gp,r.rev),f:r=>gppHtml(div(r.gp,r.rev))},{h:'Below-cost lines',n:1,v:r=>r.neg,f:r=>r.neg?`<span class="pill red">${r.neg}</span>`:'–'},{h:'Lost',n:1,v:r=>r.loss,f:r=>r.loss?`<span class="dn">${J(r.loss)}</span>`:'–'}],list,{si:6});
  const views=[['lines','Invoice lines'],['sku','By product'],['rep','By rep'],['cust','By customer'],['area','By area']];
  const body=u.view==='lines'?tbl('slipL',[
    {h:'Date',v:r=>r.dt,f:r=>fmtD(String(r.dt).slice(0,10))},{h:'Invoice',v:r=>r.ref,f:r=>esc(r.ref)},{h:'Customer',v:r=>r.cn,f:r=>`${esc(tc(r.cn))} ${segPill(r.seg)}<small>${esc(r.area)}</small>`},
    {h:'Product',v:r=>r.d,f:r=>`${esc(r.d)}<small>${esc(r.sku)} · ${esc(r.c)}</small>`},{h:'Qty',n:1,v:r=>N(r.qty),f:r=>q1(r.qty)},{h:'Price',n:1,v:r=>N(r.price),f:r=>Jf(r.price)},{h:'Cost',n:1,v:r=>N(r.cost),f:r=>Jf(r.cost)},
    {h:'GP %',n:1,v:r=>r.gpp,f:r=>gppHtml(r.gpp)},{h:'GP',n:1,v:r=>r.margin,f:r=>`<span class="${r.margin<0?'dn':''}">${J(r.margin)}</span>`},{h:'Rep',v:r=>r.rep,f:r=>esc(r.rep)},{h:'Likely cause',v:r=>r.why,f:r=>`<span class="mut">${esc(r.why)}</span>`}],rows,{si:8,sd:1,max:25})
   :u.view==='sku'?grp('slipS','Product',agg('sku',r=>`${r.d} (${r.sku})`)):u.view==='rep'?grp('slipR','Rep',agg('rep',r=>r.rep)):u.view==='cust'?grp('slipC','Customer',agg('cust',r=>tc(r.cn))):grp('slipA','Area',agg('area',r=>r.area));
  return`<h2>Slipped through: already invoiced under the floor</h2><p class="lead">Lines invoiced at under ${P(S.t.gp,0)} GP or below cost, so the team can look back, find what happened and stop it repeating. ${esc(scopeName())}.</p>
  <div class="ctl">${sel('ui.slip.days',[[7,'Last 7 days'],[14,'Last 14 days'],[30,'Last 30 days'],[60,'Last 60 days']],u.days,'Period',true)}${gpSel()}${search('slip_q',u.q,'Search invoice, customer, product or rep')}<label><input type="checkbox" data-chk="ui.slip.below" ${u.below?'checked':''}> Below cost only</label></div>
  <div class="tiles">${tile('Lines',rows.length.toLocaleString(),`${new Set(rows.map(r=>r.ref)).size} invoices`)}${tile('Below cost',neg.length,`${J(loss)} lost`,neg.length?'dn':'')}${tile('GP short of '+P(S.t.gp,0),J(short),'what the floor would have earned')}
   ${tile('Most lines',rows.length?esc(agg('rep',r=>r.rep).sort((a,b)=>b.n-a.n)[0].k):'–','rep with most flagged lines')}</div>
  <div class="chips" style="margin-bottom:10px">${views.map(([v,l])=>chip('ui.slip.view',v,l,null,u.view)).join('')}</div>${body}
  <p class="note">"Likely cause" compares the invoice price with the product's usual price this year and the cost with current stock cost. It is a pointer for the investigation, not a verdict. Only invoices from the last 60 days are held. <button type="button" class="btn sm" data-csv="slip">Download CSV</button></p>`;
}

/* ===== DECLINES (customers, areas, reps) ===== */
function vDecl(){
  const u=UI.decl,per=periodYms(u.per),cats=scopeCats();
  const cell=(dim,c,k)=>{const a=dimSum(dim,c,k,per.cur),b=dimSum(dim,c,k,per.prev);return{a:a.rev,b:b.rev,d:a.rev-b.rev,pc:b.rev>=50000?a.rev/b.rev-1:null,gpa:a.gp,gpb:b.gp};};
  const keysOf=(dim)=>{const m=new Map();D.dim.filter(r=>r.dim===dim&&D.catSet.has(r.c)).forEach(r=>m.set(r.k,(m.get(r.k)||0)+(per.cur.includes(r.ym)?N(r.rev):0)));return[...m.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);};
  const grid=(dim,label,maxCols)=>{const ks=keysOf(dim).slice(0,maxCols);if(!ks.length||!cats.length)return'<div class="empty">No data.</div>';
    return`<div class="tbl" style="padding:8px"><table class="heat"><thead><tr><th class="rl">${label}</th>${ks.map(k=>`<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${cats.map(c=>`<tr><td class="rl">${esc(c)}</td>${ks.map(k=>{const x=cell(dim,c,k);return`<td style="${heatColor(x.pc)}" title="${esc(`${c} · ${k}: ${J(x.b)} → ${J(x.a)} (${SJ(x.d)})`)}"><b>${x.pc==null?(x.a>0?'new':'–'):SP(x.pc)}</b><br><small>${x.a||x.b?SJ(x.d):''}</small></td>`;}).join('')}</tr>`).join('')}</tbody></table></div>`;};
  const spots=[];for(const dim of['area','rep'])for(const c of cats)for(const k of keysOf(dim)){const x=cell(dim,c,k);if(x.b>=200000)spots.push({dim,c,k,...x});}
  const hot=spots.filter(s=>u.show==='up'?s.d>0:s.d<0).sort((a,b)=>u.show==='up'?b.d-a.d:a.d-b.d).slice(0,10);
  // customers
  const bk=u.bucket,fields={ytd:['ytd','lytd'],d90:['d90','ly90'],d30:['d30','ly30']}[bk];
  let rows=D.cust.filter(r=>cats.includes(r.c)).map(r=>({...r,a:N(r[fields[0]]),b:N(r[fields[1]])}));
  if(u.seg==='kc')rows=rows.filter(r=>r.seg==='Key'||r.seg==='Chain');else if(u.seg!=='all')rows=rows.filter(r=>r.seg===u.seg);
  if(u.area!=='All')rows=rows.filter(r=>r.area===u.area);if(u.rep!=='All')rows=rows.filter(r=>r.rep===u.rep);
  rows=rows.filter(r=>qmatch(u.q,r.cn,r.cid,r.c,r.rep,r.area));
  if(u.group==='c'){const m=new Map();rows.forEach(r=>{const o=m.get(r.cid)||m.set(r.cid,{...r,c:'All in scope',a:0,b:0,gp_ytd:0,gp_lytd:0,ytd:0,lytd:0,last:null}).get(r.cid);o.a+=r.a;o.b+=r.b;o.ytd+=N(r.ytd);o.lytd+=N(r.lytd);o.gp_ytd+=N(r.gp_ytd);o.gp_lytd+=N(r.gp_lytd);if(!o.last||String(r.last_sale)>o.last)o.last=String(r.last_sale);});rows=[...m.values()].map(o=>({...o,last_sale:o.last}));}
  rows=rows.map(r=>({...r,d:r.a-r.b,pc:r.b>0?r.a/r.b-1:null,gpa:div(N(r.gp_ytd),N(r.ytd)),gpb:div(N(r.gp_lytd),N(r.lytd)),stopped:r.a<=0&&r.b>0,days:r.last_sale?daysBetween(String(r.last_sale).slice(0,10),D.max):null}));
  const list=rows.filter(r=>u.status==='stopped'?r.stopped:u.show==='up'?r.d>0:u.show==='both'?r.d!==0:r.d<0);
  const areas=['All',...new Set(D.cust.map(r=>r.area).filter(Boolean))].sort(),reps=['All',...new Set(D.cust.map(r=>r.rep).filter(Boolean))].sort();
  const dsum=list.reduce((a,r)=>a+r.d,0);
  return`<h2>Where we're down (and growing)</h2><p class="lead">Areas and reps use finished months so every comparison is like for like: <b>${esc(per.label)}</b>. The customer list below is day-aligned to today. ${esc(scopeName())}.</p>
  <div class="ctl">${sel('ui.decl.per',Object.entries(PERS),u.per,'Compare')}${sel('ui.decl.show',[['down','Declines'],['up','Growth'],['both','Both']],u.show,'Show')}</div>
  <div class="cols2"><div class="card"><h3>Biggest ${u.show==='up'?'gains':'drops'}: category × area or rep</h3>${hot.length?`<div class="bars">${hot.map(s=>`<div class="br" style="grid-template-columns:minmax(0,210px) minmax(0,1fr) 120px"><span class="nm" title="${esc(s.c+' · '+s.k)}"><b>${esc(s.c)}</b> · ${esc(s.k)} <span class="mut">(${s.dim})</span></span><span class="tr"><i style="width:${Math.min(100,Math.abs(s.pc??0)*250)}%;background:${s.d<0?'#D63B3B':'#1A8F4C'}"></i></span><span class="v ${cl(s.d)}">${SJ(s.d)} · ${s.pc==null?'new':SP(s.pc)}</span></div>`).join('')}</div>`:'<div class="empty">No standout moves in this period.</div>'}</div>
   <div class="card"><h3>By customer segment</h3>${grid('seg','Category',6)}</div></div>
  <div class="sec"><h3>Category × area</h3>${grid('area','Category',10)}<p class="note">Each cell is the change in sales against the same months last year, with the J$ change underneath. Red is down, green is up. Hover for the before and after.</p></div>
  <div class="sec"><h3>Category × rep</h3>${grid('rep','Category',14)}</div>
  <div class="sec"><h3>Customers: ${u.seg==='kc'?'Key and Chain stores':'accounts'}</h3>
  <div class="ctl">${sel('ui.decl.seg',[['kc','Key + Chain'],['Key','Key only'],['Chain','Chain only'],['all','All customers (J$100K+)']],u.seg,'Who')}${sel('ui.decl.bucket',[['ytd','Year to date'],['d90','Last 90 days'],['d30','Last 30 days']],u.bucket,'Window')}${sel('ui.decl.area',areas.map(a=>[a,a==='All'?'All areas':a]),u.area,'Area')}${sel('ui.decl.rep',reps.map(a=>[a,a==='All'?'All reps':a]),u.rep,'Rep')}${sel('ui.decl.group',[['cc','Customer × category'],['c','Customer (all in scope)']],u.group,'Rows')}${search('decl_q',u.q,'Search customer')}
   <label><input type="checkbox" data-chk-val="ui.decl.status" ${u.status==='stopped'?'checked':''}> Stopped buying</label></div>
  <div class="tiles">${tile('Customers shown',list.length,`${rows.length} in this filter`)}${tile('Net change',SJ(dsum),`${esc({ytd:'year to date',d90:'last 90 days',d30:'last 30 days'}[bk])} vs last year`,cl(dsum))}${tile('Stopped buying',rows.filter(r=>r.stopped).length,'bought last year, nothing this period')}</div>
  ${tbl('decC',[{h:'Customer',v:r=>r.cn,f:r=>`${esc(tc(r.cn))} ${segPill(r.seg)}<small>${esc(r.cid)} · ${esc(r.area)}</small>`},{h:'Category',v:r=>r.c,f:r=>esc(r.c)},{h:'Rep',v:r=>r.rep,f:r=>esc(r.rep)},
   {h:'This year',n:1,v:r=>r.a,f:r=>J(r.a)},{h:'Last year',n:1,v:r=>r.b,f:r=>J(r.b)},{h:'Change',n:1,v:r=>r.d,f:r=>`<b class="${cl(r.d)}">${SJ(r.d)}</b>`},{h:'%',n:1,v:r=>r.pc,f:r=>r.stopped?'<span class="pill red">Stopped</span>':r.pc==null?'<span class="pill green">New</span>':`<span class="${cl(r.pc)}">${SP(r.pc)}</span>`},
   {h:'GP %',n:1,t:'Year to date, against last year',v:r=>r.gpa,f:r=>`${gppHtml(r.gpa,S.t.gpFloor)}<small>${r.gpb==null?'':'LY '+P(r.gpb)}</small>`},{h:'Last bought',n:1,v:r=>r.days,f:r=>r.days==null?'–':`${fmtD(String(r.last_sale).slice(0,10))}<small>${r.days}d ago</small>`}],list,{si:5,sd:u.show==='up'?-1:1,max:25})}</div>`;
}
