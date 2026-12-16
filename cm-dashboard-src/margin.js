/* ---------- MARGIN and RETURNS ---------- */
/* Margin: GP % by month against last year, why it moved, and the lines/customers/products that are leaking margin.
   Returns: what has been credited back this year, who is returning the most, and the large credits worth a call.
   All from tables already loaded (cmd_month, cmd_sku_month, cmd_slip, cmd_ret_line, cmd_cust). */
const MG_COL='#1E8A6B',RT_COL='#7A4BC4';
const mgPts=v=>v==null||!isFinite(v)?'–':Math.abs(v*100)<.05?'0.0 pts':(v>0?'+':MIN)+Math.abs(v*100).toFixed(1)+' pts';
const mgLegend=(a,b,c)=>`<div class="xleg"><span><i style="background:#C9D2E6"></i>${a}</span><span><i style="background:${b[0]}"></i>${b[1]}</span>${c?`<span><i style="background:#D63B3B"></i>${c}</span>`:''}</div>`;
/* twelve months, last year behind this year; a bar turns red when bad(i) says so */
function mgChart(ty,ly,o){
  const W=640,H=130,gw=W/12,all=ty.concat(ly).filter(v=>v!=null),lo=o.lo??0,hi=o.hi??Math.max(1,...all)*1.12,sc=v=>Math.max(2,(v-lo)/((hi-lo)||1)*H);let g='';
  for(let i=0;i<12;i++){const bw=14,x=8+i*gw+(gw-bw*2-3)/2;
    if(ly[i]!=null){const h=sc(ly[i]);g+=`<rect x="${x}" y="${20+H-h}" width="${bw}" height="${h}" rx="3" fill="#C9D2E6"><title>${MONTHS[i]} last year: ${o.fmt(ly[i])}</title></rect>`;}
    if(ty[i]!=null){const h=sc(ty[i]);g+=`<rect x="${x+bw+3}" y="${20+H-h}" width="${bw}" height="${h}" rx="3" fill="${o.bad&&o.bad(i)?'#D63B3B':o.col}"><title>${MONTHS[i]} this year: ${o.fmt(ty[i])}</title></rect>`+(o.lab?`<text x="${x+bw+1.5}" y="${20+H-h-5}" text-anchor="middle" font-size="9.5" fill="#44506B" font-weight="700" font-family="Inter,sans-serif">${o.lab(ty[i])}</text>`:'');}
    g+=`<text x="${x+bw+1.5}" y="${H+36}" text-anchor="middle" font-size="10.5" fill="${i===D.curM-1?'#0D1B3E':'#6A7694'}" font-weight="${i===D.curM-1?800:500}" font-family="Inter,sans-serif">${MONTHS[i][0]}</text>`;}
  return`<svg viewBox="0 0 ${W+16} ${H+44}" width="100%" role="img" aria-label="${esc(o.aria)}">${g}</svg>`;
}
const mgMonths=(f)=>{const ty=[],ly=[];for(let m=1;m<=12;m++){ty.push(m<=D.curM?f(D.curY*100+m):null);ly.push(f((D.curY-1)*100+m));}return{ty,ly};};

/* GP % by product, year to date against last year, finished months only. Used by "Products falling". */
function mgProdFall(cats){
  const cs=new Set(cats),ya=ytdYms(D.curY,D.curM-1),yb=ytdYms(D.curY-1,D.curM-1);if(!ya.length)return[];
  return D.sku.filter(s=>cs.has(s.c)).map(s=>{const m=D.skum.get(s.sku)||{};let ra=0,ga=0,qa=0,rb=0,gb=0,qb=0;ya.forEach(y=>{const r=m[y];if(r){ra+=N(r.rev);ga+=N(r.gp);qa+=N(r.qty);}});yb.forEach(y=>{const r=m[y];if(r){rb+=N(r.rev);gb+=N(r.gp);qb+=N(r.qty);}});
    const pa=div(ga,ra),pb=div(gb,rb);if(ra<200000||rb<200000||pa==null||pb==null)return null;
    const pr=qa>0&&qb>0?(ra/qa)/(rb/qb)-1:null,co=qa>0&&qb>0?((ra-ga)/qa)/((rb-gb)/qb)-1:null;
    const why=co!=null&&co>.03&&co>=-(pr||0)?`Cost up ${P(co,0)}`:pr!=null&&pr<-.03?`Price down ${P(-pr,0)}`:'Mix of what sold';
    return{s,pa,pb,d:pa-pb,imp:(pa-pb)*ra,why};}).filter(x=>x&&x.d<=-.02).sort((a,b)=>a.imp-b.imp);
}

function vMargin(){
  const u=UI.mg,g=UI.gp,cats=scopeCats(),cs=new Set(cats),lm=D.lastYm,floor=S.t.gp,fl=Math.round(floor*100);
  const yy=ytdPart(cats),gpm=y=>{const r=sumMon(cats,[y],'rev');return r>0?sumMon(cats,[y],'gp')/r:null;};
  const mon=mgMonths(y=>{const v=gpm(y);return v==null?null:v*100;});
  const vals=mon.ty.concat(mon.ly).filter(v=>v!=null),lo=Math.floor(Math.min(...vals,35)-3),hi=Math.ceil(Math.max(...vals,40)+1);
  const negN=sumMon(cats,[D.curYm],'neg_rev'),negG=sumMon(cats,[D.curYm],'neg_gp'),prevYm=ymAdd(D.curYm,-1);
  /* why GP moved */
  const a=g.a||lm,b=g.preset==='ly'?ymAdd(a,-12):ymAdd(a,-1),br=bridge(cats,a,b),dP=br.gA!=null&&br.gB!=null?br.gA-br.gB:null;
  let pP=0,pC=0,pM=br.mix||0;
  if(br.A.rev>0&&br.B.rev>0&&dP!=null){const rp=br.price*(1-(br.gA||0))/br.A.rev,rc=br.cost/br.A.rev,e=(br.rate||0)-(rp+rc);pP=rp+e/2;pC=rc+e/2;}
  const tcol=v=>Math.abs(v)<.0005?'#6B7894':v<0?'#D63B3B':'#1A8F4C';
  const hurt=br.sk.map(x=>({...x,imp:x.pp+x.cc})).filter(x=>x.imp<0).sort((x,y)=>x.imp-y.imp).slice(0,3);
  const opts=D.skuMonthsList.slice().reverse().map(y=>[y,ymLabL(y)+(y===D.curYm?' (month so far)':'')]);
  const why=br.B.gp&&dP!=null?`<div class="mini3"><div style="background:${tcol(pP)}"><small>Selling price</small><b>${mgPts(pP)}</b><em>${pP<-.0005?'prices fell':pP>.0005?'prices rose':'no real change'}</em></div><div style="background:${tcol(pC)}"><small>Product cost</small><b>${mgPts(pC)}</b><em>${pC<-.0005?'costs rose':pC>.0005?'costs fell':'no real change'}</em></div><div style="background:${tcol(pM)}"><small>Mix</small><b>${mgPts(pM)}</b><em>what we sold</em></div></div>
    
    ${hurt.length?`<p class="xnote" style="margin:6px 0 0">Products that cost the most GP</p>${hurt.map(x=>`<div class="mrow" role="button" tabindex="0" data-open="sk|${esc(x.s.sku)}"><span><b>${esc(shortName(x.s.d))}</b><small>${x.cc<=x.pp&&x.cc<0?`Cost up ${P(x.ca/x.cb-1,0)}`:`Price down ${P(1-x.pa/x.pb,0)}`}</small></span><b style="color:#C23030">${J(x.imp)} GP</b></div>`).join('')}`:'<p class="xnote">No product lost meaningful GP.</p>'}`:'<p class="xnote">No sales to compare in those months.</p>';

  /* the table under the pills */
  const days=Number(u.days)||30,DEFS={k:'gpj',d:1},limit=25;
  const slip=D.slip.filter(r=>cs.has(r.c)&&daysBetween(String(r.dt).slice(0,10),D.max)<days).filter(r=>qmatch(u.q,r.ref,r.cn,r.sku,r.d,r.rep,r.area)).map(r=>{
    const s=D.skuBy.get(r.sku),usual=s?div(N(s.ytd_rev),N(s.ytd_qty)):null,pd=usual?N(r.price)/usual-1:null,cd=s&&N(s.avg_cost)?N(r.cost)/N(s.avg_cost)-1:null;
    let w='Thin margin at the usual price';if(pd!=null&&pd<-.08)w=`Priced ${P(-pd,0)} below its usual price`;else if(cd!=null&&cd>.1)w=`Cost up ${P(cd,0)} on current stock cost`;
    const calc=N(r.qty)*N(r.price);if(calc>0&&Math.abs(N(r.rev)-calc)>.02*calc)w=`Invoice total ${J(r.rev)} but ${NF(r.qty)} × ${Jf(r.price)} is ${J(calc)}. Check the invoice.`;
    return{...r,gpp:N(r.rev)?N(r.gp)/N(r.rev):null,gpj:N(r.gp),why:w};});
  const belowL=slip.filter(r=>r.gpj<0),lowL=slip.filter(r=>r.gpj>=0&&r.gpp!=null&&r.gpp<floor);
  const custF=D.cust.filter(r=>cs.has(r.c)&&N(r.ytd)>=500000&&N(r.lytd)>=500000).map(r=>({r,pa:div(N(r.gp_ytd),N(r.ytd)),pb:div(N(r.gp_lytd),N(r.lytd))})).filter(x=>x.pa!=null&&x.pb!=null).map(x=>({...x,d:x.pa-x.pb,imp:(x.pa-x.pb)*N(x.r.ytd)})).filter(x=>x.d<=-.03&&qmatch(u.q,x.r.cn,x.r.rep)).sort((x,y)=>x.imp-y.imp);
  const prodF=mgProdFall(cats).filter(x=>qmatch(u.q,x.s.d,x.s.sku));
  const view=u.view,th=t=>omTh(t,DEFS),key='mg'+view;let list,hdr,row,empty,noun,foot;
  if(view==='c'){
    const th2=omTh('mgc',{k:'imp',d:1});list=sortRows(custF,'mgc',{k:'imp',d:1},(x,k)=>({n:lc(x.r.cn),pb:x.pb,pa:x.pa,d:x.d,imp:x.imp})[k]);noun='customers';empty='No customer has lost 3 points of GP or more.';
    hdr=`<div class="xr xr2gc h">${th2('n','Customer')}${th2('pb','GP % last year','n',1)}${th2('pa','GP % now','n',1)}${th2('d','Change','n',1)}${th2('imp','GP given up','n',1)}</div>`;
    row=x=>`<div class="xr xr2gc" role="button" tabindex="0" data-open="st|${esc(x.r.cid)}|${esc(x.r.c)}"><span class="nm"><b>${esc(tc(x.r.cn))}</b><small>${esc(x.r.rep||'No rep')} · ${esc(x.r.c)}</small></span><span class="n">${P(x.pb)}</span><span class="n"><b class="dn">${P(x.pa)}</b></span><span class="n"><b class="dn">${mgPts(x.d)}</b></span><span class="n"><b class="dn">${J(x.imp)}</b></span></div>`;
    foot='Customers with at least J$500K of sales in both years whose GP % has fallen 3 points or more, year to date against last year. Tap one to see the store.';
  }else if(view==='p'){
    const th2=omTh('mgp',{k:'imp',d:1});list=sortRows(prodF,'mgp',{k:'imp',d:1},(x,k)=>({n:lc(shortName(x.s.d)),pb:x.pb,pa:x.pa,d:x.d,imp:x.imp,why:x.why})[k]);noun='products';empty='No product has lost 2 points of GP or more.';
    hdr=`<div class="xr xr2gp h">${th2('n','Product')}${th2('pb','GP % last year','n',1)}${th2('pa','GP % now','n',1)}${th2('d','Change','n',1)}${th2('imp','GP given up','n',1)}${th2('why','Likely cause')}</div>`;
    row=x=>`<div class="xr xr2gp" role="button" tabindex="0" data-open="sk|${esc(x.s.sku)}"><span class="nm"><b>${esc(shortName(x.s.d))}</b><small>${esc(x.s.sku)} · ${esc(x.s.c)}</small></span><span class="n">${P(x.pb)}</span><span class="n"><b class="dn">${P(x.pa)}</b></span><span class="n"><b class="dn">${mgPts(x.d)}</b></span><span class="n"><b class="dn">${J(x.imp)}</b></span><span class="mut">${esc(x.why)}</span></div>`;
    foot='Products with at least J$200K of sales in both periods whose GP % has fallen 2 points or more, finished months this year against the same months last year. The cause compares price and cost per case. Tap one for the stock and price calculator.';
  }else{
    const src=view==='l'?lowL:belowL;list=sortRows(src,'mgl'+view,DEFS,(x,k)=>({ref:x.dt,n:lc(x.cn),p:lc(x.d),price:N(x.price),gpp:x.gpp==null?-9:x.gpp,gpj:x.gpj,why:x.why})[k]);noun='lines';
    empty=view==='l'?`No lines were invoiced between 0% and ${fl}% GP in this period.`:'No lines were invoiced below cost in this period. Good.';
    const t3=omTh('mgl'+view,DEFS);
    hdr=`<div class="xr xr2g h">${t3('ref','Invoice')}${t3('n','Customer')}${t3('p','Product')}${t3('price','Price','n',1)}${t3('gpp','GP %','n',1)}${t3('gpj','GP J$','n',1)}${t3('why','Likely cause')}</div>`;
    row=r=>`<div class="xr xr2g" role="button" tabindex="0" data-open="sk|${esc(r.sku)}"><span class="nm"><b>${esc(r.ref)}</b><small>${fmtD(String(r.dt).slice(0,10))}</small></span><span class="nm"><b>${esc(tc(r.cn))}</b><small>${esc(r.rep||'No rep')}${r.area&&r.area!=='–'?' · '+esc(r.area):''}</small></span><span class="nm"><b>${esc(shortName(r.d))}</b><small>${esc(r.c)}</small></span><span class="n"><b>${Jf(r.price)}</b><small>cost ${J2(r.cost)}</small></span><span class="n"><b class="dn">${P(r.gpp)}</b></span><span class="n"><b class="dn">${J(r.gpj)}</b></span><span class="mut">${esc(r.why)}</span></div>`;
    foot=`${view==='l'?`Lines invoiced between 0% and ${fl}% GP`:'Lines invoiced below cost'} in the last ${days} days. Below cost and under ${fl}% GP are shown separately. Tap a line for the product, its stock and a price calculator.`;
  }
  const vis=UI.all[key]?list:list.slice(0,limit),isLines=view==='b'||view==='l';
  const ctl=isLines?ddS('mgper','Period','ui.mg.days',[[7,'Last 7 days'],[14,'Last 14 days'],[30,'Last 30 days'],[60,'Last 60 days']],days):'';
  const lossTxt=belowL.length?` · ${J(-belowL.reduce((t,r)=>t+r.gpj,0))} lost`:'';
  return`<div class="hcard sal xpage" style="--acc:${MG_COL}">${omHead(MG_COL,'margin','Margin',`Gross profit this year against last year, where it moved, and the lines that slipped through below the floor. ${esc(scopeName())}.`)}
   <div class="xbox" style="margin-bottom:0">${omBanner(MG_COL,'GP','Gross profit',esc(scopeName()),[['GP % this year',P(yy.gpp),yy.lgpp==null?'':`${mgPts(yy.gpp-yy.lgpp)} on last year`,yy.gpp>=yy.lgpp?'up':'dn'],['GP this year',J(yy.gp)],[`${MONTHS[D.curM-1]} so far`,P(gpm(D.curYm)),`${MONTHS[(prevYm%100)-1]} ${P(gpm(prevYm))}`],['Lost on below-cost sales',J(-negG),`on ${J(negN)} of sales`,negG<0?'dn':'']])}</div>
   <div class="cards2" style="margin-top:16px"><div class="cbox"><h4>GP % by month</h4><p class="s">This year against last year. Red means a month below last year.</p>${mgLegend('Last year',['#3B63D4','This year'])}${mgChart(mon.ty,mon.ly,{col:'#3B63D4',lo,hi,fmt:v=>v.toFixed(1)+'%',lab:v=>v.toFixed(0),bad:i=>mon.ty[i]!=null&&mon.ly[i]!=null&&mon.ty[i]<mon.ly[i],aria:'GP % by month, this year against last year'})}</div>
   <div class="cbox"><h4>Why did GP move?</h4><p class="s">${esc(ymLabL(a))} against ${esc(ymLabL(b))}${dP==null?'':` · GP % moved ${mgPts(dP)}`}</p><div class="cbx">${ddS('mgm','Month','ui.gp.a',opts,a)}${ddS('mgc2','Compare','ui.gp.preset',[['prior','vs the month before'],['ly','vs the same month last year']],g.preset)}</div>${why}</div></div>
   ${xbar(search('mg_q',u.q,'Search invoice, customer, product or rep'),xseg('ui.mg.view',[['b','Below cost',belowL.length],['l',`Under ${fl}% GP`,lowL.length],['c','Customers falling',custF.length],['p','Products falling',prodF.length]],view),`<div style="margin-left:auto">${ctl}</div>`)}
   <div class="xbox"><div class="xscroll">${hdr}${vis.length?vis.map(row).join(''):`<div class="xr"><span>${empty}</span></div>`}</div>${skMore(key,list.length,noun)}<p class="xnote" style="padding:10px 20px">${foot}${isLines&&view==='b'&&belowL.length?` <b>${belowL.length} line${belowL.length===1?'':'s'}${lossTxt}.</b>`:''} <button type="button" class="btn sm" data-csv="slip">Download CSV</button></p></div></div>${extraModal()}`;
}

/* ===== RETURNS ===== */
function vReturns(){
  const u=UI.ret,cats=scopeCats(),cs=new Set(cats),ytd=ytdYms(D.curY,D.curM),lytd=ytdYms(D.curY-1,D.curM-1);
  const mtd=u.per==='m',ym=D.curYm,pYm=ymAdd(ym,-1),when=mtd?'this month':'this year',cmpL=mtd?'Last month':'Last year';
  const mY=r=>Number(String(r.dt).slice(0,4))*100+Number(String(r.dt).slice(5,7)),mLines=D.retl.filter(r=>cs.has(r.c)&&mY(r)===ym);
  const rA=mtd?[ym]:ytd,rB=mtd?[pYm]:lytd;
  const ret=-sumMon(cats,rA,'ret_rev'),gross=sumMon(cats,rA,'rev')+ret,lret=-sumMon(cats,rB,'ret_rev'),lgross=sumMon(cats,rB,'rev')+lret,rate=div(ret,gross);
  const days=Number(u.days)||120,min=Number(S.t.retMin)||100000;
  const mon=mgMonths(y=>-sumMon(cats,[y],'ret_rev'));
  /* who sells how much, and returns how much, this year */
  const cmY=new Map();D.cust.filter(r=>cs.has(r.c)).forEach(r=>{const o=cmY.get(r.cid)||cmY.set(r.cid,{v:0,sales:0}).get(r.cid);o.v+=-N(r.ret_ytd);o.sales+=N(r.ytd);}); // year to date, for the share-of-sales column on the large credits
  const cm=new Map();
  if(mtd)mLines.forEach(r=>{const o=cm.get(r.cid)||cm.set(r.cid,{cid:r.cid,cn:r.cn,seg:r.seg,rep:r.rep,v:0,sales:null}).get(r.cid);o.v+=Math.abs(N(r.amt));});
  else D.cust.filter(r=>cs.has(r.c)).forEach(r=>{const o=cm.get(r.cid)||cm.set(r.cid,{cid:r.cid,cn:r.cn,seg:r.seg,rep:r.rep,v:0,sales:0}).get(r.cid);o.v+=-N(r.ret_ytd);o.sales+=N(r.ytd);});
  const custs=[...cm.values()].filter(o=>o.v>0).map(o=>({...o,rate:o.sales==null?null:div(o.v,o.sales+o.v)}));
  let skus;
  if(mtd){const sm=new Map();mLines.forEach(r=>{const s=D.skuBy.get(r.sku);if(!s)return;const o=sm.get(r.sku)||sm.set(r.sku,{s,v:0,q:0,lv:null}).get(r.sku);o.v+=Math.abs(N(r.amt));o.q+=Math.abs(N(r.qty));});
    skus=[...sm.values()].map(o=>{const mr=(D.skum.get(o.s.sku)||{})[ym],sales=mr?N(mr.rev):0;return{...o,sales,rate:div(o.v,sales+o.v)};});}
  else skus=D.sku.filter(s=>cs.has(s.c)&&N(s.ret_ytd)<0).map(s=>({s,v:-N(s.ret_ytd),rate:div(-N(s.ret_ytd),N(s.ytd_rev)-N(s.ret_ytd)),q:Math.abs(N(s.ret_ytd_qty)),lv:-N(s.ret_ly),sales:N(s.ytd_rev)}));
  const lines=D.retl.filter(r=>cs.has(r.c)&&daysBetween(String(r.dt).slice(0,10),D.max)<days&&Math.abs(N(r.amt))>=min&&qmatch(u.q,r.ref,r.cn,r.sku,r.d,r.rep)).map(r=>{const c=cmY.get(r.cid),amt=Math.abs(N(r.amt)),sh=c?div(amt,c.sales+c.v):null,cr=c?c.v/Math.max(1,c.sales+c.v):0;return{...r,amt,sh,above:c&&rate!=null&&cr>rate*2&&c.v>=min};});
  const q=(a)=>a.filter(x=>qmatch(u.q,...(x.cn!=null?[x.cn,x.rep]:[x.s.d,x.s.sku])));
  const topC=custs.slice().sort((a,b)=>b.v-a.v).slice(0,3),topP=skus.slice().sort((a,b)=>b.v-a.v).slice(0,3);
  const view=u.view,key='rt'+view,limit=25;let list,hdr,row,empty,noun,foot;
  if(view==='p'){
    const D2={k:'v',d:-1},t=omTh('rtp',D2);list=sortRows(q(skus),'rtp',D2,(x,k)=>({n:lc(shortName(x.s.d)),v:x.v,rate:x.rate==null?-1:x.rate,q:x.q,lv:x.lv,sales:x.sales})[k]);noun='products';empty=`No products have credits ${when}.`;
    hdr=`<div class="xr xr2r h">${t('n','Product')}${t('v','Returned '+when,'n',1)}${t('rate','Share of sales','n',1)}${t('q','Cases','n',1)}${t('lv',mtd?'Last month':'Last year','n',1)}${t('sales','Sales '+when,'n',1)}</div>`;
    row=x=>`<div class="xr xr2r" role="button" tabindex="0" data-open="sk|${esc(x.s.sku)}"><span class="nm"><b>${esc(shortName(x.s.d))}</b><small>${esc(x.s.sku)} · ${esc(x.s.c)}</small></span><span class="n"><b class="dn">${J(x.v)}</b></span><span class="n"><span class="${x.rate>.05?'dn':''}">${P(x.rate)}</span></span><span class="n">${NF(x.q)}</span><span class="n">${x.lv==null?'–':J(x.lv)}</span><span class="n">${J(x.sales)}</span></div>`;
    foot='Credits on product lines '+when+', and what share of that product\'s sales they were. Red means over 5%.';
  }else if(view==='c'){
    const D2={k:'v',d:-1},t=omTh('rtc',D2);list=sortRows(q(custs),'rtc',D2,(x,k)=>({n:lc(x.cn),v:x.v,rate:x.rate==null?-1:x.rate,sales:x.sales})[k]);noun='customers';empty=`No customers have credits ${when}.`;
    hdr=`<div class="xr xr2rc h">${t('n','Customer')}${t('v','Returned '+when,'n',1)}${t('rate','Share of their sales','n',1)}${t('sales','Sales '+when,'n',1)}</div>`;
    row=x=>`<div class="xr xr2rc" role="button" tabindex="0" data-open="sc|${esc(x.cid)}"><span class="nm"><b>${esc(tc(x.cn))}</b><small>${esc(x.rep||'No rep')}</small></span><span class="n"><b class="dn">${J(x.v)}</b></span><span class="n"><span class="${x.rate>.05?'dn':''}">${P(x.rate)}</span></span><span class="n">${x.sales==null?'–':J(x.sales)}</span></div>`;
    foot='Credits '+when+' against what the customer bought. Red means over 5% of their sales. Tap one to see the store.';
  }else if(view==='r'){
    const D2={k:'v',d:-1},t=omTh('rtr',D2),gm=new Map();let tot=0;
    lines.forEach(r=>{const ci=retInfo(r.ref,r.sku),code=(ci&&ci.rc_code)||'';const o=gm.get(code)||gm.set(code,{code,n:0,v:0,q:0}).get(code);o.n++;o.v+=r.amt;o.q+=Math.abs(N(r.qty));tot+=r.amt;});
    const reas=[...gm.values()].map(o=>({...o,sh:tot?o.v/tot:0}));
    list=sortRows(reas,'rtr',D2,(x,k)=>({n:lc(x.code?rcName(x.code):'zzz'),c:x.n,v:x.v,q:x.q,sh:x.sh})[k]);noun='reasons';empty=`No large credits in the last ${days} days.`;
    hdr=`<div class="xr xr2rs h">${t('n','Reason')}${t('c','Credits','n',1)}${t('v','Amount','n',1)}${t('q','Cases','n',1)}${t('sh','Share of the total','n',1)}</div>`;
    row=x=>{const g=rcGrp(x.code);return`<div class="xr xr2rs"><span class="nm"><b>${x.code?esc(rcName(x.code)):'No reason recorded'}</b><small>${x.code?esc(g[0])+(g[2]?' · '+esc(g[2]):''):'No return order found, often a price adjustment'}</small></span><span class="n">${x.n}</span><span class="n"><b class="dn">${J(x.v)}</b></span><span class="n">${NF(x.q)}</span><span class="n">${P(x.sh,0)}</span></div>`;};
    foot=`Large credits (${J(min)} or more) in the last ${days} days, grouped by the return code on the Acumatica return order. Use the filters on the right to change the period or size.`;
  }else{
    const D2={k:'dt',d:-1},t=omTh('rtl',D2);list=sortRows(lines,'rtl',D2,(x,k)=>({dt:x.dt,n:lc(x.cn),p:lc(x.d),q:Math.abs(N(x.qty)),amt:x.amt,sh:x.sh==null?-1:x.sh,note:lc((retInfo(x.ref,x.sku)||{}).rc_code||'zzz')})[k]);noun='credits';empty=`No credit of ${J(min)} or more in the last ${days} days.`;
    hdr=`<div class="xr xr2c h">${t('dt','Credit memo')}${t('n','Customer')}${t('p','Product')}${t('q','Cases','n',1)}${t('amt','Amount','n',1)}${t('note','Reason')}</div>`;
    row=r=>{const ci=retInfo(r.ref,r.sku),code=ci&&ci.rc_code,g=rcGrp(code);return`<div class="xr xr2c" role="button" tabindex="0" data-open="rt|${esc(r.ref)}|${esc(r.sku||'')}"><span class="nm"><b>${esc(r.ref)}</b><small>${fmtD(String(r.dt).slice(0,10))}</small></span><span class="nm"><b>${esc(tc(r.cn))}</b><small>${esc(r.rep||'No rep')}${r.area&&r.area!=='–'?' · '+esc(r.area):''}</small></span><span class="nm"><b>${esc(shortName(r.d))}</b><small>${esc(r.c)}</small></span><span class="n">${NF(Math.abs(N(r.qty)))}</span><span class="n"><b class="dn">${J(r.amt)}</b></span><span class="nm">${code?`<b>${esc(rcName(code))}</b><small>${esc(g[0])}${ci.rc_note?' · '+esc(ci.rc_note):''}</small>`:'<b class="mut">No reason recorded</b>'}${r.above?'<small>'+omPill('grey','ABOVE USUAL')+'</small>':''}</span></div>`;};
    foot=`Credit memos of ${J(min)} or more in the last ${days} days. Share of their sales is the credit against what that customer has bought this year. Above usual means the customer returns more than twice the usual share of sales. The reason comes from the return order in Acumatica (the same code the Sales Support Hub shows). Credits with no return order, such as price adjustments, have none.`;
  }
  const vis=UI.all[key]?list:list.slice(0,limit),isL=view==='l';
  const ctl=(isL||view==='r')?`${ddS('rtin','Large credits in','ui.ret.days',[[30,'Last 30 days'],[60,'Last 60 days'],[120,'Last 120 days']],days)}${ddS('rtmin','Large means','s.t.retMin',[[20000,'J$20K'],[50000,'J$50K'],[100000,'J$100K'],[250000,'J$250K']],min)}`:'';
  const nLarge=D.retl.filter(r=>cs.has(r.c)&&daysBetween(String(r.dt).slice(0,10),D.max)<days&&Math.abs(N(r.amt))>=min).length,sumLarge=lines.reduce((t,r)=>t+r.amt,0);
  const chg=ret-lret;
  return`<div class="hcard sal xpage" style="--acc:${RT_COL}">${omHead(RT_COL,'undo','Returns','What has been credited back to customers '+(mtd?'this month':'this year')+', and the large credits worth a conversation. '+esc(scopeName())+'.')}
   <div class="xbox" style="margin-bottom:0">${omBanner(RT_COL,'RT','Returns',esc(scopeName()),[['Returned '+when,J(ret),rate==null?'':`${P(rate)} of sales`],[cmpL,J(lret),mtd?'whole month':'same period'],['Change',SJ(chg),'',chg>0?'dn':chg<0?'up':''],['Large credits',String(nLarge),`${J(min)} or more, last ${days} days`]])}</div>
   <div class="cards2" style="margin-top:16px;grid-template-columns:1.4fr 1fr"><div class="cbox"><h4>Returned by month</h4><p class="s">J$ credited back, this year against last year. Red means 15% or more above last year.</p>${mgLegend('Last year',[RT_COL,'This year'],'15%+ above last year')}${mgChart(mon.ty,mon.ly,{col:RT_COL,lo:0,fmt:v=>J(v),bad:i=>mon.ty[i]!=null&&mon.ly[i]>0&&mon.ty[i]>mon.ly[i]*1.15,aria:'Returns by month, this year against last year'})}</div>
   <div class="cbox"><h4>Returning the most</h4><p class="s">${mtd?'This month so far':'This year so far'}</p>${topC.concat([]).map(x=>`<div class="mrow" role="button" tabindex="0" data-open="sc|${esc(x.cid)}"><span><b>${esc(tc(x.cn))}</b><small>Customer · ${esc(x.rep||'No rep')}</small></span><b>${J(x.v)}</b></div>`).join('')}${topP.map(x=>`<div class="mrow" role="button" tabindex="0" data-open="sk|${esc(x.s.sku)}"><span><b>${esc(shortName(x.s.d))}</b><small>Product · ${esc(x.s.c)}</small></span><b>${J(x.v)}</b></div>`).join('')}${topC.length||topP.length?'':'<p class="xnote">No credits this year.</p>'}</div></div>
   ${xbar(xseg('ui.ret.per',[['y','Year to date'],['m','Month to date']],u.per||'y'),search('ret_q',u.q,'Search credit, customer or product'),xseg('ui.ret.view',[['l','Large credits',nLarge],['r','By reason',[...new Set(lines.map(r=>(retInfo(r.ref,r.sku)||{}).rc_code||''))].length],['p','By product',skus.length],['c','By customer',custs.length]],view),`<div style="margin-left:auto;display:flex;gap:10px;flex-wrap:wrap">${ctl}</div>`)}
   <div class="xbox"><div class="xscroll">${hdr}${vis.length?vis.map(row).join(''):`<div class="xr"><span>${empty}</span></div>`}</div>${skMore(key,list.length,noun)}<p class="xnote" style="padding:10px 20px">${foot}${isL&&lines.length?` <b>${lines.length} credit${lines.length===1?'':'s'}, ${J(sumLarge)}.</b>`:''}</p></div></div>${extraModal()}`;
}
