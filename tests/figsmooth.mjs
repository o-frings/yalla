import { boot } from './lib.mjs';
// The flat figure moves without jumps (its 3D joints, from which the avatar is posed): every exercise is sampled every
// 0.01 s and no joint steps further than a body can move in that time. The elbow may not jump past its hand and
// shoulder (a pulldown's elbow flipped from below the hand to above it, 41 cm, where one rule for the bend handed over
// to another; a burpee's hand passed through the shoulder), and the shoulders, hips, hands and feet may not leap (a
// side step's weight jumped from foot to foot, a get-up's foot from in front of the knee to behind it, the sides
// swapped mid-rep where a foot stepped across, a balance search hopped between stances on a flat stretch). Run with the
// figure's own proportions and with the avatar's (pose3 takes the body's arm and trunk lengths once it has loaded:
// a slow machine sampled before that, and a get-up's elbow jumped there that did not with the body's).
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,900)));
const s=await boot(process.argv[2],{});
const EL=10, BODY=14;
for(const mode of ['figure','avatar']){
if(mode==='avatar') await s.pg.evaluate(async()=>{ openInfo('Back Squat'); for(let i=0;i<80&&!(AV3.armRatio&&AV3.armRatio());i++) await new Promise(r=>setTimeout(r,250)); });
const r=await s.pg.evaluate(async(mode)=>{ const keep=AV3.armRatio; if(mode==='figure') AV3.armRatio=()=>null; try{ const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),el=[],body=[];
  for(const n of Object.keys(FIG._of)){ const o=FIG._of[n],T=(o.tempo||FIG._fam[o.f].tempo).reduce((a,b)=>a+b,0),N=Math.round(T/.01); let pv=null,we=[0],wb=[0];
    for(let i=0;i<=N;i++){ const t=T*i/N,J=FIG.pose3(n,t,false).J,c={sh:J.sh,hip:J.hip,wl:J.L.wr,wr:J.R.wr,al:J.L.leg.an,ar:J.R.leg.an,el:J.L.el,er:J.R.el};
      if(pv){ for(const k of ['sh','hip','wl','wr','al','ar']){ const x=d(c[k],pv[k]); if(x>wb[0]) wb=[+x.toFixed(1),+t.toFixed(2),k]; }
        for(const [e,w] of [['el','wl'],['er','wr']]){ const x=d(c[e],pv[e])-Math.max(d(c[w],pv[w]),d(c.sh,pv.sh)); if(x>we[0]) we=[+x.toFixed(1),+t.toFixed(2),e]; } }
      pv=c; }
    el.push([n,...we]); body.push([n,...wb]); }
  return {ar:!!(keep&&keep()),el:el.sort((a,b)=>b[1]-a[1]).slice(0,5),body:body.sort((a,b)=>b[1]-a[1]).slice(0,5)}; }finally{ AV3.armRatio=keep; } },mode);
ok('('+mode+' proportions) the figure\'s elbows never jump past their hands and shoulders by more than '+EL+' cm in 0.01 s', r.el[0][1]<=EL, r.el);
ok('('+mode+' proportions) the figure\'s shoulders, hips, hands and feet never move more than '+BODY+' cm in 0.01 s', r.body[0][1]<=BODY, r.body);
if(mode==='avatar') ok('the avatar\'s proportions were in use', r.ar, r.ar);
}
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
