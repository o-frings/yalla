import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const theme=process.argv[3]||'light';
const s=await boot(process.argv[2],{theme});
await s.pg.evaluate(async()=>{ settings.sex="male"; settings.heightCm=180; await sset("settings",settings); showTab('me'); renderDash(); });
await s.pg.waitForTimeout(400);
ok('Body card shows the tape row', await s.pg.evaluate(()=>$("measureRowTxt").textContent==="Add tape measurements"));
await s.pg.locator('#measureRow').scrollIntoViewIfNeeded(); await s.pg.locator('#measureRow').tap(); await s.pg.waitForTimeout(500);
ok('row opens the sheet', await s.pg.evaluate(()=>$("sheetMeasure").classList.contains("show")));
const add=async(site,v)=>{ await s.pg.locator('details.msite[data-site="'+site+'"] > summary').tap(); await s.pg.waitForTimeout(150);
  await s.pg.locator('details.msite[data-site="'+site+'"] .min').fill(String(v)); await s.pg.locator('details.msite[data-site="'+site+'"] .msave').tap(); await s.pg.waitForTimeout(200); };
await add('waist',86); await add('neck',39); await add('hips',98);
await s.pg.evaluate(async()=>{ measures.unshift({d:Date.now()-60*86400000,site:"waist",v:89}); measures.sort((a,b)=>a.d-b.d); await sset("measures",measures); renderMeasure(); renderMeasureRow(); });
await s.pg.waitForTimeout(200);
const st=await s.pg.evaluate(()=>({row:$("measureRowTxt").textContent, sum:[...document.querySelectorAll('#measureBody .msum-cap')].map(e=>e.textContent), whtr:waistToHeight(), bf:navyBodyFat(), n:measures.length}));
ok('waist line, ratio to height and trend', /Waist 86 cm · 0.48 of your height/.test(st.row) && st.sum.some(t=>/Down 3 cm/.test(t)) && st.sum.some(t=>/0.48 of your height: under half/.test(t)), st);
// Navy check by hand: men 86.010*log10((86-39)/2.54) - 70.041*log10(180/2.54) + 36.76
const hand=86.010*Math.log10((86-39)/2.54)-70.041*Math.log10(180/2.54)+36.76;
ok('body-fat range from the Navy equation (±4)', st.bf && Math.abs(st.bf.mid-hand)<1e-9 && st.sum.some(t=>t.includes('about '+Math.round(hand-4)+'–'+Math.round(hand+4)+'%')), {bf:st.bf,hand});
ok('out-of-range value refused', await s.pg.evaluate(async()=>{ const r=await saveMeasure("waist","12"); return r===false && measures.filter(m=>m.site==="waist").length===2; }));
ok('kept in backups', await s.pg.evaluate(async()=>{ const g=await gatherData(); return Array.isArray(g.data.measures) && g.data.measures.length===4; }));
await s.pg.screenshot({path:'meas-'+theme+'.png'});
// delete one entry through its button and the confirm
await s.pg.locator('details.msite[data-site="hips"] .mdel').first().tap(); await s.pg.waitForTimeout(300);
const btn=s.pg.locator('button',{hasText:/^Delete$/}).last(); if(await btn.count()) { await btn.tap(); await s.pg.waitForTimeout(300); }
ok('an entry can be deleted', await s.pg.evaluate(()=>measures.filter(m=>m.site==="hips").length===0), await s.pg.evaluate(()=>measures));
// survives a reload
await s.pg.reload(); await s.pg.waitForTimeout(1800);
ok('measurements survive a reload', await s.pg.evaluate(()=>measures.length===3));
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
