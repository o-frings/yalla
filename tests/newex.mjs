import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2]);
const r=await s.pg.evaluate(()=>{
  const T=n=>isTimed(n), V=(n,w,r)=>setVol(n,w,r);
  return { timed:{pinch:T('Plate Pinch'),bear:T('Bear Crawl'),ropes:T('Battle Ropes'),taps:T('Plank Shoulder Taps'),plank:T('Plank'),crunch:T('Crunch')},
    vol:{pinch:V('Plate Pinch','20','30'),ropes:V('Battle Ropes','','30'),crunch:V('Crunch','','20'),hspu:V('Handstand Push-Up','','5'),curl:V('Dumbbell Curl','14','10'),wall:V('Wall Push-Up','','15'),pushup:V('Push-Ups','','15')},
    bwf:{crunch:bwLoadFrac('Crunch'),heel:bwLoadFrac('Heel Touches'),fire:bwLoadFrac('Fire Hydrant'),burpee:bwLoadFrac('Burpee'),neg:bwLoadFrac('Negative Pull-Up')},
    rot:isRotational('Hanging Windshield Wipers'), gv:{sled:gymVariable('Sled Push'),monster:gymVariable('Monster Walk'),ext:gymVariable('Cable External Rotation')},
    kick:equipFor('Triceps Kickback').label, abd:equipFor('Hip Abduction').label, oldGlute:equipFor('Glute Kickback').label };
});
ok('timed: pinch, bear crawl, ropes in seconds; shoulder taps in reps', r.timed.pinch&&r.timed.bear&&r.timed.ropes&&!r.timed.taps&&r.timed.plank&&!r.timed.crunch, r.timed);
ok('volume: plate pinch counts the plate only; ropes count nothing', r.vol.pinch===200 && r.vol.ropes===0, r.vol);
ok('volume: bodyweight shares sensible', r.vol.crunch>0 && r.vol.crunch<r.vol.pushup && r.vol.wall<r.vol.pushup && r.vol.hspu>0, r.vol);
ok('bodyweight fractions', r.bwf.crunch===0.18 && r.bwf.heel===0.18 && r.bwf.fire===0.12 && r.bwf.neg===1, r.bwf);
ok('windshield wipers count as rotation', r.rot);
ok('sled and band walks are not gym-variable; cable rotation is', !r.gv.sled && !r.gv.monster && r.gv.ext, r.gv);
ok('labels fixed; cable glute kickback unchanged', r.kick==='Free weights' && r.abd==='Machine' && r.oldGlute==='Cable / band', r);
// UI: search + info sheet + filters
await s.pg.evaluate(()=>{ showTab('workout'); openAdd('plan'); }); await s.pg.waitForTimeout(500);
await s.pg.locator('#addSearch').fill('dumbbell curl'); await s.pg.waitForTimeout(200);
const hits=await s.pg.evaluate(()=>[...document.querySelectorAll('#addList .exrow .nm')].map(e=>e.textContent.trim()));
ok('search finds Dumbbell Curl', hits.includes('Dumbbell Curl'), hits.slice(0,6));
await s.pg.locator('#addSearch').fill(''); await s.pg.waitForTimeout(150);
await s.pg.locator('#addLevelSeg .s[data-lv="none"]').tap(); await s.pg.waitForTimeout(200);
const none=await s.pg.evaluate(()=>[...document.querySelectorAll('#addList .exrow .nm')].map(e=>e.textContent.trim()));
ok('No equipment shows Crunch, Wall Push-Up, Handstand Push-Up; hides Ring Dip, Muscle-Up', ['Crunch','Wall Push-Up','Handstand Push-Up','Reverse Nordic'].every(n=>none.includes(n)) && !none.includes('Ring Dip') && !none.includes('Muscle-Up'), none.length);
await s.pg.locator('#addLevelSeg .s[data-lv="park"]').tap(); await s.pg.waitForTimeout(200);
const park=await s.pg.evaluate(()=>[...document.querySelectorAll('#addList .exrow .nm')].map(e=>e.textContent.trim()));
ok('Park adds Ring Dip, Muscle-Up, Negative Pull-Up', ['Ring Dip','Muscle-Up','Negative Pull-Up','Dragon Flag'].every(n=>park.includes(n)), park.length);
await s.pg.evaluate(()=>{ closeSheet('Add'); openInfo('JM Press'); }); await s.pg.waitForTimeout(500);
const info=await s.pg.evaluate(()=>({t:document.getElementById('infoTitle').textContent, why:document.getElementById('infoWhy').textContent, cues:document.querySelectorAll('#infoCues li').length, donts:document.querySelectorAll('#infoDonts li').length, rate:document.querySelector('#infoRate .hnum').textContent, area:document.getElementById('infoArea').textContent}));
ok('info sheet: JM Press shows why, cues, mistakes, rating, triceps', info.cues===3 && info.donts===2 && info.rate.startsWith('4') && /Triceps/.test(info.area) && info.why.length>20, info);
await s.pg.screenshot({path:'info-jm.png'});
// add one to a plan and log a set
await s.pg.evaluate(()=>{ closeSheet('Info'); addPlanExercise('Plate Pinch'); addPlanExercise('Crunch'); }); await s.pg.waitForTimeout(600);
const rows=await s.pg.evaluate(()=>{ const g=[...document.querySelectorAll('#exlist .group')].find(x=>x.dataset.ex==='Plate Pinch'); return g? {hold:!!g.querySelector('.holdbtn'), n:g.querySelectorAll('.setrow').length} : null; });
ok('Plate Pinch card logs with the hold timer', rows && rows.hold, rows);
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
