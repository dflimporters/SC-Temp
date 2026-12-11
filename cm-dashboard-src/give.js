/* ===== GP margin & returns > Giveaways ===== */
const GV_COL='#3B4FB0';
const GV_TYPES=[['Promotion','Promotions and tastings','#1E8CA3'],['Customer appreciation','Gifts to customers','#7A4BC4'],['Sales samples','Samples for the sales team','#1A8F4C'],['Donations','Churches, schools, charities','#C47A1A']];
const gvPc=(a,b)=>b>0?(a>=b?'+':'−')+Math.abs(Math.round((a/b-1)*100))+'%':null;
function vGive(){
  const rows=D.give||[];
  if(!rows.length)return`<div class="hcard sal xpage" style="--acc:${GV_COL}">${omHead(GV_COL,'orders','Giveaways','Promotions, customer appreciation, sales samples and donations.')}<p class="mtxt" style="padding:18px 22px">No giveaway data yet. It appears after the next data refresh.</p></div>`;
  const full=S.cat==='All'&&S.mgr==='All',cats=scopeCats(),cs=new Set(cats);
  const inS=r=>full||cs.has(r.c);
  const tot=full?rows.find(r=>r.typ==='*'&&r.c==='*'):null;
  const catRows=rows.filter(r=>r.typ==='*'&&r.c!=='*'&&inS(r));
  const sum=(arr,f)=>arr.reduce((t,r)=>t+N(r[f]),0);
  const A=full?N(tot&&tot.ytd):sum(catRows,'ytd'),B=full?N(tot&&tot.lytd):sum(catRows,'lytd'),GPv=full?N(tot&&tot.gp_ytd):sum(catRows,'gp_ytd');
  const inv=full?N(tot&&tot.inv_ytd):sum(catRows,'inv_ytd');
  const allCats=full?[...D.mon.keys()]:cats,sales=sumMon(allCats,ytdYms(D.curY,D.curM),'rev');
  const typeCard=([t,blurb,col])=>{
    const r=full?rows.find(x=>x.typ===t&&x.c==='*'):null,rs=rows.filter(x=>x.typ===t&&x.c!=='*'&&inS(x));
    const a=full?N(r&&r.ytd):sum(rs,'ytd'),b=full?N(r&&r.lytd):sum(rs,'lytd'),m=full?N(r&&r.mtd):sum(rs,'mtd'),pc=gvPc(a,b);
    return`<div class="gvc" style="background:${col}"><small>${t}</small><b>${J(a)}</b><div>${b>0?`${pc} on last year (${J(b)})`:'none last year'}</div><div>This month ${m?J(m):'–'}</div><p>${blurb}</p></div>`;};
  const catTotal=c=>sumMon([c],ytdYms(D.curY,D.curM),'rev');
  let list=catRows.filter(r=>N(r.ytd)!==0||N(r.lytd)!==0).map(r=>({c:r.c,cm:cmOf(r.c),a:N(r.ytd),b:N(r.lytd),q:N(r.qty_ytd),qb:N(r.qty_lytd),np:N(r.np),cost:N(r.ytd)-N(r.gp_ytd),share:div(N(r.ytd),catTotal(r.c))}));
  const DEF={k:'a',d:-1},sorted=sortRows(list,'gv',DEF,(x,k)=>({c:lc(x.c),a:x.a,b:x.b,q:x.q,np:x.np,sh:x.share==null?-1:x.share,cost:x.cost})[k]);
  const th=(k,l,n)=>`<span class="${n?'n':''}">${xth('gv',k,l,DEF,n)}</span>`;
  const hdr=`<div class="xr xr2gv h">${th('c','Category')}${th('a','Given away',1)}${th('b','Last year',1)}${th('q','Cases',1)}${th('np','Products',1)}${th('sh','Share of sales',1)}${th('cost','Cost to us',1)}</div>`;
  const chg=(a,b)=>{const p=gvPc(a,b);return p?`<small class="${a>=b?'up':'dn'}">${p}</small>`:'';};
  const row=x=>`<div class="xr xr2gv"><span class="nm"><b>${esc(x.c)}</b><small>${esc(x.cm)}</small></span><span class="n"><b>${J(x.a)}</b>${chg(x.a,x.b)}</span><span class="n">${J(x.b)}</span><span class="n"><b>${NF(x.q)}</b>${chg(x.q,x.qb)}${x.qb>0?`<small class="g">on ${NF(x.qb)}</small>`:''}</span><span class="n">${x.np}</span><span class="n">${x.share==null?'–':(x.share*100).toFixed(2)+'%'}</span><span class="n">${J(x.cost)}</span></div>`;
  const pcT=gvPc(A,B);
  return`<div class="hcard sal xpage" style="--acc:${GV_COL}">${omHead(GV_COL,'orders','Giveaways','Promotions, customer appreciation, sales samples and donations. These are kept out of the below-cost margin lists so the real price problems stand out. '+esc(scopeName())+'.')}
   <div class="xbox" style="margin-bottom:0">${omBanner(GV_COL,'GV','Giveaways',esc(scopeName()),[['Given away this year',J(A),pcT?`${pcT} on last year`:'none last year'],['Cost to us',J(A-GPv),'what the stock cost'],['Invoices',NF(inv),full?'raised this year':'in these categories'],['Share of all sales',sales?((A/sales)*100).toFixed(2)+'%':'–','of '+J(sales)]])}</div>
   <div class="gvg">${GV_TYPES.map(typeCard).join('')}</div>
   <div class="xbox" style="margin-top:4px"><div class="xvh" style="--cc:#5A6A8A"><span class="vi">GV</span><div><h3>By category</h3><p>Where the giveaways come from. Cases are year to date against the same days last year.</p></div></div><div class="xscroll">${hdr}${sorted.length?sorted.map(row).join(''):'<div class="xr"><span>No giveaways in these categories.</span></div>'}</div><p class="xnote" style="padding:10px 20px">Giveaways are invoices raised to the PROMOTION, CUSTOMER APPRECIATION, SALES SAMPLES and DONATIONS accounts (and their DTT twins). Acumatica does not record who received each one as a customer, only a free-text note on the invoice, so the number of customers is not available. Cost to us is what the stock cost. The share is of the category's total sales this year.</p></div></div>`;
}
