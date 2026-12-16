/* ===== phone layout helpers =====
   Everything here is only visible at 760px and narrower (the CSS hides it elsewhere), so laptop and desktop screens are unchanged.
   - every table row gets its column names (data-l) so it can be drawn as a card
   - every table gets a "Sort by" picker, because the column headings are hidden on a phone
   - a "Filters" chip row replaces the two stacked drop-downs in the header */
function mobDecorate(){
  document.querySelectorAll('.xr.h,.xcat.h,.xcu.h,.xpr.h,.xsp.h').forEach(h=>{
    const cls=[...h.classList].filter(c=>c!=='h');
    const labels=[...h.children].map(c=>{const t=c.querySelector('.xth'),src=(t||c).cloneNode(true);src.querySelectorAll('i').forEach(i=>i.remove());return(src.textContent||'').trim();});
    let n=h.nextElementSibling;
    while(n&&!n.classList.contains('h')&&cls.every(c=>n.classList.contains(c))){[...n.children].forEach((c,i)=>{if(labels[i])c.dataset.l=labels[i];});n=n.nextElementSibling;}
    const prev=h.previousElementSibling,btns=[...h.querySelectorAll('.xth')];
    if(btns.length&&!(prev&&prev.classList.contains('msort'))){
      const d=document.createElement('div');d.className='msort';
      d.innerHTML=`<label>Sort by<select aria-label="Sort by">${btns.map((b,i)=>{const t=b.cloneNode(true);t.querySelectorAll('i').forEach(x=>x.remove());return`<option value="${i}" ${b.classList.contains('on')?'selected':''}>${esc((t.textContent||'').trim())}</option>`;}).join('')}</select></label>`;
      d.querySelector('select').addEventListener('change',e=>btns[+e.target.value].click());
      h.parentNode.insertBefore(d,h);
    }
  });
  const f=document.getElementById('mfrow');
  if(f&&D)f.innerHTML=`<button type="button" class="mfb ${document.body.classList.contains('mfopen')?'on':''}" data-mfilt="1">⚙ Filters</button><span>${S.mgr==='All'?'Everyone':esc(S.mgr)}</span><span>${S.cat==='All'?'All categories':esc(S.cat)}</span>`;
}
