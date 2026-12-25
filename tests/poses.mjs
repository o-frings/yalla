import { boot } from './lib.mjs';
// The bodybuilding poses and the way into and out of them: every mandatory pose is there; the arms are where the pose has
// them; and at no moment does a hand, a forearm or a lower leg go into the rest of the body, on five different bodies
// (measured on the skin: points of a limb inside the closed surface of everything else, and how deep). Where one hand holds
// the other wrist, fingertips may press in as fingers do
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const measure=()=>{ window.PEN=(()=>{ let G=null;
 const parts=()=>{ const I=AV3._info(),nm=I.skel,n=I.n,t=I.tri,J=I.J0,b=I.bi,g=new Int8Array(n),dom=v=>nm[I.wi[4*v]];
  for(let v=0;v<n;v++){ const d=dom(v); g[v]=/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_.*l$|^(upperarm|lowerarm|hand)_l$/.test(d)?1:/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_.*r$/.test(d)?2:/^(thigh|calf|foot|ball)_.*l$/.test(d)?3:/^(thigh|calf|foot|ball)_.*r$/.test(d)?4:0; }
  const far=[null,[],[],[],[]]; for(let v=0;v<n;v++){ const d=dom(v); if(g[v]===1||g[v]===2){ if(/^upperarm/.test(d)){ continue; } far[g[v]].push(v); } else if(g[v]>2&&/^(calf|foot|ball)/.test(d)) far[g[v]].push(v); }
  const tr=[null,[],[],[],[]]; for(let i=0;i<t.length;i+=3) for(let k=1;k<5;k++) if(g[t[i]]!==k&&g[t[i+1]]!==k&&g[t[i+2]]!==k) tr[k].push(t[i],t[i+1],t[i+2]);
  return {key:J,I,g,far,tr,dom}; };
 // how often the surface T goes round the point v (1 inside, 0 outside): the rays alone miscount where they graze an edge
 const wind=(T,P,v)=>{ let W=0; const x=P[3*v],y=P[3*v+1],z=P[3*v+2]; for(let i=0;i<T.length;i+=3){ const a=3*T[i],b=3*T[i+1],c=3*T[i+2],ax=P[a]-x,ay=P[a+1]-y,az=P[a+2]-z,bx=P[b]-x,by=P[b+1]-y,bz=P[b+2]-z,cx=P[c]-x,cy=P[c+1]-y,cz=P[c+2]-z,A=Math.hypot(ax,ay,az),B=Math.hypot(bx,by,bz),C=Math.hypot(cx,cy,cz); W+=Math.atan2(ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx),A*B*C+(ax*bx+ay*by+az*bz)*C+(ax*cx+ay*cy+az*cz)*B+(bx*cx+by*cy+bz*cz)*A); } return Math.abs(W/2/Math.PI); };
 return P=>{ const I0=AV3._info(); if(!G||G.key!==I0.J0||G.I.n!==I0.n) G=parts(); const out={};
  for(let k=1;k<5;k++){ const T=G.tr[k],V=G.far[k].filter((_,i)=>i%2===0); let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]; for(const v of V) for(let c=0;c<3;c++){ lo[c]=Math.min(lo[c],P[3*v+c]); hi[c]=Math.max(hi[c],P[3*v+c]); }
   const cnt=[0,1,2].map(()=>new Int16Array(V.length));
   for(let a=0;a<3;a++){ const u=(a+1)%3,w=(a+2)%3,cell=2,nu=Math.ceil((hi[u]-lo[u])/cell)+1,nw=Math.ceil((hi[w]-lo[w])/cell)+1,bk=new Map(); V.forEach((v,i)=>{ const q=Math.floor((P[3*v+u]-lo[u])/cell)*nw+Math.floor((P[3*v+w]-lo[w])/cell); (bk.get(q)||bk.set(q,[]).get(q)).push(i); });
    for(let i=0;i<T.length;i+=3){ const A=3*T[i],B=3*T[i+1],C=3*T[i+2],u0=Math.min(P[A+u],P[B+u],P[C+u]),u1=Math.max(P[A+u],P[B+u],P[C+u]),w0=Math.min(P[A+w],P[B+w],P[C+w]),w1=Math.max(P[A+w],P[B+w],P[C+w]); if(u1<lo[u]||u0>hi[u]||w1<lo[w]||w0>hi[w]||Math.max(P[A+a],P[B+a],P[C+a])<lo[a]) continue;
     const de=(P[B+u]-P[A+u])*(P[C+w]-P[A+w])-(P[C+u]-P[A+u])*(P[B+w]-P[A+w]); if(Math.abs(de)<1e-9) continue;
     for(let x=Math.max(0,Math.floor((u0-lo[u])/cell));x<=Math.min(nu-1,Math.floor((u1-lo[u])/cell));x++) for(let y=Math.max(0,Math.floor((w0-lo[w])/cell));y<=Math.min(nw-1,Math.floor((w1-lo[w])/cell));y++){ const L=bk.get(x*nw+y); if(!L) continue; for(const i2 of L){ const q=3*V[i2],pu=P[q+u]-P[A+u],pw=P[q+w]-P[A+w],s=(pu*(P[C+w]-P[A+w])-(P[C+u]-P[A+u])*pw)/de,r=((P[B+u]-P[A+u])*pw-pu*(P[B+w]-P[A+w]))/de; if(s<0||r<0||s+r>1) continue; const h=P[A+a]+s*(P[B+a]-P[A+a])+r*(P[C+a]-P[A+a]); if(h>P[q+a]) cnt[a][i2]++; } } } }
   let best=0,num=0,at=null; const near=new Set(T); V.forEach((v,i)=>{ if((cnt[0][i]&1)+(cnt[1][i]&1)+(cnt[2][i]&1)<2) return; let d=1e9,w=-1; for(const x of near){ const e=(P[3*x]-P[3*v])**2+(P[3*x+1]-P[3*v+1])**2+(P[3*x+2]-P[3*v+2])**2; if(e<d){ d=e; w=x; } } d=Math.sqrt(d); if(d<.4||d>9||wind(T,P,v)<.4) return; num++; if(d>best){ best=d; at=G.dom(v)+'>'+G.dom(w); } });
   if(num<5){ best=0; num=0; at=null; } out[['','armL','armR','legL','legR'][k]]=[+best.toFixed(1),num,at]; }
  return out; }; })(); };
const BODIES=[['man','male',{}],['woman','female',{}],['heavy man','male',{fat:30}],['muscular man','male',{muscle:.9}],['heavy woman','female',{build:.8}]];
const runs=await Promise.all(BODIES.map(async([name,sex,adj])=>{ const s=await boot(process.argv[2],{w:400,h:600}),pg=s.pg; await pg.evaluate(measure);
  const r=await pg.evaluate(async([sex,adj])=>{ measures.length=0; if(window.bw) bw.length=0; settings.bodyfatPct=0; settings.sex=sex; settings.heightCm=sex==='male'?175.5:162.6; settings.avatarHair={}; settings.bodyAdj=adj; openInfo('Back Squat'); const c=document.createElement('canvas'); c.style.cssText='position:fixed;left:0;top:0;width:200px;height:300px;z-index:99999'; document.body.appendChild(c); await AV3.show(c,avatarBody(),{},()=>{},()=>{},{}); AV3._freeze(true);
    const bi=AV3._info().bi,out={names:AV3.POSES,deep:{},hold:{},jump:0},go=(n,sec)=>{ let w=[0]; for(let i=0;i<sec*8;i++){ const F=AV3._sim(.125,1/24),f=F[F.length-1],d=PEN(AV3._pose(AV3._info().clock).P); for(const k in d) if(d[k][0]>w[0]) w=[d[k][0],k,d[k][2],+f.pb.toFixed(2)]; if(f.pb>=.999&&!out.hold[n]) out.hold[n]=Object.fromEntries(['upperarm_l','lowerarm_l','hand_l','upperarm_r','lowerarm_r','hand_r','Head','pelvis','spine_02','foot_l','foot_r'].map(b=>[b,f.X[bi[b]]]).concat([['psi',f.psi]])); } out.deep[n]=w; };
    go('at ease',5); for(const n of AV3.POSES){ for(let g=0;g<60&&AV3._idle().pose;g++) AV3._sim(.25); AV3._startPose(n); go(n,8.5); } return out; },[sex,adj]);
  const errs=s.errs.slice(); await s.close(); return {name,r,errs}; }));
const want=['frontDoubleBiceps','frontLatSpread','sideChest','backDoubleBiceps','backLatSpread','sideTriceps','absAndThighs','mostMuscular'];
ok('the seven mandatory poses and the most muscular are there', want.every(n=>runs[0].r.names.includes(n))&&runs[0].r.names.length===want.length, runs[0].r.names);
const GRIP={sideChest:1,sideTriceps:1};
for(const {name,r,errs} of runs){ const bad=Object.entries(r.deep).filter(([n,w])=>w[0]>(GRIP[n]?3:1.6)); ok(name+': no limb goes into the body, at ease or in any pose, on the way in or out', !bad.length, bad);
  const h=r.hold,all=want.every(n=>h[n]); ok(name+': every pose is reached', all, Object.keys(h)); if(!all) continue;
  const D=n=>{ const p=h[n],sh=(p.upperarm_l[1]+p.upperarm_r[1])/2; return {p,sh,el:Math.min(p.lowerarm_l[1],p.lowerarm_r[1])-sh,wr:Math.min(p.hand_l[1],p.hand_r[1])-sh}; };
  const f=D('frontDoubleBiceps'),b=D('backDoubleBiceps'); ok(name+': double biceps: upper arms level or a little above, fists well over the elbows', [f,b].every(q=>q.el>-1&&q.el<12&&q.wr>q.el+15), [f.el,f.wr,b.el,b.wr]);
  const l=D('frontLatSpread').p; ok(name+': lat spread: hands at the waist, elbows out and in front of the shoulders', ['l','r'].every(s=>Math.abs(l['lowerarm_'+s][0])>Math.abs(l['hand_'+s][0])+4&&l['lowerarm_'+s][2]>l['upperarm_'+s][2]&&Math.abs(l['hand_'+s][1]-l.spine_02[1])<14), l);
  const a=D('absAndThighs').p; ok(name+': abdominals and thighs: hands behind the head, one foot forward', ['l','r'].every(s=>a['hand_'+s][2]<a.Head[2]+2&&a['hand_'+s][1]>a.Head[1]-6)&&Math.abs(a.foot_l[2]-a.foot_r[2])>8, a);
  const c=h.sideChest,t=h.sideTriceps,d=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]); ok(name+': the side poses turn the body and join the hands, in front of the chest and behind the back', Math.abs(c.psi)>45&&Math.abs(t.psi)>45&&d(c.hand_l,c.hand_r)<17&&d(t.hand_l,t.hand_r)<17, [c.psi,t.psi,d(c.hand_l,c.hand_r),d(t.hand_l,t.hand_r)]);
  ok(name+': no page errors', !errs.length, errs); }
