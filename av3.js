// Yalla: AV3, the 3D avatar (the Me page, the body view, and the exercise figures in 3D). Self-contained.
import { MCOLOR } from "./data.js";
// ---- the 3D avatar on Me: Quaternius's Universal Base Characters (CC0 1.0, quaternius.com), a smooth human body, a
// man's or a woman's, shaped to the person (avatarBody below: each body part's length from their height, sitting height,
// knee height and arm span, its thickness from their tape girths, or from their weight and training when there is no
// tape), a matte grey mannequin lit from the upper left, the eyes and brows a shade darker, each
// muscle group's patch (the neck's too) filled in its map colour by this week's sets, with soft curved borders.
// It moves on the body's own 65-bone rig, skinned with dual quaternions. It stands at ease and waits the way people
// do, strikes a bodybuilding pose now and then, and reacts when poked (Quaternius's Universal Animation Library clips,
// CC0 1.0, made for this rig: a flinch for the body or the head, a nod and a head shake; the flex is posed here).
// Physics: both feet stay planted (two-bone leg IK), a step only once the weight is on the other foot, the centre of
// mass over the feet, knees and elbows bending only the way they can, the neck within what a neck does (all checked in
// the tests). Drag to turn it; poke it and it reacts (a trained muscle: a flex for the arms, a nod elsewhere; an
// untrained one: a head shake; the rest a flinch) and the muscle's panel opens. The file (avatar.bin.gz, about 0.8 MB)
// loads the first time Me shows it and is kept by the service worker; without WebGL or gzip streams the flat figure stays. ----
const AV3=(function(){
  // the muscle groups by their number in the file (the muscle map's groups); filled when the file loads
  const NAMES=[""], HEAD=99;
  const Y0=.42, SRC="avatar.bin.gz?v=9", FPS=30;
  let data=null, loading=null, gl=null, cv=null, prog=null, U={}, A={}, B={}, nTri=0, ok=null;
  let zm=1, zmTo=1, yawTo=null, taps=new WeakMap(), yaw=Y0, pitch=.05, vyaw=0, raf=0, shapeKey="", lookKey="", tint={}, pick=0, onPick=null, onLost=null, ctr=[0,90,0], H=180, RW=55, t0=0;
  let look={sex:"m"}, visible=true, lastPose=0, poseMs=8, clock=0, frozen=false;
  // the model in use (mdl), the shaped body at rest (Q) and its joints (J0); the skinned body (P, N) and what is drawn:
  // every triangle with its own corners (PD, ND, C), so each face can be one colour
  let mdl=null, Q=null, J0=null, P=null, N=null, C=null, nDraw=0, part=null;
  let hitL=null, lastTri=-1, lastBar=null, catMode=false;   // hitL: the last tap (local); catMode: the tests' view with each group in its map colour
  const reduce=()=>!!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);
  function supported(){ if(ok!==null) return ok;
    try{ const c=document.createElement("canvas"); ok=!!(window.WebGLRenderingContext && typeof DecompressionStream!=="undefined" && (c.getContext("webgl")||c.getContext("experimental-webgl"))); }catch(e){ ok=false; } return ok; }
  // ---- quaternions [x,y,z,w] ----
  const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
  const qcon=a=>[-a[0],-a[1],-a[2],a[3]];
  const qnorm=a=>{ const l=Math.hypot(a[0],a[1],a[2],a[3])||1; return [a[0]/l,a[1]/l,a[2]/l,a[3]/l]; };
  const qlerp=(a,b,t)=>{ const s=(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3])<0?-1:1; return qnorm([a[0]+(s*b[0]-a[0])*t,a[1]+(s*b[1]-a[1])*t,a[2]+(s*b[2]-a[2])*t,a[3]+(s*b[3]-a[3])*t]); };
  function qrot(q,v){ const x=q[0],y=q[1],z=q[2],w=q[3],ix=w*v[0]+y*v[2]-z*v[1],iy=w*v[1]+z*v[0]-x*v[2],iz=w*v[2]+x*v[1]-y*v[0],iw=-x*v[0]-y*v[1]-z*v[2];
    return [ix*w+iw*-x+iy*-z-iz*-y, iy*w+iw*-y+iz*-x-ix*-z, iz*w+iw*-z+ix*-y-iy*-x]; }
  function qbetween(a,b){ const la=Math.hypot(...a)||1,lb=Math.hypot(...b)||1,u=[a[0]/la,a[1]/la,a[2]/la],v=[b[0]/lb,b[1]/lb,b[2]/lb],d=u[0]*v[0]+u[1]*v[1]+u[2]*v[2];
    // opposite directions: a half turn about a line square to them (about the vertical, as it was, a body to be turned
    // upside down only spun round where it stood)
    if(d<-.9999){ const p=Math.abs(u[0])<.9?[1,0,0]:[0,0,1],c=[u[1]*p[2]-u[2]*p[1],u[2]*p[0]-u[0]*p[2],u[0]*p[1]-u[1]*p[0]],l=Math.hypot(...c)||1; return [c[0]/l,c[1]/l,c[2]/l,0]; }
    return qnorm([u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0],1+d]); }
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], addv=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], len=a=>Math.hypot(a[0],a[1],a[2]);
  // ---- loading ----
  async function bytes(){ const r=await fetch(SRC); if(!r.ok) throw new Error("avatar "+r.status); const ab=await r.arrayBuffer(), u=new Uint8Array(ab,0,2);
    if(u[0]!==0x1f||u[1]!==0x8b) return ab;   // a server that already unzipped it
    return new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); }
  function load(){ if(!loading) loading=bytes().then(ab=>{
      const dv=new DataView(ab), hl=dv.getUint32(0,true), h=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,4,hl))), o=4+hl;
      const d={h, names:h.names, nb:h.names.length, models:{}, clips:{}};
      NAMES.length=1; Object.entries(h.regions).sort((a,b)=>a[1]-b[1]).forEach(([n,i])=>{ NAMES[i]=n; });
      for(const key of ["m","f"]){ const m=h.models[key],J=new Float32Array(3*d.nb); m.bones.forEach((b,k)=>J.set(b.h,3*k));
        d.models[key]={n:m.n, nt:m.tris, pos:new Float32Array(ab,o+m.pos,3*m.n), tri:new Uint16Array(ab,o+m.tri,3*m.tris), part:new Uint8Array(ab,o+m.part,m.n),
          wi:new Uint8Array(ab,o+m.jt,4*m.n), ww:new Uint8Array(ab,o+m.wt,4*m.n), quad:new Uint8Array(ab,o+m.quad,4*m.tris), st:new Int16Array(ab,o+m.st,6*m.tris), J, vreg:new Uint8Array(ab,o+m.vreg,m.n), vdist:new Uint8Array(ab,o+m.vdist,m.n),
          hair:Object.fromEntries((m.hair||[]).map(hs=>[hs.name,{n:hs.n,nt:hs.tris,pos:new Float32Array(ab,o+hs.pos,3*hs.n),tri:new Uint16Array(ab,o+hs.tri,3*hs.tris),dens:new Uint8Array(ab,o+hs.dens,hs.n)}]))}; }
      // the muscle layer (tools/avatar/muscles.py): each muscle's look, and per model the drawn points near it (a point
      // past the vertices is an edge's middle, counted on from them) with c across, l along, the width there, how clearly it shows
      if(h.mus){ const M=h.mus,un=(at,n)=>{ const D=new Int16Array(ab.slice(o+at,o+at+6*n)),B8=new Uint8Array(ab,o+at+6*n,2*n),i=new Int32Array(n),v=new Int16Array(4*n); let s=0; for(let k=0;k<n;k++){ s+=D[k]; i[k]=s; v[4*k]=D[n+k]; v[4*k+1]=D[2*n+k]; v[4*k+2]=B8[k]; v[4*k+3]=B8[n+k]; } return {at:i,v}; };
        for(const key of ["m","f"]) d.models[key].mus=M.list.flatMap((q,k)=>{ const e=M[key][k]; const u=un(e.at,e.n); return [[0,e.nl],[e.nl,e.n]].map(([a,z])=>Object.assign({},q,{at:u.at.slice(a,z),v:u.v.slice(4*a,4*z)},{L:e.L,W:e.W,k})); }); }
      // the rig (shared by both mannequins): parents, children, named bones, each bone's subtree
      d.par=h.models.m.bones.map(b=>b.parent); d.kids=d.par.map(()=>[]); d.par.forEach((p,k)=>{ if(p>=0) d.kids[p].push(k); });
      d.bi={}; d.names.forEach((n,k)=>{ d.bi[n]=k; });
      const sub=k=>{ const out=[k]; for(let i=0;i<out.length;i++) out.push(...d.kids[out[i]]); return out; }; d.sub=d.names.map((n,k)=>sub(k));
      // the clips: each bone's turn relative to its parent per frame (so layers blend without tearing the hands off)
      h.clips.forEach(c=>{ const q=new Int16Array(ab,o+c.q,c.frames*c.bones.length*4), tr=new Float32Array(ab,o+c.tr,c.frames*3), L=new Float32Array(c.frames*d.nb*4);
        for(let f=0;f<c.frames;f++){ const W=new Array(d.nb),drv={}; c.bones.forEach((b,i)=>{ const s=(f*c.bones.length+i)*4; drv[b]=qnorm([q[s]/32767,q[s+1]/32767,q[s+2]/32767,q[s+3]/32767]); });
          for(let k=0;k<d.nb;k++){ const p=d.par[k]; W[k]=drv[k]||(p>=0?W[p]:[0,0,0,1]); const l=p>=0?qmul(qcon(W[p]),W[k]):W[k]; L.set(l,(f*d.nb+k)*4); } }
        d.clips[c.name]={L, tr, frames:c.frames, dur:c.dur}; });
      data=d; return d; }).catch(e=>{ loading=null; throw e; });
    return loading; }
  // ---- shaping: each body part's length and thickness scaled to the person, then the whole body to their height ----
  function span(Q){ let lo=1e9,hi=-1e9; for(let i=1;i<Q.length;i+=3){ if(Q[i]<lo) lo=Q[i]; if(Q[i]>hi) hi=Q[i]; } return [lo,hi]; }
  const jp=(J,k)=>[J[3*k],J[3*k+1],J[3*k+2]];
  // b: {sex:"m"|"f", H (cm), cm:{targets in cm: sit (sitting height), knee (knee height, sitting), span (arm span),
  // neck, chest, waist, hips, thigh, calf, arm (girths)}, sw (shoulder width factor)}. The base characters are stylised
  // (a hero's chest and a narrow waist), so the body is fitted to the targets: shaped, measured the way a tape would
  // (round the hull of each cross-section; the hips, the calf and the arm at their widest), then each factor corrected
  // by target over measured, four times over. Without cm (older callers) the dlen/kg factors apply to the mesh as is.
  // the body with a hairstyle (and a beard) merged in: the hair's vertices follow the head bone alone, carry part 4
  // and a density (1 hair, 0 skin, between for a fade); the merged model is kept per choice
  function withHair(base,hr){ const st=hr&&hr.style&&base.hair[hr.style]?hr.style:"",bd=hr&&hr.beard&&base.hair.beard?1:0,key=st+"|"+bd;
    if(!st&&!bd) return base; base._mix=base._mix||{}; if(base._mix[key]) return base._mix[key];
    const parts=[st&&base.hair[st],bd&&base.hair.beard].filter(Boolean),n=base.n+parts.reduce((a,h)=>a+h.n,0),nt=base.nt+parts.reduce((a,h)=>a+h.nt,0),hd=data.bi.Head;
    const m={n,nt,base0:base,J:base.J,hair:base.hair,vreg:new Uint8Array(n),vdist:new Uint8Array(n),pos:new Float32Array(3*n),tri:new Uint16Array(3*nt),part:new Uint8Array(n),wi:new Uint8Array(4*n),ww:new Uint8Array(4*n),quad:new Uint8Array(4*nt),st:new Int16Array(6*nt),dens:new Float32Array(n)};
    m.vreg.set(base.vreg); m.vdist.set(base.vdist); m.pos.set(base.pos); m.tri.set(base.tri); m.part.set(base.part); m.wi.set(base.wi); m.ww.set(base.ww); m.quad.set(base.quad); m.st.set(base.st);
    let v0=base.n,t0=base.nt; parts.forEach(h=>{ m.pos.set(h.pos,3*v0); for(let i=0;i<3*h.nt;i++) m.tri[3*t0+i]=h.tri[i]+v0; for(let v=0;v<h.n;v++){ m.part[v0+v]=4; m.wi[4*(v0+v)]=hd; m.ww[4*(v0+v)]=255; m.dens[v0+v]=h.dens[v]/255; } v0+=h.n; t0+=h.nt; });
    return base._mix[key]=m; }
  const HIP=[[.785,.803,.142,.95],[.791,.815,.096,.94]];   // the hips' section, men and women (see core): set on the standard body
  // ---- body fat: where it lies. The fat mass is shared out over ten depots (FATR, whole percents that add up to 100): nine
  // under the skin, each with its own relief over its part of the body, and the fat inside the belly, which pushes the
  // belly's wall out from behind. A depot's volume over its own area gives its thickness: at the standard shares and body fat
  // about 15 mm on a man's belly and 7 on his thigh, 20 and 15 on a woman's, near what ultrasound finds at a normal weight ----
  const FATR=["head","arms","chest","uback","belly","flank","hips","thighs","lower","visc"], FATV=1.1, FATMAX=4, FATS=14, FATB=[1,.8,.6,1,1,1,.15,.45,.6], Hk=b=>b.H/175;   // FATV: litres of fat tissue in the depots per kg of body fat (tissue four fifths fat, .92 kg a litre; a sixth of the fat sits elsewhere: marrow, muscle, organs); FATMAX: from here on (cm) a depot thickens ever less
  let FATL=null;   // the layer on the present body: {t: thickness per point (cm), q: against the standard spread, w: the depots}
  function fatMap(){ const base=mdl.base0||mdl; if(base.fmap) return base.fmap; const n=base.n,bi=data.bi,J=base.J,pos=base.pos,fem=base===data.models.f,j=nm=>jp(J,bi[nm]),S=(x,a,b)=>{ const u=Math.max(0,Math.min(1,(x-a)/(b-a))); return u*u*(3-2*u); },G=(d,s)=>Math.exp(-(d/s)*(d/s)),D=180/Math.PI;
    let lo=1e9,hi=-1e9; for(let v=0;v<n;v++) if(!base.part[v]){ lo=Math.min(lo,pos[3*v+1]); hi=Math.max(hi,pos[3*v+1]); } const s=175/(hi-lo);   // everything below in cm of a 175 cm body
    const P0=nm=>{ const p=j(nm); return [p[0]*s,(p[1]-lo)*s,p[2]*s]; }, sh=P0("upperarm_l"),el=P0("lowerarm_l"),wr=P0("hand_l"),hp=P0("thigh_l"),kn=P0("calf_l"),an=P0("foot_l"),y1=P0("spine_01")[1],y2=P0("spine_02")[1],y3=P0("spine_03")[1],nk=P0("neck_01"),hd=P0("Head"),zt=(P0("spine_01")[2]+P0("spine_03")[2])/2;
    const o=FATR.concat("neck").map(()=>new Float32Array(n)),adf=(a,b)=>{ let d=Math.abs(a-b)%360; return d>180?360-d:d; };
    for(let v=0;v<n;v++){ if(base.part[v]) continue; const x=Math.abs(pos[3*v])*s,y=(pos[3*v+1]-lo)*s,z=pos[3*v+2]*s;
      const ax=S(x,sh[0]-3,sh[0]+4)*S(y,sh[1]-20,sh[1]-13),h=S(y,nk[1],nk[1]+5)*(1-S(x,8,12))*(1-ax),R=1-ax-h,at=Math.atan2(x,z-zt)*D;   // at: round the trunk, 0 the front, 180 the back
      const fr=1-S(at,60,105),fold=fr*(hp[1]-7+.8*Math.min(x,16))+(1-fr)*(hp[1]-9),lg=R*(1-S(y,fold-3.5,fold+3.5)),shin=1-S(y,kn[1]-6,kn[1]),T=R-lg;
      const yr=y2+.3*(y3-y2),up=S(y,yr-4,yr+4),f1=1-S(at,80,102),fb=1-S(at,46,76),hb=(1-S(y,y1-5,y1+3))*(1-fb);
      if(ax>.001){ const t=(x-sh[0])/(el[0]-sh[0]),t2=(x-el[0])/(wr[0]-el[0]),u=Math.max(0,Math.min(1,t)),yc=t<1?sh[1]+(el[1]-sh[1])*u:el[1],zc=t<1?sh[2]+(el[2]-sh[2])*u:el[2]+(wr[2]-el[2])*Math.min(1,t2),a=Math.atan2(y-yc,z-zc)*D;   // a: 0 the front, 90 the outside, 180 the back, −90 the inside
        const ua=(.34+.86*G(adf(a,-165),70)*G(t-.42,.42)+.16*G(adf(a,95),45)*(1-S(t,.2,.5)))*(1-.45*S(t,.72,1)),fa=(.42*G(adf(a,-60),80)+.24)*(1-.55*S(t2,.2,.9))*(1-S(t2,.9,1.08));
        o[0+1][v]=ax*(ua*(1-S(t,.9,1.1))+fa*S(t,.9,1.1)); }
      if(h>.001){ const e=y-hd[1],chin=G(e+1,4)*G(z-hd[2]-6,6)*G(x,5),ck=G(x-4.6,2.6)*G(e-3.2,3.2)*S(z,hd[2]+2,hd[2]+6),nkr=(1-S(e,-1,4))*(.42+.3*G(at-180,50)); o[0][v]=h*(1.3*nkr+.45*chin+.4*ck+.15*(1-S(e,3,7)))*(1-S(e,7.5,10)); o[10][v]=h*1.3*nkr*(1-S(e,-6,-1)); }   // (o[10]: what of the first one moves the surface: the neck. The face has its own fit, and gets fuller there)
      if(lg>.001){ const t=(hp[1]-y)/(hp[1]-kn[1]),u=Math.max(0,Math.min(1,t)),dx=x-hp[0]-(kn[0]-hp[0])*u,dz=z-hp[2]-(kn[2]-hp[2])*u,a=Math.atan2(dx,dz)*D;   // a: 0 the front, 90 the outside, 180 the back, −90 the inside
        const F1=fem?[.62,1.0,1.15,.72]:[.6,.62,.95,.62],th=(F1[0]*(1-.1*G(adf(a,0),40))+F1[1]*G(adf(a,105),42)*G(t-.1,.26)+F1[2]*.8*G(adf(a,-90),48)*G(t-.14,.34)+F1[3]*.35*G(adf(a,180),55)*G(t-.25,.4))*(1-.5*S(t,.45,.95))+.4*G(adf(a,-80),45)*G(t-1,.1);
        o[7][v]=lg*(1-shin)*th;
        const tl=(kn[1]-y)/(kn[1]-an[1]),w=Math.max(0,Math.min(1,tl)),ex=x-kn[0]-(an[0]-kn[0])*w,ez=z-kn[2]-(an[2]-kn[2])*w,b=Math.atan2(ex,ez)*D;
        o[8][v]=lg*shin*((.3+.75*G(adf(b,-150),75)*G(tl-.28,.3)+.25*G(adf(b,130),50)*G(tl-.25,.25)-.16*G(adf(b,-10),32))*(1-.55*S(tl,.55,.95))+.35*G(adf(b,-80),45)*G(tl,.1))*(1-S(tl,.93,1.06)); }
      if(T>.001){ const nav=y1+1.5,ny=y-(nav-3.5),bl=.72+.42*G(x,10)*G(ny,ny>0?14:8);
        o[4][v]=T*(1-up)*fb*bl*(1-.35*G(Math.hypot(x,y-nav),2.2));
        o[5][v]=T*(1-up)*(1-fb)*(1-(1-S(y,y1-5,y1+3)))*(.6+.75*G(at-104,38)*G(y-y1-3.5,6)+.35*G(at-155,24)*G(y-y1-2,7)-.12*G(at-180,9));
        const bt=G(at-150,40)*G(y-hp[1]-1,9.5);
        o[6][v]=T*(1-up)*hb*(.6+.6*bt+.25*G(at-125,30)*G(y-hp[1]-9,6)+(fem?.25:.12)*G(at-92,24)*G(y-hp[1]+4,6)-.12*G(at-180,8)*S(y,hp[1]+3,hp[1]+8));
        o[2][v]=T*up*f1*(.42+.4*(1-S(y,yr+2,yr+12))+.6*G(x-sh[0]*.55,7)*G(y-y3+2,7)+.45*G(at-72,22)*G(y-y3,8)-.12*G(x,2.6))*(1-.4*S(y,sh[1]-5,sh[1]+3));
        o[3][v]=T*up*(1-f1)*(.5+.55*G(at-140,30)*G(y-yr-4,7)+.2*G(at-112,20)*G(y-y3,9)-.1*G(at-180,9))*(1-.3*S(y,sh[1]-4,sh[1]+4));
        // inside the belly: a dome from the ribs to the groin, highest just above the navel
        o[9][v]=T*(1-S(at,62,104))*S(y,hp[1]-2,y1-1)*(1-S(y,yr+1,yr+10))*(.35+.65*G(ny-6,11)); } }
    return base.fmap=o; }
  // each depot's area on the body as shaped (its relief summed over the skin, cm²)
  function fatArea(Qs){ const W=fatMap(),base=mdl.base0||mdl,n=base.n,t=base.tri,a=new Float32Array(n); for(let i=0;i<t.length;i+=3){ const p=3*t[i],q=3*t[i+1],r=3*t[i+2],ux=Qs[q]-Qs[p],uy=Qs[q+1]-Qs[p+1],uz=Qs[q+2]-Qs[p+2],vx=Qs[r]-Qs[p],vy=Qs[r+1]-Qs[p+1],vz=Qs[r+2]-Qs[p+2],A=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/6; a[t[i]]+=A;a[t[i+1]]+=A;a[t[i+2]]+=A; }
    return W.map(w=>{ let s=0; for(let v=0;v<n;v++) s+=w[v]*a[v]; return s||1; }); }
  // the thickness at every point for a fat mass and its shares: of the layer under the skin, or (deep) with the belly's inside
  function fatThick(kg,sh,A,deep){ const W=fatMap(),n=W[0].length,T=new Float32Array(n); W.slice(0,10).forEach((w0,i)=>{ if(i===9&&!deep) return; const c=kg*1000*FATV*sh[i]/100/A[i],w=i||!deep?w0:W[10]; for(let v=0;v<n;v++) if(w[v]) T[v]+=c*w[v]; });
    for(let v=0;v<n;v++) if(T[v]>FATMAX) T[v]=FATMAX+2.5*(1-Math.exp(-(T[v]-FATMAX)/2.5)); return T; }
  // one number per point, and the points in on, moved toward their neighbours' mean (small functions: they run hot in a drag)
  function avg1(a,b,k,off,li,n){ for(let v=0;v<n;v++){ const i0=off[v],i1=off[v+1]; let x=0; for(let i=i0;i<i1;i++) x+=a[li[i]]; b[v]=i1>i0?a[v]+(x/(i1-i0)-a[v])*k:a[v]; } }
  function avgOn(a,b,on,w,off,li){ for(let j=0;j<on.length;j++){ const v=on[j],i0=off[v],i1=off[v+1],m=i1-i0,q=3*v,k=.6*w[v]; let x=0,y=0,z=0; for(let i=i0;i<i1;i++){ const u=3*li[i]; x+=a[u]; y+=a[u+1]; z+=a[u+2]; } b[q]=a[q]+(x/m-a[q])*k; b[q+1]=a[q+1]+(y/m-a[q+1])*k; b[q+2]=a[q+2]+(z/m-a[q+2])*k; } }
  // the body with this fat on it: the surface moves by what its layer differs from the standard body's. sh: the shares
  function fatten(Qs,b,sh,A){ const f=b.fat; if(!f||(Math.abs(f.kg-f.kg0)<.01&&sh.every((x,i)=>x===f.sh0[i]))) return; const T=fatThick(f.kg,sh,A,true),T0=fatThick(f.kg0,f.sh0,A,true),n=T.length; 
    // the change evened over the skin (some 4 cm), so one depot runs into the next; and where fat is laid on, the relief under
    // it blurs first: the muscles' and ribs' furrows are filled in, as on a real body (little at the buttocks, whose fold
    // stays, and not between the legs)
    const {off,li}=NB, D=new Float32Array(mdl.n),E=new Float32Array(mdl.n); for(let v=0;v<n;v++) D[v]=T[v]-T0[v]; for(let it=0;it<4;it++){ avg1(D,E,.7,off,li,mdl.n); avg1(E,D,.7,off,li,mdl.n); }
    const hy=jp(J0||mdl.J,data.bi.thigh_l)[1],kk=Hk(b),head=data.bi.Head,W=fatMap(),w=new Float32Array(n); for(let v=0;v<n;v++){ if(mdl.part[v]||mdl.wi[4*v]===head) continue; let s=0,m=0; for(let i=0;i<9;i++){ s+=W[i][v]*FATB[i]; m+=W[i][v]; } if(!m) continue; const x=ss((D[v]-.25*kk)/1.9),y=Qs[3*v+1]; w[v]=x*s/m*(1-(1-ss((Math.abs(Qs[3*v])/kk-3)/4))*(1-ss((y-hy)/(4*kk)))); }
    const on=[]; for(let v=0;v<n;v++) if(w[v]&&off[v+1]>off[v]) on.push(v); if(on.length){ let P1=Float32Array.from(Qs),P2=Float32Array.from(Qs); for(let it=0;it<FATS;it++){ avgOn(P1,P2,on,w,off,li); [P1,P2]=[P2,P1]; } Qs.set(P1); }
    let N=vnorm(Qs),M=new Float32Array(N.length); for(let it=0;it<3;it++){ avgNb(N,M,.6); [N,M]=[M,N]; }
    for(let v=0;v<n;v++){ const d=D[v]; if(!d||mdl.part[v]||mdl.wi[4*v]===head) continue; const q=3*v,l=Math.hypot(N[q],N[q+1],N[q+2])||1,x0=Qs[q]; for(let c=0;c<3;c++) Qs[q+c]+=N[q+c]/l*d; if(Qs[q+1]<hy&&Math.abs(x0)>.05&&Qs[q]*Math.sign(x0)<.12) Qs[q]=.12*Math.sign(x0); } }   // (two thighs meet, neither goes into the other)
  // the layer for drawing, and how much more or less there is at each point than the standard spread of this much fat
  function fatLayer(b,A){ const f=b.fat; if(!f) return null; const t=fatThick(f.kg,f.sh,A,false),s=fatThick(f.kg,f.sh0,A,false),even=f.sh.every((x,i)=>x===f.sh0[i]); return {t,q:even?null:t.map((x,v)=>s[v]>.02?Math.max(.25,Math.min(3.5,x/s[v])):1),w:fatMap(),A}; }
  function shape(b){ FATL=null; mdl=withHair(data.models[b.sex==="f"?"f":"m"],b.hair);
    if(!b.cm){ const r=core(b,legacy(b)); J0=r.J; H=b.H; ctr=[0,b.H*.5,0]; RW=.3*b.H; return r.Q; }
    const T=b.cm,cl=(v,a,c)=>Math.max(a,Math.min(c,v)),p={kT:1,kN:1,kTh:1,kSh:1,kA:1,ka:1,hand:1,foot:1,sw:1,g:{neck:1,chest:1,nat:1,waist:1,hips:1,thighU:1,thigh:1,thighL:1,kneeg:1,calf:1,ankle:1,arm:1,elbow:1,forearm:1,wrist:1,delt:1},hb:HIP[b.sex==="f"?1:0][0],hb2:HIP[b.sex==="f"?1:0][1],hq:HIP[b.sex==="f"?1:0][2],hw:HIP[b.sex==="f"?1:0][3],fc:{tall:0,wide:0,size:0,width:0,chin:0,jaw:0,eyes:0,proj:0,mouth:0}};
    let r=null,fA=null; for(let it=0;it<8;it++){ r=core(b,p); if(!it) seams(r.Q); roundHead(r.Q); if(it>2) evenBack(r.Q,r.J,b); if(it===7) break; if(b.fat){ if(it<4) fA=fatArea(r.Q); J0=r.J; fatten(r.Q,b,b.fat.sh0,fA); } const m=measure(r.Q,r.J,b.H),hY=b.H*1.05-T.sit,kY=T.knee-.03*b.H;
      Object.keys(p.g).forEach(k=>{ if(k!=="delt"&&T[k]&&m[k]) p.g[k]=cl(p.g[k]*T[k]/m[k],.55,1.9); });
      // hand and foot to their lengths, and the arm shared between upper arm and forearm
      if(T.abv) p.kN=cl(p.kN*Math.max(.5,1+(T.abv-(b.H-m.shy))/m.nl),.5,1.8);   // the shoulders' height, by the neck's length
      if(T.hand) p.hand=cl(p.hand*T.hand/m.hand,.7,1.4); if(T.foot) p.foot=cl(p.foot*T.foot/m.foot,.7,1.4); if(T.uafa) p.ka=cl(p.ka*Math.sqrt(T.uafa/m.uafa),.7,1.4);
      // the shoulder joints sit about 1.6 cm inside the acromions; the deltoids' outer surfaces make the bideltoid breadth and 2.5 cm more at rest, 1 cm standing (shoulders a little broader than the median)
      if(T.acro){ const c0=jp(r.J,data.bi.clavicle_l)[0]; p.sw=cl(p.sw*(T.acro/2-(b.sex==="f"?1.5:1.7)-c0)/Math.max(1,m.shx-c0),.6,1.6); }
      if(T.delt&&m.dth>.5) p.g.delt=cl(p.g.delt*(T.delt/2+1.3-m.shx)/m.dth,.4,1.6);
      // the face to the median head of that sex and height (head measures grow slowly with stature): head circumference,
      // nose root to chin and the eyes' spacing (ANSUR II); the chin's point 5 mm behind the line down from the lower lip,
      // the median profile (further forward the coarse mesh made a ledge under the lip);
      // the jaw's width at its angles a set share of the face's width at the cheekbones (both measured the same way, so
      // the mesh's own build cancels). Each step as far as a setting moves its measure; the face's width stays the mesh's.
      if(T.face){ const f=faceMeasure(r.Q),F=T.face,fc=p.fc;
        fc.size=cl(fc.size+(F.circ/f.circ-1)/.08,-3,3); if(F.hh) fc.tall=cl(fc.tall+F.hh-f.hh,-3,4); if(F.hb) fc.wide=cl(fc.wide+.7*(F.hb/f.hb-1),-.2,.25); fc.chin=cl(fc.chin+(F.msl-f.msl)/1,-3,3);
        fc.eyes=cl(fc.eyes+(F.ipd-f.ipd)/.7,-3,3); fc.proj=cl(fc.proj+((F.proj!=null?F.proj:-.5)-f.proj)/.8,-5,5); fc.jaw=cl(fc.jaw+(F.jaw-f.gon/f.biz)/.1,-2.5,2.5);
        // the mouth's height between the nose and the chin: the lower lip to the chin's bottom a set share of the nose root
        // to the chin (the mesh's mouth sat low over a short chin, 20%, which read as a recessed chin however far forward)
        if(F.lm!=null) fc.mouth=cl(fc.mouth+(F.lm-f.lm)/.9,-3,3); }
      p.kSh=cl(p.kSh*(kY-m.ank)/(m.knee-m.ank),.7,1.4); p.kTh=cl(p.kTh*(hY-kY)/(m.hip-m.knee),.7,1.4); p.kT=cl(p.kT*(b.H-hY)/(b.H-m.hip),.7,1.4);
      if(T.armL) p.kA=cl(p.kA*T.armL/m.armL,.7,1.4); else if(T.span) p.kA=cl(p.kA*(T.span-m.shw)/(m.span-m.shw),.7,1.4); }
    // a tape measurement holds with the single muscles sized too: they change where the girth sits, the fit keeps its length
    if(b.hold&&b.hold.length&&(b.msz&&Object.keys(b.msz).length||b.fat&&b.fat.sh.some((x,i)=>x!==b.fat.sh0[i]))) for(let it=0;it<3;it++){ const Qm=Float32Array.from(r.Q); if(b.fat) fatten(Qm,b,b.fat.sh,fA); muscleSize(Qm,b.msz,b.H,r.J); const m=measure(Qm,r.J,b.H);
      b.hold.forEach(k=>{ if(p.g[k]!=null&&T[k]&&m[k]) p.g[k]=cl(p.g[k]*T[k]/m[k],.45,1.8); }); r=core(b,p); roundHead(r.Q); evenBack(r.Q,r.J,b); }
    J0=r.J; H=b.H; ctr=[0,b.H*.5,0]; RW=.3*b.H;   // the camera fits a body standing or posing (the rest pose's T would make it tiny)
    if(b.fat){ fatten(r.Q,b,b.fat.sh,fA); FATL=fatLayer(b,fatArea(r.Q)); } muscleSize(r.Q,b.msz,b.H,J0); armClear(r.Q); return r.Q; }
  // each muscle group bigger or smaller on its own (−1 … +1): the surface moves out or in along its normal, up to the
  // group's own reach in cm (a big muscle more than a small one: from a lean, small muscle to a well-trained one), full
  // inside the group and fading to nothing over the last 4 cm before its border; the move is then smoothed over the
  // surface (three passes, each vertex toward its neighbours' mean) so neighbours blend without a step. Applied after
  // the fit, so it adds to the measured shape
  const MSZ={Chest:3,Lats:2.5,"Upper Back":2,"Lower Back":1.5,"Front Delts":2.2,"Side Delts":2.2,"Rear Delts":2,Biceps:2.2,Triceps:2.2,Forearms:1.1,Quads:2.6,Adductors:2,Hamstrings:2.5,Glutes:3.5,"Glute Med":2,Calves:1.2,Core:2,Neck:.9};   // about ±10% of the girth at the ends
  // each group's single muscles (or heads), as smooth shares of the group's skin that add up to one, so the whole group
  // set to one size looks the same as before; the shin's front muscle has no group of its own and gets its own field.
  // Read off the rest pose (arms out to the sides, palms down, thumbs forward): u runs from the lower chest joint (0) to
  // the neck's base (1), t along a limb's bone, a round it (0 the front, 90 the outside, 180 the back, 270 the inside)
  const HEADS={Chest:["Upper Chest","Lower Chest"],"Upper Back":["Upper Traps","Middle Traps","Lower Traps","Rotator Cuff"],Biceps:["Biceps Brachii","Brachialis"],
    Triceps:["Triceps Long Head","Triceps Lateral Head","Triceps Medial Head"],Forearms:["Brachioradialis","Forearm Flexors","Forearm Extensors"],Core:["Abs","Obliques","Serratus"],
    Quads:["Rectus Femoris","Vastus Lateralis","Vastus Medialis"],Hamstrings:["Biceps Femoris","Semitendinosus"],Calves:["Inner Gastrocnemius","Outer Gastrocnemius","Soleus"]};
  const MREACH={"Tibialis Anterior":1.4,Brachialis:3.4,Serratus:2.8,"Rotator Cuff":3,"Upper Traps":2.2,"Glute Med":3,Neck:1.7,"Side Delts":2.8,Brachioradialis:1.5,Soleus:1.5,Semitendinosus:3,Adductors:2.4};   // cm at the ends of a slider, where it differs from the group's
  function headShares(){ const base=mdl.base0||mdl; if(base.hw) return base.hw;
    const n=base.n,o={},bi=data.bi,J=base.J,pos=base.pos,jt=nm=>jp(J,bi[nm]),S=(x,a,b)=>{ const u=Math.max(0,Math.min(1,(x-a)/(b-a))); return u*u*(3-2*u); };
    const put=(id,v,w)=>{ if(w>.001) (o[id]||(o[id]=new Float32Array(n)))[v]=w; };
    const y3=jt("spine_03")[1],y2=jt("spine_02")[1],yn=jt("neck_01")[1],sh=jt("upperarm_l"),el=jt("lowerarm_l"),wr=jt("hand_l"),hp=jt("thigh_l"),kn=jt("calf_l"),an=jt("foot_l"),D=180/Math.PI;
    for(let v=0;v<n;v++){ if(base.part[v]) continue; const g=NAMES[base.vreg[v]]||"",x=Math.abs(pos[3*v]),y=pos[3*v+1],z=pos[3*v+2],h=HEADS[g];
      if(g&&!h){ put(g,v,1); continue; }
      const mix=ws=>{ let t=0; ws.forEach(w=>{ t+=w; }); h.forEach((id,i)=>put(id,v,ws[i]/(t||1))); },u=(y-y3)/(yn-y3);
      if(g==="Chest"){ const w=S(u,.28,.56); mix([w,1-w]); }
      else if(g==="Upper Back"){ const cuff=S(x,8,11.5)*(1-S(u,.74,.92)),up=S(u,.66,.86)*(1-cuff),lo=(1-S(u,.02,.3))*(1-cuff)*(1-up); mix([up,Math.max(0,1-cuff-up-lo),lo,cuff]); }
      else if(g==="Core"){ const se=S((y-y2)/(y3-y2),.25,.65)*S(x,8,11.5),ab=(1-S(x,7,10))*S(z,0,3)*(1-se); mix([ab,Math.max(0,1-se-ab),se]); }
      else if(g==="Biceps"||g==="Triceps"){ const t=(x-sh[0])/(el[0]-sh[0]),yc=sh[1]+(el[1]-sh[1])*t,zc=sh[2]+(el[2]-sh[2])*t-(g==="Triceps"?0:1),a=Math.atan2(y-yc,g==="Triceps"?-(z-zc):z-zc)*D;   // a: 0 in the middle of the muscle's side, + toward the outside of the arm
        if(g==="Biceps"){ const b=S(t,.42,.62)*S(Math.abs(a),12,34); mix([1-b,b]); }
        else { const md=S(t,.58,.8)*(1-S(a,-5,30)),la=S(a,-12,22)*(1-md); mix([Math.max(0,1-md-la),la,md]); } }
      else if(g==="Forearms"){ const t=(x-el[0])/(wr[0]-el[0]),yc=el[1]+(wr[1]-el[1])*t,zc=el[2]+(wr[2]-el[2])*t; let a=Math.atan2(y-yc,z-zc)*D;   // 0 the thumb's side, 90 the back of the forearm, −90 the palm's side
        const br=(1-S(Math.abs(a-28),28,55))*(1-S(t,.45,.72)),fl=S(-a,-5,20)*(1-S(-a,150,175))*(1-br); mix([br,fl,Math.max(0,1-br-fl)]); }
      else if(g==="Quads"||g==="Hamstrings"){ const t=(hp[1]-y)/(hp[1]-kn[1]),dx=x-hp[0],dz=z-(hp[2]+(kn[2]-hp[2])*t);
        if(g==="Hamstrings"){ const w=S(dx,-1.6,1.6); mix([w,1-w]); }
        else { const a=Math.atan2(dx,dz+2)*D,vl=S(a,18,46),vm=S(-a,14,42)*S(t,.42,.66); mix([Math.max(0,1-vl-vm),vl,vm]); } }
      else if(g==="Calves"){ const t=(kn[1]-y)/(kn[1]-an[1]),dx=x-(kn[0]+(an[0]-kn[0])*t),so=S(t,.46,.62),w=S(dx,-1.4,1.4); mix([(1-w)*(1-so),w*(1-so),so]); }
      else { const t=(kn[1]-y)/(kn[1]-an[1]); if(t<.02||t>.9||x>25) continue; const dx=x-(kn[0]+(an[0]-kn[0])*t),dz=z-(kn[2]+(an[2]-kn[2])*t),a=Math.atan2(dx,dz)*D;   // the shin's front, just outside the bone's edge
        put("Tibialis Anterior",v,S(t,.04,.2)*(1-S(t,.5,.85))*(1-S(Math.abs(a-22),22,58))); } }
    return base.hw=o; }
  // the part of the body a setting is about, 0 … 1 per point: a single muscle's share, or a stretch of the skeleton
  function spotField(id){ if(id.includes("|")) return id.split("|").reduce((a,k)=>{ const w=spotField(k); for(let v=0;v<w.length;v++) a[v]+=w[v]; return a; },new Float32Array(mdl.n));   // several parts at once: "a|b"
    if(/^fat:/.test(id)){ const i=FATR.indexOf(id.slice(4)),W=fatMap(),o=new Float32Array(mdl.n),w=W[i]; if(w) for(let v=0;v<w.length;v++) if(w[v]){ let s=i===9?1:0; if(i<9) for(let j=0;j<9;j++) s+=W[j][v]; o[v]=Math.min(1,w[v]/s); } return o; }
    if(!/^bone:/.test(id)) return headShares()[id]||HEADS[id]&&HEADS[id].reduce((a,k)=>{ const w=headShares()[k]; if(w) for(let v=0;v<w.length;v++) a[v]+=w[v]; return a; },new Float32Array(mdl.n))||[];
    const k=id.slice(5),bi=data.bi,j=nm=>jp(mdl.J,bi[nm]),pos=mdl.pos,o=new Float32Array(mdl.n),S=(x,a,b)=>{ const u=Math.max(0,Math.min(1,(x-a)/(b-a))); return u*u*(3-2*u); },band=(x,a,b,e)=>S(x,a-e,a+e)*(1-S(x,b-e,b+e));
    const sx=j("upperarm_l")[0],ex=j("lowerarm_l")[0],wx=j("hand_l")[0],pl=j("pelvis")[1],hy=j("thigh_l")[1],ky=j("calf_l")[1],ay=j("foot_l")[1],ry=j("spine_03")[1],ny=j("neck_01")[1],hd=j("Head")[1];
    for(let v=0;v<o.length;v++){ const x=Math.abs(pos[3*v]),y=pos[3*v+1],leg=1-S(y,hy-8,hy-4),tr=1-S(x,sx-1,sx+3);
      o[v]=k==="uarm"?band(x,sx,ex,1.5):k==="farm"?band(x,ex,wx,1.5):k==="hand"?S(x,wx-1,wx+2):k==="elbow"?band(x,ex-3.5,ex+3.5,1.5):k==="wrist"?band(x,wx-2.5,wx+2.5,1.5)
        :k==="thigh"?leg*S(y,ky-1.5,ky+1.5):k==="shin"?band(y,ay,ky,1.5):k==="foot"?1-S(y,ay-1,ay+3):k==="knee"?band(y,ky-5,ky+5,2):k==="ankle"?band(y,ay-2,ay+4,1.5)
        :k==="torso"?tr*band(y,pl+2,ny-3,3):k==="neck"?tr*band(y,ny-1,hd+2,2)*(1-S(x,8,11)):k==="shoulders"?band(x,6,sx+5,2.5)*S(y,ry+8,ry+13)*(1-S(y,ny+3,ny+6)):k==="ribs"?tr*band(y,ry-10,ry+12,4):k==="pelvis"?tr*band(y,pl-8,pl+8,3):0; }
    return o; }
  // how far each point moves for the asked sizes (a single muscle's own setting, else its group's), in cm at 175 cm
  function sizeField(msz){ const hw=headShares(),n=mdl.n,amp=new Float32Array(n),of={}; Object.keys(HEADS).forEach(g=>HEADS[g].forEach(id=>{ of[id]=g; }));
    Object.keys(hw).forEach(id=>{ const g=of[id],v0=msz[id]!=null?msz[id]:g?msz[g]||0:0; if(!v0) return; const w=hw[id],r=v0*(MREACH[id]||MSZ[g||id]||1);
      for(let v=0;v<w.length;v++) if(w[v]){ const e=g||MSZ[id]?Math.min(1,mdl.vdist[v]/20/4):1; amp[v]+=r*w[v]*e*e*(3-2*e); } });
    return amp; }
  function muscleSize(Qs,msz,Hh,J0){ if(!msz||!Object.keys(msz).some(k=>Math.abs(msz[k]||0)>.001)) return; const n=mdl.n,t=mdl.tri,Nv=new Float32Array(3*n);
    for(let i=0;i<t.length;i+=3){ const a=3*t[i],b=3*t[i+1],c=3*t[i+2],ux=Qs[b]-Qs[a],uy=Qs[b+1]-Qs[a+1],uz=Qs[b+2]-Qs[a+2],vx=Qs[c]-Qs[a],vy=Qs[c+1]-Qs[a+1],vz=Qs[c+2]-Qs[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      for(const q of [a,b,c]){ Nv[q]+=x; Nv[q+1]+=y; Nv[q+2]+=z; } }
    // the mesh's winding is not the same everywhere, so each normal is turned to point away from its bone's axis
    const nb=data.nb,dir=new Array(nb); for(let q=0;q<nb;q++){ const c=data.kids[q][0],v=c!=null?sub(jp(J0,c),jp(J0,q)):[0,1,0],l=len(v)||1; dir[q]=[v[0]/l,v[1]/l,v[2]/l]; }
    const k=Hh/175,amp=sizeField(msz),shin=headShares()["Tibialis Anterior"]; for(let v=0;v<n;v++) amp[v]*=k;
    // three smoothing passes over the surface: each vertex moves toward its neighbours' mean (not the separate parts)
    for(let it=0;it<3;it++){ const sum=new Float32Array(n),cnt=new Float32Array(n);
      for(let i=0;i<t.length;i+=3){ const a=t[i],b=t[i+1],c=t[i+2]; sum[a]+=amp[b]+amp[c]; sum[b]+=amp[a]+amp[c]; sum[c]+=amp[a]+amp[b]; cnt[a]+=2; cnt[b]+=2; cnt[c]+=2; }
      for(let v=0;v<n;v++) if(cnt[v]&&!mdl.part[v]&&(NAMES[mdl.vreg[v]]||(shin&&shin[v]))) amp[v]=.5*amp[v]+.5*sum[v]/cnt[v]; }   // within the muscles' own skin
    for(let v=0;v<n;v++){ if(!amp[v]||mdl.part[v]) continue;
      const bq=mdl.wi[4*v],d=dir[bq],r=[Qs[3*v]-J0[3*bq],Qs[3*v+1]-J0[3*bq+1],Qs[3*v+2]-J0[3*bq+2]],al=r[0]*d[0]+r[1]*d[1]+r[2]*d[2],rad=[r[0]-d[0]*al,r[1]-d[1]*al,r[2]-d[2]*al];
      if(Nv[3*v]*rad[0]+Nv[3*v+1]*rad[1]+Nv[3*v+2]*rad[2]<0){ Nv[3*v]=-Nv[3*v]; Nv[3*v+1]=-Nv[3*v+1]; Nv[3*v+2]=-Nv[3*v+2]; }
      const l=Math.hypot(Nv[3*v],Nv[3*v+1],Nv[3*v+2])||1,am=amp[v];
      Qs[3*v]+=Nv[3*v]/l*am; Qs[3*v+1]+=Nv[3*v+1]/l*am; Qs[3*v+2]+=Nv[3*v+2]/l*am; } }
  // how the arms hang: the upper arm down along the ribs (ARMX, its lean as a sine from vertical), the forearm turned out at
  // the elbow by the carrying angle (ARMF: up to 5° in women, 3° in men), as far as the hips and the thighs need it. The arm's
  // inner side is read off the body itself (built with the arms held out: their undersides), so the upper arm just touches the
  // chest's side and the hand passes the hip with a finger's breadth to spare
  let ARMX=.06,ARMF=.17;
  function armClear(Qs){ const bi=data.bi,arm=mdl.armV||(mdl.armV=(()=>{ const re=/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/,a=new Uint8Array(mdl.n); for(let v=0;v<mdl.n;v++) a[v]=re.test(data.names[mdl.wi[4*v]])?1:0; return a; })());
    const sh=jp(J0,bi.upperarm_l),el=jp(J0,bi.lowerarm_l),hd=jp(J0,bi.hand_l),L1=len(sub(el,sh)),L2=len(sub(hd,el)),st=1.5*H/175,nb1=Math.ceil(L1/st)+1,nb2=Math.ceil((L2+9*H/175)/st)+1,r1=new Float32Array(nb1),r2=new Float32Array(nb2),u1=nrm(sub(el,sh)),u2=nrm(sub(hd,el));
    for(let v=0;v<mdl.n;v++){ if(!arm[v]||Qs[3*v]<0) continue; const nm=data.names[mdl.wi[4*v]],up=/^upperarm/.test(nm),o=up?sh:el,u=up?u1:u2,p=[Qs[3*v]-o[0],Qs[3*v+1]-o[1],Qs[3*v+2]-o[2]],t=dot(p,u),r=-(p[1]-u[1]*t),i=Math.round(t/st),R=up?r1:r2; if(i>=0&&i<R.length) R[i]=Math.max(R[i],r); }
    const side=new Map(),el0=sh[1]-L1; for(let v=0;v<mdl.n;v++){ if(arm[v]||mdl.part[v]) continue; const y=Qs[3*v+1],z=Qs[3*v+2]-sh[2]-1*H/175-.23*Math.max(0,el0-y); if(z>7*H/175||z<-(y<el0?5:8)*H/175) continue; const i=Math.round(y/st),x=Math.abs(Qs[3*v]); if(!(side.get(i)>=x)) side.set(i,x); }
    const wide=y=>{ const i=Math.round(y/st); return Math.max(side.get(i-1)||0,side.get(i)||0,side.get(i+1)||0); };
    let a=.03,f=0,ex=0,ey=0; for(let i=0;i<nb1;i++){ const t=i*st; if(t<.12*H||t>L1) continue; a=Math.max(a,(wide(sh[1]-t)+r1[i]-sh[0]+.2)/t); }
    // broad hips: the elbow goes out only as far as leaves the forearm within the elbow's own angle to the upper arm
    for(;;a+=.005){ ex=sh[0]+L1*a; ey=sh[1]-L1*Math.sqrt(1-a*a); f=.06; for(let i=0;i<nb2;i++){ const t=i*st; if(t<.03*H) continue; f=Math.max(f,(wide(ey-t*.97)+Math.min(r2[i],.026*H)-ex-.8+1.7*Math.min(1,t/(.1*H)))/t); } if(f<=a+(look.sex==="f"?.08:.06)||a>.6) break; }
    ARMX=Math.min(.62,a);
    ARMF=Math.min(.62,f); }
  // ---- the face, shaped in the head's own rest-pose space (the base characters carry no blend shapes): landmarks
  // found on the mesh (the eyes and brows are their own meshes; the nose tip is the most forward point between the eyes
  // and the mouth; the chin the lowest front point of the head), then smooth local moves, each fading out with distance
  // so the surface stays whole: head size about the head joint; face width and the cheeks' fullness across the mid
  // face; the jaw's width below the mouth; the chin's length; the nose's length forward; the eyes' spacing and size;
  // the brows' height. Each setting is −1 … +1, a few millimetres to about a centimetre either way.
  function faceMarks(){ if(mdl.face) return mdl.face; const P0=mdl.pos,n=mdl.n,bi=data.bi,hj=jp(mdl.J,bi.Head),hd=k=>mdl.wi[4*k]===bi.Head;
    const c=(f)=>{ let s=[0,0,0],m=0; for(let v=0;v<n;v++) if(f(v)){ s[0]+=P0[3*v];s[1]+=P0[3*v+1];s[2]+=P0[3*v+2];m++; } return m?s.map(x=>x/m):null; };
    const eL=c(v=>mdl.part[v]===2&&P0[3*v]>0),eR=c(v=>mdl.part[v]===2&&P0[3*v]<0),br=c(v=>mdl.part[v]===3);
    let nose=null,chin=null,top=-1e9,zf=-1e9;
    for(let v=0;v<n;v++){ if(mdl.part[v]||!hd(v)) continue; const x=P0[3*v],y=P0[3*v+1],z=P0[3*v+2]; top=Math.max(top,y);
      if(Math.abs(x)<1.5&&y<eL[1]-1&&y>eL[1]-7&&(!nose||z>nose[2])) nose=[x,y,z];
      if(Math.abs(x)<2&&z>hj[2]&&(!chin||y<chin[1])) chin=[x,y,z]; }
    const mouth=nose[1]-(nose[1]-chin[1])*.45,pick=(ok,score)=>{ let b=-1,bs=-1e9; for(let v=0;v<n;v++){ if(mdl.part[v]||!hd(v)) continue; const p=[P0[3*v],P0[3*v+1],P0[3*v+2]]; if(!ok(p)) continue; const sc=score(p); if(sc>bs){ bs=sc; b=v; } } return b; };
    // vertices that mark where the tape and calipers go: the chin's most forward point (pogonion), the lower lip's
    // (labrale inferius), the chin's lowest front point (menton), the nose's root (sellion)
    // (the chin's point below the hollow between the lower lip and the chin: searched up to 60% of the way to the mouth,
    // it found the lower lip's underside, so the chin was fitted lip against lip and left recessed)
    const lip=pick(p=>Math.abs(p[0])<1.5&&p[1]>mouth-1.8&&p[1]<mouth+.4,p=>p[2]),lipY0=P0[3*lip+1],
      fold=pick(p=>Math.abs(p[0])<1.5&&p[1]>chin[1]+.8&&p[1]<lipY0-.3&&p[2]>hj[2],p=>-p[2]),foldY=fold>=0?P0[3*fold+1]:chin[1]+(lipY0-chin[1])*.55,
      pog=pick(p=>Math.abs(p[0])<1.5&&p[1]>chin[1]+.3&&p[1]<foldY,p=>p[2]),
      men=pick(p=>Math.abs(p[0])<1.5&&p[2]>hj[2],p=>-p[1]),sel=pick(p=>Math.abs(p[0])<1&&Math.abs(p[1]-(eL[1]+.6))<1,p=>-p[2]);
    const head=new Uint8Array(n); for(let v=0;v<n;v++) head[v]=!mdl.part[v]&&hd(v)?1:0;
    // the chin's move is whole at its point and gone by the lower lip's lowest edge
    const pogY=P0[3*pog+1],lipY=Math.min(P0[3*lip+1]-.4,pogY+(mouth-pogY)*.75);
    return mdl.face={hj,eL,eR,eye:(eL[1]+eR[1])/2,brow:br?br[1]:eL[1]+2.2,nose,chin:chin[1],mouth,top,pog,lip,men,sel,head,pogY,lipY}; }
  function faceShape(fc){ const src=mdl.pos; if(!fc||!Object.keys(fc).some(k=>Math.abs(fc[k]||0)>.001)) return src;
    const F=faceMarks(),out=new Float32Array(src),n=mdl.n,bi=data.bi,sm=u=>{ u=Math.max(0,Math.min(1,u)); return u*u*(3-2*u); },gs=(d,r)=>Math.exp(-(d*d)/(2*r*r)),V=k=>fc[k]||0;
    const [hx,hy,hz]=F.hj,ey=F.eye,cy=F.chin,my=F.mouth;
    for(let v=0;v<n;v++){ const pt=mdl.part[v]; if(!pt&&mdl.wi[4*v]!==bi.Head&&mdl.wi[4*v]!==bi.neck_01) continue;
      let x=src[3*v],y=src[3*v+1],z=src[3*v+2]; const wh=sm((y-(cy-1.5))/3.5),wf=sm((z-(hz-3))/6),sx=x>=0?1:-1;
      // head size: about the head joint, the neck below the chin left as it is
      const k=1+.08*V("size")*wh; x=hx+(x-hx)*k; y=hy+(y-hy)*k; z=hz+(z-hz)*k;
      // the whole head broader or narrower (its breadth above the ears)
      x*=1+V("wide")*wh;
      // the skull above the brows taller or lower (the head's height, chin to crown)
      if(V("tall")) y+=V("tall")*sm((y-ey)/(F.top-ey));
      // face width and fullness across the mid face; the jaw below the mouth
      x*=1+(.08*V("width")+.07*V("full"))*wf*wh*sm((y-(cy-1))/3)*sm((F.brow+3-y)/3);
      // the jaw: the lower face from below the cheekbones to the chin, its angles most, the back of the head left alone
      x*=1+.14*V("jaw")*sm((ey-1-y)/5)*sm((y-(cy-4))/4)*sm((z-(hz-6))/8);
      // the chin longer or shorter: the lower face moves down or up, most at the chin
      y-=1.0*V("chin")*sm((my-y)/Math.max(1,my-cy+1))*sm((y-(cy-4))/4)*wf;
      // the mouth higher or lower between the nose and the chin: most at the mouth, nothing at the nose or the chin's
      // bottom, across the front of the lower face (a higher mouth lengthens the chin below it)
      { const ny=F.nose[1]-.8,wm=y<my?sm((y-cy)/Math.max(.5,my-cy)):sm((ny-y)/Math.max(.5,ny-my)); y+=.9*V("mouth")*wm*wf*sm((5.5-Math.abs(x))/3); }
      // the chin forward or back (how recessed it is), most at its point, fading by the lower lip and under the jaw
      z+=.8*V("proj")*sm((F.lipY-y)/Math.max(.5,F.lipY-F.pogY))*sm((y-(cy-4))/4)*sm((z-(hz-1))/5);
      // the nose forward or back, around its tip
      z+=.7*V("nose")*gs(x,1.4)*gs(y-F.nose[1],2.2)*sm((z-(F.nose[2]-2.6))/1.4);
      // the nose narrower or wider, across its wings
      x*=1+.35*V("nosew")*gs(y-(F.nose[1]-.5),1.3)*sm((2.6-Math.abs(x))/1.4)*sm((z-(F.nose[2]-3))/1.5);
      // the lips thinner or fuller: out from the face and taller about the mouth's line
      { const lz=src[3*F.lip+2],wl=gs(x,1.8)*gs(y-my,.9)*sm((z-(lz-1.5))/1); z+=.5*V("lips")*wl; y=my+(y-my)*(1+.3*V("lips")*wl); }
      // the mouth narrower or wider, its corners in or out
      x*=1+.24*V("mouthw")*gs(y-my,1)*sm((3.5-Math.abs(x))/1.5)*wf;
      // the cheekbones flatter or stronger: out and forward under the outer eyes
      { const wc=gs(y-(ey-2.2),1.4)*gs(Math.abs(x)-(Math.abs((x>=0?F.eL:F.eR)[0])+1),1.6)*wf; x+=sx*.7*V("cheeks")*wc; z+=.35*V("cheeks")*wc; }
      // the forehead sloped back or upright: its upper part forward or back above the brows
      z+=.9*V("forehead")*sm((y-(F.brow+.8))/2)*sm((F.top-2-y)/3)*sm((z-hz)/4);
      // the back of the head flatter or rounder
      z-=1.2*V("crown")*sm((hz+1-z)/8)*sm((y-(ey-2))/6);   // (fading over the crown and toward the ears, so the head stays round on top)
      // the eyes (and the skin round them, and the brows) apart or together; the eyes bigger or smaller
      const eC=x>=0?F.eL:F.eR,de=Math.hypot(x-eC[0],y-eC[1]);
      x+=sx*.35*V("eyes")*(pt===2||pt===3?1:gs(de,2)*wf);
      if(pt===2){ const kk=1+.12*V("eyesize"); x=eC[0]+sx*.35*V("eyes")+(x-eC[0]-sx*.35*V("eyes"))*kk; y=eC[1]+(y-eC[1])*kk; z=eC[2]+(z-eC[2])*kk; }
      // the brows up or down (the skin under them following)
      y+=.45*V("brows")*(pt===3?1:gs(y-F.brow,1.3)*gs(Math.abs(x)-Math.abs(eC[0]),2.6)*wf);
      out[3*v]=x; out[3*v+1]=y; out[3*v+2]=z; }
    return out; }
  // the older inputs: lengths in cm against the mesh, thickness factors against it
  function legacy(b){ const J=mdl.J,bi=data.bi,cl=(v,a,c)=>Math.max(a,Math.min(c,v)),dl=b.dlen||{},kg=b.kg||{},g=k=>cl(kg[k]||1,.7,1.45);
    const [lo0,hi0]=span(mdl.pos),s0=b.H/(hi0-lo0),dist=(a,c)=>len(sub(jp(J,bi[a]),jp(J,bi[c])))*s0;
    return {kT:cl(1+(dl.torso||0)/((J[3*bi.neck_01+1]-J[3*bi.pelvis+1])*s0),.8,1.25),kTh:cl(1+(dl.thigh||0)/dist("thigh_l","calf_l"),.8,1.25),
      kSh:cl(1+(dl.shin||0)/dist("calf_l","foot_l"),.8,1.25),kA:cl(1+(dl.arm||0)/(dist("upperarm_l","lowerarm_l")+dist("lowerarm_l","hand_l")),.8,1.25),sw:1,
      g:{neck:g("neck"),chest:g("chest"),waist:g("waist"),hips:g("hips"),thigh:g("thigh"),calf:g("calf"),arm:g("arm")}}; }
  // the shaped body at rest for factors p: each part's length (kT trunk, kTh thigh, kSh shin, kA arm) and thickness (g)
  // the mesh is built with its arms held out and the shoulders drawn back (the collarbones point 29° backward), so a
  // hanging arm sat at the chest's back edge; standing at ease they point about 20° back: turned forward by this much
  const PROTRACT=12, SIDE=[[.007,.64,.010],[.018,.645,.014]];   // SIDE (men, women): how far the waist goes back, at what height, and how far the buttocks go down (shares of the height)
  function core(b,p){ const fsum={},fitted=b.cm&&b.cm.face?new Set(["tall","wide","size","chin","eyes","proj","jaw","mouth"]):new Set(); Object.keys(Object.assign({},b.face||{},p.fc||{})).forEach(k=>{ fsum[k]=(fitted.has(k)?0:((b.face||{})[k]||0))+((p.fc||{})[k]||0); });
    const J=mdl.J,nb=data.nb,bi=data.bi,par=data.par,n=mdl.n,src=faceShape(fsum),g=k=>p.g[k];
    // each bone's direction at rest (toward its first child; a last bone keeps its parent's)
    const dir=new Array(nb); for(let k=0;k<nb;k++){ const c=data.kids[k][0]; let v=c!=null?sub(jp(J,c),jp(J,k)):null;
      if(!v||len(v)<.5) v=par[k]>=0?dir[par[k]]:[0,1,0]; const l=len(v); dir[k]=[v[0]/l,v[1]/l,v[2]/l]; }
    const kT=p.kT,kTh=p.kTh,kSh=p.kSh,kA=p.kA;
    const LK=new Float32Array(nb).fill(1),GK=new Float32Array(nb).fill(1),set=(nm,l,gg)=>{ ["","_l","_r"].forEach(sx=>{ const k=bi[nm+sx]; if(k!=null){ LK[k]=l; GK[k]=gg; } }); };
    const B=nm=>(b.bone&&b.bone[nm])||1,kS=kT*B("torso");   // the skeleton's own settings: each part's length or breadth against the standard
    set("spine_01",kS,g("waist")); set("spine_02",kS,(g("chest")+g("waist"))/2); set("spine_03",kS,g("chest")); set("neck_01",kT*(p.kN||1)*B("neck"),g("neck")); set("pelvis",1,g("hips"));
    set("thigh",kTh,g("thigh")); set("calf",kSh,g("calf")); set("upperarm",kA*(p.ka||1)*B("uarm"),g("arm")); set("lowerarm",kA/(p.ka||1)*B("farm"),g("forearm")||1); const pf=(p.foot||1)*B("foot"),ph=(p.hand||1)*B("hand"); set("foot",pf,1); set("ball",pf,1);
    if(ph!==1) data.names.forEach((nm,q)=>{ if(/^(hand|index|middle|ring|pinky|thumb)_/.test(nm)) LK[q]=GK[q]=ph; }); set("clavicle",p.sw||1,g("delt")||1);   // the collarbones' length sets the shoulders' breadth
    const UA=new Uint8Array(nb),UAL=new Float32Array(nb); ["upperarm_l","upperarm_r"].forEach(nm=>{ const k=bi[nm],c=data.kids[k][0]; UA[k]=1; UAL[k]=len(sub(jp(J,c),jp(J,k))); });
    const PR=[bi.clavicle_l,bi.clavicle_r],pa=PROTRACT*Math.PI/180,pc=Math.cos(pa),ps=Math.sin(pa),pro=(k,v)=>k===PR[0]?[v[0]*pc-v[2]*ps,v[1],v[2]*pc+v[0]*ps]:k===PR[1]?[v[0]*pc+v[2]*ps,v[1],v[2]*pc-v[0]*ps]:v;
    // the joints move with the lengths; a hip's or a shoulder's offset sideways widens with the hips or the chest (and the shoulder setting)
    const J1=new Float32Array(3*nb);
    for(let k=0;k<nb;k++){ const q=par[k]; if(q<0){ J1.set(jp(J,k),3*k); continue; } const v=sub(jp(J,k),jp(J,q)),d=dir[q],al=v[0]*d[0]+v[1]*d[1]+v[2]*d[2],pe=[v[0]-d[0]*al,v[1]-d[1]*al,v[2]-d[2]*al];
      const wk=q===bi.pelvis||q===bi.spine_03?Math.sqrt(GK[q]):q===bi.hand_l||q===bi.hand_r?GK[q]:1; const o=pro(q,[0,1,2].map(i=>d[i]*al*LK[q]+pe[i]*wk*(i===0&&q===bi.pelvis?B("pelvis"):1))); for(let i=0;i<3;i++) J1[3*k+i]=J1[3*q+i]+o[i]; }
    // the trunk's thickness by height, so each tape girth lands where it is taken: the hips at the pelvis, the waist
    // between the lower and middle spine, the chest at the upper spine, the neck at its middle; smooth in between,
    // about the spine's line at that height
    const yJ=nm=>J[3*bi[nm]+1],zJ=nm=>J[3*bi[nm]+2],lm=[[yJ("pelvis"),g("hips")],[yJ("spine_01")+.4*(yJ("spine_02")-yJ("spine_01")),g("waist")],[yJ("spine_02")+.1*(yJ("spine_03")-yJ("spine_02")),g("nat")||(g("waist")+g("chest"))/2],[yJ("spine_03")+.17*(yJ("neck_01")-yJ("spine_03")),g("chest")],[yJ("neck_01")+4,g("neck")]];
    const tf=y=>{ if(y<=lm[0][0]) return lm[0][1]; for(let i=1;i<lm.length;i++) if(y<=lm[i][0]){ const u=(y-lm[i-1][0])/(lm[i][0]-lm[i-1][0]),e=u*u*(3-2*u); return lm[i-1][1]+(lm[i][1]-lm[i-1][1])*e; } return lm[lm.length-1][1]; };
    const sp=["pelvis","spine_01","spine_02","spine_03","neck_01"].map(nm=>[yJ(nm),zJ(nm)]),zc=y=>{ if(y<=sp[0][0]) return sp[0][1]; for(let i=1;i<sp.length;i++) if(y<=sp[i][0]) return sp[i-1][1]+(sp[i][1]-sp[i-1][1])*(y-sp[i-1][0])/(sp[i][0]-sp[i-1][0]); return sp[sp.length-1][1]; };
    const TR=new Uint8Array(nb); ["pelvis","spine_01","spine_02","spine_03","neck_01"].forEach(nm=>{ TR[bi[nm]]=1; });
    // the belly: past a median waist the front of the trunk swells more than the back, most at the navel, fading by the
    // hips and the lower ribs (the tape fit then sets the girth)
    const sm=u=>{ u=Math.max(0,Math.min(1,u)); return u*u*(3-2*u); };
    const yw=(yJ("spine_01")+yJ("spine_02"))/2,bel=Math.max(0,g("waist")-1)*(b.sex==="f"?.35:.6),bw=y=>{ const u=1-Math.abs(y-yw)/((yJ("spine_03")-yJ("pelvis"))*.55); return u<=0?0:u*u*(3-2*u); };
    // the rib cage and the pelvis broader or narrower from side to side (their girths are fitted after), and the joints of
    // the limbs thicker or thinner, each fading out along the bones that meet there
    const bump=(y,c,up,dn)=>1-sm(Math.abs(y-c)/(y>c?up:dn)),yr=yJ("spine_03"),wide=y=>1+(B("ribs")-1)*bump(y,yr,24,26)+(B("pelvis")-1)*bump(y,yJ("pelvis"),20,26);
    const JT=new Array(nb).fill(null),jl=B("elbow")+B("wrist")+B("knee")+B("ankle")!==4; if(jl) [["upperarm",null,"elbow"],["lowerarm","elbow","wrist"],["hand","wrist",null],["thigh",null,"knee"],["calf","knee","ankle"],["foot","ankle",null]].forEach(([nm,a,e])=>["_l","_r"].forEach(sx=>{ const q=bi[nm+sx],c=data.kids[q][0]; JT[q]=[a,e,len(sub(jp(J,c),jp(J,q)))]; }));
    const JW={elbow:5,wrist:4,knee:7,ankle:5.5},knob=(q,al)=>{ const e=JT[q]; if(!e) return 1; let f=1; if(e[0]) f+=(B(e[0])-1)*Math.exp(-(al/JW[e[0]])*(al/JW[e[0]])); if(e[1]) f+=(B(e[1])-1)*Math.exp(-((e[2]-al)/JW[e[1]])*((e[2]-al)/JW[e[1]])); return f; };
    // the limbs' thickness along each bone (share of its length, factor), smooth in between: the thigh under the buttock, at
    // its middle and above the kneecap, the calf at its belly, the ankle, the forearm's belly and the wrist, each its own
    const LB=new Array(nb).fill(null); if(g("ankle")) ["_l","_r"].forEach(sx=>{ const el=g("elbow"); [["thigh",[[.23,g("thighU")],[.55,g("thigh")],[.9,g("thighL")],[1,g("kneeg")]]],["calf",[[0,g("kneeg")],[.27,g("calf")],[.86,g("ankle")]]],["upperarm",[[.55,g("arm")],[1,el]]],["lowerarm",[[0,el],[.25,g("forearm")],[.95,g("wrist")]]]].forEach(([nm,q])=>{ const k=bi[nm+sx],c=data.kids[k][0]; LB[k]={q,l:len(sub(jp(J,c),jp(J,k)))}; }); });
    const along=(k,al)=>{ const {q,l}=LB[k],t=al/l; if(t<=q[0][0]) return q[0][1]; for(let i=1;i<q.length;i++) if(t<=q[i][0]){ const e=sm((t-q[i-1][0])/(q[i][0]-q[i-1][0])); return q[i-1][1]+(q[i][1]-q[i-1][1])*e; } return q[q.length-1][1]; };
    // each vertex: along its bones by their length factor, out from them by their thickness factor (the trunk's by height)
    const Q=new Float32Array(3*n);
    for(let v=0;v<n;v++){ let x=0,y=0,z=0; const vy=src[3*v+1],ft=tf(vy),wd=wide(vy),zz=zc(vy);
      for(let i=0;i<4;i++){ const w=mdl.ww[4*v+i]; if(!w) continue; const k=mdl.wi[4*v+i],f=w/255,d=dir[k];
        const r=[src[3*v]-J[3*k],src[3*v+1]-J[3*k+1],src[3*v+2]-J[3*k+2]];
        const trunkAt=kk=>{ const rr=[src[3*v]-J[3*kk],src[3*v+1]-J[3*kk+1],src[3*v+2]-J[3*kk+2]],dz=zz-J[3*kk+2],fz=(rr[2]-dz)>0?ft*(1+bel*bw(vy)):ft; return [J1[3*kk]+rr[0]*ft*wd,J1[3*kk+1]+rr[1]*LK[kk],J1[3*kk+2]+dz+(rr[2]-dz)*fz]; };
        if(TR[k]){ const t=trunkAt(k); x+=f*t[0]; y+=f*t[1]; z+=f*t[2]; continue; }
        const al=r[0]*d[0]+r[1]*d[1]+r[2]*d[2];
        // the upper arm's top third is the deltoid: its own thickness, blending into the arm's by the middle
        const gb=LB[k]?along(k,al):GK[k],gk=(UA[k]?(g("delt")||1)+(gb-(g("delt")||1))*sm((al/UAL[k]-.12)/.33):gb)*(jl?knob(k,al):1);
        let px=J1[3*k]+d[0]*al*LK[k]+(r[0]-d[0]*al)*gk,py=J1[3*k+1]+d[1]*al*LK[k]+(r[1]-d[1]*al)*gk,pz=J1[3*k+2]+d[2]*al*LK[k]+(r[2]-d[2]*al)*gk;
        if(k===PR[0]||k===PR[1]){ const o=pro(k,[px-J1[3*k],py-J1[3*k+1],pz-J1[3*k+2]]); px=J1[3*k]+o[0]; py=J1[3*k+1]+o[1]; pz=J1[3*k+2]+o[2]; }
        // near the hip joint a thigh's flesh joins the trunk's, and under the jaw the head's joins the neck's: blend into
        // the trunk's thickening there, so the join stays smooth and the neck's girth follows the build. Not the face in
        // front of the neck: the neck's thickening is about the spine's line, far behind the chin, and a thinner neck drew
        // the chin and jaw back with it (the recessed chin)
        const ub=k===bi.thigh_l||k===bi.thigh_r?sm((vy-(yJ("thigh_l")-14))/16):k===bi.Head?sm((yJ("Head")+2-vy)/7)*(1-sm((src[3*v+2]-(zJ("neck_01")+3))/3)):0;
        if(ub>0){ const t=trunkAt(k===bi.Head?bi.neck_01:bi.pelvis); px+=(t[0]-px)*ub; py+=(t[1]-py)*ub; pz+=(t[2]-pz)*ub; }
        x+=f*px; y+=f*py; z+=f*pz; }
      Q[3*v]=x; Q[3*v+1]=y; Q[3*v+2]=z; }
    // the hips' section: the mesh's is rounder than a real one, so its breadth is set at the hip joints (hb2) and at the
    // tops of the thighs (hb), fading by the navel and the lower thigh, the joints with it; the waist's at the navel (hw); and what stands out most to the
    // front and the back is drawn in (hq), which leaves the buttocks full and less far out. The girths are fitted after
    if(p.hb&&(p.hb!==1||p.hb2!==1||p.hq)){ const yh=J1[3*bi.thigh_l+1],yk=J1[3*bi.calf_l+1],L=yh-yk,y1=yh-.18*L,yn=J1[3*bi.spine_01+1]+.4*(J1[3*bi.spine_02+1]-J1[3*bi.spine_01+1]),sq=y=>(1+((p.hw||1)-1)*(1-sm(Math.abs(y-yn)/((y>yn?.45:.3)*L))))*(1+(y>yh?(p.hb2-1)*(1-sm((y-yh)/(.34*L))):y>y1?(p.hb-1)+(p.hb2-p.hb)*sm((y-y1)/(yh-y1)):(p.hb-1)*(1-sm((y1-.1*L-y)/(.6*L))))),
        z0=J1[3*bi.thigh_l+2],Rz=.08*(span(Q)[1]-span(Q)[0]),dq=y=>p.hq*(y>yh?1-sm((y-yh-.06*L)/(.36*L)):1-sm((yh-.05*L-y)/(.4*L)));
      for(let v=0;v<n;v++){ const y=Q[3*v+1]; if(y>yn+.45*L) continue; Q[3*v]*=sq(y); const q=dq(y); if(q>0){ const r=(Q[3*v+2]-z0)/Rz,a=Math.min(1.15,Math.abs(r)); Q[3*v+2]=z0+Rz*r*(1-q*a*a); } } ["thigh_l","thigh_r"].forEach(k=>{ J1[3*bi[k]]*=sq(J1[3*bi[k]+1]); }); }
    // the side view: the mesh's low back is hollow (7 cm in the woman), its belly as far forward as the chest, and its buttocks stand
    // out most 3 to 5 cm too high. The waist goes back over the hips and the buttocks' fullest point down to its height in ANSUR II
    { const [a,c]=span(Q),h=c-a,SD=SIDE[b.sex==="f"?1:0],sw=y=>{ const u=(y-a)/h; return -SD[0]*h*(u<SD[1]?sm((u-.52)/(SD[1]-.52)):1-sm((u-SD[1])/(.8-SD[1]))); },zh=J1[3*bi.thigh_l+2];
      for(let v=0;v<n;v++){ if(mdl.part[v]||mdl.armV&&mdl.armV[v]) continue; const y=Q[3*v+1],u=(y-a)/h; if(u<.45||u>.8) continue; Q[3*v+1]-=SD[2]*h*(u<.535?sm((u-.45)/.085):1-sm((u-.535)/.1))*sm((zh-1-Q[3*v+2])/(.035*h)); Q[3*v+2]+=sw(y); }
      ["spine_01","spine_02","spine_03"].forEach(m=>{ J1[3*bi[m]+2]+=.3*sw(J1[3*bi[m]+1]); }); }   // the spine's joints follow less: they keep the low back's arch
    // then the whole body to the person's height, standing on the floor
    const [lo,hi]=span(Q),k=b.H/(hi-lo); for(let i=0;i<Q.length;i+=3){ Q[i]*=k; Q[i+1]=(Q[i+1]-lo)*k; Q[i+2]*=k; }
    for(let i=0;i<J1.length;i+=3){ J1[i]*=k; J1[i+1]=(J1[i+1]-lo)*k; J1[i+2]*=k; }
    return {Q,J:J1}; }
  // the face measured as ANSUR measures it, on the shaped body: head circumference (the widest slice above the brows),
  // face width across the cheekbones, nose root to chin, the arc from ear to ear round the chin (on the surface, in the
  // plane through both ears' fronts and the chin), the distance between the eyes, and how far the chin sits behind
  // the lower lip
  function faceMeasure(Qs){ const F=faceMarks(),n=mdl.n,hv=F.head,at=v=>[Qs[3*v],Qs[3*v+1],Qs[3*v+2]];
    let hy0=1e9,hy1=-1e9,zc=0,cnt=0; for(let v=0;v<n;v++) if(hv[v]){ hy0=Math.min(hy0,Qs[3*v+1]); hy1=Math.max(hy1,Qs[3*v+1]); }
    const eye=(side)=>{ let s=[0,0,0],m=0; for(let v=0;v<n;v++) if(mdl.part[v]===2&&(Qs[3*v]>0)===(side>0)){ s[0]+=Qs[3*v];s[1]+=Qs[3*v+1];s[2]+=Qs[3*v+2];m++; } return s.map(x=>x/(m||1)); },eL=eye(1),eR=eye(-1),ey=(eL[1]+eR[1])/2;
    let circ=0; for(let k=0;k<=5;k++){ const y=ey+1.5+(hy1-3-ey-1.5)*k/5,pts=[]; for(let v=0;v<n;v++) if(hv[v]&&Math.abs(Qs[3*v+1]-y)<.6) pts.push([Qs[3*v],Qs[3*v+2]]); circ=Math.max(circ,hullLen(pts)); }
    let zmid=0,zm=0; for(let v=0;v<n;v++) if(hv[v]&&Math.abs(Qs[3*v+1]-ey)<1){ zmid+=Qs[3*v+2]; zm++; } zmid/=zm||1;
    let bx=0,gx=0; const men0=Qs[3*F.men+1],mo=men0+(ey-men0)*.42;
    for(let v=0;v<n;v++){ if(!hv[v]||Qs[3*v+2]<=zmid-1) continue; const y=Qs[3*v+1],x=Math.abs(Qs[3*v]); if(Math.abs(y-(ey-2))<.9) bx=Math.max(bx,x); if(Math.abs(y-mo)<1) gx=Math.max(gx,x); }
    const pog=at(F.pog),lip=at(F.lip),men=at(F.men),sel=at(F.sel);
    let hb=0; for(let v=0;v<n;v++) if(hv[v]&&Math.abs(Qs[3*v+1]-(ey-1.5))<.8) hb=Math.max(hb,Math.abs(Qs[3*v]));
    const TL=[hb*.93,ey-1.5,zmid-1],TR=[-hb*.93,ey-1.5,zmid-1],e1=sub(TR,TL),l1=len(e1),u1=e1.map(x=>x/l1),w=sub(pog,TL),nn=[u1[1]*w[2]-u1[2]*w[1],u1[2]*w[0]-u1[0]*w[2],u1[0]*w[1]-u1[1]*w[0]],nl=len(nn),nv=nn.map(x=>x/nl),u2=[nv[1]*u1[2]-nv[2]*u1[1],nv[2]*u1[0]-nv[0]*u1[2],nv[0]*u1[1]-nv[1]*u1[0]];
    const sg=Math.sign((pog[0]-TL[0])*u2[0]+(pog[1]-TL[1])*u2[1]+(pog[2]-TL[2])*u2[2])||1,pts=[[0,0],[l1,0]];
    for(let v=0;v<n;v++){ if(!hv[v]&&data.names[mdl.wi[4*v]]!=="neck_01") continue; const d=sub(at(v),TL); if(Math.abs(d[0]*nv[0]+d[1]*nv[1]+d[2]*nv[2])>.8) continue; const b=(d[0]*u2[0]+d[1]*u2[1]+d[2]*u2[2])*sg; if(b<0) continue; pts.push([d[0]*u1[0]+d[1]*u1[1]+d[2]*u1[2],b]); }
    let hbr=0; for(let v=0;v<n;v++) if(hv[v]&&Qs[3*v+1]>ey+2.5) hbr=Math.max(hbr,Math.abs(Qs[3*v])); return {circ,hb:2*hbr,hh:hy1-men[1],biz:2*bx,gon:2*gx,msl:sel[1]-men[1],arc:hullLen(pts)-l1,ipd:Math.hypot(eL[0]-eR[0],eL[2]-eR[2]),proj:pog[2]-lip[2],lm:lip[1]-men[1]}; }
  // a tape round a cross-section: the perimeter of the hull of the points (a, b) in the slice
  function hullLen(pts){ if(pts.length<3) return 0; pts.sort((p,q)=>p[0]-q[0]||p[1]-q[1]); const cr=(o,a,c)=>(a[0]-o[0])*(c[1]-o[1])-(a[1]-o[1])*(c[0]-o[0]),lo=[],up=[];
    for(const q of pts){ while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],q)<=0) lo.pop(); lo.push(q); }
    for(let i=pts.length-1;i>=0;i--){ const q=pts[i]; while(up.length>1&&cr(up[up.length-2],up[up.length-1],q)<=0) up.pop(); up.push(q); }
    const h=lo.slice(0,-1).concat(up.slice(0,-1)); let L=0; for(let i=0;i<h.length;i++){ const a=h[i],c=h[(i+1)%h.length]; L+=Math.hypot(c[0]-a[0],c[1]-a[1]); } return L; }
  // the shaped body's measurements: girths where the tape goes, the hip, knee and ankle joints' heights, the arm span
  // and the distance between the shoulder joints. Each girth is the tape round a true cross-section: the skin's triangles
  // cut by a plane, only those of that part of the body (by their points' strongest bones), so the jaw is no part of the
  // neck and the arms no part of the chest
  function measure(Q,J1,Hh){ const bi=data.bi,n=mdl.n,y=nm=>J1[3*bi[nm]+1],t=mdl.tri;
    if(!mdl.armV){ const re=/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/,a=new Uint8Array(n); for(let v=0;v<n;v++) a[v]=re.test(data.names[mdl.wi[4*v]])?1:0; mdl.armV=a; }
    const arm=mdl.armV,S=mdl.sets||(mdl.sets=(()=>{ const o={trunk:[],leg:[],arm:[],neck:[]},nm=v=>data.names[mdl.wi[4*v]],all=(f,ok)=>ok(t[f])&&ok(t[f+1])&&ok(t[f+2]),P0=mdl.pos;
      for(let f=0;f<t.length;f+=3){ if(mdl.part[t[f]]) continue; if(all(f,v=>arm[v])&&P0[3*t[f]]>0) o.arm.push(f); if(!all(f,v=>!arm[v])) continue; if(!all(f,v=>nm(v)==="Head")) o.trunk.push(f);
        if(all(f,v=>P0[3*v]>.3&&/^(pelvis|thigh_l|calf_l|foot_l)$/.test(nm(v)))) o.leg.push(f); if(all(f,v=>/^(neck_01|spine_03|clavicle_[lr])$/.test(nm(v)))) o.neck.push(f); } return o; })());
    // the tape round the set's section at point c, across the direction a
    let box=null; const cut=(set,c,a)=>{ const e1=Math.abs(a[1])>.8?[1,0,0]:nrm([a[1],-a[0],0]),d1=dot(e1,a),u=nrm(e1.map((x,i)=>x-a[i]*d1)),w=cross(a,u),pts=[],c0=dot(c,a),D=v=>Q[3*v]*a[0]+Q[3*v+1]*a[1]+Q[3*v+2]*a[2]-c0;
      for(const f of set){ const d=[D(t[f]),D(t[f+1]),D(t[f+2])]; if((d[0]<0)===(d[1]<0)&&(d[1]<0)===(d[2]<0)) continue;
        for(let k=0;k<3;k++){ const e=d[k],g=d[(k+1)%3]; if((e<0)===(g<0)) continue; const p=3*t[f+k],q=3*t[f+(k+1)%3],s1=e/(e-g),x=Q[p]+(Q[q]-Q[p])*s1,yy=Q[p+1]+(Q[q+1]-Q[p+1])*s1,z=Q[p+2]+(Q[q+2]-Q[p+2])*s1; pts.push([x*u[0]+yy*u[1]+z*u[2],x*w[0]+yy*w[1]+z*w[2]]); } }
      if(box){ let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9; for(const q of pts){ a0=Math.min(a0,q[0]); a1=Math.max(a1,q[0]); b0=Math.min(b0,q[1]); b1=Math.max(b1,q[1]); } box.b=Math.max(box.b,a1-a0); box.d=Math.max(box.d,b1-b0); }
      return hullLen(pts); },UP=[0,1,0],at=(set,yy)=>cut(set,[0,yy,0],UP),most=(set,a,b,m)=>{ let r=0; for(let i=0;i<=m;i++) r=Math.max(r,at(set,a+(b-a)*i/m)); return r; };
    const ua=jp(J1,bi.upperarm_l),la=jp(J1,bi.lowerarm_l),hd=jp(J1,bi.hand_l),dv=sub(la,ua),fv=sub(hd,la),dl=len(dv),fl=len(fv),on=(set,o,d,us,f)=>{ const l=len(d),a=d.map(x=>x/l),r=us.map(q=>cut(set,o.map((x,i)=>x+d[i]*q),a)).filter(x=>x>0); return r.length?f(...r):0; };
    const kn=y("calf_l"),an=y("foot_l"),th=y("thigh_l"),nk=jp(J1,bi.neck_01),nv=sub(jp(J1,bi.Head),nk);
    let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,dth=0; const nmv=mdl.wi; for(let v=0;v<n;v++){ if(mdl.part[v]) continue; const x=Q[3*v],b=nmv[4*v]; x0=Math.min(x0,x); x1=Math.max(x1,x); if(b===bi.foot_l||b===bi.ball_l){ z0=Math.min(z0,Q[3*v+2]); z1=Math.max(z1,Q[3*v+2]); }
      if(x>=ua[0]-3&&x<=ua[0]+.3*dl&&(b===bi.upperarm_l||b===bi.clavicle_l)) dth=Math.max(dth,Q[3*v+1]-ua[1]); }
    const hb1=box={b:0,d:0}; const hips=most(S.trunk,y("pelvis")-.02*Hh,y("pelvis")+.02*Hh,4),hb2=box={b:0,d:0}; most(S.trunk,.465*Hh,.485*Hh,2); box=null;
    return {neck:on(S.neck,nk,nv,[.3,.45,.6],Math.min), chest:at(S.trunk,y("spine_03")+.17*(nk[1]-y("spine_03"))), nat:at(S.trunk,y("spine_02")+.1*(y("spine_03")-y("spine_02"))), waist:at(S.trunk,y("spine_01")+.4*(y("spine_02")-y("spine_01"))),
      hips, thighU:at(S.leg,th-.055*Hh), thigh:at(S.leg,th+(kn-th)*.55), thighL:at(S.leg,kn+.02*Hh), calf:most(S.leg,kn-.09*Hh,kn-.04*Hh,3), ankle:on(S.leg,[0,an,0],[0,.05*Hh,0],[.4,.7,1],Math.min),
      kneeg:at(S.leg,kn), arm:on(S.arm,ua,dv,[.45,.55],Math.max), elbow:cut(S.arm,la,nrm(nrm(dv).map((x,i)=>x+fv[i]/fl))), forearm:on(S.arm,la,fv,[.15,.25,.35],Math.max), wrist:on(S.arm,la,fv,[.88,.94,1],Math.min), hand:x1-hd[0], foot:z1-z0, uafa:dl/fl,
      hip:th, knee:kn, ank:an, span:x1-x0, armL:dl+fl, shw:len(sub(ua,jp(J1,bi.upperarm_r))), shx:ua[0], shy:ua[1], nl:len(nv), dth, hipb:hb1.b, hipd:hb1.d, hipt:hb2.b}; }
  // ---- posing ----
  function fk(L,tr){ const nb=data.nb,R=new Array(nb),X=new Array(nb),kh=J0[3*data.bi.pelvis+1]/91.7;
    for(let k=0;k<nb;k++){ const p=data.par[k]; if(p<0){ R[k]=L[k]; X[k]=[J0[3*k]+tr[0]*kh,J0[3*k+1]+tr[1]*kh,J0[3*k+2]+tr[2]*kh]; }
      else { R[k]=qmul(R[p],L[k]); X[k]=addv(X[p],qrot(R[p],sub(jp(J0,k),jp(J0,p)))); } } return {R,X}; }
  // turn a bone and everything below it by q about point c
  function turn(S,k,q,c){ data.sub[k].forEach(b=>{ S.R[b]=qmul(q,S.R[b]); S.X[b]=addv(c,qrot(q,sub(S.X[b],c))); }); }
  // an arm segment's direction now: shoulder to elbow, or elbow to wrist
  function limb(S,nm){ const sd=nm.slice(-1),bi=data.bi; return /^upper/.test(nm)?sub(S.X[bi["lowerarm_"+sd.toLowerCase()]],S.X[bi["upperarm_"+sd.toLowerCase()]]):sub(S.X[bi["hand_"+sd.toLowerCase()]],S.X[bi["lowerarm_"+sd.toLowerCase()]]); }
  const qaa=(ax,deg)=>{ const h=deg*Math.PI/360,s=Math.sin(h),l=Math.hypot(...ax)||1; return [ax[0]/l*s,ax[1]/l*s,ax[2]/l*s,Math.cos(h)]; };
  // two-bone leg IK: hip–knee–ankle reaches the foot's target, the knee kept in the plane it already bends in (forward);
  // each foot then takes its own turn (flat, toes turned out a little, or tipped while it steps)
  // the knee is a hinge too: it folds the shin back toward the hamstrings and no further than KNEE_MIN (sitting back on
  // the heels, the calf meets the thigh), never past straight, and never sideways: the thigh turns about its length so
  // the knee's hinge lies across the bend
  const KNEE_MIN=15*Math.PI/180, ANKLE_FLAT=40, ANKLE_TOES=36, ELBOW_FLOOR=6;   // (ELBOW_FLOOR: an elbow resting on the floor, its joint's height in cm)
  let KHINGE={key:null};
  function kneeAxis(i){ if(KHINGE.key!==J0){ KHINGE={key:J0}; ["l","r"].forEach((s,j)=>{ const u0=nrm(sub(jp(J0,data.bi["calf_"+s]),jp(J0,data.bi["thigh_"+s]))),f=[0,0,-1],f0=nrm(sub(f,u0.map(x=>x*dot(f,u0))));
        KHINGE[j]=nrm(cross(u0,f0)); }); }   // in the bind pose the legs stand and the shin folds back (−z)
    return KHINGE[i]; }
  // a foot aimed along d (its toes' direction; legs turns the foot there from where its shin carries it)
  function footAim(d){ const h=[d[0],0,d[2]]; if(len(h)<.05) return qbetween([0,0,1],d); const yw=qaa([0,1,0],Math.atan2(h[0],h[2])*180/Math.PI); return qmul(qbetween(qrot(yw,[0,0,1]),d),yw); }
  // the larger of two numbers, rounded over by k where they meet (0: not)
  const soften=(a,b,k)=>{ const d=a-b; return d>=k?a:d<=-k?b:b+(d+k)*(d+k)/(4*k); };
  const KICK=3;   // a leg off the floor comes to straight over that many times the way, the higher the more
  function legs(S,feet){ const L1=[],L2=[],sides=["L","R"].map(sd=>({h:data.bi["thigh_"+sd.toLowerCase()],k:data.bi["calf_"+sd.toLowerCase()],f:data.bi["foot_"+sd.toLowerCase()]}));
    // first lower the whole body if a leg could not reach its foot (a knee never locks past straight)
    let drop=0; const soft=figSrc?0:1.5*H/170,most=(a,b)=>soften(a,b,soft);   // (the figure on its own feet: the hips come down over the last centimetres of a leg's reach, for a knee that comes to straight at full speed snaps)
    sides.forEach((s,i)=>{ const l1=len(sub(jp(J0,s.k),jp(J0,s.h))),l2=len(sub(jp(J0,s.f),jp(J0,s.k))),Lm=(l1+l2)*.997,h=S.X[s.h],a=feet[i].p,dx=h[0]-a[0],dz=h[2]-a[2];
      const need=(h[1]-a[1])-Math.sqrt(Math.max(0,Lm*Lm-dx*dx-dz*dz)); // (a foot in the air does not pull the hips down: only the leg that stands does. A leg lying near level, a body on a bench or the floor: the foot comes in along the leg instead, the body stays on what carries it)
      const D=Math.hypot(dx,h[1]-a[1],dz)||1,lv=Math.max(0,Math.min(1,((h[1]-a[1])/D-.2)/.25)),up=soft&&feet[i].fly?Math.max(0,1-Math.max(0,a[1]-jp(J0,s.f)[1]-3)/(12*H/170)):1,w=lv*lv*(3-2*lv)*up*up*(3-2*up); drop=soft?most(w>0?need*w-(1-w)*soft:-soft,drop):Math.max(drop,need*w); L1.push(l1); L2.push(l2); });
    if(drop>0) S.X.forEach(x=>{ x[1]-=drop; });
    feet=feet.map((F,i)=>{ const h=S.X[sides[i].h],v=sub(F.p,h),d=len(v),Lm=(L1[i]+L2[i])*.997; if(soft&&F.fly&&F.p[1]>jp(J0,sides[i].f)[1]+3&&d>Lm-2*KICK*soft){ const k=soft*(1+(KICK-1)*Math.min(1,(F.p[1]-jp(J0,sides[i].f)[1]-3)/(30*H/170))),q=(Lm-soften(Lm-d,0,k))/d; F=Object.assign({},F,{p:addv(h,v.map(x=>x*q))}); return F; }   // (and a kicking leg comes to straight the same way)
      if(!(d>Lm+.05&&v[1]/d>-.5)) return F; const hz=Math.hypot(v[0],v[2]); if(F.p[1]<=jp(J0,sides[i].f)[1]+3&&hz>1&&Math.abs(v[1])<Lm){ const q=Math.sqrt(Lm*Lm-v[1]*v[1])/hz; return Object.assign({},F,{p:[h[0]+v[0]*q,F.p[1],h[2]+v[2]*q]}); }   // (a foot on the floor comes in over the floor: along the leg it left it)
      return Object.assign({},F,{p:addv(h,v.map(x=>x*Lm/d))}); });
    sides.forEach((s,i)=>{ const Hp=S.X[s.h],l1=L1[i],l2=L2[i],Ft=feet[i],kb=data.bi[s.f===data.bi.foot_l?"ball_l":"ball_r"],f0=jp(J0,s.f),b0=jp(J0,kb); let T=Ft.p,lift=null,Bp=null,kneel=0,was=null;
      // a foot on the floor whose ankle would fold further than an ankle does (ANKLE_FLAT under a flat foot, ANKLE_TOES up on
      // the toes) lifts its heel: the ball of the foot stays where it is and the ankle comes up over it, in a few steps
      // until it is within its range, the knee following
      // up on the toes (a plank, a push-up, a lunge's back foot) the ball of the foot is what stands still: the ankle comes
      // over it to where the leg is as straight as the figure's (kept at the figure's own place, the ankle had to fold, the
      // heel rose, came forward, and a push-up's knees sank to the floor)
      if(Ft.tk!=null&&Ft.ln){ const v=sub(b0,f0),rb=len(v),hz=nrm([Ft.hd[0],0,Ft.hd[2]]),by=b0[1]+Ft.tk,dh=rb*Math.hypot(Ft.hd[0],Ft.hd[2])/len(Ft.hd); Bp=[T[0]+hz[0]*dh,by,T[2]+hz[2]*dh];
        const L=Math.min(.997,Ft.ln)*(l1+l2),D=sub(Hp,Bp),d=len(D),n=nrm(D),c=Math.max(-1,Math.min(1,(rb*rb+d*d-L*L)/(2*rb*d))),bk=[-hz[0],0,-hz[2]],up=nrm(sub(bk,n.map(x=>x*dot(bk,n)))),sn=Math.sqrt(1-c*c); T=addv(Bp,n.map((x,q)=>rb*(x*c+up[q]*sn)));
        lift=Math.atan2(T[1]-by,-((T[0]-Bp[0])*hz[0]+(T[2]-Bp[2])*hz[2]))/R3-Math.atan2(f0[1]-b0[1],Math.hypot(v[0],v[2]))/R3; }
      for(let it=0;it<8;it++){
      // the knee's bending plane: the leg's own forward (the pelvis's forward, turned with the toes) keeps it from bowing out
      const fwd=Ft.pole?nrm(Ft.pole):qrot(S.R[data.bi.pelvis],[0,0,1]);   // an exercise figure aims each knee where its own knee is
      let d=len(sub(T,Hp)); const u=sub(T,Hp).map(x=>x/(d||1)); d=Math.max(Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(KNEE_MIN)),Math.min(l1+l2-.01,d));   // folded no further than KNEE_MIN
      const a=(l1*l1-l2*l2+d*d)/(2*d),r=Math.sqrt(Math.max(0,l1*l1-a*a)),fd=fwd[0]*u[0]+fwd[1]*u[1]+fwd[2]*u[2];
      let pp=[fwd[0]-u[0]*fd,fwd[1]-u[1]*fd,fwd[2]-u[2]*fd]; const pl=len(pp); pp=pl>1e-4?pp.map(x=>x/pl):[0,0,1];
      const K2=[Hp[0]+u[0]*a+pp[0]*r,Hp[1]+u[1]*a+pp[1]*r,Hp[2]+u[2]*a+pp[2]*r];
      aimBone(S,s.h,Hp,nrm(sub(K2,Hp)),1);
      const Tc=addv(Hp,u.map(x=>x*d));   // the foot's place within the leg's range
      // the thigh turns so the knee's hinge lies across the bend; an exercise figure's bending plane is known however
      // straight the leg is, so the turn does not come and go as the knee straightens (a deadlift's knees twisted 10° in a
      // frame at the top)
      hingeTwist(S,s.h,Hp,kneeAxis(i),Tc,1,JOINT_RANGE[data.names[s.h]][1],Ft.pole?cross(pp,u):null);
      // a leg off the floor bends at the hip no further than it can (a knee drawn to the chest): the leg below goes with it
      if(T[1]>10){ const Jh=jointAngles(S,s.h),mx=JOINT_RANGE[data.names[s.h]][0]; if(Jh&&Jh.swing>mx){ const L2=qmul(qlerp([0,0,0,1],Jh.sw,mx/Jh.swing),Jh.tw); turn(S,s.h,qmul(qmul(S.R[data.par[s.h]],L2),qcon(S.R[s.h])),Hp); } }
      aimBone(S,s.k,S.X[s.k],nrm(sub(Tc,S.X[s.k])),1);
      // the foot follows its shin: from where the shin carries it, the shortest turn that points the toes (standing, the
      // sole stays down; kneeling, the top of the foot lies on the floor, the sole up, as it does)
      // (a heel lifted off the floor, tk: the ball of the foot stays down and the toes lie flat, bent back at their joint, as
      // in a plank, a lunge's back foot or a calf raise; the foot's pitch follows from how high the ankle is)
      let al=lift; const h=Ft.hd,yw=h?qaa([0,1,0],Math.atan2(h[0],h[2])/R3):null,ax=h?qrot(yw,[1,0,0]):null;
      if(al==null&&Ft.tk!=null){ const hb=f0[1]-b0[1],lb=Math.hypot(b0[0]-f0[0],b0[2]-f0[2]),rb=Math.hypot(hb,lb); al=Math.asin(Math.max(-1,Math.min(1,(S.X[s.f][1]-Ft.tk-b0[1])/rb)))/R3-Math.atan2(hb,lb)/R3; }
      if(al!=null){ turn(S,s.f,qmul(qmul(qaa(ax,al),yw),qcon(S.R[s.f])),S.X[s.f]); turn(S,kb,qmul(yw,qcon(S.R[kb])),S.X[kb]); }
      else{ turn(S,s.f,qbetween(qrot(S.R[s.f],[0,0,1]),qrot(Ft.r,[0,0,1])),S.X[s.f]);
        // (flat: how far the sole lies as the floor does, 1 in a fighting stance; aimed only, it keeps the roll of its shin)
        const Rf=Ft.flat==null?Ft.r:qlerp(S.R[s.f],Ft.r,Ft.flat); if(Ft.flat&&!Ft.fly) turn(S,s.f,qmul(Rf,qcon(S.R[s.f])),S.X[s.f]);
        // a foot off the floor points no further than the ankle bends (a planted foot lies flat, whatever it takes)
        if(T[1]>10||kneel){ const Jf=jointAngles(S,s.f),mx=FOOT_AIR,zz=qrot(qcon(S.R[s.k]),qrot(S.R[s.f],[0,0,1])),stands=h&&!kneel&&zz[1]>0&&T[1]<=f0[1]+14&&Math.abs(h[1])<=.5*len(h);   // (just off the floor with the shin well forward, the heel comes up instead, below)
          // (coming in over the 5 cm above that height: switched at it, the foot flicked 35 degrees as a leg came to rest)
          const wa=Ft.fly?Ft.fly.a:kneel?1:Math.max(0,Math.min(1,(T[1]-10)/5));
          if(Jf&&Jf.swing>mx&&(!stands||Ft.fly)){ const L2=qmul(qlerp([0,0,0,1],Jf.sw,1+(mx/Jf.swing-1)*wa*wa*(3-2*wa)),Jf.tw),R2=qmul(S.R[data.par[s.f]],L2); turn(S,s.f,qmul(R2,qcon(S.R[s.f])),S.X[s.f]); } }
        // (a foot just off its ball: the toes, bent back on the floor, come straight as it rises)
        if(Ft.fly){ turn(S,kb,qaa(qrot(S.R[s.f],[1,0,0]),-Ft.fly.toe/R3*Math.max(0,1-Ft.fly.a*2)),S.X[kb]);
          // (near the floor the sole lies as the floor does; further up the foot hangs from its shin)
          { const k=ss(Ft.fly.a/.5); if(k<1&&soft) turn(S,s.f,qmul(qlerp(Rf,S.R[s.f],k),qcon(S.R[s.f])),S.X[s.f]); } break; } }
      // kneeling, the top of the foot toward the floor: an ankle does not point far enough for foot and shin to lie flat, so
      // the toes touch the floor and the ankle stays up off it
      { const kz=h?sub(S.X[s.k],T):null; if(kz&&Ft.tk==null&&al==null&&h[0]*kz[0]+h[2]*kz[2]<0&&Math.abs(kz[1])<18&&Ft.p[1]<22&&S.X[s.k][1]<20){ const tip=Math.hypot(b0[0]-f0[0],b0[1]-f0[1],b0[2]-f0[2])+4.5; let y=T[1];
          for(let q=0;q<6;q++) y=2+tip*Math.sin((90-FOOT_AIR)*R3-Math.asin(Math.max(-1,Math.min(1,(y-S.X[s.k][1])/l2)))); y=Math.max(y,Ft.p[1]); if(it<4&&(!kneel||Math.abs(y-T[1])>.2)){ kneel=1; T=[T[0],y,T[2]]; continue; } break; } }
      if(!h||Math.abs(h[1])>.5*len(h)&&Ft.tk==null||Ft.tk==null&&(T[1]>f0[1]+14||S.X[s.k][1]<T[1]+8)) break;   // (only a foot that stands on something)
      const fz=qrot(qcon(S.R[s.k]),qrot(S.R[s.f],[0,0,1])),dors=Math.atan2(fz[1],Math.hypot(fz[0],fz[2]))/R3,over=dors-(al!=null?ANKLE_TOES:ANKLE_FLAT); if(over<.5||was!=null&&over>was+.2) break; was=over;   // (on a nearly straight leg a higher heel only folds the ankle more: left as it is)
      if(!Bp) Bp=S.X[kb].slice(); if(al==null) al=0;
      lift=Math.min(80,al+over*.7); T=sub(Bp,qrot(qmul(qaa(ax,lift),yw),sub(b0,f0))); }
      // toes that would go through the floor bend up at their joint, as they do when a foot tucks under
      { const d=qrot(S.R[kb],[0,0,1]),n=qrot(S.R[s.f],[0,1,0]),y=S.X[kb][1],f=th=>y+4.6*(d[1]*Math.cos(th)+n[1]*Math.sin(th)); if(n[1]>.05&&f(0)<.9){ let th=0; while(th<1.2&&f(th)<.9) th+=.02; const e=nrm(addv(d.map(v=>v*Math.cos(th)),n.map(v=>v*Math.sin(th)))); turn(S,kb,qbetween(d,e),S.X[kb]); } } }); }
  // ---- standing at ease: the mannequin's proportions (fitted to the person), posed. Feet about hip-width under the hips, toes out 7°; arms
  // hanging at the sides with the elbows a little bent; the fingers loosely curled (the animation library's resting
  // hand). The person waits the way people do: the weight drifts from one leg to the other every few seconds (the
  // pelvis moves over the loaded foot and drops on the free side, so that knee softens, and the trunk tilts back so the
  // head stays level), the free foot now and then steps to a new spot (only once the weight is fully on the other foot,
  // so the centre of mass is over the foot that stands), the chest rises with each breath, and the head looks around. ----
  let idl=null, seed=7;
  const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
  function idleReset(){ seed=7; const base=["L","R"].map(sd=>{ const sx=sd==="L"?1:-1,hp=jp(J0,data.bi["thigh_"+sd.toLowerCase()]),an=jp(J0,data.bi["foot_"+sd.toLowerCase()]);
      return {p:[hp[0]*.92,an[1],an[2]+1.5*H/170],yaw:sx*7}; });
    idl={base, feet:base.map(b=>({p:b.p.slice(),yaw:b.yaw,from:null,to:null,t:0})), w:0,wFrom:0,wTo:0,wt:1,wDur:1, hold:2.5, look:[0,0],lookTo:[0,0],lookHold:2, breath:0, step:-1, steps:0, pose:null, nextPose:7, poseIdx:0, posed:0}; }
  // the body reshaped while it stands (a slider being dragged): it keeps its stance, each foot moved only as far as its own
  // spot under the new hips moved. Starting the stance afresh at every step of a slider threw the hips 11 cm to the side
  function idleKeep(o){ const s=seed; idleReset(); seed=s; const nb=idl.base,mv=(p,i)=>p&&p.map((x,c)=>x+nb[i].p[c]-o.base[i].p[c]),P=o.pose;
    idl=Object.assign({},o,{base:nb,feet:o.feet.map((f,i)=>Object.assign({},f,{p:mv(f.p,i),from:mv(f.from,i),to:mv(f.to,i)})),
      pose:P&&P.act?Object.assign({},P,{home:homeOf(P.home.map((q,i)=>({p:q.at.map((x,c)=>x+nb[i].p[c]-o.base[i].p[c]),yaw:q.yaw}))),snap:null}):P?Object.assign({},P,{from:P.from.map((f,i)=>Object.assign({},f,{p:mv(f.p,i)})),to:P.to&&P.to.map((f,i)=>Object.assign({},f,{p:mv(f.p,i)}))}):P}); }
  let calm=false;   // standing still to be looked at (the Adjust page, and whenever the picture is enlarged): the weight settles on both feet, no steps and no poses
  const ss=x=>{ x=Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
  // mj: from one place to another the way people reach and step, with the least jerk; bump: off the floor and back on it, at rest at both ends
  const mj=x=>{ x=Math.max(0,Math.min(1,x)); return x*x*x*(10+x*(6*x-15)); }, bump=u=>{ const q=Math.sin(Math.PI*Math.max(0,Math.min(1,u))); return q*q; };
  function idleStep(dt){ const I=idl; roomStep(dt);
    if(calm||vz.z>1.01){ const p=I.pose; I.nextPose=Math.max(I.nextPose,4); I.next=null; if(p)letGo(p);   // whatever is under way is let go of
      else if(I.wt>=1&&I.step<0){ I.hold=1.5; if(Math.abs(I.w)>.01){ I.wFrom=I.w; I.wTo=0; I.wt=0; I.wDur=1; } } }
    if(I.pose) posing(dt);
    else if(I.step<0&&I.wt>=1&&(I.nextPose-=dt)<=0) nextPose();
    // weight: a smooth move to a new share, then a hold
    if(I.pose){}
    else if(I.wt<1){ I.wt=Math.min(1,I.wt+dt/I.wDur); I.w=I.wFrom+(I.wTo-I.wFrom)*ss(I.wt); }
    else if(I.step<0&&(I.hold-=dt)<=0){
      // fully on one leg: perhaps step with the free foot first
      if(Math.abs(I.w)>.99&&!(hitL&&hitL.kind==="leg")&&rnd()<.55){ const fi=I.w>0?1:0,b=I.base[fi],f=I.feet[fi],s=H/170; f.from=f.p.slice(); f.to=[b.p[0]+(rnd()-.5)*4*s,b.p[1],b.p[2]+(rnd()-.5)*6*s]; f.fy=f.yaw; f.ty=b.yaw+(rnd()-.5)*10; f.t=0; I.step=fi; I.steps++; I.hold=.6+rnd()*1.2; }
      else { const opts=[-1,-.45,0,.45,1].filter(x=>Math.abs(x-I.w)>.3); I.wFrom=I.w; I.wTo=opts[Math.floor(rnd()*opts.length)]; I.wt=0; I.wDur=1.1+rnd()*.9; I.hold=1.5+rnd()*3.5; } }
    // a step: the free foot lifts about 4 cm, moves and sets down flat over half a second
    if(I.step>=0&&!I.pose){ const f=I.feet[I.step]; f.t=Math.min(1,f.t+dt/.6); const e=mj(f.t),lift=bump(f.t)*4*H/170;
      f.p=[f.from[0]+(f.to[0]-f.from[0])*e,f.from[1]+(f.to[1]-f.from[1])*e+lift,f.from[2]+(f.to[2]-f.from[2])*e]; f.yaw=f.fy+(f.ty-f.fy)*e; if(f.t>=1) I.step=-1; }
    // the head looks somewhere else now and then, easing toward it
    if((I.lookHold-=dt)<=0){ I.lookTo=[(rnd()-.5)*34,(rnd()-.6)*10]; I.lookHold=1.8+rnd()*3.5; }
    const k=1-Math.exp(-dt*2.2); I.look=[I.look[0]+(I.lookTo[0]-I.look[0])*k,I.look[1]+(I.lookTo[1]-I.look[1])*k]; I.breath+=dt; }
  // ---- bodybuilding poses: the seven mandatory ones of men's bodybuilding (front double biceps, front lat spread, side
  // chest, back double biceps, back lat spread, side triceps, abdominals and thighs) and the most muscular. The way a
  // competitor does it: the feet first (the weight goes onto one leg, the other foot steps to its spot, lifted, then the
  // other way round when the body turns), then the arms rise in an arc clear of the body while the trunk opens, everything
  // tensed together; held for a few breaths, and let go of the same way back. The body turns to whoever looks: side poses
  // show the left side, back poses come when it is seen from behind.
  // feet: x outward, z forward, in cm for a 170 cm body; toe: turned out; heel: how far the heel is off the floor (the ball
  // of the foot stays down). Arms, in the chest's frame (x to the arm's own side, y up, z forward): u the upper arm's and f
  // the forearm's direction, or at/off/pole: where the hand touches the body (a landmark measured on this body), and where
  // the elbow points; hd, pn: where the knuckles and the palm face; fist: 0 the hand at rest … 1 closed; via: a point the
  // hand passes on its way, from the shoulder ----
  const FDB={u:[.95,.2,.2],f:[-.57,.82,.02],hd:[-.9,.42,-.05],pn:[-.45,-.89,0],fist:1,via:[44,-14,14]};
  const POSES={
    frontDoubleBiceps:{w:.35,drop:1.4,look:[0,-2],spine:{spine_02:[-1,0,0],spine_03:[-4,0,0]},feet:{L:{toe:8},R:{x:2,z:9,toe:14}},arms:{L:FDB}},
    frontLatSpread:{w:.1,drop:1.4,look:[0,-2],spine:{spine_02:[1,0,0],spine_03:[-3,0,0]},feet:{L:{toe:8},R:{x:2,z:5,toe:10}},
      arms:{L:{at:"waist",off:[.6,0,0],pole:[1,.12,.62],hd:[-.72,-.42,-.55],pn:[.2,-.86,.46],reach:10.5,th:0,fist:1,via:[34,-34,16]}}},
    sideChest:{turn:-62,w:-.55,look:[24,-2],spine:{spine_01:[0,5,0],spine_02:[0,8,0],spine_03:[-5,9,0],neck_01:[0,8,0]},feet:{L:{x:-3,z:7,heel:6},R:{x:-2,toe:4}},
      arms:{L:{u:[.27,-.95,-.1],f:[-.5,-.08,.86],hd:[-.5,.06,.86],pn:[-.1,.97,-.18],fist:1,via:[16,-36,24]},
        R:{at:"wristL",off:[-1.4,7.6,-1.6],pole:[1,-.5,.1],hd:[-.93,-.12,.2],pn:[-.1,-.98,-.1],reach:8.5,th:1.5,fist:.32,thumb:.15,via:[10,-32,40]}}},
    absAndThighs:{w:-.5,drop:1.4,look:[0,5],spine:{spine_01:[3,0,0],spine_02:[7,0,0],spine_03:[5,0,0]},feet:{L:{x:-2,z:14,toe:8},R:{toe:8}},
      arms:{L:{at:"nape",off:[3.4,1.5,-5.4],pole:[1,.55,.35],hd:[-.95,.2,-.02],pn:[-.05,0,1],reach:9,th:1.8,fist:.12,thumb:.2,via:[48,20,-10]},
        R:{at:"nape",off:[3.4,-1.5,-8.8],pole:[1,.55,.35],hd:[-.95,.2,-.02],pn:[-.05,0,1],reach:9,th:1.8,fist:.12,thumb:.2,via:[48,20,-10]}}},
    sideTriceps:{turn:-62,w:-.5,look:[24,-2],spine:{spine_01:[0,4,0],spine_02:[2,6,0],spine_03:[-4,6,0],neck_01:[0,8,0]},feet:{L:{x:-3,z:7,heel:5},R:{x:-2,toe:4}},
      arms:{L:{u:[.3,-.86,-.42],f:[-.6,-.67,-.44],hd:[-.62,-.74,-.25],pn:[-.8,.1,-.5],fist:.7,via:[24,-48,-6]},
        R:{at:"wristL",off:[.5,2,-5.9],pole:[1,.05,-.8],hd:[-.95,-.2,.05],pn:[0,.15,1],reach:8,th:1.5,fist:.45,thumb:.1,via:[34,-40,-22]}}},
    mostMuscular:{w:0,drop:3.5,look:[0,-9],spine:{spine_01:[8,0,0],spine_02:[7,0,0],spine_03:[3,0,0]},feet:{L:{x:1,toe:10},R:{x:1,z:8,toe:10}},
      arms:{L:{u:[.64,-.6,.48],f:[-.86,-.38,.34],hd:[-.86,-.48,.16],pn:[-.1,-.8,-.55],fist:1,via:[40,-18,22]}}},
    backDoubleBiceps:{back:1,w:.5,drop:1.4,look:[0,-2],spine:{spine_02:[-2,0,0],spine_03:[-5,0,0]},feet:{L:{toe:6},R:{x:0,z:-10,toe:6,heel:7}},arms:{L:Object.assign({},FDB,{u:[.97,.2,-.04],f:[-.57,.82,.1]})}},
    backLatSpread:{back:1,w:.5,drop:1.4,look:[0,-2],spine:{spine_02:[2,0,0],spine_03:[2,0,0]},feet:{L:{toe:6},R:{x:0,z:-10,toe:6,heel:7}},
      arms:{L:{at:"waist",off:[.6,0,0],pole:[1,.12,.7],hd:[-.72,-.42,-.55],pn:[.2,-.86,.46],reach:10.5,th:0,fist:1,via:[34,-34,16]}}}
  }, POSE_FRONT=["frontDoubleBiceps","sideChest","frontLatSpread","sideTriceps","absAndThighs","mostMuscular"], POSE_BACK=["backDoubleBiceps","backLatSpread"];
  const wrap=a=>{ a=(a+180)%360; return (a<0?a+360:a)-180; };
  // the next pose for where the body is looked at from, and how far it has to turn for it
  function nextPose(){ const I=idl,a=wrap(-yaw*180/Math.PI),bk=Math.abs(a)>105,L=bk?POSE_BACK:POSE_FRONT,d=bk?wrap(a-180):a,to=Math.abs(d)<18?0:Math.max(-70,Math.min(70,d)),i=I.poseIdx++; const n=Math.floor(i/3); if(i%3===1) startFight(ROUND_LIST[n%ROUND_LIST.length],Math.abs(d)<18?0:Math.max(-90,Math.min(90,d))); else if(i%3===2) startAct(BREAKING[n%BREAKING.length]); else startPose(L[n%L.length],to); }   // a pose, a round of shadowboxing and some breaking by turns
  // a pose is a list of stages with their lengths; where everything is follows from the time in it alone (poseNow)
  function startPose(name,toward){ const I=idl,P=POSES[name],s=H/170,turnTo=(toward||0)+(P.turn||0),r=turnTo*Math.PI/180,cz=(I.base[0].p[2]+I.base[1].p[2])/2+3*s;
    if(I.step>=0){ const f=I.feet[I.step]; if(f.to){ f.p=f.to.slice(); f.yaw=f.ty; } I.step=-1; }   // a step under way sets its foot down first
    const from=I.feet.map(f=>({p:f.p.slice(),yaw:f.yaw,heel:0})),to=[0,1].map(i=>{ const sg=i===0?1:-1,F=P.feet[i===0?"L":"R"]||{},b=I.base[i],x=b.p[0]+(F.x||0)*sg*s,z=b.p[2]+(F.z||0)*s-cz; return {p:[x*Math.cos(r)+z*Math.sin(r),b.p[1]+(F.heel||0)*s,z*Math.cos(r)-x*Math.sin(r)+cz],yaw:b.yaw+sg*(F.toe||0)+turnTo,heel:F.heel||0}; });
    // which feet have to step (one that already stands near its spot stays), the one on the side of the turn first
    let mv=[0,1].filter(i=>P.turn||toward||to[i].heel||Math.hypot(to[i].p[0]-from[i].p[0],to[i].p[2]-from[i].p[2])>4*s||Math.abs(to[i].yaw-from[i].yaw)>12); if(turnTo<0) mv.reverse(); [0,1].forEach(i=>{ if(!mv.includes(i)) to[i]=from[i]; });
    const on=i=>i===0?-1:1,St=[]; let w=I.w; const add=(k,d,o)=>St.push(Object.assign({k,d},o)),far=i=>.5+.12*Math.min(1,Math.hypot(to[i].p[0]-from[i].p[0],to[i].p[2]-from[i].p[2])/(20*s));
    mv.forEach(i=>{ add("shift",.3+.14*Math.abs(on(i)-w),{w0:w,w1:on(i)}); w=on(i); add("in",far(i),{f:i,w0:w,w1:w}); });
    const n0=St.length; add("settle",.6,{w0:w,w1:P.w}); add("hold",2.8+rnd()*.8,{w0:P.w,w1:P.w}); const back=mv.slice().reverse(); w=back.length?on(back[0]):0; add("ease",.7,{w0:P.w,w1:w});
    back.forEach((i,q)=>{ if(q){ add("shift",.3+.14*Math.abs(on(i)-w),{w0:w,w1:on(i)}); w=on(i); } add("out",far(i),{f:i,w0:w,w1:w}); }); add("shift",.35+.2*Math.abs(w),{w0:w,w1:0});
    let t=0; St.forEach(x=>{ x.t=t; t+=x.d; }); const h=St.find(x=>x.k==="hold"),turn0=0,turn1=St[n0].t+.15;
    I.pose={name,P,St,from,to,mv,turn:turnTo,e:0,b:0,psi:0,holdAt:h.t,offAt:h.t+h.d,end:t,turn1,arm:Math.min(h.t,1.15),fi:mv.length?mv[mv.length-1]:-1}; I.posed++; }
  // the hold cut short (the pose is let go of): what comes after moves up
  function letGo(p){ if(p.act) return letActGo(p); if(p.fight) return letFightGo(p); const cutBy=p.offAt-Math.max(p.holdAt,p.e); if(cutBy<=0) return; const h=p.St.find(x=>x.k==="hold"); h.d-=cutBy; p.St.forEach(x=>{ if(x.t>h.t) x.t-=cutBy; }); p.offAt-=cutBy; p.end-=cutBy; p.lean=null; }
  function posing(dt){ const I=idl,p=I.pose; if(p.act) return acting(dt); if(p.fight) return fighting(dt); p.e+=dt; const e=p.e,s=H/170;
    if(e>=p.end){ I.feet.forEach((f,i)=>{ f.p=p.from[i].p.slice(); f.yaw=p.from[i].yaw; f.heel=0; }); I.pose=null; I.step=-1; I.w=0; I.wFrom=0; I.wTo=0; I.wt=1; I.hold=1.5+rnd()*2; I.nextPose=8+rnd()*6; return; }
    const A=p.St.find(x=>e<x.t+x.d)||p.St[p.St.length-1],u=Math.min(1,(e-A.t)/A.d); I.w=A.w0+(A.w1-A.w0)*ss(u); I.step=A.f!=null?A.f:-1;
    I.feet.forEach((f,i)=>{ const S1=p.St.find(x=>x.k==="in"&&x.f===i),S2=p.St.find(x=>x.k==="out"&&x.f===i),v=!S1?0:e<S1.t+S1.d?Math.max(0,(e-S1.t)/S1.d):1-Math.max(0,Math.min(1,(e-S2.t)/S2.d)),x=mj(v),a=p.from[i],b=p.to[i];
      f.p=[0,1,2].map(c=>a.p[c]+(b.p[c]-a.p[c])*x); f.p[1]+=bump(v)*4.5*s; f.yaw=a.yaw+(b.yaw-a.yaw)*x; f.heel=v>0&&v<1&&b.heel?1:v===1?b.heel:0; });
    // the arms rise while the last foot settles, and come down before the first one leaves
    p.b=e<p.holdAt?ss((e-(p.holdAt-p.arm))/p.arm):1-ss((e-p.offAt)/Math.min(1,p.end-p.offAt));
    p.psi=p.turn*(e<p.offAt?ss(e/p.turn1):1-ss((e-p.offAt-.35)/Math.max(.3,p.end-p.offAt-.5))); }
  // ---- shadowboxing: an orthodox fighter's stance and what mixed martial arts puts together from it: punches, elbows, a knee,
  // kicks, slips, a check and a change of level. A round is a list of moments, each the seconds it takes to get there and what
  // differs from the guard; between them every number runs on a smooth curve that never overshoots (pchip), so one technique
  // flows into the next. The trunk and the feet run LEAD seconds ahead of the hands: a punch starts from the floor.
  // All in the fighter's own frame (x to the left, y up, z ahead) in cm for a 170 cm body. hy, cy: how far the hips and the
  // chest beyond them are turned (to the left positive); ln, sd: the trunk's lean ahead and to the left; dr: how far the hips
  // sink; w: the weight, 1 on the left foot. Arms: the wrist from the base of the neck, where the elbow points, the knuckles,
  // the palm. Feet: moved by x, z, lifted y, turned yw about the ball, the heel up h; in the air (a: 1) the ankle is at o from
  // its hip joint, the knee toward k, the toes toward t ----
  const LEAD=.05, GUARD={hy:-32,cy:-6,ln:7,sd:0,dr:8,w:0,sl:1,sr:1,
    l:[13,-3,25, .55,-1,-.05, -.2,.9,.4, -.95,-.1,-.3], r:[-12.5,-4,15.5, -.6,-1,-.1, .18,.95,.25, .95,0,-.3],
    fl:[0,0,0,0,1.5,0, 0,-76,0, 0,0,1, 0,0,1], fr:[0,0,0,0,5,0, 0,-76,0, 0,0,1, 0,0,1]};
  const STANCE=[{x:12,z:21,yaw:-18},{x:-14,z:-21,yaw:-52}];
  const P_L=[.75,-.65,0],P_R=[-.75,-.65,0],air=(o,k,t)=>[0,0,8,0,8,1,...o,...k,...t],pv=(yw,h,z)=>[0,z||0,0,yw,h,0,0,-76,0,0,0,1,0,0,1];
  const lTight=[11,-3,19,.7,-1,0,-.1,.95,.28,-.95,0,-.3],lHigh=[15,3,17,.8,-1,.1,-.1,.95,.28,-.95,0,-.3];
  // the guard with the chest facing deg instead of ahead (low: the rear fist lower, clear of the chin)
  const turned=(deg,low=0)=>{ const a=(deg+38)*Math.PI/180,q=v=>[v[0]*Math.cos(a)+v[2]*Math.sin(a),v[1],v[2]*Math.cos(a)-v[0]*Math.sin(a)],t=v=>[0,3,6,9].flatMap(o=>q(v.slice(o,o+3))); return {l:t(GUARD.l),r:t(GUARD.r.map((x,i)=>i===1?x-low:x))}; };
  const TECH={
    // the round kick at the height of the head: the hips further over, the trunk leaning further away
    highKick:[[.2,{hy:-22,cy:2,ln:7,dr:7,w:.65,fl:pv(30,3),fr:pv(12,8)}],[.18,{hy:16,cy:4,ln:-6,sd:7,dr:2,w:1,fl:pv(72,5),l:lTight,r:[-20,-16,15,-.4,-1,-.4,-.1,.3,.95,.8,-.4,0],fr:air([-24,-14,20],[.35,.6,.75],[.1,-.5,.85])}],[.16,{hy:64,cy:-10,ln:-27,sd:20,dr:-.5,w:1,fl:pv(98,6),l:lTight,r:[-34,-45,-14,-.3,-.55,-.9,-.45,-.88,-.1,.8,-.4,.3],fr:air([-4,45,68],[.9,.35,.1],[.5,.3,.8])}],[.07,{hy:74,cy:-12,ln:-28,sd:20,dr:-.5,w:1,fl:pv(102,6),l:lTight,r:[-34,-44,-17,-.3,-.55,-.9,-.45,-.88,-.15,.8,-.4,.3],fr:air([10,46,67],[.9,.35,.1],[.62,.25,.74])}],[.24,{hy:24,cy:2,ln:-6,sd:7,dr:2.5,w:1,fl:pv(62,5),l:lTight,r:[-26,-20,12,-.4,-1,-.4,-.1,.3,.95,.8,-.4,0],fr:air([-12,-20,30],[.3,.5,.8],[.1,-.4,.9])}],[.27,{w:.6,dr:7,fl:pv(16,3),fr:pv(12,8)}],[.22,{}]],
    // the side kick off the front leg: side-on, the knee drawn up, the heel driven out in a line with the hip
    sideKick:[[.2,{hy:-58,cy:0,ln:4,dr:5,w:-.6,fl:pv(0,7),fr:pv(-24,2)}],[.2,{hy:-88,cy:4,ln:-8,dr:3,w:-1,fr:pv(-52,4),...turned(-62,5),fl:air([-10,-20,24],[-.75,.75,.35],[-1,-.1,.2])}],[.16,{hy:-106,cy:8,ln:-34,dr:1.5,w:-1,fr:pv(-72,4),...turned(-72,9),fl:air([-2,4,86],[-.7,.6,0],[-1,-.12,.1])}],[.08,{hy:-108,cy:8,ln:-35,dr:1.5,w:-1,fr:pv(-74,4),...turned(-72,9),fl:air([-2,5,87],[-.7,.6,0],[-1,-.12,.1])}],[.2,{hy:-84,cy:4,ln:-9,dr:3,w:-1,fr:pv(-48,4),...turned(-60,5),fl:air([-10,-22,25],[-.75,.75,.35],[-1,-.1,.2])}],[.26,{hy:-52,cy:0,ln:4,w:-.6,dr:6,fl:pv(0,6),fr:pv(-16,3)}],[.22,{}]],
    // the spinning back kick: round on the front foot with the back to the target, the head comes round first, the heel straight back
    spinKick:[[.18,{hy:-66,cy:-10,ln:10,dr:11,w:.5,...turned(-70),fl:pv(-44,5),fr:pv(-10,8)}],[.09,{hy:-96,cy:-14,ln:7,dr:9,w:.95,...turned(-104),fl:pv(-74,6),fr:[0,0,7,0,8,0,0,-76,0,0,0,1,0,0,1]}],[.14,{hy:-134,cy:-18,ln:4,dr:7,w:1,...turned(-142),fl:pv(-108,6),fr:air([-8,-46,-2],[-.7,.5,-.6],[-.6,-.3,-.6])}],[.13,{hy:-172,cy:-18,ln:-14,dr:7,w:1,...turned(-180),fl:pv(-140,6),fr:air([1,-36,3],[-.25,-.1,-1],[0,-.9,-.5])}],[.15,{hy:-190,cy:-14,ln:-40,dr:7,w:1,...turned(-192),fl:pv(-152,5),fr:air([-4,0,86],[-.1,-1,-.1],[-.1,-1,.12])}],[.08,{hy:-192,cy:-14,ln:-41,dr:7,w:1,...turned(-193),fl:pv(-153,5),fr:air([-4,1,87],[-.1,-1,-.1],[-.1,-1,.12])}],[.2,{hy:-170,cy:-14,ln:-12,dr:5,w:1,...turned(-178),fl:pv(-138,6),fr:air([6,-38,0],[-.2,.1,-1],[-.1,-.8,-.6])}],[.22,{hy:-112,cy:-10,ln:4,dr:7,w:1,...turned(-120),fl:pv(-86,6),fr:air([-10,-50,-10],[-.7,.4,-.5],[-.7,-.3,-.3])}],[.13,{hy:-84,cy:-8,ln:6,dr:8,w:.97,...turned(-92),fl:pv(-58,5),fr:[0,0,7,0,8,0,0,-76,0,0,0,1,0,0,1]}],[.16,{hy:-54,cy:-6,ln:8,dr:9,w:.4,fl:pv(-28,4),fr:pv(-6,8)}],[.22,{}]],
    bounce:[[.24,{dr:6.6,w:.1}],[.24,{dr:9,w:-.08}]],
    stepJab:[[.17,{dr:10,w:-.3,fl:[0,8,2.5,0,1.5,0,0,-76,0,0,0,1,0,0,1]}],[.15,{hy:-44,cy:-14,ln:11,dr:10,w:.3,l:[2,3,71,...P_L,-.03,.02,1,.05,-1,0],fl:pv(0,1.5,15)}],[.05,{hy:-44,cy:-14,ln:11,dr:10,w:.3,l:[2,3,71,...P_L,-.03,.02,1,.05,-1,0],fl:pv(0,1.5,15)}],[.19,{w:-.3,fl:[0,8,2.5,0,1.5,0,0,-76,0,0,0,1,0,0,1]}],[.15,{}]],
    jab:[[.17,{hy:-44,cy:-14,ln:9,dr:9,w:.18,l:[2,3,71,...P_L,-.03,.02,1,.05,-1,0],r:[-11.5,-3,15,-.6,-1,-.1,.18,.95,.25,.95,0,-.3]}],[.05,{hy:-44,cy:-14,ln:9,dr:9,w:.18,l:[2,3,71,...P_L,-.03,.02,1,.05,-1,0]}],[.21,{}]],
    cross:[[.2,{hy:14,cy:20,ln:11,dr:10,w:.4,l:lTight,r:[-1,3,66,...P_R,.03,.02,1,-.05,-1,0],fr:pv(38,7.5)}],[.05,{hy:14,cy:20,ln:11,dr:10,w:.4,l:lTight,r:[-1,3,66,...P_R,.03,.02,1,-.05,-1,0],fr:pv(38,7.5)}],[.24,{}]],
    hook:[[.17,{hy:-20,cy:2,ln:8,sd:4,dr:11,w:.45,r:[-13,-3,18,-.8,-1,0,.18,.95,.25,.95,0,-.3],l:[23,-2,21,1,-.25,-.1,-.45,.3,.85,-.6,-.5,-.5]}],[.15,{hy:-62,cy:-20,ln:7,dr:8,w:-.1,l:[3,3,40,1,.05,.25,-1,.02,.12,.05,-.75,-.65],r:[-14,-2,21,-.85,-1,.1,.18,.95,.25,.95,0,-.3],fl:pv(-46,7)}],[.07,{hy:-68,cy:-22,ln:7,dr:8,w:-.15,l:[-5,3,37,1,.05,.3,-1,.02,.02,0,-.75,-.65],r:[-14,-2,21,-.85,-1,.1,.18,.95,.25,.95,0,-.3],fl:pv(-50,7)}],[.27,{}]],
    uppercut:[[.2,{hy:-46,cy:-8,ln:13,sd:-7,dr:16,w:-.35,l:[14,0,24,.9,-1,.15,-.1,.95,.28,-.95,0,-.3],r:[-15,-21,17,-.7,-1,-.35,.25,.35,.9,.2,.85,-.4]}],[.17,{hy:12,cy:18,ln:3,dr:4,w:.3,l:[14,0,24,.9,-1,.15,-.1,.95,.28,-.95,0,-.3],r:[-5,-3,41,-.3,-1,.1,.02,.98,.2,0,.2,-1],fr:pv(34,7)}],[.05,{hy:12,cy:18,ln:3,dr:4,w:.3,l:[14,0,24,.9,-1,.15,-.1,.95,.28,-.95,0,-.3],r:[-5,-1,40,-.3,-1,.1,.02,.98,.15,0,.15,-1],fr:pv(34,7)}],[.26,{}]],
    overhand:[[.17,{hy:-34,cy:-4,ln:14,sd:6,dr:14,w:.2,l:lTight,r:[-27,7,14,-1,.35,-.2,.1,.75,.65,.4,-.4,.8]}],[.17,{hy:20,cy:22,ln:17,sd:9,dr:14,w:.5,l:lTight,r:[-1,2,68,-.9,.5,-.05,.2,-.3,.95,-.35,-.9,-.2],fr:pv(40,8)}],[.05,{hy:22,cy:22,ln:17,sd:9,dr:14,w:.5,l:lTight,r:[2,-3,61,-.9,.5,-.05,.25,-.4,.9,-.35,-.85,-.3],fr:pv(40,8)}],[.3,{}]],
    elbow:[[.17,{hy:-36,cy:-6,ln:9,dr:10,w:.1,l:lHigh,r:[-21,2,16,-1,.1,-.1,.6,.35,.7,.6,-.7,-.3]}],[.15,{hy:26,cy:24,ln:9,dr:8,w:.45,l:lHigh,r:[1,-3,24,-.35,.12,1,.95,.1,-.2,-.1,-.95,-.3],fr:pv(44,8)}],[.06,{hy:32,cy:26,ln:9,dr:8,w:.45,l:lHigh,r:[4,-4,22,-.1,.1,1,.95,.05,-.3,-.1,-.95,-.3],fr:pv(46,8)}],[.28,{}]],
    slipR:[[.17,{hy:-46,cy:-10,ln:15,sd:-15,dr:15,w:-.4,l:[15.5,-2,30,.95,-1,.25,-.2,.9,.4,-.95,-.1,-.3]}],[.09,{hy:-46,cy:-10,ln:15,sd:-15,dr:15,w:-.4,l:[15.5,-2,30,.95,-1,.25,-.2,.9,.4,-.95,-.1,-.3]}],[.2,{}]],
    slipL:[[.17,{hy:-10,cy:4,ln:15,sd:16.5,dr:15,w:.5}],[.09,{hy:-10,cy:4,ln:15,sd:16.5,dr:15,w:.5}],[.2,{}]],
    level:[[.28,{hy:-20,cy:-2,ln:30,dr:31,w:.1,l:[11,-20,34,.7,-.8,-.1,-.1,.1,1,-.5,-.75,.3],r:[-11,-20,32,-.7,-.8,-.1,.1,.1,1,.5,-.75,.3],fr:pv(26,8)}],[.12,{hy:-20,cy:-2,ln:31,dr:32,w:.1,l:[11,-21,36,.7,-.8,-.1,-.1,.1,1,-.5,-.75,.3],r:[-11,-21,34,-.7,-.8,-.1,.1,.1,1,.5,-.75,.3],fr:pv(26,8)}],[.3,{}]],
    teep:[[.2,{hy:-26,cy:0,ln:3,dr:5,w:-.6,fl:pv(0,7)}],[.19,{hy:-20,cy:0,ln:-7,dr:2,w:-1,fl:air([1,-24,33],[.05,.75,.7],[0,.35,.95])}],[.16,{hy:-34,cy:6,ln:-17,dr:2,w:-1,l:[15,-12,19,.7,-1,-.2,-.1,.9,.4,-.95,0,-.3],fl:air([-4,3,86],[0,1,.05],[0,.98,.2])}],[.06,{hy:-36,cy:6,ln:-17,dr:2,w:-1,l:[15,-12,19,.7,-1,-.2,-.1,.9,.4,-.95,0,-.3],fl:air([-4,3,87],[0,1,.05],[0,.98,.2])}],[.2,{hy:-26,cy:0,ln:-4,dr:3,w:-1,fl:air([1,-27,32],[.05,.75,.7],[0,.3,.95])}],[.24,{w:-.6,dr:6,fl:pv(0,6)}],[.22,{}]],
    kick:[[.2,{hy:-22,cy:2,ln:7,dr:7,w:.65,fl:pv(28,3),fr:pv(12,8)}],[.17,{hy:12,cy:4,ln:-2,sd:5,dr:3,w:1,fl:pv(66,5),l:lTight,r:[-20,-16,15,-.4,-1,-.4,-.1,.3,.95,.8,-.4,0],fr:air([-24,-26,16],[.45,.35,.8],[.1,-.5,.85])}],[.15,{hy:58,cy:-8,ln:-13,sd:12,dr:1,w:1,fl:pv(88,6),l:lTight,r:[-34,-45,-14,-.3,-.55,-.9,-.45,-.88,-.1,.8,-.4,.3],fr:air([-3,9,80],[.95,.25,.1],[.55,.05,.85])}],[.06,{hy:66,cy:-10,ln:-14,sd:12,dr:1,w:1,fl:pv(92,6),l:lTight,r:[-34,-44,-17,-.3,-.55,-.9,-.45,-.88,-.15,.8,-.4,.3],fr:air([7,10,80],[.95,.25,.1],[.6,.05,.8])}],[.2,{hy:22,cy:2,ln:-3,sd:5,dr:3,w:1,fl:pv(60,5),l:lTight,r:[-26,-20,12,-.4,-1,-.4,-.1,.3,.95,.8,-.4,0],fr:air([-12,-26,28],[.3,.45,.85],[.1,-.4,.9])}],[.26,{w:.6,dr:7,fl:pv(16,3),fr:pv(12,8)}],[.22,{}]],
    lowkick:[[.2,{hy:-22,cy:2,ln:9,dr:8,w:.65,fl:pv(28,3),fr:pv(12,8)}],[.16,{hy:14,cy:4,ln:4,sd:4,dr:6,w:1,fl:pv(60,5),l:lTight,r:[-20,-16,15,-.4,-1,-.4,-.1,.3,.95,.8,-.4,0],fr:air([-24,-44,8],[.4,.2,.9],[.1,-.5,.85])}],[.14,{hy:54,cy:-6,ln:0,sd:8,dr:5,w:1,fl:pv(80,6),l:lTight,r:[-34,-45,-10,-.3,-.55,-.9,-.45,-.88,-.1,.8,-.4,.3],fr:air([-2,-42,70],[.95,.2,.25],[.55,-.35,.75])}],[.06,{hy:62,cy:-8,ln:0,sd:8,dr:5,w:1,fl:pv(84,6),l:lTight,r:[-34,-45,-10,-.3,-.55,-.9,-.45,-.88,-.1,.8,-.4,.3],fr:air([9,-42,69],[.95,.2,.25],[.6,-.35,.7])}],[.2,{hy:20,cy:0,ln:3,sd:3,dr:6,w:1,fl:pv(50,5),l:lTight,r:[-26,-20,12,-.4,-1,-.4,-.1,.3,.95,.8,-.4,0],fr:air([-10,-46,20],[.3,.4,.85],[.1,-.4,.9])}],[.24,{w:.6,dr:8,fl:pv(14,3),fr:pv(12,8)}],[.22,{}]],
    knee:[[.22,{hy:-20,cy:0,ln:10,dr:8,w:.65,fr:pv(14,8),l:[10,3,40,.8,-.7,0,-.25,.1,.95,-.6,-.7,-.3],r:[-10,3,38,-.8,-.7,0,.25,.1,.95,.6,-.7,-.3]}],[.23,{hy:16,cy:4,ln:-9,dr:-1,w:1,fl:pv(22,7),l:[11,-14,31,.8,-.8,-.2,-.2,.1,.95,-.6,-.7,-.3],r:[-11,-14,30,-.8,-.8,-.2,.2,.1,.95,.6,-.7,-.3],fr:air([3,-19,28],[.02,.9,.6],[0,-.85,.5])}],[.06,{hy:18,cy:4,ln:-11,dr:-1.5,w:1,fl:pv(24,7.5),l:[11,-16,30,.8,-.8,-.2,-.2,.1,.95,-.6,-.7,-.3],r:[-11,-16,29,-.8,-.8,-.2,.2,.1,.95,.6,-.7,-.3],fr:air([3,-15,30],[.02,.9,.6],[0,-.85,.5])}],[.26,{w:.6,dr:7,fr:pv(12,8)}],[.22,{}]],
    check:[[.2,{hy:-28,cy:0,ln:5,dr:5,w:-.6,fl:pv(0,7)}],[.17,{hy:-18,cy:2,ln:4,dr:3,w:-1,fl:air([9,-34,21],[.35,.7,.65],[.1,.05,1])}],[.13,{hy:-18,cy:2,ln:4,dr:3,w:-1,fl:air([9,-33,21],[.35,.7,.65],[.1,.05,1])}],[.24,{w:-.6,dr:7,fl:pv(0,6)}],[.2,{}]]
  }, ROUNDS={boxing:["bounce","jab","bounce","stepJab","cross","hook","bounce","slipR","cross","bounce"],
    kickboxing:["bounce","jab","cross","kick","bounce","jab","teep","bounce"],
    clinch:["bounce","jab","cross","hook","elbow","knee","bounce"],
    takedown:["bounce","jab","level","bounce","jab","level","overhand","bounce"],
    counter:["bounce","slipR","slipL","uppercut","hook","lowkick","check","cross","bounce"],
    kicks:["bounce","jab","sideKick","bounce","cross","highKick","bounce","spinKick","bounce"]}, ROUND_LIST=["boxing","kicks","takedown","kickboxing","clinch","counter"];
  const VK=["hy","cy","ln","sd","dr","w","sl","sr","l","r","fl","fr"],vec=o=>VK.flatMap(k=>{ const v=o[k]!=null?o[k]:GUARD[k]; return v; }),VAT={}; { let n=0; VK.forEach(k=>{ VAT[k]=n; n+=Array.isArray(GUARD[k])?GUARD[k].length:1; }); }
  // the curve through the moments: each number's slope at a moment is none where it turns round, else between its neighbours'
  // and evened over a tenth of a second (EVEN: seconds away, weight), because muscles build their force up and let go of it: a
  // body's acceleration never jumps. fix: {moment: {number: [slope before, slope after]}} where a flight gives the slopes
  const EVEN=[[-.05,1/16],[-.025,4/16],[0,6/16],[.025,4/16],[.05,1/16]];
  function pchip(T,Y,fix){ const n=T.length,m=Y[0].length,D=Y.map(()=>new Float64Array(m)); for(let c=0;c<m;c++) for(let i=1;i<n-1;i++){ const h0=T[i]-T[i-1],h1=T[i+1]-T[i],d0=(Y[i][c]-Y[i-1][c])/h0,d1=(Y[i+1][c]-Y[i][c])/h1; if(d0*d1>0){ const a=2*h1+h0,b=h1+2*h0; D[i][c]=(a+b)/(a/d0+b/d1); } }
    const A=D.map(d=>d.slice()); if(fix) for(const i in fix) for(const c in fix[i]){ D[i][c]=fix[i][c][0]; A[i][c]=fix[i][c][1]; }   // (D: the slope a moment is reached with, A: the one it is left with)
    return t=>{ const o=new Array(m).fill(0); let i=0; for(const [dt,k] of EVEN){ const x=Math.max(T[0],Math.min(T[n-1],t+dt)); while(i<n-2&&x>T[i+1]) i++; const h=T[i+1]-T[i],u=(x-T[i])/h,u2=u*u,u3=u2*u,a=k*(2*u3-3*u2+1),b=k*(u3-2*u2+u)*h,e=k*(3*u2-2*u3),f=k*(u3-u2)*h,p=Y[i],q=Y[i+1],r=A[i],s=D[i+1]; for(let c=0;c<m;c++) o[c]+=a*p[c]+b*r[c]+e*q[c]+f*s[c]; } return o; }; }
  // ---- the centre of mass. The floor pushes a body up through one point under its soles, and a body tips away from that point
  // like a pendulum standing on its end: x'' = (x − p)·g/h. So the point p a movement asks for (the feet by their weight) settles where
  // the centre of mass has to be: at p evened to both sides, e^(−√(g/h)·|t|), a third of a second before and after. That is how people
  // move: they lean before they step, and on a quick step the body stays between the feet. LEAN(p, at) works this out over a whole
  // movement as the way from p to the centre of mass (at(e): p at a moment; from, to: where it stands still before and after, over p when not given) ----
  const SWAY=Math.sqrt(981/95), LDT=1/60;
  function lean2(end,at,from,to){ const n=Math.max(2,Math.ceil(end/LDT)+1),w=SWAY/Math.sqrt(H/170),k=Math.exp(-w*LDT),P=[]; for(let i=0;i<n;i++) P.push(at(Math.min(end-1e-4,i*LDT))); const O=[0,1].map(c=>{ const x=new Float64Array(n); let a=P[0][c]; for(let i=0;i<n;i++){ a=a*k+P[i][c]*(1-k); x[i]=a/2; } a=P[n-1][c]; for(let i=n-1;i>=0;i--){ a=a*k+P[i][c]*(1-k); x[i]+=a/2; }
      const m=Math.min(n-1,Math.round(.55/LDT)),x0=(from||P[0])[c]-x[0],v0=x[1]-x[0],x1=(to||P[n-1])[c]-x[n-1],v1=x[n-2]-x[n-1]; for(let i=0;i<=m;i++){ const u=i/m,q=1-ss(u),g=i*(1-u)**3; x[i]+=x0*q-v0*g; } for(let i=0;i<=m;i++){ const u=i/m,q=1-ss(u),g=i*(1-u)**3; x[n-1-i]+=x1*q-v1*g; }
      return x; });
    return e=>{ const t=Math.max(0,Math.min(n-1.001,e/LDT)),i=Math.floor(t),u=t-i,p=at(Math.max(0,Math.min(end-1e-4,e))); return O.map((o,c)=>o[i]+(o[i+1]-o[i])*u-p[c]); }; }
  // the way into the stance (the left foot steps ahead, the right one back) and out of it again
  const STEP_IN=[[.36,{w:-1,dr:1,hy:0,cy:0,ln:0,sl:0,sr:0}],[.36,{w:-1,dr:4,hy:-12,cy:-3,ln:4,sr:0}],[.36,{w:1,dr:6,hy:-20,cy:-5,ln:6,sr:0}],[.36,{w:1}],[.3,{}]],
    STEP_OUT=[[.34,{w:1}],[.36,{w:1,dr:5,hy:-18,cy:-4,ln:5,sr:0}],[.38,{w:-1,dr:3,hy:-9,cy:-2,ln:3,sr:0}],[.36,{w:-1,dr:1,hy:0,cy:0,ln:0,sl:0,sr:0}],[.44,{w:0,dr:0,hy:0,cy:0,ln:0,sl:0,sr:0}]],lenOf=L=>L.reduce((a,x)=>a+x[0],0),
    // (turning to the right, the right foot goes first: the left one would cross in front of it)
    stepsFor=(L,turn)=>turn<0?L.map(([d,o])=>{ const q=Object.assign({},o); delete q.sl; delete q.sr; if(o.w!=null) q.w=-o.w; if(o.sl!=null) q.sr=o.sl; if(o.sr!=null) q.sl=o.sr; return [d,q]; }):L;
  function startFight(name,toward,only){ const I=idl,s=H/170,turnTo=toward||0; if(I.step>=0){ const f=I.feet[I.step]; if(f.to){ f.p=f.to.slice(); f.yaw=f.ty; } I.step=-1; }
    const seq=(only?["bounce"].concat(only,"bounce"):ROUNDS[name]).flatMap(n=>TECH[n].map(([d,o],i)=>[d*pace(n,i),o])),keys=[[0,{w:I.w,dr:0,hy:0,cy:0,ln:0,sl:0,sr:0}]].concat(stepsFor(STEP_IN,turnTo),seq,stepsFor(STEP_OUT,turnTo)),T=[],Y=[]; let t=0; keys.forEach(([d,o])=>{ t+=d; T.push(t); Y.push(vec(o)); });
    const r=turnTo*R3,cz=(I.base[0].p[2]+I.base[1].p[2])/2,cx=(I.base[0].p[0]+I.base[1].p[0])/2,b0=jp(J0,data.bi.foot_l),b1=jp(J0,data.bi.ball_l);
    I.pose={name,P:{look:[0,0],spine:{},arms:{L:{fist:1,thumb:.9},R:{fist:1,thumb:.9}}},fight:{at:pchip(T,Y),T,Y,st:STANCE.map((q,i)=>({c:[q.x*s*Math.cos(r)+q.z*s*Math.sin(r)+cx,q.z*s*Math.cos(r)-q.x*s*Math.sin(r)+cz],yaw:q.yaw+turnTo})),lb:Math.hypot(b1[0]-b0[0],b1[2]-b0[2]),hb:b0[1]-b1[1]},
      from:I.feet.map(f=>({p:f.p.slice(),yaw:f.yaw})),turn:turnTo,e:0,b:0,psi:0,inn:lenOf(STEP_IN),out:t-lenOf(STEP_OUT),end:t}; I.posed++; fightNow(I.pose); }
  // the round cut short: the technique under way is finished, then the feet go home
  function letFightGo(p){ if(p.gone) return; p.gone=1; const F=p.fight,g=vec({}),i=F.T.findIndex((t,k)=>t>p.e+LEAD&&F.Y[k].every((x,c)=>x===g[c])); if(i<0||F.T[i]>=p.out) return;
    const T=F.T.slice(0,i+1),Y=F.Y.slice(0,i+1); let t=T[i]; p.out=t; stepsFor(STEP_OUT,p.turn).forEach(([d,o])=>{ t+=d; T.push(t); Y.push(vec(o)); }); p.end=t; F.T=T; F.Y=Y; const old=F.at,now=pchip(T,Y),e0=p.e+LEAD; F.at=x=>x<=e0?old(x):now(x); p.lean=null; }
  function fighting(dt){ const I=idl,p=I.pose; p.e+=dt;
    if(p.e>=p.end){ I.feet.forEach((f,i)=>{ f.p=p.from[i].p.slice(); f.yaw=p.from[i].yaw; f.heel=0; f.air=null; f.pole=null; }); I.pose=null; I.step=-1; I.w=0; I.wFrom=0; I.wTo=0; I.wt=1; I.hold=1.5+rnd()*2; I.nextPose=8+rnd()*6; return; }
    fightNow(p); }
  // where everything is at this moment of the round
  function fightNow(p){ const I=idl,F=p.fight,e=p.e,s=H/170,a=F.at(e),q=F.at(Math.min(p.end,e+LEAD)),g=k=>q[VAT[k]],V=p.V={hy:g("hy"),cy:g("cy"),ln:g("ln"),sd:g("sd"),dr:g("dr")*s}; I.w=g("w");
    p.b=e<p.out?ss((e-.12)/(p.inn-.2)):1-ss((e-p.out)/(p.end-p.out-.25)); p.psi=p.turn*(e<p.out?ss(e/(p.inn-.1)):1-ss((e-p.out)/(p.end-p.out-.1)));
    V.arms=["l","r"].map(k=>a.slice(VAT[k],VAT[k]+12)); const r=p.turn*R3,rt=v=>[v[0]*Math.cos(r)+v[2]*Math.sin(r),v[1],v[2]*Math.cos(r)-v[0]*Math.sin(r)];
    I.step=-1; I.feet.forEach((f,i)=>{ const o=VAT[i?"fr":"fl"],v=q.slice(o,o+15),u=Math.max(0,Math.min(1,q[VAT[i?"sr":"sl"]])),A=p.from[i],B=F.st[i],yw0=B.yaw*R3,yw=(B.yaw+v[3])*R3,m=rt([v[0]*s,0,v[1]*s]);
      // the ball of the foot stays where it is: the foot turns about it, and the ankle comes up over it with the heel
      const rb=Math.hypot(F.lb,F.hb),lift=v[2]*s+Math.pow(4*u*(1-u),.75)*4.5*s,heel=Math.min(rb*.94-F.hb,Math.max(0,v[4])*s*u),lb=Math.sqrt(rb*rb-(F.hb+heel)*(F.hb+heel)),bx=B.c[0]+m[0]+F.lb*Math.sin(yw0)-lb*Math.sin(yw),bz=B.c[1]+m[2]+F.lb*Math.cos(yw0)-lb*Math.cos(yw),mv=u>.001&&u<.999;
      f.p=[A.p[0]+(bx-A.p[0])*u,I.base[i].p[1]+heel+lift,A.p[2]+(bz-A.p[2])*u]; f.yaw=A.yaw+(B.yaw+v[3]-A.yaw)*u; f.heel=heel; f.pt=Math.atan2(F.hb+heel,lb)-Math.atan2(F.hb,F.lb); f.fb=lb*(.4+.55*ss(heel/(6*s))); if(mv) I.step=i;
      f.lift=lift; f.air=v[5]>.002?{a:Math.min(1,v[5]),o:rt(v.slice(6,9)).map(x=>x*s),k:rt(v.slice(9,12)),t:rt(v.slice(12,15))}:null; f.pole=[Math.sin(f.yaw*R3),.15,Math.cos(f.yaw*R3)]; }); }
  // the arms: each wrist from the base of the neck in the fighter's frame, whichever way the chest is turned, as far as the arm goes
  function fightArms(S,p){ const bi=data.bi,s=H/170,b=p.b,V=p.V,Rh=qaa([0,1,0],p.psi),C=S.X[bi.neck_01].slice(),tg={}; ["L","R"].forEach((sd,i)=>{ const a=V.arms[i],q=sd.toLowerCase(),ks=bi["upperarm_"+q],ke=bi["lowerarm_"+q],kh=bi["hand_"+q],w=o=>qrot(Rh,a.slice(o,o+3)),Sh=S.X[ks],W0=S.X[kh].slice(),E0=S.X[ke].slice(),l2=len(sub(jp(J0,kh),jp(J0,ke))),h0=nrm(w(6)),pn=nrm(w(9)),fist=()=>{ const f=nrm(sub(S.X[kh],S.X[ke])),c=Math.max(-1,Math.min(1,dot(f,h0))),a=Math.acos(c); if(a<14*R3) return h0; const o=nrm(sub(h0,f.map(x=>x*c))); return f.map((x,j)=>x*Math.cos(14*R3)+o[j]*Math.sin(14*R3)); };
      const T=addv(C,w(0).map(x=>x*s)),M=addv(Sh,qrot(Rh,[(i?-1:1)*10*s,-22*s,26*s])),Wt=T.map((x,c)=>(1-b)*(1-b)*W0[c]+2*b*(1-b)*M[c]+b*b*x),p0=nrm(sub(E0,Sh.map((x,c)=>(x+W0[c])/2))),p1=nrm(w(3)); let pl=nrm(p0.map((x,c)=>x*(1-b)+p1[c]*b)),W=Wt; armIK(S,sd,W,pl,1);
      const kb=ss(b*10); for(let it=0;it<9&&kb>0;it++){ const E=S.X[ke],N=S.X[kh],hd=fist(); let dw=[0,0,0],de=[0,0,0],mw=0,me=0; [[-.02,7.6],[.15,7.4],[.35,6.4],[.6,4.8],[.9,3.8],[1.2,5.2],[1.42,4.8]].forEach(([t,r])=>{ const c=t<=1?E.map((x,j)=>x+(N[j]-x)*t):addv(N,hd.map(x=>x*l2*(t-1))),o=trunkOut(S,c,r*s); if(!o) return; const m=len(o); if(t>.5&&m>mw){ mw=m; dw=o; } if(t<=.7&&m>me){ me=m; de=o; } });
        if(mw<.1&&me<.1) break; W=W.map((x,j)=>x+dw[j]*kb); pl=nrm(pl.map((x,j)=>x+de[j]*kb*.09)); armIK(S,sd,W,pl,1); }
      tg[sd]=W; handTo(S,sd,fist(),pn,ss(b*1.15)); }); lastTargets=tg; }
  // ---- movements of the whole body, on the feet, the hands or the head: what a tapped muscle answers with, and breaking.
  // A movement is a list of moments, each the seconds it takes to get there and what changes; everything else stays as it
  // was. Between them every number runs on the same smooth curve as a round of shadowboxing. In cm for a 170 cm body.
  // w: what carries the body (left foot, right foot, left hand, right hand), its centre of mass is brought over that;
  // h: the hips' height (92 standing); u, f: where the trunk points up and forward; sb: the spine bent ahead, to the left,
  // turned to the left; hd: the head's nod and turn; sp: the whole turned about the upright through the middle; hc: the
  // crown of the head on the floor carries it, cz ahead of the middle (it turns about that); aw: how much the hands carry it, on arms this straight (ar);
  // nk: the base of the neck held this far ahead (a push-up) instead of the centre of mass placed.
  // st: how far each leg is stretched out, the foot at its height as far out as the leg reaches (0: it stays where it was put).
  // Hands: the wrist from the base of the neck in the chest's frame, or (hw 1) on the floor; where the elbow points, the
  // knuckles, the palm; hw; ha: 0 hanging, 1 placed; the fist. Feet: the ball of the foot, away from where it stood (x, y
  // up, z), turned, the heel up in degrees (toes up when negative), where the knee points (a bent one: only how far out) ----
  const mirV=a=>[-a[0],a[1],a[2]],mirH=a=>[...mirV(a),...mirV(a.slice(3)),...mirV(a.slice(6)),...mirV(a.slice(9)),...a.slice(12)],mirF=a=>[-a[0],a[1],a[2],-a[3],a[4],-a[5],a[6],a[7]];
  const HANG=[22,-40,10,.6,-.5,-.6,0,-1,.1,-1,0,0,0,0,.35],HF=[0,0,0,0,0,.12,.1,1];
  const ACT0={w:[1,1,0,0],h:[92],u:[0,1,0],f:[0,0,1],sb:[0,0,0],hd:[0,0],sp:[0],hc:[0],cz:[0],ar:[.95],aw:[0],nk:[0,50],st:[0,0],hl:HANG,hr:mirH(HANG),fl:HF,fr:mirF(HF)},AK=Object.keys(ACT0),AAT={}; { let n=0; AK.forEach(k=>{ AAT[k]=[n,n+=ACT0[k].length]; }); }
  const both=l=>({hl:l,hr:mirH(l)}),feet2=l=>({fl:l,fr:mirF(l)}),swap=o=>{ const q=Object.assign({},o); if(o.w) q.w=[o.w[1],o.w[0],o.w[3],o.w[2]]; if(o.st) q.st=[o.st[1],o.st[0]]; delete q.hl; delete q.hr; delete q.fl; delete q.fr; if(o.hl) q.hr=mirH(o.hl); if(o.hr) q.hl=mirH(o.hr); if(o.fl) q.fr=mirF(o.fl); if(o.fr) q.fl=mirF(o.fr); if(o.u) q.u=mirV(o.u); if(o.f) q.f=mirV(o.f); if(o.sb) q.sb=[o.sb[0],-o.sb[1],-o.sb[2]]; if(o.hd) q.hd=[o.hd[0],-o.hd[1]]; if(o.sp) q.sp=[-o.sp[0]]; return q; },other=L=>L.map(([d,o])=>[d,swap(o)]);
  const FIST=1, LOW=[35,-33,9,.5,-.2,-.8,.3,-.93,.2,-.9,-.25,-.3,0,1,.25], NAPE=[13,9,-12.5,1,.4,.2,-.9,.35,-.1,0,.1,1,0,1,.1], UPF=[31,6,3,1,-.4,.2,-.12,1,-.05,-.5,0,.9,0,1,.3], BESIDE=[33,-36,6,.5,-.2,-.8,.1,-1,.1,-.9,0,-.3,0,1,.5], BEFORE=[23,-12,45,.7,-.6,-.2,0,.25,1,-.4,-.9,0,0,1,.4], READY=[13,-13,27,.7,-.9,-.2,-.35,.5,.75,-.7,-.1,-.7,0,1,.7], DOWNB=[28,-42,-18,.3,-.5,-1,.1,-1,-.2,-.9,0,-.3,0,1,.5], UPR=[17,52,6,1,-.2,.3,0,1,.05,-.2,0,1,0,1,.4];
  const PUSHH=[25,0,0,.75,.2,-.65,.12,0,1,0,-1,0,1,1,0];
  const jump=(top,hands)=>[[.18,{h:[78],...both(BESIDE)}],[.2,{h:[58],u:[0,.86,.5],sb:[8,0,0],hd:[-14,0],...both(DOWNB),...feet2([0,0,0,0,4,.35,.1,1])}],[.13,{h:[74],u:[0,.95,.3],...both(BESIDE)}],[.12,{h:[90],...both(BEFORE)}],[.13,{h:[99],u:[0,1,.05],sb:[0,0,0],hd:[0,0],...both([22,24,30,1,-.4,0,0,.9,.45,-.3,0,.8,0,1,.4]),...feet2([0,0,0,0,42,.15,.1,1])}],[.2,{h:[101+top],...both(hands),...feet2([0,top,0,0,55,.15,.1,1])}],[.2,{h:[97],...both(BEFORE),...feet2([0,0,0,0,36,.2,.1,1])}],[.2,{h:[68],u:[0,.9,.42],sb:[6,0,0],hd:[-10,0],...both(READY),...feet2([0,0,0,0,4,.35,.1,1])}],[.32,{h:[91],u:[0,1,0],sb:[0,0,0],hd:[0,0]}]];
  const ACTS={
    // front of the thighs: two jump squats
    squatJump:[[.3,{...both(READY)}],...jump(20,UPR),...jump(26,UPR),[.25,{h:[92],...feet2(HF)}]],
    // the buttock: the leg driven back and up from the hip and held, then the other one
    kickback:(L=>[...L,[.26,{w:[1,1,0,0],u:[0,1,0],sb:[0,0,0]}],...other(L),[.3,{w:[1,1,0,0],u:[0,1,0],sb:[0,0,0],hd:[0,0]}]])([[.42,{w:[1,0,0,0],h:[89],u:[0,.95,.3],hd:[-8,0],...both(READY),fr:[0,0,-4,0,25,0,.1,1]}],[.2,{fr:[2,10,4,0,20,0,.1,1],h:[87]}],[.28,{h:[88],u:[0,.84,.54],sb:[-8,0,0],hd:[-16,0],st:[0,1],fr:[-2,20,-68,-6,84,0,-.8,.6]}],[.2,{fr:[-2,24,-69,-6,84,0,-.8,.6]}],[.2,{fr:[-2,13,-64,-6,82,0,-.8,.6]}],[.2,{fr:[-2,27,-70,-6,85,0,-.8,.6]}],[.3,{fr:[-2,27,-70,-6,85,0,-.8,.6]}],[.36,{h:[90],u:[0,.98,.15],sb:[0,0,0],hd:[-4,0],st:[0,0],fr:mirF(HF)}]]),
    // the side of the hip: the straight leg lifted out to the side
    sideLeg:(L=>[...L,[.26,{w:[1,1,0,0],u:[0,1,0]}],...other(L),[.3,{w:[1,1,0,0],u:[0,1,0]}]])([[.42,{w:[1,0,0,0],h:[91],...both(LOW),fr:[0,0,0,0,20,-.12,.1,1]}],[.34,{u:[.16,1,0],st:[0,1],fr:[-57,26,2,0,8,-.4,.2,1]}],[.18,{fr:[-53,19,2,0,8,-.4,.2,1]}],[.22,{fr:[-60,32,2,0,8,-.4,.2,1]}],[.3,{fr:[-60,32,2,0,8,-.4,.2,1]}],[.38,{u:[0,1,0],st:[0,0],fr:mirF(HF)}]]),
    // the calves: up on the toes and three springing hops off the ankles
    calfHops:[[.4,{h:[99],...both(LOW),...feet2([0,0,0,0,42,.12,.1,1])}],[.35,{}],[.22,{h:[89],...feet2([0,0,0,0,6,.2,.1,1])}],...[1,2,3].flatMap(()=>[[.13,{h:[99],...feet2([0,0,0,0,46,.12,.1,1])}],[.15,{h:[113],...feet2([0,12,0,0,58,.12,.1,1])}],[.15,{h:[98],...feet2([0,0,0,0,44,.12,.1,1])}],[.13,{h:[88],...feet2([0,0,0,0,10,.2,.1,1])}]]),[.25,{h:[99.5],...feet2([0,0,0,0,46,.12,.1,1])}],[.5,{}],[.35,{h:[92],...feet2(HF)}]],
    // the back of the thigh: one leg stands, trunk and other leg tip level in one line, and back up
    airplane:(L=>[...L,[.3,{w:[1,1,0,0],u:[0,1,0]}],...other(L),[.3,{w:[1,1,0,0],u:[0,1,0]}]])([[.42,{w:[1,0,0,0],h:[91],...both([34,-14,14,.4,-.4,-.7,.75,-.5,.2,0,-.75,-.6,0,1,.25]),fr:[0,0,-6,0,30,0,.1,1]}],[.75,{h:[88],u:[0,.22,1],st:[0,1],hd:[-22,0],fr:[-1,66,-100,0,88,0,-1,.15],...both([60,2,4,.1,-.6,-.8,1,.02,0,0,0,1,0,1,.1])}],[.5,{}],[.7,{h:[91],u:[0,1,0],hd:[0,0],st:[0,0],fr:mirF(HF),...both(HANG.slice(0,13).concat([.6,.3]))}]]),
    // the lower back: a hip hinge with the hands behind the head, the back straight all the way
    hinge:[[.62,{...both(UPF)}],[.36,{...both(NAPE)}],...[1,2].flatMap(()=>[[.6,{h:[87],u:[0,.3,.96],sb:[-4,0,0],hd:[-14,0],...feet2([0,0,0,0,0,.15,.1,1])}],[.18,{}],[.5,{h:[92],u:[0,1,-.03],sb:[-6,0,0],hd:[0,0]}],[.16,{}]]),[.34,{sb:[0,0,0],u:[0,1,0],...both(UPF)}]],
    // the belly: elbow to the opposite knee, side to side
    crunch:(L=>[[.62,{...both(UPF)}],[.36,{...both(NAPE)}],...L,...other(L),...L,...other(L),[.34,{w:[1,1,0,0],sb:[0,0,0],h:[92],hd:[0,0],...both(UPF)}]])([[.24,{w:[1,0,0,0],h:[91],sb:[0,0,0],hd:[0,0],fl:HF,fr:[0,2,0,0,25,0,.1,1]}],[.26,{sb:[34,0,-26],hd:[14,0],fr:[14,54,24,0,25,.1,.8,.8],h:[90]}],[.12,{}],[.24,{w:[1,1,0,0],sb:[4,0,0],hd:[0,0],fr:mirF(HF)}]]),
    // inside of the thighs: a deep lunge to either side
    sideLunge:(L=>[...L,...other(L),[.3,{w:[1,1,0,0],h:[92],u:[0,1,0],...feet2(HF)}]])([[.3,{w:[0,1,0,0],h:[90],...both(READY),fl:[8,8,2,6,18,.4,.2,1]}],[.28,{w:[.12,.88,0,0],h:[80],fl:[52,0,0,18,0,.6,.1,1],fr:mirF([0,0,0,8,0,.2,.1,1])}],[.4,{w:[.92,.08,0,0],h:[50],u:[.08,.86,.5],sb:[6,0,0],hd:[-14,0]}],[.25,{}],[.36,{w:[.1,.9,0,0],h:[80],u:[0,.96,.25],sb:[0,0,0],hd:[0,0]}],[.12,{w:[0,1,0,0],h:[88],fl:[30,5,0,8,20,.4,.2,1]}],[.24,{w:[.5,.5,0,0],h:[91],u:[0,1,0],...feet2(HF)}]]),
    // the chest: down to the floor, three push-ups, and back on the feet
    pushups:((sq,MID,BACK,NEAR)=>[[.4,{h:[52],u:[0,.6,.8],f:[0,-.8,.6],sb:[22,0,0],hd:[-20,0],...both([29,0,50,.8,.3,-.5,.12,0,1,0,-1,0,1,1,0]),...feet2([0,0,0,2,34,.12,.1,1])}],[.18,sq],[.2,{u:[0,-.05,1],f:[0,-1,0],sb:[6,0,0],hd:[-14,0],ar:[.93],nk:[.85,49],w:[.9,0,.8,.8],h:[54],fr:mirF(MID)}],[.2,{u:[0,.06,1],ar:[.95],nk:[1,50],w:[.8,.3,.9,.9],h:[50],fr:mirF(BACK)}],[.2,{u:[0,.12,.99],ar:[.96],w:[0,.7,.9,.9],h:[47],fl:MID}],[.22,{u:[0,.27,.96],sb:[0,0,0],hd:[-16,0],h:[42],ar:[.98],w:[.3,.3,1,1],fl:BACK}],...[1,2,3].flatMap(()=>[[.42,{h:[21],u:[0,.06,1],ar:[.52]}],[.08,{}],[.32,{h:[42],u:[0,.27,.96],ar:[.98]}],[.08,{}]]),[.2,{u:[0,.12,.99],ar:[.96],w:[.7,0,.9,.9],h:[47],fr:mirF(MID)}],[.2,{u:[0,.06,1],ar:[.95],w:[.3,.8,.9,.9],h:[50],fr:mirF(NEAR)}],[.2,{u:[0,-.05,1],sb:[6,0,0],ar:[.93],nk:[.85,49],w:[0,.9,.8,.8],h:[54],fl:MID}],[.24,Object.assign({},sq,feet2(NEAR))],[.18,{aw:[0],nk:[0,48],w:[1,1,0,0],sb:[16,0,0],u:[0,.45,.9],f:[0,-.9,.45],h:[57]}],[.18,{h:[60],u:[0,.75,.66],f:[0,-.4,.9],...both([31,-22,34,.8,-.4,-.4,.1,-.2,1,-.3,-.9,0,0,1,.3])}],[.36,{h:[84],u:[0,.97,.22],f:[0,0,1],sb:[4,0,0],hd:[0,0],...both(READY),...feet2(HF)}],[.25,{h:[92],u:[0,1,0],sb:[0,0,0]}]])({w:[.5,.5,.6,.6],h:[56],u:[0,.02,1],f:[0,-1,0],sb:[5,0,0],hd:[-16,0],ar:[.9],aw:[1],nk:[.7,48]},[0,9,-42,0,58,.12,-.6,.8],[0,0,-80,0,64,0,-1,.3],[0,0,0,2,34,.12,.1,1]),
    // the shoulders: fists from the shoulders to overhead
    press:[[.4,{...both([21,-3,13,.55,-1,.25,.05,1,0,0,0,1,0,1,1]),h:[90]}],...[1,2,3].flatMap(()=>[[.12,{h:[86]}],[.3,{h:[92],...both([15,54,3,1,-.1,.2,0,1,0,0,0,1,0,1,1])}],[.16,{}],[.34,{...both([21,-3,13,.55,-1,.25,.05,1,0,0,0,1,0,1,1])}]])],
    // side of the shoulders: straight arms raised out to the sides
    raises:[[.3,{...both([28,-42,12,.6,-.4,-.7,.1,-1,.1,-1,0,0,0,1,1])}],...[1,2,3].flatMap(()=>[[.4,{...both([66,3,8,.1,.35,-1,1,-.02,.08,0,-1,.05,0,1,1])}],[.2,{}],[.42,{...both([29,-42,11,.6,-.4,-.7,.2,-1,.1,-1,0,0,0,1,1])}]])],
    // back of the shoulders and between the blades: bent over, the arms opened wide
    fly:[[.5,{h:[84],u:[0,.42,.9],sb:[-3,0,0],hd:[-18,0],...feet2([0,0,0,0,0,.2,.1,1]),...both([13,-12,50,.8,.1,-.1,-.05,-.2,1,-1,0,0,0,1,1])}],...[1,2,3].flatMap(()=>[[.36,{...both([62,2,8,.2,.2,-1,1,.05,.1,0,-.2,1,0,1,1])}],[.22,{}],[.42,{...both([13,-12,50,.8,.1,-.1,-.05,-.2,1,-1,0,0,0,1,1])}]]),[.45,{h:[92],u:[0,1,0],sb:[0,0,0],hd:[0,0],...both(HANG.slice(0,13).concat([.7,.5]))}]],
    // the wide back: arms reached overhead and pulled down hard, elbows to the ribs
    pulldown:[[.5,{h:[96],...both([34,50,8,1,.1,.1,.1,1,.05,0,0,1,0,1,.9]),hd:[-8,0],...feet2([0,0,0,0,28,.12,.1,1])}],...[1,2,3].flatMap(()=>[[.34,{h:[88],sb:[-10,0,0],...both([33,2,12,.75,-1,-.35,.1,1,.1,0,0,1,0,1,1]),...feet2([0,0,0,0,0,.2,.1,1])}],[.24,{}],[.42,{h:[96],sb:[0,0,0],...both([34,50,8,1,.1,.1,.1,1,.05,0,0,1,0,1,.9]),...feet2([0,0,0,0,28,.12,.1,1])}]]),[.36,{...feet2(HF),hd:[0,0],h:[92],...both([33,-4,14,.75,-1,-.35,.1,1,.1,0,0,1,0,1,.6])}]],
    // the upper arm: curls, one after the other, then both squeezed
    curls:(c=>[[.3,{...both(c.d)}],[.36,{hl:c.u}],[.1,{}],[.36,{hl:c.d,hr:mirH(c.u)}],[.1,{}],[.36,{hr:mirH(c.d),hl:c.u}],[.1,{}],[.36,{hl:c.d,hr:mirH(c.u)}],[.1,{hr:mirH(c.u)}],[.34,{...both(c.u),sb:[-4,0,0]}],[.6,{sb:[-6,0,0]}],[.4,{...both(c.d),sb:[0,0,0]}]])({d:[27,-45,10,.3,-.3,-1,.05,-1,.15,-.2,.1,1,0,1,1],u:[21,-9,20,.35,-1,-.3,-.05,.96,-.15,0,.1,-1,0,1,1]}),
    // back of the upper arm: bent over, the forearms driven back until the arms are straight
    extension:(c=>[[.45,{h:[85],u:[0,.62,.78],sb:[-2,0,0],hd:[-14,0],...feet2([0,0,0,0,0,.2,.1,1]),...both(c.a)}],...[1,2,3].flatMap(()=>[[.3,{...both(c.b)}],[.26,{}],[.32,{...both(c.a)}]]),[.45,{h:[92],u:[0,1,0],sb:[0,0,0],hd:[0,0]}]])({a:[26,-30,18,.35,.2,-1,0,-.55,.8,-1,.1,0,0,1,1],b:[26,-49,-34,.35,.4,-.8,.05,-.85,-.5,-1,.1,0,0,1,1]}),
    // the forearms: fists held out, rolled up and down
    wrists:(c=>[[.4,{...both(c(0,1))}],...[1,2,3].flatMap(()=>[[.26,{...both(c(.5,1))}],[.1,{}],[.3,{...both(c(-.55,1))}],[.1,{}]]),[.2,{...both(c(0,.05))}],[.18,{...both(c(0,1))}],[.2,{...both(c(0,.05))}],[.25,{...both(c(0,1))}]])((a,f)=>[16,-22,40,.6,-1,-.2,-.05,a,1,0,-1,a,0,1,f]),
    // the neck: ear to shoulder and round
    neck:[[.4,{hd:[16,0]}],[.4,{hd:[8,26]}],[.45,{hd:[-14,0]}],[.45,{hd:[8,-26]}],[.4,{hd:[16,0]}],[.4,{hd:[0,0]}]]
    ,// ---- breaking: toprock on the feet, the coffee grinder on hands and one foot, a freeze on one hand, a spin on the head
    ...(()=>{ const HX=9,HZ=8,at=(i,x,y,z,yaw,pitch,k)=>[x-(i?-HX:HX),y,z-HZ,yaw-(i?-7:7),pitch,...k];
      const OPEN=[50,-20,16,.4,-.7,-.7,.85,-.3,.4,-.1,-.7,.7,0,1,.3], CROSS=[-9,-17,23.5,.9,-.8,.1,-.93,.25,.1,-.1,-.2,-1,0,1,.9], STANCE=[-7,-16,20.8,.9,-.8,.2,-.9,.35,-.1,-.1,-.2,-1,0,1,1], FLOOR=(x,z)=>[x,0,z,.8,.1,-.6,.25,0,1,0,-1,0,1,1,0];
      const crossed=[STANCE,mirH([-6,-25,36,.9,-.8,.2,-.9,.35,-.1,-.1,-.2,-1,0,1,1])];
      // one count of toprock: the right foot steps across in front, the arms cross; and home again, the arms wide
      const rock=(L=>[...L,...other(L)])([[.16,{w:[1,.1,0,0],h:[91],...both(OPEN),fr:at(1,-1,8,18,0,10,[0,.1,1]),f:[.2,0,1]}],[.15,{w:[.15,1,0,0],h:[86],u:[.06,1,.1],f:[.55,0,.85],fr:at(1,10,0,30,22,0,[.2,.1,1]),fl:at(0,HX,0,HZ,20,38,[.1,.1,1]),hl:CROSS,hr:mirH([-7,-26,35,.9,-.8,.1,-.93,.25,.1,-.1,-.2,-1,0,1,.9])}],[.08,{}],[.15,{w:[1,.2,0,0],h:[92],u:[0,1,0],f:[.1,0,1],fr:at(1,-4,7,16,0,12,[0,.1,1]),fl:HF,...both(OPEN)}],[.13,{w:[.6,.6,0,0],h:[88],f:[0,0,1],fr:mirF(HF)}]]);
      const crouch=(d,z,x,h)=>[[d,{w:[1,1,.4,.4],h:[h||49],u:[0,.52,.85],f:[0,-.5,.86],sb:[22,0,0],hd:[-22,0],...both(FLOOR(x||28,z)),...feet2([0,0,0,0,40,.14,.2,1])}]];
      const upAgain=[[.2,{h:[52],w:[1,1,0,0],...both([31,-22,34,.8,-.4,-.4,.1,-.2,1,-.3,-.9,0,0,1,.3]),u:[0,.74,.67],f:[0,-.3,.95],...feet2([0,0,0,0,40,.14,.1,1])}],[.32,{h:[74],w:[1,1,0,0],u:[0,.9,.44],f:[0,0,1],sb:[8,0,0],hd:[-6,0],...both(READY),...feet2([0,0,0,0,10,.3,.1,1])}],[.3,{h:[92],u:[0,1,0],sb:[0,0,0],hd:[0,0],...both(OPEN),...feet2(HF)}],
        [.36,{h:[91],u:[-.05,1,-.1],hl:crossed[0],hr:crossed[1],hd:[-6,0],fr:at(1,-17,0,16,-22,0,[-.3,.1,1]),w:[1,.45,0,0]}],[1,{}],[.35,{u:[0,1,0],hd:[0,0],w:[1,1,0,0],...both(HANG.slice(0,13).concat([.8,.4])),fr:mirF(HF)}]];
      // a Zulu spin: crouched on the left foot under the middle of the body, the straight right leg out to the side, pushed round by the hands, two turns
      const HOLD=[16,-11,31,.7,-.8,-.2,-.6,.1,.8,-.3,-.9,-.2,0,1,.5],PIN=at(0,0,0,0,0,40,[.3,.1,1]),OUT=at(1,-70,17,30,-62,-52,[-.1,1,.05]);
      const footwork=[...crouch(.36,42,24,43),[.12,{hr:mirH(FLOOR(9,48)),w:[1,.8,.3,0]}],[.22,{w:[1,0,.35,.35],h:[46],u:[0,.55,.83],f:[0,-.6,.8],sb:[16,0,0],fl:PIN,fr:at(1,-34,12,6,-50,-30,[-.4,1,.3])}],[.2,{st:[0,1],fr:OUT,w:[1,0,.12,.12],h:[45]}],[.2,{...both(HOLD),w:[1,0,0,0],sp:[36],u:[.1,.78,.62],hd:[-14,0]}],[.42,{sp:[330]}],[.44,{sp:[620]}],[.34,{sp:[712],...both(FLOOR(22,42)),u:[0,.55,.83],w:[1,0,.2,.2],hd:[-20,0]}],[.12,{sp:[720]}]];
      const HAND=FLOOR(17,38);
      const freeze=[[.34,{w:[.5,.5,.7,.7],h:[48],u:[0,.35,.94],f:[0,-.9,.3],st:[0,0],sb:[18,0,0],hd:[-14,0],...both(HAND),fl:at(0,8,0,4,0,42,[.2,.1,1]),fr:at(1,-9,0,-22,0,48,[-.2,.1,1])}],
        [.3,{w:[.35,0,1,1],h:[80],u:[0,-.35,.94],f:[0,-.94,-.35],sb:[6,0,0],hd:[-6,0],ar:[.94],aw:[1],st:[0,.9],fl:at(0,9,5,-8,0,50,[.2,-.9,.4]),fr:at(1,-12,92,-44,0,150,[0,-.8,-.6])}],
        [.28,{w:[0,0,1,1],h:[100],u:[0,-.97,.24],f:[0,-.24,-.97],ar:[.985],sb:[-2,0,0],fr:at(1,-14,176,30,0,285,[0,0,-1]),fl:at(0,12,96,-28,0,170,[0,-.7,-.8])}],
        [.26,{u:[0,-1,.02],f:[0,0,-1],fr:at(1,-22,182,52,0,290,[0,.2,-1]),fl:at(0,20,150,-2,0,230,[0,.2,-1])}],
        [.34,{w:[0,0,.05,1],u:[.26,-.96,.02],f:[-.25,-.05,-1],fr:at(1,-52,176,40,-30,290,[-.3,.6,-.8]),fl:at(0,52,150,-34,-20,200,[.6,.5,-.7]),hl:[...FLOOR(34,30)].map((x,j)=>j===1?18:x),ar:[.99],st:[0,1]}],
        [.2,{hl:[46,-8,14,.5,-.6,-.6,.9,.3,.3,0,-.4,.9,0,1,.1]}],[.95,{}],
        [.28,{w:[0,0,1,1],u:[0,-1,.05],f:[0,0,-1],...both(HAND),fr:at(1,-14,170,20,0,280,[0,.1,-1]),fl:at(0,14,170,8,0,280,[0,.1,-1])}],
        [.32,{h:[84],u:[0,-.45,.9],f:[0,-.9,-.45],st:[0,0],ar:[.92],fr:at(1,-10,70,-50,0,150,[0,-.6,-.8]),fl:at(0,10,60,-46,0,140,[0,-.6,-.8])}],[.22,{h:[68],u:[0,-.12,1],f:[0,-1,-.1],ar:[.8],sb:[10,0,0],...feet2([2,20,-62,2,85,.06,-1,.2])}],[.22,{w:[.5,.5,.6,.6],h:[62],u:[0,.1,1],f:[0,-1,.1],ar:[.86],hd:[-14,0],...feet2([1,0,-54,2,58,.08,-1,.3])}],[.2,{h:[60],u:[0,.05,1],f:[0,-1,.05],sb:[14,0,0],w:[.2,.2,1,1],...feet2([0,9,-28,0,52,.12,-.4,.8])}],[.24,{w:[1,1,.3,.3],h:[50],aw:[0],u:[0,.42,.9],f:[0,-.7,.7],sb:[20,0,0],hd:[-20,0],...feet2([0,0,0,0,42,.12,.1,1])}]];
      const CZ=43,HS=[31,0,CZ-12,.8,.3,-.35,-.1,0,1,0,-1,0,1,1,0],V=(i,x,y,z,py)=>at(i,i?-x:x,y,z+CZ,i?-14:14,py==null?288:200,[i?-.2:.2,py==null?.1:py,-1]), AIR=[42,-6,20,.7,-.2,.45,.8,.2,.5,0,-.5,.8,0,1,.2];
      const UP1=feet2([1,9,-58+CZ,2,62,.08,-1,.4]),UP2=feet2([1,0,-77+CZ,2,66,.06,-1,.2]),UP3=feet2([5,66,-80+CZ,8,150,.1,-1,-.4]);
      const headspin=[...crouch(.4,31,31,51),[.26,{cz:[CZ],w:[.7,.7,.8,.8],h:[70],u:[0,-.1,1],f:[0,-1,-.1],...UP1,hd:[0,0],sb:[10,0,0]}],[.34,{hc:[.7],u:[0,-.6,.8],f:[0,-.8,-.6],h:[78],w:[0,0,1,1],...both(HS),...UP2,sb:[4,0,0]}],[.24,{hc:[1],u:[0,-.94,.34],f:[0,-.34,-.94],h:[84],w:[0,0,1,1]}],
        [.28,{u:[0,-.98,.2],f:[0,-.2,-.98],sb:[2,0,0],...UP3}],[.24,{u:[0,-1,.06],f:[0,0,-1],sb:[0,0,0],fl:V(0,14,122,-44,-.6),fr:V(1,14,122,-44,-.6)}],[.3,{u:[0,-1,0],fl:V(0,46,146,4),fr:V(1,46,146,4),st:[1,1],w:[0,0,1,1]}],[.16,{sp:[-28]}],[.44,{...both(AIR),sp:[110]}],[.45,{sp:[360]}],[.42,{sp:[720],fl:V(0,34,152,2),fr:V(1,34,152,2)}],[.5,{sp:[1000]}],[.46,{sp:[1080],...both(HS)}],[.1,{}],
        [.3,{st:[0,0],u:[0,-1,.06],fl:V(0,14,122,-44,-.6),fr:V(1,14,122,-44,-.6)}],[.24,{u:[0,-.98,.2],f:[0,-.2,-.98],...UP3}],[.28,{u:[0,-.94,.34],f:[0,-.34,-.94],h:[84],w:[0,0,1,1],...UP2}],[.22,{hc:[.7],u:[0,-.6,.8],f:[0,-.8,-.6],h:[78],sb:[4,0,0]}],[.34,{...both(FLOOR(31,31)),hc:[0],h:[70],u:[0,-.05,1],f:[0,-1,-.05],w:[.7,.7,.8,.8],sb:[10,0,0],...UP1}],...crouch(.32,31,31)];
      const begin=[[.32,{...both(OPEN),h:[91]}]]; return { toprock:[...begin,...rock,...rock,...upAgain.slice(2)], footwork:[...begin,...rock,...footwork,...freeze,...upAgain], headspin:[...begin,...rock,...headspin,...upAgain] }; })()
  };
  // how much longer than written above each moment takes, in percent, so that a body can do it: it falls no faster than it can let
  // itself fall, no leg pushes it up harder than legs do, and in the air it is as long as gravity says (made by tools/pace.mjs)
  const PACE={
    highKick:[106,112,106,100,100,100,100],
    uppercut:[117,125,112,100],
    overhand:[108,111,106,100],
    level:[102,104,108],
    teep:[105,111,105,100,100,100,100],
    kick:[110,121,110,100,100,100,100],
    lowkick:[115,131,115,100,101,102,101],
    check:[113,127,113,100,100],
    squatJump:[110,129,149,152,124,100,111,111,131,128,136,149,153,124,100,106,106,127,123,111],
    headspin:[100,100,100,116,133,116,100,100,117,135,117,100,157,241,200,132,115,132,115,100,114,129,121,106,112,125,112,137,207,240,157,100,102,104,102,100,100],
    knee:[111,150,191,139,104],
    pushups:[184,173,130,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,120,142,124,106,100],
    spinKick:[119,150,172,132,106,100,125,172,190,141,103],
    toprock:[100,100,100,115,131,115,100,100,114,130,114,100,100,115,131,115,100,100,117,136,117,100,100,100,100],
    footwork:[100,100,100,116,133,116,100,100,116,135,117,124,112,100,100,116,133,121,105,100,100,100,100,100,100,100,102,113,126,113,100,100,100,100,102,105,102,100,100],
    calfHops:[100,100,101,103,109,109,110,111,109,109,110,111,109,109,100,100,100,100]};
  const pace=(name,i)=>((PACE[name]||[])[i]||100)/100;
  const BREAKING=["toprock","headspin","footwork"],LAND=.55;
  // where the feet stand, as the balls of the feet: a movement starts and ends there
  function homeOf(feet){ const s=H/170; return feet.map((g,i)=>{ const q=i?"r":"l",a=jp(J0,data.bi["foot_"+q]),b=jp(J0,data.bi["ball_"+q]),lb=Math.hypot(b[0]-a[0],b[2]-a[2]); return {at:[g.p[0],idl.base[i].p[1],g.p[2]],x:(g.p[0]+lb*Math.sin(g.yaw*R3))/s,z:(g.p[2]+lb*Math.cos(g.yaw*R3))/s,yaw:g.yaw,floor:b[1],lb,hb:a[1]-b[1]}; }); }
  // cut: it takes over from whatever is going on (a tap in the middle of something else)
  // the skeleton as it is and how fast each joint turns and the hips move (from where it would be a moment later)
  const locs=S=>S.R.map((r,j)=>data.par[j]<0?r:qmul(qcon(S.R[data.par[j]]),r)), rvec=q=>{ const s=q[3]<0?-1:1,l=Math.hypot(q[0],q[1],q[2]); if(l<1e-7) return [0,0,0]; const a=2*Math.atan2(l,s*q[3])*s/l; return [q[0]*a,q[1]*a,q[2]*a]; }, vrot=v=>qaa(v,Math.hypot(...v)/R3);
  function momentum(){ const p=idl.pose,h=hitL,D=.03,rt=data.bi.pelvis,A=poseNow(clock),N=swing({X:A.X.map(x=>x.slice()),R:A.R.slice()},clock),o={X:N.X,R:N.R,w:null,v:[0,0,0]}; if(!p) return o; const e0=p.e; hitL=null; p.e=e0+D; const B=poseNow(clock); p.e=e0; hitL=h;
    const a=locs(A),b=locs(B); o.w=a.map((q,j)=>{ const v=rvec(qmul(b[j],qcon(q))).map(x=>x/D),l=Math.hypot(...v); return l>22?v.map(x=>x*22/l):v; }); o.v=sub(B.X[rt],A.X[rt]).map(x=>x/D); return o; }
  // taken over in full motion: what is left of the difference to the new movement dies away joint by joint, and with it the
  // speed each one had; the difference is taken once, so no arm changes its mind about the way round
  function takeOver(p,S){ const n=p.snap,rt=data.bi.pelvis,L=locs(S); if(!n.off){ const o=locs(n); n.off=o.map((q,j)=>rvec(qmul(q,qcon(L[j])))); n.dx=sub(n.X[rt],S.X[rt]); n.T=.36+.24*Math.min(1,Math.max(...n.off.map(v=>Math.hypot(...v)))/2.4); }
    const t=Math.min(1,p.e/n.T),k=1-ss(t),g=p.e*(1-t)*(1-t)*(1-t),R=[],X=[]; for(let j=0;j<L.length;j++){ let q=qmul(vrot(n.off[j].map(x=>x*k)),L[j]); if(n.w) q=qmul(vrot(n.w[j].map(x=>x*g)),q); const a=data.par[j]; if(a<0){ R[j]=q; X[j]=S.X[j].slice(); } else { R[j]=qmul(R[a],q); X[j]=addv(X[a],qrot(R[a],sub(jp(J0,j),jp(J0,a)))); } }
    const d=S.X[rt].map((x,c)=>x+n.dx[c]*k+n.v[c]*g-X[rt][c]); for(let j=0;j<X.length;j++) X[j]=addv(X[j],d); return {R,X,t}; }
  function startAct(name,cut){ const I=idl,L=ACTS[name]; if(!L) return null; const home=homeOf(cut?I.base:I.feet);
    const T=[0],Y=[AK.flatMap(k=>ACT0[k])]; let cur=Object.assign({},ACT0),t=0; L.forEach(([d,o],i)=>{ cur=Object.assign({},cur,o); t+=d*pace(name,i); T.push(t); Y.push(AK.flatMap(k=>cur[k])); }); landing(T,Y);
    const act=pchip(T,Y,flights(T,Y,name)); I.pose={name,act,T,Y,home,w0:cut?0:I.w,P:{look:[0,0],spine:{},arms:{L:{fist:.35},R:{fist:.35}}},snap:cut?momentum():null,turn:0,e:0,b:0,psi:0,end:T[T.length-1]}; I.step=-1; I.posed++; leanAct(I.pose); I.pose.room=actRoom(I.pose); return I.pose; }
  const leanAct=p=>{ p.lean=lean2(p.end,e=>actSup(p,p.act(e)),overFeet(p.home.map(q=>q.at),p.w0),overFeet(p.home.map(q=>q.at),0)); };
  // standing: over the point 3 cm in front of the ankles (mid-foot), between the feet by how the weight w is shared (1 left … −1 right)
  const overFeet=(F,w)=>[0,2].map(c=>F[1][c]+(F[0][c]-F[1][c])*Math.max(0,Math.min(1,(1+w)/2))+(c?3*H/170:0));
  // a jump: from the moment both feet leave the floor to the one they are back, everything flies: it rises and falls with 9.81 m/s²,
  // and takes the time that takes. The slopes of a curve through three points of a parabola are the parabola's own
  function flights(T,Y,name){ const h=AAT.h[0],fy=[AAT.fl[0]+1,AAT.fr[0]+1],G=981*170/H,up=y=>fy.every(c=>y[c]>8)&&y[AAT.w[0]+2]+y[AAT.w[0]+3]<.05,fix={}; for(let i=1;i<T.length-1;i++){ if(!up(Y[i])) continue; const top=Y[i][fy[0]],t=Math.sqrt(2*top/G)*pace(name,i-1),v=2*top/t,d0=t-(T[i]-T[i-1]),d1=t-(T[i+1]-T[i]); for(let k=i;k<T.length;k++) T[k]+=d0; for(let k=i+1;k<T.length;k++) T[k]+=d1;
      fix[i-1]={[h]:[v,v],[fy[0]]:[0,v],[fy[1]]:[0,v]}; fix[i]={[h]:[0,0],[fy[0]]:[0,0],[fy[1]]:[0,0]}; fix[i+1]={[h]:[-v,-v],[fy[0]]:[-v,0],[fy[1]]:[-v,0]}; } return fix; }
  // the last moment of a movement: standing again (turned as far as it has turned)
  function landing(T,Y){ const y=Y[Y.length-1],o=AAT.sp[0]; T.push(T[T.length-1]+LAND); Y.push(AK.flatMap(k=>ACT0[k]).map((x,i)=>[o,AAT.fl[0]+3,AAT.fr[0]+3].includes(i)?x+Math.round((y[i]-x)/360)*360:x)); }
  // whether only the feet carry the body, upright
  const onFeet=v=>{ const g=k=>v.slice(AAT[k][0],AAT[k][1]),w=g("w"),u=nrm(g("u")),sp=g("sp")[0]; return w[2]+w[3]<.05&&g("hc")[0]<.02&&g("aw")[0]<.02&&u[1]>.7&&g("h")[0]>66&&Math.abs(sp-Math.round(sp/360)*360)<2; };
  // how high and how wide a movement reaches: the picture gives it that room
  function actRoom(p){ let y=0,r=0; const n=Math.ceil(p.end/.08); for(let i=1;i<n;i++){ const S=actPose(Object.assign({},p,{e:p.end*i/n})); ["Head","hand_l","hand_r","foot_l","foot_r","ball_l","ball_r","calf_l","calf_r"].forEach(b=>{ const q=S.X[data.bi[b]]; y=Math.max(y,q[1]+(b[0]==="h"?22:b[0]==="b"?12:b==="Head"?27:18)*H/170); r=Math.max(r,Math.hypot(q[0],q[2])+10*H/170); }); } return [y,r]; }
  // the movement cut short: on to the next moment it is on its feet, and from there back to standing
  function letActGo(p){ if(p.gone) return; const i=p.T.findIndex((t,k)=>t>p.e+.08&&onFeet(p.Y[k])); p.gone=1; if(i<0||i>=p.T.length-2) return; const T=p.T.slice(0,i+1),Y=p.Y.slice(0,i+1); landing(T,Y); const old=p.act,now=pchip(T,Y),e0=p.e; p.T=T; p.Y=Y; p.end=T[T.length-1]; p.act=x=>x<=e0?old(x):now(x); leanAct(p); }
  function acting(dt){ const I=idl,p=I.pose; p.e+=dt*(p.gone?1.12:1); I.w=0; I.wFrom=0; I.wTo=0; I.wt=1; if(p.e>=p.end){ I.feet.forEach((f,i)=>{ const q=p.home[i]; f.p=q.at.slice(); f.yaw=q.yaw; f.heel=0; f.air=null; f.pole=null; }); I.pose=null; I.hold=1.5+rnd()*2; I.nextPose=7+rnd()*5; if(I.next){ const n=I.next; I.next=null; n.go(); } } }
  // one arm: the wrist to T, the elbow toward pole, knuckles h0 and palm pn, by weight b; clear of the trunk by weight kb
  function actArm(S,sd,T,pole,h0,pn,b,kb,held){ const bi=data.bi,s=H/170,q=sd.toLowerCase(),kh=bi["hand_"+q],ke=bi["lowerarm_"+q],l2=len(sub(jp(J0,kh),jp(J0,ke))); let W=T,pl=pole; const lim=14+(90-14)*held,
      dirNow=()=>{ const f=nrm(sub(S.X[kh],S.X[ke])),c=Math.max(-1,Math.min(1,dot(f,h0))),a=Math.acos(c); if(a<lim*R3) return h0; const o=nrm(sub(h0,f.map(x=>x*c))); const e=f.map((x,j)=>x*Math.cos(lim*R3)+o[j]*Math.sin(lim*R3)); if(held>.5) e[1]=Math.max(e[1],-.06); return nrm(e); };
    armIK(S,sd,W,pl,1); for(let it=0;it<7&&kb>.01;it++){ const E=S.X[ke],N=S.X[kh],hd=dirNow(); let dw=[0,0,0],de=[0,0,0],mw=0,me=0; [[-.02,7.2],[.15,7],[.35,6],[.6,4.8],[.9,3.8],[1.2,5],[1.42,4.6],[1.62,3.4]].forEach(([t,r])=>{ const c=t<=1?E.map((x,j)=>x+(N[j]-x)*t):addv(N,hd.map(x=>x*l2*(t-1))),o=trunkOut(S,c,r*s)||thighOut(S,c,r*s); if(!o) return; const m=len(o); if(t>.5&&m>mw){ mw=m; dw=o; } if(t<=.7&&m>me){ me=m; de=o; } });
      if(mw<.1&&me<.1) break; W=W.map((x,j)=>x+dw[j]*kb); pl=nrm(pl.map((x,j)=>x+de[j]*kb*.09)); armIK(S,sd,W,pl,1); }
    handTo(S,sd,dirNow(),pn,b); return W; }
  // out of a thigh, as trunkOut is out of the trunk: how far a ball of radius r at p has to move (null: it is clear)
  let THR={key:null};
  function thighOut(S,p,r){ const bi=data.bi; if(THR.key!==Q){ const A=jp(J0,bi.thigh_l),B=jp(J0,bi.calf_l),d=sub(B,A),l2=dot(d,d),R=[]; for(let v=0;v<mdl.n;v++){ if(mdl.part[v]||data.names[mdl.wi[4*v]]!=="thigh_l") continue; const q=sub([Q[3*v],Q[3*v+1],Q[3*v+2]],A),t=dot(q,d)/l2,i=Math.round(t*8); if(i<0||i>8) continue; R[i]=Math.max(R[i]||0,len(sub(q,d.map(x=>x*t)))); } THR={key:Q,R}; }
    for(const q of ["l","r"]){ const A=S.X[bi["thigh_"+q]],d=sub(S.X[bi["calf_"+q]],A),a=sub(p,A),t=dot(a,d)/dot(d,d); if(t<-.02||t>1) continue; const o=sub(a,d.map(x=>x*t)),m=len(o),R=(THR.R[Math.max(0,Math.round(t*8))]||0)*.96+r; if(m<R&&m>.5) return o.map(x=>x*(R/m-1)); } return null; }
  function hangArms(S){ const bi=data.bi,Rc=S.R[bi.spine_03]; ["L","R"].forEach(sd=>{ const sx=sd==="L"?1:-1,q=sd.toLowerCase(),kc=bi["clavicle_"+q]; turn(S,kc,qaa(qrot(Rc,[0,0,1]),-sx),S.X[kc]);
      [["upperarm_"+q,[sx*ARMX,-.985,.04]],["lowerarm_"+q,[sx*ARMF,-.95,.22]]].forEach(([nm,g])=>{ const k=bi[nm]; turn(S,k,qbetween(limb(S,nm),qrot(Rc,g)),S.X[k]); }); }); }
  // what carries the body, as one point: the feet (the middle of a flat one, the ball with the heel up) and the hands by their weight;
  // on: where the centre of mass is brought, which leads and follows it (lean2)
  function actSup(p,v,on){ const s=H/170,w=[0,1,2,3].map(i=>Math.max(0,v[AAT.w[0]+i])),W=w[0]+w[1]+w[2]+w[3]||1,o=[0,0]; ["fl","fr"].forEach((k,i)=>{ const a=AAT[k][0],q=p.home[i],yw=(q.yaw+v[a+3])*R3,pt=v[a+4]*R3,b=q.lb*.45*(1-Math.min(1,Math.max(0,v[a+4])/25))*Math.cos(pt); o[0]+=((q.x+v[a])*s-Math.sin(yw)*b)*w[i]; o[1]+=((q.z+v[a+2])*s-Math.cos(yw)*b)*w[i]; }); ["hl","hr"].forEach((k,i)=>{ o[0]+=v[AAT[k][0]]*s*w[2+i]; o[1]+=v[AAT[k][0]+2]*s*w[2+i]; });
    const d=on&&p.lean?p.lean(p.e):[0,0]; return [o[0]/W+d[0],o[1]/W+d[1]]; }
  function actPose(p){ const bi=data.bi,nb=data.nb,s=H/170,v=p.act(Math.min(p.e,p.end)),va=p.act(Math.max(0,p.e-.012)),vb=p.act(Math.min(p.end,p.e+.012)),off=(k,i,h)=>h*ss((Math.hypot(vb[AAT[k][0]]-va[AAT[k][0]],vb[AAT[k][0]+2]-va[AAT[k][0]+2])/.024-14)/50),g=k=>v.slice(AAT[k][0],AAT[k][1]),L=new Array(nb).fill(null).map(()=>[0,0,0,1]),yq=a=>qaa([0,1,0],a),xq=a=>qaa([1,0,0],a),zq=a=>qaa([0,0,1],a),br=Math.sin(idl.breath*2*Math.PI/4.4);
    const sb=g("sb"),hd=g("hd"),hands=[g("hl"),g("hr")],feet=[g("fl"),g("fr")],w=g("w").map(x=>Math.max(0,x)),hc=ss(g("hc")[0]/.65),ar=g("ar")[0],aw=ss(g("aw")[0]),st=g("st"),c=data.clips.idle;
    L[bi.pelvis]=qframe([0,1,0],[0,0,1],nrm(g("u")),nrm(g("f"))); [["spine_01",.3],["spine_02",.36],["spine_03",.34]].forEach(([n,k])=>{ L[bi[n]]=qmul(yq(sb[2]*k),qmul(xq(sb[0]*k-(n==="spine_01"?0:br*.6)),zq(-sb[1]*k))); });
    L[bi.neck_01]=qmul(yq(hd[1]*.42),xq(hd[0]*.42)); L[bi.Head]=qmul(yq(hd[1]*.58),xq(hd[0]*.58)); neckLimit(L);
    for(let k=0;k<nb;k++) if(/^(index|middle|ring|pinky|thumb)_/.test(data.names[k])){ const o=k*4,h=hands[/_l$/.test(data.names[k])?0:1],th=/^thumb/.test(data.names[k]); L[k]=qlerp([0,0,0,1],[c.L[o],c.L[o+1],c.L[o+2],c.L[o+3]],Math.max(0,Math.min(1,th?.3+.6*h[14]:h[14]))); }
    let B=fk(L,[0,0,0]); hangArms(B); { const d=sub([0,g("h")[0]/92*jp(J0,bi.pelvis)[1],0],B.X[bi.pelvis]); B.X=B.X.map(x=>addv(x,d)); }
    const floorHand=5.4*s,FT=feet.map((a,i)=>{ const q=p.home[i],yw=(q.yaw+a[3])*R3,pt=a[4]*R3,z=[Math.sin(yw)*Math.cos(pt),-Math.sin(pt),Math.cos(yw)*Math.cos(pt)],y=[Math.sin(yw)*Math.sin(pt),Math.cos(pt),Math.cos(yw)*Math.sin(pt)],up=Math.max(a[1],off(i?"fr":"fl",i,3)),ball=[(q.x+a[0])*s,q.floor+up*s,(q.z+a[2])*s],air=Math.max(0,Math.min(1,a[1]/7));
        return {ball,p:ball.map((x,j)=>x-z[j]*q.lb+y[j]*q.hb),r:qmul(yq(q.yaw+a[3]),xq(a[4])),hd:z,pole:nrm(a.slice(5)),fly:{a:air,toe:Math.max(0,pt)*(1-air)}}; });
    let S=null,sh=[0,0,0]; const top=[0,H,jp(J0,bi.Head)[2]+1];
    const put=hc=>{ S={X:B.X.map(x=>addv(x,sh)),R:B.R.map(r=>r)}; if(hc>0){ const t=addv(S.X[bi.Head],qrot(S.R[bi.Head],sub(top,jp(J0,bi.Head)))),d=[-t[0]*hc,(1.2*s+15*s*(1-Math.min(1,Math.abs(qrot(S.R[bi.Head],[0,1,0])[1])))-t[1])*hc,(g("cz")[0]*s-t[2])*hc]; S.X=S.X.map(x=>addv(x,d)); }
      if(aw>0){ let y=0,n=0; ["l","r"].forEach((q,i)=>{ const h=hands[i],k=w[2+i]; if(k<.01) return; const Sh=S.X[bi["upperarm_"+q]],l=ar*(len(sub(jp(J0,bi["lowerarm_"+q]),jp(J0,bi["upperarm_"+q])))+len(sub(jp(J0,bi["hand_"+q]),jp(J0,bi["lowerarm_"+q])))),dx=Sh[0]-h[0]*s,dz=Sh[2]-h[2]*s; y+=k*(h[1]*s+floorHand+Math.sqrt(Math.max(9,l*l-dx*dx-dz*dz))-Sh[1]); n+=k; }); if(n){ y/=n; const k=aw*Math.min(1,n); S.X.forEach(x=>{ x[1]+=y*k; }); } }
      legs(S,FT.map((f,i)=>{ const k=Math.max(0,Math.min(1,st[i])),q=i?"r":"l",a=bi["thigh_"+q],b=bi["calf_"+q],c2=bi["foot_"+q],l=(len(sub(jp(J0,b),jp(J0,a)))+len(sub(jp(J0,c2),jp(J0,b))))*.992,d=sub(f.p,S.X[a]),dy=Math.max(-l,Math.min(l,d[1])),fl=Math.hypot(d[0],d[2])||1,g=Math.sqrt(l*l-dy*dy)/fl,to=[S.X[a][0]+d[0]*g,S.X[a][1]+dy,S.X[a][2]+d[2]*g]; p=f.p.map((x,j)=>x+(to[j]-x)*k);
        // the knee bends to the front of the hips, whichever way up they are, and out by as much as the movement says (more round a big belly); a straight leg's points where it says
        const e=nrm(sub(p,S.X[a])),fr=cross(e,qrot(S.R[bi.pelvis],[1,0,0])),au=ss((len(fr)-.25)/.35)*(1-k),out=qrot(S.R[bi.pelvis],[i?-1:1,0,0]).map(x=>x*(Math.abs(f.pole[0])*1.1+(look.sex==="f"?1:.5)*Math.max(0,.5-lean)*.6)),pole=nrm(f.pole.map((x,j)=>x*(1-au)+(fr[j]+out[j])*au)); return Object.assign({},f,{p,pole}); })); const Rc=S.R[bi.spine_03],C=S.X[bi.neck_01]; ["L","R"].forEach((sd,i)=>{ const h=hands[i],q=sd.toLowerCase(),hw=Math.max(0,Math.min(1,h[12])),b=ss(h[13]),kh=bi["hand_"+q],W0=S.X[kh].slice(),E0=S.X[bi["lowerarm_"+q]],Sh=S.X[bi["upperarm_"+q]],mixV=(a,b2)=>a.map((x,j)=>x*(1-hw)+b2[j]*hw),V=o=>nrm(mixV(qrot(Rc,h.slice(o,o+3)),h.slice(o,o+3)));
        const T=mixV(addv(C,qrot(Rc,h.slice(0,3).map(x=>x*s))),[h[0]*s,Math.max(h[1],12*ss((1-hw)*1.6)*ss(hw*4),off(i?"hr":"hl",i,2.5))*s+floorHand,h[2]*s]),pl0=nrm(sub(E0,Sh.map((x,j)=>(x+W0[j])/2))),pl=nrm(pl0.map((x,j)=>x*(1-b)+V(3)[j]*b)),M=addv(Sh,qrot(Rc,[(i?-1:1)*14*s,-24*s,22*s])),Wt=T.map((x,j)=>(1-b)*(1-b)*W0[j]+2*b*(1-b)*(M[j]*(1-hw)+(W0[j]+x)/2*hw)+b*b*x);
        if(b>.001) actArm(S,sd,Wt,pl,V(6),V(9),ss(b*1.15),ss(b*8)*(1-hw),hw); }); };
    // the centre of mass over what carries the body, found in a few rounds: arms and legs weigh, and they stay where they are
    const [tx,tz]=actSup(p,v,1);
    put(0); if(hc<1) for(let it=0;it<8;it++){ const m=com(S),nk=g("nk"),n0=S.X[bi.neck_01]; if(it>2&&Math.hypot(tx-m[0],tz-m[2])*(1-nk[0])<.04) break; sh=[sh[0]+(tx-m[0])*(1-nk[0])-n0[0]*nk[0],0,sh[2]+(tz-m[2])*(1-nk[0])+(nk[1]*s-n0[2])*nk[0]]; put(0); } if(hc>0) put(hc);
    const sp=g("sp")[0]; if(Math.abs(sp%360)>.01){ const q=yq(sp),z=g("cz")[0]*s; S.X=S.X.map(x=>{ const o=qrot(q,[x[0],x[1],x[2]-z]); return [o[0],o[1],o[2]+z]; }); S.R=S.R.map(r=>qmul(q,r)); }
    lastTargets={L:S.X[bi.hand_l].slice(),R:S.X[bi.hand_r].slice()}; return S; }
  // from one skeleton to another: every bone turns the short way, the hips move straight
  function mixS(A,B,k){ if(k<=0) return A; if(k>=1) return B; const nb=data.nb,loc=(S,j)=>data.par[j]<0?S.R[j]:qmul(qcon(S.R[data.par[j]]),S.R[j]),R=new Array(nb),X=new Array(nb),rt=data.bi.pelvis;
    for(let j=0;j<nb;j++){ const p=data.par[j],l=qlerp(loc(A,j),loc(B,j),k); if(p<0){ R[j]=l; X[j]=A.X[j].map((x,c)=>x+(B.X[j][c]-x)*k); } else { R[j]=qmul(R[p],l); X[j]=addv(X[p],qrot(R[p],sub(jp(J0,j),jp(J0,p)))); } }
    const d=[0,1,2].map(c=>A.X[rt][c]+(B.X[rt][c]-A.X[rt][c])*k-X[rt][c]); for(let j=0;j<nb;j++) X[j]=addv(X[j],d); return {R,X}; }
  // two-bone arm IK toward a wrist target, the elbow pointing toward pole, by weight b (0 hanging … 1 posed)
  // the shoulder girdle takes part of a raised arm, as the shoulder blade does (it turns about a third as far as the arm
  // once the arm is up): an eighth at the collarbone (the shoulder bone that carries the deltoid stays with it; turning it
  // too pulled the skin at the base of the neck), so a raised arm lifts the shoulder a little, as a real one does
  let SHB=0, CLB=.12;
  // the collarbone follows the arm a little (CLB of its turn); an arm reaching below the shoulder moves it far less (the
  // share GIRDLE_DOWN, reached gradually), so the shoulders neither sink with hanging arms nor roll forward in a hinge
  let GIRDLE_DOWN=.15; const R3=Math.PI/180;
  // in an exercise figure the arm is solved again and again (placing a grip, clearing a bar), so the collarbone turns only
  // the first time per arm per frame: compounded, those small turns swung the shoulders up and in over the head
  let GIRDLED=null,figJ=null;   // figJ: the figure pose being placed (its flags reach the hand placing)
  function girdle(S,sd,q,b,down,T){ const s=sd.toLowerCase(),kc=data.bi["clavicle_"+s],ks=data.bi["upperarm_"+s],g=GIRDLED&&T&&GIRDLED[sd];
    // in a figure, placing a hand again (after the bar or the body moved) re-aims the collarbone from where it started
    // instead of turning it further: the last turn is undone and the new one taken from the arm's first direction
    if(g){ turn(S,kc,qcon(g.q),S.X[kc]); q=qbetween(g.d0,sub(T,S.X[ks])); }
    const qa=qlerp([0,0,0,1],q,CLB*b*(1+(GIRDLE_DOWN-1)*ss(down||0)));
    if(GIRDLED&&T) GIRDLED[sd]={q:qa,d0:g?g.d0:sub(S.X[data.bi["lowerarm_"+s]],S.X[ks])};
    turn(S,kc,qa,S.X[kc]); }
  // ---- the body's joints and their ranges, defined once for every movement: how far each bone may bend off its line at
  // rest (swing) and turn about its own length (twist), in degrees, against the bone it hangs from. The pelvis carries
  // the body and has no range of its own. jointAngles reads one joint; limitJoints holds every joint to its range.
  const JOINT_RANGE={spine_01:[35,20],spine_02:[35,20],spine_03:[35,20],neck_01:[50,45],Head:[40,45],
    clavicle_l:[35,25],clavicle_r:[35,25],upperarm_l:[180,95],upperarm_r:[180,95],lowerarm_l:[160,95],lowerarm_r:[160,95],hand_l:[100,30],hand_r:[100,30],
    thigh_l:[150,75],thigh_r:[150,75],calf_l:[165,25],calf_r:[165,25],foot_l:[100,30],foot_r:[100,30]};   // (a foot points to 100° resting on its top, kneeling; FOOT_AIR in the air)
  const FOOT_AIR=55, SIT_ROLL=13;
  let JAX={key:null};   // each joint's own line at rest: toward its (main) child
  function jointAxis(k){ if(JAX.key!==J0){ JAX={key:J0}; } if(JAX[k]) return JAX[k]; const nm=data.names[k],pref={hand_l:"middle_01_l",hand_r:"middle_01_r",foot_l:"ball_l",foot_r:"ball_r",spine_03:"neck_01",Head:null};
    let c=pref[nm]!==undefined?(pref[nm]?data.bi[pref[nm]]:-1):data.par.indexOf(k);
    const a=c>=0?nrm(sub(jp(J0,c),jp(J0,k))):nrm(sub(jp(J0,k),jp(J0,data.par[k]))); return JAX[k]=a; }
  function jointAngles(S,k){ const p=data.par[k]; if(p<0) return null; const L=qmul(qcon(S.R[p]),S.R[k]),a=jointAxis(k),d=L[0]*a[0]+L[1]*a[1]+L[2]*a[2];
    let tau=2*Math.atan2(d,L[3]); if(tau>Math.PI) tau-=2*Math.PI; if(tau<-Math.PI) tau+=2*Math.PI;
    const tw=qnorm([a[0]*d,a[1]*d,a[2]*d,L[3]]),sw=qmul(L,qcon(tw)),sig=2*Math.acos(Math.min(1,Math.abs(sw[3])));
    return {swing:sig/R3,twist:tau/R3,L,tw,sw,a}; }
  // ---- the arm's natural range, defined once for every movement (the exercise figures and the idle body alike) ----
  // The elbow is a hinge: it folds the forearm forward toward the biceps and no further than ELBOW_MIN (the forearm meets
  // the upper arm's muscle there), and never past straight. It cannot bend sideways or backward: the upper arm turns
  // about its own length (as the shoulder rotates it) until the elbow's hinge lies across the bend, so the fold is
  // always the hinge's. Turning the hand (pronation, supination) happens mostly along the forearm (FOREARM_TWIST of it),
  // the way the forearm's two bones roll, not all at the wrist.
  // how far the upper arm may turn about its length to lay the elbow's hinge across the bend: as far as the hinge needs.
// Its turn is read from the hanging arm (JOINT_RANGE's 95°), and raised overhead or out to the side the same shoulder
// reads larger and passes a half turn: held to 95° a press's forearm folded backward or sideways, and held to anything
// near 180° the hold let go where an overhead arm reached it and the arm settled the other way round in a frame. Turned
// exactly as the hinge needs, the upper arm follows the plane of the bend; the elbow's place (elbowAt) is what keeps the
// shoulder natural
const UPPERARM_HINGE_TWIST=180;
const ELBOW_MIN=30*R3, ELBOW_RACK=20*R3, FOREARM_TWIST=.85, ROLL=85;   // 30°: an elbow flexes to about 150° holding a weight up;
  let elbowMin=ELBOW_MIN;                                         // 20° folded under a bar racked on the shoulders (a front squat, a press's rack)
  // how far an elbow may fold holding gp with its shoulder at sh0: a long bar resting on the shoulders (its line within
  // 19 cm of the shoulder) lets it fold to ELBOW_RACK, fading to ELBOW_MIN by 25 cm (switched at 22 cm, a thruster's
  // elbow jumped 8 cm in a frame as the bar left the shoulders)
  function foldMin(gp,sh0){ if(len(sub(gp.p.b,gp.p.a))*figK<=40) return ELBOW_MIN; const near0=addv(gp.B0,gp.ax.map(x=>x*dot(sub(sh0,gp.B0),gp.ax))),f=Math.max(0,Math.min(1,(len(sub(near0,sh0))-19)/6));
    return ELBOW_RACK+(ELBOW_MIN-ELBOW_RACK)*f; }
  let HINGE={key:null};
  function hingeAxis(sd){ if(HINGE.key!==J0){ HINGE={key:J0}; ["l","r"].forEach(s=>{ const u0=nrm(sub(jp(J0,data.bi["lowerarm_"+s]),jp(J0,data.bi["upperarm_"+s]))),f=[0,0,1],f0=nrm(sub(f,u0.map(x=>x*dot(f,u0))));
        HINGE[s]=nrm(cross(u0,f0)); }); }   // in the bind pose the arms hang and the forearm folds forward (+z)
    return HINGE[sd.toLowerCase()]; }
  // turn a limb's upper bone about its length so its hinge lies across the bend toward Tc; when that would need more
  // turn than the bone has (tmax), the joint goes to the other side of the line instead (a slight bend the right way, not
  // a limb wrung round), and any turn left is held to the range
  function hingeTwist(S,k,P0,hax,Tc,b,tmax,nd0){ const kc=data.par.indexOf(k)>=0?data.par.indexOf(k):k,J1=S.X[kc],a2=nrm(sub(J1,P0)),nd=nd0||cross(a2,nrm(sub(Tc,J1)));   // nd0: the bend's plane, where it is known
    if(len(nd)<.08) return;
    // a limb barely bent hardly shows its fold: the hinge rule comes in with the bend (none below 15°, all from 45°), so a
    // near-straight arm's turn is left to what its hand needs
    const bend=Math.acos(Math.max(-1,Math.min(1,dot(a2,nrm(sub(Tc,J1))))))/R3; if(!nd0) b*=Math.max(0,Math.min(1,(bend-15)/30)); if(b<=0) return;
    const h=qrot(S.R[k],hax),hp=nrm(sub(h,a2.map(x=>x*dot(h,a2)))),np=nrm(sub(nd,a2.map(x=>x*dot(nd,a2))));
    let ang=Math.atan2(dot(cross(hp,np),a2),dot(hp,np))/R3;
    if(!nd0&&tmax<180&&Math.abs(ang)>90&&bend<25&&!hingeTwist.flip){ // a slight bend against the hinge (a limb just past straight): the middle joint to the other side of the line from P0 to Tc (a real bend keeps its side, the turn held to the range)
      const u=nrm(sub(Tc,P0)),m=addv(P0,u.map(x=>x*dot(sub(J1,P0),u))),J2=sub(m.map(x=>2*x),J1);
      turn(S,k,qbetween(sub(J1,P0),sub(J2,P0)),P0); hingeTwist.flip=1; try{ return hingeTwist(S,k,P0,hax,Tc,b,tmax); }finally{ hingeTwist.flip=0; } }
    // held to the bone's turn: the turn it ends with, taken the short way round, then held to the range (clamped as it
    // came, an arm at +80° wanting −110° went to +95°, the wrong end, and the elbow popped from one side to the other
    // between frames depending on where the arm was). Wanted past the range, the hinge's pull fades, all of it at the
    // range's end and none at a half turn, so a turn wanted near 180° does not jump from one end to the other
    // (no range given, tmax ≥ 180: the bone turns exactly as the hinge needs; see UPPERARM_HINGE_TWIST. Nor is the joint
    // moved to the other side of the line for a slight bend: that was to spare a limb held to its range, and for an
    // arm it flipped the elbow 13 cm as the bend passed 25°)
    if(tmax<180){ const J=jointAngles(S,k),cur=J?J.twist:0,tg=((cur+ang+180)%360+360)%360-180,f=Math.abs(tg)>tmax?(180-Math.abs(tg))/(180-tmax):1;
      ang=(Math.max(-tmax,Math.min(tmax,tg))-cur)*f; }
    turn(S,k,qaa(a2,ang*b),P0); }
  // a bone pointed along d with no turn of its own against its parent (the shortest turn from where its parent carries
  // it), so the turns of a placing cannot add up round the limb's length; the deliberate turn (the knee's hinge) comes
  // after. The legs use it; the arm's bones keep their turn, which a hand settling on its handle uses
  function aimBone(S,k,P0,d,b){ const p=data.par[k],a0=jointAxis(k),Rt=qmul(qbetween(qrot(S.R[p],a0),d),S.R[p]); turn(S,k,qlerp([0,0,0,1],qmul(Rt,qcon(S.R[k])),b),P0); }
  function armIK(S,sd,T,pole,b){ const bi=data.bi,ks=bi["upperarm_"+sd.toLowerCase()],ke=bi["lowerarm_"+sd.toLowerCase()],kw=bi["hand_"+sd.toLowerCase()];
    // (the collarbone follows the line to the hand only as far as the arm reaches along it: fading out from 60% of the
    // arm's length to 35%, where a folded arm's hand, a few centimetres off the shoulder, swung that line round with every
    // small move, and an ab-machine crunch's shoulders jumped 3 cm for two frames)
    { const l0=len(sub(jp(J0,ke),jp(J0,ks)))+len(sub(jp(J0,kw),jp(J0,ke))),fr=Math.max(0,Math.min(1,(len(sub(T,S.X[ks]))/l0-.35)/.25));
      girdle(S,sd,qbetween(sub(S.X[ke],S.X[ks]),sub(T,S.X[ks])),b*fr*fr*(3-2*fr),(S.X[ks][1]-T[1])/(.14*H),T); } const Sh=S.X[ks];
    const l1=len(sub(jp(J0,ke),jp(J0,ks))),l2=len(sub(jp(J0,kw),jp(J0,ke)));
    let d=len(sub(T,Sh)); const u=sub(T,Sh).map(x=>x/(d||1)); d=Math.max(Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(elbowMin)),figSrc?Math.min(l1+l2-.3,d):-soften(-(l1+l2-.3),-d,1.2*H/170));   // folded no further than ELBOW_MIN
    const a=(l1*l1-l2*l2+d*d)/(2*d),r=Math.sqrt(Math.max(0,l1*l1-a*a)),pd=pole[0]*u[0]+pole[1]*u[1]+pole[2]*u[2];
    // a pole lying nearly along the arm's line gives no settled side (a fly's elbow, level between shoulder and hand,
    // swapped from below to above): what it lacks is made up from straight down, as a hanging elbow falls (an arm within
    // about 30° of level, fading out by 45°: on a slanting arm, a press's, down is a side of its own)
    // (an arm pointing down takes it from behind the body instead: a dip's elbows, the figure's straight over the hand,
    // flipped from tucked in to pointing back; an arm pointing up, a press's, is left to its pole)
    let pp=[pole[0]-u[0]*pd,pole[1]-u[1]*pd,pole[2]-u[2]*pd]; { const pl0=len(pp),hz=Math.max(0,Math.min(1,(.7-Math.abs(u[1]))/.2)),need=Math.max(0,.35*len(pole)-pl0); if(need>0){ const bk=qrot(S.R[bi.pelvis],[0,0,-1]),bw=(1-hz)*Math.max(0,Math.min(1,(-u[1]-.5)/.3)),fill=[bk[0]*bw,-hz,bk[2]*bw],fd=dot(fill,u),dn=[fill[0]-u[0]*fd,fill[1]-u[1]*fd,fill[2]-u[2]*fd],dl=len(dn); if(dl>1e-4) pp=addv(pp,dn.map(x=>x*need/dl)); } }
    const pl=len(pp); pp=pl>1e-4?pp.map(x=>x/pl):[0,-1,0];
    // (never into the floor: an arm lying along it bends out to its side, the elbow resting on it)
    { const cy=Sh[1]+u[1]*a,gy=Math.sqrt(Math.max(0,1-u[1]*u[1])); if(r>.5&&gy>.2&&cy+pp[1]*r<ELBOW_FLOOR){ const g=[-u[0]*u[1]/gy,gy,-u[2]*u[1]/gy],h=cross(u,g),a0=Math.min(1,(ELBOW_FLOOR-cy)/(r*gy)),ox=sd==="L"?1:-1,Rp=qrot(S.R[bi.pelvis],[ox,0,0]); let b0=dot(pp,h); const sg=dot(h,Rp)>=0?1:-1; b0=(Math.abs(b0)>.5?Math.sign(b0):sg)*Math.sqrt(Math.max(0,1-a0*a0)); pp=addv(g.map(x=>x*a0),h.map(x=>x*b0)); } }
    const E2=[Sh[0]+u[0]*a+pp[0]*r,Sh[1]+u[1]*a+pp[1]*r,Sh[2]+u[2]*a+pp[2]*r],Tc=addv(Sh,u.map(x=>x*d));   // Tc: the target within the arm's range
    turn(S,ks,qlerp([0,0,0,1],qbetween(sub(S.X[ke],Sh),sub(E2,Sh)),b),Sh);
    // the upper arm turns about its length so the elbow's hinge lies across the bend (the fold forward, as the hinge folds)
    // (within the shoulder's turn, JOINT_RANGE: a bend the hinge cannot make is taken on the other side of the line)
    hingeTwist(S,ks,Sh,hingeAxis(sd),Tc,b,UPPERARM_HINGE_TWIST);
    const W2=addv(E2,sub(Tc,E2).map(x=>x/(len(sub(Tc,E2))||1)*l2)),cur=sub(S.X[kw],S.X[ke]),want=sub(b>=1?W2:addv(S.X[ke],sub(W2,E2)),S.X[ke]);
    turn(S,ke,qlerp([0,0,0,1],qbetween(cur,want),b),S.X[ke]); return E2; }   // (the forearm keeps its turn: a hand settling on its handle turns it on purpose)
  let lastTargets={}, LMK={key:null};
  // places on this body's own surface that a hand goes to, each with the bone that carries it: the side of the waist, and
  // the back of the head at its base
  function landmark(n){ if(LMK.key!==Q){ LMK={key:Q}; const bi=data.bi,y2=J0[3*bi.spine_02+1],y1=J0[3*bi.spine_01+1],yw=y1+.8*(y2-y1),zc=J0[3*bi.spine_02+2],yh=J0[3*bi.Head+1]+.028*H; let x=0,z=1e9;
        for(let v=0;v<mdl.n;v++){ if(mdl.part[v]) continue; const d=data.names[mdl.wi[4*v]]; if(/^(spine|pelvis)/.test(d)&&Math.abs(Q[3*v+1]-yw)<2&&Q[3*v]>x) { x=Q[3*v]; LMK.wz=Q[3*v+2]; } if(d==="Head"&&Math.abs(Q[3*v+1]-yh)<2&&Math.abs(Q[3*v])<4) z=Math.min(z,Q[3*v+2]); }
        LMK.waist={k:bi.spine_02,p:[x,yw,LMK.wz]}; LMK.nape={k:bi.Head,p:[0,yh,z]}; }
    return LMK[n]; }
  // the trunk's own outline at rest (with the tops of the thighs: the hips' fullness is theirs), every 2 cm of height: half width, and how far it reaches back and forward; trunkOut
  // tells how far (and which way) a point carried by the posed trunk has to go to lie r outside it
  let TRK={key:null};
  function trunkOut(S,p,r){ if(TRK.key!==Q){ const L=[],y0=J0[3*data.bi.pelvis+1]-.06*H; TRK={key:Q,L,y0}; for(let v=0;v<mdl.n;v++){ if(mdl.part[v]||!/^(pelvis|spine|thigh)/.test(data.names[mdl.wi[4*v]])) continue; const x=Math.abs(Q[3*v]),z=Q[3*v+2],i=Math.round((Q[3*v+1]-y0)/2); if(i<0||i>60) continue; const o=L[i]||(L[i]={a:0,z0:1e9,z1:-1e9}); o.a=Math.max(o.a,x); o.z0=Math.min(o.z0,z); o.z1=Math.max(o.z1,z); } }
    const bi=data.bi; let k=bi.pelvis; for(const n of ["spine_01","spine_02","spine_03"]) if(dot(sub(p,S.X[bi[n]]),qrot(S.R[bi[n]],[0,1,0]))>0) k=bi[n];
    const q=addv(qrot(qcon(S.R[k]),sub(p,S.X[k])),jp(J0,k)),o=TRK.L[Math.round((q[1]-TRK.y0)/2)]; if(!o||o.z1<=o.z0) return null;
    const zc=(o.z0+o.z1)/2,b=(o.z1-o.z0)/2+r,a=o.a+r,x=q[0]/a,z=(q[2]-zc)/b,m=Math.pow(Math.pow(Math.abs(x),2.4)+Math.pow(Math.abs(z),2.4),1/2.4); if(m>=1) return null; if(m<.05) return qrot(S.R[k],[0,0,z<0?-b:b]);
    const d=[x/a,0,z/b],l=len(d)||1,g=d.map(v=>v/l),t=(1/m-1)*Math.hypot(q[0],q[2]-zc)*Math.max(.35,Math.abs((q[0]*g[0]+(q[2]-zc)*g[2])/(Math.hypot(q[0],q[2]-zc)||1))); return qrot(S.R[k],g.map(v=>v*t)); }
  // a hand turned so its knuckles face f and its palm n, by weight b: most of the roll in the forearm, the rest at the wrist
  function handTo(S,sd,f,n,b){ const s=sd.toLowerCase(),bi=data.bi,kh=bi["hand_"+s],ke=bi["lowerarm_"+s],h=handRest()[s],R0=S.R[kh]; f=nrm(f); n=nrm(sub(n,f.map(x=>x*dot(n,f))));
    const q1=qbetween(qrot(R0,h.dF),f),n1=qrot(q1,qrot(R0,h.nP)),q=qmul(qaa(f,Math.atan2(dot(cross(n1,n),f),dot(n1,n))/R3),q1),Rt=qmul(q,R0),a=nrm(sub(S.X[kh],S.X[ke]));
    let tau=2*Math.atan2(q[0]*a[0]+q[1]*a[1]+q[2]*a[2],q[3])/R3; tau=wrap(tau); turn(S,ke,qaa(a,Math.max(-95,Math.min(95,tau*FOREARM_TWIST))*b),S.X[ke]);
    turn(S,kh,qlerp([0,0,0,1],qmul(Rt,qcon(S.R[kh])),b),S.X[kh]); }
  // the arms of a pose by weight b (0 hanging … 1 there): the wrist travels an arc through its via point, clear of the body,
  // the elbow swinging from where it hangs to where the pose has it
  function poseArms(S,P,b){ const bi=data.bi,s=H/170,tg={};
    ["L","R"].forEach(sd=>{ const Rc=S.R[bi.spine_03],spec=P.arms[sd]||P.arms.L,sx=sd==="L"?1:-1,q=sd.toLowerCase(),ks=bi["upperarm_"+q],ke=bi["lowerarm_"+q],kh=bi["hand_"+q],w=v=>qrot(Rc,[v[0]*sx,v[1],v[2]]),Sh=S.X[ks],W0=S.X[kh].slice(),E0=S.X[ke].slice();
      const l1=len(sub(jp(J0,ke),jp(J0,ks))),l2=len(sub(jp(J0,kh),jp(J0,ke))),hd=nrm(w(spec.hd)),pn=nrm(w(spec.pn)); let T,pole;
      if(spec.at){ let C; if(spec.at==="wristL") C=addv(tg.L,[0,0,0]); else { const m=landmark(spec.at); C=addv(S.X[m.k],qrot(S.R[m.k],sub([m.p[0]*sx,m.p[1],m.p[2]],jp(J0,m.k)))); }
        T=addv(addv(C,w(spec.off).map(x=>x*s)),addv(hd.map(x=>-x*spec.reach*s),pn.map(x=>-x*spec.th*s))); pole=nrm(w(spec.pole)); }
      else { const u=nrm(w(spec.u)),f=nrm(w(spec.f)); T=addv(Sh,addv(u.map(x=>x*l1),f.map(x=>x*l2))); pole=nrm(sub(addv(Sh,u.map(x=>x*l1)),Sh.map((x,i)=>(x+T[i])/2))); }
      tg[sd]=T; const V=addv(Sh,w(spec.via).map(x=>x*s)),Wt=T.map((x,i)=>(1-b)*(1-b)*W0[i]+2*b*(1-b)*V[i]+b*b*x),p0=nrm(sub(E0,Sh.map((x,i)=>(x+W0[i])/2)));
      let pl=nrm(p0.map((x,i)=>x*(1-b)+pole[i]*b)),W=Wt; armIK(S,sd,W,pl,1);
      // no part of the forearm or the hand goes into the trunk, whatever its girth: the wrist gives way, or the elbow
      const kb=ss(b*3); for(let it=0;it<6&&kb>0;it++){ const E=S.X[ke],N=S.X[kh]; let dw=[0,0,0],de=[0,0,0],mw=0,me=0; [[.1,5],[.4,4.4],[.65,3.4],[.9,2.9],[1.2,spec.at==="waist"?3:5],[1.42,spec.at==="waist"?2.6:4.2]].forEach(([t,r])=>{ const c=t<=1?E.map((x,i)=>x+(N[i]-x)*t):addv(N,hd.map(x=>x*l2*(t-1))),o=trunkOut(S,c,r*s); if(!o) return; const m=len(o); if(t>.5&&m>mw){ mw=m; dw=o; } if(t<=.7&&m>me){ me=m; de=o; } });
        if(mw<.1&&me<.1) break; W=W.map((x,i)=>x+dw[i]*kb); pl=nrm(pl.map((x,i)=>x+de[i]*kb*.09)); armIK(S,sd,W,pl,1); }
      tg[sd]=addv(T,W.map((x,i)=>x-Wt[i])); handTo(S,sd,hd,pn,ss(b*1.15)); });
    lastTargets=tg; }
  // the standing pose for the current state: parent-relative turns, the pelvis over the loaded foot, the arms hanging
  function stand(){ const I=idl,nb=data.nb,L=new Array(nb).fill(null).map(()=>[0,0,0,1]),w=I.w,bi=data.bi,s=H/170;
    const hx=jp(J0,bi.thigh_l)[0], br=Math.sin(I.breath*2*Math.PI/4.4);
    const pb=I.pose?I.pose.b:0,PP=I.pose&&I.pose.P,lk=PP&&PP.look||I.look,look=I.look.map((x,i)=>x+(lk[i]-x)*(I.pose?pb:0)); L[bi.pelvis]=qmul(qaa([0,1,0],I.pose?I.pose.psi:0),qaa([0,0,1],-w*4.5));                                    // the pelvis drops on the free side
    L[bi.spine_01]=qaa([0,0,1],w*2.6); L[bi.spine_02]=qmul(qaa([0,0,1],w*1.8),qaa([1,0,0],-1.2*br)); L[bi.spine_03]=qaa([1,0,0],-.6*br);   // the trunk tilts back so the head stays level; the chest rises with each breath
    L[bi.neck_01]=qmul(qaa([0,1,0],look[0]*.35),qaa([1,0,0],look[1]*.4));
    L[bi.Head]=qmul(qaa([0,1,0],look[0]*.65),qaa([1,0,0],look[1]*.6));
    // the fingers' rest from the animation library's idle (relative to the hand, so they curl the same on any arm)
    const c=data.clips.idle; for(let k=0;k<nb;k++) if(/^(index|middle|ring|pinky|thumb)_/.test(data.names[k])){ const o=k*4; L[k]=qlerp([0,0,0,1],[c.L[o],c.L[o+1],c.L[o+2],c.L[o+3]],((r0,sp)=>r0+((sp?(r0>.5&&sp.thumb!=null?sp.thumb:Math.max(r0,sp.fist)):r0)-r0)*ss(pb*1.4))(/^thumb/.test(data.names[k])?.55:.32,PP&&(PP.arms[/_l$/.test(data.names[k])?"L":"R"]||PP.arms.L))); }   // loosely curved, as a hand hangs: the clip's own is a fist
    if(pb>0&&I.pose) Object.keys(PP.spine||{}).forEach(n=>{ const a=PP.spine[n].map(x=>x*pb),k=bi[n]; L[k]=qmul(L[k],qmul(qaa([0,1,0],a[1]),qmul(qaa([1,0,0],a[0]),qaa([0,0,1],a[2])))); });
    const FV=I.pose&&I.pose.fight?I.pose.V:null; if(FV){ const yq=a=>qaa([0,1,0],a),xq=a=>qaa([1,0,0],a),zq=a=>qaa([0,0,1],a),t3=(y,x,z)=>qmul(yq(y),qmul(xq(x),zq(z)));   // the hips turn, the spine adds the chest's turn and the lean (read ahead, not from the turned hips); the head stays on the opponent, the chin down
      const hr=-FV.hy*R3,lx=FV.ln*Math.cos(hr)+FV.sd*Math.sin(hr),lz=-FV.sd*Math.cos(hr)+FV.ln*Math.sin(hr); L[bi.pelvis]=qmul(yq(I.pose.psi+FV.hy),qmul(xq(lx*.3),zq(lz*.3)));
      [["spine_01",.2],["spine_02",.26],["spine_03",.24]].forEach(([n,k])=>{ L[bi[n]]=t3(FV.cy/3,lx*k-(n==="spine_01"?0:br*.6),lz*k); });
      const tw=-(FV.hy+FV.cy),lim=Math.max(-68,Math.min(68,tw)),ty=tw>95?68-136*ss((tw-95)/50):lim,b1=I.pose.b,px=(8*b1-FV.ln*.8); L[bi.neck_01]=qlerp(L[bi.neck_01],qmul(yq(ty*.42),xq(px*.42)),pb); L[bi.Head]=qlerp(L[bi.Head],qmul(yq(ty*.58),qmul(xq(px*.58),zq(FV.sd*.5))),pb); }
    const S=fk(L,[0,FV?-FV.dr:-Math.abs(w)*.4-(pb>0&&I.pose?(PP.drop||0)*s*pb:0),0]);
    // the arms hang: goals in the chest's frame, so they ride along as the trunk sways
    const Rc=S.R[bi.spine_03];
    // (the body is built with its arms held out to the sides; the collarbones stay up as the arms come down, which leaves the points of the shoulders at 82% of the height, as in ANSUR II: lowered by 9° they hung 3 cm too low)
    ["L","R"].forEach(sd=>{ const sx=sd==="L"?1:-1,sw=-w*.03*sx,kc=bi["clavicle_"+sd.toLowerCase()]; turn(S,kc,qaa(qrot(Rc,[0,0,1]),-sx),S.X[kc]);
      [["upperarm_"+sd.toLowerCase(),[sx*(ARMX+AWAY[sd])+sw,-.985,.04]],["lowerarm_"+sd.toLowerCase(),[sx*(ARMF+AWAY[sd])+sw,-.95,.22]]].forEach(([nm,g])=>{ const k=bi[nm],goal=qrot(Rc,g);
        turn(S,k,qbetween(limb(S,nm),goal),S.X[k]); }); });
    return S; }
  // the neck kept well inside what a neck does: each of its three joints turns at most 8° from rest and the head joint 12°
  // (together about 36° of nodding or turning), so a reaction never kinks it or overstretches the throat
  const qang=q=>2*Math.acos(Math.min(1,Math.abs(q[3])))*180/Math.PI;
  function neckLimit(L){ const bi=data.bi; [["neck_01",14],["Head",18]].forEach(([n,m])=>{ const k=bi[n],a=qang(L[k]); if(a>m) L[k]=qlerp([0,0,0,1],L[k],m/a); }); }
  // the pose now: standing at ease, a running reaction blended on the upper body (the legs keep standing), the flex,
  // then the feet where they stand
  // a hanging hand keeps the room it has beside its thigh at rest: when the hip comes out over the loaded leg, or the thigh
  // swings out in a step, the arm hangs a little further out (AWAY), so it brushes past and never goes in
  const AWAY={L:0,R:0}; let ROOM={key:null};
  function handRoom(S,sd){ const q=sd.toLowerCase(),g=n=>S.X[data.bi[n+"_"+q]],A=g("thigh"),B=g("calf"),d=sub(B,A),L=dot(d,d); let m=1e9; ["hand","thumb_02","index_03","middle_02","ring_03","pinky_03"].forEach(n=>{ const p=g(n),t=Math.max(0,Math.min(1.1,dot(sub(p,A),d)/L)); m=Math.min(m,len(sub(p,addv(A,d.map(x=>x*t))))-(n==="hand"?1.5:0)); }); return m; }
  // ---- arms have weight: where a pose finds another way round for an elbow (a chest in the way, a hand that turns over), the arm
  // swings there with the turning force shoulder and elbow have (rad/s²) and stops on arrival; within that it goes unchanged.
  // A hand on the floor is held there ----
  const ARMA={clavicle:60,upperarm:180,lowerarm:260,hand:340}; let ARMS=null;
  function swing(S,time){ const p=idl.pose,dt=ARMS&&ARMS.key===J0?time-ARMS.t:-1,go=dt>1e-6&&dt<.2,v=p&&p.act&&p.act(Math.min(p.e,p.end)); if(!go&&dt!==0) ARMS={key:J0,j:{}}; ARMS.t=time;
    ["l","r"].forEach(q=>{ const held=v?Math.max(0,Math.min(1,v[AAT["h"+q][0]+12])):0; for(const n in ARMA){ const k=data.bi[n+"_"+q],Rp=S.R[data.par[k]],g=qmul(qcon(Rp),S.R[k]),a=ARMS.j[k]||={o:g,g,v:[0,0,0]},A=ARMA[n]*(p&&p.fight?1+3*p.b:p&&BREAKING.includes(p.name)?2.5:1)*Math.pow(101,ss((held-.5)*2));
        if(go){ const vt=rvec(qmul(g,qcon(a.g))).map(x=>x/dt),e=rvec(qmul(g,qcon(a.o))).map((x,c)=>x-vt[c]*dt),d=Math.hypot(...e),c=d>1e-6?Math.min(Math.sqrt(A*d),d/(3*dt))/d:0,dv=vt.map((x,i)=>x+e[i]*c-a.v[i]),m=Math.max(1,Math.hypot(...dv)/(A*dt)); a.v=a.v.map((x,i)=>x+dv[i]/m); a.o=qnorm(qmul(vrot(a.v.map(x=>x*dt)),a.o)); a.g=g; }
        const off=qmul(qmul(Rp,a.o),qcon(S.R[k])); if(Math.hypot(off[0],off[1],off[2])>1e-5) turn(S,k,off,S.X[k]); } }); return S; }
  function poseAt(time){ return swing(poseClear(time),time); }
  function poseClear(time){ if(idl&&idl.pose&&idl.pose.act&&ROOM.key===J0) return poseNow(time); if(ROOM.key!==J0){ const keep=[idl,hitL]; ROOM={key:J0,L:0,R:0}; idleReset(); hitL=null; AWAY.L=AWAY.R=0; const S=poseNow(time); ["L","R"].forEach(sd=>{ ROOM[sd]=handRoom(S,sd); }); [idl,hitL]=keep; if(!idl) idleReset(); }
    AWAY.L=AWAY.R=0; let S=poseNow(time); for(let it=0;it<3;it++){ let more=false; ["L","R"].forEach(sd=>{ const k=idl.pose?1-idl.pose.b:1,q=sd.toLowerCase(),out=ROOM[sd]-handRoom(S,sd)+(idl.pose&&idl.pose.fight?2.5*ss(idl.pose.e*4)*ss((idl.pose.end-idl.pose.e)*4):0); if(out>.15&&k>.35){ AWAY[sd]=Math.min(.4,AWAY[sd]+1.15*out/len(sub(S.X[data.bi["middle_02_"+q]],S.X[data.bi["upperarm_"+q]]))); more=true; } }); if(!more) break; S=poseNow(time); }
    return S; }
  // a movement of the whole body comes in from standing (or from wherever a tap caught it, with a small hop when the feet
  // have to get there) and goes back to standing
  function actNow(time){ const p=idl.pose,e=p.e,I=idl,a=p.snap?0:ss(e/.22),z=ss((p.end-e)/.26),stands=w=>{ idl=Object.assign({},I,{pose:null,step:-1,w,feet:p.home.map(q=>({p:q.at,yaw:q.yaw}))}); const h=hitL; hitL=null; const S=poseNow(time); hitL=h; idl=I; return S; }; let S=actPose(p);
    if(!p.snap&&a<1) S=mixS(stands(p.w0*(1-a)),S,a);
    if(p.snap&&!(p.snap.t>=1)){ { let far=0,y=0; const T=takeOver(p,S),a=ss(T.t); S={R:T.R,X:T.X}; p.snap.t=T.t; p.home.forEach((q,i)=>{ const k=i?"r":"l",A=p.snap.X[data.bi["foot_"+k]],F=S.X[data.bi["foot_"+k]],O=S.X[data.bi["ball_"+k]]; far=Math.max(far,Math.hypot(A[0]-q.at[0],A[2]-q.at[2])); y=Math.max(y,q.floor-O[1],q.floor+q.hb-F[1]-2); }); y+=Math.sin(Math.PI*a)*Math.min(5,far*.5)*H/170; S.X.forEach(x=>{ x[1]+=y; }); } }
    if(z<1) S=mixS(stands(0),S,z); return S; }
  // the point that carries a standing body: over mid-foot, between the feet by the weight's share wl on the left one
  // (a fighter's weight is over the middle of each foot, and over its ball when the heel is up, whichever way the foot has turned)
  function support(wl){ const F=idl.feet,p=idl.pose,a=(p?p.psi:0)*R3,o=[0,2].map(c=>F[1].p[c]+(F[0].p[c]-F[1].p[c])*wl+3*H/170*(c?Math.cos(a):Math.sin(a))); if(p&&p.fight){ const q=[0,2].map(k=>F.map(f=>f.p[k]+f.fb*(k?Math.cos(f.yaw*R3):Math.sin(f.yaw*R3)))); [0,1].forEach(c=>{ o[c]+=(q[c][1]+(q[c][0]-q[c][1])*wl-o[c])*p.b; }); } return o; }
  // how the centre of mass leads and follows that point over a whole pose or round (lean2), played through once without the body
  function leanPose(p){ const I=idl,w0=I.w; idl=Object.assign({},I,{feet:I.feet.map(f=>Object.assign({},f))}); const q=idl.pose=Object.assign({},p),fn=lean2(p.end,e=>{ q.e=e; if(q.fight) fightNow(q); else posing(0); return support(Math.max(0,Math.min(1,(1+idl.w)/2))); }); idl=I; I.w=w0; return fn; }
  // what each movement tenses, while it lasts
  const ACTFLEX={squatJump:{quads:1,calf:.6},calfHops:{calf:1},pushups:{chest:.9,arms:.6,delt:.5},press:{delt:1,arms:.6},raises:{delt:1},fly:{delt:.8,lats:.5},pulldown:{lats:1,arms:.6},curls:{arms:1,forearm:.7},extension:{arms:1},wrists:{forearm:1},sideLunge:{quads:.8},airplane:{quads:.4},footwork:{arms:.6,delt:.6},headspin:{delt:.6}};
  const actFlex=p=>{ const k=.85*ss(p.e/.5)*ss((p.end-p.e)/.5),o={},m=ACTFLEX[p.name]||{}; Object.keys(m).forEach(g=>{ o[g]=m[g]*k; }); return o; };
  function poseNow(time){ if(idl.pose&&idl.pose.act){ let S=actNow(time); flexW=actFlex(idl.pose); if(hitL) recoil(S,time); return S; } const S=stand(); flexW=flexNow();
    if(idl.pose&&idl.pose.b>0) (idl.pose.fight?fightArms(S,idl.pose):poseArms(S,idl.pose.P,idl.pose.b));
    const lw=hitL?recoil(S,time):0;
    // balance: the body above the feet moves so its centre of mass is over mid-foot (3 cm in front of the ankle), between
    // the feet by how the weight is shared, over the loaded foot when it is all on one leg; then the legs reach the feet
    const F=idl.feet,c=com(S),wl0=Math.max(0,Math.min(1,(1+idl.w)/2)),hs=hitL&&!(idl.pose&&idl.pose.fight)?hitL:null,wl=hs&&hs.kind==="leg"?wl0+((hs.side==="l"?.06:.94)-wl0)*lw*.92:wl0; let [tx,tz]=support(wl); if(idl.pose){ const d=(idl.pose.lean||=leanPose(idl.pose))(idl.pose.e); tx+=d[0]; tz+=d[1]; }
    if(hs&&hs.sway){ tx+=hs.d[0]*hs.sway*H/170; tz+=hs.d[2]*hs.sway*H/170; }
    S.X.forEach(x=>{ x[0]+=tx-c[0]; x[2]+=tz-c[2]; }); Object.values(lastTargets).forEach(x=>{ x[0]+=tx-c[0]; x[2]+=tz-c[2]; });
    const S0=idl.pose&&idl.pose.fight&&F.some(f=>f.air)?{X:S.X.map(x=>x.slice()),R:S.R.slice()}:null,up=hs&&hs.lift?4.5*H/170*hs.lift*(1-ss(((hs.side==="l"?wl:1-wl)-.12)/.3)):0,feet=()=>F.map((f,i)=>{ const o=Object.assign({p:up&&i===(hs.side==="l"?0:1)?[f.p[0],f.p[1]+up,f.p[2]]:f.p,r:qaa([0,1,0],f.yaw)},f.heel?{tk:0,hd:[Math.sin(f.yaw*R3),0,Math.cos(f.yaw*R3)]}:{}); if(!(idl.pose&&idl.pose.fight)) return o; o.pole=f.pole; const A=f.air,flat=o.flat=idl.pose.b; if(!A&&!(f.lift>.01)) return o;
      // a foot in the air: it leaves the floor as it stood on its ball, and in a kick it goes with its hip, no further than the leg reaches
      const d0=[Math.sin(f.yaw*R3)*Math.cos(f.pt),-Math.sin(f.pt),Math.cos(f.yaw*R3)*Math.cos(f.pt)]; if(!A) return {p:f.p,r:footAim(d0),hd:d0,flat,pole:f.pole,fly:{a:Math.min(.5,f.lift/8),toe:f.pt}};
      const q=i?"r":"l",h=S.X[data.bi["thigh_"+q]],lg=1.02*(len(sub(jp(J0,data.bi["calf_"+q]),jp(J0,data.bi["thigh_"+q])))+len(sub(jp(J0,data.bi["foot_"+q]),jp(J0,data.bi["calf_"+q])))),m=len(A.o),t=addv(h,A.o.map(x=>x*Math.min(1,lg/m))),mix=(x,y)=>x.map((v,c)=>v+(y[c]-v)*A.a),d=nrm(mix(d0,nrm(A.t)));
      return {p:f.p.map((v,c)=>v+(t[c]-v)*(c===1?A.a:A.a*A.a)),r:footAim(d),hd:d,flat,pole:nrm(mix(nrm(f.pole),nrm(A.k))),fly:{a:Math.max(A.a,Math.min(.5,f.lift/8)),toe:f.pt}}; }); legs(S,feet());
    // (a leg in the air weighs as much as it does: the body leans away from it until the whole is over the foot that stands)
    if(S0) for(let it=0;it<2;it++){ const k=Math.max(...F.map(f=>f.air?f.air.a:0)),c1=com(S),dx=(tx-c1[0])*k,dz=(tz-c1[2])*k; S0.X.forEach(x=>{ x[0]+=dx; x[2]+=dz; }); S.X.forEach((x,j)=>{ S.X[j]=S0.X[j].slice(); }); S.R.forEach((x,j)=>{ S.R[j]=S0.R[j]; }); Object.values(lastTargets).forEach(x=>{ x[0]+=dx; x[2]+=dz; }); legs(S,feet()); }
    return S; }
  // centre of mass from Winter's segment masses (shares of body mass) at their centres along each segment
  const SEGM=[["pelvis","neck_01",.497,.5],["upperarm_l","lowerarm_l",.028,.436],["upperarm_r","lowerarm_r",.028,.436],["lowerarm_l","hand_l",.016,.43],["lowerarm_r","hand_r",.016,.43],
    ["thigh_l","calf_l",.1,.433],["thigh_r","calf_r",.1,.433],["calf_l","foot_l",.0465,.433],["calf_r","foot_r",.0465,.433]];
  function com(S){ const b=data.bi,X=S.X; let m=0; const c=[0,0,0],put=(p,w)=>{ m+=w; c[0]+=p[0]*w; c[1]+=p[1]*w; c[2]+=p[2]*w; };
    SEGM.forEach(([a,e,w,f])=>{ const A=X[b[a]],E=X[b[e]]; put([A[0]+(E[0]-A[0])*f,A[1]+(E[1]-A[1])*f,A[2]+(E[2]-A[2])*f],w); });
    put(X[b.Head],.081); ["L","R"].forEach(sd=>{ put(X[b["hand_"+sd.toLowerCase()]],.006); put(X[b["foot_"+sd.toLowerCase()]],.0145); }); return c.map(x=>x/m); }
  // skin: every drawn vertex follows its four strongest bones, blended as dual quaternions (rotation and translation
  // blended together, which keeps a joint's volume where a plain blend of matrices collapses it, as at a raised
  // skin: every vertex follows its four strongest bones, blended as dual quaternions (rotation and translation blended
  // together, which keeps a joint's volume where a plain blend of matrices collapses it, as at a raised shoulder)
  // ---- flexing: each muscle group's bulge when it is tensed, precomputed on the shaped body at rest, then mixed in
  // while a pose (or the arm flex) holds. Peaks from ANSUR II's flexed against relaxed girths where it has them (the
  // biceps about 9% fuller at its peak, the forearm about 5%); the others smaller (deltoids, chest forward, lats out to
  // the sides, quads, calves). Each pose tenses its own mix. ----
  let FLEX=null, flexW=null;
  const FLEXMIX={frontDoubleBiceps:{arms:1,forearm:.7,delt:.8,chest:.5,lats:.6,quads:.5,calf:.4},frontLatSpread:{lats:1,chest:.6,delt:.6,arms:.4,quads:.5,calf:.4},
    sideChest:{chest:1,arms:.8,delt:.7,quads:.6,calf:.6},sideTriceps:{arms:.9,delt:.8,chest:.5,forearm:.5,quads:.6,calf:.6},backDoubleBiceps:{arms:1,forearm:.7,delt:.8,lats:.8,quads:.3,calf:.7},backLatSpread:{lats:1,delt:.6,arms:.4,calf:.7},absAndThighs:{quads:1,calf:.5,arms:.3,chest:.3},mostMuscular:{chest:1,delt:1,arms:.9,forearm:.8,lats:.5,quads:.5}};
  function flexOffsets(){ const n=mdl.n,bi=data.bi,nm=k=>data.names[k],O={arms:new Float32Array(3*n),forearm:new Float32Array(3*n),delt:new Float32Array(3*n),chest:new Float32Array(3*n),lats:new Float32Array(3*n),quads:new Float32Array(3*n),calf:new Float32Array(3*n)};
    const bell=(u,c,w)=>Math.exp(-((u-c)/w)*((u-c)/w)),axis=(a,b,p)=>{ const A=jp(J0,a),B=jp(J0,b),d=sub(B,A),L=len(d),u=((p[0]-A[0])*d[0]+(p[1]-A[1])*d[1]+(p[2]-A[2])*d[2])/(L*L),c=[A[0]+d[0]*u,A[1]+d[1]*u,A[2]+d[2]*u]; return {u,r:sub(p,c)}; };
    const zs=J0[3*bi.spine_03+2],ys=J0[3*bi.spine_03+1],y2=J0[3*bi.spine_02+1],sx=Math.abs(J0[3*bi.upperarm_l]);
    for(let v=0;v<n;v++){ if(mdl.part[v]) continue; const b=nm(mdl.wi[4*v]),p=[Q[3*v],Q[3*v+1],Q[3*v+2]],put=(g,o)=>{ O[g][3*v]=o[0]; O[g][3*v+1]=o[1]; O[g][3*v+2]=o[2]; },sd=p[0]>=0?"l":"r";
      if(/^upperarm_/.test(b)){ const a=axis(bi["upperarm_"+sd],bi["lowerarm_"+sd],p),fr=1+.5*Math.max(0,a.r[2]/(len(a.r)||1)); put("arms",a.r.map(x=>x*.075*bell(a.u,.55,.22)*fr)); if(a.u<.4) put("delt",a.r.map(x=>x*.06*bell(a.u,.12,.2))); }
      else if(/^lowerarm_/.test(b)){ const a=axis(bi["lowerarm_"+sd],bi["hand_"+sd],p); put("forearm",a.r.map(x=>x*.05*bell(a.u,.3,.22))); }
      else if(/^clavicle_/.test(b)&&Math.abs(p[0])>sx-5){ const S=jp(J0,bi["upperarm_"+sd]); put("delt",sub(p,S).map(x=>x*.06)); }
      else if(/^spine_0[23]$/.test(b)||/^clavicle_/.test(b)){ const yb=bell(p[1],ys-.04*H,.06*H);
        if(p[2]>zs+2&&Math.abs(p[0])<sx) put("chest",[0,0,(p[2]-zs)*.04*yb]);
        if(Math.abs(p[0])>.045*H&&p[2]<zs+3) put("lats",[p[0]*.06*bell(p[1],(ys+y2)/2,.07*H)*Math.min(1,(Math.abs(p[0])-.045*H)/(.03*H)),0,0]); }
      else if(/^thigh_/.test(b)){ const a=axis(bi["thigh_"+sd],bi["calf_"+sd],p); if(a.r[2]>-1) put("quads",a.r.map(x=>x*.05*bell(a.u,.45,.3)*Math.min(1,(a.r[2]+1)/4))); }
      else if(/^calf_/.test(b)){ const a=axis(bi["calf_"+sd],bi["foot_"+sd],p); if(a.r[2]<1) put("calf",a.r.map(x=>x*.05*bell(a.u,.3,.2)*Math.min(1,(1-a.r[2])/4))); } }
    return O; }
  // how tensed each group is now: the pose being held, by how far into it
  function flexNow(){ const w={},p=idl&&idl.pose; if(p&&p.b>0){ const m=FLEXMIX[p.name]||{}; Object.keys(m).forEach(g=>{ w[g]=(w[g]||0)+m[g]*p.b; }); }
    return w; }
  function skin(S,raw){ const nb=data.nb,DQ=new Float32Array(nb*8),fx=FLEX&&flexW?Object.keys(flexW).filter(g=>flexW[g]>.001&&FLEX[g]):[];
    for(let k=0;k<nb;k++){ const q=S.R[k],j=jp(J0,k),r=qrot(q,j),t=[S.X[k][0]-r[0],S.X[k][1]-r[1],S.X[k][2]-r[2]],d=qmul([t[0],t[1],t[2],0],q);
      DQ.set([q[0],q[1],q[2],q[3],d[0]/2,d[1]/2,d[2]/2,d[3]/2],k*8); }
    const wi=mdl.wi,ww=mdl.ww,SHM=shoulderMix(),MU=mush(),FD=raw?null:folds();
    for(let v=0;v<mdl.n;v++){ let rx=0,ry=0,rz=0,rw=0,dx=0,dy=0,dz=0,dw=0,f0=-1;
      for(let i=0;i<4;i++){ const w=ww[4*v+i]; if(!w) continue; const o=wi[4*v+i]*8; let f=w/255;
        if(f0<0) f0=o; else if(DQ[o]*DQ[f0]+DQ[o+1]*DQ[f0+1]+DQ[o+2]*DQ[f0+2]+DQ[o+3]*DQ[f0+3]<0) f=-f;   // the shorter way round
        rx+=f*DQ[o];ry+=f*DQ[o+1];rz+=f*DQ[o+2];rw+=f*DQ[o+3];dx+=f*DQ[o+4];dy+=f*DQ[o+5];dz+=f*DQ[o+6];dw+=f*DQ[o+7]; }
      const l=Math.hypot(rx,ry,rz,rw)||1; rx/=l;ry/=l;rz/=l;rw/=l;dx/=l;dy/=l;dz/=l;dw/=l;
      let qx=Q[3*v],qy=Q[3*v+1],qz=Q[3*v+2]; const mi=MU.at[v]; if(mi){ let x=0,y=0,z=0; for(const g of fx){ const o=FLEX[g],k=flexW[g]; x+=o[3*v]*k; y+=o[3*v+1]*k; z+=o[3*v+2]*k; } MU.f.set(fx.length?qrot([rx,ry,rz,rw],[x,y,z]):[0,0,0],3*(mi-1)); } else for(const g of fx){ const o=FLEX[g],k=flexW[g]; qx+=o[3*v]*k; qy+=o[3*v+1]*k; qz+=o[3*v+2]*k; }
      const tx=2*(rw*dx-dw*rx+ry*dz-rz*dy),ty=2*(rw*dy-dw*ry+rz*dx-rx*dz),tz=2*(rw*dz-dw*rz+rx*dy-ry*dx),r=qrot([rx,ry,rz,rw],[qx,qy,qz]);
      P[3*v]=r[0]+tx; P[3*v+1]=r[1]+ty; P[3*v+2]=r[2]+tz;
      const fi=FD?FD.at[v]:0; if(fi){ const o=4*(fi-1); FD.r[o]=rx; FD.r[o+1]=ry; FD.r[o+2]=rz; FD.r[o+3]=rw; } else if(raw){ const o=4*v; raw[o]=rx; raw[o+1]=ry; raw[o+2]=rz; raw[o+3]=rw; }
      if(mi){ const o=4*(mi-1); MU.q[o]=rx; MU.q[o+1]=ry; MU.q[o+2]=rz; MU.q[o+3]=rw; }
      // round the shoulder joint dual quaternions bulge as the arm comes down (a shoulder pad) where a plain blend of the
      // bones' own places sinks in: the skin there goes 60% of the way from the one to the other
      const m=SHM[v]; if(m>.02){ let ax=0,ay=0,az=0,sw=0; for(let i=0;i<4;i++){ const w=ww[4*v+i]; if(!w) continue; const k=wi[4*v+i],j=jp(J0,k),u=qrot(S.R[k],[qx-j[0],qy-j[1],qz-j[2]]),X=S.X[k]; ax+=w*(u[0]+X[0]); ay+=w*(u[1]+X[1]); az+=w*(u[2]+X[2]); sw+=w; }
        const c=.6*m; P[3*v]+=(ax/sw-P[3*v])*c; P[3*v+1]+=(ay/sw-P[3*v+1])*c; P[3*v+2]+=(az/sw-P[3*v+2])*c; } }
    // the shoulders: the bent skin is evened out and the resting body's own relief put back on it, turned with the skin
    // (a "delta mush"), so the deltoid stays a cap on the shoulder with the arm down, out or overhead: by the bones alone
    // it hung as a ball beside a hollow, and overhead it left a flat shelf
    if(MU.v.length){ even(P,MU,MU.b); const {v:vs,w,d,q,b,f}=MU,up=qrot(S.R[data.bi.spine_03],[0,1,0]),
      hi=["l","r"].map(s=>1-(1-MUSH.hi)*ss((dot(nrm(sub(S.X[data.bi["lowerarm_"+s]],S.X[data.bi["upperarm_"+s]])),up)-MUSH.c0)/(.9-MUSH.c0)));   // the arm raised past level: less of the relief, which would fold over itself there
      for(let i=0;i<vs.length;i++){ const v=3*vs[i],h=hi[Q[v]>=0?0:1]*MUSH.dk,m=MU.m,g=Math.max(0,(hi[Q[v]>=0?0:1]-MUSH.hi)/(1-MUSH.hi)),r=qrot([q[4*i],q[4*i+1],q[4*i+2],q[4*i+3]],[d[3*i]*h+m[3*i]*g,d[3*i+1]*h+m[3*i+1]*g,d[3*i+2]*h+m[3*i+2]*g]),k=w[i]; for(let c=0;c<3;c++) P[v+c]+=(b[v+c]+r[c]-P[v+c])*k+f[3*i+c]; } }
    if(!raw){ foldAdd(S); if(hitL&&!figSrc) dent(S); } }
  // the folds of the armpit with the arm down: the chest muscle in front and the back's behind run over onto the upper
  // arm, down to the armpit's height (75.7% of the height in men, 76.3% in women: ANSUR II's axilla height); the bones alone
  // left a notch there that reached up to the shoulder. Worked out once per body with the arm hanging: the line where arm
  // and trunk meet goes down to that height with the skin round it, and above it the skin is spread out and laid on the
  // bridge between the chest and the arm (the hull of their section at each height, drawn in a little). What that moves
  // each point is kept in the point's own frame, for skin() to add by how far the arm is down
  const FOLD={y:[.757,.763],back:.012,dip:[.6,1],deep:5,run:6,it:20};
  let FD0=null;
  function folds(){ if(FD0&&FD0.Q===Q) return FD0; const n=mdl.n,bi=data.bi,nb=data.nb,t=mdl.tri,{off,li}=NB,o={Q,at:new Int32Array(n),v:[],d:[],r:null}; FD0=o;
    const S=fk(new Array(nb).fill(null).map(()=>[0,0,0,1]),[0,0,0]),rq=new Float32Array(4*n),nm=v=>data.names[mdl.wi[4*v]],P0=P,k=H/175,yf0=FOLD.y[look.sex==="f"?1:0]*H;
    ["l","r"].forEach(s=>{ const sx=s==="l"?1:-1; [["upperarm_",[sx*ARMX,-.985,.04]],["lowerarm_",[sx*ARMF,-.95,.22]]].forEach(([b,g])=>{ const q=bi[b+s]; turn(S,q,qbetween(limb(S,b+s),g),S.X[q]); }); });
    P=new Float32Array(3*n); const fw=flexW; flexW=null; skin(S,rq); flexW=fw; const B=P; P=P0; const A=Float32Array.from(B),W=new Float32Array(n),arm=v=>/^(upperarm|lowerarm)_/.test(nm(v));
    ["l","r"].forEach(s=>{ const sx=s==="l"?1:-1,j=S.X[bi["upperarm_"+s]],xa=j[0]*sx-9*k,xb=j[0]*sx+3*k,seam=[],vs=[],zf=z=>yf0+FOLD.back*H*ss((j[2]-z)/(3*k));   // the back's fold a little higher
      for(let f=0;f<t.length;f+=3){ const V=[t[f],t[f+1],t[f+2]]; if(mdl.part[V[0]]||V.some(v=>B[3*v]*sx<0)) continue; const m=V.filter(arm).length; if(m&&m<3) V.forEach(v=>{ if(B[3*v+1]<j[1]-1.5*k&&seam.indexOf(v)<0) seam.push(v); }); }
      if(!seam.length) return;
      for(let v=0;v<n;v++){ if(mdl.part[v]||off[v+1]===off[v]) continue; const x=B[3*v]*sx,y=B[3*v+1]; if(x<xa||x>xb+3*k||y>j[1]+1*k||y<yf0-10*k) continue; let d=1e9,q0=0; for(const q of seam){ const e=Math.hypot(B[3*v]-B[3*q],B[3*v+1]-B[3*q+1],B[3*v+2]-B[3*q+2]); if(e<d){ d=e; q0=q; } }
        const top=ss((j[1]+1*k-y)/(4.5*k)),e=ss((7*k-d)/(4.5*k))*top,fall=top*Math.max(0,B[3*q0+1]-zf(B[3*q0+2]))*ss((9*k-d)/(9*k))*ss((j[0]*sx+4*k-x)/(5*k)); A[3*v+1]-=fall; W[v]=e; if(e>.01||fall>.01) vs.push(v); }
      const near=[]; for(let f=0;f<t.length;f+=3){ if(mdl.part[t[f]]) continue; let a=1e9,b=-1e9,c=1e9,d=-1e9; for(let i=0;i<3;i++){ const p=3*t[f+i],x=B[p]*sx,y=B[p+1]; a=Math.min(a,x); b=Math.max(b,x); c=Math.min(c,y); d=Math.max(d,y); } if(b>xa-3*k&&a<xb+5*k&&d>yf0-3*k&&c<j[1]+3*k) near.push(f); }
      const rows=[1,-1].map(sg=>{ const o=[]; for(let y=yf0-2*k;y<j[1]+2*k;y+=k){ const pt=[]; for(const f of near){ const e=[]; for(let c=0;c<3;c++){ const p=3*t[f+c],q=3*t[f+(c+1)%3]; if((B[p+1]<y)===(B[q+1]<y)) continue; const u=(y-B[p+1])/(B[q+1]-B[p+1]); e.push([(B[p]+(B[q]-B[p])*u)*sx,(B[p+2]+(B[q+2]-B[p+2])*u)*sg]); } if(e.length===2&&Math.max(e[0][0],e[1][0])>xa-3*k&&Math.min(e[0][0],e[1][0])<xb+5*k) pt.push(e[0],e[1]); }
        const h=[],sg0=[]; for(let i=0;i+1<pt.length;i+=2) sg0.push(pt[i][0]<pt[i+1][0]?[pt[i],pt[i+1]]:[pt[i+1],pt[i]]); pt.sort((a,b)=>a[0]-b[0]); for(const p of pt){ while(h.length>1&&(h[h.length-1][0]-h[h.length-2][0])*(p[1]-h[h.length-2][1])-(h[h.length-1][1]-h[h.length-2][1])*(p[0]-h[h.length-2][0])>=0) h.pop(); h.push(p); } h.sg=sg0; o.push(h); } return o; });
      const env=(h,x)=>{ let m=-1e9; for(const [p,q] of h.sg) if(x>=p[0]&&x<=q[0]) m=Math.max(m,p[1]+(q[1]-p[1])*(x-p[0])/Math.max(1e-6,q[0]-p[0])); return m; },smax=(p,q)=>{ const h=Math.max(0,1-Math.abs(p-q)/(1.2*k)); return Math.max(p,q)+h*h*.3*k; };
      const zAt=(h,x,dip)=>smax(env(h,x),chord(h,x,dip)),chord=(h,x,dip)=>{ for(let i=1;i<h.length;i++) if(x<=h[i][0]){ const g=h[i][0]-h[i-1][0],u=Math.max(0,(x-h[i-1][0])/Math.max(.01,g)); return h[i-1][1]+(h[i][1]-h[i-1][1])*u-dip*k*4*u*(1-u)*Math.max(0,Math.min(1,(g/k-2.5)/3)); } return h.length?h[h.length-1][1]:0; };
      const ZT=(x,y,sg)=>{ const R=rows[sg>0?0:1],f=Math.max(0,Math.min(R.length-1.001,(y-yf0)/k+2)),i=Math.floor(f),u=f-i,d=FOLD.dip[sg>0?0:1]+FOLD.deep*(1-ss((y-(sg>0?yf0:yf0+FOLD.back*H))/(FOLD.run*k))); return (zAt(R[i],x,d)*(1-u)+zAt(R[i+1],x,d)*u)*sg; };
      // which side of the arm a point of the notch belongs to; the points between, deep in the armpit, only go down
      const side=vs.map(v=>{ const z=(B[3*v+2]-j[2])/k; return z>-1?1:z<-3?-1:0; }),T=new Float32Array(3*vs.length),up=v=>ss((A[3*v+1]-zf(B[3*v+2])+.5*k)/(2.5*k));
      const even1=f=>{ vs.forEach((v,i)=>{ let x=0,y=0,z=0; const m=off[v+1]-off[v]; for(let q=off[v];q<off[v+1];q++){ const u=3*li[q]; x+=A[u];y+=A[u+1];z+=A[u+2]; } T[3*i]=x/m;T[3*i+1]=y/m;T[3*i+2]=z/m; }); vs.forEach((v,i)=>{ const e=W[v]*f*up(v); for(let c=0;c<3;c++) A[3*v+c]+=(T[3*i+c]-A[3*v+c])*e; }); };
      for(let it=0;it<FOLD.it;it++){ even1(.6); vs.forEach((v,i)=>{ if(!side[i]) return; A[3*v+2]+=(ZT(A[3*v]*sx,A[3*v+1],side[i])-A[3*v+2])*up(v); }); }
      even1(.5); even1(.5);
      vs.forEach(v=>{ const w=ss(W[v]*1.6); A[3*v]=B[3*v]+(A[3*v]-B[3*v])*w; A[3*v+2]=B[3*v+2]+(A[3*v+2]-B[3*v+2])*w; });
      touch(A,sx,j,yf0,k,arm); evenPit(A,sx,j,yf0,k); unfold(A,sx,j,yf0,k); touch(A,sx,j,yf0,k,arm); unfold(A,sx,j,yf0,k); });
    for(let v=0;v<n;v++){ const d=[A[3*v]-B[3*v],A[3*v+1]-B[3*v+1],A[3*v+2]-B[3*v+2]]; if(len(d)<.02) continue; o.v.push(v); o.at[v]=o.v.length; o.d.push(...qrot(qcon([rq[4*v],rq[4*v+1],rq[4*v+2],rq[4*v+3]]),d)); }
    o.r=new Float32Array(4*o.v.length); return o; }
  // below the armpit the hanging arm lies against the ribs: where the two would run into each other, each gives way half
  // of it, so they meet in one flat face. Both sides are read on a grid of heights and depths, arm's inside and trunk's outside
  function touch(A,sx,j,yf0,k,arm){ const t=mdl.tri,st=.8*k,NY=22,NZ=30,y0=yf0+1.5*k-NY*st,z0=j[2]-12*k,To=new Float32Array(NY*NZ).fill(-1e9),Ai=new Float32Array(NY*NZ).fill(1e9),G=new Float32Array(NY*NZ).fill(1e9);
    for(let f=0;f<t.length;f+=3){ const V=[t[f],t[f+1],t[f+2]]; if(mdl.part[V[0]]||V.some(v=>A[3*v]*sx<j[0]*sx-12*k)) continue; const m=V.filter(arm).length>1,ys=V.map(v=>A[3*v+1]),a=Math.max(0,Math.ceil((Math.min(...ys)-y0)/st)),b=Math.min(NY-1,Math.floor((Math.max(...ys)-y0)/st));
      for(let i=a;i<=b;i++){ const y=y0+i*st,e=[]; for(let c=0;c<3;c++){ const p=3*V[c],q=3*V[(c+1)%3]; if((A[p+1]<y)===(A[q+1]<y)) continue; const u=(y-A[p+1])/(A[q+1]-A[p+1]); e.push([(A[p]+(A[q]-A[p])*u)*sx,A[p+2]+(A[q+2]-A[p+2])*u]); } if(e.length<2) continue;
        const [p,q]=e[0][1]<e[1][1]?e:[e[1],e[0]]; for(let n=Math.max(0,Math.ceil((p[1]-z0)/st));n<NZ&&z0+n*st<=q[1];n++){ const x=p[0]+(q[0]-p[0])*(z0+n*st-p[1])/Math.max(1e-6,q[1]-p[1]),o=i*NZ+n; if(m) Ai[o]=Math.min(Ai[o],x); else To[o]=Math.max(To[o],x); } } }
    for(let o=0;o<G.length;o++) if(To[o]>-1e8&&Ai[o]<1e8&&To[o]>Ai[o]) G[o]=(To[o]+Ai[o])/2;
    // the meeting face, evened, and read a little past its edges
    let F=G; for(let r=0;r<3;r++){ const N=new Float32Array(F); for(let i=0;i<NY;i++) for(let n=0;n<NZ;n++){ let a=0,c=0; for(let d=-1;d<2;d++) for(let e=-1;e<2;e++){ const q=i+d,w=n+e; if(q<0||w<0||q>=NY||w>=NZ) continue; const g=F[q*NZ+w]; if(g<1e8){ a+=g; c++; } } if(c&&(F[i*NZ+n]<1e8||r<2)) N[i*NZ+n]=a/c; } F=N; }
    for(let v=0;v<mdl.n;v++){ if(mdl.part[v]) continue; const x=A[3*v]*sx; if(x<j[0]*sx-12*k||x>j[0]*sx+4*k) continue; const i=(A[3*v+1]-y0)/st,n=(A[3*v+2]-z0)/st; if(i<0||n<0||i>NY-1||n>NZ-1) continue; const g=F[Math.round(i)*NZ+Math.round(n)]; if(g>1e8) continue; const e=ss((NY-1-i)/2);
      if(arm(v)){ if(x<g+.1) A[3*v]=sx*(x+(g+.1-x)*e); } else if(x>g-.1) A[3*v]=sx*(x+(g-.1-x)*e); } }
  // the skin round the armpit and the deltoid's lower end evened out, its volume kept (each round of evening is followed by
  // one that swells it back), strongest at the end of the fold, where a pit showed as a dark dot
  function evenPit(A,sx,j,yf0,k){ const {off,li}=NB,vs=[],w=[],pit=[j[0]*sx-3*k,yf0,j[2]+3*k]; for(let v=0;v<mdl.n;v++){ if(mdl.part[v]||off[v+1]===off[v]) continue; const x=A[3*v]*sx,y=A[3*v+1],z=A[3*v+2],e=ss((13*k-Math.hypot(x-j[0]*sx-1*k,y-yf0-1*k,z-j[2]))/(6*k)),f=ss((5*k-Math.hypot(x-pit[0],y-pit[1],z-pit[2]))/(3*k)); if(e>.01||f>.01){ vs.push(v); w.push([e,f]); } }
    const far=()=>vs.reduce((m,v)=>A[3*v+1]>yf0?Math.max(m,A[3*v]*sx):m,0),x0=far(),T=new Float32Array(3*vs.length),go=f=>{ vs.forEach((v,i)=>{ let x=0,y=0,z=0; const m=off[v+1]-off[v]; for(let q=off[v];q<off[v+1];q++){ const u=3*li[q]; x+=A[u];y+=A[u+1];z+=A[u+2]; } T[3*i]=x/m;T[3*i+1]=y/m;T[3*i+2]=z/m; }); vs.forEach((v,i)=>{ const e=f(w[i]); for(let c=0;c<3;c++) A[3*v+c]+=(T[3*i+c]-A[3*v+c])*e; }); };
    for(let it=0;it<8;it++){ go(q=>.5*q[0]); go(q=>-.52*q[0]); } for(let it=0;it<4;it++) go(q=>.5*q[1]);
    const out=Math.max(0,x0-far())+(look.sex==="f"?.5*k:0); vs.forEach((v,i)=>{ A[3*v]+=sx*out*ss((A[3*v]*sx-j[0]*sx)/(5*k))*w[i][0]; }); }   // the shoulder keeps its breadth (a woman's arms hang closer in: .5 cm more)
  // where the skin still folds over on itself (a triangle turned away from its points' own direction, a bright splinter in
  // the crease on a fuller body) those points and their neighbours are evened until it lies open
  function unfold(A,sx,j,yf0,k){ const {off,li}=NB,vs=[]; for(let v=0;v<mdl.n;v++) if(!mdl.part[v]&&off[v+1]!==off[v]&&Math.hypot(A[3*v]*sx-j[0]*sx+2*k,A[3*v+1]-yf0-1*k,A[3*v+2]-j[2]-2*k)<17*k) vs.push(v);
    const T=new Float32Array(3*vs.length),at=new Map(vs.map((v,i)=>[v,i])),near=[],t=mdl.tri; for(let f=0;f<t.length;f+=3) if(at.has(t[f])&&at.has(t[f+1])&&at.has(t[f+2])) near.push(f);
    const rep=new Int32Array(mdl.n).map((_,v)=>v); WELD.forEach(g=>g.forEach(v=>{ rep[v]=g[0]; }));
    for(let it=0;it<90;it++){ const N=new Map(),fn=near.map(f=>{ const a=3*t[f],b=3*t[f+1],c=3*t[f+2],n=cross([A[b]-A[a],A[b+1]-A[a+1],A[b+2]-A[a+2]],[A[c]-A[a],A[c+1]-A[a+1],A[c+2]-A[a+2]]),l=len(n)||1; for(let i=0;i<3;i++){ const r=rep[t[f+i]],q=N.get(r)||[0,0,0]; q[0]+=n[0]/l;q[1]+=n[1]/l;q[2]+=n[2]/l; N.set(r,q); } return n.map(x=>x/l); });
      const bad=new Set(); near.forEach((f,i)=>{ for(let c=0;c<3;c++){ const q=N.get(rep[t[f+c]]); if(dot(q,fn[i])<.3*len(q)) for(let d=0;d<3;d++) bad.add(rep[t[f+d]]); } }); if(!bad.size) break;
      const e=vs.map(v=>{ if(bad.has(rep[v])) return .6; for(let q=off[v];q<off[v+1];q++) if(bad.has(rep[li[q]])) return .3; return 0; }); 
      vs.forEach((v,i)=>{ if(!e[i]) return; let x=0,y=0,z=0; const m=off[v+1]-off[v]; for(let q=off[v];q<off[v+1];q++){ const u=3*li[q]; x+=A[u];y+=A[u+1];z+=A[u+2]; } T[3*i]=x/m;T[3*i+1]=y/m;T[3*i+2]=z/m; }); vs.forEach((v,i)=>{ if(e[i]) for(let c=0;c<3;c++) A[3*v+c]+=(T[3*i+c]-A[3*v+c])*e[i]; }); } }
  function foldAdd(S){ const {v:vs,d,r}=FD0; if(!vs.length) return; const Rc=qcon(S.R[data.bi.spine_03]),a=["l","r"].map(s=>{ const u=nrm(qrot(Rc,sub(S.X[data.bi["lowerarm_"+s]],S.X[data.bi["upperarm_"+s]]))); return ss((-u[1]-.35)/.55); });
    for(let i=0;i<vs.length;i++){ const v=3*vs[i],k=a[Q[v]>=0?0:1]; if(k<=0) continue; const e=qrot([r[4*i],r[4*i+1],r[4*i+2],r[4*i+3]],[d[3*i],d[3*i+1],d[3*i+2]]); P[v]+=e[0]*k; P[v+1]+=e[1]*k; P[v+2]+=e[2]*k; } }
  const MUSH={it:12,r0:.055,r1:.14,pit:.1,dk:.9,hi:.4,c0:.1};   // rounds of evening; full and no effect at these distances from the joint, and none this far below it (shares of the height); the share of the relief put back, and what is left of it with the arm straight up (from c0, just above level)
  let MU0=null;
  function even(A,M,B){ B.set(A); const T=M.t,{off,li}=NB; for(let it=0;it<MUSH.it;it++){ for(let i=0;i<M.v.length;i++){ const v=M.v[i],i0=off[v],i1=off[v+1],m=i1-i0; let x=0,y=0,z=0; for(let j=i0;j<i1;j++){ const u=3*li[j]; x+=B[u];y+=B[u+1];z+=B[u+2]; } T[3*i]=x/m;T[3*i+1]=y/m;T[3*i+2]=z/m; }
      for(let i=0;i<M.v.length;i++){ const v=3*M.v[i]; B[v]=T[3*i];B[v+1]=T[3*i+1];B[v+2]=T[3*i+2]; } } }
  // the skin round each shoulder joint, how much of the evening it takes (all near the joint, none by the middle of the upper arm,
  // the breastbone and the ribs; none in the armpit, where it dug a pit under a lowered arm), and its relief at rest
  function mush(){ if(MU0&&MU0.Q===Q) return MU0; const n=mdl.n,v=[],w=[],at=new Int32Array(n),S=["l","r"].map(s=>jp(J0,data.bi["upperarm_"+s])),r0=MUSH.r0*H,r1=MUSH.r1*H;
    for(let i=0;i<n;i++){ if(mdl.part[i]||NB.off[i+1]===NB.off[i]||/^(Head|hand|lowerarm|index|middle|ring|pinky|thumb)/.test(data.names[mdl.wi[4*i]])) continue; const c=S[Q[3*i]>=0?0:1],r=Math.hypot(Q[3*i]-c[0],Q[3*i+1]-c[1],Q[3*i+2]-c[2]),k=ss((r1-r)/(r1-r0))*ss((Q[3*i+1]-c[1])/(MUSH.pit*H)+1); if(k<=0) continue; v.push(i); w.push(k); at[i]=v.length; }
    const M={Q,v,w,at,d:new Float32Array(3*v.length),q:new Float32Array(4*v.length),f:new Float32Array(3*v.length),t:new Float32Array(3*v.length),b:new Float32Array(3*n)}; even(Q,M,M.b); v.forEach((u,i)=>{ for(let c=0;c<3;c++) M.d[3*i+c]=Q[3*u+c]-M.b[3*u+c]; }); 
    // the evening takes a little of the deltoid's bulk with the arm down: it gets it back as one smooth curve over the muscle's outer side
    M.m=new Float32Array(3*v.length); v.forEach((u,i)=>{ const sd=Q[3*u]>=0?"l":"r",A=jp(J0,data.bi["upperarm_"+sd]),e=sub(jp(J0,data.bi["lowerarm_"+sd]),A),L=len(e),a=e.map(x=>x/L),p=[Q[3*u]-A[0],Q[3*u+1]-A[1],Q[3*u+2]-A[2]],t=dot(p,a),r=sub(p,a.map(x=>x*t)),l=len(r)||1,z=(t/L-.25)/.22,k=(look.sex==="f"?1.2:2.2)*H/175*Math.exp(-z*z)*ss((r[1]/l+.6)/1.4); for(let c=0;c<3;c++) M.m[3*i+c]=r[c]/l*k; });
    return MU0=M; }
  // how far each vertex is shared between the upper arm and the trunk side of the shoulder (1: half and half)
  function shoulderMix(){ if(mdl.shm) return mdl.shm; const m=new Float32Array(mdl.n); for(let v=0;v<mdl.n;v++){ let a=0,s=0; for(let i=0;i<4;i++){ const w=mdl.ww[4*v+i],nm=data.names[mdl.wi[4*v+i]]; if(/^upperarm_/.test(nm)) a+=w; else if(/^(clavicle|spine)_/.test(nm)) s+=w; } m[v]=Math.min(1,4*(a/255)*(s/255)); } return mdl.shm=m; }
  // the body is stitched from pieces (head, trunk, legs, feet, the hairline), their edges doubled along the stitches, so
  // each side shaded on its own and a line showed at the waist, the ankles and the scalp. The doubles are found once per
  // body (each edge vertex with its nearest across the stitch, within 4 mm) and share their place and their normal
  let WELD=null,NB=null,CAV=null;
  function seams(Q){ const t=mdl.tri,n=mdl.n,E=new Map(),nb=Array.from({length:n},()=>new Set()); for(let i=0;i<t.length;i+=3) for(let k=0;k<3;k++){ const a=t[i+k],b=t[i+(k+1)%3]; nb[a].add(b); nb[b].add(a); const key=Math.min(a,b)*65536+Math.max(a,b); E.set(key,(E.get(key)||0)+1); }
    const ed=new Set(); E.forEach((c,k)=>{ if(c===1){ ed.add(Math.floor(k/65536)); ed.add(k%65536); } }); const root=new Int32Array(n).map((_,i)=>i),find=v=>{ while(root[v]!==v) v=root[v]; return v; },cell=new Map(),ck=(x,y,z)=>x+","+y+","+z,at=v=>[0,1,2].map(i=>Math.floor(Q[3*v+i]/.5));
    const B=[...ed].filter(v=>mdl.part[v]===0||mdl.part[v]===4); B.forEach(v=>{ const k=ck(...at(v)); if(!cell.has(k)) cell.set(k,[]); cell.get(k).push(v); });
    B.forEach(v=>{ const [x,y,z]=at(v); let bd=.4,bu=-1; for(let i=-1;i<2;i++) for(let j=-1;j<2;j++) for(let k=-1;k<2;k++) (cell.get(ck(x+i,y+j,z+k))||[]).forEach(u=>{ if(u===v||nb[v].has(u)) return; const d=Math.hypot(Q[3*u]-Q[3*v],Q[3*u+1]-Q[3*v+1],Q[3*u+2]-Q[3*v+2]); if(d<.05){ const a=find(u),b=find(v); if(a!==b) root[a]=b; } else if(d<bd){ bd=d; bu=u; } }); if(bu>=0&&bd>=.05&&find(v)===v) root[find(bu)]=v; });
    const G=new Map(); for(let v=0;v<n;v++){ const r=find(v); if(!G.has(r)) G.set(r,[]); G.get(r).push(v); }
    WELD=[...G.values()].filter(g=>g.length>1).map(g=>Uint16Array.from(g)); const off=new Int32Array(n+1),li=[]; for(let v=0;v<n;v++){ off[v]=li.length; const g=G.get(find(v)),S1=new Set(); g.forEach(q=>nb[q].forEach(u=>{ const r=find(u); if(r!==find(v)) S1.add(r); })); li.push(...S1); } off[n]=li.length; NB={off,li:Uint16Array.from(li)}; }
  function weld(){ seams(Q); const n=mdl.n;
    // creases: how far each point of the resting skin lies under (or over) the smoothed skin round it, at the scale of a
    // muscle; a hollow is shaded a little darker and a ridge a little lighter, so the muscles read at any light
    let A0=Float32Array.from(Q),A1=new Float32Array(3*n); const nr=vnorm(Q); for(let it=0;it<10;it++){ avgNb(A0,A1,1); [A0,A1]=[A1,A0]; } let c=new Float32Array(3*n); for(let v=0;v<n;v++){ const d=mdl.part[v]===0?(A0[3*v]-Q[3*v])*nr[3*v]+(A0[3*v+1]-Q[3*v+1])*nr[3*v+1]+(A0[3*v+2]-Q[3*v+2])*nr[3*v+2]:0; c[3*v]=Math.max(-1,Math.min(1,d/1.1)); }
    let c1=new Float32Array(3*n); for(let it=0;it<2;it++){ avgNb(c,c1,.6); [c,c1]=[c1,c]; } CAV=new Float32Array(n).map((_,v)=>c[3*v]); }
  // the chin and the skull evened over the coarse mesh: the chin's push forward left its few points a sharp wedge, and the
  // bald skull had a flat top with corners
  // (part of the fit, before the head is measured: evened afterwards, the body came out 3 mm short and the chin 1.4 cm back)
  // the man's back: the mesh's lats end in two round lobes with a ledge over the loins; the skin from the shoulder blades
  // to the waist is evened out, which leaves the back's muscle as one slope into the waist (the girths are fitted after)
  const BACK={it:16,k:.5};
  function evenBack(Q,J,b){ const fem=b.sex==="f",n=mdl.n,{off,li}=NB,h=b.H,z0=J[3*data.bi.spine_02+2],vs=[],w=[]; if(!mdl.armV) return;
    for(let v=0;v<n;v++){ if(mdl.part[v]||mdl.armV[v]||off[v+1]===off[v]) continue; const y=Q[3*v+1]/h,e=(fem?ss((y-.6)/.06)*ss((.79-y)/.06)*(1-ss((Math.abs(Q[3*v])/h-.02)/.03)):ss((y-.53)/.1)*ss((.76-y)/.08))*ss((z0+.015*h-Q[3*v+2])/(.03*h)); if(e>.01){ vs.push(v); w.push(e*BACK.k); } }
    const T=new Float32Array(3*vs.length); for(let it=0;it<BACK.it;it++){ vs.forEach((v,i)=>{ let x=0,y=0,z=0; const m=off[v+1]-off[v]; for(let q=off[v];q<off[v+1];q++){ const u=3*li[q]; x+=Q[u];y+=Q[u+1];z+=Q[u+2]; } T[3*i]=x/m;T[3*i+1]=y/m;T[3*i+2]=z/m; });
      vs.forEach((v,i)=>{ for(let c=0;c<3;c++) Q[3*v+c]+=(T[3*i+c]-Q[3*v+c])*w[i]; }); } }
  function roundHead(Q){ const F=faceMarks(),pg=[Q[3*F.pog],Q[3*F.pog+1],Q[3*F.pog+2]],eye=Q[3*F.sel+1],w=new Float32Array(mdl.n); for(let v=0;v<mdl.n;v++){ if(!F.head[v]) continue; const x=Q[3*v],y=Q[3*v+1],z=Q[3*v+2],d=Math.hypot(x-pg[0],y-pg[1],z-pg[2]);
      w[v]=Math.max(.75*Math.exp(-d*d/(2*2.0*2.0)),.6*Math.max(0,Math.min(1,(y-eye-3.5)/3))); if(w[v]<.02) w[v]=0; }
    let a=Float32Array.from(Q),b=new Float32Array(a.length); for(let it=0;it<4;it++){ avgNb(a,b,1); for(let v=0;v<mdl.n;v++) for(let i=0;i<3;i++) b[3*v+i]=a[3*v+i]+(b[3*v+i]-a[3*v+i])*w[v]*.6; [a,b]=[b,a]; }
    // (the crown keeps its height: the skull above the eyes stretched back up to it)
    let t0=-1e9,t1=-1e9; for(let v=0;v<mdl.n;v++) if(F.head[v]){ t0=Math.max(t0,Q[3*v+1]); t1=Math.max(t1,a[3*v+1]); } for(let v=0;v<mdl.n;v++) if(F.head[v]&&a[3*v+1]>eye) a[3*v+1]+=(t0-t1)*(a[3*v+1]-eye)/(t1-eye); Q.set(a); }
  // each vertex moved the share k toward its neighbours' mean
  function avgNb(a,b,k){ const {off,li}=NB; for(let v=0;v<mdl.n;v++){ let x=0,y=0,z=0; const i0=off[v],i1=off[v+1],m=i1-i0; if(!m){ b[3*v]=a[3*v];b[3*v+1]=a[3*v+1];b[3*v+2]=a[3*v+2]; continue; } for(let i=i0;i<i1;i++){ const u=3*li[i]; x+=a[u];y+=a[u+1];z+=a[u+2]; }
      b[3*v]=a[3*v]+(x/m-a[3*v])*k; b[3*v+1]=a[3*v+1]+(y/m-a[3*v+1])*k; b[3*v+2]=a[3*v+2]+(z/m-a[3*v+2])*k; } }
  function vnorm(P,out){ const N=out||new Float32Array(P.length),t=mdl.tri; N.fill(0);
    for(let i=0;i<t.length;i+=3){ const a=3*t[i],b=3*t[i+1],c=3*t[i+2],ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      N[a]+=x;N[a+1]+=y;N[a+2]+=z;N[b]+=x;N[b+1]+=y;N[b+2]+=z;N[c]+=x;N[c+1]+=y;N[c+2]+=z; }
    WELD.forEach(g=>{ let x=0,y=0,z=0; for(const v of g){ x+=N[3*v];y+=N[3*v+1];z+=N[3*v+2]; } for(const v of g){ N[3*v]=x;N[3*v+1]=y;N[3*v+2]=z; } });
    for(let i=0;i<N.length;i+=3){ const l=Math.hypot(N[i],N[i+1],N[i+2])||1; N[i]/=l;N[i+1]/=l;N[i+2]/=l; } return N; }
  // smooth normals on the joined mesh (evened once with their neighbours', so the coarse mesh does not show its facets),
  // then every triangle's corners copied out for drawing
  let N1=null;
  // drawn four times as fine as the mesh: each triangle cut at its edges' middles, each middle lifted onto the curve the
  // two ends' normals describe, so shoulders, knees and heads are round against the page. Drawn by index, a point once,
  // it sends the GPU less than the coarse mesh did with its corners copied out
  let FINE=null;
  function fineOf(m){ if(m._fine) return m._fine; const t=m.tri,nt=t.length/3,E=new Map(),ea=[],eb=[],ix=new Uint16Array(12*nt),mid=(a,b)=>{ const k=Math.min(a,b)*65536+Math.max(a,b); let i=E.get(k); if(i==null){ i=m.n+ea.length; E.set(k,i); ea.push(a); eb.push(b); } return i; };
    for(let f=0;f<nt;f++){ const a=t[3*f],b=t[3*f+1],c=t[3*f+2],x=mid(a,b),y=mid(b,c),z=mid(c,a); ix.set([a,x,z, x,b,y, z,y,c, x,y,z],12*f); }
    const nv=m.n+ea.length; return m._fine={ea:Uint16Array.from(ea),eb:Uint16Array.from(eb),ix,nv,P:new Float32Array(3*nv),N:new Float32Array(3*nv)}; }
  function finer(){ const F=FINE=fineOf(mdl),{ea,eb}=F,VP=F.P,VN=F.N,n=mdl.n; VP.set(P); for(let v=0;v<n;v++){ const q=mdl.part[v]>1?N:N1,l=Math.hypot(q[3*v],q[3*v+1],q[3*v+2])||1; VN[3*v]=q[3*v]/l;VN[3*v+1]=q[3*v+1]/l;VN[3*v+2]=q[3*v+2]/l; }
    for(let i=0;i<ea.length;i++){ const a=3*ea[i],b=3*eb[i],o=3*(n+i),dx=VP[b]-VP[a],dy=VP[b+1]-VP[a+1],dz=VP[b+2]-VP[a+2],ax=VN[a],ay=VN[a+1],az=VN[a+2],bx=VN[b],by=VN[b+1],bz=VN[b+2],c=ax*bx+ay*by+az*bz,k=c>.2?.19:0,da=(dx*ax+dy*ay+dz*az)*k,db=(dx*bx+dy*by+dz*bz)*k;
      VP[o]=(VP[a]+VP[b])/2-da*ax+db*bx; VP[o+1]=(VP[a+1]+VP[b+1])/2-da*ay+db*by; VP[o+2]=(VP[a+2]+VP[b+2])/2-da*az+db*bz;
      const x=ax+bx,y=ay+by,z=az+bz,l=Math.hypot(x,y,z)||1; VN[o]=x/l;VN[o+1]=y/l;VN[o+2]=z/l; }
    raise(F); }
  // ---- the muscle bellies: every muscle is a body of its own, a fine net along its fibres (c across, l along) laid over the
  // skin and raised to a rounded belly: highest along its middle, thinner toward its tendons, its rim diving under the
  // surface, so neighbours meet in a real furrow. A muscle over another one lies on top of it. The net's points are carried
  // by the skin's triangles, so the bellies move with every pose. The skin goes in by most of the mean thickness
  // round about, so the girths stay what they were ----
  const PACK={t:.21,lo:.55,hi:1.95,box:1.25,rim:.12,gap:.32,top:2.4};
  const SKIN={drape:3,t:.14,op:.36,fat:.08,rim:.86,bz:.46,std:.6};   // how far the skin bridges furrows, its thickness (cm), how opaque it is: lean, more with fat, at the outline
  const ss01=x=>{ x=x<0?0:x>1?1:x; return x*x*(3-2*x); };
  // the ends of a belly are round: how far (cm) a place lies inside its rounded outline; and how much of the muscle shows
  // there. The chest's tendon goes under the front deltoid and the biceps to the bone
  function inside(m,c,l,W){ const ec=Math.min(c,1-c)*W,el=Math.min(l,1-l)*m.L,r=m.ten||m.box?0:Math.min(2.4,.48*W,.2*m.L); return ec<r&&el<r?r-Math.hypot(r-ec,r-el):Math.min(ec,el); }
  const shows=(m,c,l,W)=>(m.ten||m.box?1:ss01(inside(m,c,l,W)/.5+.75))*(m.grp==="Chest"?1-ss01((l-.7)/.12):m.grp==="Lats"?1-ss01((l-.88)/.09):m.name==="rhomboids"?ss01((l-.16)/.1):1);
  // how high a muscle stands at (c, l), W its width there, in cm; under 0 at the rim
  function bellyH(m,c,l,W){ const L=m.L,el=Math.min(l,1-l)*L,ec=Math.min(Math.min(c,1-c)*W,m.ten||m.box?99:inside(m,c,l,W)+(el<.3?.3-el:0)),hw=.5*W,t=Math.max(0,Math.min(1,ec/hw)); if(m.ten) return ec<0||el<0?-.05:.03+.09*ss01(Math.min(ec,el)/.8);
    const y=Math.pow(1-(1-t)*(1-t),.7),a=m.box?ss01((el+.1)/1.2):.1+.9*ss01(Math.min(l/Math.max(.24,1.7*(m.o||.05)),(1-l)/Math.max(.24,1.7*(m.i||.05)))),T=m.box?PACK.box:Math.max(Math.min(PACK.lo,.34*W),Math.min(PACK.hi,PACK.t*W));
    return y*a*T-PACK.rim*(1-y)*(ec<0?1+2*-ec:1)-(m.box?PACK.rim*(1-a):0); }
  function packsOf(F){ if(F.pk) return F.pk; const sh_=sheets(),nv=F.nv,ix=F.ix,nt=12*(mdl.base0||mdl).nt,n=mdl.n,X=new Float32Array(3*nv); X.set(Q.subarray(0,3*n)); for(let i=0;i<F.ea.length;i++) for(let k=0;k<3;k++) X[3*(n+i)+k]=(X[3*F.ea[i]+k]+X[3*F.eb[i]+k])/2;
    // points at one place (the mesh's seams) go together
    const rep=new Int32Array(nv),at=new Map(); for(let v=0;v<nv;v++){ const k=Math.round(X[3*v]*50)+"_"+Math.round(X[3*v+1]*50)+"_"+Math.round(X[3*v+2]*50),r=at.get(k); if(r==null){ at.set(k,v); rep[v]=v; } else rep[v]=r; }
    const A=new Float32Array(nv),tv=[],tb=[],off=[],cl=[],al=[],id=[],runs=[]; let N0=0;
    const nb=new Array(nv).fill(null),add=(a,b)=>{ a=rep[a];b=rep[b]; if(a===b) return; const l=nb[a]||(nb[a]=[]); if(!l.includes(b)) l.push(b); }; for(let f=0;f<nt;f+=3) for(let k=0;k<3;k++){ add(ix[f+k],ix[f+(k+1)%3]); add(ix[f+(k+1)%3],ix[f+k]); }
    // what lies under another muscle is flat there, and where it is all but covered it does not show: no deep muscle looks
    // out through the thin rim of the one on top
    const cover=[]; { let S=new Float32Array(nv); for(let k=sh_.ms.length-1;k>=0;k--){ const e=sh_.ms[k],m=e.m,a=sh_.slots[e.s].a; let g=S; for(let it=0;it<2;it++){ const h=new Float32Array(nv); for(let v=0;v<nv;v++){ const l=nb[v]; if(!l) continue; let t=0; for(const u of l) t+=g[u]; h[v]=.4*g[v]+.6*t/l.length; } g=h; } cover[k]=g; if(m.ten&&m.name!=="achilles tendon") continue;
      S=S.slice(); for(let j=e.st;j<e.st+e.n;j++){ const v=sh_.ix[j],c=a[4*v]/2048,l=a[4*v+1]/2048; if(c>0&&c<1&&l>0&&l<1) S[rep[v]]=Math.max(S[rep[v]],shows(m,c,l,Math.max(.5,a[4*v+2]/10))); } } }
    // the nets' size: about a centimetre a cell, some 30,000 points in all: enough for the round of the bellies (the cords are drawn finer, in the shader), few enough for a phone
    let q=1; const dims=()=>sh_.ms.map(({m})=>[Math.max(6,Math.min(26,Math.round(m.W/(.62*(m.box?1:q)))+4)),Math.max(6,Math.min(44,Math.round(m.L/((m.box?.6:1.05)*(m.box?1:q)))+2))]); let D=dims(); while(D.reduce((a,[x,y])=>a+(x+1)*(y+1),0)>30000){ q*=1.06; D=dims(); }
    sh_.ms.forEach((e,k)=>{ const m=e.m,a=sh_.slots[e.s].a,[nc,nl]=D[k],np=(nc+1)*(nl+1),L=m.L,C=[],Lv=[],gl_=.12/L; if(!e.n){ runs.push([0,0]); return; }
      const cand=Array.from({length:np},()=>[]),tris=[]; for(let j=e.st;j<e.st+e.n;j+=3) tris.push(j);
      const gc=PACK.gap*1.5/Math.max(1,.6*m.W); for(let i=0;i<=nc;i++){ const u=.5-.5*Math.cos(Math.PI*i/nc),w=.55*u+.45*i/nc; C.push(-gc+w*(1+2*gc)); } for(let i=0;i<=nl;i++) Lv.push(-gl_+i/nl*(1+2*gl_));
      const V=v=>[a[4*v]/2048,a[4*v+1]/2048];
      for(const j of tris){ const x=sh_.ix[j],y=sh_.ix[j+1],z=sh_.ix[j+2],p=V(x),r=V(y),t=V(z),de=(r[0]-p[0])*(t[1]-p[1])-(t[0]-p[0])*(r[1]-p[1]); if(Math.abs(de)<1e-7) continue; const c0=Math.min(p[0],r[0],t[0]),c1=Math.max(p[0],r[0],t[0]),l0=Math.min(p[1],r[1],t[1]),l1=Math.max(p[1],r[1],t[1]);
        for(let i=0;i<=nc;i++){ if(C[i]<c0||C[i]>c1) continue; for(let h=0;h<=nl;h++){ if(Lv[h]<l0||Lv[h]>l1) continue; const w1=((C[i]-p[0])*(t[1]-p[1])-(t[0]-p[0])*(Lv[h]-p[1]))/de,w2=((r[0]-p[0])*(Lv[h]-p[1])-(C[i]-p[0])*(r[1]-p[1]))/de; if(w1<-1e-4||w2<-1e-4||w1+w2>1.0001) continue; cand[i*(nl+1)+h].push([x,y,z,1-w1-w2,w1,w2]); } } }
      // a point of the net outside every triangle takes the nearest place on one
      cand.forEach((g,o)=>{ if(g.length) return; const c=C[Math.floor(o/(nl+1))],l=Lv[o%(nl+1)]; let bd=1e9,b=null; for(const j of tris){ const T=[sh_.ix[j],sh_.ix[j+1],sh_.ix[j+2]],W=Math.max(.8,a[4*T[0]+2]/10),P3=T.map(v=>[(a[4*v]/2048-c)*W,(a[4*v+1]/2048-l)*L]); for(let e0=0;e0<3;e0++){ const p=P3[e0],r=P3[(e0+1)%3],dx=r[0]-p[0],dy=r[1]-p[1],u=Math.max(0,Math.min(1,-(p[0]*dx+p[1]*dy)/(dx*dx+dy*dy+1e-9))),d=Math.hypot(p[0]+u*dx,p[1]+u*dy); if(d<bd){ bd=d; const w=[0,0,0]; w[e0]=1-u; w[(e0+1)%3]=u; b=[...T,...w,bd]; } } } b[6]=bd; g.push(b); });
      const pos=b=>[0,1,2].map(i=>b[3]*X[3*b[0]+i]+b[4]*X[3*b[1]+i]+b[5]*X[3*b[2]+i]),pick=cand.map(g=>g[0]),PP=pick.map(pos);
      for(let it=0;it<4;it++) cand.forEach((g,o)=>{ if(g.length<2) return; const i=Math.floor(o/(nl+1)),h=o%(nl+1),nn=[]; if(i) nn.push(PP[o-nl-1]); if(i<nc) nn.push(PP[o+nl+1]); if(h) nn.push(PP[o-1]); if(h<nl) nn.push(PP[o+1]); const M=[0,1,2].map(x=>nn.reduce((s,v)=>s+v[x],0)/nn.length); let bd=1e9; g.forEach(b=>{ const w=pos(b),d=Math.hypot(w[0]-M[0],w[1]-M[1],w[2]-M[2]); if(d<bd-1e-6){ bd=d; pick[o]=b; PP[o]=w; } }); });
      pick.forEach((b,o)=>{ const c=C[Math.floor(o/(nl+1))],l=Lv[o%(nl+1)],W=Math.max(.5,(b[3]*a[4*b[0]+2]+b[4]*a[4*b[1]+2]+b[5]*a[4*b[2]+2])/10),fd=b[3]*a[4*b[0]+3]+b[4]*a[4*b[1]+3]+b[5]*a[4*b[2]+3]; const cu=b[3]*cover[k][rep[b[0]]]+b[4]*cover[k][rep[b[1]]]+b[5]*cover[k][rep[b[2]]],sw=shows(m,c,l,W)*(b[6]?1-ss01((b[6]-.45)/.6):1)*(1-ss01((cu-.55)/.25)),lw=1-.8*cu; al.push(sw); tv.push(b[0],b[1],b[2]); tb.push(b[3],b[4],b[5]); const un=b[3]*A[rep[b[0]]]+b[4]*A[rep[b[1]]]+b[5]*A[rep[b[2]]],h=bellyH(m,c,l,W); off.push(un+(h<0?h*(1-ss01(un/.25)):h*lw*shows(m,c,l,W)*(m.grp==="Chest"&&fd<250?fd/255:1))); cl.push(c*2048,l*2048,W*10,fd); });
      const st=id.length; for(let i=0;i<nc;i++) for(let h=0;h<nl;h++){ const o=N0+i*(nl+1)+h; id.push(o,o+nl+1,o+1,o+1,o+nl+1,o+nl+2); } runs.push([st,id.length-st,N0,nc,nl]); N0+=np;
      const up=new Map(); for(let j=e.st;j<e.st+e.n;j++){ const v=sh_.ix[j],c=a[4*v]/2048,l=a[4*v+1]/2048,W=Math.max(.5,a[4*v+2]/10),h=bellyH(m,c,l,W)*shows(m,c,l,W)*(1-.8*cover[k][rep[v]]); if(h>0&&c>0&&c<1&&l>0&&l<1) up.set(rep[v],Math.max(up.get(rep[v])||0,h)); } up.forEach((h,v)=>{ A[v]=Math.min(PACK.top,A[v]+h); }); });
    // the mean thickness round each point, and how much in the shade of its neighbours the bare skin lies
    let m=A.slice(); for(let it=0;it<14;it++){ const g=m.slice(); for(let v=0;v<nv;v++){ const l=nb[v]; if(!l) continue; let t=0; for(const u of l) t+=m[u]; g[v]=.4*m[v]+.6*t/l.length; } m=g; }
    // the skin: a sheet drawn tight over the bellies. Every corner of a triangle goes as high as anything on that triangle, so
    // nothing pokes through; narrow furrows are bridged, wide ones stay to be seen. The bed goes in by the sheet's own mean height
    const V=A.slice(); for(let o=0;o<al.length;o++) if(al[o]>.15) for(let i=0;i<3;i++) if(tb[3*o+i]>.02){ const r=rep[tv[3*o+i]]; if(off[o]>V[r]) V[r]=off[o]; }
    const around=(g,k)=>{ const h=g.slice(); for(let v=0;v<nv;v++){ const l=nb[v]; if(!l) continue; let t=0; for(const u of l) t+=g[u]; h[v]=(1-k)*g[v]+k*t/l.length; } return h; };
    let G=V; for(let it=0;it<SKIN.drape;it++){ G=around(G,.6); for(let v=0;v<nv;v++) if(V[v]>G[v]) G[v]=V[v]; } G=around(G,.5);
    let M=G; for(let it=0;it<14;it++) M=around(M,.6);
    const fw=fatMap(),fs=onFine(F,fw[0].map((x,v)=>{ let s=x; for(let i=1;i<9;i++) s+=fw[i][v]; return s; }),fw[0].length),sh=new Float32Array(nv),sa=new Float32Array(nv),si=[]; for(let v=0;v<nv;v++){ sh[v]=G[rep[v]]; sa[v]=ss01(G[rep[v]]/.22); } for(let f=0;f<nt;f+=3) if(sa[ix[f]]+sa[ix[f+1]]+sa[ix[f+2]]>.02||fs[ix[f]]+fs[ix[f+1]]+fs[ix[f+2]]>.05) si.push(ix[f],ix[f+1],ix[f+2]);
    const skin={h:sh,a:sa,ix:Uint16Array.from(si),rep,p:new Float32Array(3*nv),n:new Float32Array(3*nv)};
    const mean=new Float32Array(nv),oc=new Float32Array(nv); for(let v=0;v<nv;v++){ const r=rep[v]; mean[v]=M[r]; oc[v]=Math.max(0,m[r]-A[r])+.3*Math.min(1,m[r]/.3); }
    return F.pk={mean,oc,skin,tv:Uint16Array.from(tv),tb:Float32Array.from(tb),off:Float32Array.from(off),cl:Float32Array.from(cl),al:Float32Array.from(al),ix:Uint16Array.from(id),runs,n:N0,b:new Float32Array(3*N0),d:new Float32Array(N0),p:new Float32Array(3*N0),nn:new Float32Array(3*N0),dirty:true}; }
  const leanCm=m=>Math.pow(m&&m.grp==="Core"?Math.pow(lean,1.6):lean,.75)*H/175;
  function raise(F){ if(!layerOn()||!Q) return; const K=packsOf(F),k0=leanCm(),L=fatFine(F),fe=L&&L.e,fk=L&&L.k,P2=F.P,N2=F.N,{mean,tv,tb,off,b,d,p,nn}=K,ms=F.sheet.ms;
    const {h:sh,a:sa,p:sp,n:sn,ix:si,rep}=K.skin;
    if(L&&K.skin.al!==L){ K.skin.al=L; const a2=K.skin.a2||(K.skin.a2=new Float32Array(F.nv)); for(let v=0;v<F.nv;v++) a2[v]=Math.max(sa[v],ss01(fe[v]/.12)); K.skin.adirty=true; }
    for(let v=0;v<F.nv;v++){ const kv=fk?fk[v]:k0,m=mean[v]*kv,a=m+(fe?fe[v]:0),q=3*v,s=(sh[v]*kv+SKIN.t*sa[v])-m; sp[q]=P2[q]+N2[q]*s; sp[q+1]=P2[q+1]+N2[q+1]*s; sp[q+2]=P2[q+2]+N2[q+2]*s; if(a){ P2[q]-=N2[q]*a; P2[q+1]-=N2[q+1]*a; P2[q+2]-=N2[q+2]*a; } }
    sn.fill(0); for(let f=0;f<si.length;f+=3){ const a=3*si[f],b=3*si[f+1],c=3*si[f+2],ux=sp[b]-sp[a],uy=sp[b+1]-sp[a+1],uz=sp[b+2]-sp[a+2],vx=sp[c]-sp[a],vy=sp[c+1]-sp[a+1],vz=sp[c+2]-sp[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,A1=3*rep[a/3],B1=3*rep[b/3],C1=3*rep[c/3];
      sn[A1]+=x;sn[A1+1]+=y;sn[A1+2]+=z; sn[B1]+=x;sn[B1+1]+=y;sn[B1+2]+=z; sn[C1]+=x;sn[C1+1]+=y;sn[C1+2]+=z; }
    for(let v=0;v<F.nv;v++) if(rep[v]!==v){ const q=3*v,r=3*rep[v]; sn[q]=sn[r];sn[q+1]=sn[r+1];sn[q+2]=sn[r+2]; }
    if(!K.nx) K.nx=new Float32Array(3*K.n); K.runs.forEach((r,k)=>{ if(!r[1]) return; const [,,o0,nc,nl]=r,S1=nl+1,kk=leanCm(ms[k].m),kf=fk&&(ms[k].m.grp==="Core"?L.kc:fk),o1=o0+(nc+1)*S1;
      for(let o=o0;o<o1;o++){ const q=3*o,x=3*tv[q],y=3*tv[q+1],z=3*tv[q+2],u=tb[q],v=tb[q+1],w=tb[q+2];
        let px=u*P2[x]+v*P2[y]+w*P2[z],py=u*P2[x+1]+v*P2[y+1]+w*P2[z+1],pz=u*P2[x+2]+v*P2[y+2]+w*P2[z+2],mx=u*N2[x]+v*N2[y]+w*N2[z],my=u*N2[x+1]+v*N2[y+1]+w*N2[z+1],mz=u*N2[x+2]+v*N2[y+2]+w*N2[z+2]; const l=Math.hypot(mx,my,mz)||1; mx/=l;my/=l;mz/=l;
        // (the skin's own roundness between its points)
        const da=.6*u*((px-P2[x])*N2[x]+(py-P2[x+1])*N2[x+1]+(pz-P2[x+2])*N2[x+2]),db=.6*v*((px-P2[y])*N2[y]+(py-P2[y+1])*N2[y+1]+(pz-P2[y+2])*N2[y+2]),dc=.6*w*((px-P2[z])*N2[z]+(py-P2[z+1])*N2[z+1]+(pz-P2[z+2])*N2[z+2]);
        px-=da*N2[x]+db*N2[y]+dc*N2[z]; py-=da*N2[x+1]+db*N2[y+1]+dc*N2[z+1]; pz-=da*N2[x+2]+db*N2[y+2]+dc*N2[z+2];
        const h=off[o]*(kf?u*kf[tv[q]]+v*kf[tv[q+1]]+w*kf[tv[q+2]]:kk); b[q]=px;b[q+1]=py;b[q+2]=pz; d[o]=h; nn[q]=mx;nn[q+1]=my;nn[q+2]=mz; p[q]=px+mx*h;p[q+1]=py+my*h;p[q+2]=pz+mz*h; }
      // the belly's own slope tips the normal: the height's change over the way to the next points of the net
      for(let i=0;i<=nc;i++) for(let j=0;j<=nl;j++){ const o=o0+i*S1+j,q=3*o,a=i?o-S1:o,e=i<nc?o+S1:o,f=j?o-1:o,g=j<nl?o+1:o,cx=b[3*e]-b[3*a],cy=b[3*e+1]-b[3*a+1],cz=b[3*e+2]-b[3*a+2],lx=b[3*g]-b[3*f],ly=b[3*g+1]-b[3*f+1],lz=b[3*g+2]-b[3*f+2],mx=nn[q],my=nn[q+1],mz=nn[q+2],dc=d[e]-d[a],dl=d[g]-d[f];
        const ux=ly*mz-lz*my,uy=lz*mx-lx*mz,uz=lx*my-ly*mx,J=cx*ux+cy*uy+cz*uz; if(Math.abs(J)<.004){ K.nx[q]=mx;K.nx[q+1]=my;K.nx[q+2]=mz; continue; } const wx=my*cz-mz*cy,wy=mz*cx-mx*cz,wz=mx*cy-my*cx; let gx=(dc*ux+dl*wx)/J,gy=(dc*uy+dl*wy)/J,gz=(dc*uz+dl*wz)/J; const s=Math.hypot(gx,gy,gz); if(s>2.2){ gx*=2.2/s;gy*=2.2/s;gz*=2.2/s; } const x=mx-gx,y=my-gy,z=mz-gz,t=Math.hypot(x,y,z)||1; K.nx[q]=x/t;K.nx[q+1]=y/t;K.nx[q+2]=z/t; } });
    K.dirty=K.skin.dirty=true; K.skin.ver=(K.skin.ver||0)+1; }
  function normals(){ if(!N1||N1.length!==N.length) N1=new Float32Array(N.length);
    WELD.forEach(g=>{ let x=0,y=0,z=0; for(const v of g){ x+=P[3*v];y+=P[3*v+1];z+=P[3*v+2]; } const m=g.length; for(const v of g){ P[3*v]=x/m;P[3*v+1]=y/m;P[3*v+2]=z/m; } });
    vnorm(P,N); avgNb(N,N1,.5);
    finer(); }
  let S0=null;   // the last pose, for the tests and for picking
  function pose(time){ S0=figSrc?figPose(time):poseAt(time); skin(S0); normals(); if(gl){ upload("p",FINE.P); upload("n",FINE.N); } }
  // ---- colour ----
  const rgb=c=>{ c=(c||"").trim(); if(c.startsWith("rgb")){ const m=c.match(/[\d.]+/g)||[136,136,136]; return [m[0]/255,m[1]/255,m[2]/255]; } if(!/^#[0-9a-f]{3,6}$/i.test(c)) return [.53,.53,.53];
    if(c.length===4) c="#"+c[1]+c[1]+c[2]+c[2]+c[3]+c[3]; const v=parseInt(c.slice(1,7),16); return [(v>>16&255)/255,(v>>8&255)/255,(v&255)/255]; };
  const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  // colour, in the app's palette: the body in the figures' grey, the eyes and brows a shade darker, each muscle group
  // a heat scale in the accent's two hues by this week's share of its set target: a pale accent wash for a few sets,
  // the full accent at the target, shading to the second hue beyond it (the picked group at least half strength, the
  // rest faded while one is picked). Each face carries the four groups that can meet on it; the GPU picks one per pixel
  // and leaves a soft grey gap between neighbouring groups (see FS). cat (tests): each group in its muscle-map colour.
  // the working muscles as one smooth glow: each vertex's share inside a worked muscle and its colour, evened over the
  // skin round it, so the edge is a soft curve (cut face by face, it ran in teeth along the triangles)
  function glowField(col,on,all){ const n=mdl.n; if(spot&&(all||!(layerOn()&&!/^bone:/.test(spot)))){ const w=new Float32Array(3*n),q=new Float32Array(3*n),c=new Float32Array(3*n),S=spotField(spot),k=col(-1); for(let v=0;v<n;v++) w[3*v]=mdl.part[v]?0:Math.min(1,S[v]||0);
      let a=w,b=q; for(let it=0;it<3;it++){ avgNb(a,b,.6); [a,b]=[b,a]; } for(let v=0;v<n;v++) for(let i=0;i<3;i++) c[3*v+i]=a[3*v]*k[i]; return {w:a,c}; } let a=new Float32Array(3*n),b=new Float32Array(3*n),c=new Float32Array(3*n),d=new Float32Array(3*n);
    for(let v=0;v<n;v++){ const r=mdl.part[v]===0?mdl.vreg[v]:0,w=r&&on(r)?1:0,k=col(r); a[3*v]=w; for(let i=0;i<3;i++) c[3*v+i]=w?k[i]:0; }
    for(let it=0;it<3;it++){ avgNb(a,b,.5); [a,b]=[b,a]; avgNb(c,d,.5); [c,d]=[d,c]; } return {w:a,c}; }
  function colors(){ const cs=getComputedStyle(document.documentElement),base=rgb(cs.getPropertyValue("--av-base")||"#c9c9d0"),line=rgb(cs.getPropertyValue("--av-line")||"#9a9aa3");
    const ring=mix(base,line,.55),feat=[0,ring,mix(base,line,.95),mix(base,line,.42)],tw=[0];
    const ga=rgb(cs.getPropertyValue("--grad-a")||"#f26a00"),gb=rgb(cs.getPropertyValue("--grad-b")||"#f02a5a");
    for(let r=1;r<NAMES.length;r++){ const v=tint[NAMES[r]]||0; tw[r]=pick===r?Math.max(v,.5):(pick?v*.35:v); }
    const heat=v=>v<=0?base:v<1?mix(base,ga,.22+.78*v):mix(ga,gb,Math.min(1,(v-1)*.8));
    const bad=rgb(cs.getPropertyValue("--red")||"#ff3b30"),flt=new Set(figSrc&&figFault?figFault.split(","):[]);
    const col=r=>r===-1?heat(.95):r&&flt.has(NAMES[r])?bad:!r?base:catMode?rgb((typeof MCOLOR!=="undefined"&&MCOLOR[NAMES[r]])||"#888"):heat(tw[r]);
    const hairC=mix(base,line,look.tone==="light"?.8:1.9);
    // each point's colour and share: a muscle's smooth field over the skin; the eyes, brows and hair their own
    const lay=layerOn()&&!(spot&&/^bone:/.test(spot)); MC=null;
    // with the muscle layer the colour goes into the fibres: each muscle its colour and how much of it (0 the plain clay)
    if(layerOn()){ const g1=heat(.95),lit=spot&&spot.split("|"); MC=(mdl.base0||mdl).mus.map(m=>{ const r=NAMES.indexOf(m.grp); if(spot) return lit.includes(m.head)||lit.includes(m.grp)?[...g1,1]:[...base,0]; if(r<1) return [...base,0]; if(flt.has(m.grp)) return [...bad,1]; if(catMode) return [...col(r),1]; const v=tw[r]; return v>0?[...(v<1?mix(ga,ga,0):heat(v)),Math.min(1,.3+.7*v)]:[...base,0]; }); }
    const F=fineOf(mdl),gf=glowField(col,r=>!lay&&(tw[r]>0||flt.has(NAMES[r])||catMode)),n=mdl.n,c0=new Float32Array(3*F.nv),g0=new Float32Array(3*F.nv);
    for(let v=0;v<n;v++){ const pt=mdl.part[v],w=gf.w[3*v]; g0[3*v]=pt?-1:w; g0[3*v+1]=CAV[v]; const c=pt===4?mix(base,hairC,mdl.dens[v]):pt?feat[pt]:null; for(let k=0;k<3;k++) c0[3*v+k]=c?c[k]:w>.004?gf.c[3*v+k]/w:-1; }
    // (a point outside every glow takes its colour from its neighbours, so the edge fades in the muscle's own colour)
    for(let it=0;it<2;it++) for(let i=0;i<F.ea.length;i++){ const a=3*F.ea[i],b=3*F.eb[i]; if(c0[a]<0&&c0[b]>=0) for(let k=0;k<3;k++) c0[a+k]=c0[b+k]; else if(c0[b]<0&&c0[a]>=0) for(let k=0;k<3;k++) c0[b+k]=c0[a+k]; }
    for(let i=0;i<c0.length;i++) if(c0[i]<0) c0[i]=base[i%3];
    for(let i=0;i<F.ea.length;i++) for(let k=0;k<3;k++){ const a=3*F.ea[i]+k,b=3*F.eb[i]+k,o=3*(n+i)+k; c0[o]=(c0[a]+c0[b])/2; g0[o]=(g0[a]+g0[b])/2; }
    if(lay&&Q){ const r=packsOf(F).oc,k=Math.pow(lean,.8),L=fatFine(F),l=L&&L.l; for(let v=0;v<F.nv;v++) if(r[v]>.004&&g0[3*v]>-.5) g0[3*v+1]+=Math.min(.85,1.7*r[v]*(l?Math.pow(l[v],.8):k)); }
    fspot=spot&&/^fat:/.test(spot)?onFine(F,spotField(spot),FATL?FATL.t.length:0):null; fsDirty=true;
    // the same colours for the skin, when it is more solid than designed
    SC=null; scDirty=true; if(layerOn()&&skinSolid()>0){ const g=glowField(col,r=>tw[r]>0||flt.has(NAMES[r])||catMode,true),s=SC=new Float32Array(3*F.nv);
      for(let v=0;v<n;v++){ const w=g.w[3*v],u=Math.max(0,Math.min(1,(w-.22)/.56)),e=mdl.part[v]?0:u*u*(3-2*u),d=1-.55*Math.max(CAV[v],0)+.14*Math.max(-CAV[v],0); for(let k=0;k<3;k++) s[3*v+k]=(base[k]+(e>0?(g.c[3*v+k]/w-base[k])*e:0))*d; }
      for(let i=0;i<F.ea.length;i++) for(let k=0;k<3;k++) s[3*(n+i)+k]=(s[3*F.ea[i]+k]+s[3*F.eb[i]+k])/2; }
    GF=g0; return c0; }
  let GF=null,spot=null;   // spot: a single muscle or a bone's part lit on its own while it is being shaped
  // ---- WebGL 1, a matte clay body under a soft studio light: a sky-and-floor light all round, a wide key light from the
  // camera's upper left and a weak fill from the right, mixed in linear light (colours squared going in, the root taken
  // coming out), with the edges turned slightly darker on a light page and slightly lighter on a dark one, so the
  // silhouette reads without an outline ----
  const VS="attribute vec3 p;attribute vec3 n;attribute vec3 c;attribute vec3 gf;uniform mat4 PV;uniform mat3 R;uniform vec3 O;varying vec3 vn;varying vec3 vw;varying vec3 vc;varying vec3 vg;void main(){vw=R*(p-O);vn=R*n;vc=c;vg=gf;gl_Position=PV*vec4(vw,1.0);}".replace("void main","invariant gl_Position;void main");
  const HP="#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
  const LIT="uniform vec3 eye;uniform float dk;vec3 lit(vec3 c,vec3 N,vec3 w,float gl){vec3 V=normalize(eye-w),K=normalize(vec3(-.62,.66,.46)),F=normalize(vec3(.8,.12,.45));float nv=dot(N,V);if(nv<-.45)N=-N;else if(nv<0.)N=normalize(N-V*nv);float k=clamp((dot(N,K)+.22)/1.22,0.,1.),f=max(dot(N,F),0.),s=.5+.5*N.y,r=pow(1.-max(dot(N,V),0.),3.);vec3 a=c*c*(mix(.13,.31,s)+.76*k*k*(1.5-.5*k)+.12*f);a+=gl*pow(max(dot(N,normalize(K+V)),0.),28.);a=mix(a,dk>.5?a+vec3(.10)*s:a*.55,r*(dk>.5?1.:.75));return sqrt(clamp(a,0.,1.));}"+
    // a tap: a glow at the spot and a ring running out from it over the skin (tap: where it is now, and how long ago)
    "uniform vec4 tap;uniform vec3 tapc;vec3 touched(vec3 c,vec3 w){if(tap.w<=0.)return c;float d=distance(w,tap.xyz),x=(d-1.5-tap.w*14.)/(.55+tap.w*1.6);return mix(c,tapc,clamp(.8*exp(-x*x)*(1.-smoothstep(.2,.7,tap.w))+.6*exp(-d*d/5.)*exp(-tap.w*5.),0.,.85));}";
  const FS=HP+"varying vec3 vn;varying vec3 vw;varying vec3 vc;varying vec3 vg;uniform vec3 bc;"+LIT+"void main(){vec3 c=vg.x<-.5?vc:mix(bc,vc,smoothstep(.22,.78,vg.x));c*=1.-.55*max(vg.y,0.)+.14*max(-vg.y,0.);gl_FragColor=vec4(touched(lit(c,normalize(vn),vw,.025),vw),1.0);}";
  // ---- the muscles: each one drawn over the skin as its own sheet of fibre bundles (c across, l along; see muscles.py),
  // a rounded belly with a groove at its edge, pale tendon at its ends, the bundles running from origin to insertion, or
  // slanting onto a middle tendon where the muscle is feathered. How deep the grooves and bundles are follows the body-fat
  // percentage (df); a worked muscle's colour lies in its fibres, tendons and grooves stay the body's. Bundles too fine
  // for the screen fade out, so nothing flickers ----
  const MVS="attribute vec3 p;attribute vec3 n;attribute vec4 m;attribute float a;varying float va;uniform mat4 PV;uniform float bz;uniform vec3 eye;uniform mat3 R;uniform vec3 O;varying vec3 vn;varying vec3 vw;varying vec4 vm;void main(){va=a;vw=R*(p-O);vn=R*n;vm=vec4(m.x/2048.,m.y/2048.,m.z/10.,m.w/255.);gl_Position=PV*vec4(vw,1.0);vec4 q=PV*vec4(vw+normalize(eye-vw)*bz,1.0);gl_Position.z=q.z/q.w*gl_Position.w;}";
  const MFS="#extension GL_OES_standard_derivatives : enable\n"+HP+"varying vec3 vn;varying vec3 vw;varying vec4 vm;varying float va;uniform vec3 bc;uniform vec4 col;uniform vec4 q;uniform vec4 z;uniform float df;\n#define GAP .32\n"+LIT+`
    void main(){ float c=vm.x,l=vm.y,W=max(vm.z,.5),L=z.x,ec=min(c,1.-c)*W+GAP,el=min(l,1.-l)*L+GAP*.7+step(1.5,z.w)*.16*sin(c*7.+z.z*2.),r=min(1.2,.33*W);
      vec2 k=max(vec2(r)-vec2(ec,el),0.); float bx=step(1.5,z.w),e=bx>.5&&ec<r&&el<r?r-length(k):bx>.5?min(ec,el):ec,aw=fwidth(e),cov=z.w>.5&&z.w<1.5?smoothstep(0.,1.6,min(ec,el)):smoothstep(0.,1.4*aw,e)*(bx>.5?1.:smoothstep(0.,1.,el)); cov*=smoothstep(.15,.6,va)*max(smoothstep(0.,.3,df),min(1.,col.a*3.)); if(cov<.02) discard;
      // the bundles: about .8–1.6 cm wide and nested by halves, so they split where the muscle widens and join where it narrows
      // toward a tendon, as fascicles do; lv is how far the next halving has come in, sN the place across a bundle (−1 … 1)
      float x=(c-.5)*W,wv=.24*sin(c*z.y*1.7+l*L*.21+z.z)+.13*sin(l*L*.55+c*z.y*.8+z.z*3.),k0=q.y>0.?.55:log2(max(W/q.x,1.)),kf=floor(k0),lv=k0-kf,ph=q.y>0.?(l*L*sin(q.y)-abs(x)*cos(q.y))/(q.x*1.25)+40.+wv*.5:(c+wv*.7/z.y)*exp2(kf);
      float fw=fwidth(q.y>0.?ph:c)*(q.y>0.?1.:exp2(kf)),s=2.*fract(ph)-1.,sb=2.*fract(ph*2.)-1.,s2=2.*fract(ph*4.)-1.,s3=2.*fract(ph*8.)-1.,see=(1.-lv)*(1.-smoothstep(.32,.8,fw)),seb=lv*(1.-smoothstep(.16,.4,fw)),sec=(1.-lv)*(1.-smoothstep(.08,.2,fw)),sed=lv*(1.-smoothstep(.04,.1,fw)),id=mix(fract(sin(floor(ph)*12.9898+z.z)*43758.5453),fract(sin(floor(ph*2.)*12.9898+z.z)*43758.5453),lv);
      float mu=z.w>.5&&z.w<1.5?0.:smoothstep(q.z*.4,q.z*1.25+.01,l+(id-.5)*q.z*.9)*smoothstep(q.w*.4,q.w*1.25+.01,1.-l+(id-.5)*q.w*.9),D=df*vm.w,Fd=max(D,col.a*.6*sqrt(vm.w));
      // the slope of the surface: the belly's rounding toward its edge, then the bundles
      vec3 N=normalize(vn),dx=dFdx(vw),dy=dFdy(vw); if(dot(N,normalize(eye-vw))<-.45) N=-N; vec3 R1=cross(dy,N),R2=cross(N,dx); float dt=dot(dx,R1); dt=abs(dt)<1e-9?1e-9:dt;
      bool fl=z.w>.5&&z.w<1.5; float hw=bx>.5?min(W,L)*.5:W*.5,t1=clamp(e/hw,0.,1.),be=fl||bx>.5?0.:(.06+.94*D)*(.95*exp(-e/(.05*W+.22))+.62*(1.-t1)),
        a1=1.25*Fd*(.3+.7*mu)*(see*-s*(.35+.65*s*s)+seb*-sb*(.35+.65*sb*sb)),a2=.35*Fd*(sec*-s2*abs(s2)+sed*-s3*abs(s3));
      float pd=q.y>0.?ph:c+wv*.7/z.y; vec3 ge=(dFdx(e)*R1+dFdy(e)*R2)/dt,gp=(dFdx(pd)*R1+dFdy(pd)*R2)/dt; float lp=length(gp); gp=lp>1e-6?gp/lp:vec3(0.); float le=length(ge); if(le>1.5) ge*=1.5/le;
      if(bx>.5){ float bc_=(.06+.94*D)*(.95*exp(-ec/(.05*W+.22))+.5*pow(1.-clamp(ec/(W*.5),0.,1.),2.)),bl=(.06+.94*D)*(.95*exp(-el/(.05*W+.22))+.5*pow(1.-clamp(el/(L*.5),0.,1.),2.)); vec3 g1=(dFdx(ec)*R1+dFdy(ec)*R2)/dt,g2=(dFdx(el)*R1+dFdy(el)*R2)/dt; ge=bc_*g1/max(1.,length(g1))+bl*g2/max(1.,length(g2)); be=1.; }
      vec3 Nb=normalize(N-(a1+a2)*gp);
      // how little light gets in: between two cords, and deep in the groove at the muscle's edge; the crown of the belly gets the most
      float cr=smoothstep(.35,1.,abs(s))*see+smoothstep(.35,1.,abs(sb))*seb,gr=fl?0.:exp(-e/(.03*W+.2)),top=fl?0.:t1*(2.-t1);
      if(bx>.5){ float tc_=clamp(ec/(W*.5),0.,1.),tl=clamp(el/(L*.5),0.,1.); top=(1.-pow(1.-tc_,3.))*(1.-pow(1.-tl,3.)); gr=1.-(1.-exp(-ec/(.03*W+.2)))*(1.-exp(-el/(.03*W+.2))); }
      vec3 mc=bc*(1.-.07*D),tc=bc*(1.+.02*D),fc=mix(mix(mc,bc,col.a),col.rgb,col.a*(1.-.2*cr)); fc*=1.-(.2+.06*col.a)*Fd*cr-.09*Fd*(sec*smoothstep(.5,1.,abs(s2))+sed*smoothstep(.5,1.,abs(s3)))+.1*Fd*(id-.5);
      vec3 cc=mix(mix(tc,col.rgb,col.a*.16),fc,mu)*(1.-(.12+.5*D)*gr)*(1.+D*(.34*top-.24));
      gl_FragColor=vec4(touched(lit(cc,Nb,vw,.03+.07*D),vw),1.)*cov; }`;
  const FASC=1.05;   // the bundles' least width, cm
  let mprog=null,MU_={},MA={},MB=null,MC=null,derivs=false;
  const layerOn=()=>!!(derivs&&mdl&&(mdl.base0||mdl).mus);
  // definition from the body-fat percentage: full at 7% (men) and 14% (women), still clear on a fit body, faint from about 32% and 40%
  let lean=.6; const leanOf=b=>{ const f=b.est&&b.est.fat!=null?+b.est.fat:b.sex==="f"?24:16,x=Math.max(0,Math.min(1,(f-(b.sex==="f"?14:7))/(b.sex==="f"?26:25))); return 1-.92*Math.pow(x,.8); };
  // the sheets in use: muscles that share no point share one buffer (over all drawn points), each its own run of triangles
  function sheets(){ const F=fineOf(mdl); if(F.sheet) return F.sheet; const bs=mdl.base0||mdl,dn=mdl.n-bs.n,at=i=>i<bs.n?i:i+dn,nv=F.nv,slots=[],ix=[],ms=[],mark=new Int32Array(nv).fill(-1),nt=12*bs.nt;
    // which triangles touch each point (of the body's own: the hair comes after)
    const cnt=new Uint32Array(nv+1); for(let i=0;i<nt;i++) cnt[F.ix[i]+1]++; for(let v=0;v<nv;v++) cnt[v+1]+=cnt[v]; const at2=cnt.slice(),li=new Uint32Array(nt); for(let i=0;i<nt;i++) li[at2[F.ix[i]]++]=i/3|0;
    bs.mus.forEach((m,k)=>{ let s=0; for(;;s++){ if(!slots[s]) slots[s]={a:new Int16Array(4*nv),used:new Uint8Array(nv)}; const u=slots[s].used; let free=true; for(const i of m.at) if(u[at(i)]){ free=false; break; } if(free) break; }
      const S=slots[s]; m.at.forEach((i,j)=>{ const v=at(i); S.used[v]=k+1; mark[v]=k; for(let q=0;q<4;q++) S.a[4*v+q]=m.v[4*j+q]; });
      const st=ix.length; m.at.forEach(i=>{ const v=at(i); for(let j=cnt[v];j<cnt[v+1];j++){ const f=3*li[j],x=F.ix[f],y=F.ix[f+1],w=F.ix[f+2]; if(x===v&&mark[x]===k&&mark[y]===k&&mark[w]===k) ix.push(x,y,w); } });
      ms.push({s,st,n:ix.length-st,m}); });
    return F.sheet={slots,ix:Uint16Array.from(ix),ms}; }
  function touchAt(u){ const h=!figSrc&&hitL; if(!h||!(h.e>0)||h.e>.8) return gl.uniform4f(u.tap,0,0,0,0); const O=ctrNow(),R=rot(),q=[0,1,2].map(c=>h.T.reduce((a,v,i)=>a+h.b[i]*P[3*v+c],0)-O[c]);
    gl.uniform4f(u.tap,...[0,1,2].map(c=>R[c]*q[0]+R[3+c]*q[1]+R[6+c]*q[2]),h.e); gl.uniform3fv(u.tapc,new Float32Array(rgb(getComputedStyle(document.documentElement).getPropertyValue("--grad-a")||"#f26a00"))); }
  function drawMuscles(v,dk){ if(!layerOn()||!MC) return; if(!mprog){ mprog=gl.createProgram(); gl.attachShader(mprog,sh(gl.VERTEX_SHADER,MVS)); gl.attachShader(mprog,sh(gl.FRAGMENT_SHADER,MFS)); gl.linkProgram(mprog); ["PV","R","O","bc","eye","dk","col","q","z","df","bz","tap","tapc"].forEach(u=>{ MU_[u]=gl.getUniformLocation(mprog,u); }); ["p","n","m","a"].forEach(a=>{ MA[a]=gl.getAttribLocation(mprog,a); }); MB=null; }
    const ms=sheets().ms,K=packsOf(fineOf(mdl)); if(!K.nx) return; if(!MB||MB.of!==K){ if(MB) ["p","n","m","a","ix"].forEach(b=>gl.deleteBuffer(MB[b])); MB={of:K,p:gl.createBuffer(),n:gl.createBuffer(),m:gl.createBuffer(),a:gl.createBuffer(),ix:gl.createBuffer()}; gl.bindBuffer(gl.ARRAY_BUFFER,MB.a); gl.bufferData(gl.ARRAY_BUFFER,K.al,gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER,MB.m); gl.bufferData(gl.ARRAY_BUFFER,K.cl,gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,MB.ix); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,K.ix,gl.STATIC_DRAW); K.dirty=true; }
    if(K.dirty){ gl.bindBuffer(gl.ARRAY_BUFFER,MB.p); gl.bufferData(gl.ARRAY_BUFFER,K.p,gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER,MB.n); gl.bufferData(gl.ARRAY_BUFFER,K.nx,gl.DYNAMIC_DRAW); K.dirty=false; }
    gl.useProgram(mprog); gl.uniformMatrix4fv(MU_.PV,false,new Float32Array(v.PV)); gl.uniformMatrix3fv(MU_.R,false,new Float32Array(rot())); gl.uniform3fv(MU_.O,new Float32Array(ctrNow())); gl.uniform3fv(MU_.eye,new Float32Array(v.eye)); gl.uniform1f(MU_.dk,dk?1:0);
    touchAt(MU_); gl.uniform3fv(MU_.bc,new Float32Array(rgb(getComputedStyle(document.documentElement).getPropertyValue("--av-base")||"#c9c9d0")));
    [["p",3],["n",3],["m",4],["a",1]].forEach(([a,z])=>{ gl.bindBuffer(gl.ARRAY_BUFFER,MB[a]); gl.enableVertexAttribArray(MA[a]); gl.vertexAttribPointer(MA[a],z,gl.FLOAT,false,0,0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,MB.ix); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
    const FL=fineOf(mdl).fl,ml=FL&&FL.ml; ms.forEach((e,k)=>{ const m=e.m,[st,n]=K.runs[k],ln=ml?ml[k]:lean; if(!n) return;
      gl.uniform4fv(MU_.col,MC[k]); gl.uniform1f(MU_.df,m.grp==="Core"?Math.pow(ln,1.6):ln); gl.uniform1f(MU_.bz,.1+.3*k/ms.length);   // the belly's fat hides its muscles first; bz: a muscle on top wins over the one under it
      gl.uniform4f(MU_.q,FASC,m.pen||0,m.o||.05,m.i||.05); gl.uniform4f(MU_.z,m.L,Math.max(2,Math.round(m.W/FASC)),m.k*1.37,m.ten?1:m.box?2:0); gl.drawElements(gl.TRIANGLES,n,gl.UNSIGNED_SHORT,2*st); });
    gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.disableVertexAttribArray(MA.m); gl.disableVertexAttribArray(MA.a); }
  // ---- the fat under the skin, as tissue: lobules about a centimetre across, packed between thin septa, and where the layer
  // is thick the larger, looser lobes of the deep fat showing through as broader swells. It lies between the muscles and the
  // skin: the muscles sink by what the layer needs, the skin stays where it was, so the outline is the measured one. The
  // pattern is a packing of rounded cells in the space of the rest pose, cut by the skin (cell: the eight nearest centres,
  // each a dome, the creases between them the septa), so it moves with the skin and grows with the layer. The more fat at a place, the more it covers ----
  const FATD={lo:.35,sink:.6,max:2,tone:[1.,.78,.42],mix:.74,see:[.66,.7,3.2],view:[.97,.05,.6]};
  let fatV=false,leanB=null;   // fatV: the layer shown in full (the Adjust page about it); leanB: {f: fat %, w: a woman}
  const leanAt=(f,w)=>1-.92*Math.pow(Math.max(0,Math.min(1,(f-(w?14:7))/(w?26:25))),.8);
  function onFine(F,src,n0){ const o=new Float32Array(F.nv),n=mdl.n; for(let v=0;v<n0;v++) o[v]=src[v]; for(let i=0;i<F.ea.length;i++) o[n+i]=(o[F.ea[i]]+o[F.eb[i]])/2; return o; }
  // for the drawn points: the thickness, how deep the muscles lie, how definite they are (l; k, kc: their height for it, the
  // belly's on its own), and each muscle's mean definition
  function fatFine(F){ if(!FATL) return null; if(F.fl&&F.fl.of===FATL&&F.fl.lean===lean) return F.fl; const n0=FATL.t.length,hd=data.bi.Head,t=onFine(F,FATL.t.map((x,v)=>mdl.wi[4*v]===hd?0:x),n0),e=new Float32Array(F.nv),kk=H/175; for(let v=0;v<F.nv;v++) e[v]=Math.min(FATD.max*kk,Math.max(0,t[v]-FATD.lo)*FATD.sink);
    const o={of:FATL,lean,t,e,l:null,k:null,kc:null,ml:null}; if(FATL.q&&leanB){ const l=o.l=onFine(F,FATL.q.map(q=>leanAt(leanB.f*q,leanB.w)),n0); o.k=l.map(x=>Math.pow(x,.75)*kk); o.kc=l.map(x=>Math.pow(x,1.2)*kk); }
    if(o.l&&F.pk){ const K=F.pk; o.ml=K.runs.map(([,n,o0,nc,nl])=>{ if(!n) return lean; let s=0,c=0; for(let p=o0;p<o0+(nc+1)*(nl+1);p++){ const q=3*p; s+=K.tb[q]*o.l[K.tv[q]]+K.tb[q+1]*o.l[K.tv[q+1]]+K.tb[q+2]*o.l[K.tv[q+2]]; c++; } return s/c; }); }
    return F.fl=o; }
  const DVS="attribute vec3 p;attribute vec3 n;attribute vec3 r;attribute vec2 t;uniform mat4 PV;uniform mat3 R;uniform vec3 O;uniform vec3 eye;uniform float bz;varying vec3 vn;varying vec3 vw;varying vec3 vr;varying vec2 vt;invariant gl_Position;void main(){vt=t;vr=r;vw=R*(p-O);vn=R*n;gl_Position=PV*vec4(vw,1.0);vec4 q=PV*vec4(vw+normalize(eye-vw)*bz,1.0);gl_Position.z=q.z/q.w*gl_Position.w;}";
  const DFS="#extension GL_OES_standard_derivatives : enable\n"+HP+"varying vec3 vn;varying vec3 vw;varying vec3 vr;varying vec2 vt;uniform vec3 bc;uniform vec3 fc;uniform vec4 op;uniform vec4 hl;"+LIT+`
    vec4 hash(vec3 p){ vec4 q=fract(p.xyzx*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
    // g: the slope of the domes (in cells), s: 1 in a septum, i: the lobule's own tone
    void cell(vec3 r,out vec3 g,out float s,out float i){ vec3 b=floor(r-.5); g=vec3(0.); i=0.; float W=0.,m=0.; for(int x=0;x<2;x++) for(int y=0;y<2;y++) for(int z=0;z<2;z++){ vec3 c=b+vec3(float(x),float(y),float(z)); vec4 h=hash(c+31.); vec3 d=r-(c+.18+.64*h.xyz); float w=exp(-12.*dot(d,d)); g-=w*d; W+=w; m=max(m,w); i+=w*h.w; } g/=W; i/=W; s=1.-smoothstep(.42,.9,m/W); }
    void main(){ float a=op.x*op.w*smoothstep(op.y,op.z,vt.x); if(a<.012) discard;
      vec3 N=normalize(vn),V=normalize(eye-vw),dx=dFdx(vw),dy=dFdy(vw); if(dot(N,V)<-.45) N=-N; vec3 R1=cross(dy,N),R2=cross(N,dx); float dt=dot(dx,R1); dt=abs(dt)<1e-9?1e-9:dt;
      float px=length(fwidth(vr)),big=smoothstep(.9,2.8,vt.x),fine=1.-smoothstep(.12,.42,px),far=1.-.55*smoothstep(.12,.5,px); vec3 g1,g2; float s1,s2,id,i2; cell(vr/1.15,g1,s1,id); cell(vr/2.9+7.3,g2,s2,i2); s1*=fine;
      vec3 G=(1.5*fine*g1+.75*big*far*g2)*(op.x>.9?1.:.6),gx=(dFdx(vr.x)*R1+dFdy(vr.x)*R2)/dt,gy=(dFdx(vr.y)*R1+dFdy(vr.y)*R2)/dt,gz=(dFdx(vr.z)*R1+dFdy(vr.z)*R2)/dt,g=G.x*gx+G.y*gy+G.z*gz; float l=length(g); if(l>1.4) g*=1.4/l;
      vec3 c=mix(bc,fc,hl.w)*(1.04+.16*(id-.5)*fine+.08*big*(i2-.5)); c=mix(c,hl.rgb,.8*vt.y); c=mix(c,bc*1.06,.3*s1*(1.-.8*vt.y)); c*=(1.-.2*s1)*(1.-.1*s2*big);
      gl_FragColor=vec4(touched(lit(c,normalize(N+g),vw,.34),vw),1.)*a; }`;
  let dprog=null,DU={},DA={},DB=null,fspot=null,fsDirty=false;
  function drawFat(v,dk){ if(!layerOn()||!FATL||skinT<.001) return; const F=fineOf(mdl),K=packsOf(F).skin,L=F.fl; if(!L||!K.p) return; const fade=(1-ss01((skinT-.8)/.19))*ss01(skinT/.2); if(fade<.01) return;
    if(!dprog){ dprog=gl.createProgram(); gl.attachShader(dprog,sh(gl.VERTEX_SHADER,DVS)); gl.attachShader(dprog,sh(gl.FRAGMENT_SHADER,DFS)); gl.linkProgram(dprog); ["PV","R","O","bc","fc","eye","dk","op","hl","bz","tap","tapc"].forEach(u=>{ DU[u]=gl.getUniformLocation(dprog,u); }); ["p","n","r","t"].forEach(a=>{ DA[a]=gl.getAttribLocation(dprog,a); }); DB=null; }
    if(!DB||DB.of!==K){ if(DB) ["p","n","r","t","ix"].forEach(b=>gl.deleteBuffer(DB[b])); DB={of:K,fl:null}; ["p","n","r","t","ix"].forEach(b=>{ DB[b]=gl.createBuffer(); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,DB.ix); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,K.ix,gl.STATIC_DRAW); }
    if(DB.pv!==K.ver){ DB.pv=K.ver; gl.bindBuffer(gl.ARRAY_BUFFER,DB.p); gl.bufferData(gl.ARRAY_BUFFER,K.p,gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER,DB.n); gl.bufferData(gl.ARRAY_BUFFER,K.n,gl.DYNAMIC_DRAW); }
    if(DB.fl!==L||fsDirty){ DB.fl=L; fsDirty=false; const t=new Float32Array(2*F.nv),k=175/H; for(let i=0;i<F.nv;i++){ t[2*i]=L.t[i]*k; t[2*i+1]=fspot?fspot[i]:0; } gl.bindBuffer(gl.ARRAY_BUFFER,DB.t); gl.bufferData(gl.ARRAY_BUFFER,t,gl.DYNAMIC_DRAW);
      const n=mdl.n,r=new Float32Array(3*F.nv); for(let i=0;i<3*n;i++) r[i]=Q[i]*k; for(let i=0;i<F.ea.length;i++) for(let c=0;c<3;c++) r[3*(n+i)+c]=(r[3*F.ea[i]+c]+r[3*F.eb[i]+c])/2; gl.bindBuffer(gl.ARRAY_BUFFER,DB.r); gl.bufferData(gl.ARRAY_BUFFER,r,gl.DYNAMIC_DRAW); }
    const cs=getComputedStyle(document.documentElement),bc=rgb(cs.getPropertyValue("--av-base")||"#c9c9d0"),lm=(bc[0]+bc[1]+bc[2])/3/.8,O=fatV?FATD.view:FATD.see;
    gl.useProgram(dprog); gl.uniformMatrix4fv(DU.PV,false,new Float32Array(v.PV)); gl.uniformMatrix3fv(DU.R,false,new Float32Array(rot())); gl.uniform3fv(DU.O,new Float32Array(ctrNow())); gl.uniform3fv(DU.eye,new Float32Array(v.eye)); gl.uniform1f(DU.dk,dk?1:0); gl.uniform1f(DU.bz,SKIN.bz-.02); touchAt(DU);
    gl.uniform3fv(DU.bc,new Float32Array(bc)); gl.uniform3fv(DU.fc,new Float32Array(FATD.tone.map(x=>Math.min(1,x*lm)))); gl.uniform4f(DU.op,O[0],O[1],O[2],fade); gl.uniform4f(DU.hl,...rgb(cs.getPropertyValue("--grad-a")||"#f26a00"),FATD.mix);
    [["p",3],["n",3],["r",3],["t",2]].forEach(([a,z])=>{ gl.bindBuffer(gl.ARRAY_BUFFER,DB[a]); gl.enableVertexAttribArray(DA[a]); gl.vertexAttribPointer(DA[a],z,gl.FLOAT,false,0,0); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,DB.ix);
    gl.colorMask(false,false,false,false); gl.drawElements(gl.TRIANGLES,K.ix.length,gl.UNSIGNED_SHORT,0); gl.colorMask(true,true,true,true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL); gl.drawElements(gl.TRIANGLES,K.ix.length,gl.UNSIGNED_SHORT,0); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); ["r","t"].forEach(a=>gl.disableVertexAttribArray(DA[a])); }
  // ---- the skin over the muscles: a thin grey sheet one looks through, clearest where it faces the eye and closing toward the
  // outline. Its depth goes down first, so only the layer nearest the eye is drawn and an arm before the chest does not double ----
  const SVS="attribute vec3 p;attribute vec3 n;attribute vec3 c;varying vec3 vc;attribute float a;uniform mat4 PV;uniform mat3 R;uniform vec3 O;uniform vec3 eye;uniform float bz;varying vec3 vn;varying vec3 vw;varying float va;invariant gl_Position;void main(){va=a;vc=c;vw=R*(p-O);vn=R*n;gl_Position=PV*vec4(vw,1.0);vec4 q=PV*vec4(vw+normalize(eye-vw)*bz,1.0);gl_Position.z=q.z/q.w*gl_Position.w;}";
  const SFS=HP+"varying vec3 vn;varying vec3 vw;varying float va;varying vec3 vc;uniform vec3 bc;uniform vec4 op;"+LIT+"void main(){if(va<.02)discard;vec3 N=normalize(vn),V=normalize(eye-vw);float e=pow(1.-clamp(abs(dot(N,V)),0.,1.),2.2),k=va*mix(op.x,op.y,e);vec3 c=touched(lit(mix(bc,vc,op.w),N,vw,0.),vw),K=normalize(vec3(-.62,.66,.46));float g=op.z*va*.16*pow(max(dot(N,normalize(K+V)),0.),22.);gl_FragColor=vec4(c*k+g,min(1.,k+g));}";
  // how transparent the person wants the skin: 0 solid, SKIN.std as designed, 1 no skin. Toward solid the muscles' colours
  // and the hollows between them, which it hides, come onto the skin itself (skinSolid: how much of them; SC: its colours)
  let skinT=SKIN.std,SC=null,scDirty=false; const skinSolid=()=>Math.max(0,1-skinT/SKIN.std);
  const skinOp=()=>{ const s=skinSolid(),f=(SKIN.op+SKIN.fat*(1-lean))*(fatV?.5+.5*s:1),u=Math.min(1,(1-skinT)/(1-SKIN.std)); return s>0?[f+(1-f)*s,SKIN.rim+(1-SKIN.rim)*s,1]:[f*u,SKIN.rim*u,u]; };
  function setSkin(t){ t=Math.max(0,Math.min(1,t)); if(t===skinT) return; const was=skinSolid(); skinT=t; if(gl&&part){ if(!was!==!skinSolid()){ C=colors(); upC(); } kick(); } }
  let sprog=null,SU={},SA={},SB=null;
  function drawSkin(v,dk){ if(!layerOn()||!MC||skinT>=.999) return; const K=packsOf(fineOf(mdl)).skin; if(!K.dirty&&!SB) return; if(!sprog){ sprog=gl.createProgram(); gl.attachShader(sprog,sh(gl.VERTEX_SHADER,SVS)); gl.attachShader(sprog,sh(gl.FRAGMENT_SHADER,SFS)); gl.linkProgram(sprog); ["PV","R","O","bc","eye","dk","op","bz","tap","tapc"].forEach(u=>{ SU[u]=gl.getUniformLocation(sprog,u); }); ["p","n","a","c"].forEach(a=>{ SA[a]=gl.getAttribLocation(sprog,a); }); SB=null; }
    if(!SB||SB.of!==K){ if(SB) ["p","n","a","c","ix"].forEach(b=>gl.deleteBuffer(SB[b])); SB={of:K}; ["p","n","a","c","ix"].forEach(b=>{ SB[b]=gl.createBuffer(); }); scDirty=true; K.adirty=true; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,SB.ix); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,K.ix,gl.STATIC_DRAW); K.dirty=true; }
    if(K.dirty){ gl.bindBuffer(gl.ARRAY_BUFFER,SB.p); gl.bufferData(gl.ARRAY_BUFFER,K.p,gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER,SB.n); gl.bufferData(gl.ARRAY_BUFFER,K.n,gl.DYNAMIC_DRAW); K.dirty=false; }
    if(K.adirty){ gl.bindBuffer(gl.ARRAY_BUFFER,SB.a); gl.bufferData(gl.ARRAY_BUFFER,FATL&&K.a2||K.a,gl.DYNAMIC_DRAW); K.adirty=false; }
    if(scDirty){ gl.bindBuffer(gl.ARRAY_BUFFER,SB.c); gl.bufferData(gl.ARRAY_BUFFER,SC||new Float32Array(K.p.length),gl.DYNAMIC_DRAW); scDirty=false; }
    gl.useProgram(sprog); gl.uniformMatrix4fv(SU.PV,false,new Float32Array(v.PV)); gl.uniformMatrix3fv(SU.R,false,new Float32Array(rot())); gl.uniform3fv(SU.O,new Float32Array(ctrNow())); gl.uniform3fv(SU.eye,new Float32Array(v.eye)); gl.uniform1f(SU.dk,dk?1:0); gl.uniform1f(SU.bz,SKIN.bz);
    touchAt(SU); gl.uniform3fv(SU.bc,new Float32Array(rgb(getComputedStyle(document.documentElement).getPropertyValue("--av-base")||"#c9c9d0"))); gl.uniform4f(SU.op,...skinOp(),SC?skinSolid():0);
    [["p",3],["n",3],["a",1],["c",3]].forEach(([a,z])=>{ gl.bindBuffer(gl.ARRAY_BUFFER,SB[a]); gl.enableVertexAttribArray(SA[a]); gl.vertexAttribPointer(SA[a],z,gl.FLOAT,false,0,0); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,SB.ix);
    gl.colorMask(false,false,false,false); gl.drawElements(gl.TRIANGLES,K.ix.length,gl.UNSIGNED_SHORT,0); gl.colorMask(true,true,true,true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL); gl.drawElements(gl.TRIANGLES,K.ix.length,gl.UNSIGNED_SHORT,0); gl.disable(gl.BLEND); gl.depthFunc(gl.LESS); gl.disableVertexAttribArray(SA.a); gl.disableVertexAttribArray(SA.c); }
  let lostCv=null; const gone=()=>!!gl&&gl.isContextLost();   // lostCv: the canvas whose context went while it was on show
  function sh(type,src){ const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s); if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function init(canvas){ const g=canvas.getContext("webgl",{antialias:true,alpha:true,premultipliedAlpha:true})||canvas.getContext("experimental-webgl"); if(!g) return false; gl=g; cv=canvas; SH=null; pprog=null; mprog=null; MB=null; sprog=null; SB=null; dprog=null; DB=null; derivs=!!g.getExtension("OES_standard_derivatives"); B.ix=null;   // a new context: the equipment's shader is built again on it
    prog=gl.createProgram(); gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS)); gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS)); gl.linkProgram(prog); gl.useProgram(prog);
    ["PV","R","O","bc","eye","dk","tap","tapc"].forEach(u=>{ U[u]=gl.getUniformLocation(prog,u); }); ["p","n","c","gf"].forEach(a=>{ A[a]=gl.getAttribLocation(prog,a); B[a]=gl.createBuffer(); }); gl.enable(gl.DEPTH_TEST); return true; }
  function upload(name,arr){ gl.bindBuffer(gl.ARRAY_BUFFER,B[name]); gl.bufferData(gl.ARRAY_BUFFER,arr,gl.DYNAMIC_DRAW); }
  const upC=()=>{ if(!gl) return; upload("c",C); upload("gf",GF); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,B.ix||(B.ix=gl.createBuffer())); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,fineOf(mdl).ix,gl.STATIC_DRAW); };
  function rot(){ const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch); return [cy,sp*sy,-cp*sy, 0,cp,sp, sy,-sp*cy,cp*cy]; }
  // zm: 1 the whole body, about .2 the face; the centre moves up to the head with it
  // (room: the picture steps back while a movement reaches higher or wider than a standing body, 0 … 1 eased)
  let room={y:0,r:0};
  function roomStep(dt){ const p=idl.pose,g=p&&p.room&&p.end-p.e>.5?p.room:p&&p.fight&&p.end-p.e>.6&&(p.name==="combo"?[]:ROUNDS[p.name]||["kick"]).some(n=>/kick|teep/i.test(n))?[0,.76*H*Math.abs(Math.sin(yaw+p.turn*R3))]:[0,0],k=1-Math.exp(-dt*7); room.y+=(Math.max(0,g[0]-(ctr[1]+H*.57))-room.y)*k; room.r+=(Math.max(0,g[1]-RW)-room.r)*k; }
  function ctrNow(){ if(figVB) return figVB.c.map(x=>x*figK); if(zm>=.999||!J0) return room.y>.05?[ctr[0],ctr[1]+room.y/2,ctr[2]]:ctr; const hy=J0[3*data.bi.Head+1]+.035*H,u=Math.min(1,(1-zm)/.8); return [0,ctr[1]+(hy-ctr[1])*u,0]; }
  function view(){ const w=cv.clientWidth||300,h=cv.clientHeight||300,asp=w/h,tf=Math.tan(14*Math.PI/180),f=1/tf,fit=figVB&&FITP&&FITP.src===figSrc?fitView(asp,f):null,dist=fit?fit.D:figVB?Math.max(figVB.h[1]*1.1/tf,Math.hypot(figVB.h[0],figVB.h[2])*1.08/(tf*asp))*figK:Math.max((H*.585+room.y/2)/tf+room.r*.95,(RW+room.r)*1.08/(tf*asp))*zm,n=dist*.3,fa=dist*2;
    const P4=[f/asp,0,0,0, 0,f,0,0, 0,0,(fa+n)/(n-fa),-1, 0,0,2*fa*n/(n-fa),0], M=new Array(16);
    for(let c=0;c<4;c++) for(let r=0;r<4;r++) M[c*4+r]=P4[c*4+r]+(c===3?-dist*P4[8+r]-(fit?fit.ox*P4[r]+fit.oy*P4[4+r]:0):0);
    for(let c=0;c<4;c++){ M[4*c]=vz.z*M[4*c]+vz.x*M[4*c+3]; M[4*c+1]=vz.z*M[4*c+1]+vz.y*M[4*c+3]; }
    return {PV:M,eye:[fit?fit.ox:0,fit?fit.oy:0,dist],dist,f,asp}; }
  // the person's zoom: the picture enlarged z times (1 to ZMAX) and moved by x, y (half cards, so the card is always filled);
  // the eye stays where it is, as with a longer lens. zbtn is the button that shows it: 1× > 2× > 4× and back
  const ZMAX=4; let vz={z:1,x:0,y:0},vzTo=null,zbtn=null;
  const zfit=v=>{ const z=Math.max(1,Math.min(ZMAX,v.z)),m=z-1; return {z,x:Math.max(-m,Math.min(m,v.x)),y:Math.max(-m,Math.min(m,v.y))}; };
  const zlabel=(b,z)=>{ if(!b) return; const t=(Math.round(z*10)/10)+"×"; if(b.textContent===t) return; b.textContent=t; b.classList.toggle("on",z>1.01); b.setAttribute("aria-label","Zoom "+t+". Tap for "+znext(z)+"×"); };
  const znext=z=>z<1.01?2:Math.abs(z-2)<.01?ZMAX:1;
  function zset(v,ease){ v=zfit(v); if(ease&&!reduce()) vzTo=v; else { vz=v; vzTo=null; } if(cv&&zoomed.has(cv)) cv.style.touchAction=v.z>1?"none":""; zlabel(zbtn,v.z); kick(); }
  const zoomed=new WeakSet();   // the canvases that can be zoomed
  // two fingers on el (or a trackpad's pinch, or the wheel with Ctrl) zoom about the point between them and move the picture
  // with them. o: get() and set(view), on() whether it may; returns whether a pinch has just been going on
  function pinch(el,o){ const pts=new Map(); let s0=null,t1=-1e9,g0=null;
    const at=e=>{ const r=el.getBoundingClientRect(); return [2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height,e.clientX,e.clientY]; };
    const pair=()=>{ const [a,b]=[...pts.values()]; return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.max(20,Math.hypot(a[2]-b[2],a[3]-b[3]))}; };
    const about=(v,z,p,q)=>{ z=Math.max(1,Math.min(ZMAX,z)); return zfit({z,x:q.x-(p.x-v.x)/v.z*z,y:q.y-(p.y-v.y)/v.z*z}); };
    el.addEventListener("pointerdown",e=>{ if(!o.on()) return; if(e.isPrimary) pts.clear(); pts.set(e.pointerId,at(e)); if(pts.size===2){ s0={p:pair(),v:o.get()}; pts.forEach((_,id)=>{ try{ el.setPointerCapture(id); }catch(_){} }); } });
    el.addEventListener("pointermove",e=>{ if(!pts.has(e.pointerId)) return; pts.set(e.pointerId,at(e)); if(s0&&pts.size===2){ const q=pair(); t1=performance.now(); o.set(about(s0.v,s0.v.z*q.d/s0.p.d,s0.p,q)); } });
    const up=e=>{ pts.delete(e.pointerId); if(s0){ s0=null; t1=performance.now(); } }; el.addEventListener("pointerup",up); el.addEventListener("pointercancel",up);
    el.addEventListener("touchmove",e=>{ if(e.cancelable&&o.on()&&(e.touches.length>1||o.get().z>1)) e.preventDefault(); },{passive:false});   // the page must not scroll along
    el.addEventListener("wheel",e=>{ if(!e.ctrlKey||!o.on()) return; e.preventDefault(); const p=at(e),q={x:p[0],y:p[1]},v=o.get(); o.set(about(v,v.z*Math.exp(-Math.max(-40,Math.min(40,e.deltaY))*.012),q,q)); },{passive:false});
    el.addEventListener("gesturestart",e=>{ g0=!pts.size&&o.on()?o.get():null; });   // Safari's own event for a trackpad's pinch (fingers on glass come as pointers)
    el.addEventListener("gesturechange",e=>{ if(!g0||pts.size) return; const p=at(e),q={x:p[0],y:p[1]}; o.set(about(g0,g0.z*e.scale,q,q)); });
    return ()=>s0!==null||performance.now()-t1<350; }
  // a movement's camera: far enough back, and centred, so that everything the rep puts on screen (FITP: the body's joints
  // and the equipment at points round the rep, each with its radius) stays inside the card from the side it is seen from
  let FITP=null,fitK="",fitV=null;
  function fitView(asp,f){ const key=[yaw.toFixed(3),pitch.toFixed(3),asp.toFixed(3),FITP.id].join(); if(key===fitK) return fitV; const m=rot(),O=figVB.c.map(x=>x*figK),mx=.93,my=.90;
    const Q2=FITP.map(([p,r,ax])=>{ const d0=sub(p,O),X=i=>m[i]*d0[0]+m[3+i]*d0[1]+m[6+i]*d0[2],e=i=>{ if(!ax) return r; const c=m[i]*ax[0]+m[3+i]*ax[1]+m[6+i]*ax[2]; return r*Math.sqrt(Math.max(0,1-c*c)); }; return [X(0),X(1),X(2)+e(2),e(0),e(1)]; });
    let D=300,ox=0,oy=0; for(let it=0;it<14;it++){ let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; Q2.forEach(([x,y,z,rx,ry])=>{ const g=f/Math.max(20,D-z); x0=Math.min(x0,(x-rx-ox)*g/asp); x1=Math.max(x1,(x+rx-ox)*g/asp); y0=Math.min(y0,(y-ry-oy)*g); y1=Math.max(y1,(y+ry-oy)*g); });
      ox+=(x0+x1)/2*D*asp/f; oy+=(y0+y1)/2*D/f; D*=.25+.75*Math.max((x1-x0)/2/mx,(y1-y0)/2/my); }
    fitK=key; return fitV={D,ox,oy}; }
  function draw(){ if(gone()) return; try{ paint(); }catch(e){ if(!gone()) throw e; } }   // the context can go between two calls: that frame is skipped
  function paint(){ if(!gl||!P||!cv.isConnected) return; const dpr=Math.min(2,window.devicePixelRatio||1),w=Math.round(cv.clientWidth*dpr),h=Math.round(cv.clientHeight*dpr); if(!w||!h) return;
    if(cv.width!==w||cv.height!==h){ cv.width=w; cv.height=h; }
    gl.viewport(0,0,w,h); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const v=view(),pm=figVB?propMesh():null,dk=isDark(); drawFloor(v,pm,dk,w,h); gl.useProgram(prog); gl.uniform3fv(U.eye,new Float32Array(v.eye)); gl.uniform1f(U.dk,dk?1:0); gl.uniformMatrix4fv(U.PV,false,new Float32Array(v.PV)); gl.uniformMatrix3fv(U.R,false,new Float32Array(rot())); gl.uniform3fv(U.O,new Float32Array(ctrNow()));
    ["p","n","c","gf"].forEach(a=>{ gl.bindBuffer(gl.ARRAY_BUFFER,B[a]); gl.enableVertexAttribArray(A[a]); gl.vertexAttribPointer(A[a],3,gl.FLOAT,false,0,0); });
    touchAt(U); gl.uniform3fv(U.bc,new Float32Array(rgb(getComputedStyle(document.documentElement).getPropertyValue("--av-base")||"#c9c9d0")));
    gl.disable(gl.CULL_FACE); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,B.ix); gl.drawElements(gl.TRIANGLES,FINE.ix.length,gl.UNSIGNED_SHORT,0); drawMuscles(v,dk); drawFat(v,dk); drawSkin(v,dk); drawProps(v,pm,dk); }
  // the loop: 30 poses a second while the card is on screen; the first appearance turns the body in from the side
  function loop(now){ raf=0; let more=false;
    if(t0){ const k=Math.min(1,(now-t0)/1100),e=1-Math.pow(1-k,3); yaw=Y0-1.3*(1-e); if(k<1) more=true; else t0=0; }
    if(Math.abs(vyaw)>.0005){ yaw+=vyaw; vyaw*=.92; more=true; }
    if(Math.abs(zmTo-zm)>.002){ zm+=(zmTo-zm)*(reduce()?1:.16); more=true; } else if(zm!==zmTo){ zm=zmTo; }
    if(yawTo!=null){ let d=yawTo-yaw; d=Math.atan2(Math.sin(d),Math.cos(d)); if(Math.abs(d)<.003||reduce()){ yaw=yawTo; yawTo=null; } else { yaw+=d*.18; more=true; } }
    if(vzTo){ const d=Math.max(Math.abs(vzTo.z-vz.z),Math.abs(vzTo.x-vz.x),Math.abs(vzTo.y-vz.y)); if(d<.004){ vz=vzTo; vzTo=null; } else { ["z","x","y"].forEach(k=>{ vz[k]+=(vzTo[k]-vz[k])*.2; }); more=true; } }
    const live=visible&&!document.hidden&&!reduce()&&!frozen;
    // (standing, 30 poses a second; in a movement 60, on a device that works one out in under 7 ms)
    if(live&&now-lastPose>=1000/((figSrc||idl&&idl.pose)&&poseMs<7?60:FPS)-2){ const dt=Math.min(.1,(now-(lastPose||now))/1000),t1=performance.now(); clock+=dt; idleStep(dt); lastPose=now; pose(clock); poseMs+=(performance.now()-t1-poseMs)*.1; }
    if(!live) lastPose=0;
    draw(); if(more||live) raf=requestAnimationFrame(loop); }
  const kick=()=>{ if(!raf) raf=requestAnimationFrame(loop); };
  // ---- picking: a ray from the camera against every drawn triangle (Möller–Trumbore); the head counts as the head, the neck as the Neck ----
  // the muscle drawn at a point of a triangle (u, vv: the shares of its second and third corner): the topmost sheet there that
  // belongs to a group, as {g: the group's number, id: the single muscle}
  function muscleAt(f,u,vv){ if(!layerOn()||f>=(mdl.base0||mdl).nt) return null; const sh_=sheets(),F=fineOf(mdl),w=1-u-vv,j=w>=.5?0:u>=.5?1:vv>=.5?2:3,b=j===0?[2*w-1,2*u,2*vv]:j===1?[2*w,2*u-1,2*vv]:j===2?[2*w,2*u,2*vv-1]:[1-2*vv,1-2*w,1-2*u],t=[0,1,2].map(k=>F.ix[12*f+3*j+k]);
    for(let k=sh_.ms.length-1;k>=0;k--){ const e=sh_.ms[k],S=sh_.slots[e.s],r=NAMES.indexOf(e.m.grp); if(r<1&&!e.m.head||!t.every(v=>S.used[v]===k+1)) continue; const at=q=>t.reduce((a,v,i)=>a+b[i]*S.a[4*v+q],0),c=at(0)/2048,l=at(1)/2048,W=Math.max(.5,at(2)/10); if(Math.min(c,1-c)*W>-.3&&Math.min(l,1-l)*e.m.L>-.2) return {g:Math.max(0,r),id:e.m.head||e.m.grp}; }
    return null; }
  let lastMus=null;
  // a tap that lands between two muscles (on the breastbone, along the midline) takes the one right beside it
  function pickAt(x,y){ const g=pickOne(x,y); if(g!==0) return g; const t0=lastTri,m0=lastMus,b0=lastBar; for(const d of [3,-3]){ const q=pickOne(x+d,y); if(q>0&&q!==HEAD) return q; } lastTri=t0; lastMus=m0; lastBar=b0; return g; }
  function pickOne(x,y){ lastTri=-1; lastMus=null; let lu=0,lv=0; const v=view(),w=cv.clientWidth,h=cv.clientHeight,dx=(2*x/w-1-vz.x)/vz.z*v.asp/v.f,dy=(1-2*y/h-vz.y)/vz.z/v.f,Rm=rot(),W=new Float32Array(3*nDraw);
    const C0=ctrNow(); for(let i=0;i<nDraw;i++){ const q=3*mdl.tri[i],a=P[q]-C0[0],b=P[q+1]-C0[1],c=P[q+2]-C0[2]; W[3*i]=Rm[0]*a+Rm[3]*b+Rm[6]*c; W[3*i+1]=Rm[1]*a+Rm[4]*b+Rm[7]*c; W[3*i+2]=Rm[2]*a+Rm[5]*b+Rm[8]*c; }
    const oz=v.dist; let best=1e9,hit=-1;
    for(let i=0;i<nDraw;i+=3){ const a=3*i,b=3*i+3,c=3*i+6,e1x=W[b]-W[a],e1y=W[b+1]-W[a+1],e1z=W[b+2]-W[a+2],e2x=W[c]-W[a],e2y=W[c+1]-W[a+1],e2z=W[c+2]-W[a+2];
      const px=dy*e2z+e2y,py=-e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz; if(Math.abs(det)<1e-9) continue;   // p = D × e2 with D = (dx, dy, −1)
      const inv=1/det,sx=-W[a],sy=-W[a+1],sz=oz-W[a+2],u=(sx*px+sy*py+sz*pz)*inv; if(u<-1e-5||u>1+1e-5) continue;   // a little slack, so a ray along a shared edge can't slip through
      const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,vv=(dx*qx+dy*qy-qz)*inv; if(vv<-1e-5||u+vv>1+1e-5) continue;
      const tt=(e2x*qx+e2y*qy+e2z*qz)*inv; if(tt>0&&tt<best){ best=tt; lastTri=i/3; lu=u; lv=vv; lastBar=[1-u-vv,u,vv]; if(part.code[i]===HEAD) hit=HEAD; else { const f=i/3,w0=1-u-vv,S_=part.st,sv=w0*S_[2*i]+u*S_[2*i+2]+vv*S_[2*i+4],tv=w0*S_[2*i+1]+u*S_[2*i+3]+vv*S_[2*i+5]; hit=mdl.quad[4*f+(tv>=0?(sv>=0?0:1):(sv>=0?2:3))]; } } }
    if(lastTri>=0&&hit!==HEAD&&!mdl.part[mdl.tri[3*lastTri]]){ lastMus=muscleAt(lastTri,lu,lv); if(lastMus) hit=lastMus.g; }
    return hit; }
  // ---- a tap: the spot itself answers at once (the skin gives way under the finger and rings out in a small wave, the
  // muscle there tenses, and whatever was touched gives way along the poke: a hand from the wrist, elbow and shoulder, the
  // trunk from every joint of the spine below the spot, so off the middle it twists, a hip sways, a foot is drawn up), the
  // head looks at it; then, unless the body stands still to be looked at, it does what the muscle is for ----
  const MOVE={Chest:"pushups","Front Delts":"press","Side Delts":"raises","Rear Delts":"fly","Upper Back":"fly",Lats:"pulldown","Lower Back":"hinge",Neck:"neck",Biceps:"curls",Triceps:"extension",Forearms:"wrists",Core:"crunch",Glutes:"kickback","Glute Med":"sideLeg",Quads:"squatJump",Adductors:"sideLunge",Hamstrings:"airplane",Calves:"calfHops"},
    OTHER={head:"headspin",foot:"toprock",hand:["jab","cross","hook"],shin:["check","knee"]};
  function poke(hit){ if(reduce()||!data||!idl||figSrc) return null; local(); kick(); if(!hitL) return null; const m=hit>0&&hit!==HEAD?MOVE[NAMES[hit]]:OTHER[hitL.zone]; return m&&perform(m)?m:null; }
  // a movement asked for: at once from standing, a pose or a round (a hop takes the feet to where it starts); from the
  // floor or upside down the way back onto the feet comes first
  function perform(m){ const I=idl,p=I&&I.pose; if(!I||calm||vz.z>1.01||reduce()||figSrc) return false; const go=()=>{ if(Array.isArray(m)) startFight("combo",0,m); else startAct(m,!!I.pose||I.step>=0); };
    if(p&&(p.name===m&&!p.gone||I.next&&I.next.m===m)) return true;
    if(p&&(Array.isArray(m)||p.act&&!onFeet(p.act(p.e)))){ I.next={m,go}; letGo(p); } else { I.next=null; go(); } return true; }
  const DENT=9;   // how far from the finger the skin moves, cm
  function local(){ if(lastTri<0||!mdl||!idl||!S0) return; const s=H/170,T=[0,1,2].map(i=>mdl.tri[3*lastTri+i]),b=lastBar,q=[0,1,2].map(c=>T.reduce((a,v,i)=>a+b[i]*Q[3*v+c],0)),v=T[b.indexOf(Math.max(...b))],k=mdl.wi[4*v],nm=data.names[k],Rm=rot(),bi=data.bi;
    const m=nm.match(/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_.*([lr])$/),lg=nm.match(/^(thigh|calf|foot|ball)_([lr])/);
    // below the hip crease it is a leg whatever bone carries it (the top of the thigh is weighted to the pelvis)
    const low=!m&&Q[3*v+1]<jp(J0,bi.thigh_l)[1]+2,kind=m?"arm":(lg||low)?"leg":/^(Head|neck_01)$/.test(nm)?"head":"trunk",side=(m||lg||[])[2]||(q[0]>=0?"l":"r");
    const zone=m?(m[1]==="upperarm"?"arm":m[1]==="lowerarm"?"forearm":"hand"):lg&&lg[1]!=="thigh"?(lg[1]==="calf"?"shin":"foot"):kind==="leg"?"thigh":kind==="head"?"head":/^clavicle/.test(nm)&&Math.abs(q[0])>.72*Math.abs(jp(J0,bi.upperarm_l)[0])?"shoulder":nm==="pelvis"||nm==="root"?"hip":"trunk";
    // the skin round the spot, by the way along the surface (a hand beside the thigh is not touched with it)
    const {off,li}=NB,D=new Map(),R=DENT*s,at=u=>[Q[3*u],Q[3*u+1],Q[3*u+2]]; let ring=[]; T.forEach(u=>{ const d=len(sub(at(u),q)); D.set(u,d); ring.push(u); });
    while(ring.length){ const nx=new Set(); ring.forEach(u=>{ for(let i=off[u];i<off[u+1];i++){ const w=li[i],d=D.get(u)+len(sub(at(w),at(u))); if(d<R&&!(D.get(w)<=d+1e-6)){ D.set(w,d); nx.add(w); } } }); ring=[...nx]; }
    WELD.forEach(g=>{ let d=1e9; for(const u of g) if(D.has(u)) d=Math.min(d,D.get(u)); if(d<1e9) for(const u of g) D.set(u,d); });
    let n=[0,1,2].map(c=>T.reduce((a,u,i)=>a+b[i]*N[3*u+c],0)); n=nrm(n); const Bn={arm:1.4,forearm:1,hand:.3,shin:.9,foot:.3,thigh:2.1,head:.4,shoulder:1.4,hip:2.4,trunk:2.2}[zone]*s*(1.3-.45*lean);
    // the muscle's own side tenses with it
    const fx=FLEX&&{Chest:"chest",Lats:"lats",Biceps:"arms",Triceps:"arms",Forearms:"forearm",Quads:"quads",Calves:"calf","Front Delts":"delt","Side Delts":"delt","Rear Delts":"delt"}[lastMus?NAMES[lastMus.g]:""],tw=[]; if(fx) for(let u=0,o=FLEX[fx];u<mdl.n;u++) if((o[3*u]||o[3*u+1]||o[3*u+2])&&(Q[3*u]>=0)===(q[0]>=0)) tw.push(u);
    hitL={start:clock,e:0,kind,side,zone,v,T,b,q,k,d:[-Rm[2],-Rm[5],-Rm[8]],near:[...D],into:qrot(qcon(S0.R[k]),n.map(x=>-x)),amp:Bn,fx,tw};
    const hd=jp(J0,bi.Head),r=sub(q,hd),yw=Math.atan2(r[0],Math.max(4,r[2]))*180/Math.PI,pt=Math.atan2(-r[1],Math.hypot(r[0],r[2]))*180/Math.PI;
    idl.lookTo=[Math.max(-55,Math.min(55,yw)),Math.max(-15,Math.min(32,pt))]; idl.lookHold=2.2; }
  // the skin at the spot: pressed in and back, and a ring running outward from it; and the tensed muscle
  function dent(S){ const h=hitL,e=h.e,s=H/170,o=qrot(S.R[h.k],h.into),t=e<.06?ss(e/.06):e<.1?1:Math.exp(-(e-.1)*6)*Math.cos((e-.1)*20);
    for(const [v,d] of h.near){ const r=d/s,x=e-r*.012,a=h.amp*ss((DENT-r)/DENT*1.6)*(t*Math.exp(-r*r/9)-(x>0?.3*Math.exp(-x*7)*Math.sin(x*26)*Math.exp(-r/6):0)); P[3*v]+=o[0]*a; P[3*v+1]+=o[1]*a; P[3*v+2]+=o[2]*a; }
    if(h.tw.length){ const w=1.2*(e<.12?ss(e/.12):Math.exp(-(e-.12)*3.5)*(.8+.2*Math.cos((e-.12)*38))),O=FLEX[h.fx]; for(const v of h.tw){ const r=qrot(S.R[mdl.wi[4*v]],[O[3*v]*w,O[3*v+1]*w,O[3*v+2]*w]); P[3*v]+=r[0]; P[3*v+1]+=r[1]; P[3*v+2]+=r[2]; } } }
  // what was touched gives way along the poke and springs back; returns how far the weight leaves a leg that was touched
  function recoil(S,time){ const h=hitL,e=h.e=time-h.start; h.sway=0; h.lift=0; if(e>1.5||e<0){ hitL=null; return 0; } const p=idl.pose; if(p&&p.act){ const v=p.act(p.e); if(!onFeet(v)) return 0; }
    const bi=data.bi,wv=x=>x<=0?0:x<.08?ss(x/.08):Math.exp(-(x-.08)*5)*Math.cos((x-.08)*9),w=wv(e),w2=wv(e-.05),sd=h.side,sx=sd==="l"?1:-1;
    // a joint turned so that the spot moves the way it was pushed; by how far off the joint it was hit
    const give=(n,A)=>{ const k=bi[n],c=S.X[k],r=sub(addv(S.X[h.k],qrot(S.R[h.k],sub(h.q,jp(J0,h.k)))),c),x=cross(r,h.d),l=len(x),m=len(r); if(l<1e-6||m<1e-6) return; turn(S,k,qaa(x.map(v=>v/l),A*Math.min(1,l/m*1.3)),c); };
    if(h.kind==="arm"){ const inw=Math.max(0,-sx*dot(h.d,qrot(S.R[bi.spine_03],[1,0,0]))),free=1-.85*inw,bend=(A)=>turn(S,bi["lowerarm_"+sd],qaa(qrot(S.R[bi["upperarm_"+sd]],hingeAxis(sd)),A),S.X[bi["lowerarm_"+sd]]);   // (an arm pushed toward the body has nowhere to go: the trunk leans with it)
      give("spine_02",2+5*inw*w); give("clavicle_"+sd,3*w*free); give("upperarm_"+sd,(h.zone==="arm"?15:11)*w*free); if(h.zone!=="arm") bend((h.zone==="hand"?20:14)*Math.max(0,w2)*free); if(h.zone==="hand") give("hand_"+sd,22*w2*free); }
    else if(h.kind==="head"){ give("neck_01",5*w); give("Head",10*w); }
    else if(h.kind==="trunk"){ const y=h.q[1]; ["spine_01","spine_02","spine_03"].forEach((n,i)=>{ const j=jp(J0,bi[n])[1]; give(n,[4.6,5,5.4][i]*(i?w2*.4+w*.6:w)*ss((y-j)/(.05*H)+.6)); }); if(h.zone==="shoulder") give("clavicle_"+sd,6*w); h.sway=ss((jp(J0,bi.spine_02)[1]-y)/(.1*H))*3.4*w; }
    if(h.kind!=="leg") return 0; h.held??=idl.step>=0&&idl.step!==(h.side==="l"?0:1); if(h.held) return 0;   // (the leg that stands while the other one steps: the weight has nowhere to go)
    if(p&&!p.act) h.fade=Math.min(h.fade??1,1-ss(p.e/.28)); const k=h.fade??1;   // (a pose moves the weight itself: the give is over before its first foot leaves the floor)
    h.sway=h.zone==="thigh"?1.8*w*k:0; if(h.zone==="shin"||h.zone==="foot") h.lift=k*Math.sin(Math.PI*Math.min(1,e/.75)); return k*Math.sin(Math.PI*Math.min(1,e/.9)); }
  // the button's steps: a standing body is enlarged about the chest, a movement about the middle of the card
  function zstep(){ const v=vzTo||vz,z=znext(v.z),k=v.z>1?z/v.z:1; zset(z===1?{z:1,x:0,y:0}:v.z>1?{z,x:v.x*k,y:v.y*k}:{z,x:0,y:figVB||zm<.999?0:-.4*z},true); }
  function setPick(r){ pick=r; C=colors(); upC(); kick(); onPick&&onPick(pick?NAMES[pick]:null); }
  function bind(canvas){ let down=null,last=null,moved=false,lastTap=0;
    pinch(canvas,{on:()=>canvas===cv&&zoomed.has(canvas),get:()=>vzTo||vz,set:v=>zset(v)});
    canvas.addEventListener("pointerdown",e=>{ if(e.pointerType==="touch"&&!e.isPrimary){ down=null; vyaw=0; return; }   // a second finger: a pinch, neither a turn nor a tap
      down={x:e.clientX,y:e.clientY}; last={x:e.clientX,y:e.clientY,t:performance.now()}; moved=false; vyaw=0; t0=0; });
    canvas.addEventListener("pointermove",e=>{ if(!down||!gl) return;
      if(!moved && Math.hypot(e.clientX-down.x,e.clientY-down.y)>6){ moved=true; try{ canvas.setPointerCapture(e.pointerId); }catch(_){} }
      if(moved){ const dx=e.clientX-last.x,dy=e.clientY-last.y,now=performance.now(); yaw+=dx*.012; if(vz.z>1) zset({z:vz.z,x:vz.x,y:vz.y-2*dy/(canvas.clientHeight||300)}); else pitch=Math.max(-.3,Math.min(.4,pitch+dy*.004)); vyaw=dx*.012*Math.min(1,16/Math.max(1,now-last.t)); last={x:e.clientX,y:e.clientY,t:now}; kick(); } });
    canvas.addEventListener("pointerup",e=>{ if(!down||!gl) return; down=null; if(moved){ if(reduce()) vyaw=0; return; }
      const r=canvas.getBoundingClientRect(),hit=pickAt(e.clientX-r.left,e.clientY-r.top),now=performance.now();
      const th=taps.get(canvas); if(th){ th(hit>0&&hit!==HEAD?NAMES[hit]:null); return; }   // a canvas that hands taps on (the Me card: a tap anywhere opens the body view)
      if(hit<0){ if(now-lastTap<350){ yaw=Y0; pitch=.05; vyaw=0; zset({z:1,x:0,y:0},true); kick(); } lastTap=now; if(pick) setPick(0); return; }
      lastTap=0; poke(hit); setPick(hit>0&&hit!==HEAD&&pick!==hit?hit:0); });
    canvas.addEventListener("pointercancel",()=>{ down=null; });
    canvas.addEventListener("click",e=>e.stopPropagation());
    // (the system may take the drawing context away at any time: only the canvas on show matters, and it is drawn again when
    // the context is back)
    canvas.addEventListener("webglcontextlost",e=>{ e.preventDefault(); if(canvas!==cv) return; lostCv=canvas; gl=null; cv=null; shapeKey=""; });
    canvas.addEventListener("webglcontextrestored",()=>{ if(canvas===lostCv) onLost&&onLost(); });
    if(window.IntersectionObserver) new IntersectionObserver(es=>{ es.forEach(en=>{ if(en.target===cv){ visible=en.isIntersecting; if(visible) kick(); } }); }).observe(canvas);
    document.addEventListener("visibilitychange",()=>{ if(!document.hidden) kick(); }); }
  // what each face is: a muscle region, or the head (the head bone), for picking
  function assemble(){ const nt=mdl.nt,t=mdl.tri,bi=data.bi,hd=new Set([bi.Head]); nDraw=3*nt;
    P=new Float32Array(3*mdl.n); N=new Float32Array(3*mdl.n);
    const code=new Uint8Array(nDraw); for(let f=0;f<nt;f++){ let h=0; for(let k=0;k<3;k++) if(hd.has(mdl.wi[4*t[3*f+k]])) h++; const c=h>=2?HEAD:0; code[3*f]=code[3*f+1]=code[3*f+2]=c; }
    const st=new Float32Array(2*nDraw); for(let i=0;i<2*nDraw;i+=2){ st[i]=mdl.st[i]/100; st[i+1]=mdl.st[i+1]/1000; }
    part={code,st}; }
  // the context for a canvas: at once, or, where the system has just taken it away, as soon as it is back. False when another
  // canvas has been asked for in the meantime
  function begin(canvas){ let ok=false; try{ ok=init(canvas); }catch(e){ if(!gone()) throw e; } if(gone()){ gl=null; cv=null; lostCv=canvas; return false; } if(!ok) throw new Error("webgl"); lostCv=null; return true; }
  async function again(canvas){ const me=asked; for(let i=0;i<40;i++){ await new Promise(r=>setTimeout(r,100)); if(me!==asked) return false; if(begin(canvas)) return true; } throw new Error("webgl"); }
  let asked=0, seen=null;   // asked: counts the requests for a context; seen: the canvas and zoom button whose view is set up
  // draws the body on a canvas; later calls reshape, re-dress or recolour only what changed. body: see shape(); tints:
  // {group: share of the weekly target}
  // opts.onTap(group or null): taps on this canvas go there instead of poking (drags still turn the body)
  // opts.zoom: the button that shows and changes the zoom; with it the canvas can be zoomed
  async function show(canvas,body,tints,cb,lost,opts){ onPick=cb; onLost=lost; if(opts&&opts.onTap) taps.set(canvas,opts.onTap); else taps.delete(canvas); const zb=opts&&opts.zoom||null; if(zb){ zoomed.add(canvas); zb.onclick=e=>{ e.stopPropagation(); if(cv===canvas) zstep(); }; } else zoomed.delete(canvas); await load();
    const back=!cv&&lostCv===canvas&&!!seen&&seen[0]===canvas&&seen[1]===zb, y0=yaw, p0=pitch; seen=null;   // back: this view's context was lost, so it goes on from the same side and zoom
    if(cv!==canvas&&!back||zbtn!==zb){ zbtn=zb; vz={z:1,x:0,y:0}; vzTo=null; canvas.style.touchAction=""; zlabel(zb,1); } else if(back) zlabel(zb,(vzTo||vz).z);
    if(cv!==canvas||!gl){ if(!bound.has(canvas)){ bind(canvas); bound.add(canvas); } asked++; if(!begin(canvas)&&!await again(canvas)) return; shapeKey=""; lookKey=""; pick=0; visible=true; if(!back){ yaw=Y0; yawTo=null; if(!reduce()) t0=performance.now(); } }
    const fig=opts&&opts.fig||null; if(fig!==figSrc){ figSrc=fig; figProps=[]; figFault=""; figVB=fig?fig.vb:null; if(fig){ yaw=back?y0:fig.yaw; pitch=back?p0:.08; t0=0; vyaw=0; zm=zmTo=1; } }
    look={sex:body.sex,tone:(body.hair||{}).tone}; setSkin(body.skin!=null?body.skin:SKIN.std); const key=JSON.stringify(Object.assign({},body,{skin:0}));   // (the skin's transparency changes no shape)
    calm=!!(opts&&opts.calm);
    if(key!==shapeKey){ shapeKey=key; Q=shape(body); lean=leanOf(body); leanB={f:body.est&&body.est.fat!=null?+body.est.fat:body.sex==="f"?24:16,w:body.sex==="f"}; weld(); FLEX=flexOffsets(); assemble(); if(!calm) idl=null; }
    if(!idl||key!==idl.key){ if(idl&&calm) idleKeep(idl); else idleReset(); idl.key=key; }
    tint=tints||{}; pose(clock); C=colors(); upC(); seen=[canvas,zb]; kick(); }
  // ---- exercise figures on the avatar: FIG's joints for the moment of the rep (FIG.pose3, in the avatar's frame: x the
  // person's left, y up, z forward, cm, the floor at 0) drive the skeleton. The trunk turns as one piece so its
  // hips-to-shoulders line and its front match FIG's and moves so the hips are where FIG has them; the legs then reach
  // FIG's ankles (each foot pointing at its toes) and the arms FIG's wrists, the elbows bending toward FIG's elbows; the
  // neck bends as FIG's does. FIG's lengths are scaled to this body's legs, so planted feet and hands on a bar stay where
  // FIG puts them. Equipment comes as simple shapes drawn with the body: bars, plates, pads. ----
  let figFault="", figSrc=null, figProps=[], figVB=null, figK=1, pprog=null, PU={}, PA={}, PB={};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], nrm=a=>{ const l=len(a)||1; return [a[0]/l,a[1]/l,a[2]/l]; };
  const midp=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
  // the turn taking direction u0 to u1 and then, about u1, f0 to f1 (each made square to its u)
  // the shortest turn from u0 to u1, then about u1 until f lies on f1; where u0 and u1 are nearly opposite (a trunk
  // going nearly upside down: a back extension's bottom, a handstand) that first turn has no settled axis, and the body
  // was left upright or spun round where it stood for a frame: there the turn is built from the two frames instead (u,
  // f square to it, and their cross), taking one onto the other
  function qframe(u0,f0,u1,f1){ u0=nrm(u0); u1=nrm(u1);
    if(dot(u0,u1)>-.98){ const q1=qbetween(u0,u1),sq=(f,u)=>nrm(sub(f,u.map(x=>x*dot(f,u)))),a=sq(qrot(q1,f0),u1),b=sq(f1,u1);
      const h=Math.atan2(dot(cross(a,b),u1),Math.max(-1,Math.min(1,dot(a,b))))/2,sh=Math.sin(h); return qmul([u1[0]*sh,u1[1]*sh,u1[2]*sh,Math.cos(h)],q1); }
    const sqv=(f,u)=>sub(f,u.map(x=>x*dot(f,u))),a0=sqv(f0,u0),b0=sqv(f1,u1);
    if(len(a0)<1e-4||len(b0)<1e-4) return qbetween(u0,u1);
    const a=nrm(a0),b=nrm(b0),A=[u0,a,cross(u0,a)],B=[u1,b,cross(u1,b)],m=[0,1,2].map(r=>[0,1,2].map(c=>B[0][r]*A[0][c]+B[1][r]*A[1][c]+B[2][r]*A[2][c]));
    const tr=m[0][0]+m[1][1]+m[2][2]; let q;
    if(tr>0){ const S=Math.sqrt(tr+1)*2; q=[(m[2][1]-m[1][2])/S,(m[0][2]-m[2][0])/S,(m[1][0]-m[0][1])/S,S/4]; }
    else if(m[0][0]>m[1][1]&&m[0][0]>m[2][2]){ const S=Math.sqrt(1+m[0][0]-m[1][1]-m[2][2])*2; q=[S/4,(m[0][1]+m[1][0])/S,(m[0][2]+m[2][0])/S,(m[2][1]-m[1][2])/S]; }
    else if(m[1][1]>m[2][2]){ const S=Math.sqrt(1+m[1][1]-m[0][0]-m[2][2])*2; q=[(m[0][1]+m[1][0])/S,S/4,(m[1][2]+m[2][1])/S,(m[0][2]-m[2][0])/S]; }
    else{ const S=Math.sqrt(1+m[2][2]-m[0][0]-m[1][1])*2; q=[(m[0][2]+m[2][0])/S,(m[1][2]+m[2][1])/S,S/4,(m[1][0]-m[0][1])/S]; }
    return qnorm(q); }
  // the hand at rest (the bind pose, world turns all zero): the fingers' direction (wrist to the middle knuckle), the
  // knuckles' line (little finger to index), the palm's side (where the resting fingers curl), and where a handle sits in
  // a closed hand: in the palm at the fingers' base, 85% of the way to the knuckles and, palmward of the bones, half the
  // hand's 3 cm thickness there plus the handle's radius
  let HREST=null,SQ_GRIP=.5;
  function handRest(){ if(HREST) return HREST; const bi=data.bi,nb=data.nb,cl=data.clips.idle,L=new Array(nb).fill(null).map(()=>[0,0,0,1]);
    for(let k=0;k<nb;k++) if(/^(index|middle|ring|pinky|thumb)_/.test(data.names[k])){ const o=k*4; L[k]=[cl.L[o],cl.L[o+1],cl.L[o+2],cl.L[o+3]]; }
    const Si=fk(L,[0,0,0]); HREST={};
    // the handle's line across the palm is square to the hand's own line (wrist to middle knuckle): the knuckles' line
    // slants 22° off square in this hand, and laid along a bar it bent every gripping wrist 22° to the side
    ["l","r"].forEach(sd=>{ const g=n=>jp(J0,bi[n+"_"+sd]),W=g("hand"),K=g("middle_01"),dF=nrm(sub(K,W)),k0=nrm(sub(g("index_01"),g("pinky_01"))),kA=nrm(sub(k0,dF.map(x=>x*dot(k0,dF)*SQ_GRIP)));
      let nP=nrm(cross(dF,kA)); if(dot(sub(Si.X[bi["middle_04_leaf_"+sd]],g("middle_04_leaf")),nP)<0) nP=nP.map(x=>-x);
      HREST[sd]={dF,kA,kA0:k0,nP,Gb:sub(K,W).map(x=>x*.85)}; });
    return HREST; }
  const FINGERS=["index","middle","ring","pinky"], gripErr={}, gripVec={};
  const nrm4=q=>{ const l=Math.hypot(q[0],q[1],q[2],q[3])||1; return [q[0]/l,q[1]/l,q[2]/l,q[3]/l]; };
  // puts a hand on a handle (gp: its axis ax through B0, radius r): the knuckles' line along the handle, the thumb's side
  // toward the body's middle (over: an overhand grip), away from it (under: curls, chin-ups) or forward and up (neutral);
  // the fingers carry on from the forearm (the wrist straight), so the palm faces where the hand's own make puts it. The
  // forearm takes 60% of the roll (as pronation and supination do), the wrist the rest. Then the hand moves until the
  // handle sits in the palm.
  // the handle's line is first taken half square to the hand (see handRest); where the hand then does not settle on the
  // handle (in a few tight holds, a rack or a lockout, the forearm's turn swung back and forth from one step to the next),
  // it is placed again from where it started with the handle along the knuckles' line, which settles everywhere
  let placeMiss=0; const RACKG=4, PRESSG=2.5, PRESSW=28;   // how far toward the wrist a front rack's bar lies in the hand (cm)
  function place(S,sd,gp,mode,mid0,pole,Wt){ const X0=S.X.map(x=>x.slice()),R0=S.R.map(r=>r.slice()),r=place1(S,sd,gp,mode,mid0,pole,Wt,false); if(placeMiss<=1) return r;
    X0.forEach((x,i)=>{ S.X[i]=x.slice(); }); R0.forEach((q,i)=>{ S.R[i]=q.slice(); });
    return place1(S,sd,gp,mode,mid0,pole,Wt,true); }
  function place1(S,sd,gp,mode,mid0,pole,Wt,raw){ const bi=data.bi,s=sd.toLowerCase(),kh=bi["hand_"+s],ke=bi["lowerarm_"+s],h0=handRest()[s],h=raw?Object.assign({},h0,{kA:h0.kA0}):h0,ax=gp.ax,B0=gp.B0;
    // a long bar near the shoulders rests on them (a rack): the elbow may fold further, as it does under a racked bar
    elbowMin=foldMin(gp,S.X[bi["upperarm_"+s]]); try{
    // a press, or a bar held on the back: the weight lies over the heel of the palm, the wrist bent back a little, so the
    // forearm stands under it (held in the fingers on a straight wrist, a bar at the shoulders put the wrists 7 cm below
    // them and the elbows could only go in across the body)
    const heel=!!figJ&&(figJ.press||figJ.backBar)&&mode==='over'&&!gp.rackF;
    // the grip's place along the bar: fixed once (gp.t, from the figure's hand), so placing the hand again keeps it there
    if(gp.t==null) gp.t=dot(sub(Wt,B0),ax);
    const near=p=>addv(B0,ax.map(x=>x*dot(sub(p,B0),ax))),pin=addv(B0,ax.map(x=>x*gp.t)),G=addv(addv(h.Gb,h.nP.map(x=>x*(1.5+gp.r))),h.dF.map(x=>gp.rackF?-x*RACKG:heel?-x*PRESSG:0)),fwd=addv(qrot(S.R[bi.pelvis],[0,0,1]),[0,1,0]);
    // pole: a direction, or a function giving the point the elbow goes toward for the wrist where it now is (a point: a
    // direction, taken afresh each step, flipped the elbow when the arm is folded short). A free-weight press takes it
    // for the bar itself, and so does a fixed bar: their elbows follow the hand's place on the bar, and a wrist still on
    // its way pulled a press bar off its line and left a hanging hand short of its bar
    const press3=!!figJ&&figJ.press;
    const rkE=gp.rackF?addv(S.X[bi["upperarm_"+s]],[0,-13,24]):null;   // a front rack's elbow: in front of the shoulder, a little below it
    for(let it=0;it<14;it++){ const Ept=rkE||(typeof pole==='function')?rkE||pole(press3||gp.p.fixed?pin:Wt):null; armIK(S,sd,Wt,Ept?sub(Ept,midp(S.X[bi["upperarm_"+s]],Wt)):pole,1);
      const Wp=S.X[kh],R=S.R[kh],kA=qrot(R,h.kA),dF=qrot(R,h.dF),ref=mode==="neutral"?fwd:mode==="under"?sub(Wp,mid0):sub(mid0,Wp),fa0=nrm(sub(Wp,S.X[ke]));
      // the hand closes round the handle the way its grip says, unless that would turn it more than the forearm and wrist
      // can (a hand upside down on its forearm): then the other way round the handle
      const twOf=k=>{ const f=nrm(sub(fa0,k.map(x=>x*dot(fa0,k)))),q=qframe(kA,dF,k,f),L=qmul(qcon(S.R[ke]),qmul(q,S.R[kh])),ax0=jointAxis(kh),p2=L[0]*ax0[0]+L[1]*ax0[1]+L[2]*ax0[2];
        let a=2*Math.atan2(p2,L[3]); if(a>Math.PI) a-=2*Math.PI; if(a<-Math.PI) a+=2*Math.PI; return Math.abs(a); };   // where the hand would end up turned on its forearm
      let kd=dot(ax,ref)>0?ax:ax.map(x=>-x);
      // the way round is the one the forearm's own roll allows: from the elbow's hinge, thumb up is 0°, an overhand grip
      // from none (the elbows out to the sides) to 90° one way (tucked), an underhand one the other, a neutral one none (told by how the hand happened to lie, a
      // chin-up's hands turned right round the bar from one frame to the next)
      { const a2=nrm(sub(S.X[ke],S.X[bi["upperarm_"+s]])),n2=cross(a2,fa0); if(len(n2)>.05){ const t0=cross(nrm(n2),fa0),sq=nrm(sub(ax,fa0.map(x=>x*dot(ax,fa0)))),P=Math.atan2(dot(cross(t0,sq),fa0),dot(t0,sq))/R3*(sd==="L"?1:-1),tg=gp.p&&gp.p.roll!=null?gp.p.roll:mode==="neutral"?0:mode==="under"?-80:40; kd=Math.cos((P-tg)*R3)>=0?ax:ax.map(x=>-x); }
        else if(twOf(kd)>120*R3&&twOf(kd.map(x=>-x))<twOf(kd)) kd=kd.map(x=>-x);
        // a hand keeps its way round the handle for the whole rep: chosen frame by frame it turned right over where two
        // ways lay equally near (an arm nearly straight), so the rep's own majority decides (HANGT.kd)
        const lk=HANGT&&HANGT.kd&&HANGT.src===figSrc&&HANGT.kd[sd]&&figCyc!=null?HANGT.kd[sd][Math.floor(figCyc/HANGT.T*HANGT.N)%HANGT.N]:null;
        if(gp.p&&gp.p.thumb) kd=ax.slice(); else if(lk) kd=dot(ax,lk)>=0?ax:ax.map(x=>-x); else KDV[sd]={d:kd.slice(),c:len(n2)*Math.abs(len(n2)>.05?1:.05)}; }
      let fd=nrm(sub(fa0,kd.map(x=>x*dot(fa0,kd))));
      if(heel){ const n0=qrot(qmul(qframe(kA,dF,kd,fd),R),h.nP); fd=nrm(addv(fd.map(x=>x*Math.cos(PRESSW*R3)),n0.map(x=>-x*Math.sin(PRESSW*R3)))); }
      // a front rack: the hand bent back at the wrist, the palm up under the bar, the fingers back over the shoulder
      if(gp.rackF){ const f=[0,.5,-.87]; fd=nrm(sub(f,kd.map(x=>x*dot(f,kd)))); const nW=qrot(qmul(qframe(kA,dF,kd,fd),R),h.nP); if(nW[1]<0) kd=kd.map(x=>-x); }
      const q=qframe(kA,dF,kd,fd),pj=q[0]*fa0[0]+q[1]*fa0[1]+q[2]*fa0[2],tw=nrm4([fa0[0]*pj,fa0[1]*pj,fa0[2]*pj,q[3]]);
      { const J=jointAngles(S,ke),cur=J?J.twist:0,mx=JOINT_RANGE[data.names[ke]][1],tq=qlerp([0,0,0,1],tw,.6); let ta=2*Math.atan2(tq[0]*fa0[0]+tq[1]*fa0[1]+tq[2]*fa0[2],tq[3])/R3; if(ta>180) ta-=360; if(ta<-180) ta+=360;
        turn(S,ke,qaa(fa0,Math.max(-mx,Math.min(mx,cur+ta))-cur),S.X[ke]); }   // the forearm's share of the turn, within its own
      const R2=S.R[kh]; turn(S,kh,qframe(qrot(R2,h.kA),qrot(R2,h.dF),kd,fd),S.X[kh]);
      // the grip goes to the bar at the hand's intended place along it (the figure's grip width): only pulling it onto
      // the bar's line let a folded arm slide the hand out along the bar
      const Gp=addv(S.X[kh],qrot(S.R[kh],G)),e=sub(pin,Gp); gripErr[sd]=len(sub(near(Gp),Gp)); gripVec[sd]=sub(near(Gp),Gp); placeMiss=len(e); if(len(e)<.05) break; Wt=addv(Wt,e.map(x=>x*.5)); }   // damped: the hand's turn changes with each move (at .7, a pull-up's start swung between two settlings)
    }finally{ elbowMin=ELBOW_MIN; }
    return Wt; }
  // the fingers and the thumb wrap the handle: each joint in turn bends about a line through it parallel to the handle
  // until the next joint lies on its surface plus half a finger's thickness (0.9 cm), or as close as it can get; the
  // fingers wrap one way round, the thumb the other, so the grip closes with no gap and nothing goes into the handle
  function close(S,sd,gp){ const bi=data.bi,s=sd.toLowerCase(),ax=gp.ax,B0=gp.B0,near=p=>addv(B0,ax.map(x=>x*dot(sub(p,B0),ax)));
    const RF=gp.r+.9,dAx=p=>len(sub(p,near(p)));
    const wrap=(chain,sg)=>chain.slice(0,-1).forEach((n,i)=>{ const k=bi[n+"_"+s],c=bi[chain[i+1]+"_"+s],J=S.X[k],C=S.X[c],at=th=>dAx(addv(J,qrot(qaa(ax,sg*th),sub(C,J))));
      // a joint already inside first turns back out to the surface
      if(at(0)<RF){ let th=0; while(th<120&&at(-th)<RF) th+=2; turn(S,k,qaa(ax,-sg*th),J); return; }
      let best=0,bd=Math.abs(at(0)-RF),hit=-1; for(let th=0;th<=120;th+=4){ const d=at(th); if(Math.abs(d-RF)<bd){ bd=Math.abs(d-RF); best=th; } if(d<=RF){ hit=th; break; } }
      if(hit>0){ let lo=hit-4,hi=hit; for(let q=0;q<12;q++){ const m=(lo+hi)/2; if(at(m)<=RF) hi=m; else lo=m; } best=hi; }
      if(best>0) turn(S,k,qaa(ax,sg*best),J); });
    // which way round the fingers go: the way that first brings the middle finger toward the handle
    const fsg=(()=>{ const k=bi["middle_01_"+s],J=S.X[k],T=S.X[bi["middle_02_"+s]],d=sg=>dAx(addv(J,qrot(qaa(ax,sg*10),sub(T,J)))); return d(1)<d(-1)?1:-1; })();
    FINGERS.forEach(f=>wrap([f+"_01",f+"_02",f+"_03",f+"_04_leaf"],fsg));
    // the thumb first swings across the handle (opposition: at rest it lies along the fingers, nearly parallel to it),
    // keeping a slight slant along it, then wraps the other way round from the fingers
    const t1=bi["thumb_01_"+s],tl=bi["thumb_04_leaf_"+s],td=nrm(sub(S.X[tl],S.X[t1])),tw2=nrm(sub(td,ax.map(x=>x*dot(td,ax)*.8)));
    turn(S,t1,qbetween(td,tw2),S.X[t1]);
    wrap(["thumb_01","thumb_02","thumb_03","thumb_04_leaf"],-fsg);
    // last, no fingertip or thumb tip inside the handle: a tip short of the surface opens at its last joint until it lies on it
    FINGERS.map(f=>[f+"_03",f+"_04_leaf"]).concat([["thumb_03","thumb_04_leaf"]]).forEach(([jn,ln])=>{ const k=bi[jn+"_"+s],c=bi[ln+"_"+s],out=gp.r+.5; if(dAx(S.X[c])>=out) return;
      const J=S.X[k],C=S.X[c],at=th=>dAx(addv(J,qrot(qaa(ax,th),sub(C,J)))),sg=at(4)>at(-4)?1:-1; let th=0; while(th<90&&at(sg*th)<out) th+=2; if(th) turn(S,k,qaa(ax,sg*th),J); }); }
  function skinPts(S,vs){ const nb=data.nb,DQ=new Float32Array(nb*8),out=[];
    for(let k=0;k<nb;k++){ const q=S.R[k],j=jp(J0,k),r=qrot(q,j),t=[S.X[k][0]-r[0],S.X[k][1]-r[1],S.X[k][2]-r[2]],d=qmul([t[0],t[1],t[2],0],q); DQ.set([q[0],q[1],q[2],q[3],d[0]/2,d[1]/2,d[2]/2,d[3]/2],k*8); }
    const wi=mdl.wi,ww=mdl.ww;
    for(const v of vs){ let rx=0,ry=0,rz=0,rw=0,dx=0,dy=0,dz=0,dw=0,f0=-1;
      for(let i=0;i<4;i++){ const w=ww[4*v+i]; if(!w) continue; const o=wi[4*v+i]*8; let f=w/255; if(f0<0) f0=o; else if(DQ[o]*DQ[f0]+DQ[o+1]*DQ[f0+1]+DQ[o+2]*DQ[f0+2]+DQ[o+3]*DQ[f0+3]<0) f=-f;
        rx+=f*DQ[o];ry+=f*DQ[o+1];rz+=f*DQ[o+2];rw+=f*DQ[o+3];dx+=f*DQ[o+4];dy+=f*DQ[o+5];dz+=f*DQ[o+6];dw+=f*DQ[o+7]; }
      const l=Math.hypot(rx,ry,rz,rw)||1; rx/=l;ry/=l;rz/=l;rw/=l;dx/=l;dy/=l;dz/=l;dw/=l;
      const tx=2*(rw*dx-dw*rx+ry*dz-rz*dy),ty=2*(rw*dy-dw*ry+rz*dx-rx*dz),tz=2*(rw*dz-dw*rz+rx*dy-ry*dx),r=qrot([rx,ry,rz,rw],[Q[3*v],Q[3*v+1],Q[3*v+2]]); out.push([r[0]+tx,r[1]+ty,r[2]+tz]); }
    return out; }
  // the head's and neck's vertices (any weight on them), for clearance checks against bars
  let HEADV=null,headVKey=null;
  let TRUNKV=null,trunkVKey=null;   // the trunk's vertices (pelvis and spine), for laying a piece on the back
  function someVerts(){ if(SOMEV&&someVKey===Q) return SOMEV; const out=[]; for(let v=0;v<mdl.n;v+=3) if(mdl.ww[4*v]) out.push(v); someVKey=Q; return SOMEV=out; }
  let SOMEV=null,someVKey=null;
  // a pad, a bench or a board standing still gives way where this body, shaped differently from the drawing's, would be in
  // it: over the whole rep, for each part of the body, which face it comes in by and how far (PADT: by the piece's place
  // in the list, a few cuts each). A gym ball gives way under the body and stays on the floor
  let LIMV={},limVKey=null; const LIMB={arm:"upperarm",shin:"calf",thigh:"thigh"};   // the limb a cushion carries (fit.on)
  function limbVerts(w){ if(limVKey!==Q){ LIMV={}; limVKey=Q; } if(LIMV[w]) return LIMV[w]; const bi=data.bi,n=LIMB[w],ks=new Set([bi[n+"_l"],bi[n+"_r"]]),out=[]; for(let v=0;v<mdl.n;v+=2) if(mdl.ww[4*v]&&ks.has(mdl.wi[4*v])) out.push(v); return LIMV[w]=out; }
  const fitGap=(p,Q)=>{ const n=p.v.map(x=>x*p.fit.s),lo=p.fit.lo||-20; let mn=1e9; Q.forEach(q=>{ const d=sub(q,p.c); if(Math.abs(dot(d,p.u))>p.h[0]*.85||Math.abs(dot(d,p.w))>p.h[2]*.85) return; const g=dot(d,n)-p.h[1]; if(g>lo&&g<mn) mn=g; }); return mn; };
  const padBox=p=>!p.fit&&!p.grp&&!p.ta&&!p.tb&&!p.grip&&(p.col==="pad"||p.col==="block")&&(p.k==="obox"||p.k==="sph");
  const PARTG=n=>/upperarm|clavicle/.test(n)?"ua":/lowerarm/.test(n)?"fa":/hand|thumb|index|middle|ring|pinky/.test(n)?"h":/thigh/.test(n)?"th":/calf/.test(n)?"ca":/foot|ball/.test(n)?"ft":/head|neck|eye|jaw/i.test(n)?"hd":"tr";
  function padFit(){ const N=20,T=figSrc.sample(0).T||0,Fs=[],vs=someVerts(),gp=vs.map(v=>PARTG(data.names[mdl.wi[4*v]])+(/_l$/.test(data.names[mdl.wi[4*v]])?"l":"")); for(let i=0;i<N;i++){ const f=figSrc.sample((T||4)*i/N),S=figPoseF(f,true); Fs.push({P:figProps.map(p=>padBox(p)?p:null),F:figProps.map(p=>p.fit&&!p.fit.of?p:null),n:figProps.length,Q:skinPts(S,vs),Qs:skinPts(S,seatVerts()),Qa:Object.fromEntries([...new Set(figProps.filter(p=>p.fit&&p.fit.on).map(p=>p.fit.on))].map(w=>[w,skinPts(S,limbVerts(w))]))}); }
    const n=Fs[0].n,out={n,fits:{}}; if(Fs.some(f=>f.n!==n)) return null;
    Fs[0].F.forEach((p,j)=>{ if(!p||Fs.some(f=>!f.F[j]||len(sub(f.F[j].c,p.c))>.05||len(sub(f.F[j].v,p.v))>.01)) return; out.fits[p.fit.g]=Math.min(...Fs.map(f=>fitGap(f.F[j],p.fit.on?f.Qa[p.fit.on]:f.Qs))); });
    Fs[0].P.forEach((p,j)=>{ if(!p||Fs.some(f=>!f.P[j]||len(sub(f.P[j].c,p.c))>.05||(p.v&&len(sub(f.P[j].v,p.v))>.01))) return;
      if(p.k==="sph"){ let d=0; Fs.forEach(f=>f.Q.forEach(q=>{ d=Math.max(d,p.r-len(sub(q,p.c))); })); d=Math.min(.35*p.r,d-1.2); if(d>.2) out[j]=[{ball:1,d}]; return; }
      const km=p.h.indexOf(Math.min(...p.h)),EX=9,cuts=[],R=Math.hypot(...p.h)+EX,near=[];   // km: the thin way; a limb sunk in deeper than the pad is thick shows on its other side (up to EX)
      Fs.forEach(f=>f.Q.forEach((q,i)=>{ const d=sub(q,p.c); if(Math.abs(d[0])<R&&Math.abs(d[1])<R&&Math.abs(d[2])<R){ const t=[dot(d,p.u),dot(d,p.v),dot(d,p.w)]; if(t.every((x,k)=>Math.abs(x)<p.h[k]+(k===km?EX:0))) near.push([t,gp[i]]); } }));
      const lo=p.h.map(x=>-x),hi=p.h.slice(),L=[0,1,2].map(k=>p.h[k]>12?15:6.5);
      for(let it=0;it<5;it++){ const G={}; near.forEach(([t,g])=>{ if(t.some((x,k)=>x<=lo[k]+.05||x>=hi[k]-.05)) return; const m=G[g]||(G[g]=[0,0,0,0,0,0]); for(let k=0;k<3;k++) if(k!==km){ m[2*k]=Math.max(m[2*k],hi[k]-t[k]); m[2*k+1]=Math.max(m[2*k+1],t[k]-lo[k]); } });
        near.forEach(([t,g])=>{ const m=G[g]; if(!m||t.some((x,k)=>k!==km&&(x<=lo[k]+.05||x>=hi[k]-.05))) return; m[2*km]=Math.max(m[2*km],hi[km]-t[km]); m[2*km+1]=Math.max(m[2*km+1],t[km]-lo[km]); });
        let bg=null; Object.keys(G).forEach(g=>{ const m=G[g]; let b=0; m.forEach((x,k)=>{ if(x/L[k>>1]<m[b]/L[b>>1]) b=k; }); const d=Math.min(b>>1===km?14:L[b>>1],m[b]-.7); if(d>.25&&(!bg||d>bg.d)) bg={k:b>>1,s:b&1?-1:1,d}; });
        if(!bg) break; if(bg.s>0) hi[bg.k]-=bg.d; else lo[bg.k]+=bg.d; if(hi[bg.k]-lo[bg.k]<1){ if(cuts.some(c=>c.k===bg.k&&c.s!==bg.s)){ if(bg.s>0) hi[bg.k]+=bg.d; else lo[bg.k]-=bg.d; break; } } cuts.push(bg); if(hi[bg.k]-lo[bg.k]<1) break; }
      if(cuts.length) out[j]=cuts; });
    return out; }
  const padMove=(p0,cuts)=>cuts.reduce((p,f)=>{ if(f.ball) return Object.assign({},p,{r:p.r-f.d/2,c:[p.c[0],p.c[1]-f.d/2,p.c[2]]}); const h=p.h.slice(),ax=[p.u,p.v,p.w][f.k],h1=Math.max(Math.min(h[f.k],h[f.k]>5?3:1.7),h[f.k]-f.d/2),cut=h[f.k]-h1; h[f.k]=h1; return Object.assign({},p,{c:addv(p.c,ax.map(x=>-x*f.s*(f.d-cut))),h}); },p0);
  function trunkVerts(){ if(TRUNKV&&trunkVKey===Q) return TRUNKV; const bi=data.bi,ks=new Set([bi.pelvis,bi.spine_01,bi.spine_02,bi.spine_03]),out=[]; for(let v=0;v<mdl.n;v++) if(mdl.ww[4*v]&&ks.has(mdl.wi[4*v])) out.push(v); trunkVKey=Q; return TRUNKV=out; }
  // how far the forehead and the back of the head stand in front of and behind the head joint (cm, near the middle line)
  let HEADD=null,headDKey=null; function headDepth(){ if(HEADD&&headDKey===Q) return HEADD; const h=jp(J0,data.bi.Head); let a=-1e9,b=1e9; headVerts().forEach(v=>{ const x=Q[3*v]-h[0],y=Q[3*v+1]-h[1],z=Q[3*v+2]-h[2]; if(Math.abs(x)>4) return; if(y>9.5&&y<14) a=Math.max(a,z); if(y>5&&y<13) b=Math.min(b,z); }); headDKey=Q; return HEADD=[a,b]; }
  let SEATV=null,seatVKey=null;
  function seatVerts(){ if(SEATV&&seatVKey===Q) return SEATV; const bi=data.bi,ks=new Set([bi.pelvis,bi.spine_01,bi.spine_02,bi.spine_03,bi.thigh_l,bi.thigh_r]),out=[]; for(let v=0;v<mdl.n;v+=3) if(mdl.ww[4*v]&&ks.has(mdl.wi[4*v])) out.push(v); seatVKey=Q; return SEATV=out; }   // what sits on a cushion or leans on it
  function headVerts(){ if(HEADV&&headVKey===Q) return HEADV; const bi=data.bi,ks=new Set([bi.Head,bi.neck_01]),out=[]; for(let v=0;v<mdl.n;v++) if(mdl.ww[4*v]&&ks.has(mdl.wi[4*v])) out.push(v); headVKey=Q; return HEADV=out; }   // vertices mainly of the head or neck (a collar vertex the neck only tugs at is the chest's)
  // ---- the body as solid parts, so nothing goes into it: each part's skin at rest measured as a radius round its bone
  // (16 heights by 24 directions), carried by the bone. bodyIn tells how deep a ball of radius r at p lies in a part, and
  // the way out (square to the bone)
  let BVOL=null,bvKey=null; const BVH=16,BVA=24;
  function bodyVol(){ if(BVOL&&bvKey===Q) return BVOL; const bi=data.bi,at=n=>jp(J0,bi[n]),V={},add=(nm,bone,a,b,own)=>{ const d=sub(b,a),L=len(d),u=nrm(d),e1=nrm(sub([0,0,1],u.map(x=>x*u[2]))),e2=cross(u,e1); V[nm]={k:bi[bone],o:sub(a,jp(J0,bi[bone])),a,L,u,e1,e2,own:new Set(own.map(n=>bi[n])),r:new Float32Array(BVH*BVA)}; };
    const P0=at("pelvis"),S1=at("spine_01"),S3=at("spine_03"),N=at("neck_01"),Hd=at("Head"); add("pelvis","pelvis",[P0[0],S1[1]-24,P0[2]],S1,["pelvis","spine_01","thigh_l","thigh_r"]); add("belly","spine_02",S1,S3,["pelvis","spine_01","spine_02","spine_03"]); add("chest","spine_03",[S3[0],S3[1]-2,S3[2]],[N[0],N[1]+1,N[2]],["spine_02","spine_03","neck_01"]); add("head","Head",N,[Hd[0],Hd[1]+22,Hd[2]],["Head","neck_01"]);
    ["l","r"].forEach(s=>{ add("thigh_"+s,"thigh_"+s,at("thigh_"+s),at("calf_"+s),["thigh_"+s,"calf_"+s]); add("calf_"+s,"calf_"+s,at("calf_"+s),at("foot_"+s),["calf_"+s]); });
    const all=Object.values(V); for(let v=0;v<mdl.n;v++){ const k=mdl.wi[4*v]; for(const m of all){ if(!m.own.has(k)) continue; const w=[Q[3*v]-m.a[0],Q[3*v+1]-m.a[1],Q[3*v+2]-m.a[2]],h=dot(w,m.u)/m.L; if(h<0||h>=1) continue; const x=dot(w,m.e1),y=dot(w,m.e2),c=Math.floor(h*BVH)*BVA+(Math.floor((Math.atan2(y,x)/(2*Math.PI)+1)*BVA+.5)%BVA),rr=Math.hypot(x,y); if(rr>m.r[c]) m.r[c]=rr; } }
    // the pelvis's part takes the thighs' skin only between the hips (its lower end is the seat), and empty cells their neighbours' mean
    all.forEach(m=>{ for(let p=0;p<6;p++){ const c=m.r.slice(); for(let h=0;h<BVH;h++) for(let a=0;a<BVA;a++) if(!c[h*BVA+a]){ let s=0,n=0; [[0,1],[0,BVA-1],[1,0],[-1,0]].forEach(([i,j])=>{ if(h+i<0||h+i>=BVH) return; const q=c[(h+i)*BVA+(a+j)%BVA]; if(q){ s+=q; n++; } }); if(n) m.r[h*BVA+a]=s/n; } } });
    bvKey=Q; return BVOL=V; }
  function bodyIn(S,p,r,parts,min){ const V=bodyVol(); let best=null,bd=min||0; for(const nm of parts){ const m=V[nm],R=S.R[m.k],w=sub(qrot(qcon(R),sub(p,S.X[m.k])),m.o),h=dot(w,m.u)/m.L; if(h<-.02||h>1.02) continue;
      const x=dot(w,m.e1),y=dot(w,m.e2),q=Math.hypot(x,y); if(q>30) continue; const af=((Math.atan2(y,x)/(2*Math.PI)+1)*BVA)%BVA,a0=Math.floor(af),fa=af-a0,hf=Math.max(0,Math.min(BVH-1.001,h*BVH-.5)),h0=Math.floor(hf),fh=hf-h0,g=(i,j)=>m.r[i*BVA+(j%BVA)];
      const rr=(g(h0,a0)*(1-fa)+g(h0,a0+1)*fa)*(1-fh)+(g(h0+1,a0)*(1-fa)+g(h0+1,a0+1)*fa)*fh,d=rr+r-q; if(d>bd){ bd=d; const c=q>.01?x/q:1,s=q>.01?y/q:0; best={d,part:nm,n:qrot(R,[0,1,2].map(i=>m.e1[i]*c+m.e2[i]*s))}; } }
    return best; }
  const TORSO=["pelvis","belly","chest"],LEGS=["thigh_l","thigh_r","calf_l","calf_r"];
  // the head and neck as volumes, for a bar that has gone right through (its surface alone only shows where a bar
  // crosses it, not that the bar is inside): the head an ellipsoid round its own vertices, the neck a capsule from its
  // base to the head joint, both at rest and carried by their bones
  let HEADVOL=null,headVolKey=null;
  function headVol(){ if(HEADVOL&&headVolKey===Q) return HEADVOL; const bi=data.bi,kh=bi.Head,kn=bi.neck_01,lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9],H0=jp(J0,kh),N0=jp(J0,kn),ds=[];
    for(let v=0;v<mdl.n;v++){ const k=mdl.wi[4*v],p=[Q[3*v],Q[3*v+1],Q[3*v+2]];
      if(k===kh) for(let i=0;i<3;i++){ lo[i]=Math.min(lo[i],p[i]); hi[i]=Math.max(hi[i],p[i]); }
      else if(k===kn){ const ax=sub(H0,N0),t=Math.max(0,Math.min(1,dot(sub(p,N0),ax)/dot(ax,ax))); ds.push(len(sub(p,addv(N0,ax.map(x=>x*t))))); } }
    ds.sort((a,b)=>a-b); headVolKey=Q;
    return HEADVOL={c:sub([0,1,2].map(i=>(lo[i]+hi[i])/2),H0),a:[0,1,2].map(i=>(hi[i]-lo[i])/2),rn:ds.length?ds[Math.floor(ds.length*.6)]:5}; }
  // how far a bar (a point on its axis, the axis, its radius) is clear of the head and neck volumes, in cm (below 0:
  // inside), and the way from them to the bar, square to the bar
  function headGap(S,B0,ax,r){ const bi=data.bi,kh=bi.Head,kn=bi.neck_01,V=headVol(),R=S.R[kh],C=addv(S.X[kh],qrot(R,V.c)),Ri=qcon(R);
    const perp=v=>{ const w=sub(v,ax.map(x=>x*dot(v,ax))); return len(w)>1e-6?nrm(w):null; },fwd=()=>perp(qrot(R,[0,0,1]))||[0,0,1];
    const p=qrot(Ri,sub(B0,C)).map((x,i)=>x/V.a[i]),v=qrot(Ri,ax).map((x,i)=>x/V.a[i]),t=-dot(p,v)/dot(v,v),qw=addv(B0,ax.map(x=>x*t)),d=len(addv(p,v.map(x=>x*t))),e=sub(qw,C);
    let best={gap:len(e)*(1-1/Math.max(d,1e-6))-r,dir:perp(e)||fwd()};
    // the neck: the nearest points of the bar's line and the neck's segment
    const N=S.X[kn],sg=sub(S.X[kh],N),w0=sub(N,B0),b2=dot(ax,sg),c2=dot(sg,sg),d2=dot(ax,w0),e2=dot(sg,w0),den=c2-b2*b2;
    const sn=den>1e-6?Math.max(0,Math.min(1,(b2*d2-e2)/den)):0,pn=addv(N,sg.map(x=>x*sn)),tl=dot(sub(pn,B0),ax),ql=addv(B0,ax.map(x=>x*tl)),en=sub(ql,pn),gn=len(en)-V.rn-r;
    if(gn<best.gap) best={gap:gn,dir:perp(en)||fwd()};
    return best; }
  // a bar passing the face: the head moves clear of it (as a lifter pulls it back or tips it to pass the bar), a few
  // millimetres at a time and at most 3 cm, until its skinned surface is clear of every long bar by half a centimetre.
  // Each step goes whichever of 26 ways (straight or diagonal: a bar in the corner under the chin needs up and back at
  // once) clears it most; it stops when no way helps
  function clearHead(S){ const bars=figProps.filter(p=>p.k==="cyl"&&p.col==="bar"&&len(sub(p.b,p.a))>40); if(!bars.length) return;
    const sub2=data.sub[data.bi.neck_01],hv=headVerts(),mv=o=>sub2.forEach(b=>{ S.X[b]=addv(S.X[b],o); });
    const gap=()=>{ let mn=1e9; for(const w of skinPts(S,hv)){ for(const b of bars){ const ax=sub(b.b,b.a),L=len(ax),u=ax.map(x=>x/L),d=sub(w,b.a),t=Math.max(0,Math.min(L,dot(d,u))); mn=Math.min(mn,len(sub(d,u.map(x=>x*t)))-b.r); } } return mn; };
    const DIRS=[];for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++) if(x||y||z) DIRS.push(nrm([x,y,z]));
    let g=gap(),moved=0;
    for(let it=0;it<24&&g<.5&&moved<3;it++){ let bo=null,bg=g;
      for(const st of [.3,.1]){ for(const d of DIRS){ const o=d.map(x=>x*st); mv(o); const gg=gap(); mv(o.map(x=>-x)); if(gg>bg){ bg=gg; bo=o; } } if(bo) break; }
      if(!bo) return; mv(bo); g=bg; moved+=len(bo); } }
  // a hanging body's way past its bar, over the whole rep: posed one frame at a time, the body moved back to clear the
  // head only while the bar was in it and snapped back the moment it was out (a muscle-up's head swung 40 cm in a
  // frame). So the rep is posed once at 60 points first (raw), how far the body had to move at each is kept, spread to
  // its neighbours and smoothed round the cycle, and each frame then starts from that; it still clears what is left
  let KDV={},figCyc=null,CLR={},ELRAW={},ELFIN={};   // ELFIN: how far each elbow ends up off the line from shoulder to hand, and which way. CLR: what the pose just built was moved by to clear the body (weights, free hands, elbows)
  let HANGT=null,hangShift=[0,0,0],headTip=[0,0,0],headBar=[0,0,0];
  let fitN=0,LIE=0;
  const ELF=4.2,WRF=3.2;   // how high an elbow or a hand lying on the floor has its joint, cm
  function fitAdd(S){ const bi=data.bi,A=(k,r,up)=>{ if(bi[k]!=null){ const x=S.X[bi[k]].slice(); if(up){ const u=qrot(S.R[bi[k]],[0,up,0]); x[0]+=u[0];x[1]+=u[1];x[2]+=u[2]; } FITP.push([x,r]); } };
    A("Head",13,9); A("pelvis",15); ["l","r"].forEach(s=>{ A("upperarm_"+s,9); A("lowerarm_"+s,6); A("hand_"+s,9); A("middle_03_"+s,4); A("index_03_"+s,4); A("calf_"+s,8); A("foot_"+s,9); A("ball_"+s,7); });
    figProps.forEach(p=>{ if(p.k==="cyl"){ const ax=nrm(sub(p.b,p.a)); FITP.push([p.a,p.r,ax],[p.b,p.r,ax]); } else if(p.k==="sph") FITP.push([p.c,p.r]); else if(p.k==="prism") p.A.concat(p.B).forEach(q=>FITP.push([q,0]));
      else if(p.k==="obox") for(let i=0;i<8;i++) FITP.push([[0,1,2].map(q=>p.c[q]+p.u[q]*(i&1?1:-1)*p.h[0]+p.v[q]*(i&2?1:-1)*p.h[1]+p.w[q]*(i&4?1:-1)*p.h[2]),0]); }); }
  function figPose(time){ const F0=figSrc.at(time); if(!F0) return poseAt(time);
    // (built again whenever the rep it was built for is not this one: a pose of the exercise shown before, still given
    // for a moment after the switch, built it for the wrong rep length and it was kept)
    if(figSrc.sample&&F0.T&&(!HANGT||HANGT.src!==figSrc||HANGT.bad!==F0.bad||HANGT.T!==F0.T)){
      // every rep (not a hanging body's only): the elbows' way round the line from shoulder to hand is kept, and smoothed
      // the same way: each frame settles its arm on its own, and where two settlings are near (a pull-up's start, a
      // press's lockout, a fly's turn) the arm settled one way, then the other from one frame to the next, the elbow
      // popping across; from the smoothed way it swings over in a few frames. The body's way past a bar is kept only
      // for a body hanging from one
      // a body lying on the floor rests on it: its own back (or chest) is measured over the rep, and the body is set that
      // much higher or lower (the flat figure's outline is another body's: this one hovered 4 cm, or sank in)
      LIE=0; { const F1=figSrc.sample(0); if(F1&&F1.J&&F1.J.lie){ let mn=1e9; for(let i=0;i<10;i++){ const Si=figPoseF(figSrc.sample(F0.T*i/10),true); skinPts(Si,trunkVerts()).forEach(w=>{ if(w[1]<mn) mn=w[1]; }); } if(mn<1e8) LIE=Math.max(-9,Math.min(9,-mn+.2)); } }
      { const n=60,L=[],R=[]; for(let i=0;i<n;i++){ const f=figSrc.sample(F0.T*i/n); L.push(bendRaw(f.J,"L")); R.push(bendRaw(f.J,"R")); } const sm=v=>v.map((_,i)=>{ let a=0; for(let j=-4;j<=4;j++) a+=v[(((i+j)%n)+n)%n]*(5-Math.abs(j)); return a/25; }); BENDT={src:figSrc,T:F0.T,N:n,L:sm(L),R:sm(R)}; }
      const N=Math.max(60,Math.min(120,Math.round(F0.T*10))),raw=[],rawEl=[],rawEf=[],rawT=[],rawB=[],rawK=[],rawC=[];HANGT=null;FITP=[];FITP.src=figSrc;FITP.id=++fitN;for(let i=0;i<N;i++){ KDV={}; const Fi=figSrc.sample(F0.T*i/N),Si=figPoseF(Fi,true); rawK.push(KDV); rawC.push(CLR); rawEf.push(ELFIN); if(i%4===0) fitAdd(Si); raw.push(hangShift.slice()); rawT.push(headTip.slice()); rawB.push(headBar.slice());
        rawEl.push(Object.fromEntries(["l","r"].map(s=>{ if(ELRAW[s]) return [s,ELRAW[s]]; const Sh=Si.X[data.bi["upperarm_"+s]],u=nrm(sub(Si.X[data.bi["hand_"+s]],Sh)),e=sub(Si.X[data.bi["lowerarm_"+s]],Sh); return [s,nrm(sub(e,u.map(x=>x*dot(e,u))))]; }))); }
      // (a free bar's way past the head, a press's, is kept the same way: the chin's tuck and the bar's step out in front
      // of the face, each worked out afresh every frame, came and went in steps, and the bar hitched 6 cm at the chin)
      const smooth=raw=>{ const at=i=>raw[((i%N)+N)%N],dil=raw.map((_,i)=>{ let b=at(i); for(let j=-3;j<=3;j++) if(len(at(i+j))>len(b)) b=at(i+j); return b; }),dl=i=>dil[((i%N)+N)%N];
        return dil.map((_,i)=>{ let a=[0,0,0],w=0; for(let j=-3;j<=3;j++){ const q=4-Math.abs(j); a=addv(a,dl(i+j).map(x=>x*q)); w+=q; } return a.map(x=>x/w); }); },any=r=>r.some(v=>len(v)>.05);
      const el=rawEl.map((_,i)=>Object.fromEntries(["l","r"].map(s=>{ let a=[0,0,0]; for(let j=-5;j<=5;j++) a=addv(a,rawEl[(((i+j)%N)+N)%N][s].map(x=>x*(6-Math.abs(j)))); return [s,len(a)>5?nrm(a):rawEl[i][s]]; })));
      // where each elbow ends up, evened out over about a third of a second: the rule for it can pass from one side of
      // the arm to the other within a frame (behind the head in a halo, a machine's handles low at the side)
      const kw=Math.max(2,Math.min(5,Math.round(.2/(F0.T/N)))),ef=rawEf.map((_,i)=>Object.fromEntries(["l","r"].map(s=>{ let a=[0,0,0],w=0; for(let j=-kw;j<=kw;j++){ const v=rawEf[(((i+j)%N)+N)%N][s]; if(!v) return [s,null]; const q=kw+1-Math.abs(j); a=addv(a,v.map(x=>x*q)); w+=q; } return [s,a.map(x=>x/w)]; })));
      const hang=(F0.props||[]).some(p=>p.fixed&&p.grip);
      const kd={}; ["L","R"].forEach(sd=>{ let last=null,tot=0; const ds=rawK.map(r=>{ const o=r[sd]; if(!o) return last; let d=o.d,q=1; if(last&&dot(d,last)<0){ d=d.map(x=>-x); q=-1; } tot+=q*o.c; return last=d; }); if(last){ const f0=ds.find(Boolean); kd[sd]=ds.map(d=>(d||f0).map(x=>tot<0?-x:x)); } });
      const cl={}; new Set(rawC.flatMap(c=>Object.keys(c))).forEach(q=>{ const t=rawC.map(c=>c[q]||[0,0,0]); if(any(t)) cl[q]=smooth(t); });
      let pads=null; if((F0.props||[]).some(p=>p.k==='obox'||p.k==='sph')) pads=padFit();
      HANGT={src:figSrc,bad:F0.bad,T:F0.T,N,pads,el,ef,kd,cl,v:!hang?null:smooth(raw),ht:any(rawT)?smooth(rawT):null,hb:any(rawB)?smooth(rawB):null}; }
    return figPoseF(F0,false); }
  // how bent the figure's arm is, from its shoulder to its hand against its length: a drawn elbow turned out of the page
  // makes the arm look short. The figures stop 3% short of locked, which counts as straight
  function bendRaw(J,sd){ const s0=J.armS||J.sh,Sf=J[sd].sh?J[sd].sh:[J[sd].wr[0],s0[1],s0[2]],d=len(sub(J[sd].wr,Sf)),[ua,fa]=J.arm,b=180-Math.acos(Math.max(-1,Math.min(1,(ua*ua+fa*fa-d*d)/(2*ua*fa))))/R3; return b<28?0:b<60?(b-28)*60/32:b; }
  let BENDT=null;
  function figPoseF(F0,raw){ figCyc=raw?null:F0.cyc; const F=Object.assign({},F0),J=Object.assign({},F0.J),bi=data.bi,nb=data.nb;   // copies: the pose given is never changed
    hangShift=[0,0,0];headTip=[0,0,0];headBar=[0,0,0];
    const fk2=(F.fault||[]).join(","); if(!raw&&fk2!==figFault){ figFault=fk2; if(gl&&part){ C=colors(); upC(); } }
    // FIG's lengths scaled by this body's thigh and shin, so a straight leg reaches exactly where the figure's does
    const k=(len(sub(jp(J0,bi.thigh_l),jp(J0,bi.calf_l)))+len(sub(jp(J0,bi.calf_l),jp(J0,bi.foot_l))))/J.leg2,M=p=>[p[0]*k,p[1]*k,p[2]*k]; figK=k;
    // a side view sets its widths across the body (hands, elbows, equipment) from the flat figure's shoulders: they are
    // taken to this body's own shoulder width, so a grip sits where it does on these shoulders
    if(J.side&&J.sw){ const sx=(jp(J0,bi.upperarm_l)[0]-jp(J0,bi.upperarm_r)[0])/2/(J.sw*k),X=q=>q&&[q[0]*sx,q[1],q[2]];
      ["L","R"].forEach(sd=>{ J[sd]=Object.assign({},J[sd],{el:X(J[sd].el),wr:X(J[sd].wr)}); });
      F.props=(F.props||[]).map(p=>Object.assign({},p,{a:X(p.a),b:X(p.b),c:X(p.c),A:p.A&&p.A.map(X),B:p.B&&p.B.map(X)})); }
    if(J.lie&&LIE){ const e=LIE/k,q=(p,w)=>p&&[p[0],p[1]+e*(w==null?1:w),p[2]],up=p=>q(p,Math.max(0,Math.min(1,(p[1]*k-9)/14)));
      J.hip=q(J.hip); J.sh=q(J.sh); if(J.ctrl) J.ctrl=q(J.ctrl);
      ["L","R"].forEach(sd=>{ const g=J[sd],c1=x=>Math.max(0,Math.min(1,x)),kn=g.leg.kn,w=Math.max(c1((g.leg.an[1]*k-12)/14),kn?c1((34-kn[1]*k)/14):0);   // (a foot standing on the floor stays there, a leg lying or in the air goes with the body)
        J[sd]=Object.assign({},g,{sh:q(g.sh),el:q(g.el),wr:g.wr&&up(g.wr),leg:Object.assign({},g.leg,{an:q(g.leg.an,w),toe:g.leg.toe&&q(g.leg.toe,w),kn:kn&&q(kn,Math.max(w,.5))})}); });
      F.props=(F.props||[]).map(p=>Object.assign({},p,{a:p.a&&up(p.a),b:p.b&&up(p.b),c:p.c&&up(p.c)})); }
    // the handles each hand holds: the nearest gripped shape whose axis passes within 14 cm of the hand
    const props=(F.props||[]).map((p,i)=>Object.assign({},p,{i})),onBar={};
    ["L","R"].forEach(sd=>{ const W=M(J[sd].wr); let best=null,bd=14; props.forEach(p=>{ if(!p.grip||(p.side&&p.side!==sd&&p.side!=="B"&&p.side!=="M")) return; const a=M(p.a),b=M(p.b),ax=nrm(sub(b,a)),t=dot(sub(W,a),ax),L=len(sub(b,a));
      if(t<-4||t>L+4) return; const dd=len(sub(addv(a,ax.map(x=>x*t)),W)); if(dd<bd){ bd=dd; best={ax,B0:a,r:p.r*k,p,mode:p.mode||J[sd].grip||"over"}; } }); if(best) onBar[sd]=best; });
    // two hands on one small handle (a cable rotation, a woodchopper) hold it side by side along it, the handle long enough for both
    let both=null; if(onBar.L&&onBar.R&&onBar.L.p.i===onBar.R.p.i&&!onBar.L.p.grp?.startsWith?.("bb")){ const wl=M(J.L.wr),wr=M(J.R.wr); if(len(sub(wl,wr))<9){ both=onBar.L.p.i; const ax=onBar.L.ax,sg=dot(sub(wl,wr),ax)>=0?1:-1;
      J.L=Object.assign({},J.L,{wr:J.L.wr.map((x,q)=>x+ax[q]*sg*4.6/k)}); J.R=Object.assign({},J.R,{wr:J.R.wr.map((x,q)=>x-ax[q]*sg*4.6/k)}); } }
    // the bind pose with the fingers loosely curled (the animation library's resting hand); a hand on a handle starts open
    const openS=["L","R"].filter(sd=>onBar[sd]||J[sd].flat),L=new Array(nb).fill(null).map(()=>[0,0,0,1]),cl=data.clips.idle,open=new RegExp("_("+openS.map(x=>x.toLowerCase()).join("|")+")$");
    for(let q=0;q<nb;q++) if(/^(index|middle|ring|pinky|thumb)_/.test(data.names[q])&&!(openS.length&&open.test(data.names[q]))){ const o=q*4; L[q]=[cl.L[o],cl.L[o+1],cl.L[o+2],cl.L[o+3]]; }
    else if(/^(index|middle|ring|pinky|thumb)_/.test(data.names[q])){ const f=J[data.names[q].slice(-1).toUpperCase()]; if(f&&f.flat&&f.flat.w<1){ const o=q*4; L[q]=qlerp([cl.L[o],cl.L[o+1],cl.L[o+2],cl.L[o+3]],[0,0,0,1],f.flat.w); } }
    GIRDLED={}; figJ=J;
    const S=fk(L,[0,0,0]),h0=midp(S.X[bi.thigh_l],S.X[bi.thigh_r]),s0=midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]);
    turn(S,data.par.indexOf(-1),qframe(sub(s0,h0),[0,0,1],sub(J.sh,J.hip),J.f),h0);
    const d=sub(M(J.hip),h0); S.X.forEach(x=>{ x[0]+=d[0]; x[1]+=d[1]; x[2]+=d[2]; });
    // a curling trunk bends along the flat figure's curve: the lower trunk takes the curve's direction at the hips, the
    // upper trunk turns to its direction at the shoulders, shared between the two upper spine joints
    if(J.ctrl){ const C=M(J.ctrl),Hh=M(J.hip),Ss=M(J.sh),ch=sub(Ss,Hh),T0=sub(C,Hh),T1=sub(Ss,C);
      if(len(T0)>1&&len(T1)>1){ turn(S,data.par.indexOf(-1),qbetween(ch,T0),Hh); const qb=qbetween(T0,T1); [bi.spine_02,bi.spine_03].forEach(b=>turn(S,b,qlerp([0,0,0,1],qb,.5),S.X[b])); } }
    if(J.pf){ const ax=nrm(sub(J.sh,J.hip)),fl=v=>nrm(sub(v,ax.map(x=>x*dot(v,ax)))),a=fl(J.f),b=fl(J.pf),an=Math.atan2(dot(cross(a,b),ax),dot(a,b))/R3; turn(S,data.par.indexOf(-1),qaa(ax,an),midp(S.X[bi.thigh_l],S.X[bi.thigh_r])); [[bi.spine_01,.2],[bi.spine_02,.35],[bi.spine_03,.45]].forEach(([k0,w])=>turn(S,k0,qaa(ax,-an*w),S.X[k0])); }   // the pelvis faces its own way, the spine turning between it and the chest, most of it high up
    // sitting, the pelvis rolls back and the low back flattens (standing, it tips forward and the low back is hollow: kept on a
    // seat, that pushed the belly out over the thighs); the chest stays where it is
    if(J.seat&&!J.ctrl){ const ax=nrm(cross(nrm(sub(J.sh,J.hip)),J.f)),hm=midp(S.X[bi.thigh_l],S.X[bi.thigh_r]); turn(S,data.par.indexOf(-1),qaa(ax,-SIT_ROLL),hm); [[bi.spine_01,.45],[bi.spine_02,.45],[bi.spine_03,.1]].forEach(([b,w])=>turn(S,b,qaa(ax,SIT_ROLL*w),S.X[b]));
      const h1=midp(S.X[bi.thigh_l],S.X[bi.thigh_r]),s1=midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]); turn(S,data.par.indexOf(-1),qbetween(sub(s1,h1),sub(M(J.sh),M(J.hip))),h1); const d=sub(M(J.hip),h1); S.X.forEach(x=>{ x[0]+=d[0]; x[1]+=d[1]; x[2]+=d[2]; }); }
    // a trunk tipped from upright (bent over, lying, in a plank) follows the flat figure's straight line: each spine joint
    // turns so its segment lies along the trunk's line, then the whole trunk turns about the hips back onto the figure's
    // shoulders. The avatar's standing curve (the low back hollow, the upper back rounded: 29° from end to end) tipped
    // over read as an arch or a hump. A hinge or bent-over row is made straight (fully by 35° of tip); other bodies keep
    // a little of the curve. In a hinge the head comes up in line with the spine (standing, the neck tilts forward of the
    // upper back; tipped over, that would hang the head toward the floor)
    // (not upside down: a handstand keeps its own line)
    if(!J.ctrl){ const ch=nrm(sub(J.sh,J.hip)); if(ch[1]<Math.cos(20*R3)&&ch[1]>-.6){ const f0=Math.min(1,(Math.cos(20*R3)-ch[1])/(Math.cos(20*R3)-Math.cos(35*R3))),f=J.hinge?f0:.7*f0,td=nrm(sub(M(J.sh),M(J.hip)));
      { const hm=midp(S.X[bi.thigh_l],S.X[bi.thigh_r]); turn(S,data.par.indexOf(-1),qlerp([0,0,0,1],qbetween(sub(S.X[bi.spine_01],S.X[bi.pelvis]),td),f),hm); }   // the low back too: the pelvis tips with the trunk
      [[bi.spine_01,bi.spine_02],[bi.spine_02,bi.spine_03],[bi.spine_03,bi.neck_01]].forEach(([a,b])=>turn(S,a,qlerp([0,0,0,1],qbetween(sub(S.X[b],S.X[a]),td),f),S.X[a]));
      const h1=midp(S.X[bi.thigh_l],S.X[bi.thigh_r]),s1=midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]);turn(S,data.par.indexOf(-1),qbetween(sub(s1,h1),sub(M(J.sh),M(J.hip))),h1);
      if(J.hinge){ const ax=qrot(S.R[bi.spine_02],[1,0,0]);[[bi.neck_01,-12],[bi.Head,-8]].forEach(([b,a])=>turn(S,b,qaa(ax,a*f),S.X[b])); } } }
    if(J.nk){ const ax=qrot(S.R[bi.spine_03],[1,0,0]); [bi.neck_01,bi.Head].forEach(b=>turn(S,b,qaa(ax,J.nk/2),S.X[b])); }
    // a knee drawn on the line from hip to ankle says nothing about its way (a straight leg's plane turned with every
    // millimetre): it comes in from the toes' way over the last few centimetres
    // (toes that point along the leg say as little: then it is the front of the thigh, square to the hips' own line; and a
    // leg near straight never points its knee backward)
    const legPole=(o,l,t)=>{ const u=nrm(l),sq=v=>sub(v,u.map(x=>x*dot(v,u))),p=sq(o),qt=sq(nrm(t)),lat=nrm(sub(S.X[bi.thigh_l],S.X[bi.thigh_r])),fr=cross(u,lat),a=Math.max(0,Math.min(1,(len(qt)-.15)/.35)),q=addv(nrm(qt).map(x=>x*a),fr.map(x=>x*(1-a))),w=Math.max(0,1-len(p)/7); if(len(q)<.1) return o;
      const n=nrm(q),bk=Math.max(0,-dot(p,n))*Math.max(0,Math.min(1,(14-len(p))/4)); return addv(addv(p,n.map(x=>x*bk)),n.map(x=>x*5*w)); };
    const oneFore=!!J.L.fore!==!!J.R.fore;
    const doLegs=()=>legs(S,["L","R"].map(sd=>{ const g=J[sd].leg,hp=S.X[bi["thigh_"+sd.toLowerCase()]]; let a=M(g.an);
      // (a side plank's straight legs stay straight as the body turns onto the elbow: the feet are as far out as they reach)
      if(oneFore&&g.kn&&len(sub(g.an,g.kn))&&len(sub(g.kn,midp(g.an,J.hip)))<9){ const h=sub(a,hp),r=J.leg2*k*.996,f=Math.hypot(h[0],h[2])||1,q=Math.sqrt(Math.max(1,r*r-h[1]*h[1])); a=[hp[0]+h[0]/f*q,a[1],hp[2]+h[2]/f*q]; } return {p:a,r:footAim(nrm(sub(M(g.toe),a))),pole:g.kn?legPole(sub(M(g.kn),midp(hp,a)),sub(a,hp),sub(M(g.toe),a)):null,tk:g.tk!=null?g.tk*k:null,ln:g.tk!=null&&g.kn?len(sub(g.an,J.hipAt?J.hipAt[sd]:[g.an[0],J.hip[1],J.hip[2]]))/J.leg2:0,hd:sub(M(g.toe),a)}; }));
    doLegs();
    // a shrug: the collarbones lift the shoulders by as much as the figure's rise above its trunk
    if(J.armS){ const e=sub(M(J.armS),M(J.sh)); if(len(e)>.3) ["l","r"].forEach(s=>{ const kc=bi["clavicle_"+s],a=sub(S.X[bi["upperarm_"+s]],S.X[kc]); turn(S,kc,qbetween(a,addv(a,e)),S.X[kc]); }); }
    // a plate held on the head (a neck curl's on the forehead, an extension's on the back of the head): it lies on this
    // body's own head, a hand flat on it from each side
    if(J.headPlate){ const Hx=S.X[bi.Head],R=S.R[bi.Head],e=J.headPlate,up=qrot(R,[0,1,0]),fw=qrot(R,[0,0,1]),lt=qrot(R,[1,0,0]),at=(x,y,z)=>Hx.map((v,q)=>v+lt[q]*x+up[q]*y+fw[q]*z),z0=headDepth()[e>0?0:1],yc=e>0?12.5:9.5;
      props.push({k:"cyl",a:at(0,yc,z0+e*.4).map(x=>x/k),b:at(0,yc,z0+e*2.8).map(x=>x/k),r:9.5/1,col:"plate",i:props.length});
      [["L",1],["R",-1]].forEach(([sd,s])=>{ J[sd]=Object.assign({},J[sd],{wr:at(s*9.5,yc-9,z0+e*4.8).map(x=>x/k),flat:{F:nrm(lt.map((v,q)=>-v*s*.42+up[q]*.9)),N:fw.map(v=>-v*e),free:1,edge:0}}); }); }
    // the elbow's way: toward the figure's elbow. A side view shows only the elbow's height and depth, so there the elbow
    // goes to the point of its circle (every place it can be with the shoulder and the hand where they are) whose
    // height and depth are the figure's, near its width (the figure's elbows are at shoulder width), on the outer side, and not crossed in past about half the shoulder's width
    // (a front rack keeps its elbows apart). Upright with the hand above the elbow (a press), it goes as a
    // lifter stacks it instead: a forearm's length below the hand, never inside the shoulder (tucked against the chest),
    // near under the hand seen from the front, and leaning toward the shoulder blade's plane (about 35° forward of
    // straight out), so the elbows are neither flared to the sides nor pinned to the body. Lying or inclined (a bench press), the
    // forearm stands upright under the hand instead, as a lifter keeps it
    // the elbows go the rep's smoothed way round (see HANGT); an arm holding a fixed bar, only while it reaches up to the
    // bar: in full with the hand 0.6 of the arm's length above the shoulder, fading out by 0.3 (at a muscle-up's turn
    // over the bar, the arm's own way)
    let hangEl=null; if(!raw&&HANGT&&HANGT.el&&HANGT.src===figSrc&&F0.cyc!=null){ const u=F0.cyc/HANGT.T*HANGT.N,i0=Math.floor(u),fr=u-i0,N=HANGT.N,a=HANGT.el[((i0%N)+N)%N],b=HANGT.el[(((i0+1)%N)+N)%N];
      hangEl=Object.fromEntries(["l","r"].map(s=>[s,nrm(a[s].map((x,q)=>x+(b[s][q]-x)*fr))])); }
    // a movement with a rule of its own for the elbows (J.pole: out to the side, up the trunk, forward of it) takes it as it is
    // an elbow does not go through the floor: where the rule for the elbow would put it below, it turns about the line from
    // shoulder to hand until it lies on the floor
    const elbowAt=(sd,W)=>{ const P=elbowRule(sd,W),s=sd.toLowerCase(),Sh=S.X[bi["upperarm_"+s]]; if(Sh[1]>75||Sh[1]<ELF) return P;
      const l1=len(sub(jp(J0,bi["lowerarm_"+s]),jp(J0,bi["upperarm_"+s]))),l2=len(sub(jp(J0,bi["hand_"+s]),jp(J0,bi["lowerarm_"+s]))),D=sub(W,Sh),d=Math.max(1,Math.min(l1+l2-.3,len(D))),u=nrm(D),a=(l1*l1-l2*l2+d*d)/(2*d),r=Math.sqrt(Math.max(0,l1*l1-a*a)); if(r<1) return P;
      const c=addv(Sh,u.map(x=>x*a)),m=midp(Sh,W),v0=sub(P,m),v=sub(v0,u.map(x=>x*dot(v0,u))); if(len(v)<.05) return P; const dv=nrm(v),nd=(ELF-c[1])/r; if(dv[1]>=nd) return P;
      const up=sub([0,1,0],u.map(x=>x*u[1])),ul=len(up); if(ul<.05) return P; const un=nrm(up),sd2=sub(dv,un.map(x=>x*dot(dv,un))),co=Math.min(1,nd/ul),sn=Math.sqrt(1-co*co),q=len(sd2)>1e-4?nrm(sd2):[0,0,0];
      return addv(m,addv(un.map(x=>x*co),q.map(x=>x*sn)).map(x=>x*Math.max(10,r))); };
    const elbowRule=(sd,W)=>{ if(J.pole){ const s0=sd.toLowerCase(),Sh=S.X[bi["upperarm_"+s0]],m=midp(Sh,W),q=J.poleS&&J.poleS[sd]||J.pole,up0=nrm(sub(J.sh,J.hip)),fw0=nrm(J.f),lt=nrm(cross(up0,fw0)),o=sd==="L"?1:-1; const tn=q[3]?cross(lt,nrm(sub(W,Sh))).map(x=>x*q[3]):[0,0,0],pd=[0,1,2].map(i=>25*(lt[i]*o*q[0]+up0[i]*q[1]+fw0[i]*q[2]+tn[i]));   // (q[3]: turning with the arm, in front of a hand overhead, below one held out, behind one at the side)
        if(!J.under) return addv(m,pd);
        // (J.under: the forearm upright under the hand seen from the front, a press or a bar on the back: of the ways round,
        // the one nearest that, held to the rule's own side; found on a fine circle and between its points, so it slides)
        // (a bar on the back: seen from the side the forearm stays in line with the trunk, the elbow under the bar and behind it
        // as the trunk leans; it came out in front of the bar when only the front view counted)
        const l1=len(sub(jp(J0,bi["lowerarm_"+s0]),jp(J0,bi["upperarm_"+s0]))),l2=len(sub(jp(J0,bi["hand_"+s0]),jp(J0,bi["lowerarm_"+s0]))),D=sub(W,Sh),d=Math.max(1,Math.min(l1+l2-.3,len(D))),u=nrm(D),a=(l1*l1-l2*l2+d*d)/(2*d),r=Math.sqrt(Math.max(1,l1*l1-a*a)),c=addv(Sh,u.map(x=>x*a)),e1=nrm(sub(pd,u.map(x=>x*dot(pd,u)))),e2=cross(u,e1);
        const at=th=>e1.map((x,i)=>x*Math.cos(th)+e2[i]*Math.sin(th)),cost=th=>{ const dv=at(th),e=sub(addv(c,dv.map(x=>x*r)),W); if(J.backBar) return (dot(e,fw0)/r)**2+.5*(dot(e,lt)/r)**2+.02*(1-Math.cos(th)); return (dot(e,lt)/r)**2+1.5*(1-Math.cos(th)); };
        let bt=0,bc=1e9; const st=Math.PI/36; for(let i=-18;i<=18;i++){ const q2=cost(i*st); if(q2<bc){ bc=q2; bt=i*st; } } const c0=cost(bt-st),c1=cost(bt+st),den=c0+c1-2*bc; if(den>1e-9) bt+=st*(c0-c1)/(2*den);
        return addv(c,at(bt).map(x=>x*Math.max(10,r))); }
      const P=elbowAt0(sd,W),s=sd.toLowerCase(); if(!hangEl) return P;
      const Sh=S.X[bi["upperarm_"+s]],l=len(sub(jp(J0,bi["lowerarm_"+s]),jp(J0,bi["upperarm_"+s])))+len(sub(jp(J0,bi["hand_"+s]),jp(J0,bi["lowerarm_"+s]))),w0=onBar[sd]&&onBar[sd].p.fixed?Math.max(0,Math.min(1,((W[1]-Sh[1])/l-.3)/.3)):1,
        // (and fading out as the arm nears its fold limit: folded nearly shut the elbow's way is fine-drawn, and the way
        // taken from the frames round it put a row's end hand 30 cm off its handle)
        l1=len(sub(jp(J0,bi["lowerarm_"+s]),jp(J0,bi["upperarm_"+s]))),l2=len(sub(jp(J0,bi["hand_"+s]),jp(J0,bi["lowerarm_"+s]))),dmin=Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(elbowMin)),
        w=w0*Math.max(0,Math.min(1,(len(sub(W,Sh))-dmin)/6));
      if(!w) return P; const u=nrm(sub(W,Sh)),m=midp(Sh,W),sq=v=>{ const q=sub(v,u.map(x=>x*dot(v,u))); return len(q)>.05?nrm(q):null; },e=sq(hangEl[s]),o=sq(sub(P,m));
      if(!e) return P; const d=o?sq(addv(e.map(x=>x*w),o.map(x=>x*(1-w)))):e; return d?addv(m,d.map(x=>x*Math.max(10,len(sub(P,m))))):P; };
    const mid0=M(J.hip),poleOf=(sd,W)=>sub(elbowAt(sd,W),midp(S.X[bi["upperarm_"+sd.toLowerCase()]],W)),elbowAt0=(sd,W)=>{ const s=sd.toLowerCase(),Sh=S.X[bi["upperarm_"+s]],E=M(J[sd].el),m=midp(Sh,W);
      const up=nrm(sub(J.sh,J.hip))[1]>.8,free=J.press&&W[1]>E[1]+5&&!(onBar[sd]&&onBar[sd].p.fixed),press=free&&up,lie=free&&!up;
      if(!J.side&&!lie) return E;
      const l1=len(sub(jp(J0,bi["lowerarm_"+s]),jp(J0,bi["upperarm_"+s]))),l2=len(sub(jp(J0,bi["hand_"+s]),jp(J0,bi["lowerarm_"+s]))),D=sub(W,Sh),d=Math.max(1,Math.min(l1+l2-.3,len(D))),u=nrm(D);
      const a=(l1*l1-l2*l2+d*d)/(2*d),r=Math.sqrt(Math.max(0,l1*l1-a*a)),c=addv(Sh,u.map(x=>x*a)),p1=nrm(cross(u,Math.abs(u[0])<.9?[1,0,0]:[0,0,1])),p2=cross(u,p1),out=sd==="L"?1:-1;
      const out0=sd==="L"?1:-1,Wd=sub(W,[-out0*4,l2,0]),sc0=[out*Math.cos(35*R3),0,Math.sin(35*R3)],scp=sub(sc0,u.map(x=>x*dot(sc0,u))),ws=len(scp),sc=nrm(scp);   // the plane's pull, as far as the circle can follow it
      // how far the upper arm must turn about its length for the elbow's hinge to fold toward the hand from P (the shoulder's
      // own turn, JOINT_RANGE): an elbow placed where the arm would have to wring round is costly, and one that would need
      // the hinge to fold backward is out
      const ks=bi["upperarm_"+s],ke=bi["lowerarm_"+s],cur=nrm(sub(S.X[ke],Sh)),t0=(jointAngles(S,ks)||{twist:0}).twist,hax=hingeAxis(sd),tmx=JOINT_RANGE[data.names[ks]][1];
      const twc=P=>{ const a2=nrm(sub(P,Sh)),nd=cross(a2,nrm(sub(W,P))); if(len(nd)<.08) return 0; const h=qrot(qmul(qbetween(cur,a2),S.R[ks]),hax),hp=nrm(sub(h,a2.map(x=>x*dot(h,a2)))),np=nrm(sub(nd,a2.map(x=>x*dot(nd,a2))));
        const dlt=Math.atan2(dot(cross(hp,np),a2),dot(hp,np))/R3; return Math.abs(dlt)>90?1e4:Math.pow((t0+dlt)/tmx,2); };
      const tw=lie||press?1:150;   // the cost's scale: the side views' costs are in cm², the press rules' are shares
      // a soft minimum over the circle: the candidates near the cheapest are blended by cost, so where two ways round cost
      // nearly the same (a rack's folded arm, the hand by the shoulder) the elbow slides between them as the costs change,
      // where the cheapest alone flipped it 10 cm from one frame to the next (the side views' rule only: blended, the press
      // and lying rules' sharper costs moved a press's elbow more)
      let best=null,bc=1e9; const cs=[]; for(let i=0;i<36;i++){ const th=i*Math.PI/18,dv=addv(p1.map(x=>x*Math.cos(th)),p2.map(x=>x*Math.sin(th))),P=addv(c,dv.map(x=>x*r)),inn=Math.max(0,out*(m[0]-P[0]));
        const cost=lie?len(sub(P,Wd))**2/(r*r):press?.3*((P[0]-W[0])/r)**2+8*(Math.max(0,out*(Sh[0]-P[0])+3)/r)**2+ws*(1-dot(dv,sc))+2*(Math.max(0,P[1]-W[1]+.7*l2)/r)**2:(P[1]-E[1])**2+(P[2]-E[2])**2+.3*(P[0]-E[0])**2+.5*inn*inn+8*Math.max(0,out*(Sh[0]*.55-P[0]))**2;
        const c2=cost+tw*twc(P); cs.push([c2,dv]); if(c2<bc){ bc=c2; best=P; } }
      if(r>1&&bc<1e4&&!lie&&!press){ const tau=12; let v=[0,0,0]; cs.forEach(([c2,dv])=>{ const wv=Math.exp(-(c2-bc)/tau); if(wv>1e-4) v=addv(v,dv.map(x=>x*wv)); });
        if(len(v)>.2) best=addv(c,nrm(v).map(x=>x*r)); }
      return r>1?best:E; };
    // (how bent the figure's arm is, from its shoulder to its hand against its length: a drawn elbow turned out of the page
    // makes the arm look short. The figures stop 3% short of locked, which counts as straight)
    const bendOf=sd=>{ if(BENDT&&BENDT.src===figSrc&&BENDT.T===F0.T&&F0.cyc!=null){ const N=BENDT.N,u=F0.cyc/BENDT.T*N,i0=Math.floor(u),fr=u-i0,a=BENDT[sd][((i0%N)+N)%N],b=BENDT[sd][(((i0+1)%N)+N)%N]; return a+(b-a)*fr; } return bendRaw(J,sd); };
    const reachOf=(s,b)=>{ const ua=len(sub(jp(J0,bi["lowerarm_"+s]),jp(J0,bi["upperarm_"+s]))),fa=len(sub(jp(J0,bi["hand_"+s]),jp(J0,bi["lowerarm_"+s]))); return Math.sqrt(ua*ua+fa*fa+2*ua*fa*Math.cos(Math.max(J.soft||9,b)*R3)); };
    const longW=b=>{ const u=Math.max(0,Math.min(1,(95-b)/50)); return u*u*(3-2*u); };
    // hands planted on the floor or a bench carry the body: where the figure's arms are long (a push-up's top, a plank on
    // the hands, a crawl), the body rises until this body's elbows are as straight as the figure's; on the knees the trunk
    // turns up about the hips, else the trunk moves and the legs follow to the feet
    // (a hand coming down to the floor or leaving it takes up or gives back the load over its last 20 cm: switched at the
    // touch, the elbow jumped 20 to 35 degrees)
    const near=sd=>{ const f=J[sd].flat; if(!f) return 0; if(!f.free) return 1; if(f.w==null&&!f.land) return 0; const u=Math.max(0,Math.min(1,1-(M(J[sd].wr)[1]-2.8)/20)); return u*u*(3-2*u); };
    { const fs=["L","R"].filter(sd=>near(sd)>0&&!J[sd].fore&&!onBar[sd]&&longW(bendOf(sd))>0),bs=Math.min(...fs.map(bendOf)),wt=sd=>near(sd)*Math.exp((bs-bendOf(sd))/6),ws=Math.max(fs.reduce((a,sd)=>a+wt(sd),0),1e-6)/Math.max(0,...fs.map(near));   // (the straighter arm carries the body: one bending to leave the floor drew it down until it left, and it sprang back up)
      if(fs.length) for(let pass=0;pass<3;pass++){ let mv=[0,0,0]; fs.forEach(sd=>{ const s=sd.toLowerCase(),b=bendOf(sd),W=M(J[sd].wr),Sc={X:S.X.map(x=>x.slice()),R:S.R.map(r=>r.slice())},G0=GIRDLED; GIRDLED={}; try{ armIK(Sc,sd,W,poleOf(sd,W),1); }finally{ GIRDLED=G0; }
          const v=sub(Sc.X[bi["upperarm_"+s]],W); mv=addv(mv,nrm(v).map(x=>x*longW(b)*(reachOf(s,b)-len(v))*wt(sd)/ws)); });
        if(len(mv)<.1) break; const td=nrm(sub(J.sh,J.hip)),kn=["L","R"].some(sd=>J[sd].leg.kn&&J[sd].leg.kn[1]*k<14)&&Math.abs(td[1])<.5;
        if(kn){ const hm=midp(S.X[bi.thigh_l],S.X[bi.thigh_r]),sm=midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]); turn(S,data.par.indexOf(-1),qbetween(sub(sm,hm),sub(addv(sm,mv),hm)),hm); }
        // (a body level on hands and feet turns about its feet: moved straight up, the legs came short of the floor and drew it back down)
        // (passing over to moving straight as the trunk stands up, between 39 and 55 degrees: switched at one angle, an incline push-up's elbows jumped 27 degrees)
        else { const u=Math.max(0,Math.min(1,(.82-Math.abs(td[1]))/.19)),w=u*u*(3-2*u),m1=mv.map(x=>x*w),m2=mv.map(x=>x*(1-w));
          if(w>0){ const fm=midp(S.X[bi.foot_l],S.X[bi.foot_r]),sm=midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]); turn(S,data.par.indexOf(-1),qbetween(sub(sm,fm),sub(addv(sm,m1),fm)),fm); }
          S.X.forEach(x=>{ x[0]+=m2[0]; x[1]+=m2[1]; x[2]+=m2[2]; }); }
        doLegs(); } }
    // on the forearms (a plank, a side plank): the elbow stands on the floor straight under the figure's, the upper arm's
    // length sets how high the shoulder is, and the body turns about its feet to it
    { const fo=["L","R"].filter(sd=>J[sd].fore); if(fo.length){ const EL={}; fo.forEach(sd=>{ const E=M(J[sd].el); EL[sd]=[E[0],oneFore?6.4:9,E[2]]; });
        for(let pass=0;pass<6;pass++){ let mv=[0,0,0]; fo.forEach(sd=>{ const s=sd.toLowerCase(),l1=len(sub(jp(J0,bi["lowerarm_"+s]),jp(J0,bi["upperarm_"+s]))),v=sub(S.X[bi["upperarm_"+s]],EL[sd]),h=Math.min(l1*.98,Math.hypot(v[0],v[2])),y=Math.sqrt(l1*l1-h*h); mv=addv(mv,[0,(y-v[1])/fo.length,0]); });
          if(len(mv)<.1) break; const fm=midp(S.X[bi.foot_l],S.X[bi.foot_r]),sm=midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]),kd=["L","R"].every(sd=>J[sd].leg.kn&&J[sd].leg.kn[1]*k<12),pv=kd?midp(S.X[bi.calf_l],S.X[bi.calf_r]):fm;
          turn(S,data.par.indexOf(-1),qbetween(sub(sm,pv),sub(addv(sm,mv),pv)),pv); doLegs(); }
        fo.forEach(sd=>{ const s=sd.toLowerCase(),l2=len(sub(jp(J0,bi["hand_"+s]),jp(J0,bi["lowerarm_"+s]))),E=EL[sd],w=M(J[sd].wr),d=nrm([w[0]-E[0],0,w[2]-E[2]]),W=addv(E,d.map(x=>x*l2)); W[1]=WRF; J[sd]=Object.assign({},J[sd],{wr:W.map(x=>x/k),el:E.map(x=>x/k)}); }); } }
    const preShift={};
    // shoulder to wrist with the elbow bent 10° (an arm hanging relaxed): a small bend costs little reach, so the bend
    // is the measure, not a distance short of the arm's length
    const reach10=(a,b)=>Math.sqrt(a*a+b*b+2*a*b*Math.cos(10*R3));
    // a body hanging from a long bar starts from the rep's smoothed way past it (see HANGT) before its hands are placed:
    // placed first with the body where the figure has it, at a muscle-up's turn over the bar the bar sat at the
    // shoulders, the hands could not fold onto it, and closing that gap dragged the body 20 cm down the folded arms for
    // a frame
    let hangPre=null;
    { const fb=["L","R"].map(sd=>onBar[sd]).find(o=>o&&o.p.fixed&&len(sub(o.p.b,o.p.a))*k>40);
      if(fb&&!J.backBar&&!raw&&HANGT&&HANGT.v&&HANGT.src===figSrc&&F0.cyc!=null){ const u=F0.cyc/HANGT.T*HANGT.N,i0=Math.floor(u),fr=u-i0,N=HANGT.N,a=HANGT.v[((i0%N)+N)%N],b=HANGT.v[(((i0+1)%N)+N)%N],pre=a.map((x,q)=>x+(b[q]-x)*fr);
        if(len(pre)>.05){ S.X.forEach(x=>{ x[0]+=pre[0]; x[1]+=pre[1]; x[2]+=pre[2]; }); hangPre=pre; } } }
    // an arm the figure has straight, or softly bent (a press or a pushdown locked out, a raise, a fly, a hanging weight),
    // is as straight in 3D: the hand grips beyond its wrist and this body's shoulder shifts under the load, which left a
    // locked-out elbow bent 60°. A trial placing on a copy of the body measures the reach, and the weight goes out (or in)
    // along the arm until the elbow bends as the figure's does (never under 9°, a joint short of locked; a fly keeps its
    // soft elbow, J.soft). Full up to a bend of 40°, fading out by 75°, so a press or a curl leaves its long end without a jump
    for(let pass=0;pass<3;pass++){ const dl={}; ["L","R"].forEach(sd=>{ const gp=onBar[sd]; if(!gp||gp.p.fixed) return;
        const s=sd.toLowerCase(),ks=bi["upperarm_"+s],kw=bi["hand_"+s],W=M(J[sd].wr),b=bendOf(sd),w=longW(b); if(!w) return;
        const Sc={X:S.X.map(x=>x.slice()),R:S.R.map(r=>r.slice())},G0=GIRDLED,e0=Object.assign({},gripErr),v0=Object.assign({},gripVec); GIRDLED={};
        let miss=[0,0,0]; try{ place(Sc,sd,Object.assign({},gp),gp.mode,mid0,W2=>elbowAt(sd,W2),W); miss=(gripVec[sd]||[0,0,0]).slice(); }finally{ GIRDLED=G0; Object.assign(gripErr,e0); Object.assign(gripVec,v0); }
        // (what the hand misses its handle by counts: a weight out of reach comes in)
        const v=addv(sub(Sc.X[kw],Sc.X[ks]),miss),d=len(v),g=gp.p.grp||("i"+gp.p.i); (dl[g]=dl[g]||[]).push(nrm(v).map(x=>x*w*(reachOf(s,b)-d))); });
      let mx=0; Object.keys(dl).forEach(g=>{ const e=[0,1,2].map(i=>dl[g].reduce((a,v)=>a+v[i],0)/dl[g].length); mx=Math.max(mx,len(e)); preShift[g]=addv(preShift[g]||[0,0,0],e.map(x=>x/k));
        ["L","R"].forEach(sd=>{ const gp=onBar[sd]; if(gp&&(gp.p.grp||("i"+gp.p.i))===g){ onBar[sd]=Object.assign({},gp,{B0:addv(gp.B0,e)}); } }); }); if(mx<.15) break; }
    // a free weight the figure holds closer to the shoulder than this arm can fold (a kettlebell's rack, an Arnold press's
    // start, the bottom of a dumbbell press: ELBOW_MIN, or ELBOW_RACK under a bar on the shoulders) moves out along the
    // line from the shoulder to 3 cm beyond that reach before the hands are placed (folded right to its limit the arm's way is not settled): short of it the arm hunted from one
    // bend to the other, the elbow jumping from frame to frame
    // (a machine's handle too, drawn where the hand holds it; never a bar the body hangs from, above the shoulder)
    { const dn={}; ["L","R"].forEach(sd=>{ const gp=onBar[sd]; if(!gp) return; const s=sd.toLowerCase(),ks=bi["upperarm_"+s],ke=bi["lowerarm_"+s],kw=bi["hand_"+s],W=M(J[sd].wr),Sh=S.X[ks]; if(gp.p.fixed&&W[1]>Sh[1]+10) return;
        const l1=len(sub(jp(J0,ke),jp(J0,ks))),l2=len(sub(jp(J0,kw),jp(J0,ke))),mf=foldMin(gp,Sh);
        const dmin=Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(mf))+3,d=len(sub(W,Sh)),g=gp.p.grp||("i"+gp.p.i); if(d>=dmin||d<1e-3) return; (dn[g]=dn[g]||[]).push(nrm(sub(W,Sh)).map(x=>x*(dmin-d))); });
      // (a weight in both hands moves only when both are too close: moved for one, it left the other hand's reach, a
      // kettlebell halo's other hand 21 cm off its horn)
      Object.keys(dn).forEach(g=>{ const held=["L","R"].filter(sd=>onBar[sd]&&(onBar[sd].p.grp||("i"+onBar[sd].p.i))===g).length; if(dn[g].length<held) return;
        const e=[0,1,2].map(i=>dn[g].reduce((a,v)=>a+v[i],0)/dn[g].length); preShift[g]=addv(preShift[g]||[0,0,0],e.map(x=>x/k));
        ["L","R"].forEach(sd=>{ const gp=onBar[sd]; if(gp&&(gp.p.grp||("i"+gp.p.i))===g) onBar[sd]=Object.assign({},gp,{B0:addv(gp.B0,e)}); }); }); }
    // a front rack (J.rackF): the bar lies on top of the front of the shoulders, 4.5 cm above the joints and 7.5 in front
    // (drawn a little below them, it left the elbows only the way in across the chest); its hands: see place1
    if(J.rackF&&onBar.L&&onBar.R){ const sh=midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]),e=[0,sh[1]+4.5-onBar.L.B0[1],sh[2]+7.5-onBar.L.B0[2]],g=onBar.L.p.grp||("i"+onBar.L.p.i);
      preShift[g]=addv(preShift[g]||[0,0,0],e.map(x=>x/k)); ["L","R"].forEach(sd=>{ onBar[sd]=Object.assign({},onBar[sd],{B0:addv(onBar[sd].B0,e),rackF:1}); }); }
    // a thruster's bar at the shoulders (J.rackP) stays in front of the chest: leaning forward at the bottom it went into
    // it. Fading out as the bar leaves the shoulders
    if(J.rackP&&onBar.L&&onBar.R){ const sh=midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]),B=onBar.L.B0,u=Math.max(0,Math.min(1,1-(B[1]-sh[1]-1)/10)),w=u*u*(3-2*u),e=[0,Math.max(0,sh[1]+1-B[1])*w,Math.max(0,sh[2]+9.5-B[2])*w],g=onBar.L.p.grp||("i"+onBar.L.p.i);
      if(len(e)>.01){ preShift[g]=addv(preShift[g]||[0,0,0],e.map(x=>x/k)); ["L","R"].forEach(sd=>{ onBar[sd]=Object.assign({},onBar[sd],{B0:addv(onBar[sd].B0,e)}); }); } }
    ["L","R"].forEach(sd=>{ const W=M(J[sd].wr); if(onBar[sd]) place(S,sd,onBar[sd],onBar[sd].mode,mid0,W2=>elbowAt(sd,W2),W); else{
        // a free hand (holding nothing, not on the floor) keeps the figure's arm shape from the shoulder: moved by how far
        // this body's shoulders sit from the figure's (at the figure's own place, a hand on the hip came up to the chest of
        // a body with shoulders set lower, the arm folded shut and the elbow flipped across the body)
        // (only where the arm would otherwise come near folding shut, fully at its limit and none 8 cm short of it, and only
        // where that takes the hand further from the shoulder: an arm not folded stays as it was)
        const s2=sd.toLowerCase(),Sh0=S.X[bi["upperarm_"+s2]],l1=len(sub(jp(J0,bi["lowerarm_"+s2]),jp(J0,bi["upperarm_"+s2]))),l2=len(sub(jp(J0,bi["hand_"+s2]),jp(J0,bi["lowerarm_"+s2]))),dmin=Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(elbowMin));
        const W1=addv(W,sub(midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]),M(J.sh))),wf=J[sd].flat||len(sub(W1,Sh0))<=len(sub(W,Sh0))?0:Math.max(0,Math.min(1,1-(len(sub(W,Sh0))-dmin)/8)); let Wf=W.map((x,q)=>x+(W1[q]-x)*wf);
        const bf=bendOf(sd),wl=longW(bf)*(1-near(sd)); if(wl){ const ks=bi["upperarm_"+s2]; for(let q=0;q<3;q++){ const Sc={X:S.X.map(x=>x.slice()),R:S.R.map(r=>r.slice())},G0=GIRDLED; GIRDLED={}; try{ armIK(Sc,sd,Wf,poleOf(sd,Wf),1); }finally{ GIRDLED=G0; } const v=sub(Wf,Sc.X[ks]); Wf=addv(Wf,nrm(v).map(x=>x*wl*(reachOf(s2,bf)-len(v)))); } }
        { const e=J[sd].flat,lo=!e?WRF+.8:e.edge?6.2:e.land?2:e.free?(WRF+.6)*(1-near(sd)):0; if(Wf[1]<lo&&Sh0[1]<75) Wf=[Wf[0],lo,Wf[2]]; }   // (a loose fist on the floor)
        armIK(S,sd,Wf,J[sd].fore?sub(M(J[sd].el),midp(Sh0,Wf)):poleOf(sd,Wf),1); }
      // a hand flat on the floor or a bench: the fingers along the figure's hand, turned out a little, the palm down on it
      const fl=J[sd].flat; if(fl&&!onBar[sd]){ const kh=bi["hand_"+sd.toLowerCase()],h=handRest()[sd.toLowerCase()],R=S.R[kh],out=sd==="L"?1:-1,F2=nrm(addv(addv(fl.F,[out*.25*near(sd),0,0]),nrm(fl.N).map(x=>x*.09*near(sd))));   // (the fingers slope down to the floor from the heel of the hand)
       
        { const q=qframe(qrot(R,h.dF),qrot(R,h.nP),F2,fl.N); turn(S,kh,fl.w!=null&&fl.w<1?qlerp([0,0,0,1],q,fl.w):q,S.X[kh]); }   // (w: a hand on its way to or from the floor, part turned)
        // (the thumb lies on the floor beside the hand: at rest it hangs 5 cm below the palm)
        const tb=["thumb_01_","thumb_02_","thumb_03_","thumb_04_leaf_"].map(n=>bi[n+sd.toLowerCase()]),N=nrm(fl.N),lim=dot(S.X[kh],N)+2.6; for(let i=0;i<3;i++){ const a=tb[i],v0=sub(S.X[tb[i+1]],S.X[a]),l=len(v0),v=v0.map(x=>x/l),dn=dot(v,N),flat=sub(v,N.map(x=>x*dn)),dm=Math.max(-.5,Math.min(.5,(lim-dot(S.X[a],N))/l)); if(dn>dm&&len(flat)>.1){ const c=Math.sqrt(1-dm*dm); turn(S,a,qbetween(v,addv(nrm(flat).map(x=>x*c),N.map(x=>x*dm))),S.X[a]); } } } });
    // where a hand could not reach its handle (this body's arms a little shorter than the figure's), the gap closes: a
    // free weight moves to its hand (a barbell to both hands' average, with its plates); at a fixed bar the body moves to
    // the bar and the hands are placed again. Then the hands close round the handles where they now are.
    const sides=Object.keys(onBar),B00=Object.fromEntries(sides.map(sd=>[sd,onBar[sd].B0])),avg=ss=>[0,1,2].map(i=>ss.reduce((a,sd)=>a+(gripVec[sd]||[0,0,0])[i],0)/ss.length),shift=preShift;
    const fx=sides.filter(sd=>onBar[sd].p.fixed);
    // a hanging body moves to its bar along the arms only: the hand's miss across them flips with how it settles on the
    // bar, and moved the body back and forth from one frame to the next
    if(fx.length){ let tot=[0,0,0]; for(let pass=0;pass<4;pass++){ const e0=avg(fx),ad=nrm(fx.reduce((a,sd)=>addv(a,sub(S.X[bi["hand_"+sd.toLowerCase()]],S.X[bi["upperarm_"+sd.toLowerCase()]])),[0,0,0])),e=ad.map(x=>x*dot(e0,ad)); if(len(e)<=.1) break; tot=addv(tot,e); S.X.forEach(x=>{ x[0]+=e[0]; x[1]+=e[1]; x[2]+=e[2]; }); fx.forEach(sd=>{ const W=addv(M(J[sd].wr),tot); place(S,sd,onBar[sd],onBar[sd].mode,addv(mid0,tot),W2=>elbowAt(sd,W2),W); }); } }   // a few passes: a hanging body moves until its hands are on the bar
    // a body hanging from its bar on arms the figure has straight (the feet off the floor) hangs long: placed, the arm came
    // out bent (the hand grips above its wrist), the elbow turned out and the wrist bent back in to the bar. The body goes
    // down along the arms until the elbows are 10° short of locked, and the hands are placed again; the move fades in
    // as the figure's arm straightens, as for a weight above, so a pull-up leaves the bottom without a jump
    if(fx.length&&J.L.leg.an[1]>9&&J.R.leg.an[1]>9) for(let pass=0;pass<2;pass++){ let mv=[0,0,0];
      fx.forEach(sd=>{ const s=sd.toLowerCase(),ks=bi["upperarm_"+s],ke=bi["lowerarm_"+s],kw=bi["hand_"+s],Sh=S.X[ks],W=M(J[sd].wr),b=bendOf(sd);
        const ua=len(sub(jp(J0,ke),jp(J0,ks))),fa=len(sub(jp(J0,kw),jp(J0,ke))),l=ua+fa,dT=reachOf(s,Math.max(10,b)),d=len(sub(S.X[kw],Sh)),w=longW(b);
        if(!w||W[1]<Sh[1]+.6*l||d>=dT-.2) return; mv=addv(mv,nrm(sub(Sh,S.X[kw])).map(x=>x*w*(dT-d)/fx.length)); });
      if(len(mv)<=.1) break; S.X.forEach(x=>{ x[0]+=mv[0]; x[1]+=mv[1]; x[2]+=mv[2]; });
      fx.forEach(sd=>{ const W=sub(S.X[bi["hand_"+sd.toLowerCase()]],mv); place(S,sd,onBar[sd],onBar[sd].mode,addv(mid0,mv),W2=>elbowAt(sd,W2),W); }); }
    const grps={}; sides.filter(sd=>!onBar[sd].p.fixed).forEach(sd=>{ const g=onBar[sd].p.grp||("i"+onBar[sd].p.i); (grps[g]=grps[g]||[]).push(sd); });
    Object.keys(grps).forEach(g=>{ const e=avg(grps[g]); if(len(e)<=.1) return; shift[g]=addv(shift[g]||[0,0,0],e.map(x=>-x/k)); grps[g].forEach(sd=>{ onBar[sd]=Object.assign({},onBar[sd],{B0:sub(onBar[sd].B0,e)}); }); });
    // a bar that would pass through the head or the neck is cleared before the hands close. The skin of the head and neck
    // is measured where it really is (skinned); while any of it is within 0.6 cm of the bar's surface, the body steps away
    // from a fixed bar, or a free bar steps away from the body, in whichever of 16 directions round the bar clears the
    // skin most (a bar wedged under the chin against the neck gets out of the corner instead of into its other side),
    // and the hands are placed on it again
    // (any long bar but a curl bar: held underhand, it rides up the chest to the chin, where the figure has it)
    const gs=sides.filter(sd=>len(sub(onBar[sd].p.b,onBar[sd].p.a))*k>40&&(onBar[sd].p.fixed||onBar[sd].mode!=="under"));
    if(gs.length&&!J.backBar){ const p0=onBar[gs[0]].p,g=p0.grp||("i"+p0.i),hv=headVerts();
      // the smoothed way past the bar (hangPre, already applied), level: what is left to clear goes the same way
      const preH=p0.fixed&&hangPre&&len([hangPre[0],0,hangPre[2]])>1?nrm([hangPre[0],0,hangPre[2]]):null;
      // (a bar racked at the shoulders, a front rack: the chin lifts further, up to 24°, as a lifter's does to make room)
      const tipMax=onBar[gs[0]].B0[1]<=(S.X[bi.upperarm_l][1]+S.X[bi.upperarm_r][1])/2+4?24:14;
      // (only where the head lies along the bar itself: measured to the bar's endless line, a landmine's bar, angled from
      // the hand down to the floor, was pushed off the hand by a head it passed nowhere near)
      const LB=len(sub(onBar[gs[0]].p.b,onBar[gs[0]].p.a))*k,tH=dot(sub(S.X[bi.Head],onBar[gs[0]].B0),onBar[gs[0]].ax);
      if(tH>-12&&tH<LB+12){ let tip0=0;
      // a free bar starts from the rep's smoothed way past the head (see HANGT): the chin tucked, the bar stepped out
      // (kept only for a bar above the shoulders, a press passing the face: a racked bar settles on the shoulders one of
      // two ways from one frame to the next, and the table, kept to the larger, lifted a thruster's rack 10 cm)
      if(!p0.fixed&&!raw&&HANGT&&HANGT.src===figSrc&&F0.cyc!=null&&(HANGT.ht||HANGT.hb)){ const N=HANGT.N,u=F0.cyc/HANGT.T*N,i0=Math.floor(u),fr=u-i0,tAt=tb=>{ const a=tb[((i0%N)+N)%N],b=tb[(((i0+1)%N)+N)%N]; return a.map((x,q)=>x+(b[q]-x)*fr); };
        if(HANGT.ht){ const rv=tAt(HANGT.ht),a=len(rv); if(a>.2){ const nk=bi.neck_01; turn(S,nk,qaa(nrm(rv),a),S.X[nk].slice()); tip0=a; } }
        if(HANGT.hb){ const pb=tAt(HANGT.hb); if(len(pb)>.05){ const handAt=sd=>S.X[bi["hand_"+sd.toLowerCase()]]; shift[g]=addv(shift[g]||[0,0,0],pb.map(x=>-x/k));
          gs.forEach(sd=>{ onBar[sd]=Object.assign({},onBar[sd],{B0:sub(onBar[sd].B0,pb)}); const W=sub(handAt(sd),pb); place(S,sd,onBar[sd],onBar[sd].mode,mid0,W2=>elbowAt(sd,W2),W); }); } } }
      for(let it=0,tip=tip0;it<30;it++){ const ob=onBar[gs[0]],ax=ob.ax,ps=skinPts(S,hv); let mn=1e9; const near=[];
        const gapAt=(w,o)=>{ const d=addv(sub(w,ob.B0),o); return len(sub(d,ax.map(x=>x*dot(d,ax))))-ob.r; };
        ps.forEach(w=>{ const gg=gapAt(w,[0,0,0]); if(gg<mn) mn=gg; if(gg<8) near.push(w); });
        // a bar inside the head or neck goes out the way it is nearest (a press bar in front of the face, a fixed bar
        // with the body back from it), in one step; a bar touching the skin then edges off it. A free bar first has the
        // head tip back out of its way (up to 14°, as a lifter pulls the chin back to let a press pass), then moves the rest
        const hg=headGap(S,ob.B0,ax,ob.r);
        if(hg.gap<.6&&!p0.fixed&&tip<tipMax){ const nk=bi.neck_01,pv=S.X[nk].slice(),a=Math.min(tipMax-tip,Math.max(2,(.8-hg.gap)/12*57.3));
          let bs=0,bg=hg.gap; for(const sg of [1,-1]){ const q=qaa(ax,sg*a); turn(S,nk,q,pv); const gg=headGap(S,ob.B0,ax,ob.r).gap; turn(S,nk,qcon(q),pv); if(gg>bg+.05){ bg=gg; bs=sg; } }
          if(bs){ turn(S,nk,qaa(ax,bs*a),pv); tip+=a; if(tipMax<24) headTip=addv(headTip,ax.map(x=>x*bs*a)); continue; } tip=tipMax; }
        // out on the side the figure has the bar, in front of the shoulders or behind them (in front for a press), never
        // through to the other side; where the figure has it straight over the shoulders (a pull-up passing the face), in
        // front: deciding afresh each frame there flipped the body from one side of the bar to the other
        if(hg.gap<.6){ const fw=nrm(J.f),rf=dot(sub(B00[gs[0]],M(J.sh)),fw),side=(Math.abs(rf)>2?rf:1)*dot(hg.dir,fw)<0?-1:1,st=hg.dir.map(x=>-side*x*(.8-hg.gap)),handAt=sd=>S.X[bi["hand_"+sd.toLowerCase()]];
          // a hanging body draws back level from its bar, a few centimetres a step until the head is clear (as a lifter
          // takes the head back past the bar): pushed straight out of it, the way out swung from one frame to the next
          if(p0.fixed){ let h=[st[0],0,st[2]]; if(len(h)<.3*len(st)) h=[-fw[0],0,-fw[2]]; if(preH&&dot(h,preH)<0) h=preH; const sh2=nrm(h).map(x=>x*Math.min(3,.8-hg.gap));
            S.X.forEach(x=>{ x[0]+=sh2[0]; x[2]+=sh2[2]; }); hangShift=addv(hangShift,sh2); gs.forEach(sd=>{ const W=sub(handAt(sd),sh2); place(S,sd,onBar[sd],onBar[sd].mode,mid0,W2=>elbowAt(sd,W2),W); }); }
          // a free bar above the shoulders (a press passing the face) moves level, a few centimetres a step, out in front
          // of the face (behind the head where the figure has it behind, a behind-the-neck press), never up or down off its
          // path: pushed straight out of the head where it met the chin and neck, the way out turned downward and the bar
          // dropped 24 cm for a frame. A bar racked on the shoulders steps out of the skin as before (moved level, it left
          // the shoulders and the hands)
          else{ const shY=(S.X[bi.upperarm_l][1]+S.X[bi.upperarm_r][1])/2,above=ob.B0[1]>shY+4,st2=above?nrm([fw[0],0,fw[2]]).map(x=>-x*(rf<-2?-1:1)*Math.min(3,.8-hg.gap)):st;
            shift[g]=addv(shift[g]||[0,0,0],st2.map(x=>-x/k)); if(above) headBar=addv(headBar,st2); gs.forEach(sd=>{ onBar[sd]=Object.assign({},onBar[sd],{B0:sub(onBar[sd].B0,st2)}); const W=sub(handAt(sd),st2); place(S,sd,onBar[sd],onBar[sd].mode,mid0,W2=>elbowAt(sd,W2),W); }); }
          continue; }
        if(mn>=.6||!near.length) break;
        const sz=Math.min(1.2,.8-mn),p1=nrm(cross(ax,Math.abs(ax[1])<.9?[0,1,0]:[1,0,0])),p2=cross(ax,p1); let st=null,bm=mn;
        for(let i=0;i<16;i++){ const a=i*Math.PI/8,o=addv(p1.map(x=>x*Math.cos(a)*sz),p2.map(x=>x*Math.sin(a)*sz)); let m=1e9; for(const w of near){ const gg=gapAt(w,o); if(gg<m){ m=gg; if(m<=bm) break; } } if(m>bm){ bm=m; st=o; } }
        if(!st) break; const handAt=sd=>S.X[bi["hand_"+sd.toLowerCase()]];
        if(p0.fixed){ S.X.forEach(x=>{ x[0]+=st[0]; x[1]+=st[1]; x[2]+=st[2]; }); hangShift=addv(hangShift,st); gs.forEach(sd=>{ const W=sub(handAt(sd),st); place(S,sd,onBar[sd],onBar[sd].mode,mid0,W2=>elbowAt(sd,W2),W); }); }
        else{ shift[g]=addv(shift[g]||[0,0,0],st.map(x=>-x/k)); if(ob.B0[1]>(S.X[bi.upperarm_l][1]+S.X[bi.upperarm_r][1])/2+4) headBar=addv(headBar,st); gs.forEach(sd=>{ onBar[sd]=Object.assign({},onBar[sd],{B0:sub(onBar[sd].B0,st)}); const W=sub(handAt(sd),st); place(S,sd,onBar[sd],onBar[sd].mode,mid0,W2=>elbowAt(sd,W2),W); }); } } } }
    // ---- nothing goes into the body: a held weight moves out of the trunk, the legs and the head; a free hand out onto the
    // skin; then an elbow swings out round the line from shoulder to hand until the arm lies beside the body. Each move
    // is worked out over the whole rep first (CLR) and smoothed (HANGT.cl), so it comes and goes gently
    { CLR={}; ELRAW={}; ELFIN={}; const tb=!raw&&HANGT&&HANGT.src===figSrc&&F0.cyc!=null?HANGT.cl||{}:null,tAt=q=>{ const t=tb[q]; if(!t) return null; const N=HANGT.N,u=F0.cyc/HANGT.T*N,i0=Math.floor(u),fr=u-i0,a=t[((i0%N)+N)%N],b=t[(((i0+1)%N)+N)%N]; return a.map((x,j)=>x+(b[j]-x)*fr); };
      const handAt=sd=>S.X[bi["hand_"+sd.toLowerCase()]].slice(),gs2={}; ["L","R"].forEach(sd=>{ const o=onBar[sd]; if(o&&!o.p.fixed&&!o.rackF){ const g=o.p.grp||("i"+o.p.i); (gs2[g]=gs2[g]||[]).push(sd); } });
      const move=(g,e)=>{ shift[g]=addv(shift[g]||[0,0,0],e.map(x=>x/k)); gs2[g].forEach(sd=>{ onBar[sd]=Object.assign({},onBar[sd],{B0:addv(onBar[sd].B0,e)}); const W=addv(handAt(sd),e); place(S,sd,onBar[sd],onBar[sd].mode,mid0,W2=>elbowAt(sd,W2),W); }); };
      // a bar on the upper back lies on it: out along the back's own way until it no longer sinks in
      if(J.backBar) Object.keys(gs2).forEach(g=>{ let a=0; const p=props.find(p=>(p.grp||("i"+p.i))===g&&p.grip&&p.k==="cyl"); if(!p) return; const n=nrm(J.f).map(x=>-x); if(tb){ const e=tAt("g"+g); if(e&&len(e)>.05) move(g,e); return; }
        const c=M(addv(midp(p.a,p.b),shift[g]||[0,0,0])),t=[0,-n[2],n[1]],r=Math.min(1.5,p.r)*k; c[0]=0; skinPts(S,trunkVerts()).forEach(q=>{ const d=sub(q,c); if(Math.abs(d[0])>20||Math.abs(dot(d,t))>r) return; const h=dot(d,n); if(h<17) a=Math.max(a,h+r-.8); }); a=Math.min(17,a); if(a>.1){ const e=n.map(x=>x*a); CLR["g"+g]=e; move(g,e); } });
      if(!J.backBar&&!J.keep) Object.keys(gs2).forEach(g=>{ if(tb){ const e=tAt("g"+g); if(e&&len(e)>.05) move(g,e); return; }
        const two=gs2[g].length>1,sf=shift[g]||[0,0,0],pts=[]; props.forEach(p=>{ if((p.grp||("i"+p.i))!==g||p.ta||p.tb||p.k==="prism"&&!p.A) return; const w=q=>M(addv(q,sf));
          if(p.k==="cyl"){ const a=w(p.a),b=w(p.b),d=sub(b,a),L=len(d),r=p.r*k,n=Math.max(1,Math.ceil(L/2.5)); if(r>4){ const u=nrm(d),e1=nrm(cross(u,Math.abs(u[1])<.9?[0,1,0]:[1,0,0])),e2=cross(u,e1); [0,1].forEach(h=>[.45,.95].forEach(q=>{ for(let i=0;i<12;i++){ const c=Math.cos(i*Math.PI/6)*r*q,s=Math.sin(i*Math.PI/6)*r*q; pts.push([a.map((x,j)=>x+d[j]*h+e1[j]*c+e2[j]*s),.3]); } })); } else for(let i=0;i<=n;i++) pts.push([a.map((x,j)=>x+d[j]*i/n),r]); }
          else if(p.k==="sph") pts.push([w(p.c),p.r*k]); else if(p.k==="obox"){ const c=w(p.c); for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++) if(x||y||z) pts.push([c.map((v,j)=>v+(p.u[j]*p.h[0]*x+p.v[j]*p.h[1]*y+p.w[j]*p.h[2]*z)*k),.2]); } });
        if(!pts.length) return; const parts=TORSO.concat(LEGS,two&&!J.overhead?["head"]:["head"]); let e=[0,0,0];
        for(let it=0;it<14;it++){ let b=null; pts.forEach(([q,r])=>{ const z=bodyIn(S,addv(q,e),r,parts,.4); if(z&&(!b||z.d>b.d)) b=z; }); if(!b) break; let n=b.n; if(two&&Math.abs(n[0])<.95){ n=nrm([0,n[1],n[2]]); } e=addv(e,n.map(x=>x*Math.min(3,b.d))); if(len(e)>16){ e=nrm(e).map(x=>x*16); break; } }
        if(len(e)>.05){ CLR["g"+g]=e; move(g,e); } });
      // straight arms hanging in front of the body: where the forearms would run through the belly the hands go out from it
      if(!J.backBar&&!J.keep&&!J.crook) Object.keys(gs2).forEach(g=>{ const q="a"+g; if(tb){ const e=tAt(q); if(e&&len(e)>.05) move(g,e); return; }
        const two=gs2[g].length>1; let e=[0,0,0];
        for(let it=0;it<9;it++){ let b=null; gs2[g].forEach(sd=>{ const s=sd.toLowerCase(),Sh=S.X[bi["upperarm_"+s]],E=S.X[bi["lowerarm_"+s]],W0=S.X[bi["hand_"+s]],W=addv(W0,e),la=len(sub(E,Sh)),lf=len(sub(W0,E)),d=Math.min(la+lf-.1,len(sub(W,Sh))),u=nrm(sub(W,Sh)),x=(la*la-lf*lf+d*d)/(2*d),hh=Math.sqrt(Math.max(0,la*la-x*x)),e0=sub(E,Sh),pd=nrm(sub(e0,u.map(z=>z*dot(e0,u))));
            // the elbow may still swing out, up to 50°: the way round that clears the most
            let bs=null; [0,25,50].forEach(an=>{ const lat=sub(S.X[bi.upperarm_l],S.X[bi.upperarm_r]).map(z=>z*(sd==="L"?1:-1)),sg=dot(cross(u,pd),lat)>=0?1:-1,pr=qrot(qaa(u,sg*an),pd),Ex=addv(Sh,addv(u.map(z=>z*x),pr.map(z=>z*hh))); let m=null; [[Sh,Ex,.55,4.3],[Sh,Ex,.75,4.2],[Sh,Ex,.92,4],[Ex,W,.1,3.9],[Ex,W,.3,3.7],[Ex,W,.5,3.4],[Ex,W,.7,3],[Ex,W,.88,2.7]].forEach(([a,c,t,r])=>{ const z=bodyIn(S,addv(a,sub(c,a).map(y=>y*t)),r,TORSO,1.4); if(z&&(!m||z.d>m.d)) m=z; }); if(!bs||(m?m.d:0)<(bs.m?bs.m.d:0)-.2) bs={m}; });
            if(bs.m&&(!b||bs.m.d>b.d)) b=bs.m; });
          if(!b) break; let n=b.n; if(two&&Math.abs(n[0])<.97) n=nrm([0,n[1],n[2]]); if(two&&Math.abs(n[0])>=.97) break; n=nrm([n[0],n[1]*.3,n[2]]); e=addv(e,n.map(z=>z*Math.min(2.6,b.d))); if(len(e)>13){ e=nrm(e).map(z=>z*13); break; } }
        if(len(e)>.05){ CLR[q]=e; move(g,e); } });
      // free hands
      ["L","R"].forEach(sd=>{ if(onBar[sd]||J[sd].fore||(J[sd].flat&&!J[sd].flat.free)) return; const s=sd.toLowerCase(),kh=bi["hand_"+s],HP=[["hand_"+s,2.6],["middle_01_"+s,1.6],["index_01_"+s,1.5],["pinky_01_"+s,1.4],["middle_02_"+s,1.1],["middle_03_"+s,1],["index_03_"+s,1],["pinky_03_"+s,1],["thumb_02_"+s,1.2],["thumb_03_"+s,1.1]]; let e=tb?tAt("h"+sd):null;
        if(!tb){ e=[0,0,0]; for(let it=0;it<12;it++){ let b=null; HP.forEach(([n,r])=>{ const z=bodyIn(S,addv(S.X[bi[n]],e),r,TORSO.concat(["head"],LEGS),.3); if(z&&(!b||z.d>b.d)) b=z; });
            // (the elbow and the forearm below it go out about half as far as the hand does)
            const El=S.X[bi["lowerarm_"+s]],Hn=S.X[kh]; [[0,5,.5],[.15,5,.6],[.35,4.3,.7],[.55,3.6,.8]].forEach(([t,r,f])=>{ const z=bodyIn(S,El.map((x,j)=>x+(Hn[j]-x)*t+e[j]*f),r,TORSO,.3); if(z&&(!b||z.d>b.d)) b=z; }); if(!b) break; e=addv(e,b.n.map(x=>x*Math.min(2.5,b.d))); if(len(e)>14) break; } if(len(e)>.05) CLR["h"+sd]=e; }
        if(e&&len(e)>.05){ const Rh=S.R[kh].slice(),W=addv(S.X[kh],e); armIK(S,sd,W,poleOf(sd,W),1); turn(S,kh,qmul(Rh,qcon(S.R[kh])),S.X[kh].slice()); } });
      // elbows
      ["L","R"].forEach(sd=>{ const s=sd.toLowerCase(),ks=bi["upperarm_"+s],ke=bi["lowerarm_"+s],kh=bi["hand_"+s],Sh=S.X[ks].slice(),E=S.X[ke].slice(),W=S.X[kh].slice(),u=nrm(sub(W,Sh)),e0=sub(E,Sh),pe=sub(e0,u.map(x=>x*dot(e0,u))); if(len(pe)>.3) ELRAW[s]=nrm(pe); if(J[sd].fore) return;
        let a=tb?(tAt("e"+sd)||[0])[0]:0;
        if(!tb&&len(pe)>3){ const o2=s==="l"?"r":"l",parts=TORSO.concat(["head"]),deep=th=>{ const Ex=addv(Sh,qrot(qaa(u,th),e0)); let m=0; [[.5,4.6],[.7,4.3],[.9,4.1]].forEach(([t,r])=>{ const z=bodyIn(S,addv(Sh,sub(Ex,Sh).map(x=>x*t)),r,parts,2.2); if(z) m=Math.max(m,z.d); }); [[.05,4],[.25,4],[.45,3.6],[.65,3.1],[.82,2.7]].forEach(([t,r])=>{ const z=bodyIn(S,addv(Ex,sub(W,Ex).map(x=>x*t)),r,parts.concat(LEGS),1); if(z) m=Math.max(m,z.d+.6); }); return m; };
          const d0=deep(0); if(d0>0){ // outward: the turn that takes the elbow away from the body's middle
            const lat=nrm(sub(S.X[bi.upperarm_l],S.X[bi.upperarm_r])).map(x=>x*(sd==="L"?1:-1)),dl=dot(sub(qrot(qaa(u,10),e0),e0),lat)/len(pe),sg=dl>=0?1:-1; let bs=d0,ba=0; if(Math.abs(dl)>.03) for(let q=5;q<=50&&bs>0;q+=5){ const d=deep(sg*q); if(d<bs-.25){ bs=d; ba=sg*q; if(d<=0) break; } } a=ba*Math.min(1,(len(pe)-3)/4); } if(a) CLR["e"+sd]=[a,0,0]; }
        if(Math.abs(a)>.2){ turn(S,ks,qaa(u,a),Sh); turn(S,kh,qaa(u,-a),S.X[kh].slice()); } }); }
    // the elbow's place on its circle round the line from shoulder to hand, evened out over the rep (see HANGT.ef)
    ["L","R"].forEach(sd=>{ if(J[sd].fore) return; const s=sd.toLowerCase(),ks=bi["upperarm_"+s],kh=bi["hand_"+s],Sh=S.X[ks].slice(),u=nrm(sub(S.X[kh],Sh)),sq=v=>sub(v,u.map(x=>x*dot(v,u))),pe=sq(sub(S.X[bi["lowerarm_"+s]],Sh));
      if(raw){ ELFIN[s]=pe; return; } const tb=HANGT&&HANGT.src===figSrc&&F0.cyc!=null?HANGT.ef:null; if(!tb) return; const N=HANGT.N,q=F0.cyc/HANGT.T*N,i0=Math.floor(q),fr=q-i0,a=tb[((i0%N)+N)%N][s],b=tb[(((i0+1)%N)+N)%N][s]; if(!a||!b) return;
      const g=sq(a.map((x,i)=>x+(b[i]-x)*fr)); if(len(pe)<.5||len(g)<.5) return; const th=Math.atan2(dot(cross(pe,g),u),dot(pe,g))/R3*Math.min(1,(len(g)-.5)/2); if(Math.abs(th)>.2){ turn(S,ks,qaa(u,th),Sh); turn(S,kh,qaa(u,-th),S.X[kh].slice()); } });
    // how the arm's turn is shared along it, worked out afresh from where the joints ended up (so it is as smooth as they
    // are: carried over from step to step of the placing, the upper arm spun 95° about its length in a frame as a press
    // locked out). The upper arm turns until the elbow's hinge lies across the bend; from there the forearm rolls the
    // palm (0° thumb up, about 85° each way), most of it in the forearm, the rest at the wrist (FOREARM_TWIST). What is
    // past that range turns the upper arm at the shoulder, as it does in life, as far as the elbow is near straight
    // (all of it to 15° of bend, none from 45°, where the hinge sets it)
    ["L","R"].forEach(sd=>{ const s=sd.toLowerCase(),ks=bi["upperarm_"+s],ke=bi["lowerarm_"+s],kw=bi["hand_"+s],a2=nrm(sub(S.X[ke],S.X[ks])),f=nrm(sub(S.X[kw],S.X[ke])),nd=cross(a2,f),bend=Math.acos(Math.max(-1,Math.min(1,dot(a2,f))))/R3;
      const lay=(k,q)=>{ S.R[k]=qmul(q,S.R[k]); },sq=v=>nrm(sub(v,a2.map(x=>x*dot(v,a2))));   // a bone turned about its own length: what hangs from it stays where it is
      // (nearly straight the bend shows no plane of its own: the hinge takes it from the way the elbow points by its rule)
      const bw=Math.max(0,Math.min(1,(bend-5)/12)),Wh=S.X[kw],un=nrm(sub(Wh,S.X[ks])),pq=bw<1?poleOf(sd,Wh):null,pr=pq&&sub(pq,un.map(x=>x*dot(pq,un))),n1=pr&&len(pr)>.1?nrm(cross(nrm(pr),un)):null,n0=len(nd)>1e-3?nrm(nd):null;
      const nq=n0&&n1?addv(n0.map(x=>x*bw),n1.map(x=>x*(1-bw))):n0||n1;
      if(nq&&len(nq)>.05){ const h=sq(qrot(S.R[ks],hingeAxis(sd))),np=sq(nq); lay(ks,qaa(a2,Math.atan2(dot(cross(h,np),a2),dot(h,np))/R3)); }
      const fore0=()=>{ const a=qrot(S.R[ks],nrm(sub(jp(J0,kw),jp(J0,ke)))); return qmul(qbetween(a,f),S.R[ks]); };
      const roll=()=>{ const q=qmul(S.R[kw],qcon(fore0())),t=2*Math.atan2(dot([q[0],q[1],q[2]],f),q[3])/R3; return ((t+180)%360+360)%360-180; };
      let P=roll(); const over=P-Math.max(-ROLL,Math.min(ROLL,P)); if(over){ const u=Math.max(0,Math.min(1,(45-bend)/30)); lay(ks,qaa(a2,over*u*u*(3-2*u))); P=roll(); }
      S.R[ke]=qmul(qaa(f,Math.max(-95,Math.min(95,P*FOREARM_TWIST))),fore0()); });
    sides.forEach(sd=>close(S,sd,onBar[sd]));
    // a bar carried in the crooks of the elbows (a Zercher squat): it lies where this body's own elbows are
    if(J.crook){ const p=props.find(p=>p.grp==="bb"&&p.k==="cyl"),q=["l","r"].map(s=>{ const E=S.X[bi["lowerarm_"+s]],a=nrm(sub(S.X[bi["upperarm_"+s]],E)),b=nrm(sub(S.X[bi["hand_"+s]],E)),n=nrm(addv(a,b)); return addv(E,n.map(x=>x*(p.r*k+4.4))); }),c=midp(q[0],q[1]),m=M(midp(p.a,p.b)); shift.bb=[0,(c[1]-m[1])/k,(c[2]-m[2])/k]; }
    const mv=(p,q,to)=>{ const o=to&&onBar[to],g=o?o.p.grp||("i"+o.p.i):p.grp||("i"+p.i); return q&&shift[g]?addv(q,shift[g]):q; };   // to: a cable's end goes with the handle in that hand
    if(both!=null){ const p=props[both],ax=nrm(sub(p.b,p.a)); props[both]=Object.assign({},p,{a:sub(p.a,ax.map(x=>x*5/k)),b:addv(p.b,ax.map(x=>x*5/k))}); }
    figProps=props.map(p=>Object.assign({},p,{a:p.a&&M(mv(p,p.a,p.ta)),b:p.b&&M(mv(p,p.b,p.tb)),c:p.c&&M(mv(p,p.c)),A:p.A&&p.A.map(q=>M(mv(p,q))),B:p.B&&p.B.map(q=>M(mv(p,q))),h:p.h&&p.h.map(x=>x*k),r:p.r&&p.r*k}));
    if(!raw&&HANGT&&HANGT.pads&&HANGT.src===figSrc&&HANGT.pads.n===figProps.length) figProps=figProps.map((p,j)=>HANGT.pads[j]&&padBox(p)?padMove(p,HANGT.pads[j]):p);
    // a machine's cushion slides along its thickness until the body rests on it (8 mm into the foam), its board with it
    { const fv=figProps.filter(p=>p.fit&&!p.fit.of); if(fv.length&&!raw){ const still=HANGT&&HANGT.src===figSrc&&HANGT.pads&&HANGT.pads.fits,Q=skinPts(S,seatVerts()),sh={};
        fv.forEach(p=>{ const n=p.v.map(x=>x*p.fit.s),mn=still&&still[p.fit.g]!=null?still[p.fit.g]:fitGap(p,p.fit.on?skinPts(S,limbVerts(p.fit.on)):Q); if(mn<1e8) sh[p.fit.g]=n.map(x=>x*Math.max(-(p.fit.m||9),Math.min(p.fit.m||9,mn+.8))); });
        figProps.forEach(p=>{ if(p.fit&&sh[p.fit.g]){ const e=sh[p.fit.g]; if(!p.fit.arm){ p.c=addv(p.c,e); return; } const a=addv(sub(p.c,p.w.map(x=>x*p.h[2])),e),b=addv(p.c,p.w.map(x=>x*p.h[2])),d=sub(b,a); p.c=midp(a,b); p.h=[p.h[0],p.h[1],Math.max(.5,len(d)/2)]; if(dot(d,p.w)<0) p.h[2]=.5; } }); } }
    // a piece laid on the body (a weighted plank's plate) settles onto the skin under it: the avatar's back is not
    // where the flat figure's outline is
    figProps.forEach(p=>{ if(!p.rest||p.k!=="cyl") return; const c=midp(p.a,p.b),hh=len(sub(p.b,p.a))/2,w0=skinPts(S,trunkVerts()).filter(w=>Math.hypot(w[0]-c[0],w[2]-c[2])<p.r*.97&&w[1]>c[1]-14),pk=[null,null]; if(!w0.length) return;
      w0.forEach(w=>{ const i=w[2]<c[2]?0:1; if(!pk[i]||w[1]>pk[i][1]) pk[i]=w; }); const sl=pk[0]&&pk[1]&&pk[1][2]-pk[0][2]>5?Math.max(-.6,Math.min(.6,(pk[1][1]-pk[0][1])/(pk[1][2]-pk[0][2]))):0,n=nrm([0,1,-sl]); let d=-1e9; w0.forEach(w=>{ d=Math.max(d,dot(sub(w,c),n)); });
      p.a=addv(c,n.map(x=>x*(d-.4))); p.b=addv(c,n.map(x=>x*(d-.4+2*hh))); });
    figProps.forEach(p=>{ if(!p.rest||!p.A) return; const pts=p.A.concat(p.B),xs=pts.map(q=>q[0]),zs=pts.map(q=>q[2]),bot=Math.min(...pts.map(q=>q[1])),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
      let top=-1e9; skinPts(S,trunkVerts()).forEach(w=>{ if(w[0]>x0&&w[0]<x1&&w[2]>z0&&w[2]<z1&&w[1]<bot+30) top=Math.max(top,w[1]); });
      if(top>-1e9){ const zm=(z0+z1)/2,pk=[null,null],w0=skinPts(S,trunkVerts()).filter(w=>w[0]>x0&&w[0]<x1&&w[2]>z0&&w[2]<z1&&w[1]<bot+30); w0.forEach(w=>{ const i=w[2]<zm?0:1; if(!pk[i]||w[1]>pk[i][1]) pk[i]=w; });
        // tipped to lie on the back's slope: on the highest skin toward each of its ends
        const sl=pk[0]&&pk[1]&&pk[1][2]-pk[0][2]>5?Math.max(-.45,Math.min(.45,(pk[1][1]-pk[0][1])/(pk[1][2]-pk[0][2]))):0; let dy=-1e9; w0.forEach(w=>{ dy=Math.max(dy,w[1]-bot-sl*(w[2]-zm)); });
        const mvp=q=>[q[0],q[1]+dy-.3+sl*(q[2]-zm),q[2]-sl*(q[1]-bot)]; p.A=p.A.map(mvp); p.B=p.B.map(mvp); } });
    clearHead(S);
    // near the floor (a push-up's bottom, lying face down) the head lifts from the neck until it is clear of it
    { const td=nrm(sub(J.sh,J.hip)),hy=S.X[bi.Head][1]; if(hy<24&&Math.abs(td[1])<.75){ const ax=qrot(S.R[bi.spine_03],[1,0,0]);
        for(let it=0;it<4;it++){ let mn=1e9,at=null; skinPts(S,headVerts()).forEach(w=>{ if(w[1]<mn){ mn=w[1]; at=w; } }); if(mn>=.25) break;
          const r=sub(at,S.X[bi.neck_01]),dy=cross(ax,r)[1]; if(Math.abs(dy)<2) break; const an=Math.max(-14,Math.min(14,(.4-mn)/dy/R3)); [bi.neck_01,bi.Head].forEach(b=>turn(S,b,qaa(ax,an/2),S.X[b])); } } }
    GIRDLED=null; figJ=null;
    return S; }
  // the equipment as triangles, one group per shape: a cylinder from a to b of radius r, a sphere about c, a box about c
  // along axes u, v, w with half-sizes h, and a prism between two matching outlines A and B (the flat figure's pads)
  let PCACHE=[];
  function propMesh(){ const P2=[],N2=[],G=[],tri=(a,b,c,n)=>{ P2.push(...a,...b,...c); N2.push(...n,...n,...n); },face=(a,b,c)=>tri(a,b,c,nrm(cross(sub(b,a),sub(c,a))));
    // a turned shape: a profile of [along the axis, radius] points swung round the axis, each stretch with its own normal
    const lathe=(c,ax,pf,n)=>{ const u=nrm(cross(ax,Math.abs(ax[1])<.9?[0,1,0]:[1,0,0])),v=cross(ax,u),dir=[]; for(let i=0;i<=n;i++){ const th=2*Math.PI*i/n,q=Math.cos(th),w=Math.sin(th); dir.push([0,1,2].map(k=>u[k]*q+v[k]*w)); }
      for(let j=0;j<pf.length-1;j++){ const [h0,r0]=pf[j],[h1,r1]=pf[j+1],l=Math.hypot(h1-h0,r1-r0)||1,na=-(r1-r0)/l,nr=(h1-h0)/l;
        for(let i=0;i<n;i++){ const A=dir[i],B=dir[i+1],pt=(d,h,r)=>[0,1,2].map(k=>c[k]+ax[k]*h+d[k]*r),nn=d=>[0,1,2].map(k=>ax[k]*na+d[k]*nr),a0=pt(A,h0,r0),a1=pt(A,h1,r1),b0=pt(B,h0,r0),b1=pt(B,h1,r1),nA=nn(A),nB=nn(B);
          if(r0>0){ P2.push(...a0,...a1,...b0); N2.push(...nA,...nA,...nB); } if(r1>0){ P2.push(...b0,...a1,...b1); N2.push(...nB,...nA,...nB); } } } };
    // a slab between two matching outlines with its corners and edges rounded by r (a cushion, a square steel tube); an
    // outline with an inward corner keeps its sharp edges
    const slab=(A,B,r)=>{ const n=A.length,ax=sub(B[0],A[0]),D=len(ax),w=nrm(ax); if(D<.05||n<3) return; let e1=null; for(let i=0;i<n&&!e1;i++){ const d=sub(A[(i+1)%n],A[i]); if(len(d)>.3) e1=nrm(sub(d,w.map(x=>x*dot(d,w)))); } if(!e1) return; const e2=cross(w,e1);
      let q=A.map(p=>{ const d=sub(p,A[0]); return [dot(d,e1),dot(d,e2)]; }).filter((p,i,a)=>{ const m=a[(i+1)%a.length]; return Math.hypot(p[0]-m[0],p[1]-m[1])>.05; }); let ar=0; q.forEach((p,i)=>{ const m=q[(i+1)%q.length]; ar+=p[0]*m[1]-m[0]*p[1]; }); if(ar<0) q=q.reverse();
      const m=q.length,ed=q.map((p,i)=>{ const z=q[(i+1)%m],l=Math.hypot(z[0]-p[0],z[1]-p[1]); return [(z[1]-p[1])/l,-(z[0]-p[0])/l,l]; }); r=Math.min(r,D*.48,Math.min(...ed.map(x=>x[2]))*.48);
      let ok=m>2; for(let i=0;i<m;i++){ const u=ed[(i+m-1)%m],v=ed[i]; if(u[0]*v[1]-u[1]*v[0]<-.01) ok=false; }
      // the narrowest way across the outline bounds the rounding too (a flat pad drawn as a slanted polygon)
      if(ok) for(let i=0;i<m;i++){ let far=0; q.forEach(p=>{ far=Math.max(far,-((p[0]-q[i][0])*ed[i][0]+(p[1]-q[i][1])*ed[i][1])); }); r=Math.min(r,far*.48); }
      const P=(x,y,h)=>[0,1,2].map(k=>A[0][k]+e1[k]*x+e2[k]*y+w[k]*h);
      if(!ok||r<.05){ for(let i=1;i<n-1;i++){ face(A[0],A[i],A[i+1]); face(B[0],B[i+1],B[i]); } for(let i=0;i<n;i++){ const j=(i+1)%n; face(A[i],B[i],B[j]); face(A[i],B[j],A[j]); } return; }
      const ci=q.map((p,i)=>{ const u=ed[(i+m-1)%m],v=ed[i],c=1+u[0]*v[0]+u[1]*v[1]; return [p[0]-r*(u[0]+v[0])/c,p[1]-r*(u[1]+v[1])/c]; }),seg=r>1.4?3:2,O=[];
      q.forEach((p,i)=>{ const u=ed[(i+m-1)%m],v=ed[i],t=Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]),ns=Math.max(1,Math.ceil(seg*t/1.6)); for(let k=0;k<=ns;k++){ const a=t*k/ns,c=Math.cos(a),z=Math.sin(a); O.push([ci[i],[u[0]*c-u[1]*z,u[0]*z+u[1]*c]]); } });
      const rings=[]; for(let k=0;k<=seg;k++){ const f=Math.PI/2*(1-k/seg); rings.push([r*Math.cos(f),r-r*Math.sin(f),Math.cos(f),-Math.sin(f)]); } rings.slice().reverse().forEach(([o,h,c,z])=>rings.push([o,D-h,c,-z]));
      const vt=(o,g)=>[P(o[0][0]+o[1][0]*g[0],o[0][1]+o[1][1]*g[0],g[1]),[0,1,2].map(k=>(e1[k]*o[1][0]+e2[k]*o[1][1])*g[2]+w[k]*g[3])];
      const Rg=rings.map(g=>O.map(o=>vt(o,g)));
      for(let k=0;k<Rg.length-1;k++) for(let i=0;i<O.length;i++){ const j=(i+1)%O.length,a=Rg[k][i],b=Rg[k][j],c=Rg[k+1][j],d=Rg[k+1][i]; P2.push(...a[0],...b[0],...c[0],...a[0],...c[0],...d[0]); N2.push(...a[1],...b[1],...c[1],...a[1],...c[1],...d[1]); }
      const wn=w.map(x=>-x); for(let i=1;i<m-1;i++){ tri(P(...ci[0],0),P(...ci[i+1],0),P(...ci[i],0),wn); tri(P(...ci[0],D),P(...ci[i],D),P(...ci[i+1],D),w); } };
    const EDGE={pad:2.4,block:1,plate:.8,frame:1.1,stack:.35};
    const build=p=>{
      if(p.k==="cyl"){ const ax=nrm(sub(p.b,p.a)),t=len(sub(p.b,p.a))/2,c=midp(p.a,p.b),r=p.r;
        // a weight plate: a raised rim, a dished face and a hub; anything else a plain cylinder with its edges broken
        if(p.col==="plate"&&r>=9&&t<r*.6){ const hb=Math.min(4.6,r*.24),f=t*.55,half=[[f*1.25,0],[f*1.25,hb],[f,hb+.5],[f,r*.76],[t,r*.81],[t,r*.965],[t-Math.min(.9,t*.4),r]]; lathe(c,ax,half.map(([h,q])=>[-h,q]).concat(half.slice().reverse()),48); }
        // a round cushion (a roller pad): its ends rounded over
        else if(p.col==="pad"&&r>2){ const e=Math.min(1.6,r*.4,t*.5),z=[0,.5,1].map(u=>u*Math.PI/2); lathe(c,ax,[[-t,0]].concat(z.map(a=>[-t+e-e*Math.cos(a),r-e+e*Math.sin(a)]),z.slice().reverse().map(a=>[t-e+e*Math.cos(a),r-e+e*Math.sin(a)]),[[t,0]]),24); }
        else{ const e=Math.min(p.col==="plate"?.9:.35,r*.3,t*.5); lathe(c,ax,[[-t,0],[-t,r-e],[-t+e,r],[t-e,r],[t,r-e],[t,0]],p.col==="plate"||r>3?28:14); } }
      else if(p.k==="sph"){ const nu=r3(p.r),nv=Math.round(nu*.6),pt=(i,j)=>{ const th=2*Math.PI*i/nu,ph=Math.PI*j/nv,n=[Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th)]; return [addv(p.c,n.map(x=>x*p.r)),n]; };
        for(let i=0;i<nu;i++) for(let j=0;j<nv;j++){ const [a,na]=pt(i,j),[b,nb2]=pt(i+1,j),[c,nc]=pt(i+1,j+1),[d2,nd]=pt(i,j+1); P2.push(...a,...b,...c,...a,...c,...d2); N2.push(...na,...nb2,...nc,...na,...nc,...nd); } }
      else if(p.k==="obox"){ const o=[0,1,2].sort((x,y)=>p.h[x]-p.h[y]),U=[p.u,p.v,p.w],C=(a,b,c)=>[0,1,2].map(q=>p.c[q]+U[o[0]][q]*a*p.h[o[0]]+U[o[1]][q]*b*p.h[o[1]]+U[o[2]][q]*c*p.h[o[2]]),
          // extruded along its longest side when it is a bar, across its thinnest when it is a board
          bar=p.h[o[1]]<p.h[o[2]]*.45||p.col!=="pad"&&p.h[o[1]]<5; if(bar) slab([C(-1,-1,-1),C(1,-1,-1),C(1,1,-1),C(-1,1,-1)],[C(-1,-1,1),C(1,-1,1),C(1,1,1),C(-1,1,1)],p.e||EDGE[p.col]||.6); else slab([C(-1,-1,-1),C(-1,1,-1),C(-1,1,1),C(-1,-1,1)],[C(1,-1,-1),C(1,1,-1),C(1,1,1),C(1,-1,1)],p.e||EDGE[p.col]||.6); }
      else if(p.k==="prism") slab(p.A,p.B,p.e||EDGE[p.col]||.6); };
    const r3=r=>r>9?28:r>4?18:12;
    // a piece that has not moved since the last frame keeps its triangles
    const out=[]; let nv=0; figProps.forEach((p,i)=>{ if(p.hid) return; const sg=[p.k==="cyl"?1:p.k==="sph"?2:p.k==="obox"?3:4,p.r||0,p.e||0]; ["a","b","c","u","v","w","h"].forEach(q=>{ if(p[q]) sg.push(...p[q]); }); if(p.A) p.A.concat(p.B).forEach(q=>sg.push(...q));
      const cn=p.wall?(p.wall>0?'wall+':'wall-'):p.col; let c=PCACHE[i]; if(!c||c.col!==cn||c.sg.length!==sg.length||c.sg.some((x,j)=>Math.abs(x-sg[j])>1e-4)){ P2.length=0; N2.length=0; build(p); c=PCACHE[i]={col:cn,sg,P:new Float32Array(P2),N:new Float32Array(N2)}; } out.push(c); nv+=c.P.length; });
    PCACHE.length=figProps.length; const PP=new Float32Array(nv),NN=new Float32Array(nv); let at=0; out.forEach(c=>{ PP.set(c.P,at); NN.set(c.N,at); const g=G[G.length-1],n=c.P.length/3; if(g&&g[0]===c.col) g[2]+=n; else G.push([c.col,at/3,n]); at+=c.P.length; });
    return {P:PP,N:NN,G}; }
  const PVS="attribute vec3 p;attribute vec3 n;uniform mat4 PV;uniform mat3 R;uniform vec3 O;varying vec3 vn;varying vec3 vw;void main(){vn=R*n;vw=R*(p-O);gl_Position=PV*vec4(vw,1.0);}";
  const PFS=HP+"varying vec3 vn;varying vec3 vw;uniform vec3 col;uniform float gs;"+LIT+"void main(){gl_FragColor=vec4(lit(col,normalize(vn),vw,gs),1.0);}";
  const isDark=()=>document.documentElement.classList.contains("dark");
  function link(vs,fs,un){ const p=gl.createProgram(); gl.attachShader(p,sh(gl.VERTEX_SHADER,vs)); gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs)); gl.linkProgram(p); const o={p}; un.forEach(u=>{ o[u]=gl.getUniformLocation(p,u); }); return o; }
  function drawProps(v,m,dk){ if(!m) return; if(!pprog){ pprog=gl.createProgram(); gl.attachShader(pprog,sh(gl.VERTEX_SHADER,PVS)); gl.attachShader(pprog,sh(gl.FRAGMENT_SHADER,PFS)); gl.linkProgram(pprog);
      ["PV","R","O","col","eye","dk","gs"].forEach(u=>{ PU[u]=gl.getUniformLocation(pprog,u); }); ["p","n"].forEach(a=>{ PA[a]=gl.getAttribLocation(pprog,a); PB[a]=gl.createBuffer(); }); }
    ["p","n","c","gf"].forEach(a=>gl.disableVertexAttribArray(A[a]));
    // the equipment stays quiet, so the working muscles are the only strong colour: graphite plates, steel bars, grey pads
    const cs=getComputedStyle(document.documentElement),cv2=(k,d)=>rgb(cs.getPropertyValue(k)||d),cols={bar:cv2("--av-bar","#8b8c94"),plate:cv2("--av-plate","#4b4c54"),pad:cv2("--av-pad","#3f4047"),frame:cv2("--av-frame","#b4b5bd"),block:cv2("--av-block","#a4a5ad"),stack:cv2("--av-stack","#5c5d66"),rub:cv2("--av-rub","#2c2d32"),band:cv2("--av-band","#4f8296"),cloth:cv2("--av-cloth","#d9d6cf")};
    gl.useProgram(pprog); gl.uniformMatrix4fv(PU.PV,false,new Float32Array(v.PV)); gl.uniformMatrix3fv(PU.R,false,new Float32Array(rot())); gl.uniform3fv(PU.O,new Float32Array(ctrNow())); gl.uniform3fv(PU.eye,new Float32Array(v.eye)); gl.uniform1f(PU.dk,dk?1:0);
    [["p",m.P],["n",m.N]].forEach(([a,arr])=>{ gl.bindBuffer(gl.ARRAY_BUFFER,PB[a]); gl.bufferData(gl.ARRAY_BUFFER,arr,gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(PA[a]); gl.vertexAttribPointer(PA[a],3,gl.FLOAT,false,0,0); });
    m.G.forEach(([c,st,n])=>{ const wl=/^wall/.test(c)?(c==='wall+'?1:-1):0; if(wl){ if(rot()[8]*wl<-.25) return; c='block'; }   // (a wall seen from behind would hide the person: left out from there)
      gl.uniform3fv(PU.col,new Float32Array(cols[c]||cols.pad)); gl.uniform1f(PU.gs,({bar:.34,plate:.05,pad:.10,frame:.16,stack:.12,rub:.04})[c]||.02); gl.drawArrays(gl.TRIANGLES,st,n); });
    ["p","n"].forEach(a=>gl.disableVertexAttribArray(PA[a])); }
  // the floor: no disc, only the shadow the body and the equipment leave on it. They are drawn from below into a small
  // picture, darker the nearer the floor they are, the picture is blurred, and a flat patch of floor shows it, fading out
  // to nothing toward its edge
  const SN=256; let SH=null;
  function drawFloor(v,pm,dk,w,h){ if(!SH||SH.gl!==gl){ const tex=()=>{ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,SN,SN,0,gl.RGBA,gl.UNSIGNED_BYTE,null); [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(([a,b])=>gl.texParameteri(gl.TEXTURE_2D,a,b)); return t; };
      const fb=(t,dep)=>{ const f=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,f); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0); if(dep){ const r=gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER,r); gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,SN,SN); gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,r); } return f; };
      const t0=tex(),t1=tex(),qv="attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
      SH={gl,t0,t1,f0:fb(t0,true),f1:fb(t1,false),q:gl.createBuffer(),pb:gl.createBuffer(),
        a:link("attribute vec3 p;uniform vec4 bx;varying float y;void main(){y=p.y;gl_Position=vec4((p.x-bx.x)/bx.z,(p.z-bx.y)/bx.z,clamp(p.y/300.,0.,1.)*1.9-.95,1.);}",HP+"varying float y;void main(){float a=exp(-max(y,0.)/26.);gl_FragColor=vec4(a);}",["bx"]),
        b:link(qv,HP+"varying vec2 u;uniform sampler2D t;uniform vec2 d;void main(){float s=0.,k=0.;for(int i=-10;i<=10;i++){float x=float(i),g=exp(-x*x/40.);s+=texture2D(t,u+d*x).r*g;k+=g;}gl_FragColor=vec4(s/k);}",["t","d"]),
        c:link("attribute vec2 p;uniform vec4 bx;uniform mat4 PV;uniform mat3 R;uniform vec3 O;varying vec2 u;void main(){u=p;gl_Position=PV*vec4(R*(vec3(bx.x+p.x*bx.z,0.,bx.y+p.y*bx.z)-O),1.);}",HP+"varying vec2 u;uniform sampler2D t;uniform float dk;void main(){float r=length(u),e=1.-smoothstep(.55,1.,r),s=texture2D(t,u*.5+.5).r,g=(dk>.5?.05:.045)*e,a=clamp(s*1.15,0.,1.)*(dk>.5?.62:.34)*e;vec3 c=dk>.5?vec3(1.):vec3(.25,.26,.32);gl_FragColor=vec4(c*g*(1.-a),g*(1.-a)+a);}",["bx","PV","R","O","t","dk"])};
      gl.bindBuffer(gl.ARRAY_BUFFER,SH.q); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW); }
    const bx=new Float32Array(figVB?[figVB.c[0]*figK,figVB.c[2]*figK,Math.max(80,Math.hypot(figVB.h[0],figVB.h[2])*figK*1.15),0]:[0,0,85,0]),at=(pr,b,arr,n)=>{ const l=gl.getAttribLocation(pr.p,"p"); gl.bindBuffer(gl.ARRAY_BUFFER,b); if(arr) gl.bufferData(gl.ARRAY_BUFFER,arr,gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l,n,gl.FLOAT,false,0,0); return l; };
    for(let i=0;i<8;i++) gl.disableVertexAttribArray(i);
    gl.disable(gl.CULL_FACE); gl.viewport(0,0,SN,SN); gl.bindFramebuffer(gl.FRAMEBUFFER,SH.f0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.useProgram(SH.a.p); gl.uniform4fv(SH.a.bx,bx);
    let l=at(SH.a,B.p,null,3); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,B.ix); gl.drawElements(gl.TRIANGLES,FINE.ix.length,gl.UNSIGNED_SHORT,0); if(pm&&pm.P.length){ l=at(SH.a,SH.pb,pm.P,3); gl.drawArrays(gl.TRIANGLES,0,pm.P.length/3); } gl.disableVertexAttribArray(l);
    gl.disable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE0); gl.useProgram(SH.b.p); gl.uniform1i(SH.b.t,0); l=at(SH.b,SH.q,null,2);
    [[SH.f1,SH.t0,[1/SN,0]],[SH.f0,SH.t1,[0,1/SN]]].forEach(([f,t,d])=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,f); gl.bindTexture(gl.TEXTURE_2D,t); gl.uniform2fv(SH.b.d,new Float32Array(d)); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); }); gl.disableVertexAttribArray(l);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.viewport(0,0,w,h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(SH.c.p); gl.uniform4fv(SH.c.bx,bx); gl.uniformMatrix4fv(SH.c.PV,false,new Float32Array(v.PV)); gl.uniformMatrix3fv(SH.c.R,false,new Float32Array(rot())); gl.uniform3fv(SH.c.O,new Float32Array(ctrNow())); gl.uniform1i(SH.c.t,0); gl.uniform1f(SH.c.dk,dk?1:0); gl.bindTexture(gl.TEXTURE_2D,SH.t0);
    l=at(SH.c,SH.q,null,2); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); gl.disableVertexAttribArray(l); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); }
  const bound=new WeakSet();
  // the avatar's arm and trunk against its leg (thigh and shin), for the figure to pose its 3D view with this body's own
  // proportions (trunk: the hip joints' middle to the shoulder joints' middle)
  function armRatio(){ if(!J0||!data) return null; const b=data.bi,p=n=>jp(J0,b[n]),d=(a,c)=>len(sub(p(a),p(c))),lg=d("thigh_l","calf_l")+d("calf_l","foot_l");
    return {ankle:p("foot_l")[1]/lg,ua:d("upperarm_l","lowerarm_l")/lg,fa:d("lowerarm_l","hand_l")/lg,torso:len(sub(midp(p("upperarm_l"),p("upperarm_r")),midp(p("thigh_l"),p("thigh_r"))))/lg}; }
  return {supported, show, load, NAMES, armRatio, perform:g=>perform(MOVE[g]||g), clear:()=>{ if(pick&&gl) setPick(0); },
    // select: highlights a group quietly (no callback); turnTo: eases the body round to a yaw
    skin:t=>setSkin(t), _skinT:()=>({t:skinT,op:skinOp(),solid:skinSolid(),col:SC&&Array.from(SC.slice(0,3*mdl.n))}), pinch, zlabel, znext, zoom:z=>{ zset({z,x:0,y:0},true); },
    focusFace:on=>{ const z=on?.2:1; if(zmTo!==z){ zmTo=z; zset({z:1,x:0,y:0},true); if(on){ yawTo=0; } kick(); } },
    // light: a single muscle (or part of the skeleton) lit alone, nothing else coloured; headAt: the single muscle last tapped, among the tapped group's when given (at a group's edge the neighbour's share can be larger)
    // fatView: the fat under the skin shown in full, whatever its thickness
    fatView:on=>{ if(fatV===!!on) return; fatV=!!on; kick(); }, _rest:()=>Float32Array.from(Q), _fat:()=>FATL&&{w:FATL.w.map(x=>Array.from(x)),t:Array.from(FATL.t),q:FATL.q&&Array.from(FATL.q),A:FATL.A}, FATR, light:id=>{ if(spot===(id||null)) return; spot=id||null; if(gl&&part){ C=colors(); upC(); kick(); } }, // the fat depot last tapped (null where there is hardly any: hands, feet, scalp)
    fatAt:()=>{ if(lastTri<0||!mdl) return null; const W=fatMap(); let b=.15,id=null; for(let i=0;i<9;i++){ let s=0; for(let c=0;c<3;c++) s+=W[i][mdl.tri[3*lastTri+c]]||0; if(s>b){ b=s; id=FATR[i]; } } return id; },
    HEADS, headAt:among=>{ if(lastTri<0||!mdl) return null; if(lastMus&&(!among||among.includes(lastMus.id))) return lastMus.id; const hw=headShares(),t=[0,1,2].map(i=>mdl.tri[3*lastTri+i]); let b=0,id=among&&among[0]||null; (among||Object.keys(hw)).forEach(k=>{ if(!hw[k]) return; const s=t.reduce((a,v)=>a+(hw[k][v]||0),0); if(s>b){ b=s; id=k; } }); return id; },
    select:name=>{ const r=NAMES.indexOf(name); if(gl&&part){ pick=r>0?r:0; C=colors(); upC(); kick(); } }, turnTo:y=>{ yawTo=y; t0=0; vyaw=0; kick(); }, redraw:()=>{ if(gl&&part){ C=colors(); upC(); kick(); } },
    // the skin as drawn: how far it lies from the body as measured (mean and most, cm), how far a belly comes through it, and how much it hides
    _skin:()=>{ const F=fineOf(mdl); if(!layerOn()) return null; const K=packsOf(F),k0=leanCm(),{h,a}=K.skin,at=v=>h[v]*k0+SKIN.t*a[v]; let net=0,far=0,c=0,thru=-1e9; for(let v=0;v<F.nv;v++) if(a[v]>.5){ const d=at(v)-K.mean[v]*k0; net+=d; c++; far=Math.max(far,Math.abs(d)); } F.sheet.ms.forEach((e,k)=>{ const [,n,o0,nc,nl]=K.runs[k]; if(!n) return; const kk=leanCm(e.m); for(let o=o0;o<o0+(nc+1)*(nl+1);o++) if(K.al[o]>.3){ const q=3*o; thru=Math.max(thru,K.off[o]*kk-(K.tb[q]*at(K.tv[q])+K.tb[q+1]*at(K.tv[q+1])+K.tb[q+2]*at(K.tv[q+2]))); } }); return {net:net/c,far,thru,op:SKIN.op+SKIN.fat*(1-lean),n:c}; },
    // the muscle bellies as drawn: how high each stands over the bed it lies in, and over the skin as measured (cm)
    _bellies:()=>{ const F=fineOf(mdl); if(!layerOn()) return []; const K=packsOf(F),k0=leanCm(); return F.sheet.ms.map((e,k)=>{ const [,n,o0,nc,nl]=K.runs[k]; if(!n) return {name:e.m.name,n:0}; const kk=leanCm(e.m); let top=0,net=0,c=0,far=0; for(let o=o0;o<o0+(nc+1)*(nl+1);o++){ if(K.al[o]<.5) continue; const q=3*o,m=(K.tb[q]*K.mean[K.tv[q]]+K.tb[q+1]*K.mean[K.tv[q+1]]+K.tb[q+2]*K.mean[K.tv[q+2]])*k0,h=K.off[o]*kk; top=Math.max(top,h); net+=h-m; far=Math.max(far,h-m); c++; } return {name:e.m.name,grp:e.m.grp,ten:!!e.m.ten,n:c,top,net:c?net/c:0,far}; }); },
    _pickAt:(x,y)=>pickAt(x,y), _poke:h=>poke(h), _sim:(sec,dtt)=>{ const out=[]; dtt=dtt||1/30; for(let t=0;t<sec;t+=dtt){ clock+=dtt; idleStep(dtt); const S=poseAt(clock); out.push({X:S.X.map(x=>x.slice()),step:idl.step,w:idl.w,feet:idl.feet.map(f=>f.p.slice()),pb:idl.pose?idl.pose.b:0,pose:idl.pose?idl.pose.name:null,psi:idl.pose?idl.pose.psi:0,heel:idl.feet.map(f=>f.heel||0),fyaw:idl.feet.map(f=>f.yaw),tg:Object.fromEntries(Object.entries(lastTargets).map(([k,v])=>[k,v.slice()]))}); } return out; }, _idle:()=>idl, _startPose:(n,a)=>{ startPose(n,a); return idl.pose; }, _targets:()=>lastTargets, _local:()=>local(), _frame:()=>{ const M=view().PV,R=rot(),O=ctrNow(),o={x:0,lo:0,hi:0}; for(let i=0;i<mdl.n;i++){ const p=[0,1,2].map(c=>P[3*i+c]-O[c]),q=[0,1,2].map(c=>R[c]*p[0]+R[3+c]*p[1]+R[6+c]*p[2]),g=k=>M[k]*q[0]+M[4+k]*q[1]+M[8+k]*q[2]+M[12+k],w=g(3),y=g(1)/w; o.x=Math.max(o.x,Math.abs(g(0)/w)); o.lo=Math.min(o.lo,y); o.hi=Math.max(o.hi,y); } return o; }, _startAct:(n,cut)=>startAct(n,cut), ACTS:Object.keys(ACTS), _startFight:(n,a,only)=>{ startFight(n,a,only); return idl.pose; }, POSES:Object.keys(POSES), ROUNDS, TECHNIQUES:Object.keys(TECH), _shb:v=>{ SHB=v; }, _clb:v=>{ CLB=v; },  _freeze:v=>{ frozen=!!v; if(!v) kick(); }, _cat:v=>{ catMode=!!v; if(gl&&part){ C=colors(); upC(); kick(); } }, _pose:t=>{ pose(t); return {R:S0.R,X:S0.X,P,nR:data.nR}; }, _info:()=>({tri:mdl.tri,bi:data.bi,par:data.par,skel:data.names,J0,wi:mdl.wi,n:mdl.n,clips:Object.keys(data.clips).map(k=>[k,data.clips[k].dur]),clock,hit:hitL&&{kind:hitL.kind,side:hitL.side,zone:hitL.zone,near:hitL.near.length,q:hitL.q,e:hitL.e,fx:hitL.fx,start:hitL.start},lookTo:idl&&idl.lookTo,armx:ARMX}),
    _state:()=>({zoom:Object.assign({},vzTo||vz),yaw,pitch,pick,H,n:mdl&&mdl.n,anim:!!(t0||raf),nDraw,sex:look.sex}), _names:()=>data&&data.names, _clear:(time,a,b,re)=>{ if(!figSrc||!data) return null; skin(figPose(time)); const rx=new RegExp(re||'^(Head|neck_01)$'),ax=sub(b,a),L=len(ax),u=ax.map(x=>x/L); let mn=1e9; for(let v=0;v<mdl.n;v++){ if(!rx.test(data.names[mdl.wi[4*v]])) continue; const d=[P[3*v]-a[0],P[3*v+1]-a[1],P[3*v+2]-a[2]],t=Math.max(0,Math.min(L,dot(d,u))),e=[d[0]-u[0]*t,d[1]-u[1]*t,d[2]-u[2]*t]; mn=Math.min(mn,len(e)); } return mn; }, _skinY:time=>{ skin(figPose(time)); const o=new Float32Array(mdl.n); for(let v=0;v<mdl.n;v++) o[v]=P[3*v+1]; return o; }, _skinP:time=>{ const S=figPose(time); skin(S); return {P:P.slice(),X:S.X,R:S.R}; }, _on:c=>cv===c, _armx:()=>ARMX, _armPts:time=>{ if(!figSrc||!data) return null; const S=figPose(time),bi=data.bi; return Object.fromEntries(["l","r"].map(q=>[q,["upperarm_","lowerarm_","hand_"].map(n=>S.X[bi[n+q]].slice())])); }, _elbows:time=>{ if(!figSrc||!data) return null; const S=figPose(time),bi=data.bi; return Object.fromEntries(["l","r"].map(s=>{ const Sh=S.X[bi["upperarm_"+s]],E=S.X[bi["lowerarm_"+s]],W=S.X[bi["hand_"+s]],a2=nrm(sub(E,Sh)),f=nrm(sub(W,E)),bend=Math.acos(Math.max(-1,Math.min(1,dot(a2,f))))/R3,nd=cross(a2,f),h=qrot(S.R[bi["upperarm_"+s]],hingeAxis(s));
    const off=len(nd)<.05?0:Math.acos(Math.max(-1,Math.min(1,dot(nrm(nd),nrm(sub(h,a2.map(x=>x*dot(h,a2))))))))/R3; return [s,{bend:Math.round(bend),off:Math.round(off),E:E.slice(),Sh:Sh.slice(),W:W.slice()}]; })); }, _joints:time=>{ if(!figSrc||!data) return null; const S=figPose(time),o={}; Object.keys(JOINT_RANGE).forEach(n=>{ const j=jointAngles(S,data.bi[n]); if(j) o[n]=[Math.round(j.swing),Math.round(j.twist)]; }); return o; }, _range:()=>JOINT_RANGE, _figView:(c,h)=>{ if(figVB){ figVB=Object.assign({},figVB,{c,h}); kick(); } }, _fig:time=>{ if(!figSrc||!data) return null; const S=figPose(time),bi=data.bi,g=n=>S.X[bi[n]].slice(); return {k:figK,hr:handRest(),rot:Object.fromEntries(data.names.map((n,i)=>[n,S.R[i].slice()])),gripErr:Object.assign({},gripErr),all:Object.fromEntries(data.names.map((n,i)=>[n,S.X[i].slice()])),props:figProps,X:{hand_l:g('hand_l'),hand_r:g('hand_r'),foot_l:g('foot_l'),foot_r:g('foot_r'),thigh_l:g('thigh_l'),upperarm_l:g('upperarm_l'),lowerarm_l:g('lowerarm_l')}}; }, _setYaw:v=>{ yaw=v; t0=0; vyaw=0; kick(); }, _span:()=>Q?span(Q):null, _hip:()=>HIP, _measure:()=>Q?measure(Q,J0,H):null, _face:()=>Q?faceMeasure(Q):null, _fdisp:fc=>{ if(!mdl) return 0; const a=faceShape({}),b=faceShape(fc); let m=0; for(let i=0;i<a.length;i+=3) m=Math.max(m,Math.hypot(b[i]-a[i],b[i+1]-a[i+1],b[i+2]-a[i+2])); return m; }, _width:(y0,y1)=>{ let lo=1e9,hi=-1e9; for(let i=0;i<Q.length;i+=3){ if(Q[i+1]<y0||Q[i+1]>y1) continue; lo=Math.min(lo,Q[i]); hi=Math.max(hi,Q[i]); } return hi-lo; }, _joint:n=>J0?jp(J0,data.bi[n]):null, _lm:()=>{ const y=n=>J0[3*data.bi[n]+1],k=H/(mdl?1:1); return {hips:y("pelvis"),waist:(y("spine_01")+y("spine_02"))/2}; }};
})();

// what the other files use from this one
export { AV3 };
