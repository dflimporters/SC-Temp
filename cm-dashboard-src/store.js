/* ---------- the full picture of one store ---------- */
/* Opened from the Stores tab ('sc|cid', every category in view) and from the Today page ('st|cid|category', that category only).
   The headline numbers (this month, margin, year to date) come from the cmd_cust table that is already loaded. What the store buys
   by product and by month is read one store at a time from cmd_cust_sku and cmd_cust_month, so the page does not get heavier. */
function stLoad(cid){
  if(STC[cid])return STC[cid];
  const o=STC[cid]={state:'loading',sku:[],mo:[]},q=encodeURIComponent(cid);
  Promise.all([rest('cmd_cust_sku','select=*&cid=eq.'+q),rest('cmd_cust_month','select=*&cid=eq.'+q)])
    .then(([a,b])=>{o.sku=a.filter(r=>r.cid===cid&&skuOk(r.sku));o.mo=b.filter(r=>r.cid===cid);o.state='ok';})
    .catch(()=>{o.state='err';})
    .finally(()=>{if(String(UI.modal||'').split('|')[1]===cid)render();});
  return o;
}
const stTone={red:'#D63B3B',amber:'#C47A1A',green:'#1A8F4C',blue:'#3B63D4',grey:'#6B7894'};
const pcs=p=>Math.abs(Math.round(p*100))+'%';
const dAgoL=d=>{if(!d)return'–';const n=daysBetween(String(d).slice(0,10),D.max);return n<=0?'today':n+'d ago';};
const STR={l:0,d:1,s:2,g:3,n:4};
function stCalc(cid,cat){
  const cats=new Set(cat?[cat]:scopeCats()),rows=D.custAll.filter(r=>r.cid===cid&&cats.has(r.c));
  if(!rows.length)return null;
  const f={cid,cat:cat||'',n:tc(rows[0].cn),rep:rows[0].rep||'',area:rows[0].area||'',seg:rows[0].seg||'',ytd:0,lytd:0,gp:0,gpl:0,mtd:0,lmtd:0,gpm:0,gplm:0,tm:0,ty:0,htm:0,hty:0,last:null};
  rows.forEach(r=>{f.ytd+=N(r.ytd);f.lytd+=N(r.lytd);f.gp+=N(r.gp_ytd);f.gpl+=N(r.gp_lytd);f.mtd+=N(r.mtd);f.lmtd+=N(r.ly_mtd);f.gpm+=N(r.gp_mtd);f.gplm+=N(r.gp_ly_mtd);if(r.tgt_mtd!=null){f.tm+=N(r.tgt_mtd);f.htm=1;}if(r.tgt_ytd!=null){f.ty+=N(r.tgt_ytd);f.hty=1;}if(r.last_sale&&(!f.last||r.last_sale>f.last))f.last=r.last_sale;});
  const X=stLoad(cid),ok=X.state==='ok',dom=+D.max.slice(8,10);
  const sk=ok?X.sku.filter(r=>cats.has(r.c)):[],mo=ok?X.mo.filter(r=>cats.has(r.c)):[];
  const ma=f.mtd,mb=f.lmtd,mgap=ma-mb,mpc=mb>0?ma/mb-1:null,hasT=!!(f.htm&&f.tm>0),tgap=hasT?ma-f.tm:null,tpc=hasT?ma/f.tm:null,hasTY=!!(f.hty&&f.ty>0),typc=hasTY?f.ytd/f.ty:null;
  const yp=f.lytd>0?f.ytd/f.lytd-1:null,mp=mb>0&&dom>=8?mpc:null,gap=f.ytd-f.lytd;
  /* the alert: is this store getting worse, steady or better? The month only counts once there are a few days of it. */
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
  /* products, year to date */
  const pm=new Map();
  sk.forEach(r=>{const x=pm.get(r.sku)||pm.set(r.sku,{sku:r.sku,c:r.c,a:0,b:0,gp:0,qa:0,qb:0,last:null}).get(r.sku);x.a+=N(r.ytd);x.b+=N(r.lytd);x.qa+=N(r.qty_ytd);x.qb+=N(r.qty_lytd);x.gp+=N(r.gp_ytd);if(r.last_sale&&(!x.last||r.last_sale>x.last))x.last=r.last_sale;});
  const prods=[...pm.values()].map(x=>{const s=D.skuBy.get(x.sku),[k,t]=storeStatus(x.a,x.b);return{...x,n:s?shortName(s.d):x.sku,d:x.a-x.b,pc:x.b>0?x.a/x.b-1:null,gpp:div(x.gp,x.a),sk:k,st:t};})
    .filter(x=>!(x.sk==='l'&&x.st==='No sales')&&Math.abs(x.d)>=1000);
  const cnt={all:prods.length,l:0,d:0,s:0,g:0,n:0};prods.forEach(x=>cnt[x.sk]++);
  /* products that stores like this one commonly buy (a quarter or more of the category's stores, at least 5) and this store does not */
  let gaps=[];
  if(ok&&typeof PEN!=='undefined'&&PEN.state==='ok'){
    const den=new Map();D.cust.forEach(r=>{if(N(r.ytd)>0)den.set(r.c,(den.get(r.c)||0)+1);});
    const bs=new Map();PEN.rows.forEach(r=>{if(!cats.has(r.c))return;const x=bs.get(r.sku)||bs.set(r.sku,{sku:r.sku,c:r.c,b:0}).get(r.sku);x.b+=N(r.b1);});
    const mine=new Set(sk.filter(r=>N(r.ytd)>=1000).map(r=>r.sku)),was=new Set(sk.filter(r=>N(r.lytd)>=1000).map(r=>r.sku));
    gaps=[...bs.values()].filter(x=>x.b>=5&&x.b>=.25*(den.get(x.c)||1e9)&&!mine.has(x.sku)&&skuOk(x.sku)).map(x=>{const sx=D.skuBy.get(x.sku);return{...x,n:sx?shortName(sx.d):x.sku,share:Math.min(1,x.b/(den.get(x.c)||1)),was:was.has(x.sku)};}).sort((p,q)=>(q.was-p.was)||(q.b-p.b));
  }
  const top=prods.filter(x=>x.d<0).sort((a,b)=>a.d-b.d).slice(0,2);
  /* months */
  const Y=D.curY,m0=D.curM,T=[],L=[];
  for(let m=1;m<=12;m++){
    const ty=mo.filter(r=>r.ym===Y*100+m).reduce((t,r)=>t+N(r.a),0),ly=mo.filter(r=>r.ym===(Y-1)*100+m).reduce((t,r)=>t+N(r.a),0);
    T.push(m<m0?ty:m===m0?ma:null);L.push(m===m0?mb:ly);
  }
  const tag=m=>T[m]!=null&&L[m]>0?(T[m]/L[m]<.7?'r':T[m]/L[m]>1.15?'g':'b'):'b';
  let fell=-1; // the first month of a run of weak months that is still going on
  if(ok){const end=(dom>=8?m0:m0-1)-1;let i=end;while(i>=0&&tag(i)==='r')i--;if(end-(i+1)>=1)fell=i+1;}
  /* what to do (plain text: the page escapes it, the picture draws it as is) */
  const first=(f.rep&&f.rep!=='Unassigned'?f.rep:'The rep').split(' ')[0],names=top.map(x=>x.n).join(' and ');
  let todo;
  if(tone==='red'&&f.ytd<=0)todo=`${first} should call or visit this week. This store has stopped buying. Find out whether they moved to another supplier or closed.`;
  else if(tone==='red')todo=`Ask ${first} to visit this week.${names?` The biggest drops are ${names}.`:''} Find out whether they moved to another supplier, or stopped selling these.`;
  else if(tone==='amber')todo=`Sales are coming back. Ask ${first} to keep the momentum going${names?` and win back ${names}`:''}.`;
  else if(tone==='green')todo=`Find out what is working here and see whether ${first} can add more products.`;
  else if(tone==='blue')todo=`A new store. Ask ${first} to make sure they come back for a second order.`;
  else todo=`Nothing urgent. Ask ${first} what else this store could be buying.`;
  return{gaps,f,cats,ok,state:X.state,tone,head,msg,yp,mp,mpc,gap,ma,mb,mgap,hasT,tgap,tpc,hasTY,typc,dom,prods,cnt,T,L,tag,fell,todo,top,m0,Y,scope:cat?cat:scopeName()};
}
const stText=(cid,cat)=>{const c=stCalc(cid,cat);if(!c)return'';const f=c.f,L=[];
  L.push(`*${f.n}* (${[f.seg,f.area].filter(Boolean).join(', ')}): ${c.head}`);
  if(c.hasT)L.push(`This month: ${J(f.mtd)} against a target of ${J(f.tm)} so far, ${c.tgap<0?'behind by':'ahead by'} ${J(Math.abs(c.tgap))} (${Math.round(c.tpc*100)}% of target).`);
  L.push(`${c.hasT?'Same days last year':'This month'}: ${c.hasT?J(f.lmtd)+(c.mpc==null?'':` (${SP(c.mpc)} on last year)`):`${J(f.mtd)} against ${J(f.lmtd)} in the same days last year${c.mpc==null?'':` (${SP(c.mpc)})`}`}.`);
  L.push(`This year: ${J(f.ytd)} against ${J(f.lytd)} last year${c.yp==null?'':` (${SP(c.yp)})`}.`);
  const bad=c.prods.filter(x=>x.d<0).sort((a,b)=>a.d-b.d).slice(0,4);
  if(bad.length)L.push('Biggest drops: '+bad.map(x=>`${x.n} (${SJ(x.d)}${x.sk==='l'?', stopped':''})`).join('; ')+'.');
  if(f.last)L.push(`Last order ${dAgoL(f.last)}.`);
  L.push(c.todo);return L.join('\n');};
const stBar=(l,sub,a,b,pc,tone,ta='this year')=>{const mx=Math.max(a,b,1);return`<div class="r"><div class="l">${l}<small>${sub}</small></div><div class="bb"><div><i style="width:${Math.max(1.5,a/mx*100)*.62}%;background:${tone}"></i><span>${J(a)}</span> ${ta}</div><div><i style="width:${Math.max(1.5,b/mx*100)*.62}%;background:#C9D2E6"></i><span>${J(b)}</span> last year</div></div><div class="pc">${b>0?`<span class="pill ${pc<=-.05?'red':pc>=.05?'green':'grey'}">${SP(pc)}</span>`:'<span class="pill blue">New</span>'}</div></div>`;};
function stBars(c,x0,y0,W,H,txt){ // the month-by-month bars, as SVG shapes (used by the page and by the picture)
  const gw=W/12,bw=Math.min(17,gw*.36),mx=Math.max(1,...c.T.map(x=>x||0),...c.L.map(x=>x||0));let g='';
  for(let i=0;i<12;i++){
    const x=x0+i*gw+(gw-bw*2-3)/2,hl=c.L[i]/mx*H,ht=(c.T[i]||0)/mx*H,t=c.tag(i),col=t==='r'?'#D63B3B':t==='g'?'#1A8F4C':'#3B63D4',cur=i===c.m0-1;
    g+=`<g><title>${MONTHS[i]}: ${c.T[i]==null?'–':J(c.T[i])} this year, ${J(c.L[i])} last year${cur?' (same days)':''}</title><rect x="${x}" y="${y0+H-hl}" width="${bw}" height="${Math.max(hl,0)}" rx="3" fill="#C9D2E6"/>${c.T[i]!=null?`<rect x="${x+bw+3}" y="${y0+H-Math.max(ht,1.5)}" width="${bw}" height="${Math.max(ht,1.5)}" rx="3" fill="${col}"${cur?' opacity=".7"':''}/>`:''}${txt(x+bw+1.5,y0+H+15,'JFMAMJJASOND'[i],cur)}</g>`;}
  return g;
}
function stChart(c){
  const W=590,H=150,gw=W/12;
  const g=stBars(c,8,20,W,H,(x,y,t,cur)=>`<text x="${x}" y="${y}" text-anchor="middle" font-size="10.5" fill="${cur?'#0D1B3E':'#6A7694'}" font-weight="${cur?800:500}" font-family="Inter,sans-serif">${t}</text>`);
  let mk='';if(c.fell>=0){const x=c.fell*gw+8;mk=c.fell===0?`<text x="8" y="12" font-size="11" font-weight="700" fill="#C23030" font-family="Inter,sans-serif">Below last year all year</text>`:`<line x1="${x}" y1="18" x2="${x}" y2="${20+H}" stroke="#D63B3B" stroke-dasharray="3 3"/><text x="${x+5}" y="12" font-size="11" font-weight="700" fill="#C23030" font-family="Inter,sans-serif">Fell off in ${MONTHS[c.fell]}</text>`;}
  return`<svg viewBox="0 0 ${W+16} ${H+42}" width="100%" role="img" aria-label="Month by month, this year against last year">${g}${mk}</svg>`;
}
function stModal(cid,cat){
  penLoad();
  const c=stCalc(cid,cat||'');if(!c)return'';
  const f=c.f,col=stTone[c.tone],gpm=div(f.gpm,f.mtd),gplm=div(f.gplm,f.lmtd),down=c.mgap<0,tn=hcol(f.n);
  const amt=c.hasT?SJ(c.tgap):SJ(c.mgap),lab=c.hasT?`${c.tgap<0?'Behind':'Ahead of'} target this month`:`${down?'Down':'Up'} on last year this month`,hd=c.hasT?c.tgap<0:down;
  const tdn=c.hasT&&c.tgap<0,t1=c.hasT?['This month',J(f.mtd),`target ${J(f.tm)} so far`,'#3B63D4']:['This month',J(f.mtd),`vs ${J(f.lmtd)} last year`,'#3B63D4'],t2=c.hasT?['Gap to target',SJ(c.tgap),`${Math.round(c.tpc*100)}% of target so far`,tdn?'#D63B3B':'#1A8F4C']:['Change',amt,c.mpc==null?'vs last year':`${c.mpc<0?'down':'up'} ${pcs(c.mpc)} vs last year`,down?'#D63B3B':'#1A8F4C'];
  const tiles=[t1,t2,['Margin',gpm==null?'–':P(gpm),gplm==null?'this month':`vs ${P(gplm)} last year`,'#7A4BC4'],['Last order',dAgoL(f.last),f.last?fmtD(String(f.last).slice(0,10)):'','#C47A1A']];
  const pace=`<div class="xpace">${stBar('This month','same days last year',f.mtd,f.lmtd,c.mpc==null?0:c.mpc,stTone[down?'red':'green'],'this month')}${stBar('This year','against last year',f.ytd,f.lytd,c.yp==null?0:c.yp,col)}</div>${c.hasTY?`<p class="xnote">Year to date target: ${J(f.ty)}. So far ${J(f.ytd)}, which is ${Math.round(c.typc*100)}% of it.</p>`:''}`;
  /* products */
  const DEF={k:'d',d:1},f2=UI.mpf||'all',list=c.prods.filter(x=>f2==='all'||x.sk===f2);
  const sorted=sortRows(list,'stp',DEF,(x,k)=>({n:lc(x.n),k:STR[x.sk],a:x.a,b:x.b,d:x.d,q:x.qa})[k]),key='stp',vis=UI.all[key]?sorted:sorted.slice(0,8);
  const row=x=>`<div class="xsp xsc"><span class="nm"><b title="${esc(x.n)}">${esc(x.n)}</b><small>${x.last?`last bought ${dAgoL(x.last)}`:esc(x.sku)}</small></span><span class="c">${xpill(x.sk,x.st)}</span><span class="n"><b>${J(x.a)}</b></span><span class="n">${J(x.b)}</span><span class="n"><b class="${x.sk==='n'?'blue':cl(x.d)}">${SJ(x.d)}</b></span><span class="n">${x.qa||x.qb?`<b>${NF(x.qa)}</b>${x.qb>0?`<small class="${cl(x.qa-x.qb)}">${SP(x.qa/x.qb-1)}</small>`:'<small>new</small>'}`:'–'}</span></div>`;
  const prodBody=c.state==='loading'?'<p class="mtxt">Loading what this store buys…</p>':c.state==='err'?'<p class="mtxt">Could not load the product detail. Close this and try again.</p>':!c.prods.length?'<p class="mtxt">No product movement over J$1K to show.</p>':
   `${xseg('ui.mpf',[['all','All',c.cnt.all],['l','Lost',c.cnt.l],['d','Declining',c.cnt.d],['g','Growing',c.cnt.g],['n','New',c.cnt.n]],f2)}<div class="xboxi" style="margin-top:10px"><div class="xsp xsc h"><span>${xth('stp','n','Product',DEF)}</span><span class="c">${xth('stp','k','Status',DEF)}</span><span class="n">${xth('stp','a','Actual',DEF,1)}</span><span class="n">${xth('stp','b','Last year',DEF,1)}</span><span class="n">${xth('stp','d','Change',DEF,1)}</span><span class="n">${xth('stp','q','Cases',DEF,1)}</span></div>${vis.length?vis.map(row).join(''):'<div class="xsp xsc"><span>No products match.</span></div>'}${sorted.length>8?`<div class="xftr"><button type="button" class="xlink" data-all="${key}">${UI.all[key]?'Show fewer':`Show all ${sorted.length} products`}</button></div>`:''}</div><p class="xnote">Year to date against the same period last year, cases with their change. Changes under J$1K are left out.</p>`;
  const gapBody=!c.ok?'':!c.gaps.length?'':`<h5>Stores like this also buy</h5><div class="xboxi"><div class="xsp xgp h"><span>Product</span><span class="n">Stores buying it</span><span class="c">This store</span></div>${c.gaps.slice(0,6).map(x=>`<div class="xsp xgp"><span class="nm"><b title="${esc(x.n)}">${esc(x.n)}</b><small>${esc(x.sku)} · ${esc(x.c)}</small></span><span class="n"><b>${x.b}</b> <small>(${Math.round(x.share*100)}% of the category's stores)</small></span><span class="c">${xpill(x.was?'d':'s',x.was?'Stopped':'Never bought')}</span></div>`).join('')}</div><p class="xnote">Products that a quarter or more of the stores buying this category buy, and this store does not. Stopped means it bought them last year.</p>`;
  const chartBody=c.state==='loading'?'<p class="mtxt">Loading the monthly history…</p>':c.state==='err'?'<p class="mtxt">Could not load the monthly history.</p>':
   `<div class="xchart"><div class="xleg"><span><i style="background:#C9D2E6"></i>Last year</span><span><i style="background:#3B63D4"></i>This year</span><span><i style="background:#D63B3B"></i>30% or more below last year</span><span><i style="background:#1A8F4C"></i>15% or more above</span></div>${stChart(c)}</div><p class="xnote">${MONTHS[c.m0-1]} is the month so far, against the same days last year.</p>`;
  const id='st|'+cid+(cat?'|'+cat:''),note=NOTES()[id]||'',ref=esc(cid+(cat?'|'+cat:''));
  return`<div class="mback"><div class="modal wide" role="dialog" aria-modal="true" aria-label="${esc(f.n)}" style="--ftc:${col}"><div class="mhd"><span class="ti xti" style="background:${tn}">${esc(ini(f.n))}</span><div class="mht"><div class="mtags"><span class="ty">Store</span></div><h3>${esc(f.n)}</h3><div class="xrep">Rep: ${esc(f.rep||'–')} · ${esc(c.scope)} · ${esc([f.seg,f.area].filter(Boolean).join(' · '))}</div></div><div class="mam"><small>${lab}</small><b class="${hd?'dn':'up'}">${amt}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd st"><div class="mcol"><div class="xalert ${c.tone}"><i aria-hidden="true">${c.tone==='green'||c.tone==='blue'?'↑':'!'}</i><div><b>${esc(c.head)}.</b> ${esc(c.msg)}</div></div>
    <div class="xtiles">${tiles.map(([l,v,s,cc])=>`<div style="--tc:${cc}"><small>${l}</small><b>${v}</b><em>${s||'&nbsp;'}</em></div>`).join('')}</div>
    <h5>Against last year</h5>${pace}
    <h5>What changed</h5>${prodBody}
    ${gapBody}
    <h5>Month by month</h5>${chartBody}</div>
    <div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${esc(c.todo)}</p><h5>Your notes</h5><textarea class="mnote" data-note="${esc(id)}" placeholder="Add a note, for example who you spoke to and what was agreed">${esc(note)}</textarea>
     <div class="xbtns"><button type="button" class="lnk big" data-sendstore="${ref}">Send to rep</button><button type="button" class="lnk big ghostl" data-copystore="${ref}">Copy as text</button></div><small class="mhint">The picture opens your share menu on a phone, or saves to your computer. Attach it in WhatsApp for ${esc((f.rep||'the rep').split(' ')[0])}.</small></div></div></div></div>`;
}
/* ---------- the picture card for the rep ---------- */
const wrapT=(s,n)=>{const w=String(s).split(/\s+/),L=[];let l='';w.forEach(x=>{if((l+' '+x).trim().length>n){L.push(l);l=x;}else l=(l+' '+x).trim();});if(l)L.push(l);return L;};
function stSvg(cid,cat){
  const c=stCalc(cid,cat||'');if(!c)return null;
  const f=c.f,W=640,FONT="'Helvetica Neue',Helvetica,Arial,sans-serif",col=stTone[c.tone],dark=mixHex(col,'#0D1B3E',.38),down=c.mgap<0,gpm=div(f.gpm,f.mtd),gplm=div(f.gplm,f.lmtd),hdn=c.hasT?c.tgap<0:down;
  const AL={red:['#FDECEC','#8E2424'],amber:['#FCF1DF','#7C4B0A'],green:['#E6F5EC','#14602F'],blue:['#E5EEFD','#23499E'],grey:['#EEF0F4','#44506B']}[c.tone];
  const T=(x,yy,txt,sz,fill,wt,anchor,op)=>`<text x="${x}" y="${yy}" font-size="${sz}" fill="${fill}" font-weight="${wt||400}" text-anchor="${anchor||'start'}" ${op?`fill-opacity="${op}"`:''} font-family="${FONT}">${esc(txt)}</text>`;
  let out=`<defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
  out+=`<rect width="${W}" height="140" fill="url(#hg)"/><circle cx="62" cy="58" r="27" fill="#fff" fill-opacity=".22"/>`+T(62,64,ini(f.n),17,'#fff',800,'middle')
   +T(104,54,cap(f.n,32),f.n.length>22?20:25,'#fff',800)+T(104,76,`STORE BRIEF · ${fmtD(D.max).toUpperCase()}`,11,'#fff',700,'start',.85)+T(104,96,cap(`Rep: ${f.rep||'–'} · ${[f.seg,f.area].filter(Boolean).join(' · ')}`,52),12,'#fff',500,'start',.85)+T(104,114,cap(c.scope,52),12,'#fff',500,'start',.85);
  const hw=Math.max(80,c.head.length*8+26);out+=`<rect x="${W-32-hw}" y="28" width="${hw}" height="26" rx="13" fill="#fff"/>`+T(W-32-hw/2,45,c.head.toUpperCase(),11,col,800,'middle');
  out+=T(W-32,96,J(Math.abs(c.hasT?c.tgap:c.mgap)),30,'#fff',800,'end')+T(W-32,116,c.hasT?`${hdn?'behind':'ahead of'} target this month`:`${down?'down':'up'} on last year this month`,12,'#fff',600,'end',.88);
  let y=158;const lines=wrapT(`${c.head}. ${c.msg}`,78);
  out+=`<rect x="32" y="${y}" width="${W-64}" height="${16+lines.length*18}" rx="12" fill="${AL[0]}"/>`+lines.map((t,i)=>T(46,y+24+i*18,t,12.5,AL[1],i?500:700)).join('');y+=16+lines.length*18+12;
  const tiles=[c.hasT?['THIS MONTH',J(f.mtd),`target ${J(f.tm)} so far`,'#3B63D4']:['THIS MONTH',J(f.mtd),`vs ${J(f.lmtd)} last year`,'#3B63D4'],c.hasT?['GAP TO TARGET',SJ(c.tgap),`${Math.round(c.tpc*100)}% of target so far`,hdn?'#D63B3B':'#1A8F4C']:['CHANGE',SJ(c.mgap),c.mpc==null?'':`${c.mpc<0?'down':'up'} ${pcs(c.mpc)}`,down?'#D63B3B':'#1A8F4C'],['MARGIN',gpm==null?'–':P(gpm),gplm==null?'':`vs ${P(gplm)} last year`,'#7A4BC4'],['LAST ORDER',dAgoL(f.last),f.last?fmtD(String(f.last).slice(0,10)):'','#C47A1A']];
  const tw=(W-64-36)/4;
  tiles.forEach(([l,v,sb,cc],i)=>{const x=32+i*(tw+12);out+=`<rect x="${x}" y="${y}" width="${tw}" height="84" rx="14" fill="${cc}"/>`+T(x+12,y+24,l,10,'#fff',700,'start',.88)+T(x+12,y+54,v,v.length>8?17:21,'#fff',800)+T(x+12,y+72,sb,10.5,'#fff',500,'start',.88);});
  y+=84+10;
  const sec=(title,color)=>{y+=14;const s=`<rect x="32" y="${y}" width="4" height="14" rx="2" fill="${color}"/>`+T(44,y+11,title,11,'#6B7894',800)+`<rect x="32" y="${y+22}" width="${W-64}" height="1" fill="#E3E9F4"/>`;y+=28;return s;};
  const row=(t,sub,v,vc)=>{let s=T(32,y+20,cap(t,40),14.5,'#1A2340',700)+T(W-32,y+20,v,14.5,vc,800,'end');if(sub)s+=T(32,y+37,cap(sub,64),11,'#6B7894',500);y+=sub?46:34;return s;};
  out+=sec('AGAINST LAST YEAR',col);
  out+=row('This month',`${J(f.mtd)} against ${J(f.lmtd)} in the same days last year`,c.mpc==null?'':SP(c.mpc),c.mpc!=null&&c.mpc<0?'#D63B3B':'#1A8F4C');
  out+=row('This year',`${J(f.ytd)} against ${J(f.lytd)} last year${c.hasTY?` · target ${J(f.ty)}`:''}`,c.yp==null?'':SP(c.yp),c.yp!=null&&c.yp<0?'#D63B3B':'#1A8F4C');
  const drops=c.prods.filter(x=>x.d<0).sort((a,b)=>a.d-b.d).slice(0,4),gain=c.prods.filter(x=>x.d>0).sort((a,b)=>b.d-a.d).slice(0,1);
  if(drops.length||gain.length){out+=sec('WHAT CHANGED',col);drops.forEach(p=>{out+=row(p.n,`${p.st}${p.last?' · last bought '+dAgoL(p.last):''}`,SJ(p.d),'#D63B3B');});gain.forEach(p=>{out+=row(p.n,`${p.st}${p.last?' · last bought '+dAgoL(p.last):''}`,SJ(p.d),'#1A8F4C');});}
  if(c.ok){out+=sec('MONTH BY MONTH','#3B63D4');out+=stBars(c,32,y+6,W-64,70,(x,yy,t,cur)=>T(x,yy,t,10,cur?'#0D1B3E':'#6B7894',cur?800:500,'middle')).replace(/<title>.*?<\/title>/g,'');
    if(c.fell>0)out+=T(32+c.fell*((W-64)/12),y+2,`Fell off in ${MONTHS[c.fell]}`,11,'#C23030',700);y+=70+30;}
  out+=sec('WHAT TO DO','#0D1B3E');const tl=wrapT(c.todo,80);out+=`<rect x="32" y="${y-4}" width="${W-64}" height="${16+tl.length*18}" rx="12" fill="#F4F7FC"/>`+tl.map((t,i)=>T(46,y+18+i*18,t,13,'#1A2340',500)).join('');y+=16+tl.length*18+8;
  y+=14;out+=`<rect y="${y}" width="${W}" height="46" fill="#F4F7FC"/>`+T(32,y+28,`${c.hasT?'Month to date against target':'Month to date against the same days last year'} · ${cap(c.scope,34)}`,11,'#6B7894',500)+T(W-32,y+28,'DFL IMPORTERS',11,'#0D1B3E',800,'end');y+=46;
  return{svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}"><rect width="${W}" height="${y}" fill="#FFFFFF"/>${out}</svg>`,w:W,h:y};
}
async function stPng(cid,cat){
  const X=stLoad(cid);if(X.state==='loading'){toast('Still loading this store. Try again in a moment.');return;}
  const s=stSvg(cid,cat);if(!s)return;const c=stCalc(cid,cat);
  await svgPng(s.svg,s.w,s.h,`${c.f.n.replace(/[^A-Za-z0-9]+/g,'-')}-brief-${D.max}.png`,`${c.f.n} brief`);
}
