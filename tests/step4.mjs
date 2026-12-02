import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const theme=process.argv[3]||'light'; const s=await boot(process.argv[2],{theme});
const z=await s.pg.evaluate(async()=>{ settings.age=30; const D=86400000,t=Date.now(); const out={};
  measures=[]; out.noRest=[110,120,140,160,175].map(zoneFromHr);
  measures=[{d:t-60*D,site:"rhr",v:64},{d:t-D,site:"rhr",v:60}]; out.rest=[110,120,140,160,175].map(zoneFromHr);
  measures=[{d:t-400*D,site:"rhr",v:60}]; out.old=zoneFromHr(120); return out; });
// age 30: max 187. Without rest: 110/187=.59 z1, 120=.64 z2, 140=.75 z3, 160=.86 z4, 175=.94 z5.
// With rest 60 (reserve 127): 110→.39 z2, 120→.47 z2, 140→.63 z3, 160→.79 z4, 175→.91 z5.
ok('zones by %HRmax without a resting heart rate', z.noRest.join()==="z1,z2,z3,z4,z5", z.noRest);
ok('zones by heart-rate reserve with one (Karvonen)', z.rest.join()==="z2,z2,z3,z4,z5", z.rest);
ok('a resting heart rate older than six months is not used', z.old==="z2", z.old);
await s.pg.evaluate(async()=>{ const D=86400000,t=Date.now(); measures=[{d:t-60*D,site:"rhr",v:64},{d:t-D,site:"rhr",v:60}]; await sset("measures",measures);
  extlog.push({d:t-2*D,kind:"cardio",name:"Running",mins:70,zone:"z2"},{d:t-4*D,kind:"cardio",name:"Running",mins:45,zone:"z3"}); await sset("extlog",extlog); renderDash(); openCardioDetail(); });
await s.pg.waitForTimeout(600);
const line=await s.pg.evaluate(()=>(document.querySelector('#cdcSummary .cdrest')||{}).textContent||"");
ok('the cardio sheet shows the resting heart rate and its trend', /Resting heart rate 60 bpm · down 4 since/.test(line) && /heart-rate reserve/.test(line), line);
await s.pg.evaluate(()=>{ closeSheet('Cardio'); openMuscles(); }); await s.pg.waitForTimeout(500);
await s.pg.locator('#musMap [data-mode="cardio"]').tap(); await s.pg.waitForTimeout(300);
const hc=await s.pg.evaluate(()=>({heart:!!document.querySelector('#musMap clipPath#mmHeartClip'), cap:(document.querySelector('#musMap .mmcap')||{}).textContent, dose:cardioDoseWeek(7), tgt:cardioTargetMins()}));
ok('Cardio view: a heart filling with the week\'s effort-adjusted minutes', hc.heart && hc.cap.indexOf(hc.dose+' of '+hc.tgt)===0, hc);
await s.pg.screenshot({path:'heart-'+theme+'.png'});
await s.pg.locator('#musMap [data-mode="muscles"]').tap(); await s.pg.waitForTimeout(200);
await s.pg.locator('#musMap .mm[data-g="Quads"]').first().tap(); await s.pg.waitForTimeout(200);
await s.pg.locator('#musMap [data-act="grow"]').tap(); await s.pg.waitForTimeout(500);
const tt=await s.pg.evaluate(()=>$("toast").textContent);
ok('growing quads in a heavy running week suggests the bike', /You ran (1[1-9][0-9]|[2-9][0-9][0-9]) min this week/.test(tt) && /cycling/.test(tt), tt);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
