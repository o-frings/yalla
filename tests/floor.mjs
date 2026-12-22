import { boot } from './lib.mjs';
// Nobody sinks into the floor: the lowest skin of every body part, at ten moments of every exercise's rep. A hand, knee
// or forearm bearing weight may press a little flat (2.5 cm); a get-up's sweeping knee once went 10 cm through.
const LIM=-2.5;
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,1200)));
const s=await boot(process.argv[2],{});
const r=await s.pg.evaluate(async LIM=>{openInfo('Back Squat');await new Promise(r=>setTimeout(r,200));const cv=document.querySelector('#infoFig canvas'),out=[];let P=null,g=null,I=null,cnt=0;
 for(const n of Object.keys(FIG._of)){ await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:FIG._view3(n),yaw:1,at:()=>P,sample:c=>FIG.pose3(n,c,false)}});
  if(!I){ I=AV3._info(); g=[...Array(I.n)].map((_,v)=>I.skel[I.wi[4*v]]); }
  const o=FIG._of[n],T=(o.tempo||FIG._fam[o.f].tempo).reduce((a,b)=>a+b,0); let mn=99,w=''; cnt++;
  for(let i=0;i<10;i++){ P=FIG.pose3(n,T*(i+.25)/10,false); const S=AV3._skinY(0); for(let v=0;v<I.n;v++) if(S[v]<mn){ mn=S[v]; w=g[v]+' @'+(T*(i+.25)/10).toFixed(2); } }
  if(mn<LIM) out.push(n+' '+w+' '+mn.toFixed(1)); }
 return {out,cnt}; },LIM);
ok('no body part sinks more than '+(-LIM)+' cm into the floor in any of '+r.cnt+' exercises', r.out.length===0, r.out);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
