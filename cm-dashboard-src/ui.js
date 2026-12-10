/* ===== generic bits ===== */
function tbl(id,cols,rows,o={}){
  const st=UI.sort[id]||(UI.sort[id]={i:o.si??0,d:o.sd??-1});
  const c=cols[st.i]||cols[0];
  const sorted=rows.slice().sort((a,b)=>{const va=c.v?c.v(a):0,vb=c.v?c.v(b):0;if(va===vb)return 0;
    if(typeof va==='string'||typeof vb==='string')return String(va??'').localeCompare(String(vb??''))*st.d;
    return((va??-Infinity)-(vb??-Infinity))*st.d||0;});
  const max=o.max??15,all=UI.all[id],shown=all?sorted:sorted.slice(0,max);
  if(!rows.length)return`<div class="empty">${o.empty||'Nothing to show for this scope.'}</div>`;
  return`<div class="tbl"><table><thead><tr>${cols.map((k,i)=>`<th class="${k.n?'n':''}${k.c?' ctr':''}" ${k.t?`title="${esc(k.t)}"`:''}><button type="button" data-sort="${id}|${i}">${esc(k.h)}${st.i===i?`<span class="ar">${st.d<0?'↓':'↑'}</span>`:''}</button></th>`).join('')}</tr></thead>
  <tbody>${shown.map(r=>`<tr ${o.row?o.row(r):''}>${cols.map(k=>`<td class="${k.n?'n':''}${k.c?' ctr':''}">${k.f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table>
  ${rows.length>max?`<div class="tfoot"><button type="button" class="btn sm" data-all="${id}">${all?'Show fewer':`Show all ${rows.length.toLocaleString()}`}</button><span>Showing ${shown.length.toLocaleString()} of ${rows.length.toLocaleString()}</span></div>`:''}</div>`;
}
const chip=(path,val,label,cnt,cur)=>`<button type="button" class="chip" data-set="${path}" data-val="${esc(val)}" aria-pressed="${cur===val}">${esc(label)}${cnt!=null?` <b>${cnt}</b>`:''}</button>`;
const sel=(path,opts,cur,label,num)=>`<label>${label?esc(label):''}<select data-sel="${path}" ${num?'data-num="1"':''}>${opts.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(cur)?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
const search=(id,val,ph)=>`<input type="search" id="${id}" data-in="${id}" value="${esc(val)}" placeholder="${esc(ph)}" aria-label="${esc(ph)}">`;
const tile=(k,v,s,cls)=>`<div class="tile"><div class="k">${esc(k)}</div><div class="v ${cls||''}">${v}</div>${s?`<div class="s">${s}</div>`:''}</div>`;
let CUR_INFO=null;
const info=(id,text,more)=>{CUR_INFO={id,text};return UI.info[id]?`<div class="infobox"><b>${text}</b>${more?' '+more:''}</div>`:'';};
const segi=(path,opts,cur)=>`<div class="seg mini">${opts.map(([v,l,n])=>`<button type="button" data-set="${path}" data-val="${esc(v)}" aria-selected="${String(cur)===String(v)}">${esc(l)}${n!=null?` <span>${n}</span>`:''}</button>`).join('')}</div>`;
const ftf=(color,ic,label,n,x,path,val,cur)=>`<button type="button" class="ft" style="--ftc:${color}" ${path?`data-set="${path}" data-val="${esc(val)}" aria-pressed="${String(cur)===String(val)}"`:'tabindex="-1" data-static="1"'}><span class="ic">${ico(ic)}</span><span class="l">${label}</span><span class="n">${n}</span><span class="x">${x}</span></button>`;
const gpPills=[[.05,'5%'],[.10,'10%'],[.15,'15%'],[.20,'20%'],[.25,'25%']];
const gpSel=()=>sel('s.t.gp',gpPills,S.t.gp,'Low GP means under',true);
const gppHtml=(g,floor)=>g==null?'–':`<span class="${g<0?'dn':g<(floor??S.t.gp)?'dn':''}"><b>${P(g)}</b></span>`;
const segPill=s=>s==='Key'?'<span class="pill purple">Key</span>':s==='Chain'?'<span class="pill blue">Chain</span>':'';
/* ---------- forgiving search ----------
   Spaces, dots, dashes, "&" and capitals do not matter ("D&Y", "d y", "D. Y" and "dy" all find "D & Y SUPERMARKET WHOLESALE"),
   missing spaces still match ("supermarketwholesale"), letters typed in order still match ("dny" finds "D & Y"), and one slipped
   letter in a longer word is forgiven ("wholsale"). fzScore returns 0 for no match, higher for a closer match. */
const FZSTOP=new Set(['and','the','of']),FZC=new Map();
function fzNorm(x){x=String(x==null?'':x);let r=FZC.get(x);if(r)return r;
  const t=x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim(),w=t?t.split(' '):[],c=w.join('');
  const starts=[];let i=0;w.forEach(a=>{starts.push(i);i+=a.length;});
  r={t,w,c,starts};if(FZC.size>60000)FZC.clear();FZC.set(x,r);return r;}
function fzLev1(a,b){ // true when a and b are within one edit
  if(a===b)return true;const la=a.length,lb=b.length;if(Math.abs(la-lb)>1)return false;let i=0;while(i<la&&i<lb&&a[i]===b[i])i++;
  if(la===lb)return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
  return la>lb?a.slice(i+1)===b.slice(i):b.slice(i+1)===a.slice(i);}
function fzScore(q,...f){
  const nq=fzNorm(q);if(!nq.t)return 1;
  const F=f.map(fzNorm).filter(x=>x.c),all=nq.w,keep=all.filter(w=>!FZSTOP.has(w)),tok=keep.length?keep:all,qc=tok.join('');
  if(!F.length||!qc)return 0;
  /* Just initials ("d y", "d&y"): they must be consecutive words, in order, so "D & Y Supermarket" and "Dairy Yard" match
     but "Wellday" and "Domino ... Yellow" do not. */
  if(tok.every(w=>w.length<3)){const ok=F.some(x=>{const ws=x.w.filter(w=>!FZSTOP.has(w));for(let i=0;i+tok.length<=ws.length;i++)if(tok.every((w,k)=>ws[i+k].startsWith(w)))return true;return false;}),
      exact=F.some(x=>{const ws=x.w.filter(w=>!FZSTOP.has(w));for(let i=0;i+tok.length<=ws.length;i++)if(tok.every((w,k)=>ws[i+k]===w))return true;return false;});
    return exact?110:ok?(F.some(x=>x.w[0]&&x.w[0].startsWith(tok[0]))?100:90):0;}
  /* One or two letters ("d", "y") only count as the START of a word, so "d y" finds "D & Y Supermarket" but not "Wellday".
     Longer words match anywhere inside a word. Short bits must all sit in the same field (name, rep, product...). */
  const hit=(w,x)=>w.length<3?x.w.some(y=>y.startsWith(w)):x.c.includes(w);
  const near=(w,x)=>hit(w,x)||(w.length>=4&&x.w.some(y=>fzLev1(w,y)||(y.length>w.length&&fzLev1(w,y.slice(0,w.length)))));
  const inOne=(ws,h)=>F.some(x=>ws.every(w=>h(w,x))),long=ws=>ws.every(w=>w.length>=3),inAny=(ws,h)=>long(ws)&&ws.every(w=>F.some(x=>h(w,x)));
  if(inOne(all,hit)||inAny(all,hit))return F.some(x=>x.c.startsWith(all[0]))?100:90;
  if(inOne(tok,hit)||inAny(tok,hit))return F.some(x=>x.c.startsWith(tok[0]))?95:85;
  // the query with its spaces taken out, found inside a name ("supermarketwholesale", "dysuper")
  if(qc.length>=4&&F.some(x=>x.c.includes(qc)))return 80;
  // one slipped letter in a word of 4+ letters ("wholsale", "hotl")
  if(inOne(tok,near)||inAny(tok,near))return 60;
  // one word typed as initials in order ("dny" for "D & Y"), starting at the start of a word and close together
  if(nq.w.length===1&&qc.length>=3){const lim=qc.length*2+2;
    for(const x of F)for(const s of x.starts){let i=s,ok=true;for(const ch of qc){const k=x.c.indexOf(ch,i);if(k<0){ok=false;break;}i=k+1;}if(ok&&i-s<=lim)return s===0?50:40;}}
  return 0;}
const qmatch=(q,...f)=>fzScore(q,...f)>0;
const fzInitials=q=>{const w=fzNorm(q).w.filter(x=>!FZSTOP.has(x));return w.length>0&&w.every(x=>x.length<3);};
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

const fmtT=t=>{const d=new Date(t);return isNaN(d)?'–':d.toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'America/Jamaica'});};

/* ===== OPEN ORDERS ===== */
const ORD_ST=[['Back Order','Back order','amber','Waiting on stock','undo'],['Shipping','Shipping','green','On its way out','orders'],['Open','Open','blue','Not yet picked','orders'],['On Hold','On hold','grey','Held by us','stock'],['Credit Hold','Credit hold','red',"Held on the customer's credit",'undo']];
const ordStCol={'Back Order':'amber','Shipping':'green','Open':'blue','On Hold':'grey','Credit Hold':'red'};
const ordStPill=s=>`<span class="pill ${ordStCol[s]||'grey'}">${esc((ORD_ST.find(x=>x[0]===s)||[0,s])[1])}</span>`;
function ordData(){
  const u=UI.ord,cs=new Set(scopeCats()),all=D.lines.filter(l=>cs.has(l.c)&&qmatch(u.q,l.ord,l.cn,l.sku,l.d,l.rep,l.area)),m=new Map();
  all.forEach(l=>(m.get(l.ord)||m.set(l.ord,[]).get(l.ord)).push(l));
  const orders=[...m.entries()].map(([o,ls])=>{const h=ls[0],priced=ls.filter(l=>!l.nocost&&!l.zero),below=priced.some(l=>l.p<l.uc);
    return{o,ls,h,st:h.st,val:ls.reduce((a,l)=>a+l.val,0),below,low:!below&&priced.some(openFlag),ready:ls.every(l=>l.q>0&&l.oh>=l.q),age:h.dt?daysBetween(String(h.dt).slice(0,10),D.max):null};});
  return{orders,sel:orders.filter(o=>u.st==='all'||o.st===u.st)};
}
function ordItem(nbr){
  const cs=new Set(scopeCats()),ls=D.lines.filter(l=>l.ord===nbr&&cs.has(l.c));if(!ls.length)return null;
  const h=ls[0],val=ls.reduce((a,l)=>a+l.val,0),tot=D.lines.filter(l=>l.ord===nbr).reduce((a,l)=>a+l.val,0),priced=ls.filter(l=>!l.nocost&&!l.zero),below=priced.filter(l=>l.p<l.uc),low=priced.filter(l=>l.p>=l.uc&&openFlag(l)),ready=ls.every(l=>l.q>0&&l.oh>=l.q);
  const age=h.dt?daysBetween(String(h.dt).slice(0,10),D.max):null,cats=[...new Set(ls.map(l=>l.c))],stCol={amber:COL.amber,green:COL.green,blue:COL.blue,grey:COL.grey,red:COL.red}[ordStCol[h.st]]||COL.blue;
  const todo={'Back Order':ready?'Stock is now on hand for every line. Release it so the customer is not left waiting.':'Check when stock is due. If it will be a while, tell the rep so the customer can be told.','Shipping':'This is on its way out. Nothing to do unless the customer asks about it.','Open':'Waiting to be picked. If it has been sitting for days, find out why.','On Hold':'Held on our side. Find out why, then release it or cancel it.','Credit Hold':"Held because of the customer's credit. Check with Accounts whether it can be released."}[h.st]||'Check the order and decide the next step.';
  const flag=below.length?` ${below.length} line${below.length===1?' is':'s are'} priced below cost, so speak to the rep before it ships.`:low.length?` ${low.length} line${low.length===1?' is':'s are'} under ${P(S.t.gp,0)} GP, so the price may need a look.`:'';
  return{type:'ord',id:'ord|'+nbr,mcol:stCol,noStat:1,cat:cats.length===1?cats[0]:null,t:`${esc(nbr)} · ${esc(tc(h.cn))}`,amt:J(val),w:'',
    facts:[['Customer',tc(h.cn)],['Salesperson',h.rep],['Order status',(ORD_ST.find(x=>x[0]===h.st)||[0,h.st])[1]],['Order number',nbr],['Order date',h.dt?fmtD(String(h.dt).slice(0,10))+(age!=null?(age===0?' · today':` · ${age} day${age===1?'':'s'} ago`):''):'–'],['Order value',J(val)+(tot-val>1?' (your categories)':'')],tot-val>1?['Whole order, all categories',J(tot)]:['Lines',ls.length]],
    lines:{title:'What is on this order',head:['Item','Qty','Price','On hand','GP %'],rows:ls.slice().sort((a,b)=>(a.gpp??9)-(b.gpp??9)).map(l=>[prodCell(l.d,l.sku),q1(l.q),Jf(l.p),`<span class="${l.oh<l.q?'dn':''}">${q1(l.oh)}</span>`,l.zero?'Free':l.nocost?'–':`<span class="${l.p<l.uc?'dn':openFlag(l)?'am':''}">${P(l.gpp)}</span>`])},
    ext:{href:ACU+'?ScreenId=SO301000&OrderType=SO&OrderNbr='+encodeURIComponent(nbr),label:'Open order '+nbr+' in Acumatica'},todo:todo+flag};
}
function vOrders(){
  const u=UI.ord,{orders,sel}=ordData(),sum=l=>l.reduce((a,o)=>a+o.val,0);
  const tiles=ftf(COL.navy,'orders','All open',orders.length,`${J(sum(orders))} · everything still to ship`,'ui.ord.st','all',u.st)+ORD_ST.map(([k,l,c,hint,ic])=>{const a=orders.filter(o=>o.st===k);return ftf(COL[c==='grey'?'grey':c]||COL.navy,ic,l,a.length,`${J(sum(a))} · ${hint}`,'ui.ord.st',k,u.st);}).join('');
  let body;
  if(u.view==='sku'){
    const m=new Map();sel.forEach(o=>o.ls.forEach(l=>{const r=m.get(l.sku)||m.set(l.sku,{sku:l.sku,d:l.d,c:l.c,q:0,val:0,oh:l.oh,ords:new Set()}).get(l.sku);r.q+=l.q;r.val+=l.val;r.ords.add(l.ord);}));
    body=tbl('ordS',[{h:'Product',v:r=>r.d,f:r=>esc(shortName(r.d))},{h:'Product ID',v:r=>r.sku,f:r=>esc(r.sku)},{h:'Category',v:r=>r.c,f:r=>esc(r.c)},{h:'Still to ship',c:1,v:r=>r.q,f:r=>q1(r.q)},{h:'Value',n:1,v:r=>r.val,f:r=>J(r.val),t:'Value of the order lines in your categories'},{h:'In stock',c:1,v:r=>r.oh,f:r=>`<span class="${r.oh<r.q?'dn':'up'}">${q1(r.oh)}</span>`},
     {h:'Can ship now?',c:1,v:r=>r.oh>=r.q?1:0,f:r=>r.oh>=r.q?'<span class="pill green">Yes</span>':r.oh>0?'<span class="pill amber">Part</span>':'<span class="pill red">No stock</span>'},{h:'On orders',c:1,v:r=>r.ords.size,f:r=>r.ords.size}],[...m.values()],{si:4,max:25,row:r=>`class="clk" data-prod="${esc(r.sku)}" tabindex="0"`,empty:'No products match.'});
  }else body=tbl('ordO',[
    {h:'Order',v:o=>o.o,f:o=>`<b>${esc(o.o)}</b>`},{h:'Status',v:o=>o.st,f:o=>ordStPill(o.st)},
    {h:'Customer',v:o=>o.h.cn,f:o=>`${esc(tc(o.h.cn))} ${segPill(o.h.seg)}<small>${esc(o.h.rep)}${o.h.area&&o.h.area!=='–'?' · '+esc(o.h.area):''}</small>`},
    {h:'What is on it',v:o=>o.ls.length,f:o=>`${esc(shortName(o.ls[0].d))}<small>${o.ls.length===1?'1 line':`+ ${o.ls.length-1} more line${o.ls.length===2?'':'s'}`}</small>`},
    {h:'Value',n:1,v:o=>o.val,f:o=>J(o.val),t:'Value of the order lines in your categories'},
    {h:'Waiting',c:1,v:o=>o.age??-1,f:o=>o.age==null?'–':`<span class="${o.age>=14&&o.st!=='Shipping'?'dn':''}">${o.age}d</span>`},
    {h:'Heads-up',v:o=>(o.below?3:o.low?2:o.ready&&o.st==='Back Order'?1:0),f:o=>o.below?'<span class="pill red">Below cost</span>':o.low?`<span class="pill amber">Under ${P(S.t.gp,0)} GP</span>`:o.ready&&o.st==='Back Order'?'<span class="pill green">Can ship now</span>':''}],
    sel,{si:4,max:25,row:o=>`class="clk" data-open="ord|${esc(o.o)}" tabindex="0"`,empty:'No orders match. Try another status, or clear the search.'});
  return`<h2>Open orders</h2><p class="lead">Every order still to ship for ${esc(scopeName())}. Values count only the order lines in your categories. Pick a status, or search for a customer or a product. Tap an order to see what is on it.</p>
  <div class="ftiles ostat">${tiles}</div>
  <div class="ctl">${search('ord_q',u.q,'Search customer, product, order number or rep')}${segi('ui.ord.view',[['ord','By order'],['sku','By product']],u.view)}<span class="fcount">${u.view==='sku'?'':`<b>${sel.length}</b> order${sel.length===1?'':'s'} · ${J(sum(sel))}`}</span></div>
  <div class="otbl">${body}</div>
  <p class="note">Heads-up: <b>Below cost</b> or <b>under ${P(S.t.gp,0)} GP</b> means a price needs a look before it ships. <b>Can ship now</b> means stock covers every line on a back order. <button type="button" class="btn sm" data-csv="ord">Download CSV</button></p>${extraModal()}`;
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
  return`${info('slip',`Lines already invoiced under the floor, so you can look back and stop it repeating. ${esc(scopeName())}.`,`Lines invoiced at under ${P(S.t.gp,0)} GP or below cost. "Likely cause" compares the invoice price with the product's usual price this year and the cost with current stock cost. It is a pointer, not a verdict. Only invoices from the last 60 days are held.`)}
  <div class="ftiles">${ftf(COL.red,'undo','Invoiced below cost',neg.length,`${J(loss)} lost`,'ui.slip.below','true',String(u.below))}
   ${ftf(COL.amber,'orders',`Under ${P(S.t.gp,0)} GP or below`,rows.length.toLocaleString(),`${new Set(rows.map(r=>r.ref)).size} invoices · ${J(short)} short of the floor`,'ui.slip.below','false',String(u.below))}
   ${ftf(COL.navy,'users','Rep with most lines',rows.length?esc(agg('rep',r=>r.rep).sort((a,b)=>b.n-a.n)[0].k):'–','flagged in this period')}</div>
  <div class="ctl">${search('slip_q',u.q,'Search invoice, customer, product or rep')}${sel('ui.slip.days',[[7,'Last 7 days'],[14,'Last 14 days'],[30,'Last 30 days'],[60,'Last 60 days']],u.days,'Period',true)}${gpSel()}${segi('ui.slip.view',views,u.view)}</div>${body}
  <p class="note"><button type="button" class="btn sm" data-csv="slip">Download CSV</button></p>`;
}

