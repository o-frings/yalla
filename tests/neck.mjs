import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2]); const pg=s.pg;
await pg.evaluate(()=>{ showTab('me'); }); await pg.waitForFunction(()=>document.querySelector('#meBody .avfig.ready'),null,{timeout:20000});
const r=await pg.evaluate(()=>{ AV3._freeze(1); const I=AV3._info(),nk=new Set(['neck_01'].map(n=>I.bi[n])),t=I.tri,edges=[];
  for(let i=0;i<t.length;i+=3) for(let k=0;k<3;k++){ const a=t[i+k],b=t[i+(k+1)%3]; if(nk.has(I.wi[4*a])&&nk.has(I.wi[4*b])) edges.push([a,b]); }
  const L=P=>edges.map(([a,b])=>Math.hypot(P[3*a]-P[3*b],P[3*a+1]-P[3*b+1],P[3*a+2]-P[3*b+2]));
  const ref=L(AV3._pose(I.clock).P.slice()); const out={edges:edges.length};
  const meas=(name,fn)=>{ let lo=9,hi=0; fn(()=>{ const P=AV3._pose(AV3._info().clock).P; L(P).forEach((l,i)=>{ const q=l/ref[i]; if(q<lo) lo=q; if(q>hi) hi=q; }); }); out[name]=[+lo.toFixed(2),+hi.toFixed(2)]; };
  for(const [nm,clip] of [["hitHead","hitHead"],["no","no"],["yes","yes"],["hitChest","hitChest"]]) meas(nm,step=>{ AV3._react(clip,0); for(let k=0;k<70;k++){ AV3._sim(1/30); step(); } });
  meas("flex",step=>{ AV3._react(null,1); for(let k=0;k<50;k++){ AV3._sim(1/30); step(); } });
  for(const n of AV3.POSES) meas(n,step=>{ for(let g=0;g<40&&AV3._idle().pose;g++) AV3._sim(.25); AV3._startPose(n); for(let k=0;k<160;k++){ AV3._sim(1/30); step(); } });
  meas("idle",step=>{ for(let k=0;k<300;k++){ AV3._sim(1/30); step(); } });
  return out; });
console.log(JSON.stringify(r));
const bad=Object.entries(r).filter(([k,v])=>k!=='edges'&&(v[0]<.6||v[1]>1.4));
ok('the neck skin never stretches past 140% or pinches below 60% of its standing length (past that it shows as a kink), in any reaction, pose or while waiting', bad.length===0, bad);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
