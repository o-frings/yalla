import { boot } from './lib.mjs';
// The standard body: the medians of the fit adults in ANSUR II (AV_REF in app.js), measured here on the finished skin with
// true cross-sections, for bodies from slim to heavy. The hips' section, the crotch and the waist's line are read apart
// from the fit, from the skin itself, against the survey's breadths, depths and heights.
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,700)));
const s=await boot(process.argv[2],{});
const r=await s.pg.evaluate(async()=>{ measures.length=0; bw.length=0; settings.avatarHair={}; showTab('me'); openBodyView(null,'adj'); await new Promise(r=>setTimeout(r,900)); AV3._freeze(true);
  const off=[], face=[], sec={}, KEYS=['neck','chest','nat','waist','hips','thighU','thigh','thighL','kneeg','calf','ankle','arm','elbow','forearm','wrist','hand','foot','uafa','armL'];
  for(const [n,sex,h,kg,adj] of [['man','male',175.5],['woman','female',162.6],['slim man','male',165,55],['heavy man','male',190,105],['slim woman','female',160,48],['heavy woman','female',175,85],['muscular man','male',180,0,{muscle:1}],['long torso','female',170,0,{b_torso:1}]]){
    settings.sex=sex; settings.heightCm=h; settings.bodyAdj=adj||{}; settings.bodyfatPct=null; settings.exp='beginner'; bw.length=0; if(kg) bw.push({d:Date.now(),kg}); await bvDraw();
    const T=avatarBody().cm, m=AV3._measure(), f=AV3._face(); KEYS.forEach(k=>{ const e=m[k]/T[k]-1; if(!(Math.abs(e)<=.02)) off.push(n+' '+k+' '+T[k]+' -> '+(m[k]||0).toFixed(1)); });
    if(!(Math.abs(f.hh-T.face.hh)<.5&&Math.abs(f.hb-T.face.hb)<.45)) face.push([n,f.hh,T.face.hh,f.hb,T.face.hb]);
    if(n==='man'||n==='woman'){ const Q=AV3._rest(), I=AV3._info(), t=I.tri, arm=v=>/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/.test(I.skel[I.wi[4*v]]);
      const cut=u=>{ const y=u*h; let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9; for(let i=0;i<t.length;i+=3){ if(arm(t[i])||arm(t[i+1])||arm(t[i+2])) continue; for(let k=0;k<3;k++){ const p=3*t[i+k],q=3*t[i+(k+1)%3],d=Q[p+1]-y,e=Q[q+1]-y; if((d<0)===(e<0)) continue; const w=d/(d-e),x=Q[p]+(Q[q]-Q[p])*w,z=Q[p+2]+(Q[q+2]-Q[p+2])*w; x0=Math.min(x0,x); x1=Math.max(x1,x); z0=Math.min(z0,z); z1=Math.max(z1,z); } } return [x1-x0,z1-z0]; };
      const H=[.485,.4975,.51,.5225].map(cut); sec[n]={hipB:Math.max(...H.map(x=>x[0])),hipD:Math.max(...H.map(x=>x[1])),waB:cut(.608)[0],waD:cut(.608)[1],chD:cut(.735)[1],neck:cut(n==='man'?.86:.855)[0]}; } }
  return {off,face,sec}; });
ok('every girth and length meets its target within 2%, on eight bodies from slim to heavy', !r.off.length, r.off);
ok('the head is as tall and as broad as its target (within .5 cm)', !r.face.length, r.face);
const W={man:{hipB:[32.9,1.6],hipD:[23,2.6],waB:[29,1.6],waD:[20.6,1.5],chD:[24,1.6],neck:[13,2.5]},woman:{hipB:[33,1.6],hipD:[21.4,2.4],waB:[26.7,1.9],waD:[18.4,1.9],chD:[22.5,1.5],neck:[10.5,2]}};
for(const n in W){ const bad=Object.keys(W[n]).filter(k=>!(Math.abs(r.sec[n][k]-W[n][k][0])<=W[n][k][1])).map(k=>[k,+r.sec[n][k].toFixed(1),W[n][k][0]]); ok(n+': hips, waist, chest and neck as broad and as deep as the fit medians', !bad.length, bad); }
ok('no page errors', s.errs.length===0, s.errs); await s.close();
