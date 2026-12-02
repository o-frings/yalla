import { boot } from './lib.mjs';
const s=await boot(process.argv[2]);
const r=await s.pg.evaluate(async()=>{ openInfo('Back Squat'); await new Promise(r=>setTimeout(r,300)); const cv=document.querySelector('#infoFig .exfig-cv'),out=[];
  const seen={},names=[];Object.keys(FIG._of).forEach(n=>{const f=FIG._of[n].f;if(!seen[f]){seen[f]=1;names.push(n);}});
  for(const n of names){ const v=FIG._view3(n); let P=null; await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:v,yaw:v.yaw,at:()=>P}});
    const t0=performance.now();for(let i=0;i<20;i++) P=FIG.pose3(n,i*.13,false);const t1=performance.now();for(let i=0;i<20;i++){P=FIG.pose3(n,i*.13,false);AV3._fig(0);}const t2=performance.now();
    out.push([n,(t1-t0)/20,(t2-t1)/20-(t1-t0)/20]); }
  out.sort((a,b)=>(b[1]+b[2])-(a[1]+a[2])); return out.slice(0,8).map(x=>x[0]+': pose3 '+x[1].toFixed(1)+' ms, avatar '+x[2].toFixed(1)+' ms').concat(['median total '+out.map(x=>x[1]+x[2]).sort((a,b)=>a-b)[out.length>>1].toFixed(1)+' ms']); });
console.log(r.join('\n')); await s.close();
