/* ---------- the full picture of one store ---------- */
/* Opened from the Stores tab ('sc|cid', every category in view) and from the Today page ('st|cid|category', that category only).
   The headline numbers come from the cmd_cust table that is already loaded. What the store buys by product and by month is read
   one store at a time from cmd_cust_sku and cmd_cust_month, so the page does not get heavier. */
function stLoad(cid){
  if(STC[cid])return STC[cid];
  const o=STC[cid]={state:'loading',sku:[],mo:[]},q=encodeURIComponent(cid);
  Promise.all([rest('cmd_cust_sku','select=*&cid=eq.'+q),rest('cmd_cust_month','select=*&cid=eq.'+q)])
    .then(([a,b])=>{o.sku=a.filter(r=>r.cid===cid);o.mo=b.filter(r=>r.cid===cid);o.state='ok';})
    .catch(()=>{o.state='err';})
    .finally(()=>{if(String(UI.modal||'').split('|')[1]===cid)render();});
  return o;
}
const stTone={red:'#D63B3B',amber:'#C47A1A',green:'#1A8F4C',blue:'#3B63D4',grey:'#6B7894'};
const pcs=p=>Math.abs(Math.round(p*100))+'%';
const dAgoL=d=>{if(!d)return'–';const n=daysBetween(String(d).slice(0,10),D.max);return n<=0?'today':n+'d ago';};
const STR={l:0,d:1,s:2,g:3,n:4};
function stCalc(cid,cat){
  const cats=new Set(cat?[cat]:scopeCats()),rows=D.cust.filter(r=>r.cid===cid&&cats.has(r.c));
  if(!rows.length)return null;
  const f={cid,cat:cat||'',n:tc(rows[0].cn),rep:rows[0].rep||'',area:rows[0].area||'',seg:rows[0].seg||'',ytd:0,lytd:0,gp:0,gpl:0,last:null};
  rows.forEach(r=>{f.ytd+=N(r.ytd);f.lytd+=N(r.lytd);f.gp+=N(r.gp_ytd);f.gpl+=N(r.gp_lytd);if(r.last_sale&&(!f.last||r.last_sale>f.last))f.last=r.last_sale;});
  const X=stLoad(cid),ok=X.state==='ok',dom=+D.max.slice(8,10);
  const sk=ok?X.sku.filter(r=>cats.has(r.c)):[],mo=ok?X.mo.filter(r=>cats.has(r.c)):[];
  const ma=sk.reduce((t,r)=>t+N(r.mtd),0),mb=sk.reduce((t,r)=>t+N(r.ly_mtd),0);
  const yp=f.lytd>0?f.ytd/f.lytd-1:null,mp=ok&&mb>0&&dom>=8?ma/mb-1:null,gap=f.ytd-f.lytd;
  /* the alert: is this store getting worse, steady or better? */
  let tone,head,msg;
  const mTxt=mp==null?'':` and ${mp<0?'down':'up'} ${pcs(mp)} so far this month`;
  if(f.lytd<=0&&f.ytd>0){tone='blue';head='New this year';msg=`First bought this year. ${J(f.ytd)} so far.`;}
  else if(f.ytd<=0&&f.lytd>0){tone='red';head='Lost';msg=`No purchases this year, against ${J(f.lytd)} last year.`;}
  else if(yp==null){tone='grey';head='No history';msg='No sales to compare yet.';}
  else if(yp<=-.05){
    if(mp!=null&&mp<yp-.1){tone='red';head='Getting worse';msg=`Down ${pcs(yp)} for the year${mTxt}.`;}
    else if(mp!=null&&mp>yp+.15){tone='amber';head='Starting to recover';msg=`Down ${pcs(yp)} for the year, but ${mp<0?'down only '+pcs(mp):'up '+pcs(mp)} so far this month.`;}
    else{tone='red';head='Declining';msg=`Down ${pcs(yp)} for the year${mTxt}.`;}}
  else if(yp>=.05){tone='green';head=mp!=null&&mp<-.1?'Growing, but slowing':'Growing';msg=`Up ${pcs(yp)} for the year${mTxt}.`;}
  else{tone='grey';head='Steady';msg=`Within 5% of last year${mTxt}.`;}
  if(f.last)msg+=` Last order was ${dAgoL(f.last)}.`;
  /* products */
  const pm=new Map();
  sk.forEach(r=>{const x=pm.get(r.sku)||pm.set(r.sku,{sku:r.sku,c:r.c,a:0,b:0,gp:0,last:null}).get(r.sku);x.a+=N(r.ytd);x.b+=N(r.lytd);x.gp+=N(r.gp_ytd);if(r.last_sale&&(!x.last||r.last_sale>x.last))x.last=r.last_sale;});
  const prods=[...pm.values()].map(x=>{const s=D.skuBy.get(x.sku),[k,t]=storeStatus(x.a,x.b);return{...x,n:s?shortName(s.d):x.sku,d:x.a-x.b,pc:x.b>0?x.a/x.b-1:null,gpp:div(x.gp,x.a),sk:k,st:t};})
    .filter(x=>!(x.sk==='l'&&x.st==='No sales')&&Math.abs(x.d)>=1000);
  const cnt={all:prods.length,l:0,d:0,s:0,g:0,n:0};prods.forEach(x=>cnt[x.sk]++);
  const drops=prods.filter(x=>x.d<0).sort((a,b)=>a.d-b.d),fall=drops.reduce((t,x)=>t+x.d,0),top=drops.slice(0,2);
  let sum='';
  if(ok&&prods.length){
    const bits=[cnt.l?`${cnt.l} stopped`:'',cnt.d?`${cnt.d} declining`:'',cnt.g?`${cnt.g} growing`:'',cnt.n?`${cnt.n} new`:''].filter(Boolean);
    sum=bits.join(', ')+'.';
    if(top.length&&fall<0)sum+=` ${top.map(x=>esc(x.n)).join(' and ')} ${top.length>1?'make':'makes'} up ${Math.round(top.reduce((t,x)=>t+x.d,0)/fall*100)}% of the fall.`;
  }
  /* months */
  const Y=D.curY,m0=D.curM,T=[],L=[];
  for(let m=1;m<=12;m++){
    const ty=mo.filter(r=>r.ym===Y*100+m).reduce((t,r)=>t+N(r.a),0),ly=mo.filter(r=>r.ym===(Y-1)*100+m).reduce((t,r)=>t+N(r.a),0);
    T.push(m<m0?ty:m===m0?ma:null);L.push(m===m0?mb:ly);
  }
  const tag=m=>T[m]!=null&&L[m]>0?(T[m]/L[m]<.7?'r':T[m]/L[m]>1.15?'g':'b'):'b';
  let fell=-1; // the first month of a run of weak months that is still going on
  if(ok){const end=(dom>=8?m0:m0-1)-1;let i=end;while(i>=0&&tag(i)==='r')i--;if(end-(i+1)>=1)fell=i+1;}
  /* what to do */
  const first=(f.rep||'The rep').split(' ')[0],names=top.map(x=>esc(x.n)).join(' and ');
  let todo;
  if(tone==='red'&&f.ytd<=0)todo=`${first} should call or visit this week. This store has stopped buying. Find out whether they moved to another supplier or closed.`;
  else if(tone==='red')todo=`Ask ${first} to visit this week.${names?` The biggest drops are ${names}.`:''} Find out whether they moved to another supplier, or stopped selling these.`;
  else if(tone==='amber')todo=`Sales are coming back. Ask ${first} to keep the momentum going${names?` and win back ${names}`:''}.`;
  else if(tone==='green')todo=`Find out what is working here and see whether ${first} can add more products.`;
  else if(tone==='blue')todo=`A new store. Ask ${first} to make sure they come back for a second order.`;
  else todo=`Nothing urgent. Ask ${first} what else this store could be buying.`;
  return{f,cats,ok,state:X.state,tone,head,msg,yp,mp,gap,ma,mb,dom,prods,cnt,sum,T,L,tag,fell,todo,top,m0,Y};
}
const stText=(cid,cat)=>{const c=stCalc(cid,cat);if(!c)return'';const f=c.f,L=[];
  L.push(`${f.n} (${[f.seg,f.area].filter(Boolean).join(', ')}): ${c.head}`);
  L.push(`${J(f.ytd)} this year against ${J(f.lytd)} last year${c.yp==null?'':` (${SP(c.yp)})`}.`);
  if(c.mp!=null)L.push(`This month so far: ${J(c.ma)} against ${J(c.mb)} in the same days last year (${SP(c.mp)}).`);
  const bad=c.prods.filter(x=>x.d<0).sort((a,b)=>a.d-b.d).slice(0,4);
  if(bad.length)L.push('Biggest drops: '+bad.map(x=>`${x.n} (${SJ(x.d)}${x.sk==='l'?', stopped':''})`).join('; ')+'.');
  if(f.last)L.push(`Last order ${dAgoL(f.last)}.`);
  L.push(c.todo.replace(/<[^>]*>/g,''));return L.join('\n');};
const stBar=(l,sub,a,b,pc,tone)=>{const mx=Math.max(a,b,1);return`<div class="r"><div class="l">${l}<small>${sub}</small></div><div class="bb"><div><i style="width:${Math.max(1.5,a/mx*100)*.62}%;background:${tone}"></i><span>${J(a)}</span> this year</div><div><i style="width:${Math.max(1.5,b/mx*100)*.62}%;background:#C9D2E6"></i><span>${J(b)}</span> last year</div></div><div class="pc">${b>0?`<span class="pill ${pc<=-.05?'red':pc>=.05?'green':'grey'}">${SP(pc)}</span>`:'<span class="pill blue">New</span>'}</div></div>`;};
function stChart(c){
  const W=590,H=150,gw=W/12,bw=17,mx=Math.max(1,...c.T.map(x=>x||0),...c.L.map(x=>x||0));let g='';
  for(let i=0;i<12;i++){
    const x=i*gw+8,hl=c.L[i]/mx*H,ht=(c.T[i]||0)/mx*H,t=c.tag(i),col=t==='r'?'#D63B3B':t==='g'?'#1A8F4C':'#3B63D4',cur=i===c.m0-1;
    g+=`<g><title>${MONTHS[i]}: ${c.T[i]==null?'–':J(c.T[i])} this year, ${J(c.L[i])} last year${cur?' (same days)':''}</title><rect x="${x}" y="${H-hl}" width="${bw}" height="${Math.max(hl,0)}" rx="3" fill="#C9D2E6"/>${c.T[i]!=null?`<rect x="${x+bw+3}" y="${H-Math.max(ht,1.5)}" width="${bw}" height="${Math.max(ht,1.5)}" rx="3" fill="${col}"${cur?' opacity=".7"':''}/>`:''}<text x="${x+bw+1.5}" y="${H+15}" text-anchor="middle" font-size="10.5" fill="${cur?'#0D1B3E':'#6A7694'}" font-weight="${cur?800:500}" font-family="Inter,sans-serif">${'JFMAMJJASOND'[i]}</text></g>`;}
  let mk='';if(c.fell>=0){const x=c.fell*gw+2;mk=c.fell===0?`<text x="8" y="11" font-size="11" font-weight="700" fill="#C23030" font-family="Inter,sans-serif">Below last year all year</text>`:`<line x1="${x}" y1="14" x2="${x}" y2="${H}" stroke="#D63B3B" stroke-dasharray="3 3"/><text x="${x+5}" y="11" font-size="11" font-weight="700" fill="#C23030" font-family="Inter,sans-serif">Fell off in ${MONTHS[c.fell]}</text>`;}
  return`<svg viewBox="0 0 ${W+16} ${H+40}" width="100%" role="img" aria-label="Month by month, this year against last year"><g transform="translate(0,20)">${g}${mk.replace(/y="11"/,'y="-6"').replace(/y1="14"/,'y1="-2"')}</g></svg>`;
}
function stModal(cid,cat){
  const c=stCalc(cid,cat||'');if(!c)return'';
  const f=c.f,col=stTone[c.tone],gp=div(f.gp,f.ytd),gpl=div(f.gpl,f.lytd),down=c.gap<0,tn=hcol(f.n);
  const amt=SJ(c.gap),lab=down?'Down on last year by':'Up on last year by';
  const tiles=[['This year',J(f.ytd),`against ${J(f.lytd)} last year`,'#3B63D4'],['Change',amt,c.yp==null?'':`${c.yp<0?'down':'up'} ${pcs(c.yp)}`,down?'#D63B3B':'#1A8F4C'],['Margin',gp==null?'–':P(gp),gpl==null?'year to date':`${P(gpl)} last year`,'#7A4BC4'],['Last order',dAgoL(f.last),f.last?fmtD(String(f.last).slice(0,10)):'','#C47A1A']];
  const pace=`<div class="xpace">${stBar('Year to date','against the same period',f.ytd,f.lytd,c.yp==null?0:c.yp,col)}${c.ok?(c.mb>0||c.ma>0?stBar('This month so far','against the same days',c.ma,c.mb,c.mb>0?c.ma/c.mb-1:0,col):`<div class="r"><div class="l">This month so far</div><div style="color:var(--ink3);font-size:12.5px">No orders yet this month, and none in the same days last year.</div><div></div></div>`):`<div class="r"><div class="l">This month so far</div><div style="color:var(--ink3);font-size:12.5px">${c.state==='err'?'Could not load.':'Loading…'}</div><div></div></div>`}</div>${c.ok&&c.mp==null&&c.mb>0?'<p class="xnote">It is early in the month, so the alert uses the year to date.</p>':''}`;
  /* products */
  const DEF={k:'d',d:1},f2=UI.mpf||'all',list=c.prods.filter(x=>f2==='all'||x.sk===f2);
  const sorted=sortRows(list,'stp',DEF,(x,k)=>({n:lc(x.n),k:STR[x.sk],a:x.a,b:x.b,d:x.d,last:x.last||''})[k]),key='stp',vis=UI.all[key]?sorted:sorted.slice(0,8);
  const row=x=>`<div class="xsp"><span class="nm"><b title="${esc(x.n)}">${esc(x.n)}</b><small>${x.last?`last bought ${dAgoL(x.last)}`:esc(x.sku)}</small></span><span class="c">${xpill(x.sk,x.st)}</span><span class="n"><b>${J(x.a)}</b></span><span class="n">${J(x.b)}</span><span class="n"><b class="${x.sk==='n'?'blue':cl(x.d)}">${SJ(x.d)}</b></span></div>`;
  const prodBody=c.state==='loading'?'<p class="mtxt">Loading what this store buys…</p>':c.state==='err'?'<p class="mtxt">Could not load the product detail. Close this and try again.</p>':!c.prods.length?'<p class="mtxt">No product movement over J$1K to show.</p>':
   `${c.sum?`<p class="xsum">${c.sum}</p>`:''}${xseg('ui.mpf',[['all','All',c.cnt.all],['l','Lost',c.cnt.l],['d','Declining',c.cnt.d],['g','Growing',c.cnt.g],['n','New',c.cnt.n]],f2)}<div class="xboxi" style="margin-top:10px"><div class="xsp h"><span>${xth('stp','n','Product',DEF)}</span><span class="c">${xth('stp','k','Status',DEF)}</span><span class="n">${xth('stp','a','Actual',DEF,1)}</span><span class="n">${xth('stp','b','Last year',DEF,1)}</span><span class="n">${xth('stp','d','Change',DEF,1)}</span></div>${vis.length?vis.map(row).join(''):'<div class="xsp"><span>No products match.</span></div>'}${sorted.length>8?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${sorted.length} products`}</button></div>`:''}</div><p class="xnote">Year to date against the same period last year. Changes under J$1K are left out.</p>`;
  const chartBody=c.state==='loading'?'<p class="mtxt">Loading the monthly history…</p>':c.state==='err'?'<p class="mtxt">Could not load the monthly history.</p>':
   `<div class="xchart"><div class="xleg"><span><i style="background:#C9D2E6"></i>Last year</span><span><i style="background:#3B63D4"></i>This year</span><span><i style="background:#D63B3B"></i>30% or more below last year</span><span><i style="background:#1A8F4C"></i>15% or more above</span></div>${stChart(c)}</div><p class="xnote">${MONTHS[c.m0-1]} is the month so far, against the same days last year.</p>`;
  const id='st|'+cid+(cat?'|'+cat:''),note=NOTES()[id]||'';
  const ref=esc(cid+(cat?'|'+cat:''));
  return`<div class="mback"><div class="modal wide" role="dialog" aria-modal="true" aria-label="${esc(f.n)}" style="--ftc:${col}"><div class="mhd"><span class="ti xti" style="background:${tn}">${esc(ini(f.n))}</span><div class="mht"><div class="mtags"><span class="ty">Store</span><span class="cc" style="--cc:#51648C">${cat?esc(cat):esc(scopeName())}</span><span class="cc" style="--cc:#51648C">${esc([f.seg,f.area].filter(Boolean).join(' · '))}</span></div><h3>${esc(f.n)}</h3><div class="xrep">Rep: ${esc(f.rep||'–')}</div></div><div class="mam"><small>${lab}</small><b class="${down?'dn':'up'}">${amt}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd st"><div class="mcol"><div class="xalert ${c.tone}"><i aria-hidden="true">${c.tone==='green'||c.tone==='blue'?'↑':'!'}</i><div><b>${esc(c.head)}.</b> ${esc(c.msg)}</div></div>
    <div class="xtiles">${tiles.map(([l,v,s,cc])=>`<div style="--tc:${cc}"><small>${l}</small><b>${v}</b><em>${s||'&nbsp;'}</em></div>`).join('')}</div>
    <h5>Is it getting worse?</h5>${pace}
    <h5>What changed</h5>${prodBody}
    <h5>Month by month</h5>${chartBody}</div>
    <div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${c.todo}</p><h5>Your notes</h5><textarea class="mnote" data-note="${esc(id)}" placeholder="Add a note, for example who you spoke to and what was agreed">${esc(note)}</textarea>
     <button type="button" class="lnk big" data-sendstore="${ref}">Send to rep</button><button type="button" class="lnk big ghostl" data-copystore="${ref}">Copy as text</button><small class="mhint">Sends a short summary of this store to ${esc((f.rep||'the rep').split(' ')[0])}, ready to paste into WhatsApp.</small></div></div></div></div>`;
}
