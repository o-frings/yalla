import { boot } from './lib.mjs';
// Lifts move smoothly in 3D: the rep is sampled every 0.011 s (about a drawn frame) and, at each step, the avatar's
// shoulder, elbow and hand may move only a little more than the flat figure's own shoulder and elbow do. A pull-up's
// elbow once popped 23 cm in a step as the arm settled the other way round, a muscle-up's body dropped 20 cm for a frame
// at the turn over the bar, a press's bar dropped 24 cm where it passed the chin, and dumbbell and machine presses
// hunted from one bend to the other at the bottom (the hands over the shoulders, folded past what an arm can).
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{});
const LIM={sh:8,el:15,hand:8};
for(const n of ["Pull-Up","Muscle-Up","Overhead Press","Push Press","Thruster","Seated DB Press","Barbell Bench Press","Lat Pulldown","Machine Shoulder Press","Burpee"]){
  const r=await s.pg.evaluate(async n=>{ openInfo('Back Squat'); await new Promise(r=>setTimeout(r,200)); const cv=document.querySelector('#infoFig canvas'); let P=null; const v=FIG._view3(n);
    await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:v,yaw:1,at:()=>P,sample:c=>FIG.pose3(n,c,false)}});
    const o=FIG._of[n],T=(o.tempo||FIG._fam[o.f].tempo).reduce((a,b)=>a+b,0),N=Math.round(T/.011),d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),worst={sh:[0],el:[0],hand:[0]}; let pv=null;
    for(let i=0;i<=N;i++){ const t=T*i/N; P=FIG.pose3(n,t,false); const f=AV3._fig(0),A=f.all,k=f.k,J=P.J,cur={fs:J.sh.map(x=>x*k),fe:J.L.el.map(x=>x*k),sh:A.upperarm_l,el:A.lowerarm_l,hand:A.hand_l};
      if(pv){ const fs=d(cur.fs,pv.fs),fe=d(cur.fe,pv.fe); [['sh',fs],['el',fe],['hand',fs]].forEach(([q,ref])=>{ const x=d(cur[q],pv[q])-ref; if(x>worst[q][0]) worst[q]=[+x.toFixed(1),+t.toFixed(3)]; }); }
      pv=cur; }
    return worst; },n);
  ok(n+': no 3D shoulder, elbow or hand step past the figure\'s own by more than '+LIM.sh+'/'+LIM.el+'/'+LIM.hand+' cm', r.sh[0]<=LIM.sh&&r.el[0]<=LIM.el&&r.hand[0]<=LIM.hand, r);
}
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
