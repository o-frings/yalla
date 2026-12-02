import { boot } from './lib.mjs';
// The workout's "This session" card shows the session as a chart or on the person's 3D body (Chart / Body); the choice
// is kept in settings, and the one 3D view goes to the card on screen (the session card on Workout, the Me card on Me)
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{}), pg=s.pg;
const logOne=()=>pg.evaluate(async()=>{ const g=document.querySelector('#exlist .group[data-ex]'); const r=g.querySelector('.setrow:not(.warm)');
  const a=r.querySelector('.w'),b=r.querySelector('.r'); a.value='60'; a.dispatchEvent(new Event('input',{bubbles:true})); b.value='8'; b.dispatchEvent(new Event('input',{bubbles:true})); b.dispatchEvent(new Event('change',{bubbles:true}));
  await new Promise(r=>setTimeout(r,200)); renderSessionRose(); });
await pg.evaluate(()=>showTab('workout')); await pg.waitForTimeout(500); await logOne();
const a=await pg.evaluate(()=>({card:$("sessRose").style.display!=="none", chart:!$("sessRoseCv").hidden, body:!$("sessBody").hidden, on:[...document.querySelectorAll('#sessView .s')].map(o=>o.classList.contains('active'))}));
ok('the session card shows the chart by default, with the Chart / Body switch', a.card && a.chart && !a.body && a.on[0] && !a.on[1], a);
await pg.locator('#sessView .s[data-v="body"]').click(); await pg.waitForTimeout(2500);
const b=await pg.evaluate(()=>{ const c=$("sessBody").querySelector('canvas'); return {chart:getComputedStyle($("sessRoseCv")).display!=="none", body:!$("sessBody").hidden, canvas:!!c, on3d:!!c&&AV3._on(c), kept:settings.sessView}; });
ok('Body shows the session on the 3D body in place of the chart, and the choice is saved', !b.chart && b.body && b.canvas && b.on3d && b.kept==="body", b);
await pg.evaluate(()=>showTab('me')); await pg.waitForTimeout(1500);
const c=await pg.evaluate(()=>AV3._on(document.querySelector('#meBody canvas')));
ok('on Me, the Me card has the 3D body', c, c);
await pg.evaluate(()=>showTab('workout')); await pg.waitForTimeout(1500);
const d=await pg.evaluate(()=>AV3._on($("sessBody").querySelector('canvas')));
ok('back on Workout, the session card takes it back', d, d);
// saved: the stored settings carry the choice (a reload in this harness re-seeds storage, so the store is read)
const e=await pg.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem('settings')).sessView; }catch(_){ return null; } });
ok('the choice is saved with the settings, so it stays', e==="body", e);
await pg.locator('#sessView .s[data-v="rose"]').click(); await pg.waitForTimeout(300);
const f=await pg.evaluate(()=>({kept:settings.sessView, chart:!$("sessRoseCv").hidden, body:!$("sessBody").hidden}));
ok('Chart switches back', f.kept==="rose" && f.chart && !f.body, f);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
