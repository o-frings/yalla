import { boot } from './lib.mjs';
// A free workout suggests exercises to add: a few, each for a different muscle group, picked by what is behind in the
// history less what this session has already worked; each has versions for the equipment at hand (↻), and the
// suggestions follow the equipment level
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{}), pg=s.pg;
await pg.evaluate(()=>{ showTab('workout'); setStartMode('free'); }); await pg.waitForTimeout(500);
ok('a free workout has one Add exercise button and no separate Suggest button', await pg.evaluate(()=>!!$("addExBtn")&&!document.getElementById("suggExBtn")));
await pg.evaluate(()=>$("addExBtn").click()); await pg.waitForTimeout(400);
const a=await pg.evaluate(()=>{ const hd=$("addSuggHd"); if(!hd) return {none:true}; const rows=[]; for(let n=hd.nextElementSibling;n&&n.classList.contains('exrow');n=n.nextElementSibling) rows.push(n);
  return {first:$("addList").firstElementChild===hd, n:rows.length, names:rows.map(r=>r.dataset.ex), mus:rows.map(r=>muscleFor(r.dataset.ex)[0]), why:rows.map(r=>(r.querySelector('.meta')||{}).textContent||''), swaps:rows.map(r=>!!r.querySelector('.spswap'))}; });
ok('the Add sheet opens with three suggestions leading the list', !a.none && a.first && a.n===3, a);
ok('each suggestion is for a different muscle and says why', a.n===3 && new Set(a.mus).size===3 && a.why.every(w=>/slipping|stalled|ready to grow/.test(w)), a);
// the ↻ steps through versions of the same muscle
const b=await pg.evaluate(()=>{ const hd=$("addSuggHd"), r=hd.nextElementSibling, n0=r.dataset.ex, m0=muscleFor(n0)[0], btn=r.querySelector('.spswap'); if(!btn) return {noSwap:true};
  btn.click(); const r2=hd.nextElementSibling; return {n0, n1:r2.dataset.ex, m0, m1:muscleFor(r2.dataset.ex)[0], meta:(r2.querySelector('.meta')||{}).textContent}; });
ok('↻ shows another version for the same muscle', !b.noSwap && b.n1!==b.n0 && b.m1===b.m0 && /· 2 of /.test(b.meta), b);
// adding one: it joins the workout, and the next suggestions leave that muscle for later
const c=await pg.evaluate(async()=>{ const hd=$("addSuggHd"), r=hd.nextElementSibling, n=r.dataset.ex; r.querySelector('.info').click(); await new Promise(x=>setTimeout(x,300));
  const inW=[...document.querySelectorAll('#exlist .group[data-ex]')].some(g=>g.dataset.ex===n); openAdd('free'); await new Promise(x=>setTimeout(x,200));
  const hd2=$("addSuggHd"), names=[]; for(let q=hd2.nextElementSibling;q&&q.classList.contains('exrow');q=q.nextElementSibling) names.push(q.dataset.ex); return {n, inW, names}; });
ok('a suggestion added joins the workout and is not suggested again', c.inW && !c.names.includes(c.n), c);
// the equipment level changes the suggestions to what that equipment allows
const d=await pg.evaluate(async()=>{ const s=[...document.querySelectorAll('#addLevelSeg .s')].find(x=>x.dataset.lv!=="gym"); if(!s) return {noSeg:true}; s.click(); await new Promise(x=>setTimeout(x,200));
  const hd=$("addSuggHd"), names=[]; for(let q=hd&&hd.nextElementSibling;q&&q.classList.contains('exrow');q=q.nextElementSibling) names.push(q.dataset.ex); return {lv:s.dataset.lv, names, allowed:names.every(n=>levelAllows(n))}; });
ok('the suggestions follow the equipment level', d.noSeg || (d.names.length>0 && d.allowed), d);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
