/* ===== Ask DFL help assistant =====
   A floating button and a right-hand panel on every page. It answers "where is it" and "what does this mean" using the
   cmd-help function (a written guide to this dashboard, no sales data). The function sends back link ids, never web
   addresses; this file turns the ids into jumps inside the hub or buttons to other portal pages. */
const AK={open:false,busy:false,msgs:[],pre:'',ent:null};
const ASK_EXT={ask:['/ask.html','Ask DFL page','ask about the data'],stock:['/stock.html','Stock & Prices','live stock and prices'],customer:['/customer.html','Customer page','orders and history'],budget:['/budget-explorer.html','Budget Explorer','budgets by category and rep'],'category-budget':['/category-budget.html','Category Budget 2027',''],'morning-brief':['/morning-brief.html','Morning Sales Brief',''],'my-backorders':['/my-backorders.html','My Back Orders',''],catalogue:['/catalogue.html','Catalogue','']};
const ASK_CHIPS={today:['What does "pace" on a card mean?','Why is a card amber or red?','Where do I see which reps are behind?'],
  'orders.open':['What do the order statuses mean?','Where do I see below-cost lines?','How do I send an order to a rep?'],
  'sales.reps':['How is a rep\'s status worked out?','Where do I see a rep\'s products?','What is the Gap column?'],
  'sales.stores':['What does Lost mean?','Where do I see what a store stopped buying?','How do I find one store?'],
  'sales.prod':['What does the margin change chip show?','Where do I see who stopped buying a product?','What does Declining mean?'],
  'sales.pnt':['What does Range mean?','Where do I see which stores stopped buying?','What is the difference between By product and By store?'],
  'stock.all':['What do the stock statuses mean?','What is cover?','Where do I see what is out of stock?'],
  'stock.low':['How is "running low" decided?','Where do I see what is on back order?'],
  'stock.slow':['What is the difference between Not moving, Over-stocked and Dormant?'],
  'margin.gp':['Why does a line show below cost?','What is "Likely cause"?','Where do I see customers falling?'],
  'margin.ret':['What counts as a large credit?','Where do I see who returns most?'],
  'margin.give':['What counts as a giveaway?','Why are giveaways not in below cost?']};
const ASK_KIND={rp:'rep',st:'store',sc:'store',pn:'product',sk:'product',pd:'product',ord:'order',ar:'area'};
function askKind(){const k=String(UI.modal||'').split('|')[0];return ASK_KIND[k]||(UI.modal?'item':null);}
function askCtx(){
  const tab=(NAV.find(x=>x[0]===S.tab)||[0,S.tab])[1],sg=SEGS[S.tab]?(SEGS[S.tab].find(x=>x[0]===curSeg(S.tab))||[0,''])[1]:'';
  const o={tab,inner_tab:sg||undefined,category_manager:S.mgr==='All'?'everyone':S.mgr,category:S.cat==='All'?'all categories':S.cat};
  if(S.tab==='sales'&&curSeg('sales')==='pnt')o.view=UI.pn&&UI.pn.view==='s'?'By store':'By product';
  if(D&&D.meta)o.working_days=`day ${D.meta.wd_elapsed} of ${D.meta.wd_total}`;
  const kd=askKind();
  if(kd){const m=document.querySelector('.mback [role=dialog]'),t=m?(m.getAttribute('aria-label')||(m.querySelector('h2,h3')||{}).textContent||''):'';o.open_popup=kd+(t?': '+t.trim().slice(0,90):'');o.popup_tab=UI.mtab||undefined;}
  return o;
}
function askLine(){const c=askCtx(),p=[c.tab];if(c.inner_tab)p.push(c.inner_tab);if(c.view)p.push(c.view);let s=p.join(' › ');s+=' · '+(c.category!=='all categories'?c.category:c.category_manager!=='everyone'?c.category_manager+"'s categories":'All categories');if(c.open_popup)s+=` · Pop-up open: ${c.open_popup.replace(/^[a-z]+:\s*/,'')}`;return s;}
function askFmt(t){
  const L=esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').split('\n');let h='',ul=false;
  for(const l of L){const m=l.match(/^\s*[-•]\s+(.*)$/);if(m){if(!ul){h+='<ul>';ul=true;}h+=`<li>${m[1]}</li>`;}else{if(ul){h+='</ul>';ul=false;}if(l.trim())h+=`<p>${l}</p>`;}}
  return h+(ul?'</ul>':'');
}
const ASK_HUB={today:['Today',''],'orders.open':['Orders','Open orders'],'sales.reps':['Sales','Reps'],'sales.stores':['Sales','Stores'],'sales.prod':['Sales','Products'],'sales.pnt':['Sales','Penetration'],'stock.all':['Stock','All products'],'stock.low':['Stock','Reorder'],'stock.slow':['Stock','Excess stock'],'margin.gp':['GP margin & returns','Margin'],'margin.ret':['GP margin & returns','Returns'],'margin.give':['GP margin & returns','Giveaways']};
function askLinkBtn(id){
  if(id.startsWith('hub:')){const k=id.slice(4),h=ASK_HUB[k];if(!h)return'';return`<button type="button" class="alk" data-asklink="${k}"><span>↗ ${h[1]?h[0]+' › '+h[1]:h[0]}</span><small>in this hub</small></button>`;}
  const e=ASK_EXT[id.slice(4)];if(!e)return'';
  return`<button type="button" class="alk out" data-asklink="${id}"><span>${e[1]} ↗</span><small>outside the hub</small></button>`;
}
function askRender(){
  let root=document.getElementById('askRoot');
  if(!root){root=document.createElement('div');root.id='askRoot';document.body.appendChild(root);}
  document.body.classList.toggle('askon',!!AK.open);
  if(!D||ERR){root.innerHTML='';return;}
  const val=AK.pre;
  if(!AK.open){root.innerHTML=`<button type="button" class="adf" data-askopen="1" aria-label="Ask DFL"><img src="/icon-192x192.png" alt=""><span class="sep"></span><b>Ask DFL</b></button>`;return;}
  const vk=viewKey(),kd=askKind(),chips=AK.msgs.length?[]:(kd?[`What does this ${kd==='item'?'pop-up':kd+' pop-up'} show?`,'What should I look at first?',...(ASK_CHIPS[vk]||[]).slice(0,1)]:(ASK_CHIPS[vk]||ASK_CHIPS.today));
  const last=AK.msgs[AK.msgs.length-1],fu=last&&last.role==='assistant'&&last.followups&&!AK.busy?last.followups:chips;
  const body=AK.msgs.length?AK.msgs.map(m=>m.role==='user'?`<div class="me">${esc(m.content)}</div>`:`<div class="ai${m.err?' er':''}">${askFmt(m.content)}${m.links&&m.links.length?`<div class="lk">${m.links.map(askLinkBtn).join('')}</div>`:''}</div>`).join(''):
    `<div class="ai"><p>Hi. Ask me where something is in this dashboard, or what something you are looking at means. I can take you straight there.</p><p class="sm">I explain the dashboard, not the numbers. For a question about the sales data itself, the full Ask DFL page can look it up.</p></div>`;
  root.innerHTML=`<div class="adp" role="dialog" aria-label="Ask DFL"><div class="h"><img class="lgi" src="/icon-192x192.png" alt=""><span class="sep"></span><div><b>Ask DFL</b><small>Help with this dashboard</small></div>${AK.msgs.length?'<button type="button" class="nw" data-asknew="1" title="Start a new chat">New chat</button>':''}<button type="button" class="x" data-askclose="1" aria-label="Close">✕</button></div>
   <div class="ctx">Looking at: <b>${esc(askLine())}</b></div>
   <div class="bd" id="askBd">${body}${AK.busy?'<div class="ai typ"><span></span><span></span><span></span></div>':''}${fu&&fu.length?`<div class="sg">${fu.map(q=>`<button type="button" data-askq="${esc(q)}">${esc(q)}</button>`).join('')}</div>`:''}</div>
   <form class="in" data-askform="1"><textarea id="askIn" rows="2" placeholder="Ask where something is, or what it means…" maxlength="1000">${esc(val)}</textarea><button type="submit" ${AK.busy?'disabled':''} aria-label="Send">➤</button></form>
   <div class="ft"><a class="full" href="/ask.html" target="_blank" rel="noopener">Open the full Ask DFL ↗</a><span>For questions about the sales data itself. Its numbers can differ slightly from this dashboard.</span></div></div>`;
  const bd=document.getElementById('askBd');if(bd)bd.scrollTop=bd.scrollHeight;
  const inp=document.getElementById('askIn');if(inp&&inp.value){inp.style.height='auto';inp.style.height=Math.min(140,inp.scrollHeight)+'px';}
  if(inp&&AK.focus){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);AK.focus=false;}
}
async function askSend(q){
  q=String(q||'').trim();if(!q||AK.busy)return;
  const history=AK.msgs.filter(m=>!m.err).map(m=>({role:m.role,content:m.content}));
  AK.msgs.push({role:'user',content:q});AK.busy=true;AK.pre='';AK.focus=true;askRender();
  try{
    const h=await authHdr(),r=await fetch(SB+'/functions/v1/cmd-help',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({question:q,context:askCtx(),history})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok||j.error)AK.msgs.push({role:'assistant',err:1,content:j.error||'Sorry, that did not work. Please try again.'});
    else AK.msgs.push({role:'assistant',content:j.answer,links:j.links,followups:j.followups});
  }catch(e){AK.msgs.push({role:'assistant',err:1,content:'I could not reach the help service. Check your connection and try again.'});}
  AK.busy=false;AK.focus=true;askRender();
}
/* the "Ask about this …" button under Send to rep / Copy as text in pop-ups */
function askDecorate(){
  askRender();
  const kd=askKind();document.querySelectorAll('.mback .askthis').forEach(n=>n.remove());
  if(!kd)return;const b=document.querySelector('.mback .xbtns');if(!b)return;
  b.insertAdjacentHTML('afterend',`<div class="askthis"><button type="button" class="lnk big ghostl" data-askthis="${kd}"><i>✦</i>Ask about this ${kd==='item'?'pop-up':kd}</button></div>`);
}
function askOpen(pre){AK.open=true;if(pre!=null)AK.pre=pre;AK.focus=true;askRender();}
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-askopen],[data-askclose],[data-asknew],[data-askq],[data-asklink],[data-askthis]');if(!b)return;
  e.stopPropagation();e.preventDefault();const d=b.dataset;
  if(d.askopen!=null){askOpen();return;}
  if(d.askclose!=null){AK.open=false;askRender();return;}
  if(d.asknew!=null){AK.msgs=[];AK.pre='';AK.focus=true;askRender();return;}
  if(d.askq!=null){askSend(d.askq);return;}
  if(d.askthis!=null){askOpen('');return;}
  if(d.asklink!=null){const id=d.asklink;
    if(id.startsWith('ext:')){const e2=ASK_EXT[id.slice(4)];let u=e2[0];const m=String(UI.modal||'').split('|');if(id==='ext:customer'&&(m[0]==='st'||m[0]==='sc')&&m[1])u+='?id='+encodeURIComponent(m[1]);window.open(u,'_blank','noopener');return;}
    const[t,s]=id.includes('.')?id.split('.'):[id,''];AK.open=false;jump(t,s||undefined);askRender();return;}
},true);
document.addEventListener('submit',e=>{if(e.target.dataset&&e.target.dataset.askform){e.preventDefault();const i=document.getElementById('askIn');askSend(i?i.value:'');}});
document.addEventListener('keydown',e=>{
  if(e.target&&e.target.id==='askIn'){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();askSend(e.target.value);}e.stopPropagation();return;}
  if(e.key==='Escape'&&AK.open&&!UI.modal){AK.open=false;askRender();}
},true);
document.addEventListener('input',e=>{if(e.target&&e.target.id==='askIn'){AK.pre=e.target.value;e.target.style.height='auto';e.target.style.height=Math.min(140,e.target.scrollHeight)+'px';}});
