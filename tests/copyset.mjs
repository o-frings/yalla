import { boot } from './lib.mjs';
// Tapping a logged set's volume copies it to the next set: the copied set must show done, and the exercise's tally
// count it (all sets logged: the tally is marked finished), the same as typing the numbers would
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{}), pg=s.pg;
await pg.evaluate(()=>showTab('workout')); await pg.waitForTimeout(500);
const r=await pg.evaluate(async()=>{ const g=document.querySelector('#exlist .group[data-ex]'); if(!g) return {none:true};
  const rows=()=>[...g.querySelectorAll('.setrow')].filter(x=>!x.classList.contains('warm'));
  // leave exactly two working sets, so copying the first into the second finishes the exercise
  while(rows().length>2){ const x=rows()[rows().length-1]; x.remove(); }
  const fill=(row,w,rp)=>{ const a=row.querySelector('.w'),b=row.querySelector('.r'); if(a){ a.value=w; a.dispatchEvent(new Event('input',{bubbles:true})); } if(b){ b.value=rp; b.dispatchEvent(new Event('input',{bubbles:true})); } };
  rows().forEach(x=>fill(x,'',''));
  fill(rows()[0],'60','8'); await new Promise(r=>setTimeout(r,100));
  const before={done2:rows()[1].classList.contains('done'),tally:(g.querySelector('.setcount')||{}).textContent};
  rows()[0].querySelector('.vol').click(); await new Promise(r=>setTimeout(r,200));
  const t=g.querySelector('.setcount');
  return {before,done2:rows()[1].classList.contains('done'),w2:rows()[1].querySelector('.w').value,tally:t&&t.textContent,all:!!(t&&t.classList.contains('all'))}; });
ok('copying a set fills the next one with its numbers', !r.none && r.w2==='60', r);
ok('the copied set shows done', r.done2 && !r.before.done2, r);
ok('the exercise tally counts it and shows the exercise finished', r.tally==='2/2' && r.all, r);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
