import { boot } from './lib.mjs';
// The strength trend and the 4-week forecast are read from body-weight and free-weight lifts alone: machines and cables
// change neither, a body-weight lift counts with the body in its load, and what older versions learned from machines goes.
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2]),pg=s.pg;
await pg.evaluate(()=>{ const D=86400000,WK=7*D; Object.assign(window,{ mid:Math.floor(Date.now()/WK)*WK+1000,
  wipe:()=>{ Object.keys(hist).forEach(k=>delete hist[k]); ledger.length=0; bw.length=0; Object.assign(calib,{v:0}); },
  lift:(n,f,weeks)=>{ hist[n]=[]; for(let w=weeks||8;w>=0;w--){ const [kg,r,sets]=f(w); hist[n].push({d:w?mid-w*WK+2*D:Math.max(mid,Date.now()-1000),w:kg,r,n:sets||3,ef:1}); } } }); });
// ---- which exercises count
const c=await pg.evaluate(()=>{ const N=Object.keys(MUSCLES), k=n=>equipFor(n).key; return { n:N.length, bad:N.filter(n=>['machine','cable'].includes(k(n))&&(freeLift(n)||strengthLift(n))), lost:N.filter(n=>['free','kb'].includes(k(n))&&!freeLift(n)),
  yes:['Back Squat','Bench Press','Pull-Up','Push-Ups','Dip','Goblet Squat','Dumbbell Row','Overhead Press','One-Arm Push-Up'].filter(n=>!strengthLift(n)), no:['Chest Press','Standing Calf Raise','Leg-Press Calf Raise','Assisted Pull-Up','Smith Machine Squat','Lat Pulldown','Band Row','Leg Press','Hammer Strength Row','Beinpresse','Plank','Crunch',"Farmer's Carry"].filter(strengthLift) }; });
ok('of the '+c.n+' exercises no machine, cable or band counts, every free weight does', c.n>300&&!c.bad.length&&!c.lost.length, c); ok('squats, presses, push-ups and pull-ups count; drawn machines, assisted moves, unknown names, holds and crunches do not', !c.yes.length&&!c.no.length, c);
// ---- machines change nothing
const m=await pg.evaluate(async()=>{ const free=()=>{ wipe(); bw.push({d:mid-60*864e5,kg:80}); lift('Back Squat',w=>[100+2*(8-w),6]); lift('Pull-Up',w=>['',5+Math.floor((8-w)/3)]); }, look=async()=>{ await ledgerTick(true); renderStrength(); const i=strengthIndex(); return { x:ledger.map(r=>r.x), f:ledger.map(r=>[r.x,r.mu,r.sd,r.v]), i:[i.lifts,i.series.map(p=>p.idx),i.forecast], stat:$('slStat').textContent, sum:$('exProgSum').textContent }; };
  free(); const a=await look(); free(); lift('Leg Press',w=>[300-20*(8-w),10,8]); lift('Cable Fly',w=>[10+5*(8-w),12,6]); lift('Lat Pulldown',w=>[40+6*(8-w),10,6]); const b=await look(); return { a, b, list:$('exProgList').innerText, rows:exerciseProgress().map(r=>[r.name,r.counts,r.fpct!=null,Math.round(r.pct*10)/10]) }; });
ok('machines and cables, rising or falling, change neither trend, forecast nor headline', JSON.stringify(m.a)===JSON.stringify(m.b)&&m.a.x.slice().sort().join()==='Back Squat,Pull-Up'&&m.a.f.every(f=>f[3]===3), m);
ok('they stay in the list under their own heading, without a forecast', /Not in the trend or forecast[\s\S]*Leg Press/i.test(m.list)&&m.list.search(/Back Squat/)<m.list.search(/Not in the trend/i)&&m.rows.every(r=>r[1]===r[2])&&m.rows.filter(r=>!r[1]).length===3, m);
const pu=m.rows.find(r=>r[0]==='Pull-Up'); ok('two more pull-ups are about 6% more strength (they read as 40% before)', pu[3]>4&&pu[3]<9, pu);
// ---- body weight in the load
const b=await pg.evaluate(async()=>{ const pct=()=>strengthIndex().series.slice(-1)[0].idx-100; wipe(); bw.push({d:mid-60*864e5,kg:80}); lift('Weighted Pull-Up',w=>[w>3?10:15,5]); const add=pct(); wipe(); bw.push({d:mid-60*864e5,kg:80},{d:mid-10*864e5,kg:84}); lift('Pull-Up',()=>['',8]); const heavier=pct(); wipe(); lift('Push-Ups',w=>['',12]); await ledgerTick(true); const kg=ledger[0]&&ledger[0].in.kg; wipe(); lift('Push-Ups',w=>['',40]); await ledgerTick(true); return { add, heavier, kg, guess:settings.goalStart||75, long:ledger.length }; });
ok('from +10 to +15 kg on pull-ups is 5.6% stronger', Math.abs(b.add-5.56)<.05, b); ok('the same pull-ups at 84 instead of 80 kg are 5% stronger', Math.abs(b.heavier-5)<.05, b); ok('without a weigh-in the assumed body weight is kept with the forecast; 40 push-ups get no forecast', b.kg===b.guess&&b.long===0, b);
// ---- only machines so far
const o=await pg.evaluate(async()=>{ wipe(); lift('Leg Press',w=>[200+5*(8-w),10]); await ledgerTick(true); renderStrength(); const r=[$('slStat').textContent,$('slCapLine').textContent,$('exProgSum').textContent,ledger.length,$('exProgList').innerText]; lift('Back Squat',()=>[80,8],0); renderStrength(); return [r,$('slCapLine').textContent]; });
ok('with machines only, the tile and the sheet say what is missing', o[0][3]===0&&(/Free or body weight only/.test(o[0][1])||/size/.test(o[0][0]))&&/starts with a body-weight or free-weight lift/.test(o[0][2])&&/Leg Press/.test(o[0][4]), o);
// ---- what was learned before
const l=await pg.evaluate(async()=>{ const rec=(x,k,y,v)=>({id:x+'|'+k,x,k,h:4,v,g:muscleFor(x)[0],retro:false,st:'scored',mu:.02,sd:.04,in:{mu0:.02,so2:4e-4,thv:.145,base:1,thm:0},out:{y,hit80:1,crps:.01,scoredAt:k}}), good=[rec('Back Squat',1,.05,2),rec('Pull-Up',2,.03,3)], bad=[rec('Leg Press',1,.4,2),rec('Pull-Up',1,.5,2),rec('Cable Fly',2,-.5,1)];
  const learn=async L=>{ wipe(); ledger.push(...L); Object.assign(calib,{v:1,th:{m:1,v:.001},nsc:30}); await ledgerTick(false); return JSON.stringify(calib); }; const a=await learn(good), b=await learn([...bad,...good]); renderStrength(); const st=await sget('calib'); return { same:a===b, n:calib.nsc, v:calib.v, kept:ledger.length, stored:st.v, cal:$('slCal').textContent }; });
ok('the response is learned again without machines and without old body-weight records, which stay in the ledger', l.same&&l.n===2&&l.v===3&&l.kept===5&&l.stored===3&&/2 of 10/.test(l.cal), l);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
