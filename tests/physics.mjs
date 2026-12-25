import { boot } from './lib.mjs';
// The mannequin moves as a body can: over every movement, technique and pose, on two bodies, measured from the skeleton alone
// at 120 moments a second. The centre of mass comes from Winter's segment masses. On the ground no leg pushes it up harder,
// lets it fall faster or shoves it sideways more than a body does; in the air it falls with 9.81 m/s²; the point where the
// floor pushes back (the zero moment point) stays under what touches the floor; and no joint snaps.
// node physics.mjs app; V=1 prints what every movement measures
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
// m/s² (up while the feet leave or land: a jump); how far (cm) the pressure point may leave the soles, 95% of the time
const LIMITS={ side:4, down:8.5, up:13, jump:19, free:[8.6,11.2], zmp:14, head:60, joint:330, kick:460 };   // (kick: the shin and foot of a kick, which stop from about 10 m/s)
const BODIES=[['man','male',175.5],['woman','female',162.6]];
const runs=await Promise.all(BODIES.map(async([name,sex,cm])=>{ const s=await boot(process.argv[2],{w:400,h:600}),pg=s.pg;
  const r=await pg.evaluate(async([sex,cm])=>{ measures.length=0; if(window.bw) bw.length=0; Object.assign(settings,{bodyfatPct:0,sex,heightCm:cm,avatarHair:{},bodyAdj:{}}); openInfo('Back Squat');
    const c=document.createElement('canvas'); c.style.cssText='position:fixed;left:0;top:0;width:200px;height:300px;z-index:99999'; document.body.appendChild(c); await AV3.show(c,avatarBody(),{},()=>{},()=>{},{}); AV3._freeze(true);
    const bi=AV3._info().bi,D=1/120,k=cm/170,W=6,mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t),dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
    const SEG=[['pelvis','neck_01',.497,.5],...['l','r'].flatMap(q=>[['upperarm_'+q,'lowerarm_'+q,.028,.436],['lowerarm_'+q,'hand_'+q,.016,.43],['thigh_'+q,'calf_'+q,.1,.433],['calf_'+q,'foot_'+q,.0465,.433]])], ENDS=[['Head',.081],...['l','r'].flatMap(q=>[['hand_'+q,.006],['foot_'+q,.0145]])];
    const com=X=>{ let m=0,o=[0,0,0]; const put=(p,w)=>{ m+=w; p.forEach((x,i)=>o[i]+=x*w); }; SEG.forEach(([a,b,w,f])=>put(mix(X[bi[a]],X[bi[b]],f),w)); ENDS.forEach(([b,w])=>put(X[bi[b]],w)); return o.map(x=>x/m); };
    const still=AV3._sim(D-1e-9,D)[0].X,low={}; for(const q of ['l','r']) low[q]=[still[bi['ball_'+q]][1],still[bi['foot_'+q]][1]];
    // what touches the floor, as points: the soles (only their front with the heel up), the hands and the crown of the head
    const touching=X=>{ const P=[]; for(const q of ['l','r']){ const A=X[bi['foot_'+q]],B=X[bi['ball_'+q]],l=Math.hypot(B[0]-A[0],B[2]-A[2])||1,u=[(B[0]-A[0])/l,(B[2]-A[2])/l]; if(B[1]<low[q][0]+1.6) for(const [s,f] of [[-4.5,6],[4.5,6],[-4.5,A[1]>low[q][1]+2?-2:-l-5],[4.5,A[1]>low[q][1]+2?-2:-l-5]]) P.push([B[0]+u[1]*s+u[0]*f,B[2]-u[0]*s+u[1]*f]);
        const h=X[bi['hand_'+q]]; if(h[1]<9*k) for(const [a,b] of [[-6,-6],[6,-6],[-6,9],[6,9]]) P.push([h[0]+a,h[2]+b]); } const h=X[bi.Head]; if(h[1]<26*k) for(const [a,b] of [[-4,-4],[4,-4],[-4,4],[4,4]]) P.push([h[0]+a,h[2]+b]); return P; };
    const outside=(P,p)=>{ P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]); const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),half=L=>{ const o=[]; for(const a of L){ while(o.length>1&&cr(o[o.length-2],o[o.length-1],a)<=0) o.pop(); o.push(a); } o.pop(); return o; },H=half(P).concat(half(P.reverse())); let m=-1e9; H.forEach((a,i)=>{ const b=H[(i+1)%H.length]; m=Math.max(m,-cr(a,b,p)/Math.hypot(b[0]-a[0],b[1]-a[1])); }); return Math.max(0,m); };
    const HEAD=['Head','pelvis','spine_03'],JOINTS=['l','r'].flatMap(q=>['hand_'+q,'lowerarm_'+q,'calf_'+q,'foot_'+q]);
    const measure=go=>{ for(let g=0;g<400&&AV3._idle().pose;g++) AV3._sim(.25,1/20); AV3._sim(.5,D); go(); const F=[]; let end=0; for(let i=0;i<4200&&end<50;i++){ const e=AV3._idle().pose,X=AV3._sim(D-1e-9,D)[0].X; F.push({X,t:e?+e.e.toFixed(2):-1,c:com(X),P:touching(X)}); if(!e) end++; }
      const n=F.length,C=F.map((f,i)=>{ const L=F.slice(Math.max(0,i-3),i+4); return [0,1,2].map(a=>L.reduce((s,g)=>s+g.c[a],0)/L.length); }),o={side:[0],down:[0],up:[0],jump:[0],head:[0],joint:[0],free:[],zmp:0},max=(q,v,...x)=>{ if(v>o[q][0]) o[q]=[+v.toFixed(1),...x]; },Z=[]; let air=[];
      for(let i=W;i<n-W;i++){ const f=F[i],a=[0,1,2].map(q=>(C[i+W][q]-2*C[i][q]+C[i-W][q])/(W*D)**2/100); if(f.P.length){ const near=F.slice(i-W-2,i+W+3).some(g=>!g.P.length); max('side',Math.hypot(a[0],a[2]),f.t); if(!near) max('down',-a[1],f.t); max(near?'jump':'up',a[1],f.t); const N=Math.max(3,9.81+a[1]),h=C[i][1]; Z.push(outside(f.P,[C[i][0]-h*a[0]/N,C[i][2]-h*a[2]/N])); }
        if(!f.P.length) air.push(f.c[1]); else { if(air.length>14){ let s0=air.length,s2=0,s4=0,q0=0,q2=0; air.forEach((v,j)=>{ const u=(j-(s0-1)/2)*D; s2+=u*u; s4+=u**4; q0+=v; q2+=v*u*u; }); o.free.push(+(-2*(s0*q2-s2*q0)/(s0*s4-s2*s2)/100).toFixed(1)); } air=[]; } }
      for(let i=2;i<n;i++) for(const [q,L] of [['head',HEAD],['joint',JOINTS]]) for(const b of L){ const p=j=>F[j].X[bi[b]]; max(q,Math.hypot(...[0,1,2].map(a=>p(i)[a]-2*p(i-1)[a]+p(i-2)[a]))/D/D/100,b,F[i].t); }
      Z.sort((a,b)=>a-b); o.zmp=+Z[Math.floor(Z.length*.95)].toFixed(1); return o; };
    const out={}; for(const n of AV3.ACTS) out[n]=measure(()=>AV3._startAct(n)); for(const n of AV3.TECHNIQUES) if(n!=='bounce') out['fight '+n]=measure(()=>AV3._startFight('x',0,[n])); for(const n of AV3.POSES) out['pose '+n]=measure(()=>AV3._startPose(n,0)); return out; },[sex,cm]);
  const errs=s.errs.slice(); await s.close(); return {name,r,errs}; }));
for(const {name,r,errs} of runs){ const A=Object.entries(r),over=k=>A.filter(([n,o])=>o[k][0]>LIMITS[k]).map(([n,o])=>[n,...o[k]]); let b; if(process.env.V) A.forEach(([n,o])=>console.log('  ',name,n,JSON.stringify(o)));
  ok(name+': '+A.length+' movements measured', A.length>=40, A.length);
  b=over('side'); ok(name+': nothing shoves the body sideways harder than its feet hold', !b.length, b);
  b=over('down').concat(over('up'),over('jump')); ok(name+': the body sinks and rises no harder than legs do it', !b.length, b);
  b=A.flatMap(([n,o])=>o.free.filter(g=>g<LIMITS.free[0]||g>LIMITS.free[1]).map(g=>[n,g])); ok(name+': in the air it falls with 9.81 m/s²', !b.length&&A.some(([n,o])=>o.free.length), b);
  b=A.filter(([n,o])=>o.zmp>LIMITS.zmp).map(([n,o])=>[n,o.zmp]); ok(name+': the floor pushes back under the feet and hands', !b.length, b);
  b=over('head').concat(over('joint').filter(([n,v,j])=>!(/kick|teep/i.test(n)&&/calf|foot/.test(j)&&v<LIMITS.kick))); ok(name+': no joint snaps', !b.length, b); ok(name+': no page errors', !errs.length, errs); }
