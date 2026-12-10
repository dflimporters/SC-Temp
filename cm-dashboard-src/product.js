/* ---------- ONE PRODUCT on Sales > Products: how it is selling, month by month, and which stores changed ---------- */
/* Sales numbers come from cmd_sku and cmd_sku_month (already loaded). The stores come from cmd_cust_sku through penCalc, the same list the
   Penetration pop-up uses, and are read when the pop-up opens. Quantities are cases. */
function pdCalc(sku){
  const s=D.skuAll.find(x=>x.sku===sku)||D.skuBy.get(sku);if(!s)return null;
  const mode=UI.prod.mode,ytdM=mode==='ytd',mtdM=mode==='mtd',lm=D.lastYm,wt=N(D.meta.wd_total),frac=wt?Math.min(1,Math.max(.05,N(D.meta.wd_elapsed)/wt)):1;
  const m1=skuMon(s,mtdM?D.curYm:lm),m0=(mtdM?[0,1,2]:[1,2,3]).map(k=>skuMon(s,ymAdd(lm,-k))),prior=m0.reduce((a,r)=>a+N(r&&r.rev),0)/3*(mtdM?frac:1),ly=N(s.ly_rev),ytd=N(s.ytd_rev);
  const a=ytdM?ytd:N(m1&&m1.rev),b=ytdM?ly:prior,gp=ytdM?N(s.ytd_gp):N(m1&&m1.gp),qty=ytdM?N(s.ytd_qty):N(m1&&m1.qty);
  const[k,t]=prodStatus(a,b,!!s.first_sale&&(ytdM?ly<=0:prior<=0)),d=a-b,pc=b>0?a/b-1:null;
  const now=ytdM?'this year':mtdM?`${ymLabL(D.curYm)} so far`:ymLabL(lm),then=ytdM?'last year to date':mtdM?'a normal month so far':'a normal month';
  const pen=penCalc(sku),ok=!!pen&&pen.ok,i=stockInfo(s),act=isAct(s);
  const less=ok?pen.still.filter(r=>r.y<r.l).sort((p,q)=>(p.y-p.l)-(q.y-q.l)):[],more=ok?pen.still.filter(r=>r.y>=r.l).sort((p,q)=>(q.y-q.l)-(p.y-p.l)):[];
  let msg;
  if(!act)msg='This product is no longer active in Acumatica, so it should not be sold or reordered.';
  else if(k==='l')msg=`No sales ${now}. It sold ${J(b)} in ${then}. Check whether it is still being offered.`;
  else if(k==='d')msg=`Sales are ${pcs(pc)} down on ${then}, ${J(-d)} less.${ok&&pen.stop.length?` ${pen.stop.length} store${pen.stop.length===1?'':'s'} stopped buying it.`:''}`;
  else if(k==='g')msg=`Sales are ${pcs(pc)} up on ${then}, ${J(d)} more.${ok&&pen.neu.length?` ${pen.neu.length} new store${pen.neu.length===1?'':'s'} started buying it.`:''}`;
  else if(k==='n')msg=`New. ${J(a)} sold ${now}.`;
  else msg=`Selling about the same as ${then}.`;
  if(act&&i.out)msg+=' It is out of stock, which can be holding sales back.';
  let todo=ok?pen.todo:'Loading the stores that buy this product…';
  if(act&&i.out)todo=`It is out of stock, so check the reorder first: stores cannot buy what is not on the shelf.${ok&&pen.stop.length?` Once it is back, call the ${pen.stop.length} store${pen.stop.length===1?'':'s'} that stopped buying it.`:''}`;
  const tone={n:'blue',g:'green',d:'red',l:'grey',s:'grey'}[k];
  return{s,sku,n:shortName(s.d),k,t,a,b,d,pc,qty,gpp:a>0?gp/a:null,now,then,pen,ok,i,act,less,more,msg,todo,tone,mode};
}
const pdText=sku=>{const c=pdCalc(sku);if(!c)return'';const L=[];
  L.push(`*${c.n}* (${c.s.c} · ${sku}): ${c.t}`);
  L.push(`Sales ${c.now}: ${J(c.a)} against ${J(c.b)} in ${c.then}${c.pc==null?'':` (${SP(c.pc)})`}.`);
  if(c.gpp!=null)L.push(`Margin ${P(c.gpp)}.`);
  if(c.ok&&c.pen.stop.length)L.push('Stopped buying: '+c.pen.stop.slice().sort((p,q)=>q.l-p.l).slice(0,8).map(r=>`${r.n}${r.rep?' ('+r.rep+')':''}`).join('; ')+'.');
  L.push(c.todo);return L.join('\n');};
function pdModal(sku){
  const c=pdCalc(sku);if(!c)return'';
  const col=stTone[c.tone],tab=UI.pdt||'stop',s=c.s,note=NOTES()['pd|'+sku]||'';
  const ty=[],ly=[];for(let m=1;m<=12;m++){const r1=skuMon(s,D.curY*100+m),r0=skuMon(s,(D.curY-1)*100+m);ty.push(m<=D.curM?N(r1&&r1.rev):null);ly.push(N(r0&&r0.rev));}
  const chart=mgChart(ty,ly,{col:'#1E8CA3',lo:0,fmt:v=>J(v),bad:i=>ty[i]!=null&&ly[i]>0&&ty[i]<ly[i]*.85,aria:'Sales by month, this year against last year'});
  const tiles=[[`Sales ${c.now}`,J(c.a),`vs ${J(c.b)} ${c.then}`,'#3B63D4'],['Change',SJ(c.d),c.pc==null?(c.k==='n'?'new':''):`${c.d<0?'down':'up'} ${pcs(c.pc)}`,c.d<0?'#D63B3B':c.d>0?'#1A8F4C':'#6B7894'],
    ['Margin',c.gpp==null?'–':P(c.gpp),'on these sales','#7A4BC4'],['Cases',c.qty?q1(c.qty):'–',c.act?`${q1(N(s.oh))} in stock`:'no longer active','#C47A1A']];
  const T=[['stop','Stopped buying',c.ok?c.pen.stop.length:0],['less','Buying less',c.less.length],['more','Buying more',c.more.length],['new','New',c.ok?c.pen.neu.length:0]];
  const src={stop:c.ok?c.pen.stop:[],less:c.less,more:c.more,new:c.ok?c.pen.neu:[]}[tab]||[];
  const DEF={k:'df',d:tab==='more'||tab==='new'?-1:1},key='pdl',list=sortRows(src.map(r=>({...r,df:r.y-r.l})),'pdl',DEF,(r,k)=>({n:lc(r.n),rep:lc(r.rep),y:r.y,l:r.l,df:r.df})[k]),vis=UI.all[key]?list:list.slice(0,8);
  const lrow=r=>`<div class="xsp xpl"><span class="nm"><b title="${esc(r.n)}">${esc(r.n)}</b><small>${esc(tc(r.area))} · ${esc(r.cid)}</small></span><span>${esc(r.rep||'–')}</span><span class="n"><b>${J(r.y)}</b><small class="${cl(r.df)}">${SJ(r.df)}</small></span><span class="n">${J(r.l)}</span></div>`;
  const who=c.pen&&c.pen.state==='loading'?'<p class="mtxt">Loading the stores…</p>':c.pen&&c.pen.state==='err'?'<p class="mtxt">Could not load the stores. Close this and try again.</p>':
    `${xseg('ui.pdt',T,tab)}<div class="xboxi" style="margin-top:10px"><div class="xsp xpl h"><span>${xth('pdl','n','Store',DEF)}</span><span>${xth('pdl','rep','Rep',DEF)}</span><span class="n">${xth('pdl','y','This year',DEF,1)}</span><span class="n">${xth('pdl','l','Last year',DEF,1)}</span></div>${vis.length?vis.map(lrow).join(''):'<div class="xsp xpl"><span>No stores here.</span></div>'}${skMore(key,list.length,'stores',8)}</div><p class="xnote">Stores with at least J$1K of this product, this year to date against last year to date.</p>`;
  const lab=c.k==='n'?'New this period':c.d<0?`Down on ${c.then}`:c.d>0?`Up on ${c.then}`:'About the same';
  return`<div class="mback"><div class="modal wide" role="dialog" aria-modal="true" aria-label="${esc(c.n)}" style="--ftc:${col}"><div class="mhd"><span class="ti xti" style="background:${hcol(c.n)}">${esc(ini(c.n))}</span><div class="mht"><div class="mtags"><span class="ty">Product</span><span class="cc" style="--cc:${catCol(s.c)}">${esc(s.c)}</span></div><h3>${esc(c.n)}</h3><div class="xrep">${esc(sku)} · ${esc(s.d)}</div></div><div class="mam"><small>${esc(lab)}</small><b class="${c.d<0?'dn':c.d>0?'up':''}">${c.k==='l'?J(c.b):J(Math.abs(c.d))}</b></div><button type="button" class="mx" data-mclose="1" aria-label="Close">✕</button></div>
   <div class="mbd st"><div class="mcol"><div class="xalert ${c.tone}"><i aria-hidden="true">${c.k==='g'||c.k==='n'?'↑':'!'}</i><div><b>${esc(c.t)}.</b> ${esc(c.msg)}</div></div>
    <div class="xtiles">${tiles.map(([l,v,sb,cc])=>`<div style="--tc:${cc}"><small>${l}</small><b>${v}</b><em>${sb||'&nbsp;'}</em></div>`).join('')}</div>
    <h5>Sales by month</h5><div class="xboxi" style="padding:10px 14px">${mgLegend('Last year',['#1E8CA3','This year'],'15%+ below last year')}${chart}</div>
    <h5>Which stores changed</h5>${who}</div>
    <div class="mcol side"><h5>What to do</h5><p class="mtxt todo">${esc(c.todo)}</p><h5>Your notes</h5><textarea class="mnote" data-note="${esc('pd|'+sku)}" placeholder="Add a note, for example which stores you chased and what they said">${esc(note)}</textarea>
     <div class="xbtns"><button type="button" class="lnk big" data-sendpn="${esc(sku)}">Send to rep</button><button type="button" class="lnk big ghostl" data-copypn="${esc(sku)}">Copy as text</button></div><small class="mhint">Sends the stores for each rep to call.</small>
     <p class="xnote" style="margin-top:12px"><span class="xlink" role="button" tabindex="0" data-open="sk|${esc(sku)}">Open stock and price calculator →</span></p></div></div></div></div>`;
}
