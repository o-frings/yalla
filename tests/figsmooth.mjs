import { boot } from './lib.mjs';
// The flat figure moves without jumps (its 3D joints, from which the avatar is posed): every exercise is sampled every
// 0.01 s and no joint steps further than a body can move in that time. The elbow may not jump past its hand and
// shoulder (a pulldown's elbow flipped from below the hand to above it, 41 cm, where one rule for the bend handed over
// to another; a burpee's hand passed through the shoulder), and the shoulders, hips, hands and feet may not leap (a
// side step's weight jumped from foot to foot, a get-up's foot from in front of the knee to behind it, the sides
// swapped mid-rep where a foot stepped across, a balance search hopped between stances on a flat stretch). Run with the
// figure's own proportions and with the avatar's (pose3 takes the body's arm and trunk lengths once it has loaded:
// a slow machine sampled before that, and a get-up's elbow jumped there that did not with the body's).
// The trunk is not jerked about either: the hips and the shoulders speed up and slow down no harder than a body can (a
// movement chained from pieces that each came to rest stopped at every point on the way). A pose is the same whenever it is
// asked for, and the end of a rep meets its start (a burpee's jump wrote over the standing pose it had started from, and
// from the second rep on the feet stood in the air).
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,900)));
const s=await boot(process.argv[2],{});
const EL=10, BODY=14, ACC=40;   // cm in 0.01 s; m/s² (an explosive lift reaches 30)
for(const mode of ['figure','avatar']){
if(mode==='avatar') await s.pg.evaluate(async()=>{ openInfo('Back Squat'); for(let i=0;i<80&&!(AV3.armRatio&&AV3.armRatio());i++) await new Promise(r=>setTimeout(r,250)); });
const r=await s.pg.evaluate(async(mode)=>{ const keep=AV3.armRatio; if(mode==='figure') AV3.armRatio=()=>null; try{ const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),el=[],body=[],acc=[],same=[],JK=J=>[J.sh,J.hip,J.L.wr,J.R.wr,J.L.leg.an,J.R.leg.an,J.L.el,J.R.el].map(p=>p.slice()),far=(a,b)=>+Math.max(...a.map((p,i)=>d(p,b[i]))).toFixed(1);
  for(const n of Object.keys(FIG._of)){ const o=FIG._of[n],T=(o.tempo||FIG._fam[o.f].tempo).reduce((a,b)=>a+b,0),N=Math.round(T/.01); let pv=null,we=[0],wb=[0],wa=[0]; const first=JK(FIG.pose3(n,0,false).J),H=[];
    for(let i=0;i<=N;i++){ const t=T*i/N,J=FIG.pose3(n,t,false).J,c={sh:J.sh,hip:J.hip,wl:J.L.wr,wr:J.R.wr,al:J.L.leg.an,ar:J.R.leg.an,el:J.L.el,er:J.R.el};
      H.push([c.sh,c.hip]); if(i>=8) for(const k of [0,1]){ const x=Math.hypot(...[0,1,2].map(q=>H[i][k][q]-2*H[i-4][k][q]+H[i-8][k][q]))/(16*(T/N)**2)/100; if(x>wa[0]) wa=[+x.toFixed(1),+(t-4*T/N).toFixed(2),k?'hip':'sh']; }
      if(pv){ for(const k of ['sh','hip','wl','wr','al','ar']){ const x=d(c[k],pv[k]); if(x>wb[0]) wb=[+x.toFixed(1),+t.toFixed(2),k]; }
        for(const [e,w] of [['el','wl'],['er','wr']]){ const x=d(c[e],pv[e])-Math.max(d(c[w],pv[w]),d(c.sh,pv.sh)); if(x>we[0]) we=[+x.toFixed(1),+t.toFixed(2),e]; } }
      pv=c; }
    el.push([n,...we]); body.push([n,...wb]); acc.push([n,...wa]); same.push([n,far(first,JK(FIG.pose3(n,0,false).J)),far(first,JK(FIG.pose3(n,T-1e-6,false).J))]); }
  return {ar:!!(keep&&keep()),el:el.sort((a,b)=>b[1]-a[1]).slice(0,5),body:body.sort((a,b)=>b[1]-a[1]).slice(0,5),acc:acc.sort((a,b)=>b[1]-a[1]).slice(0,5),again:same.filter(x=>x[1]>.1),seam:same.filter(x=>x[2]>1).sort((a,b)=>b[2]-a[2]).slice(0,8)}; }finally{ AV3.armRatio=keep; } },mode);
ok('('+mode+' proportions) the figure\'s elbows never jump past their hands and shoulders by more than '+EL+' cm in 0.01 s', r.el[0][1]<=EL, r.el);
ok('('+mode+' proportions) the figure\'s shoulders, hips, hands and feet never move more than '+BODY+' cm in 0.01 s', r.body[0][1]<=BODY, r.body);
ok('('+mode+' proportions) the hips and shoulders speed up and slow down by no more than '+ACC+' m/s²', r.acc[0][1]<=ACC, r.acc);
ok('('+mode+' proportions) the same moment is always the same pose', !r.again.length, r.again);
ok('('+mode+' proportions) the end of every rep meets its start', !r.seam.length, r.seam);
if(mode==='avatar') ok('the avatar\'s proportions were in use', r.ar, r.ar);
}
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
