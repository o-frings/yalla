import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const theme=process.argv[3]||'light'; const s=await boot(process.argv[2],{theme});
await s.pg.evaluate(()=>{ showTab('me'); window.scrollTo(0,0); }); await s.pg.waitForTimeout(500);
const a=await s.pg.evaluate(()=>{ const b=$("meBody"); const r=b.getBoundingClientRect(); return {svg:!!b.querySelector('svg'), tinted:[...b.querySelectorAll('path')].filter(p=>{const f=p.getAttribute('fill')||'';return f.startsWith('#');}).length, top:r.top, txt:b.textContent}; });
ok('the avatar sits at the top of Me with tinted muscles', a.svg && a.tinted>0 && a.top<400, a);
await s.pg.screenshot({path:'avatar-'+theme+'.png'});
// wait for the card's caption before tapping it (a slow runner can still be drawing the card)
await s.pg.locator('#meBody .avh').waitFor({state:'visible',timeout:20000}); await s.pg.locator('#meBody .avh').tap({timeout:20000}); await s.pg.waitForTimeout(500);
ok('tapping the avatar opens the body view (muscle balance without WebGL)', await s.pg.evaluate(()=>$("sheetBody").classList.contains("show")||$("sheetMus").classList.contains("show")));
await s.pg.evaluate(async()=>{ closeBodyView(); closeSheet("Mus"); settings.sex="female"; settings.heightCm=165; await sset("settings",settings); renderDash(); }); await s.pg.waitForTimeout(300);
ok('drawn to her once her details are set', await s.pg.evaluate(()=>{ const a=$("avAdjust"); return /Shaped to your height/.test($("meBody").textContent)||(!!a&&/shaped to you/.test(a.getAttribute('aria-label'))); }));
await s.pg.screenshot({path:'avatar-f-'+theme+'.png'});
await s.pg.evaluate(()=>{ const b=$("avMeasure")||$("avAdjust"); b.click(); }); await s.pg.waitForTimeout(600); await s.pg.evaluate(()=>{ const t=$("bvTape"); if(bvOpen&&t) t.click(); }); await s.pg.waitForTimeout(500);
ok('the button opens the tape sheet', await s.pg.evaluate(()=>$("sheetMeasure").classList.contains("show")));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
