import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2]); const pg=s.pg;
await pg.evaluate(()=>{ showTab('me'); }); await pg.waitForFunction(()=>document.querySelector('#meBody .avfig.ready'),null,{timeout:20000});
const r=await pg.evaluate(()=>{ AV3._freeze(1); const I=AV3._info(),nk=new Set(['neck_01'].map(n=>I.bi[n])),t=I.tri,edges=[];
  for(let i=0;i<t.length;i+=3) for(let k=0;k<3;k++){ const a=t[i+k],b=t[i+(k+1)%3]; if(nk.has(I.wi[4*a])&&nk.has(I.wi[4*b])) edges.push([a,b]); }
  const L=P=>edges.map(([a,b])=>Math.hypot(P[3*a]-P[3*b],P[3*a+1]-P[3*b+1],P[3*a+2]-P[3*b+2]));
  const ref=L(AV3._pose(I.clock).P.slice()); const out={edges:edges.length};
  const meas=(name,fn)=>{ let lo=9,hi=0; fn(()=>{ const P=AV3._pose(AV3._info().clock).P; L(P).forEach((l,i)=>{ const q=l/ref[i]; if(q<lo) lo=q; if(q>hi) hi=q; }); }); out[name]=[+lo.toFixed(2),+hi.toFixed(2)]; };
  // a tap on the head and on the chest (only the spot answering), and every movement of the whole body
  const spot=g=>{ const c=document.querySelector('#meBody canvas'),w=c.clientWidth,h=c.clientHeight,o=[]; AV3._setYaw(0); AV3._pose(AV3._info().clock); for(let y=h*.05;y<h*.95;y+=4) for(let x=w*.2;x<w*.8;x+=4) if(AV3._pickAt(x,y)===g) o.push([x,y]); if(!o.length) return false; const [x,y]=o[o.length>>1]; AV3._pickAt(x,y); AV3._local(); return true; };
  for(const [nm,g] of [["tapped head",99],["tapped chest",AV3.NAMES.indexOf("Chest")]]) meas(nm,step=>{ if(!spot(g)) out['no '+nm]=[0,9]; for(let k=0;k<50;k++){ AV3._sim(1/30); step(); } });
  for(const n of AV3.ACTS) meas(n,step=>{ for(let g=0;g<80&&AV3._idle().pose;g++) AV3._sim(.25); AV3._startAct(n); for(let k=0;k<400&&AV3._idle().pose;k++){ AV3._sim(1/15-1e-9,1/30); step(); } });
  for(const n of AV3.POSES) meas(n,step=>{ for(let g=0;g<40&&AV3._idle().pose;g++) AV3._sim(.25); AV3._startPose(n); for(let k=0;k<160;k++){ AV3._sim(1/30); step(); } });
  meas("idle",step=>{ for(let k=0;k<300;k++){ AV3._sim(1/30); step(); } });
  return out; });
console.log(JSON.stringify(r));
const bad=Object.entries(r).filter(([k,v])=>k!=='edges'&&(v[0]<.6||v[1]>1.4));
ok('the neck skin never stretches past 140% or pinches below 60% of its standing length (past that it shows as a kink), in any reaction, movement, pose or while waiting', bad.length===0, bad);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
