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
// of the height, and the breadth across the deltoids 50.9 cm (men) and 45.0 cm (women; the fit adults 50.2 and 42.8)
const g=await s.pg.evaluate(async()=>{ closeSheet('Info'); showTab('me'); openBodyView(null,'adj'); await new Promise(r=>setTimeout(r,900)); AV3._freeze(true); const out={};
  for(const [sex,h,ac] of [['male',175.5,20.75],['female',162.6,18.25]]){ settings.sex=sex; settings.heightCm=h; settings.bodyAdj={}; await bvDraw(); AV3._sim(2,1/30); const {P,X}=AV3._pose(0),I=AV3._info(),x0=X[I.bi.spine_03][0]; let w=0,t=0;
    for(let v=0;v<I.n;v++){ const b=I.skel[I.wi[4*v]],x=Math.abs(P[3*v]-x0),y=P[3*v+1]; if(!/^(upperarm|clavicle|spine_03)/.test(b)||y<.735*h) continue; w=Math.max(w,x); if(Math.abs(x-ac)<1.6) t=Math.max(t,y); } out[sex]=[+(2*w).toFixed(1),+(t/h).toFixed(3)]; } return out; });
ok("the man's shoulders are as broad and as high as a man's", g.male[0]>49.5&&g.male[0]<54&&g.male[1]>.808&&g.male[1]<.832, g.male);
ok("the woman's shoulders are as broad and as high as a woman's", g.female[0]>43.5&&g.female[0]<48&&g.female[1]>.8&&g.female[1]<.832, g.female);
// the arm where a person's hangs: the armpit, the elbow and the wrist at ANSUR II's heights for fit adults (cm), the shoulder joint
// near the middle of the chest's depth (it sat at the back edge, which left a notch between the chest and the arm)
const h=await s.pg.evaluate(async()=>{ const out={}; for(const [sex,h] of [['male',175.5],['female',162.6]]){ settings.sex=sex; settings.heightCm=h; settings.bodyAdj={}; await bvDraw(); AV3._sim(2,1/30); const {P,X}=AV3._pose(0),I=AV3._info(),t=I.tri,x0=X[I.bi.spine_03][0],nm=v=>I.skel[I.wi[4*v]],arm=v=>/^(upperarm|lowerarm)_/.test(nm(v)),S=X[I.bi.upperarm_l]; let pit=1e9,a=1e9,b=-1e9;
    for(let f=0;f<t.length;f+=3){ const V=[t[f],t[f+1],t[f+2]],m=V.filter(arm).length; if(m&&m<3) V.forEach(v=>{ if(P[3*v]>x0&&P[3*v+1]>.68*h) pit=Math.min(pit,P[3*v+1]); }); }
    for(let v=0;v<I.n;v++) if(/^(spine|clavicle)/.test(nm(v))&&Math.abs(P[3*v+1]-.735*h)<1.5&&Math.abs(P[3*v]-x0)<8){ a=Math.min(a,P[3*v+2]); b=Math.max(b,P[3*v+2]); }
    // the front of the notch: how far the skin sinks between the chest and the arm, 3 cm above the armpit's height
    const y=.757*h+3*h/175,z=x=>{ let m=-1e9; for(let f=0;f<t.length;f+=3){ const A=[0,1,2].map(i=>[P[3*t[f+i]]-x0,P[3*t[f+i]+1],P[3*t[f+i]+2]]),d=(A[1][0]-A[0][0])*(A[2][1]-A[0][1])-(A[2][0]-A[0][0])*(A[1][1]-A[0][1]); if(Math.abs(d)<1e-6) continue; const u=((x-A[0][0])*(A[2][1]-A[0][1])-(A[2][0]-A[0][0])*(y-A[0][1]))/d,w=((A[1][0]-A[0][0])*(y-A[0][1])-(x-A[0][0])*(A[1][1]-A[0][1]))/d; if(u>=0&&w>=0&&u+w<=1) m=Math.max(m,A[0][2]+(A[1][2]-A[0][2])*u+(A[2][2]-A[0][2])*w); } return m; };
    const sx=S[0]-x0,zs=[]; for(let x=sx-8;x<=sx;x+=.5) zs.push(z(x)); let dip=0; zs.forEach((q,i)=>{ dip=Math.max(dip,Math.min(Math.max(...zs.slice(0,i+1)),Math.max(...zs.slice(i)))-q); });
    out[sex]={pit:+pit.toFixed(1),elbow:+X[I.bi.lowerarm_l][1].toFixed(1),wrist:+X[I.bi.hand_l][1].toFixed(1),mid:+((S[2]-a)/(b-a)).toFixed(2),dip:+dip.toFixed(1)}; } return out; });
const at=(n,x,p,e,w)=>ok('the '+n+"'s armpit, elbow and wrist hang at a person's heights, the shoulder is near the middle of the chest's depth, and the chest runs into the arm without a notch", Math.abs(x.pit-p)<3.5&&Math.abs(x.elbow-e)<3&&Math.abs(x.wrist-w)<3&&x.mid>.3&&x.mid<.6&&x.dip<1.5, x);
at('man',h.male,132.8,110.7,83.6); at('woman',h.female,124,103,79.1);
// the body-fat slider: it starts at the body's own percentage, moves the waist, keeps the muscle and leaves the profile's number alone
const f=await s.pg.evaluate(async()=>{ settings.sex='male'; settings.heightCm=175.5; settings.bodyfatPct=null; bw.length=0; settings.bodyAdj={}; openBodyView(null,'adj'); await new Promise(r=>setTimeout(r,500)); const w=[],r=()=>$('bva_fat'),set=async(k,v)=>{ const e=$('bva_'+k); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); await new Promise(r=>setTimeout(r,60)); },v0=+r().value; for(const v of [6,14,22,30]){ await set('fat',v); const b=avatarBody(); w.push([b.cm.waist,b.est.fat,b.est.muscle]); } const lab=$('bvFt').textContent,bd=+$('bva_build').value; await set('build',0); const o={v0,w,lab,bd,back:+r().value,adj:Object.assign({},settings.bodyAdj),prof:settings.bodyfatPct};
  settings.bodyfatPct=20; bw.push({d:Date.now(),kg:85}); settings.bodyAdj={}; const a=avatarBody(); settings.bodyAdj={fat:20}; const c=avatarBody(); o.same=[a.est.fat,a.cm.waist,c.cm.waist]; settings.bodyfatPct=null; settings.bodyAdj={}; bw.length=0; return o; });
ok('the body-fat slider starts at the body’s own percentage and shapes it', f.v0===14&&f.w.every((x,i)=>x[1]===[6,14,22,30][i]&&x[2]===f.w[0][2]&&(!i||x[0]>f.w[i-1][0]+5))&&f.lab==='30%'&&f.bd>.5, f);
ok('the build and the body fat follow each other, the profile keeps its number, and the slider starts without a jump', f.back===14&&f.adj.fat==null&&f.adj.build===0&&f.prof==null&&f.same[0]===20&&Math.abs(f.same[1]-f.same[2])<.5, f);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
