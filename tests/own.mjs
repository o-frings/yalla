import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
// a woman with long thighs for her torso: her figure, the own-body note and the squat tip
await s.pg.evaluate(async()=>{ settings.sex="female"; settings.heightCm=170; await sset("settings",settings);
  measures=[{d:Date.now(),site:"sit",v:84},{d:Date.now(),site:"waist",v:72},{d:Date.now(),site:"hips",v:100}]; await sset("measures",measures); renderDash(); openInfo('Back Squat'); });
await s.pg.waitForTimeout(1500);
const st=await s.pg.evaluate(()=>({own:FIG.own, tip:(document.querySelector('#infoFig .exfig-tip')||{}).textContent||"", note:!!document.querySelector('#infoFig .exfig-own'), seg:Object.assign({},FIG._seg), bk:Object.assign({},FIG._bk)}));
ok('her own body is drawn and labelled', st.own && st.note, st);
ok('long thighs for the torso bring the squat tip', /heel lift/.test(st.tip), st.tip);
await s.pg.screenshot({path:'own-squat.png'});
await s.pg.evaluate(()=>{ closeSheet('Info'); openInfo('Pull-Up'); }); await s.pg.waitForTimeout(1200); await s.pg.screenshot({path:'own-pull.png'});
// the reference man: no note, no tip
await s.pg.evaluate(async()=>{ closeSheet('Info'); settings.sex="male"; settings.heightCm=null; await sset("settings",settings); measures=[]; await sset("measures",measures); renderDash(); openInfo('Back Squat'); });
await s.pg.waitForTimeout(900);
ok('the reference man has no note or tip', await s.pg.evaluate(()=>!FIG.own && !document.querySelector('#infoFig .exfig-tip') && !document.querySelector('#infoFig .exfig-own')));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
