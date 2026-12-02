import { boot } from './lib.mjs';
// app-wide checks: every exercise name anywhere in the app has a figure; no flat figure stretches a leg or the trunk
// past its bone by more than 3 cm (the knee solver may clamp a few by up to 2.6); the exercise sheet keeps one 3D canvas
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,1500)));
const s=await boot(process.argv[2]);
const names=await s.pg.evaluate(()=>{const src={};const add=(k,n)=>{if(typeof n!=='string'||!n) return;(src[n]=src[n]||new Set()).add(k);};
  DEFAULT_PLANS.forEach(p=>JSON.stringify(p).replace(/"n":"([^"]+)"/g,(_,n)=>add('plans',n)));
  Object.entries(ALTS).forEach(([k,v])=>{add('alts',k);v.forEach(n=>add('alts',n));});
  Object.keys(MUSCLES).forEach(n=>add('muscles',n));
  LIBRARY.forEach(x=>add('library',typeof x==='string'?x:x.n));
  (typeof EX!=='undefined'?EX:ADDED_EX).forEach(x=>add('registry',x.n));   // the exercise registry (before it: the added-exercise records)
  [VENUE_HOME,VENUE_GYM,HOME_MOVES].forEach(a=>a.forEach(n=>add('venue',n)));
  Object.keys(EXPLAIN).forEach(n=>add('explain',n));Object.keys(DIFF).forEach(n=>add('diff',n));Object.keys(DONTS).forEach(n=>add('donts',n));Object.keys(HSCORE).forEach(n=>add('hscore',n));
  return {total:Object.keys(src).length,miss:Object.keys(src).filter(n=>!FIG.has(n)).map(n=>n+' ['+[...src[n]].join(',')+']')};});
ok('every exercise name in the app ('+names.total+') has a figure', names.miss.length===0, names.miss);
const seg=await s.pg.evaluate(()=>{FIG.setBody(null);const F=FIG._fam,O=FIG._of,SG=FIG._seg,out=[],d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  Object.keys(O).forEach(n=>{const o=O[n];let w=0;for(let i=0;i<=40;i++){let j;try{j=F[o.f].pose(i/40,0,false,o);}catch(e){return;}if(j.v3) return;
      if(j.K&&j.H) w=Math.max(w,d(j.K,j.H)-SG.thigh);const A=j.A||j.Ak;if(j.K&&A) w=Math.max(w,d(j.K,A)-SG.shin);
      if(j.K2&&j.A2) w=Math.max(w,d(j.K2,j.H)-SG.thigh,d(j.K2,j.A2)-SG.shin);
      const St=j.St||j.S;if(St&&j.H&&!j.ctrl&&!j.curve) w=Math.max(w,d(St,j.H)-SG.torso);}
    if(w>3) out.push(n+' '+w.toFixed(1));});return out;});
ok('no flat figure stretches a leg or the trunk more than 3 cm past its bone', seg.length===0, seg);
const cv=await s.pg.evaluate(async()=>{const seen=new Set();for(const n of ["Back Squat","Pull-Up","Barbell Bench Press","Dumbbell Curl","Plank","Back Squat"]){try{closeSheet('Info');}catch(_){}openInfo(n);await new Promise(r=>setTimeout(r,900));seen.add(document.querySelector('#infoFig canvas'));}return {canvases:seen.size,is3d:document.getElementById('infoFig').classList.contains('is3d')};});
ok('the exercise sheet keeps one 3D canvas across openings (one WebGL context)', cv.canvases===1&&cv.is3d, cv);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
