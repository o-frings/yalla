import { boot } from './lib.mjs';
// The back as the lifts need it: at five moments of every exercise's rep (three for the woman) the low back (pelvis to the upper spine) keeps
// its natural slight arch, never rounds forward under the trunk (flexion, the injury risk in a hinge, a squat or a row)
// and never hyper-arches past 25°. Exercises that curl the spine on purpose (crunches, the figure's own curve) are left out.
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,700)));
const s=await boot(process.argv[2],{});
const run=(sex,at)=>s.pg.evaluate(async([sex,at])=>{ settings.sex=sex; openInfo('Back Squat'); await new Promise(r=>setTimeout(r,200)); const cv=document.querySelector('#infoFig canvas'); let P=null;
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],nrm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  // the bend at B between A→B and B→C: + when the second segment turns toward the back (an arch), − toward the front (rounding)
  const bend=(A,B,C,front)=>{const s1=nrm(sub(B,A)),s2=nrm(sub(C,B)),a=Math.atan2(Math.hypot(...cross(s1,s2)),dot(s1,s2))*180/Math.PI; return dot(sub(s2,s1),front)<0?a:-a;};
  const round=[], arch=[]; let stand=null;
  for(const n of Object.keys(FIG._of)){ const v=FIG._view3(n); await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:v,yaw:1,at:()=>P,sample:c=>FIG.pose3(n,c,false)}});
    const o=FIG._of[n], T=(o.tempo||FIG._fam[o.f].tempo).reduce((a,b)=>a+b,0);
    for(const f of at){ P=FIG.pose3(n,T*f,false); if(P.J.ctrl) continue; const A=AV3._fig(0).all;
      const lat=nrm(sub(A.thigh_l,A.thigh_r)),front=nrm(cross(lat,nrm(sub(A.neck_01,A.pelvis)))),lum=bend(A.pelvis,A.spine_01,A.spine_02,front)+bend(A.spine_01,A.spine_02,A.spine_03,front);
      if(n==="Back Squat"&&f===0) stand=lum;
      if(lum<-3) round.push(n+'@'+f+' '+Math.round(lum)); if(lum>25) arch.push(n+'@'+f+' '+Math.round(lum)); } }
  return {round, arch, stand}; },[sex,at]);
for(const [n,sex,at] of [['man','male',[0,.12,.25,.37,.5]],['woman','female',[0,.25,.5]]]){ const r=await run(sex,at);
  ok('standing, the '+n+"'s low back has its natural slight arch", r.stand>2 && r.stand<25, r.stand);
  ok('the '+n+"'s low back never rounds forward in any exercise", r.round.length===0, r.round.slice(0,8));
  ok('the '+n+"'s low back never hyper-arches (past 25°)", r.arch.length===0, r.arch.slice(0,8)); }
ok('no page errors', s.errs.length===0, s.errs); await s.close();
