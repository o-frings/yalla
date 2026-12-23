import { boot } from './lib.mjs';
// The shoulders' skin: round the shoulder joint it never folds sharply over itself, with the arms down, out, behind a bar
// or overhead, on a man and a woman. Measured as the angle between neighbouring faces, less the same angle at rest.
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{});
const r=await s.pg.evaluate(async()=>{ openInfo('Back Squat'); await new Promise(r=>setTimeout(r,500)); const cv=document.querySelector('#infoFig canvas'),out={}; measures.length=0;
  for(const sex of ['male','female']){ settings.sex=sex; settings.bodyAdj={}; const o=[];
    for(const [n,ts] of [['Overhead Press',[0,1.5]],['Lateral Raise',[0,1]],['Back Squat',[0]],['Pull-Up',[0]],['Dumbbell Curl',[0]],['Front Raise',[1]]]){ let P0=null; await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:FIG._view3(n),yaw:0,at:()=>P0,sample:q=>FIG.pose3(n,q,false)}});
      const t=AV3._info().tri,Q=AV3._rest(),E=new Map(),key=v=>[0,1,2].map(i=>Q[3*v+i].toFixed(2)).join(),J=[AV3._joint('upperarm_l'),AV3._joint('upperarm_r')];
      for(let f=0;f<t.length;f+=3) for(let k=0;k<3;k++){ const a=key(t[f+k]),b=key(t[f+(k+1)%3]),id=a<b?a+'|'+b:b+'|'+a; if(!E.has(id)) E.set(id,[f,-1,t[f+k]]); else E.get(id)[1]=f; }
      const nrm=(P,f)=>{ const g=i=>[0,1,2].map(c=>P[3*t[f+i]+c]),a=g(0),b=g(1),c=g(2),u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]),m=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...m)||1; return m.map(x=>x/l); };
      const ang=(P,e)=>{ const a=nrm(P,e[0]),b=nrm(P,e[1]); return Math.acos(Math.max(-1,Math.min(1,a[0]*b[0]+a[1]*b[1]+a[2]*b[2])))*180/Math.PI; };
      const L=[...E.values()].filter(e=>e[1]>=0&&J.some(j=>Q[3*e[2]+1]>j[1]-1&&Math.hypot(...[0,1,2].map(c=>Q[3*e[2]+c]-j[c]))<13));
      for(const tt of ts){ P0=FIG.pose3(n,tt,false); const P=AV3._skinP(tt).P,d=L.map(e=>ang(P,e)-ang(Q,e)).sort((a,b)=>b-a); o.push([n+' @'+tt,Math.round(d[0]),Math.round(d[Math.floor(d.length*.05)])]); } }
    out[sex]=o; } return out; });
for(const sex of ['male','female']){ const m=i=>r[sex].reduce((a,x)=>a+x[i],0)/r[sex].length;
  ok('the '+(sex==='male'?'man':'woman')+"'s shoulders bend without sharp folds (the sharpest averages under 75°, the sharpest twentieth under 26°)", m(1)<75&&m(2)<26, r[sex]); }
// standing with the arms down, against the medians of ANSUR II (4,082 men, 1,986 women): the points of the shoulders at 82%
// of the height, and the breadth across the deltoids 50.9 cm (men) and 45.0 cm (women)
const g=await s.pg.evaluate(async()=>{ closeSheet('Info'); showTab('me'); openBodyView(null,'adj'); await new Promise(r=>setTimeout(r,900)); AV3._freeze(true); const out={};
  for(const [sex,h,ac] of [['male',175.5,20.75],['female',162.6,18.25]]){ settings.sex=sex; settings.heightCm=h; settings.bodyAdj={}; await bvDraw(); AV3._sim(2,1/30); const {P,X}=AV3._pose(0),I=AV3._info(),x0=X[I.bi.spine_03][0]; let w=0,t=0;
    for(let v=0;v<I.n;v++){ const b=I.skel[I.wi[4*v]],x=Math.abs(P[3*v]-x0),y=P[3*v+1]; if(!/^(upperarm|clavicle|spine_03)/.test(b)||y<.735*h) continue; w=Math.max(w,x); if(Math.abs(x-ac)<1.6) t=Math.max(t,y); } out[sex]=[+(2*w).toFixed(1),+(t/h).toFixed(3)]; } return out; });
ok("the man's shoulders are as broad and as high as a man's", g.male[0]>49.5&&g.male[0]<54&&g.male[1]>.808&&g.male[1]<.832, g.male);
ok("the woman's shoulders are as broad and as high as a woman's", g.female[0]>43.5&&g.female[0]<48&&g.female[1]>.8&&g.female[1]<.832, g.female);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
