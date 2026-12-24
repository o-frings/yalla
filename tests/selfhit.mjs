import { boot } from './lib.mjs'; import { cpus } from 'os';
// No limb goes into the rest of the body in any exercise, for the man (5 moments of the rep) and the woman (3): hands,
// forearms, lower legs and feet are measured against the closed skin of everything else. Folded arms, stacked feet and a
// forearm along the ribs press in a little as soft tissue does: up to 3.8 cm is let through
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const measure=()=>{
// how deep limbs go into the rest of the body, for the pose now: {limb:[depth cm, points inside, where]}
window.PEN=(()=>{ let G=null;
 const parts=()=>{ const I=AV3._info(),nm=I.skel,n=I.n,t=I.tri,J=I.J0,b=I.bi,g=new Int8Array(n),dom=v=>nm[I.wi[4*v]];
  for(let v=0;v<n;v++){ const d=dom(v); g[v]=/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_.*l$|^(upperarm|lowerarm|hand)_l$/.test(d)?1:/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_.*r$/.test(d)?2:/^(thigh|calf|foot|ball)_.*l$/.test(d)?3:/^(thigh|calf|foot|ball)_.*r$/.test(d)?4:0; }
  const far=[null,[],[],[],[]]; for(let v=0;v<n;v++){ const d=dom(v); if(g[v]===1||g[v]===2){ if(/^upperarm/.test(d)){ continue; } far[g[v]].push(v); } else if(g[v]>2&&/^(calf|foot|ball)/.test(d)) far[g[v]].push(v); }
  const tr=[null,[],[],[],[]]; for(let i=0;i<t.length;i+=3) for(let k=1;k<5;k++) if(g[t[i]]!==k&&g[t[i+1]]!==k&&g[t[i+2]]!==k) tr[k].push(t[i],t[i+1],t[i+2]);
  return {key:J,I,g,far,tr,dom}; };

 // how many times the surface goes round a point (1 inside, 0 outside; holes only blur it)
 const wind=(P,T,q)=>{ let s=0; const x=P[q],y=P[q+1],z=P[q+2]; for(let i=0;i<T.length;i+=3){ const A=3*T[i],B=3*T[i+1],C=3*T[i+2],a0=P[A]-x,a1=P[A+1]-y,a2=P[A+2]-z,b0=P[B]-x,b1=P[B+1]-y,b2=P[B+2]-z,c0=P[C]-x,c1=P[C+1]-y,c2=P[C+2]-z,la=Math.sqrt(a0*a0+a1*a1+a2*a2),lb=Math.sqrt(b0*b0+b1*b1+b2*b2),lc=Math.sqrt(c0*c0+c1*c1+c2*c2); s+=Math.atan2(a0*(b1*c2-b2*c1)+a1*(b2*c0-b0*c2)+a2*(b0*c1-b1*c0),la*lb*lc+(a0*b0+a1*b1+a2*b2)*lc+(b0*c0+b1*c1+b2*c2)*la+(c0*a0+c1*a1+c2*a2)*lb); } return Math.abs(s)/(2*Math.PI); };
 return P=>{ const I0=AV3._info(); if(!G||G.key!==I0.J0||G.I.n!==I0.n) G=parts(); const out={};
  for(let k=1;k<5;k++){ const T=G.tr[k],V=G.far[k].filter((_,i)=>i%2===0); let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]; for(const v of V) for(let c=0;c<3;c++){ lo[c]=Math.min(lo[c],P[3*v+c]); hi[c]=Math.max(hi[c],P[3*v+c]); }
   const cnt=[0,1,2].map(()=>new Int16Array(V.length));
   for(let a=0;a<3;a++){ const u=(a+1)%3,w=(a+2)%3,cell=2,nu=Math.ceil((hi[u]-lo[u])/cell)+1,nw=Math.ceil((hi[w]-lo[w])/cell)+1,bk=new Map(); V.forEach((v,i)=>{ const q=Math.floor((P[3*v+u]-lo[u])/cell)*nw+Math.floor((P[3*v+w]-lo[w])/cell); (bk.get(q)||bk.set(q,[]).get(q)).push(i); });
    for(let i=0;i<T.length;i+=3){ const A=3*T[i],B=3*T[i+1],C=3*T[i+2],u0=Math.min(P[A+u],P[B+u],P[C+u]),u1=Math.max(P[A+u],P[B+u],P[C+u]),w0=Math.min(P[A+w],P[B+w],P[C+w]),w1=Math.max(P[A+w],P[B+w],P[C+w]); if(u1<lo[u]||u0>hi[u]||w1<lo[w]||w0>hi[w]||Math.max(P[A+a],P[B+a],P[C+a])<lo[a]) continue;
     const de=(P[B+u]-P[A+u])*(P[C+w]-P[A+w])-(P[C+u]-P[A+u])*(P[B+w]-P[A+w]); if(Math.abs(de)<1e-9) continue;
     for(let x=Math.max(0,Math.floor((u0-lo[u])/cell));x<=Math.min(nu-1,Math.floor((u1-lo[u])/cell));x++) for(let y=Math.max(0,Math.floor((w0-lo[w])/cell));y<=Math.min(nw-1,Math.floor((w1-lo[w])/cell));y++){ const L=bk.get(x*nw+y); if(!L) continue; for(const i2 of L){ const q=3*V[i2],pu=P[q+u]-P[A+u],pw=P[q+w]-P[A+w],s=(pu*(P[C+w]-P[A+w])-(P[C+u]-P[A+u])*pw)/de,r=((P[B+u]-P[A+u])*pw-pu*(P[B+w]-P[A+w]))/de; if(s<0||r<0||s+r>1) continue; const h=P[A+a]+s*(P[B+a]-P[A+a])+r*(P[C+a]-P[A+a]); if(h>P[q+a]) cnt[a][i2]++; } } } }
   let best=0,num=0,at=null; const near=new Set(T); V.forEach((v,i)=>{ if((cnt[0][i]&1)+(cnt[1][i]&1)+(cnt[2][i]&1)<1||wind(P,T,3*v)<.5) return; let d=1e9,w=-1; for(const x of near){ const e=(P[3*x]-P[3*v])**2+(P[3*x+1]-P[3*v+1])**2+(P[3*x+2]-P[3*v+2])**2; if(e<d){ d=e; w=x; } } d=Math.sqrt(d); if(d<.4) return; num++; if(d>best){ best=d; at=G.dom(v)+'>'+G.dom(w); } });
   if(num<5){ best=0; num=0; at=null; } out[['','armL','armR','legL','legR'][k]]=[+best.toFixed(1),num,at]; }
  return out; }; })();

};
const app=process.argv[2]||'./app',K=Math.max(3,Math.min(4,cpus().length-2));
const runs=await Promise.all([...Array(K).keys()].map(async i=>{ const s=await boot(app,{w:400,h:600}),pg=s.pg; await pg.evaluate(measure);
  const r=await pg.evaluate(async([i,K])=>{ const c=document.createElement('canvas'); c.style.cssText='position:fixed;left:0;top:0;width:200px;height:300px;z-index:99999'; document.body.appendChild(c);
    const L=Object.keys(MUSCLES).filter((_,q)=>q%K===i),out={n:0,bad:[],pad:null}; settings.avatarHair={}; settings.bodyAdj={};
    for(const [sex,hc,N] of [['male',175.5,5],['female',162.6,3]]){ settings.sex=sex; settings.heightCm=hc; openInfo('Back Squat'); AV3._freeze(true);
      for(const n of L){ if(!FIG._view3(n)) continue; await AV3.show(c,avatarBody(),{},()=>{},()=>{},{fig:{vb:FIG._view3(n),yaw:.5,at:t=>FIG.pose3(n,(t%4)/4,false),sample:q=>FIG.pose3(n,q,false)}}); out.n++;
        let w=[0]; for(let k=0;k<N;k++){ const d=PEN(AV3._skinP(k*4/N).P); for(const q in d) if(d[q][0]>w[0]&&d[q][1]>=10) w=[d[q][0],d[q][1],q,d[q][2],k]; } if(w[0]>3.8) out.bad.push([n,sex,...w]);
        if(n==='Lying Lateral Raise') out.pad=Math.max(0,...AV3._fig(1).props.filter(p=>p.col==='pad'&&p.k==='obox').map(p=>p.h[0])); } }
    return out; },[i,K]); const errs=s.errs.slice(); await s.close(); return {r,errs}; }));
const n=runs.reduce((a,x)=>a+x.r.n,0),bad=runs.flatMap(x=>x.r.bad),pad=runs.map(x=>x.r.pad).find(x=>x!=null);
ok('every exercise with a 3D figure is measured, on both bodies', n>650, n);
ok('no limb goes more than 3.8 cm into the body in any of them', !bad.length, bad);
ok('the lying lateral raise has a whole bench under the body', pad>10, pad);
ok('no page errors', runs.every(x=>!x.errs.length), runs.flatMap(x=>x.errs));
