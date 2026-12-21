// Yalla: AV3, the 3D avatar (the Me page, the body view, and the exercise figures in 3D). Self-contained.
import { MCOLOR } from "./data.js";
// ---- the 3D avatar on Me: Quaternius's Universal Base Characters (CC0 1.0, quaternius.com), a smooth human body, a
// man's or a woman's, shaped to the person (avatarBody below: each body part's length from their height, sitting height,
// knee height and arm span, its thickness from their tape girths, or from their weight and training when there is no
// tape), drawn like the exercise figures: matte grey with an outline ring, the eyes and brows a shade darker, each
// muscle group's patch (the neck's too) filled in its map colour by this week's sets, with soft curved borders.
// It moves on the body's own 65-bone rig, skinned with dual quaternions. It stands at ease and waits the way people
// do, strikes a bodybuilding pose now and then, and reacts when poked (Quaternius's Universal Animation Library clips,
// CC0 1.0, made for this rig: a flinch for the body or the head, a nod and a head shake; the flex is posed here).
// Physics: both feet stay planted (two-bone leg IK), a step only once the weight is on the other foot, the centre of
// mass over the feet, knees and elbows bending only the way they can, the neck within what a neck does (all checked in
// the tests). Drag to turn it; poke it and it reacts (a trained muscle: a flex for the arms, a nod elsewhere; an
// untrained one: a head shake; the rest a flinch) and the muscle's panel opens. The file (avatar.bin.gz, about 0.5 MB)
// loads the first time Me shows it and is kept by the service worker; without WebGL or gzip streams the flat figure stays. ----
const AV3=(function(){
  // the muscle groups by their number in the file (the muscle map's groups); filled when the file loads
  const NAMES=[""], HEAD=99;
  const Y0=.42, SRC="avatar.bin.gz?v=8", FPS=30;
  let OLW=.9, OLFACE=1028;   // gl.FRONT: the outline is the back of the pushed-out body (1029, gl.BACK, if the mesh winds the other way)
  let data=null, loading=null, gl=null, cv=null, prog=null, U={}, A={}, B={}, nTri=0, ok=null;
  let zm=1, zmTo=1, yawTo=null, taps=new WeakMap(), yaw=Y0, pitch=.05, vyaw=0, raf=0, shapeKey="", lookKey="", tint={}, pick=0, onPick=null, onLost=null, ctr=[0,90,0], H=180, RW=55, t0=0;
  let look={sex:"m"}, visible=true, lastPose=0, clock=0, frozen=false;
  // the model in use (mdl), the shaped body at rest (Q) and its joints (J0); the skinned body (P, N) and what is drawn:
  // every triangle with its own corners (PD, ND, C), so each face can be one colour
  let mdl=null, Q=null, J0=null, P=null, N=null, PD=null, ND=null, C=null, nDraw=0, part=null;
  let react=null, hitL=null, lastTri=-1, catMode=false;   // {clip, start, dur, flex}; catMode: the tests' view with each group in its map colour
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
    const m={n,nt,J:base.J,hair:base.hair,vreg:new Uint8Array(n),vdist:new Uint8Array(n),pos:new Float32Array(3*n),tri:new Uint16Array(3*nt),part:new Uint8Array(n),wi:new Uint8Array(4*n),ww:new Uint8Array(4*n),quad:new Uint8Array(4*nt),st:new Int16Array(6*nt),dens:new Float32Array(n)};
    m.vreg.set(base.vreg); m.vdist.set(base.vdist); m.pos.set(base.pos); m.tri.set(base.tri); m.part.set(base.part); m.wi.set(base.wi); m.ww.set(base.ww); m.quad.set(base.quad); m.st.set(base.st);
    let v0=base.n,t0=base.nt; parts.forEach(h=>{ m.pos.set(h.pos,3*v0); for(let i=0;i<3*h.nt;i++) m.tri[3*t0+i]=h.tri[i]+v0; for(let v=0;v<h.n;v++){ m.part[v0+v]=4; m.wi[4*(v0+v)]=hd; m.ww[4*(v0+v)]=255; m.dens[v0+v]=h.dens[v]/255; } v0+=h.n; t0+=h.nt; });
    return base._mix[key]=m; }
  function shape(b){ mdl=withHair(data.models[b.sex==="f"?"f":"m"],b.hair);
    if(!b.cm){ const r=core(b,legacy(b)); J0=r.J; H=b.H; ctr=[0,b.H*.5,0]; RW=.3*b.H; return r.Q; }
    const T=b.cm,cl=(v,a,c)=>Math.max(a,Math.min(c,v)),p={kT:1,kTh:1,kSh:1,kA:1,sw:1,g:{neck:1,chest:1,waist:1,hips:1,thigh:1,calf:1,arm:1,forearm:1,delt:1},fc:{size:0,width:0,chin:0,jaw:0,eyes:0,proj:0,mouth:0}};
    let r=null; for(let it=0;it<8;it++){ r=core(b,p); if(it===7) break; const m=measure(r.Q,r.J,b.H),hY=b.H*1.05-T.sit,kY=T.knee-.03*b.H;
      Object.keys(p.g).forEach(k=>{ if(k!=="delt"&&T[k]&&m[k]) p.g[k]=cl(p.g[k]*T[k]/m[k],.55,1.7); });
      // the shoulder joints sit about 1 cm inside the acromions; the deltoids' outer surfaces make the bideltoid breadth
      if(T.acro){ const c0=jp(r.J,data.bi.clavicle_l)[0]; p.sw=cl(p.sw*(T.acro/2-1-c0)/Math.max(1,m.shx-c0),.6,1.6); }
      if(T.delt&&m.dth>.5) p.g.delt=cl(p.g.delt*(T.delt/2-m.shx)/m.dth,.4,1.6);
      // the face to the median head of that sex and height (head measures grow slowly with stature): head circumference,
      // nose root to chin and the eyes' spacing (ANSUR II); the chin's point 2 mm past the line down from the lower lip
      // (a man's) or on it (a woman's), a well-set chin;
      // the jaw's width at its angles a set share of the face's width at the cheekbones (both measured the same way, so
      // the mesh's own build cancels). Each step as far as a setting moves its measure; the face's width stays the mesh's.
      if(T.face){ const f=faceMeasure(r.Q),F=T.face,fc=p.fc;
        fc.size=cl(fc.size+(F.circ/f.circ-1)/.08,-3,3); fc.chin=cl(fc.chin+(F.msl-f.msl)/1,-3,3);
        fc.eyes=cl(fc.eyes+(F.ipd-f.ipd)/.7,-3,3); fc.proj=cl(fc.proj+((F.proj!=null?F.proj:(b.sex==="f"?0:.2))-f.proj)/.8,-5,5); fc.jaw=cl(fc.jaw+(F.jaw-f.gon/f.biz)/.1,-2.5,2.5);
        // the mouth's height between the nose and the chin: the lower lip to the chin's bottom a set share of the nose root
        // to the chin (the mesh's mouth sat low over a short chin, 20%, which read as a recessed chin however far forward)
        if(F.lm!=null) fc.mouth=cl(fc.mouth+(F.lm-f.lm)/.9,-3,3); }
      p.kSh=cl(p.kSh*(kY-m.ank)/(m.knee-m.ank),.7,1.4); p.kTh=cl(p.kTh*(hY-kY)/(m.hip-m.knee),.7,1.4); p.kT=cl(p.kT*(b.H-hY)/(b.H-m.hip),.7,1.4);
      if(T.span) p.kA=cl(p.kA*(T.span-m.shw)/(m.span-m.shw),.7,1.4); }
    J0=r.J; H=b.H; ctr=[0,b.H*.5,0]; RW=.3*b.H;   // the camera fits a body standing or posing (the rest pose's T would make it tiny)
    muscleSize(r.Q,b.msz,b.H); armClear(r.Q); return r.Q; }
  // each muscle group bigger or smaller on its own (−1 … +1): the surface moves out or in along its normal, up to the
  // group's own reach in cm (a big muscle more than a small one: from a lean, small muscle to a well-trained one), full
  // inside the group and fading to nothing over the last 4 cm before its border; the move is then smoothed over the
  // surface (three passes, each vertex toward its neighbours' mean) so neighbours blend without a step. Applied after
  // the fit, so it adds to the measured shape
  const MSZ={Chest:3,Lats:2.5,"Upper Back":2,"Lower Back":1.5,"Front Delts":2.2,"Side Delts":2.2,"Rear Delts":2,Biceps:2.2,Triceps:2.2,Forearms:1.1,Quads:3,Adductors:2,Hamstrings:2.5,Glutes:3.5,"Glute Med":2,Calves:1.2,Core:2,Neck:.9};   // about ±10% of the girth at the ends
  function muscleSize(Qs,msz,Hh){ if(!msz||!Object.keys(msz).some(k=>Math.abs(msz[k]||0)>.001)) return; const n=mdl.n,t=mdl.tri,Nv=new Float32Array(3*n);
    for(let i=0;i<t.length;i+=3){ const a=3*t[i],b=3*t[i+1],c=3*t[i+2],ux=Qs[b]-Qs[a],uy=Qs[b+1]-Qs[a+1],uz=Qs[b+2]-Qs[a+2],vx=Qs[c]-Qs[a],vy=Qs[c+1]-Qs[a+1],vz=Qs[c+2]-Qs[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      for(const q of [a,b,c]){ Nv[q]+=x; Nv[q+1]+=y; Nv[q+2]+=z; } }
    // the mesh's winding is not the same everywhere, so each normal is turned to point away from its bone's axis
    const nb=data.nb,dir=new Array(nb); for(let q=0;q<nb;q++){ const c=data.kids[q][0],v=c!=null?sub(jp(J0,c),jp(J0,q)):[0,1,0],l=len(v)||1; dir[q]=[v[0]/l,v[1]/l,v[2]/l]; }
    const k=Hh/175,amp=new Float32Array(n);
    for(let v=0;v<n;v++){ const g=NAMES[mdl.vreg[v]],s_=g?msz[g]||0:0; if(!s_||mdl.part[v]) continue; const e=Math.min(1,mdl.vdist[v]/20/4),w=e*e*(3-2*e); amp[v]=s_*MSZ[g]*k*w; }
    // three smoothing passes over the surface: each vertex moves toward its neighbours' mean (not the separate parts)
    for(let it=0;it<3;it++){ const sum=new Float32Array(n),cnt=new Float32Array(n);
      for(let i=0;i<t.length;i+=3){ const a=t[i],b=t[i+1],c=t[i+2]; sum[a]+=amp[b]+amp[c]; sum[b]+=amp[a]+amp[c]; sum[c]+=amp[a]+amp[b]; cnt[a]+=2; cnt[b]+=2; cnt[c]+=2; }
      for(let v=0;v<n;v++) if(cnt[v]&&!mdl.part[v]&&NAMES[mdl.vreg[v]]) amp[v]=.5*amp[v]+.5*sum[v]/cnt[v]; }   // within the muscles' own skin
    for(let v=0;v<n;v++){ if(!amp[v]||mdl.part[v]) continue;
      const bq=mdl.wi[4*v],d=dir[bq],r=[Qs[3*v]-J0[3*bq],Qs[3*v+1]-J0[3*bq+1],Qs[3*v+2]-J0[3*bq+2]],al=r[0]*d[0]+r[1]*d[1]+r[2]*d[2],rad=[r[0]-d[0]*al,r[1]-d[1]*al,r[2]-d[2]*al];
      if(Nv[3*v]*rad[0]+Nv[3*v+1]*rad[1]+Nv[3*v+2]*rad[2]<0){ Nv[3*v]=-Nv[3*v]; Nv[3*v+1]=-Nv[3*v+1]; Nv[3*v+2]=-Nv[3*v+2]; }
      const l=Math.hypot(Nv[3*v],Nv[3*v+1],Nv[3*v+2])||1,am=amp[v];
      Qs[3*v]+=Nv[3*v]/l*am; Qs[3*v+1]+=Nv[3*v+1]/l*am; Qs[3*v+2]+=Nv[3*v+2]/l*am; } }
  // how far out the hanging arms lean (sine from vertical) so they clear the trunk and hips at their widest, with the
  // arm's own thickness and 1.5 cm to spare; 0.16 (about 9°) on a body of median build
  let ARMX=.16;
  function armClear(Qs){ const bi=data.bi,arm=mdl.armV||(mdl.armV=(()=>{ const re=/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/,a=new Uint8Array(mdl.n); for(let v=0;v<mdl.n;v++) a[v]=re.test(data.names[mdl.wi[4*v]])?1:0; return a; })());
    const sh=jp(J0,bi.upperarm_l),y0=jp(J0,bi.thigh_l)[1]-.06*H,y1=Math.min(jp(J0,bi.spine_03)[1],sh[1]-.1*H);let hw=0,yAt=y0;   // from a little below the armpit down: the arm clears the trunk there, not in the armpit itself
    for(let v=0;v<mdl.n;v++){ const y=Qs[3*v+1]; if(arm[v]||mdl.part[v]||y<y0||y>y1) continue; const x=Math.abs(Qs[3*v]); if(x>hw){ hw=x; yAt=y; } }
    const Lh=Math.max(10,sh[1]-yAt),need=(hw+.035*H+1.5-sh[0])/Lh; ARMX=Math.max(.16,Math.min(.62,need)); }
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
  function core(b,p){ const fsum={},fitted=b.cm&&b.cm.face?new Set(["size","chin","eyes","proj","jaw","mouth"]):new Set(); Object.keys(Object.assign({},b.face||{},p.fc||{})).forEach(k=>{ fsum[k]=(fitted.has(k)?0:((b.face||{})[k]||0))+((p.fc||{})[k]||0); });
    const J=mdl.J,nb=data.nb,bi=data.bi,par=data.par,n=mdl.n,src=faceShape(fsum),g=k=>p.g[k];
    // each bone's direction at rest (toward its first child; a last bone keeps its parent's)
    const dir=new Array(nb); for(let k=0;k<nb;k++){ const c=data.kids[k][0]; let v=c!=null?sub(jp(J,c),jp(J,k)):null;
      if(!v||len(v)<.5) v=par[k]>=0?dir[par[k]]:[0,1,0]; const l=len(v); dir[k]=[v[0]/l,v[1]/l,v[2]/l]; }
    const kT=p.kT,kTh=p.kTh,kSh=p.kSh,kA=p.kA;
    const LK=new Float32Array(nb).fill(1),GK=new Float32Array(nb).fill(1),set=(nm,l,gg)=>{ ["","_l","_r"].forEach(sx=>{ const k=bi[nm+sx]; if(k!=null){ LK[k]=l; GK[k]=gg; } }); };
    set("spine_01",kT,g("waist")); set("spine_02",kT,(g("chest")+g("waist"))/2); set("spine_03",kT,g("chest")); set("neck_01",kT,g("neck")); set("pelvis",1,g("hips"));
    set("thigh",kTh,g("thigh")); set("calf",kSh,g("calf")); set("upperarm",kA,g("arm")); set("lowerarm",kA,g("forearm")||1); set("clavicle",p.sw||1,g("delt")||1);   // the collarbones' length sets the shoulders' breadth
    const UA=new Uint8Array(nb),UAL=new Float32Array(nb); ["upperarm_l","upperarm_r"].forEach(nm=>{ const k=bi[nm],c=data.kids[k][0]; UA[k]=1; UAL[k]=len(sub(jp(J,c),jp(J,k))); });
    // the joints move with the lengths; a hip's or a shoulder's offset sideways widens with the hips or the chest (and the shoulder setting)
    const J1=new Float32Array(3*nb);
    for(let k=0;k<nb;k++){ const q=par[k]; if(q<0){ J1.set(jp(J,k),3*k); continue; } const v=sub(jp(J,k),jp(J,q)),d=dir[q],al=v[0]*d[0]+v[1]*d[1]+v[2]*d[2],pe=[v[0]-d[0]*al,v[1]-d[1]*al,v[2]-d[2]*al];
      const wk=q===bi.pelvis||q===bi.spine_03?Math.sqrt(GK[q]):1; for(let i=0;i<3;i++) J1[3*k+i]=J1[3*q+i]+d[i]*al*LK[q]+pe[i]*wk; }
    // the trunk's thickness by height, so each tape girth lands where it is taken: the hips at the pelvis, the waist
    // between the lower and middle spine, the chest at the upper spine, the neck at its middle; smooth in between,
    // about the spine's line at that height
    const yJ=nm=>J[3*bi[nm]+1],zJ=nm=>J[3*bi[nm]+2],lm=[[yJ("pelvis"),g("hips")],[(yJ("spine_01")+yJ("spine_02"))/2,g("waist")],[yJ("spine_03"),g("chest")],[yJ("neck_01")+4,g("neck")]];
    const tf=y=>{ if(y<=lm[0][0]) return lm[0][1]; for(let i=1;i<lm.length;i++) if(y<=lm[i][0]){ const u=(y-lm[i-1][0])/(lm[i][0]-lm[i-1][0]),e=u*u*(3-2*u); return lm[i-1][1]+(lm[i][1]-lm[i-1][1])*e; } return lm[lm.length-1][1]; };
    const sp=["pelvis","spine_01","spine_02","spine_03","neck_01"].map(nm=>[yJ(nm),zJ(nm)]),zc=y=>{ if(y<=sp[0][0]) return sp[0][1]; for(let i=1;i<sp.length;i++) if(y<=sp[i][0]) return sp[i-1][1]+(sp[i][1]-sp[i-1][1])*(y-sp[i-1][0])/(sp[i][0]-sp[i-1][0]); return sp[sp.length-1][1]; };
    const TR=new Uint8Array(nb); ["pelvis","spine_01","spine_02","spine_03","neck_01"].forEach(nm=>{ TR[bi[nm]]=1; });
    // the belly: past a median waist the front of the trunk swells more than the back, most at the navel, fading by the
    // hips and the lower ribs (the tape fit then sets the girth)
    const sm=u=>{ u=Math.max(0,Math.min(1,u)); return u*u*(3-2*u); };
    const yw=(yJ("spine_01")+yJ("spine_02"))/2,bel=Math.max(0,g("waist")-1)*(b.sex==="f"?.35:.6),bw=y=>{ const u=1-Math.abs(y-yw)/((yJ("spine_03")-yJ("pelvis"))*.55); return u<=0?0:u*u*(3-2*u); };
    // each vertex: along its bones by their length factor, out from them by their thickness factor (the trunk's by height)
    const Q=new Float32Array(3*n);
    for(let v=0;v<n;v++){ let x=0,y=0,z=0; const vy=src[3*v+1],ft=tf(vy),zz=zc(vy);
      for(let i=0;i<4;i++){ const w=mdl.ww[4*v+i]; if(!w) continue; const k=mdl.wi[4*v+i],f=w/255,d=dir[k];
        const r=[src[3*v]-J[3*k],src[3*v+1]-J[3*k+1],src[3*v+2]-J[3*k+2]];
        const trunkAt=kk=>{ const rr=[src[3*v]-J[3*kk],src[3*v+1]-J[3*kk+1],src[3*v+2]-J[3*kk+2]],dz=zz-J[3*kk+2],fz=(rr[2]-dz)>0?ft*(1+bel*bw(vy)):ft; return [J1[3*kk]+rr[0]*ft,J1[3*kk+1]+rr[1]*LK[kk],J1[3*kk+2]+dz+(rr[2]-dz)*fz]; };
        if(TR[k]){ const t=trunkAt(k); x+=f*t[0]; y+=f*t[1]; z+=f*t[2]; continue; }
        const al=r[0]*d[0]+r[1]*d[1]+r[2]*d[2];
        // the upper arm's top third is the deltoid: its own thickness, blending into the arm's by the middle
        const gk=UA[k]?(g("delt")||1)+(GK[k]-(g("delt")||1))*sm((al/UAL[k]-.12)/.33):GK[k];
        let px=J1[3*k]+d[0]*al*LK[k]+(r[0]-d[0]*al)*gk,py=J1[3*k+1]+d[1]*al*LK[k]+(r[1]-d[1]*al)*gk,pz=J1[3*k+2]+d[2]*al*LK[k]+(r[2]-d[2]*al)*gk;
        // near the hip joint a thigh's flesh joins the trunk's, and under the jaw the head's joins the neck's: blend into
        // the trunk's thickening there, so the join stays smooth and the neck's girth follows the build. Not the face in
        // front of the neck: the neck's thickening is about the spine's line, far behind the chin, and a thinner neck drew
        // the chin and jaw back with it (the recessed chin)
        const ub=k===bi.thigh_l||k===bi.thigh_r?sm((vy-(yJ("thigh_l")-14))/16):k===bi.Head?sm((yJ("Head")+2-vy)/7)*(1-sm((src[3*v+2]-(zJ("neck_01")+3))/3)):0;
        if(ub>0){ const t=trunkAt(k===bi.Head?bi.neck_01:bi.pelvis); px+=(t[0]-px)*ub; py+=(t[1]-py)*ub; pz+=(t[2]-pz)*ub; }
        x+=f*px; y+=f*py; z+=f*pz; }
      Q[3*v]=x; Q[3*v+1]=y; Q[3*v+2]=z; }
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
    return {circ,biz:2*bx,gon:2*gx,msl:sel[1]-men[1],arc:hullLen(pts)-l1,ipd:Math.hypot(eL[0]-eR[0],eL[2]-eR[2]),proj:pog[2]-lip[2],lm:lip[1]-men[1]}; }
  // a tape round a cross-section: the perimeter of the hull of the points (a, b) in the slice
  function hullLen(pts){ if(pts.length<3) return 0; pts.sort((p,q)=>p[0]-q[0]||p[1]-q[1]); const cr=(o,a,c)=>(a[0]-o[0])*(c[1]-o[1])-(a[1]-o[1])*(c[0]-o[0]),lo=[],up=[];
    for(const q of pts){ while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],q)<=0) lo.pop(); lo.push(q); }
    for(let i=pts.length-1;i>=0;i--){ const q=pts[i]; while(up.length>1&&cr(up[up.length-2],up[up.length-1],q)<=0) up.pop(); up.push(q); }
    const h=lo.slice(0,-1).concat(up.slice(0,-1)); let L=0; for(let i=0;i<h.length;i++){ const a=h[i],c=h[(i+1)%h.length]; L+=Math.hypot(c[0]-a[0],c[1]-a[1]); } return L; }
  // the shaped body's measurements: girths where the tape goes, the hip, knee and ankle joints' heights, the arm span
  // and the distance between the shoulder joints. Arm vertices (by their strongest bone) stay out of the trunk's slices.
  // Each slice is a few cm thick, so it holds whole rings of the mesh.
  function measure(Q,J1,Hh){ const bi=data.bi,n=mdl.n,y=nm=>J1[3*bi[nm]+1],arm=mdl.armV||(mdl.armV=(()=>{ const re=/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/,a=new Uint8Array(n); for(let v=0;v<n;v++) a[v]=re.test(data.names[mdl.wi[4*v]])?1:0; return a; })());
    const slice=(yc,ok)=>{ const pts=[]; for(let v=0;v<n;v++){ const vy=Q[3*v+1]; if(Math.abs(vy-yc)<1.6&&!arm[v]&&!mdl.part[v]&&ok(Q[3*v],Q[3*v+2])) pts.push([Q[3*v],Q[3*v+2]]); } return hullLen(pts); };
    const most=(a,c,ok)=>{ let m=0; for(let i=0;i<=6;i++) m=Math.max(m,slice(a+(c-a)*i/6,ok)); return m; },all=()=>true,left=x=>x>.5;
    const ua=jp(J1,bi.upperarm_l),la=jp(J1,bi.lowerarm_l),dv=sub(la,ua),dl=len(dv);
    let ap=[]; for(let v=0;v<n;v++){ if(!arm[v]) continue; const r=sub([Q[3*v],Q[3*v+1],Q[3*v+2]],ua),al=(r[0]*dv[0]+r[1]*dv[1]+r[2]*dv[2])/dl; if(Math.abs(al-dl*.5)<2.2) ap.push([Q[3*v+1],Q[3*v+2]]); }
    let x0=1e9,x1=-1e9; for(let v=0;v<n;v++){ x0=Math.min(x0,Q[3*v]); x1=Math.max(x1,Q[3*v]); }
    const hd=jp(J1,bi.hand_l),fv=sub(hd,la),fl=len(fv);let fa=0;
    for(const uu of [.15,.25,.35]){ const pts=[]; for(let v=0;v<n;v++){ if(!arm[v]) continue; const r=sub([Q[3*v],Q[3*v+1],Q[3*v+2]],la),al=(r[0]*fv[0]+r[1]*fv[1]+r[2]*fv[2])/fl; if(Math.abs(al-fl*uu)<1.6) pts.push([Q[3*v+1],Q[3*v+2]]); } fa=Math.max(fa,hullLen(pts)); }
    let dth=0; for(let v=0;v<n;v++){ if(mdl.part[v]) continue; const x=Q[3*v]; if(x<ua[0]-3||x>ua[0]+.3*dl) continue; const nm=data.names[mdl.wi[4*v]]; if(!/^(upperarm_l|clavicle_l)$/.test(nm)) continue; dth=Math.max(dth,Q[3*v+1]-ua[1]); }
    return {neck:slice(y("neck_01")+.03*Hh,x=>Math.abs(x)<.04*Hh), chest:slice(y("spine_03"),all), waist:slice((y("spine_01")+y("spine_02"))/2,all),
      hips:most(y("pelvis")-.06*Hh,y("pelvis"),all), thigh:slice(y("thigh_l")-.055*Hh,left), calf:most(y("calf_l")-.1*Hh,y("calf_l")-.03*Hh,left), arm:hullLen(ap),
      hip:y("thigh_l"), knee:y("calf_l"), ank:y("foot_l"), span:x1-x0, shw:len(sub(jp(J1,bi.upperarm_l),jp(J1,bi.upperarm_r))), forearm:fa, shx:ua[0], dth}; }
  // ---- posing ----
  function sample(name,time,loop){ const c=data.clips[name],f=Math.max(0,(loop?((time%c.dur)+c.dur)%c.dur:Math.min(time,c.dur))*FPS),f0=Math.min(c.frames-1,Math.floor(f)),f1=Math.min(c.frames-1,f0+1),u=f-f0;
    const L=new Array(data.nb); for(let k=0;k<data.nb;k++){ const a=(f0*data.nb+k)*4,b=(f1*data.nb+k)*4; L[k]=qlerp([c.L[a],c.L[a+1],c.L[a+2],c.L[a+3]],[c.L[b],c.L[b+1],c.L[b+2],c.L[b+3]],u); }
    const tr=[0,1,2].map(i=>c.tr[f0*3+i]*(1-u)+c.tr[f1*3+i]*u); return {L,tr}; }
  // world turns (R) and joint positions (X) from parent-relative turns; the root moves by the clip's hip travel, scaled to this body
  function fk(L,tr){ const nb=data.nb,R=new Array(nb),X=new Array(nb),kh=J0[3*data.bi.pelvis+1]/91.7;
    for(let k=0;k<nb;k++){ const p=data.par[k]; if(p<0){ R[k]=L[k]; X[k]=[J0[3*k]+tr[0]*kh,J0[3*k+1]+tr[1]*kh,J0[3*k+2]+tr[2]*kh]; }
      else { R[k]=qmul(R[p],L[k]); X[k]=addv(X[p],qrot(R[p],sub(jp(J0,k),jp(J0,p)))); } } return {R,X}; }
  // turn a bone and everything below it by q about point c
  function turn(S,k,q,c){ data.sub[k].forEach(b=>{ S.R[b]=qmul(q,S.R[b]); S.X[b]=addv(c,qrot(q,sub(S.X[b],c))); }); }
  // the double-biceps flex: upper arms out level, forearms up, by weight w (the hands and fingers ride along)
  function flex(S,w){ ["L","R"].forEach(sd=>{ const sx=sd==="L"?1:-1;
    girdle(S,sd,qbetween(limb(S,"upperarm_"+sd.toLowerCase()),[sx*.97,.2,-.1]),w);
    [["upperarm_"+sd.toLowerCase(),[sx*.97,.2,-.1]],["lowerarm_"+sd.toLowerCase(),[-sx*.28,.95,.12]]].forEach(([nm,goal])=>{ const k=data.bi[nm],cur=limb(S,nm),q=qlerp([0,0,0,1],qbetween(cur,goal),w); turn(S,k,q,S.X[k]); }); }); }
  // an arm segment's direction now: shoulder to elbow, or elbow to wrist
  function limb(S,nm){ const sd=nm.slice(-1),bi=data.bi; return /^upper/.test(nm)?sub(S.X[bi["lowerarm_"+sd.toLowerCase()]],S.X[bi["upperarm_"+sd.toLowerCase()]]):sub(S.X[bi["hand_"+sd.toLowerCase()]],S.X[bi["lowerarm_"+sd.toLowerCase()]]); }
  const qaa=(ax,deg)=>{ const h=deg*Math.PI/360,s=Math.sin(h),l=Math.hypot(...ax)||1; return [ax[0]/l*s,ax[1]/l*s,ax[2]/l*s,Math.cos(h)]; };
  // two-bone leg IK: hip–knee–ankle reaches the foot's target, the knee kept in the plane it already bends in (forward);
  // each foot then takes its own turn (flat, toes turned out a little, or tipped while it steps)
  // the knee is a hinge too: it folds the shin back toward the hamstrings and no further than KNEE_MIN (sitting back on
  // the heels, the calf meets the thigh), never past straight, and never sideways: the thigh turns about its length so
  // the knee's hinge lies across the bend
  const KNEE_MIN=15*Math.PI/180;
  let KHINGE={key:null};
  function kneeAxis(i){ if(KHINGE.key!==J0){ KHINGE={key:J0}; ["l","r"].forEach((s,j)=>{ const u0=nrm(sub(jp(J0,data.bi["calf_"+s]),jp(J0,data.bi["thigh_"+s]))),f=[0,0,-1],f0=nrm(sub(f,u0.map(x=>x*dot(f,u0))));
        KHINGE[j]=nrm(cross(u0,f0)); }); }   // in the bind pose the legs stand and the shin folds back (−z)
    return KHINGE[i]; }
  // a foot aimed along d (its toes' direction; legs turns the foot there from where its shin carries it)
  function footAim(d){ const h=[d[0],0,d[2]]; if(len(h)<.05) return qbetween([0,0,1],d); const yw=qaa([0,1,0],Math.atan2(h[0],h[2])*180/Math.PI); return qmul(qbetween(qrot(yw,[0,0,1]),d),yw); }
  function legs(S,feet){ const L1=[],L2=[],sides=["L","R"].map(sd=>({h:data.bi["thigh_"+sd.toLowerCase()],k:data.bi["calf_"+sd.toLowerCase()],f:data.bi["foot_"+sd.toLowerCase()]}));
    // first lower the whole body if a leg could not reach its foot (a knee never locks past straight)
    let drop=0; sides.forEach((s,i)=>{ const l1=len(sub(jp(J0,s.k),jp(J0,s.h))),l2=len(sub(jp(J0,s.f),jp(J0,s.k))),Lm=(l1+l2)*.997,h=S.X[s.h],a=feet[i].p,dx=h[0]-a[0],dz=h[2]-a[2];
      const need=(h[1]-a[1])-Math.sqrt(Math.max(0,Lm*Lm-dx*dx-dz*dz)); if(need>drop) drop=need; L1.push(l1); L2.push(l2); });
    if(drop>0) S.X.forEach(x=>{ x[1]-=drop; });
    sides.forEach((s,i)=>{ const Hp=S.X[s.h],T=feet[i].p,l1=L1[i],l2=L2[i];
      // the knee's bending plane: the leg's own forward (the pelvis's forward, turned with the toes) keeps it from bowing out
      const fwd=feet[i].pole?nrm(feet[i].pole):qrot(S.R[data.bi.pelvis],[0,0,1]);   // an exercise figure aims each knee where its own knee is
      let d=len(sub(T,Hp)); const u=sub(T,Hp).map(x=>x/(d||1)); d=Math.max(Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(KNEE_MIN)),Math.min(l1+l2-.01,d));   // folded no further than KNEE_MIN
      const a=(l1*l1-l2*l2+d*d)/(2*d),r=Math.sqrt(Math.max(0,l1*l1-a*a)),fd=fwd[0]*u[0]+fwd[1]*u[1]+fwd[2]*u[2];
      let pp=[fwd[0]-u[0]*fd,fwd[1]-u[1]*fd,fwd[2]-u[2]*fd]; const pl=len(pp); pp=pl>1e-4?pp.map(x=>x/pl):[0,0,1];
      const K=S.X[s.k],K2=[Hp[0]+u[0]*a+pp[0]*r,Hp[1]+u[1]*a+pp[1]*r,Hp[2]+u[2]*a+pp[2]*r];
      aimBone(S,s.h,Hp,nrm(sub(K2,Hp)),1);
      const Tc=addv(Hp,u.map(x=>x*d));   // the foot's place within the leg's range
      hingeTwist(S,s.h,Hp,kneeAxis(i),Tc,1,JOINT_RANGE[data.names[s.h]][1]);   // the thigh turns so the knee's hinge lies across the bend
      // a leg off the floor bends at the hip no further than it can (a knee drawn to the chest): the leg below goes with it
      if(T[1]>10){ const Jh=jointAngles(S,s.h),mx=JOINT_RANGE[data.names[s.h]][0]; if(Jh&&Jh.swing>mx){ const L2=qmul(qlerp([0,0,0,1],Jh.sw,mx/Jh.swing),Jh.tw); turn(S,s.h,qmul(qmul(S.R[data.par[s.h]],L2),qcon(S.R[s.h])),Hp); } }
      aimBone(S,s.k,S.X[s.k],nrm(sub(Tc,S.X[s.k])),1);
      // the foot follows its shin: from where the shin carries it, the shortest turn that points the toes (standing, the
      // sole stays down; kneeling, the top of the foot lies on the floor, the sole up, as it does)
      turn(S,s.f,qbetween(qrot(S.R[s.f],[0,0,1]),qrot(feet[i].r,[0,0,1])),S.X[s.f]);
      // a foot off the floor points no further than the ankle bends (a planted foot lies flat, whatever it takes)
      if(T[1]>10){ const Jf=jointAngles(S,s.f),mx=FOOT_AIR; if(Jf&&Jf.swing>mx){ const L2=qmul(qlerp([0,0,0,1],Jf.sw,mx/Jf.swing),Jf.tw),R2=qmul(S.R[data.par[s.f]],L2); turn(S,s.f,qmul(R2,qcon(S.R[s.f])),S.X[s.f]); } } }); }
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
  const ss=x=>{ x=Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
  function idleStep(dt){ const I=idl;
    if(I.pose) posing(dt);
    else if(I.step<0&&I.wt>=1&&!react&&(I.nextPose-=dt)<=0) startPose(POSE_ORDER[I.poseIdx++%POSE_ORDER.length]);
    // weight: a smooth move to a new share, then a hold
    if(I.pose){}
    else if(I.wt<1){ I.wt=Math.min(1,I.wt+dt/I.wDur); I.w=I.wFrom+(I.wTo-I.wFrom)*ss(I.wt); }
    else if(I.step<0&&(I.hold-=dt)<=0){
      // fully on one leg: perhaps step with the free foot first
      if(Math.abs(I.w)>.99&&rnd()<.55){ const fi=I.w>0?1:0,b=I.base[fi],f=I.feet[fi],s=H/170; f.from=f.p.slice(); f.to=[b.p[0]+(rnd()-.5)*4*s,b.p[1],b.p[2]+(rnd()-.5)*6*s]; f.fy=f.yaw; f.ty=b.yaw+(rnd()-.5)*10; f.t=0; I.step=fi; I.steps++; I.hold=.6+rnd()*1.2; }
      else { const opts=[-1,-.45,0,.45,1].filter(x=>Math.abs(x-I.w)>.3); I.wFrom=I.w; I.wTo=opts[Math.floor(rnd()*opts.length)]; I.wt=0; I.wDur=1.1+rnd()*.9; I.hold=1.5+rnd()*3.5; } }
    // a step: the free foot lifts about 4 cm, moves and sets down flat over half a second
    if(I.step>=0&&!I.pose){ const f=I.feet[I.step]; f.t=Math.min(1,f.t+dt/.55); const e=ss(f.t),lift=Math.sin(Math.PI*f.t)*4*H/170;
      f.p=[f.from[0]+(f.to[0]-f.from[0])*e,f.from[1]+(f.to[1]-f.from[1])*e+lift,f.from[2]+(f.to[2]-f.from[2])*e]; f.yaw=f.fy+(f.ty-f.fy)*e; if(f.t>=1) I.step=-1; }
    // the head looks somewhere else now and then, easing toward it
    if((I.lookHold-=dt)<=0){ I.lookTo=[(rnd()-.5)*34,(rnd()-.6)*10]; I.lookHold=1.8+rnd()*3.5; }
    const k=1-Math.exp(-dt*2.2); I.look=[I.look[0]+(I.lookTo[0]-I.look[0])*k,I.look[1]+(I.lookTo[1]-I.look[1])*k]; I.breath+=dt; }
  // ---- bodybuilding poses (the mandatory front poses): the arms are placed by IK, hands where a poser puts them, the
  // elbows bending only the way they can; the trunk opens or crunches; the free foot steps out. Getting into a pose is
  // done the physical way: first the weight moves fully onto the standing leg, then the free foot steps to its spot
  // (lifted, so it never slides), then the weight settles and the arms and trunk pose; getting out runs the same in
  // reverse. Offsets are in cm for a 170 cm body, in the chest's frame (x to the body's left, y up, z forward), the right
  // side mirrored. ----
  const POSES={
    frontDoubleBiceps:{sup:"L",w:.55,foot:[2,0,9],toe:15,spine:{spine_03:[-5,0,0],spine_02:[-3,0,0]},
      arms:{L:{at:"sh",off:[23,25,-3],pole:[1,-1,-.2]}}},          // fists by the head, upper arms level, elbows down
    frontLatSpread:{sup:"L",w:.5,foot:[3,0,5],toe:15,spine:{spine_03:[-6,0,0]},
      arms:{L:{at:"hip",off:[5,19,-3],pole:[1,0,.8]}}},              // fists on the waist, elbows out and forward
    sideChest:{sup:"L",w:.7,foot:[-3,3,8],toe:0,pitch:28,spine:{spine_02:[0,12,0],spine_03:[-4,8,0]},
      arms:{L:{at:"sh",off:[-8,-25,26],pole:[1,-.5,-.2]},R:{at:"wristL",off:[-5,-1,2],pole:[-1,-.6,-.6]}}},   // the front arm across, the other hand grips its wrist; the free heel up
    absAndThighs:{sup:"L",w:.45,foot:[0,0,12],toe:10,spine:{spine_02:[6,0,0],spine_03:[5,0,0],neck_01:[3,0,0]},
      arms:{L:{at:"head",off:[7,-6,-6],pole:[1,.1,.7]}}},          // hands behind the head at the base of the skull, elbows out and a little forward; the trunk crunched, one leg forward
    mostMuscular:{sup:null,w:0,drop:3,spine:{spine_01:[7,0,0],spine_02:[7,0,0],spine_03:[3,0,0]},
      arms:{L:{at:"pelvis",off:[6,22,24],pole:[1,-.4,.3]}}}            // leaning in, fists together in front of the belly
  }, POSE_ORDER=["frontDoubleBiceps","frontLatSpread","sideChest","absAndThighs","mostMuscular"];
  function startPose(name){ const I=idl,P=POSES[name],si=P.sup==="L"?0:P.sup==="R"?1:-1,fi=1-si,s=H/170;
    if(I.step>=0){ const f=I.feet[I.step]; if(f.to){ f.p=f.to.slice(); f.yaw=f.ty; } I.step=-1; }   // a step under way sets its foot down first
    const st={name,P,e:0,b:0,w0:I.w,si,fi,hold:2.4+rnd()*.8,wSup:si===0?1:si===1?-1:0};
    if(si>=0){ const f=I.feet[fi],sg=fi===0?1:-1,b=I.base[fi]; st.from={p:f.p.slice(),yaw:f.yaw,pitch:f.pitch||0}; st.to={p:[b.p[0]+P.foot[0]*sg*s,b.p[1]+P.foot[1]*s,b.p[2]+P.foot[2]*s],yaw:b.yaw+sg*(P.toe||0),pitch:P.pitch||0}; }
    st.T=si>=0?[.5,.55,.6,st.hold,.6,.55,.5]:[0,0,.7,st.hold,.7,0,0]; I.pose=st; I.posed++; }
  function posing(dt){ const I=idl,p=I.pose,T=p.T; p.e+=dt; let e=p.e,k=0; while(k<T.length&&e>T[k]){ e-=T[k]; k++; }
    if(k>=T.length){ if(p.si>=0){ const f=I.feet[p.fi]; f.p=p.from.p.slice(); f.yaw=p.from.yaw; f.pitch=p.from.pitch; } I.pose=null; I.step=-1; I.w=0; I.wFrom=0; I.wTo=0; I.wt=1; I.hold=1.5+rnd()*2; I.nextPose=8+rnd()*6; return; }
    const u=T[k]?Math.min(1,e/T[k]):1,f=p.si>=0?I.feet[p.fi]:null,s=H/170;
    const footAt=(a,b,v)=>{ const x=ss(v); f.p=[a.p[0]+(b.p[0]-a.p[0])*x,a.p[1]+(b.p[1]-a.p[1])*x+Math.sin(Math.PI*v)*4*s,a.p[2]+(b.p[2]-a.p[2])*x]; f.yaw=a.yaw+(b.yaw-a.yaw)*x; f.pitch=a.pitch+(b.pitch-a.pitch)*x; };
    // a stage that ended between two frames still finishes: the foot is set down exactly where it was going
    if(f&&p.k!==undefined&&k!==p.k){ if(p.k<=1&&k>=2) footAt(p.from,p.to,1); if(p.k<=5&&k>=6) footAt(p.to,p.from,1); } p.k=k;
    I.step=(k===1||k===5)&&f?p.fi:-1;
    if(k===0){ I.w=p.w0+(p.wSup-p.w0)*ss(u); p.b=0; }
    else if(k===1){ footAt(p.from,p.to,u); }
    else if(k===2){ I.w=(p.si>=0?p.wSup:p.w0)+(p.P.w-(p.si>=0?p.wSup:p.w0))*ss(u); p.b=ss(u); }
    else if(k===3){ I.w=p.P.w; p.b=1; }
    else if(k===4){ I.w=p.P.w+((p.si>=0?p.wSup:0)-p.P.w)*ss(u); p.b=1-ss(u); }
    else if(k===5){ footAt(p.to,p.from,u); }
    else if(k===6){ I.w=p.wSup*(1-ss(u)); } }
  // two-bone arm IK toward a wrist target, the elbow pointing toward pole, by weight b (0 hanging … 1 posed)
  // the shoulder girdle takes part of a raised arm, as the shoulder blade does (it turns about a third as far as the arm
  // once the arm is up): an eighth at the collarbone (the shoulder bone that carries the deltoid stays with it; turning it
  // too pulled the skin at the base of the neck), so a raised arm lifts the shoulder a little, as a real one does
  let SHB=0, CLB=.12;
  // the collarbone follows the arm a little (CLB of its turn); in a hinge or a barbell row a reach below the shoulder
  // moves it a third as much, so the shoulder blades stay set (shoulders back, not rolled forward)
  let GIRDLE_DOWN=1; const R3=Math.PI/180;
  // in an exercise figure the arm is solved again and again (placing a grip, clearing a bar), so the collarbone turns only
  // the first time per arm per frame: compounded, those small turns swung the shoulders up and in over the head
  let GIRDLED=null,figJ=null;   // figJ: the figure pose being placed (its flags reach the hand placing)
  function girdle(S,sd,q,b,down,T){ const s=sd.toLowerCase(),kc=data.bi["clavicle_"+s],ks=data.bi["upperarm_"+s],g=GIRDLED&&T&&GIRDLED[sd];
    // in a figure, placing a hand again (after the bar or the body moved) re-aims the collarbone from where it started
    // instead of turning it further: the last turn is undone and the new one taken from the arm's first direction
    if(g){ turn(S,kc,qcon(g.q),S.X[kc]); q=qbetween(g.d0,sub(T,S.X[ks])); }
    const qa=qlerp([0,0,0,1],q,CLB*b*(down?GIRDLE_DOWN:1));
    if(GIRDLED&&T) GIRDLED[sd]={q:qa,d0:g?g.d0:sub(S.X[data.bi["lowerarm_"+s]],S.X[ks])};
    turn(S,kc,qa,S.X[kc]); }
  // ---- the body's joints and their ranges, defined once for every movement: how far each bone may bend off its line at
  // rest (swing) and turn about its own length (twist), in degrees, against the bone it hangs from. The pelvis carries
  // the body and has no range of its own. jointAngles reads one joint; limitJoints holds every joint to its range.
  const JOINT_RANGE={spine_01:[35,20],spine_02:[35,20],spine_03:[35,20],neck_01:[50,45],Head:[40,45],
    clavicle_l:[35,25],clavicle_r:[35,25],upperarm_l:[180,95],upperarm_r:[180,95],lowerarm_l:[160,95],lowerarm_r:[160,95],hand_l:[100,30],hand_r:[100,30],
    thigh_l:[150,50],thigh_r:[150,50],calf_l:[165,25],calf_r:[165,25],foot_l:[100,30],foot_r:[100,30]};   // (a foot points to 100° resting on its top, kneeling; FOOT_AIR in the air)
  const FOOT_AIR=55;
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
const ELBOW_MIN=30*R3, ELBOW_RACK=20*R3, FOREARM_TWIST=.85;   // 30°: an elbow flexes to about 150° holding a weight up;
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
  function hingeTwist(S,k,P0,hax,Tc,b,tmax){ const kc=data.par.indexOf(k)>=0?data.par.indexOf(k):k,J1=S.X[kc],a2=nrm(sub(J1,P0)),nd=cross(a2,nrm(sub(Tc,J1)));
    if(len(nd)<.08) return;
    // a limb barely bent hardly shows its fold: the hinge rule comes in with the bend (none below 15°, all from 45°), so a
    // near-straight arm's turn is left to what its hand needs
    const bend=Math.acos(Math.max(-1,Math.min(1,dot(a2,nrm(sub(Tc,J1))))))/R3; b*=Math.max(0,Math.min(1,(bend-15)/30)); if(b<=0) return;
    const h=qrot(S.R[k],hax),hp=nrm(sub(h,a2.map(x=>x*dot(h,a2)))),np=nrm(sub(nd,a2.map(x=>x*dot(nd,a2))));
    let ang=Math.atan2(dot(cross(hp,np),a2),dot(hp,np))/R3;
    if(tmax<180&&Math.abs(ang)>90&&bend<25&&!hingeTwist.flip){ // a slight bend against the hinge (a limb just past straight): the middle joint to the other side of the line from P0 to Tc (a real bend keeps its side, the turn held to the range)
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
    girdle(S,sd,qbetween(sub(S.X[ke],S.X[ks]),sub(T,S.X[ks])),b,T[1]<S.X[ks][1]-10,T); const Sh=S.X[ks];
    const l1=len(sub(jp(J0,ke),jp(J0,ks))),l2=len(sub(jp(J0,kw),jp(J0,ke)));
    let d=len(sub(T,Sh)); const u=sub(T,Sh).map(x=>x/(d||1)); d=Math.max(Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(elbowMin)),Math.min(l1+l2-.3,d));   // folded no further than ELBOW_MIN
    const a=(l1*l1-l2*l2+d*d)/(2*d),r=Math.sqrt(Math.max(0,l1*l1-a*a)),pd=pole[0]*u[0]+pole[1]*u[1]+pole[2]*u[2];
    // a pole lying nearly along the arm's line gives no settled side (a fly's elbow, level between shoulder and hand,
    // swapped from below to above): what it lacks is made up from straight down, as a hanging elbow falls (an arm within
    // about 30° of level, fading out by 45°: on a slanting arm, a press's, down is a side of its own)
    // (an arm pointing down takes it from behind the body instead: a dip's elbows, the figure's straight over the hand,
    // flipped from tucked in to pointing back; an arm pointing up, a press's, is left to its pole)
    let pp=[pole[0]-u[0]*pd,pole[1]-u[1]*pd,pole[2]-u[2]*pd]; { const pl0=len(pp),hz=Math.max(0,Math.min(1,(.7-Math.abs(u[1]))/.2)),need=Math.max(0,.35*len(pole)-pl0); if(need>0){ const bk=qrot(S.R[bi.pelvis],[0,0,-1]),bw=(1-hz)*Math.max(0,Math.min(1,(-u[1]-.5)/.3)),fill=[bk[0]*bw,-hz,bk[2]*bw],fd=dot(fill,u),dn=[fill[0]-u[0]*fd,fill[1]-u[1]*fd,fill[2]-u[2]*fd],dl=len(dn); if(dl>1e-4) pp=addv(pp,dn.map(x=>x*need/dl)); } }
    const pl=len(pp); pp=pl>1e-4?pp.map(x=>x/pl):[0,-1,0];
    const E2=[Sh[0]+u[0]*a+pp[0]*r,Sh[1]+u[1]*a+pp[1]*r,Sh[2]+u[2]*a+pp[2]*r],Tc=addv(Sh,u.map(x=>x*d));   // Tc: the target within the arm's range
    turn(S,ks,qlerp([0,0,0,1],qbetween(sub(S.X[ke],Sh),sub(E2,Sh)),b),Sh);
    // the upper arm turns about its length so the elbow's hinge lies across the bend (the fold forward, as the hinge folds)
    // (within the shoulder's turn, JOINT_RANGE: a bend the hinge cannot make is taken on the other side of the line)
    hingeTwist(S,ks,Sh,hingeAxis(sd),Tc,b,UPPERARM_HINGE_TWIST);
    const W2=addv(E2,sub(Tc,E2).map(x=>x/(len(sub(Tc,E2))||1)*l2)),cur=sub(S.X[kw],S.X[ke]),want=sub(b>=1?W2:addv(S.X[ke],sub(W2,E2)),S.X[ke]);
    turn(S,ke,qlerp([0,0,0,1],qbetween(cur,want),b),S.X[ke]); return E2; }   // (the forearm keeps its turn: a hand settling on its handle turns it on purpose)
  let lastTargets={};
  function poseArms(S,P,b){ const bi=data.bi,Rc=S.R[bi.spine_03],s=H/170,tg={};
    ["L","R"].forEach(sd=>{ const sx=sd==="L"?1:-1,spec=P.arms[sd]||P.arms.L,mir=!P.arms[sd]&&sd==="R"?-1:1;
      const at={sh:S.X[bi["upperarm_"+sd.toLowerCase()]],hip:S.X[bi["thigh_"+sd.toLowerCase()]],head:S.X[bi.Head],pelvis:S.X[bi.pelvis],wristL:tg.L}[spec.at];
      const off=qrot(Rc,[spec.off[0]*mir*s,spec.off[1]*s,spec.off[2]*s]),pole=qrot(Rc,[spec.pole[0]*mir,spec.pole[1],spec.pole[2]]);
      tg[sd]=addv(at,off); armIK(S,sd,tg[sd],pole,b); });
    lastTargets=tg; }
  // the standing pose for the current state: parent-relative turns, the pelvis over the loaded foot, the arms hanging
  function stand(){ const I=idl,nb=data.nb,L=new Array(nb).fill(null).map(()=>[0,0,0,1]),w=I.w,bi=data.bi,s=H/170;
    const hx=jp(J0,bi.thigh_l)[0], br=Math.sin(I.breath*2*Math.PI/4.4);
    L[bi.pelvis]=qaa([0,0,1],-w*4.5);                                    // the pelvis drops on the free side
    L[bi.spine_01]=qaa([0,0,1],w*2.6); L[bi.spine_02]=qmul(qaa([0,0,1],w*1.8),qaa([1,0,0],-1.2*br)); L[bi.spine_03]=qaa([1,0,0],-.6*br);   // the trunk tilts back so the head stays level; the chest rises with each breath
    L[bi.neck_01]=qmul(qaa([0,1,0],I.look[0]*.35),qaa([1,0,0],I.look[1]*.4));
    L[bi.Head]=qmul(qaa([0,1,0],I.look[0]*.65),qaa([1,0,0],I.look[1]*.6));
    // the fingers' rest from the animation library's idle (relative to the hand, so they curl the same on any arm)
    const c=data.clips.idle; for(let k=0;k<nb;k++) if(/^(index|middle|ring|pinky|thumb)_/.test(data.names[k])){ const o=k*4; L[k]=[c.L[o],c.L[o+1],c.L[o+2],c.L[o+3]]; }
    const pb=I.pose?I.pose.b:0,PP=I.pose&&I.pose.P;
    if(pb>0) Object.keys(PP.spine||{}).forEach(n=>{ const a=PP.spine[n].map(x=>x*pb),k=bi[n]; L[k]=qmul(L[k],qmul(qaa([0,1,0],a[1]),qmul(qaa([1,0,0],a[0]),qaa([0,0,1],a[2])))); });
    const S=fk(L,[0,-Math.abs(w)*.4-(pb>0?(PP.drop||0)*s*pb:0),0]);
    // the arms hang: goals in the chest's frame, so they ride along as the trunk sways
    const Rc=S.R[bi.spine_03];
    ["L","R"].forEach(sd=>{ const sx=sd==="L"?1:-1,sw=-w*.03*sx;
      [["upperarm_"+sd.toLowerCase(),[sx*ARMX+sw,-.985,.04]],["lowerarm_"+sd.toLowerCase(),[sx*Math.max(.05,ARMX*1.05-.11),-.95,.3]]].forEach(([nm,g])=>{ const k=bi[nm],goal=qrot(Rc,g);
        turn(S,k,qbetween(limb(S,nm),goal),S.X[k]); }); });
    return S; }
  // the neck kept well inside what a neck does: each of its three joints turns at most 8° from rest and the head joint 12°
  // (together about 36° of nodding or turning), so a reaction never kinks it or overstretches the throat
  const qang=q=>2*Math.acos(Math.min(1,Math.abs(q[3])))*180/Math.PI;
  function neckLimit(L){ const bi=data.bi; [["neck_01",14],["Head",18]].forEach(([n,m])=>{ const k=bi[n],a=qang(L[k]); if(a>m) L[k]=qlerp([0,0,0,1],L[k],m/a); }); }
  const NECK={has:k=>/^(neck_01|Head)$/.test(data.names[k])};
  const UPPER=()=>data._upper||(data._upper=new Set(data.sub[data.bi.spine_01]));
  // the pose now: standing at ease, a running reaction blended on the upper body (the legs keep standing), the flex,
  // then the feet where they stand
  function poseAt(time){ let S=stand(),fw=0;
    if(react){ const e=time-react.start,inn=.1,out=.3,w=Math.max(0,Math.min(1,e/inn,(react.dur-e)/out));
      if(e>react.dur) react=null;
      else if(react.flex) fw=w*w*(3-2*w);
      else { const sm=sample(react.clip,e,false),up=UPPER(),L=S.R.map((q,k)=>data.par[k]<0?q:qmul(qcon(S.R[data.par[k]]),q));
        for(const k of up) L[k]=qlerp(L[k],sm.L[k],w*(k===data.bi.spine_01||NECK.has(k)?.6:1));
        neckLimit(L);
        const X0=S.X[data.bi.root],R0=S.R[data.bi.root],nb=data.nb,R=new Array(nb),X=new Array(nb);
        for(let k=0;k<nb;k++){ const p=data.par[k]; if(p<0){ R[k]=R0; X[k]=X0; } else { R[k]=qmul(R[p],L[k]); X[k]=addv(X[p],qrot(R[p],sub(jp(J0,k),jp(J0,p)))); } }
        S={R,X}; } }
    if(fw>0) flex(S,fw);
    flexW=flexNow(fw);
    if(idl.pose&&idl.pose.b>0) poseArms(S,idl.pose.P,idl.pose.b);
    const lw=hitL?recoil(S,time):0;
    // balance: the body above the feet moves so its centre of mass is over mid-foot (3 cm in front of the ankle), between
    // the feet by how the weight is shared, over the loaded foot when it is all on one leg; then the legs reach the feet
    const F=idl.feet,c=com(S),wl=Math.max(0,Math.min(1,(1+idl.w)/2+(hitL&&hitL.kind==="leg"?(hitL.side==="l"?-.45:.45)*Math.max(0,lw):0))),tx=F[1].p[0]+(F[0].p[0]-F[1].p[0])*wl,tz=F[1].p[2]+(F[0].p[2]-F[1].p[2])*wl+3*H/170;
    S.X.forEach(x=>{ x[0]+=tx-c[0]; x[2]+=tz-c[2]; }); Object.values(lastTargets).forEach(x=>{ x[0]+=tx-c[0]; x[2]+=tz-c[2]; });
    legs(S,F.map(f=>({p:f.p,r:qmul(qaa([0,1,0],f.yaw),qaa([1,0,0],f.pitch||0))})));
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
    sideChest:{chest:1,arms:.8,delt:.7,quads:.6,calf:.6},absAndThighs:{quads:1,calf:.5,arms:.3,chest:.3},mostMuscular:{chest:1,delt:1,arms:.9,forearm:.8,lats:.5,quads:.5}};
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
  // how tensed each group is now: the pose being held (by how far into it), and the arm flex
  function flexNow(fw){ const w={},p=idl&&idl.pose; if(p&&p.b>0){ const m=FLEXMIX[p.name]||{}; Object.keys(m).forEach(g=>{ w[g]=(w[g]||0)+m[g]*p.b; }); }
    if(fw>0){ w.arms=Math.max(w.arms||0,fw); w.forearm=Math.max(w.forearm||0,.6*fw); w.delt=Math.max(w.delt||0,.6*fw); } return w; }
  function skin(S){ const nb=data.nb,DQ=new Float32Array(nb*8),fx=FLEX&&flexW?Object.keys(flexW).filter(g=>flexW[g]>.001&&FLEX[g]):[];
    for(let k=0;k<nb;k++){ const q=S.R[k],j=jp(J0,k),r=qrot(q,j),t=[S.X[k][0]-r[0],S.X[k][1]-r[1],S.X[k][2]-r[2]],d=qmul([t[0],t[1],t[2],0],q);
      DQ.set([q[0],q[1],q[2],q[3],d[0]/2,d[1]/2,d[2]/2,d[3]/2],k*8); }
    const wi=mdl.wi,ww=mdl.ww;
    for(let v=0;v<mdl.n;v++){ let rx=0,ry=0,rz=0,rw=0,dx=0,dy=0,dz=0,dw=0,f0=-1;
      for(let i=0;i<4;i++){ const w=ww[4*v+i]; if(!w) continue; const o=wi[4*v+i]*8; let f=w/255;
        if(f0<0) f0=o; else if(DQ[o]*DQ[f0]+DQ[o+1]*DQ[f0+1]+DQ[o+2]*DQ[f0+2]+DQ[o+3]*DQ[f0+3]<0) f=-f;   // the shorter way round
        rx+=f*DQ[o];ry+=f*DQ[o+1];rz+=f*DQ[o+2];rw+=f*DQ[o+3];dx+=f*DQ[o+4];dy+=f*DQ[o+5];dz+=f*DQ[o+6];dw+=f*DQ[o+7]; }
      const l=Math.hypot(rx,ry,rz,rw)||1; rx/=l;ry/=l;rz/=l;rw/=l;dx/=l;dy/=l;dz/=l;dw/=l;
      let qx=Q[3*v],qy=Q[3*v+1],qz=Q[3*v+2]; for(const g of fx){ const o=FLEX[g],k=flexW[g]; qx+=o[3*v]*k; qy+=o[3*v+1]*k; qz+=o[3*v+2]*k; }
      const tx=2*(rw*dx-dw*rx+ry*dz-rz*dy),ty=2*(rw*dy-dw*ry+rz*dx-rx*dz),tz=2*(rw*dz-dw*rz+rx*dy-ry*dx),r=qrot([rx,ry,rz,rw],[qx,qy,qz]);
      P[3*v]=r[0]+tx; P[3*v+1]=r[1]+ty; P[3*v+2]=r[2]+tz; } }
  // smooth normals on the joined mesh, then every triangle's corners copied out for drawing
  function normals(){ N.fill(0); const t=mdl.tri;
    for(let i=0;i<t.length;i+=3){ const a=3*t[i],b=3*t[i+1],c=3*t[i+2],ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      N[a]+=x;N[a+1]+=y;N[a+2]+=z;N[b]+=x;N[b+1]+=y;N[b+2]+=z;N[c]+=x;N[c+1]+=y;N[c+2]+=z; }
    for(let i=0;i<N.length;i+=3){ const l=Math.hypot(N[i],N[i+1],N[i+2])||1; N[i]/=l;N[i+1]/=l;N[i+2]/=l; }
    for(let i=0;i<t.length;i++){ const s=3*t[i],d=3*i; PD[d]=P[s];PD[d+1]=P[s+1];PD[d+2]=P[s+2]; ND[d]=N[s];ND[d+1]=N[s+1];ND[d+2]=N[s+2]; } }
  let S0=null;   // the last pose, for the tests and for picking
  function pose(time){ S0=figSrc?figPose(time):poseAt(time); skin(S0); normals(); if(gl){ upload("p",PD); upload("n",ND); } }
  // ---- colour ----
  const rgb=c=>{ c=(c||"").trim(); if(c.startsWith("rgb")){ const m=c.match(/[\d.]+/g)||[136,136,136]; return [m[0]/255,m[1]/255,m[2]/255]; } if(!/^#[0-9a-f]{3,6}$/i.test(c)) return [.53,.53,.53];
    if(c.length===4) c="#"+c[1]+c[1]+c[2]+c[2]+c[3]+c[3]; const v=parseInt(c.slice(1,7),16); return [(v>>16&255)/255,(v>>8&255)/255,(v&255)/255]; };
  const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  // colour, in the app's palette: the body in the figures' grey, the eyes and brows a shade darker, each muscle group
  // a heat scale in the accent's two hues by this week's share of its set target: a pale accent wash for a few sets,
  // the full accent at the target, shading to the second hue beyond it (the picked group at least half strength, the
  // rest faded while one is picked). Each face carries the four groups that can meet on it; the GPU picks one per pixel
  // and leaves a soft grey gap between neighbouring groups (see FS). cat (tests): each group in its muscle-map colour.
  function colors(){ const cs=getComputedStyle(document.documentElement),base=rgb(cs.getPropertyValue("--fig-base")||"#e9e9ee"),line=rgb(cs.getPropertyValue("--fig-outline")||"#c8c8ce");
    const ring=mix(base,line,.55),feat=[0,ring,mix(base,line,1.6),mix(base,line,1.3)],tw=[0],out=[0,1,2,3].map(()=>new Float32Array(3*nDraw));
    const ga=rgb(cs.getPropertyValue("--grad-a")||"#f26a00"),gb=rgb(cs.getPropertyValue("--grad-b")||"#f02a5a");
    for(let r=1;r<NAMES.length;r++){ const v=tint[NAMES[r]]||0; tw[r]=pick===r?Math.max(v,.5):(pick?v*.35:v); }
    const heat=v=>v<=0?base:v<1?mix(base,ga,.22+.78*v):mix(ga,gb,Math.min(1,(v-1)*.8));
    const bad=rgb(cs.getPropertyValue("--red")||"#ff3b30"),flt=new Set(figSrc&&figFault?figFault.split(","):[]);
    const col=r=>r&&flt.has(NAMES[r])?bad:!r?base:catMode?rgb((typeof MCOLOR!=="undefined"&&MCOLOR[NAMES[r]])||"#888"):heat(tw[r]);
    const hairC=mix(base,line,look.tone==="light"?.8:1.9);
    for(let f=0;f<mdl.nt;f++){ const jr=mdl.part[mdl.tri[3*f]];
      if(jr===4){ for(let k=0;k<3;k++){ const c=mix(base,hairC,mdl.dens[mdl.tri[3*f+k]]); for(let i=0;i<4;i++){ const d=9*f+3*k; out[i][d]=c[0];out[i][d+1]=c[1];out[i][d+2]=c[2]; } } continue; }
      // an eye or a brow (part 2 or 3): darker, as the figures draw features; a joint ring (part 1, older files) a shade darker than what it sits on
      for(let i=0;i<4;i++){ const r=mdl.quad[4*f+i],c=jr>1?feat[jr]:jr?(r&&tw[r]>0?mix(col(r),line,.15):ring):col(r),C4=out[i]; for(let k=0;k<3;k++){ const d=9*f+3*k; C4[d]=c[0];C4[d+1]=c[1];C4[d+2]=c[2]; } } }
    return out; }
  // ---- WebGL 1, matte and flat like the figures: two soft light bands from the camera's upper left, no shine, and an
  // outline ring drawn as the body's back faces pushed out a little (the figures' outline colour) ----
  // four colours per face (front-upper, front-lower, back-upper, back-lower) and the two values s (upper +) and t (front +)
  const VS="attribute vec3 p;attribute vec3 n;attribute vec3 c0;attribute vec3 c1;attribute vec3 c2;attribute vec3 c3;attribute vec2 st;uniform mat4 PV;uniform mat3 R;uniform vec3 O;uniform float grow;uniform float push;varying vec3 vn;varying vec3 v0;varying vec3 v1;varying vec3 v2;varying vec3 v3;varying vec2 vst;void main(){vec3 w=R*(p+n*grow-O);w.z-=push;vn=R*n;v0=c0;v1=c1;v2=c2;v3=c3;vst=st;gl_Position=PV*vec4(w,1.0);}";
  // each muscle is a soft patch: where the colour across a border differs, it fades to the body's grey over the last
  // 1.1 cm before the border, leaving a thin grey gap between neighbouring muscles (s and t are distances in cm)
  const FS="precision mediump float;varying vec3 vn;varying vec3 v0;varying vec3 v1;varying vec3 v2;varying vec3 v3;varying vec2 vst;uniform float ol;uniform vec3 olc;uniform vec3 bc;void main(){if(ol>.5){gl_FragColor=vec4(olc,1.0);return;}bool up=vst.x>=0.0,fr=vst.y>=0.0;vec3 vc=fr?(up?v0:v1):(up?v2:v3),cs=fr?(up?v1:v0):(up?v3:v2),ct=fr?(up?v2:v3):(up?v0:v1);float e=99.0;if(distance(vc,cs)>.004) e=abs(vst.x);if(distance(vc,ct)>.004) e=min(e,abs(vst.y));vc=mix(bc,vc,smoothstep(.12,1.1,e));vec3 N=normalize(vn),L=normalize(vec3(-.35,.55,.75));float d=dot(N,L),t=smoothstep(.0,.12,d)*.5+smoothstep(.5,.62,d)*.5;gl_FragColor=vec4(vc*(.86+.14*t),1.0);}";
  function sh(type,src){ const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s); if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function init(canvas){ const g=canvas.getContext("webgl",{antialias:true,alpha:true,premultipliedAlpha:true})||canvas.getContext("experimental-webgl"); if(!g) return false; gl=g; cv=canvas; pprog=null;   // a new context: the equipment's shader is built again on it
    prog=gl.createProgram(); gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS)); gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS)); gl.linkProgram(prog); gl.useProgram(prog);
    ["PV","R","O","grow","push","ol","olc","bc"].forEach(u=>{ U[u]=gl.getUniformLocation(prog,u); }); ["p","n","c0","c1","c2","c3","st"].forEach(a=>{ A[a]=gl.getAttribLocation(prog,a); B[a]=gl.createBuffer(); }); gl.enable(gl.DEPTH_TEST); return true; }
  function upload(name,arr){ gl.bindBuffer(gl.ARRAY_BUFFER,B[name]); gl.bufferData(gl.ARRAY_BUFFER,arr,gl.DYNAMIC_DRAW); }
  const upC=()=>{ if(!gl) return; C.forEach((a,i)=>upload("c"+i,a)); upload("st",part.st); };
  function rot(){ const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch); return [cy,sp*sy,-cp*sy, 0,cp,sp, sy,-sp*cy,cp*cy]; }
  // zm: 1 the whole body, about .2 the face; the centre moves up to the head with it
  function ctrNow(){ if(figVB) return figVB.c.map(x=>x*figK); if(zm>=.999||!J0) return ctr; const hy=J0[3*data.bi.Head+1]+.035*H,u=Math.min(1,(1-zm)/.8); return [0,ctr[1]+(hy-ctr[1])*u,0]; }
  function view(){ const w=cv.clientWidth||300,h=cv.clientHeight||300,asp=w/h,tf=Math.tan(14*Math.PI/180),f=1/tf,dist=figVB?Math.max(figVB.h[1]*1.1/tf,Math.hypot(figVB.h[0],figVB.h[2])*1.08/(tf*asp))*figK:Math.max(H*.585/tf,RW*1.08/(tf*asp))*zm,n=dist*.3,fa=dist*2;
    const P4=[f/asp,0,0,0, 0,f,0,0, 0,0,(fa+n)/(n-fa),-1, 0,0,2*fa*n/(n-fa),0], M=new Array(16);
    for(let c=0;c<4;c++) for(let r=0;r<4;r++) M[c*4+r]=P4[c*4+r]+(c===3?-dist*P4[8+r]:0);
    return {PV:M,eye:[0,0,dist],dist,f,asp}; }
  function draw(){ if(!gl||!P||!cv.isConnected) return; const dpr=Math.min(2,window.devicePixelRatio||1),w=Math.round(cv.clientWidth*dpr),h=Math.round(cv.clientHeight*dpr); if(!w||!h) return;
    if(cv.width!==w||cv.height!==h){ cv.width=w; cv.height=h; }
    gl.viewport(0,0,w,h); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.useProgram(prog);
    const v=view(); gl.uniformMatrix4fv(U.PV,false,new Float32Array(v.PV)); gl.uniformMatrix3fv(U.R,false,new Float32Array(rot())); gl.uniform3fv(U.O,new Float32Array(ctrNow()));
    ["p","n","c0","c1","c2","c3","st"].forEach(a=>{ gl.bindBuffer(gl.ARRAY_BUFFER,B[a]); gl.enableVertexAttribArray(A[a]); gl.vertexAttribPointer(A[a],a==="st"?2:3,gl.FLOAT,false,0,0); });
        const cs=getComputedStyle(document.documentElement); gl.uniform3fv(U.olc,new Float32Array(rgb(cs.getPropertyValue("--fig-outline")||"#c8c8ce"))); gl.uniform3fv(U.bc,new Float32Array(rgb(cs.getPropertyValue("--fig-base")||"#e9e9ee")));
    // the ring sits 2.5 cm further from the camera than the body, so it shows only past the silhouette and never through
    // the body where two parts press together (a raised arm against the shoulders)
    if(OLW>0){ gl.enable(gl.CULL_FACE); gl.cullFace(OLFACE); gl.uniform1f(U.grow,OLW*H/170*v.dist/420); gl.uniform1f(U.push,2.5*H/170); gl.uniform1f(U.ol,1); gl.drawArrays(gl.TRIANGLES,0,nDraw); }
    gl.disable(gl.CULL_FACE); gl.uniform1f(U.grow,0); gl.uniform1f(U.push,0); gl.uniform1f(U.ol,0); gl.drawArrays(gl.TRIANGLES,0,nDraw); drawProps(v); }
  // the loop: 30 poses a second while the card is on screen; the first appearance turns the body in from the side
  function loop(now){ raf=0; let more=false;
    if(t0){ const k=Math.min(1,(now-t0)/1100),e=1-Math.pow(1-k,3); yaw=Y0-1.3*(1-e); if(k<1) more=true; else t0=0; }
    if(Math.abs(vyaw)>.0005){ yaw+=vyaw; vyaw*=.92; more=true; }
    if(Math.abs(zmTo-zm)>.002){ zm+=(zmTo-zm)*(reduce()?1:.16); more=true; } else if(zm!==zmTo){ zm=zmTo; }
    if(yawTo!=null){ let d=yawTo-yaw; d=Math.atan2(Math.sin(d),Math.cos(d)); if(Math.abs(d)<.003||reduce()){ yaw=yawTo; yawTo=null; } else { yaw+=d*.18; more=true; } }
    const live=visible&&!document.hidden&&!reduce()&&!frozen;
    if(live&&now-lastPose>=1000/FPS-2){ const dt=Math.min(.1,(now-(lastPose||now))/1000); clock+=dt; idleStep(dt); lastPose=now; pose(clock); }
    if(!live) lastPose=0;
    draw(); if(more||live||react) raf=requestAnimationFrame(loop); }
  const kick=()=>{ if(!raf) raf=requestAnimationFrame(loop); };
  // ---- picking: a ray from the camera against every drawn triangle (Möller–Trumbore); the head counts as the head, the neck as the Neck ----
  function pickAt(x,y){ lastTri=-1; const v=view(),w=cv.clientWidth,h=cv.clientHeight,dx=(2*x/w-1)*v.asp/v.f,dy=(1-2*y/h)/v.f,Rm=rot(),W=new Float32Array(3*nDraw);
    const C0=ctrNow(); for(let i=0;i<nDraw;i++){ const a=PD[3*i]-C0[0],b=PD[3*i+1]-C0[1],c=PD[3*i+2]-C0[2]; W[3*i]=Rm[0]*a+Rm[3]*b+Rm[6]*c; W[3*i+1]=Rm[1]*a+Rm[4]*b+Rm[7]*c; W[3*i+2]=Rm[2]*a+Rm[5]*b+Rm[8]*c; }
    const oz=v.dist; let best=1e9,hit=-1;
    for(let i=0;i<nDraw;i+=3){ const a=3*i,b=3*i+3,c=3*i+6,e1x=W[b]-W[a],e1y=W[b+1]-W[a+1],e1z=W[b+2]-W[a+2],e2x=W[c]-W[a],e2y=W[c+1]-W[a+1],e2z=W[c+2]-W[a+2];
      const px=dy*e2z+e2y,py=-e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz; if(Math.abs(det)<1e-9) continue;   // p = D × e2 with D = (dx, dy, −1)
      const inv=1/det,sx=-W[a],sy=-W[a+1],sz=oz-W[a+2],u=(sx*px+sy*py+sz*pz)*inv; if(u<-1e-5||u>1+1e-5) continue;   // a little slack, so a ray along a shared edge can't slip through
      const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,vv=(dx*qx+dy*qy-qz)*inv; if(vv<-1e-5||u+vv>1+1e-5) continue;
      const tt=(e2x*qx+e2y*qy+e2z*qz)*inv; if(tt>0&&tt<best){ best=tt; lastTri=i/3; if(part.code[i]===HEAD) hit=HEAD; else { const f=i/3,w0=1-u-vv,S_=part.st,sv=w0*S_[2*i]+u*S_[2*i+2]+vv*S_[2*i+4],tv=w0*S_[2*i+1]+u*S_[2*i+3]+vv*S_[2*i+5]; hit=mdl.quad[4*f+(tv>=0?(sv>=0?0:1):(sv>=0?2:3))]; } } }
    return hit; }
  // a poke: the reaction where it landed, then the muscle's panel
  function poke(hit){ if(reduce()||!data) return;
    const g=NAMES[hit]||"", share=tint[g]||0, arm=/Biceps|Triceps|Forearms|Delts/.test(g);
    const r=hit===HEAD?{clip:"hitHead"}:hit<=0?{clip:"hitChest"}:share>=.8?(arm?{flex:1,dur:1.6}:{clip:"yes",dur:1.7}):share<=0?{clip:"no",dur:1.7}:{clip:"hitChest"};
    react={clip:r.clip,flex:!!r.flex,start:clock,dur:r.dur||(data.clips[r.clip].dur+.25)}; local(); kick(); return r.flex?"flex":r.clip; }
  // where the poke landed: that part gives way along the poke (into the screen) and springs back, then the head turns
  // to look at the spot. An arm swings from the shoulder, the trunk from the middle of the spine, the head from the
  // neck; a leg can't move without lifting a foot, so the weight shifts onto the other leg instead (the feet stay put).
  function local(){ if(lastTri<0||!mdl||!idl) return; const v=mdl.tri[3*lastTri],nm=data.names[mdl.wi[4*v]],Rm=rot();
    const m=nm.match(/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_([lr])/),lg=nm.match(/^(thigh|calf|foot|ball)_([lr])/);
    // below the hip crease it is a leg whatever bone carries it (the top of the thigh is weighted to the pelvis)
    const low=!m&&Q[3*v+1]<jp(J0,data.bi.thigh_l)[1]+2,kind=m?"arm":(lg||low)?"leg":/^(Head|neck_01)$/.test(nm)?"head":"trunk",side=(m||lg||[])[2]||(low?(Q[3*v]>=0?"l":"r"):"");
    hitL={start:clock,kind,side,v,d:[-Rm[2],-Rm[5],-Rm[8]]};
    const hd=jp(J0,data.bi.Head),q=[Q[3*v]-hd[0],Q[3*v+1]-hd[1],Q[3*v+2]-hd[2]],yw=Math.atan2(q[0],Math.max(4,q[2]))*180/Math.PI,pt=Math.atan2(-q[1],Math.hypot(q[0],q[2]))*180/Math.PI;
    idl.lookTo=[Math.max(-55,Math.min(55,yw)),Math.max(-15,Math.min(38,pt))]; idl.lookHold=1.8; }
  function recoil(S,time){ const h=hitL,e=time-h.start; if(e>1){ hitL=null; return 0; }
    const w=e<.07?e/.07:Math.exp(-(e-.07)*5.5)*Math.cos((e-.07)*9),bi=data.bi;
    if(h.kind==="leg") return w;
    const k=h.kind==="arm"?bi["upperarm_"+h.side]:h.kind==="head"?bi.Head:bi.spine_02,A=h.kind==="arm"?16:h.kind==="head"?12:7,c=S.X[k],p=[P[3*h.v],P[3*h.v+1],P[3*h.v+2]],r=sub(p,c);
    let ax=[r[1]*h.d[2]-r[2]*h.d[1],r[2]*h.d[0]-r[0]*h.d[2],r[0]*h.d[1]-r[1]*h.d[0]];const l=len(ax);if(l<1e-6) return 0;ax=ax.map(x=>x/l);
    turn(S,k,qaa(ax,A*w),c); return 0; }
  function setPick(r){ pick=r; C=colors(); upC(); kick(); onPick&&onPick(pick?NAMES[pick]:null); }
  function bind(canvas){ let down=null,last=null,moved=false,lastTap=0;
    canvas.addEventListener("pointerdown",e=>{ down={x:e.clientX,y:e.clientY}; last={x:e.clientX,y:e.clientY,t:performance.now()}; moved=false; vyaw=0; t0=0; });
    canvas.addEventListener("pointermove",e=>{ if(!down||!gl) return;
      if(!moved && Math.hypot(e.clientX-down.x,e.clientY-down.y)>6){ moved=true; try{ canvas.setPointerCapture(e.pointerId); }catch(_){} }
      if(moved){ const dx=e.clientX-last.x,dy=e.clientY-last.y,now=performance.now(); yaw+=dx*.012; pitch=Math.max(-.3,Math.min(.4,pitch+dy*.004)); vyaw=dx*.012*Math.min(1,16/Math.max(1,now-last.t)); last={x:e.clientX,y:e.clientY,t:now}; kick(); } });
    canvas.addEventListener("pointerup",e=>{ if(!down||!gl) return; down=null; if(moved){ if(reduce()) vyaw=0; return; }
      const r=canvas.getBoundingClientRect(),hit=pickAt(e.clientX-r.left,e.clientY-r.top),now=performance.now();
      const th=taps.get(canvas); if(th){ th(hit>0&&hit!==HEAD?NAMES[hit]:null); return; }   // a canvas that hands taps on (the Me card: a tap anywhere opens the body view)
      if(hit<0){ if(now-lastTap<350){ yaw=Y0; pitch=.05; vyaw=0; kick(); } lastTap=now; if(pick) setPick(0); return; }
      lastTap=0; poke(hit); setPick(hit>0&&hit!==HEAD&&pick!==hit?hit:0); });
    canvas.addEventListener("pointercancel",()=>{ down=null; });
    canvas.addEventListener("click",e=>e.stopPropagation());
    canvas.addEventListener("webglcontextlost",e=>{ e.preventDefault(); gl=null; cv=null; shapeKey=""; });
    canvas.addEventListener("webglcontextrestored",()=>{ onLost&&onLost(); });
    if(window.IntersectionObserver) new IntersectionObserver(es=>{ es.forEach(en=>{ if(en.target===cv){ visible=en.isIntersecting; if(visible) kick(); } }); }).observe(canvas);
    document.addEventListener("visibilitychange",()=>{ if(!document.hidden) kick(); }); }
  // what each face is: a muscle region, or the head (the head bone), for picking
  function assemble(){ const nt=mdl.nt,t=mdl.tri,bi=data.bi,hd=new Set([bi.Head]); nDraw=3*nt;
    P=new Float32Array(3*mdl.n); N=new Float32Array(3*mdl.n); PD=new Float32Array(3*nDraw); ND=new Float32Array(3*nDraw);
    const code=new Uint8Array(nDraw); for(let f=0;f<nt;f++){ let h=0; for(let k=0;k<3;k++) if(hd.has(mdl.wi[4*t[3*f+k]])) h++; const c=h>=2?HEAD:0; code[3*f]=code[3*f+1]=code[3*f+2]=c; }
    const st=new Float32Array(2*nDraw); for(let i=0;i<2*nDraw;i+=2){ st[i]=mdl.st[i]/100; st[i+1]=mdl.st[i+1]/1000; }
    part={code,st}; }
  // draws the body on a canvas; later calls reshape, re-dress or recolour only what changed. body: see shape(); tints:
  // {group: share of the weekly target}
  // opts.onTap(group or null): taps on this canvas go there instead of poking (drags still turn the body)
  async function show(canvas,body,tints,cb,lost,opts){ onPick=cb; onLost=lost; if(opts&&opts.onTap) taps.set(canvas,opts.onTap); else taps.delete(canvas); await load();
    if(cv!==canvas||!gl){ if(!init(canvas)) throw new Error("webgl"); if(!bound.has(canvas)){ bind(canvas); bound.add(canvas); } shapeKey=""; lookKey=""; pick=0; yaw=Y0; visible=true; if(!reduce()) t0=performance.now(); }
    const fig=opts&&opts.fig||null; if(fig!==figSrc){ figSrc=fig; figProps=[]; figFault=""; figVB=fig?fig.vb:null; if(fig){ yaw=fig.yaw; pitch=.08; t0=0; vyaw=0; zm=zmTo=1; } }
    look={sex:body.sex,tone:(body.hair||{}).tone}; const key=JSON.stringify(body);
    if(key!==shapeKey){ shapeKey=key; Q=shape(body); FLEX=flexOffsets(); assemble(); idl=null; }
    if(!idl||key!==idl.key){ idleReset(); idl.key=key; }
    tint=tints||{}; pose(clock); C=colors(); upC(); kick(); }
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
  let placeMiss=0;
  function place(S,sd,gp,mode,mid0,pole,Wt){ const X0=S.X.map(x=>x.slice()),R0=S.R.map(r=>r.slice()),r=place1(S,sd,gp,mode,mid0,pole,Wt,false); if(placeMiss<=1) return r;
    X0.forEach((x,i)=>{ S.X[i]=x.slice(); }); R0.forEach((q,i)=>{ S.R[i]=q.slice(); });
    return place1(S,sd,gp,mode,mid0,pole,Wt,true); }
  function place1(S,sd,gp,mode,mid0,pole,Wt,raw){ const bi=data.bi,s=sd.toLowerCase(),kh=bi["hand_"+s],ke=bi["lowerarm_"+s],h0=handRest()[s],h=raw?Object.assign({},h0,{kA:h0.kA0}):h0,ax=gp.ax,B0=gp.B0;
    // a long bar near the shoulders rests on them (a rack): the elbow may fold further, as it does under a racked bar
    elbowMin=foldMin(gp,S.X[bi["upperarm_"+s]]); try{
    // the grip's place along the bar: fixed once (gp.t, from the figure's hand), so placing the hand again keeps it there
    if(gp.t==null) gp.t=dot(sub(Wt,B0),ax);
    const near=p=>addv(B0,ax.map(x=>x*dot(sub(p,B0),ax))),pin=addv(B0,ax.map(x=>x*gp.t)),G=addv(h.Gb,h.nP.map(x=>x*(1.5+gp.r))),fwd=addv(qrot(S.R[bi.pelvis],[0,0,1]),[0,1,0]);
    // pole: a direction, or a function giving the point the elbow goes toward for the wrist where it now is (a point: a
    // direction, taken afresh each step, flipped the elbow when the arm is folded short). A free-weight press takes it
    // for the bar itself, and so does a fixed bar: their elbows follow the hand's place on the bar, and a wrist still on
    // its way pulled a press bar off its line and left a hanging hand short of its bar
    const press3=!!figJ&&figJ.press;
    for(let it=0;it<14;it++){ const Ept=typeof pole==='function'?pole(press3||gp.p.fixed?pin:Wt):null; armIK(S,sd,Wt,Ept?sub(Ept,midp(S.X[bi["upperarm_"+s]],Wt)):pole,1);
      const Wp=S.X[kh],R=S.R[kh],kA=qrot(R,h.kA),dF=qrot(R,h.dF),ref=mode==="neutral"?fwd:mode==="under"?sub(Wp,mid0):sub(mid0,Wp),fa0=nrm(sub(Wp,S.X[ke]));
      // the hand closes round the handle the way its grip says, unless that would turn it more than the forearm and wrist
      // can (a hand upside down on its forearm): then the other way round the handle
      const twOf=k=>{ const f=nrm(sub(fa0,k.map(x=>x*dot(fa0,k)))),q=qframe(kA,dF,k,f),L=qmul(qcon(S.R[ke]),qmul(q,S.R[kh])),ax0=jointAxis(kh),p2=L[0]*ax0[0]+L[1]*ax0[1]+L[2]*ax0[2];
        let a=2*Math.atan2(p2,L[3]); if(a>Math.PI) a-=2*Math.PI; if(a<-Math.PI) a+=2*Math.PI; return Math.abs(a); };   // where the hand would end up turned on its forearm
      let kd=dot(ax,ref)>0?ax:ax.map(x=>-x); if(twOf(kd)>120*R3&&twOf(kd.map(x=>-x))<twOf(kd)) kd=kd.map(x=>-x);
      const fd=nrm(sub(fa0,kd.map(x=>x*dot(fa0,kd))));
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
  function trunkVerts(){ if(TRUNKV&&trunkVKey===Q) return TRUNKV; const bi=data.bi,ks=new Set([bi.pelvis,bi.spine_01,bi.spine_02,bi.spine_03]),out=[]; for(let v=0;v<mdl.n;v++) if(mdl.ww[4*v]&&ks.has(mdl.wi[4*v])) out.push(v); trunkVKey=Q; return TRUNKV=out; }
  function headVerts(){ if(HEADV&&headVKey===Q) return HEADV; const bi=data.bi,ks=new Set([bi.Head,bi.neck_01]),out=[]; for(let v=0;v<mdl.n;v++) if(mdl.ww[4*v]&&ks.has(mdl.wi[4*v])) out.push(v); headVKey=Q; return HEADV=out; }   // vertices mainly of the head or neck (a collar vertex the neck only tugs at is the chest's)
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
  let HANGT=null,hangShift=[0,0,0],headTip=[0,0,0],headBar=[0,0,0];
  function figPose(time){ const F0=figSrc.at(time); if(!F0) return poseAt(time);
    // (built again whenever the rep it was built for is not this one: a pose of the exercise shown before, still given
    // for a moment after the switch, built it for the wrong rep length and it was kept)
    if(figSrc.sample&&F0.T&&(!HANGT||HANGT.src!==figSrc||HANGT.bad!==F0.bad||HANGT.T!==F0.T)){
      // every rep (not a hanging body's only): the elbows' way round the line from shoulder to hand is kept, and smoothed
      // the same way: each frame settles its arm on its own, and where two settlings are near (a pull-up's start, a
      // press's lockout, a fly's turn) the arm settled one way, then the other from one frame to the next, the elbow
      // popping across; from the smoothed way it swings over in a few frames. The body's way past a bar is kept only
      // for a body hanging from one
      const N=60,raw=[],rawEl=[],rawT=[],rawB=[];HANGT=null;for(let i=0;i<N;i++){ const Fi=figSrc.sample(F0.T*i/N),Si=figPoseF(Fi,true); raw.push(hangShift.slice()); rawT.push(headTip.slice()); rawB.push(headBar.slice());
        rawEl.push(Object.fromEntries(["l","r"].map(s=>{ const Sh=Si.X[data.bi["upperarm_"+s]],u=nrm(sub(Si.X[data.bi["hand_"+s]],Sh)),e=sub(Si.X[data.bi["lowerarm_"+s]],Sh); return [s,nrm(sub(e,u.map(x=>x*dot(e,u))))]; }))); }
      // (a free bar's way past the head, a press's, is kept the same way: the chin's tuck and the bar's step out in front
      // of the face, each worked out afresh every frame, came and went in steps, and the bar hitched 6 cm at the chin)
      const smooth=raw=>{ const at=i=>raw[((i%N)+N)%N],dil=raw.map((_,i)=>{ let b=at(i); for(let j=-3;j<=3;j++) if(len(at(i+j))>len(b)) b=at(i+j); return b; }),dl=i=>dil[((i%N)+N)%N];
        return dil.map((_,i)=>{ let a=[0,0,0],w=0; for(let j=-3;j<=3;j++){ const q=4-Math.abs(j); a=addv(a,dl(i+j).map(x=>x*q)); w+=q; } return a.map(x=>x/w); }); },any=r=>r.some(v=>len(v)>.05);
      const el=rawEl.map((_,i)=>Object.fromEntries(["l","r"].map(s=>{ let a=[0,0,0]; for(let j=-5;j<=5;j++) a=addv(a,rawEl[(((i+j)%N)+N)%N][s].map(x=>x*(6-Math.abs(j)))); return [s,len(a)>5?nrm(a):rawEl[i][s]]; })));
      const hang=(F0.props||[]).some(p=>p.fixed&&p.grip);
      HANGT={src:figSrc,bad:F0.bad,T:F0.T,N,el,v:!hang?null:smooth(raw),ht:any(rawT)?smooth(rawT):null,hb:any(rawB)?smooth(rawB):null}; }
    return figPoseF(F0,false); }
  function figPoseF(F0,raw){ const F=Object.assign({},F0),J=Object.assign({},F0.J),bi=data.bi,nb=data.nb;   // copies: the pose given is never changed
    hangShift=[0,0,0];headTip=[0,0,0];headBar=[0,0,0];
    const fk2=(F.fault||[]).join(","); if(!raw&&fk2!==figFault){ figFault=fk2; if(gl&&part){ C=colors(); upC(); } }
    // FIG's lengths scaled by this body's thigh and shin, so a straight leg reaches exactly where the figure's does
    const k=(len(sub(jp(J0,bi.thigh_l),jp(J0,bi.calf_l)))+len(sub(jp(J0,bi.calf_l),jp(J0,bi.foot_l))))/J.leg2,M=p=>[p[0]*k,p[1]*k,p[2]*k]; figK=k;
    // a side view sets its widths across the body (hands, elbows, equipment) from the flat figure's shoulders: they are
    // taken to this body's own shoulder width, so a grip sits where it does on these shoulders
    if(J.side&&J.sw){ const sx=(jp(J0,bi.upperarm_l)[0]-jp(J0,bi.upperarm_r)[0])/2/(J.sw*k),X=q=>q&&[q[0]*sx,q[1],q[2]];
      ["L","R"].forEach(sd=>{ J[sd]=Object.assign({},J[sd],{el:X(J[sd].el),wr:X(J[sd].wr)}); });
      F.props=(F.props||[]).map(p=>Object.assign({},p,{a:X(p.a),b:X(p.b),c:X(p.c),A:p.A&&p.A.map(X),B:p.B&&p.B.map(X)})); }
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
    GIRDLE_DOWN=J.hinge?.33:1; GIRDLED={}; figJ=J;
    const S=fk(L,[0,0,0]),h0=midp(S.X[bi.thigh_l],S.X[bi.thigh_r]),s0=midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]);
    turn(S,data.par.indexOf(-1),qframe(sub(s0,h0),[0,0,1],sub(J.sh,J.hip),J.f),h0);
    const d=sub(M(J.hip),h0); S.X.forEach(x=>{ x[0]+=d[0]; x[1]+=d[1]; x[2]+=d[2]; });
    // a curling trunk bends along the flat figure's curve: the lower trunk takes the curve's direction at the hips, the
    // upper trunk turns to its direction at the shoulders, shared between the two upper spine joints
    if(J.ctrl){ const C=M(J.ctrl),Hh=M(J.hip),Ss=M(J.sh),ch=sub(Ss,Hh),T0=sub(C,Hh),T1=sub(Ss,C);
      if(len(T0)>1&&len(T1)>1){ turn(S,data.par.indexOf(-1),qbetween(ch,T0),Hh); const qb=qbetween(T0,T1); [bi.spine_02,bi.spine_03].forEach(b=>turn(S,b,qlerp([0,0,0,1],qb,.5),S.X[b])); } }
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
    legs(S,["L","R"].map(sd=>{ const g=J[sd].leg,a=M(g.an),hp=S.X[bi["thigh_"+sd.toLowerCase()]]; return {p:a,r:footAim(nrm(sub(M(g.toe),a))),pole:g.kn?sub(M(g.kn),midp(hp,a)):null}; }));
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
    const elbowAt=(sd,W)=>{ const P=elbowAt0(sd,W),s=sd.toLowerCase(); if(!hangEl) return P;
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
    // a straight-arm raise (lateral raise, rear-delt fly, front raise): the figure's arm is long, so the weight goes out
    // along the line from this body's shoulder to the figure's hand, to the end of this body's arm (just short of locked):
    // the avatar's shoulders sit a little apart from the figure's, and a hand target short of the arm bent the elbow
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
    if(J.straight) ["L","R"].forEach(sd=>{ const gp=onBar[sd]; if(!gp||gp.p.fixed) return; const s=sd.toLowerCase(),ks=bi["upperarm_"+s],kw=bi["hand_"+s],W=M(J[sd].wr),Sh=S.X[ks];
      const l=len(sub(jp(J0,bi["lowerarm_"+s]),jp(J0,ks)))+len(sub(jp(J0,kw),jp(J0,bi["lowerarm_"+s])))-2,d=len(sub(W,Sh));if(d>=l) return;
      const e=nrm(sub(W,Sh)).map(x=>x*(l-d)),g=gp.p.grp||("i"+gp.p.i);preShift[g]=e.map(x=>x/k);onBar[sd]=Object.assign({},gp,{B0:addv(gp.B0,e)}); });
    // a free weight the figure holds on a straight arm hanging down (a curl's start, a carry, a deadlift's lockout): a trial
    // placing on a copy of the body measures how far the arm is bent short (the hand grips beyond its wrist and this body's
    // shoulder drops a little under the weight), and the weight goes down the arm by that, to 10° short of locked, before
    // the hands are placed: a hanging arm hangs long, so its forearm turns the palm and the wrist is not left wrung. The
    // move fades in as the figure's arm straightens (none at 25° bent, all of it from 11°), so a curl leaves the bottom
    // without a jump. A cable's handle goes where its cable is, so it is left out
    if(!J.straight){ const dl={}; ["L","R"].forEach(sd=>{ const gp=onBar[sd]; if(!gp||gp.p.fixed||gp.p.kind==="handle") return;
        const s=sd.toLowerCase(),ks=bi["upperarm_"+s],kw=bi["hand_"+s],W=M(J[sd].wr),Sh=S.X[ks],E=M(J[sd].el),Sf=[E[0],M(J.sh)[1],M(J.sh)[2]];
        const ua=len(sub(jp(J0,bi["lowerarm_"+s]),jp(J0,ks))),fa=len(sub(jp(J0,kw),jp(J0,bi["lowerarm_"+s]))),l=ua+fa,dT=reach10(ua,fa);
        // straight enough, and hanging down (both fading in: hanging was a cut at 0.6 of the arm's length below the shoulder,
        // and a prone raise's weight dropped 6 cm in a frame as the hand crossed it)
        const w=Math.max(0,Math.min(1,(dot(nrm(sub(E,Sf)),nrm(sub(W,E)))-.9)/.08))*Math.max(0,Math.min(1,((Sh[1]-W[1])/l-.5)/.2)); if(!w) return;
        const Sc={X:S.X.map(x=>x.slice()),R:S.R.map(r=>r.slice())},G0=GIRDLED,e0=Object.assign({},gripErr),v0=Object.assign({},gripVec); GIRDLED={};
        try{ place(Sc,sd,Object.assign({},gp),gp.mode,mid0,W2=>elbowAt(sd,W2),W); }finally{ GIRDLED=G0; Object.assign(gripErr,e0); Object.assign(gripVec,v0); }
        const d=len(sub(Sc.X[kw],Sc.X[ks])),g=gp.p.grp||("i"+gp.p.i); if(d<dT-.2) (dl[g]=dl[g]||[]).push(nrm(sub(Sc.X[kw],Sc.X[ks])).map(x=>x*w*(dT-d))); });
      Object.keys(dl).forEach(g=>{ const e=[0,1,2].map(i=>dl[g].reduce((a,v)=>a+v[i],0)/dl[g].length); preShift[g]=addv(preShift[g]||[0,0,0],e.map(x=>x/k));
        ["L","R"].forEach(sd=>{ const gp=onBar[sd]; if(gp&&(gp.p.grp||("i"+gp.p.i))===g) onBar[sd]=Object.assign({},gp,{B0:addv(gp.B0,e)}); }); }); }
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
    ["L","R"].forEach(sd=>{ const W=M(J[sd].wr); if(onBar[sd]) place(S,sd,onBar[sd],onBar[sd].mode,mid0,W2=>elbowAt(sd,W2),W); else{
        // a free hand (holding nothing, not on the floor) keeps the figure's arm shape from the shoulder: moved by how far
        // this body's shoulders sit from the figure's (at the figure's own place, a hand on the hip came up to the chest of
        // a body with shoulders set lower, the arm folded shut and the elbow flipped across the body)
        // (only where the arm would otherwise come near folding shut, fully at its limit and none 8 cm short of it, and only
        // where that takes the hand further from the shoulder: an arm not folded stays as it was)
        const s2=sd.toLowerCase(),Sh0=S.X[bi["upperarm_"+s2]],l1=len(sub(jp(J0,bi["lowerarm_"+s2]),jp(J0,bi["upperarm_"+s2]))),l2=len(sub(jp(J0,bi["hand_"+s2]),jp(J0,bi["lowerarm_"+s2]))),dmin=Math.sqrt(l1*l1+l2*l2-2*l1*l2*Math.cos(elbowMin));
        const W1=addv(W,sub(midp(S.X[bi.upperarm_l],S.X[bi.upperarm_r]),M(J.sh))),wf=J[sd].flat||len(sub(W1,Sh0))<=len(sub(W,Sh0))?0:Math.max(0,Math.min(1,1-(len(sub(W,Sh0))-dmin)/8)),Wf=W.map((x,q)=>x+(W1[q]-x)*wf);
        armIK(S,sd,Wf,poleOf(sd,Wf),1); }
      // a hand flat on the floor or a bench: the fingers along the figure's hand, turned out a little, the palm down on it
      const fl=J[sd].flat; if(fl&&!onBar[sd]){ const kh=bi["hand_"+sd.toLowerCase()],h=handRest()[sd.toLowerCase()],R=S.R[kh],out=sd==="L"?1:-1,F2=nrm(addv(fl.F,[out*.25,0,0]));
        turn(S,kh,qframe(qrot(R,h.dF),qrot(R,h.nP),F2,fl.N),S.X[kh]); } });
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
      fx.forEach(sd=>{ const s=sd.toLowerCase(),ks=bi["upperarm_"+s],ke=bi["lowerarm_"+s],kw=bi["hand_"+s],Sh=S.X[ks],E=M(J[sd].el),W=M(J[sd].wr);
        const ua=len(sub(jp(J0,ke),jp(J0,ks))),fa=len(sub(jp(J0,kw),jp(J0,ke))),l=ua+fa,dT=reach10(ua,fa),d=len(sub(S.X[kw],Sh)),w=Math.max(0,Math.min(1,(dot(nrm(sub(E,Sh)),nrm(sub(W,E)))-.9)/.08));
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
    // the hand's turn on the forearm goes mostly into the forearm (FOREARM_TWIST), the hand staying where it is
    ["L","R"].forEach(sd=>{ const s=sd.toLowerCase(),ke=bi["lowerarm_"+s],kw=bi["hand_"+s],fa0=nrm(sub(jp(J0,kw),jp(J0,ke))),rel=qmul(qcon(S.R[ke]),S.R[kw]),p=dot([rel[0],rel[1],rel[2]],fa0);
      const tau=2*Math.atan2(p,rel[3]);   // the hand's twist about the forearm, as the bind pose has it
      if(Math.abs(tau)>.05){ const J=jointAngles(S,ke),cur=J?J.twist:0,mx=JOINT_RANGE[data.names[ke]][1],want=Math.max(-mx,Math.min(mx,cur+tau*FOREARM_TWIST/R3))-cur;   // within the forearm's own turn
        const faW=nrm(sub(S.X[kw],S.X[ke])),q=qaa(faW,want); turn(S,ke,q,S.X[ke]); turn(S,kw,qcon(q),S.X[kw]); } });
    // a nearly straight arm (bent under 40°) whose hand is still turned past the wrist's range on it, the forearm at its
    // own limit (overhand on a pull-up bar), turns the rest at the shoulder: the arm swings about its shoulder-to-wrist
    // line, the hand kept where and as it is, so the elbow points a little differently and the wrist is back within its
    // range (5° inside it). Whichever way does it with the upper arm within its own turn; neither, and the arm stays. It
    // fades out as the elbow bends from 25° to 40°, where the elbow's hinge sets the upper arm's turn, so a pull-up
    // leaving the bottom turns its elbows smoothly
    sides.forEach(sd=>{ const s=sd.toLowerCase(),ks=bi["upperarm_"+s],ke=bi["lowerarm_"+s],kw=bi["hand_"+s],Jh=jointAngles(S,kw),Je=jointAngles(S,ke),mx=JOINT_RANGE[data.names[kw]][1]-5;
      if(!Jh||!Je||Je.swing>=40||Math.abs(Jh.twist)<=mx) return;
      const Sh=S.X[ks].slice(),u=nrm(sub(S.X[kw],Sh)),need=(Math.abs(Jh.twist)-mx)*Math.min(1,(40-Je.swing)/15),Xs=S.X.map(x=>x.slice()),Rs=S.R.map(r=>r.slice());
      const restore=()=>{ Xs.forEach((x,i)=>{ S.X[i][0]=x[0]; S.X[i][1]=x[1]; S.X[i][2]=x[2]; }); Rs.forEach((q,i)=>{ for(let j=0;j<4;j++) S.R[i][j]=q[j]; }); };
      const swing=a=>{ const q=qaa(u,a); turn(S,ks,q,Sh); turn(S,kw,qcon(q),S.X[kw]); const h=jointAngles(S,kw),g=jointAngles(S,ks); return {t:Math.abs(h.twist),ok:Math.abs(g.twist)<=JOINT_RANGE[data.names[ks]][1]}; };
      let best=null; for(const sg of [1,-1]){ const r=swing(sg*need); restore(); if(r.ok&&r.t<Math.abs(Jh.twist)-1&&(!best||r.t<best.t)) best={sg,t:r.t}; }
      if(best) swing(best.sg*need); });
    sides.forEach(sd=>close(S,sd,onBar[sd]));
    const mv=(p,q)=>{ const g=p.grp||("i"+p.i); return q&&shift[g]?addv(q,shift[g]):q; };
    if(both!=null){ const p=props[both],ax=nrm(sub(p.b,p.a)); props[both]=Object.assign({},p,{a:sub(p.a,ax.map(x=>x*5/k)),b:addv(p.b,ax.map(x=>x*5/k))}); }
    figProps=props.map(p=>Object.assign({},p,{a:p.a&&M(mv(p,p.a)),b:p.b&&M(mv(p,p.b)),c:p.c&&M(mv(p,p.c)),A:p.A&&p.A.map(q=>M(mv(p,q))),B:p.B&&p.B.map(q=>M(mv(p,q))),h:p.h&&p.h.map(x=>x*k),r:p.r&&p.r*k}));
    // a piece laid on the body (a weighted plank's plate) settles onto the skin under it: the avatar's back is not
    // where the flat figure's outline is
    figProps.forEach(p=>{ if(!p.rest||!p.A) return; const pts=p.A.concat(p.B),xs=pts.map(q=>q[0]),zs=pts.map(q=>q[2]),bot=Math.min(...pts.map(q=>q[1])),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
      let top=-1e9; skinPts(S,trunkVerts()).forEach(w=>{ if(w[0]>x0&&w[0]<x1&&w[2]>z0&&w[2]<z1&&w[1]<bot+30) top=Math.max(top,w[1]); });
      if(top>-1e9){ const dy=top-bot; p.A=p.A.map(q=>[q[0],q[1]+dy,q[2]]); p.B=p.B.map(q=>[q[0],q[1]+dy,q[2]]); } });
    clearHead(S);
    GIRDLE_DOWN=1; GIRDLED=null; figJ=null;
    return S; }
  // the equipment as triangles, one group per shape: a cylinder from a to b of radius r, a sphere about c, a box about c
  // along axes u, v, w with half-sizes h, and a prism between two matching outlines A and B (the flat figure's pads)
  function propMesh(){ const P2=[],N2=[],G=[],tri=(a,b,c,n)=>{ P2.push(...a,...b,...c); N2.push(...n,...n,...n); },face=(a,b,c)=>tri(a,b,c,nrm(cross(sub(b,a),sub(c,a))));
    // the floor: a thin round patch under the movement's box, so the body has something to stand on
    const fl=figVB?[{k:"cyl",a:[figVB.c[0]*figK,-1.2,figVB.c[2]*figK],b:[figVB.c[0]*figK,-.3,figVB.c[2]*figK],r:Math.hypot(figVB.h[0],figVB.h[2])*figK*.92,col:"floor"}]:[];
    fl.concat(figProps).forEach(p=>{ const st=P2.length/3;
      if(p.k==="cyl"){ const ax=nrm(sub(p.b,p.a)),u=nrm(cross(ax,Math.abs(ax[1])<.9?[0,1,0]:[1,0,0])),v=cross(ax,u),n=16,ring=(c,i)=>{ const th=2*Math.PI*i/n,dd=addv(u.map(x=>x*Math.cos(th)*p.r),v.map(x=>x*Math.sin(th)*p.r)); return [addv(c,dd),nrm(dd)]; };
        for(let i=0;i<n;i++){ const [a0,n0]=ring(p.a,i),[a1,n1]=ring(p.a,i+1),[b0]=ring(p.b,i),[b1]=ring(p.b,i+1);
          P2.push(...a0,...b0,...a1,...a1,...b0,...b1); N2.push(...n0,...n0,...n1,...n1,...n0,...n1); tri(p.a,a1,a0,ax.map(x=>-x)); tri(p.b,b0,b1,ax); } }
      else if(p.k==="sph"){ const nu=14,nv=9,pt=(i,j)=>{ const th=2*Math.PI*i/nu,ph=Math.PI*j/nv,n=[Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th)]; return [addv(p.c,n.map(x=>x*p.r)),n]; };
        for(let i=0;i<nu;i++) for(let j=0;j<nv;j++){ const [a,na]=pt(i,j),[b,nb2]=pt(i+1,j),[c,nc]=pt(i+1,j+1),[d2,nd]=pt(i,j+1); P2.push(...a,...b,...c,...a,...c,...d2); N2.push(...na,...nb2,...nc,...na,...nc,...nd); } }
      else if(p.k==="obox"){ const C=(a,b,c)=>[0,1,2].map(q=>p.c[q]+p.u[q]*a*p.h[0]+p.v[q]*b*p.h[1]+p.w[q]*c*p.h[2]);
        [[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]].forEach(([ax,sg])=>{ const f=(i,j)=>{ const v=[0,0,0]; v[ax]=sg; v[(ax+1)%3]=i; v[(ax+2)%3]=j; return C(...v); }; face(f(-1,-1),f(1,-1),f(1,1)); face(f(-1,-1),f(1,1),f(-1,1)); }); }
      else if(p.k==="prism"){ const n=p.A.length; for(let i=1;i<n-1;i++){ face(p.A[0],p.A[i],p.A[i+1]); face(p.B[0],p.B[i+1],p.B[i]); }
        for(let i=0;i<n;i++){ const i2=(i+1)%n; face(p.A[i],p.B[i],p.B[i2]); face(p.A[i],p.B[i2],p.A[i2]); } }
      G.push([p.col,st,P2.length/3-st]); });
    return {P:new Float32Array(P2),N:new Float32Array(N2),G}; }
  const PVS="attribute vec3 p;attribute vec3 n;uniform mat4 PV;uniform mat3 R;uniform vec3 O;varying vec3 vn;void main(){vn=R*n;gl_Position=PV*vec4(R*(p-O),1.0);}";
  const PFS="precision mediump float;varying vec3 vn;uniform vec3 col;void main(){vec3 N=normalize(vn),L=normalize(vec3(-.35,.55,.75));float d=abs(dot(N,L)),t=smoothstep(.0,.12,d)*.5+smoothstep(.5,.62,d)*.5;gl_FragColor=vec4(col*(.8+.2*t),1.0);}";
  function drawProps(v){ if(!figVB) return; if(!pprog){ pprog=gl.createProgram(); gl.attachShader(pprog,sh(gl.VERTEX_SHADER,PVS)); gl.attachShader(pprog,sh(gl.FRAGMENT_SHADER,PFS)); gl.linkProgram(pprog);
      ["PV","R","O","col"].forEach(u=>{ PU[u]=gl.getUniformLocation(pprog,u); }); ["p","n"].forEach(a=>{ PA[a]=gl.getAttribLocation(pprog,a); PB[a]=gl.createBuffer(); }); }
    ["p","n","c0","c1","c2","c3","st"].forEach(a=>gl.disableVertexAttribArray(A[a]));
    const m=propMesh(),cs=getComputedStyle(document.documentElement),fb=rgb(cs.getPropertyValue("--fig-base")||"#e9e9ee"),fo=rgb(cs.getPropertyValue("--fig-outline")||"#c8c8ce"),cols={bar:mix(fo,[.35,.35,.38],.45),plate:rgb(cs.getPropertyValue("--accent")||"#f26a00"),pad:mix(fb,fo,.7),floor:mix(rgb(cs.getPropertyValue("--sheetbg")||"#ffffff"),fo,.28)};
    gl.useProgram(pprog); gl.uniformMatrix4fv(PU.PV,false,new Float32Array(v.PV)); gl.uniformMatrix3fv(PU.R,false,new Float32Array(rot())); gl.uniform3fv(PU.O,new Float32Array(ctrNow()));
    [["p",m.P],["n",m.N]].forEach(([a,arr])=>{ gl.bindBuffer(gl.ARRAY_BUFFER,PB[a]); gl.bufferData(gl.ARRAY_BUFFER,arr,gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(PA[a]); gl.vertexAttribPointer(PA[a],3,gl.FLOAT,false,0,0); });
    m.G.forEach(([c,st,n])=>{ gl.uniform3fv(PU.col,new Float32Array(cols[c]||cols.pad)); gl.drawArrays(gl.TRIANGLES,st,n); });
    ["p","n"].forEach(a=>gl.disableVertexAttribArray(PA[a])); }
  const bound=new WeakSet();
  // the avatar's arm and trunk against its leg (thigh and shin), for the figure to pose its 3D view with this body's own
  // proportions (trunk: the hip joints' middle to the shoulder joints' middle)
  function armRatio(){ if(!J0||!data) return null; const b=data.bi,p=n=>jp(J0,b[n]),d=(a,c)=>len(sub(p(a),p(c))),lg=d("thigh_l","calf_l")+d("calf_l","foot_l");
    return {ua:d("upperarm_l","lowerarm_l")/lg,fa:d("lowerarm_l","hand_l")/lg,torso:len(sub(midp(p("upperarm_l"),p("upperarm_r")),midp(p("thigh_l"),p("thigh_r"))))/lg}; }
  return {supported, show, load, NAMES, armRatio, clear:()=>{ if(pick&&gl) setPick(0); },
    // select: highlights a group quietly (no callback); turnTo: eases the body round to a yaw
    focusFace:on=>{ const z=on?.2:1; if(zmTo!==z){ zmTo=z; if(on){ yawTo=0; } kick(); } },
    select:name=>{ const r=NAMES.indexOf(name); if(gl&&part){ pick=r>0?r:0; C=colors(); upC(); kick(); } }, turnTo:y=>{ yawTo=y; t0=0; vyaw=0; kick(); }, redraw:()=>{ if(gl&&part){ C=colors(); upC(); kick(); } },
    _pickAt:(x,y)=>pickAt(x,y), _poke:h=>poke(h), _react:(clip,flexOn)=>{ react={clip,flex:!!flexOn,start:clock,dur:flexOn?1.6:(data.clips[clip].dur+.25)}; return react; }, _sim:(sec,dtt)=>{ const out=[]; dtt=dtt||1/30; for(let t=0;t<sec;t+=dtt){ clock+=dtt; idleStep(dtt); const S=poseAt(clock); out.push({X:S.X.map(x=>x.slice()),step:idl.step,w:idl.w,feet:idl.feet.map(f=>f.p.slice()),pb:idl.pose?idl.pose.b:0,pose:idl.pose?idl.pose.name:null,free:idl.pose&&idl.pose.si>=0?idl.pose.fi:-1,tg:Object.fromEntries(Object.entries(lastTargets).map(([k,v])=>[k,v.slice()]))}); } return out; }, _idle:()=>idl, _startPose:n=>{ startPose(n); return idl.pose; }, _targets:()=>lastTargets, POSES:Object.keys(POSES), _olface:v=>{ OLFACE=v; kick(); }, _olw:v=>{ OLW=v; }, _shb:v=>{ SHB=v; }, _clb:v=>{ CLB=v; }, _freeze:v=>{ frozen=!!v; if(!v) kick(); }, _cat:v=>{ catMode=!!v; if(gl&&part){ C=colors(); upC(); kick(); } }, _pose:t=>{ pose(t); return {R:S0.R,X:S0.X,P,nR:data.nR}; }, _info:()=>({tri:mdl.tri,bi:data.bi,par:data.par,skel:data.names,J0,wi:mdl.wi,n:mdl.n,clips:Object.keys(data.clips).map(k=>[k,data.clips[k].dur]),react,clock,hit:hitL&&{kind:hitL.kind,side:hitL.side},lookTo:idl&&idl.lookTo,armx:ARMX}),
    _state:()=>({yaw,pitch,pick,H,n:mdl&&mdl.n,anim:!!(t0||raf),nDraw,sex:look.sex}), _names:()=>data&&data.names, _clear:(time,a,b,re)=>{ if(!figSrc||!data) return null; skin(figPose(time)); const rx=new RegExp(re||'^(Head|neck_01)$'),ax=sub(b,a),L=len(ax),u=ax.map(x=>x/L); let mn=1e9; for(let v=0;v<mdl.n;v++){ if(!rx.test(data.names[mdl.wi[4*v]])) continue; const d=[P[3*v]-a[0],P[3*v+1]-a[1],P[3*v+2]-a[2]],t=Math.max(0,Math.min(L,dot(d,u))),e=[d[0]-u[0]*t,d[1]-u[1]*t,d[2]-u[2]*t]; mn=Math.min(mn,len(e)); } return mn; }, _on:c=>cv===c, _armx:()=>ARMX, _elbows:time=>{ if(!figSrc||!data) return null; const S=figPose(time),bi=data.bi; return Object.fromEntries(["l","r"].map(s=>{ const Sh=S.X[bi["upperarm_"+s]],E=S.X[bi["lowerarm_"+s]],W=S.X[bi["hand_"+s]],a2=nrm(sub(E,Sh)),f=nrm(sub(W,E)),bend=Math.acos(Math.max(-1,Math.min(1,dot(a2,f))))/R3,nd=cross(a2,f),h=qrot(S.R[bi["upperarm_"+s]],hingeAxis(s));
    const off=len(nd)<.05?0:Math.acos(Math.max(-1,Math.min(1,dot(nrm(nd),nrm(sub(h,a2.map(x=>x*dot(h,a2))))))))/R3; return [s,{bend:Math.round(bend),off:Math.round(off),E:E.slice(),Sh:Sh.slice(),W:W.slice()}]; })); }, _joints:time=>{ if(!figSrc||!data) return null; const S=figPose(time),o={}; Object.keys(JOINT_RANGE).forEach(n=>{ const j=jointAngles(S,data.bi[n]); if(j) o[n]=[Math.round(j.swing),Math.round(j.twist)]; }); return o; }, _range:()=>JOINT_RANGE, _figView:(c,h)=>{ if(figVB){ figVB=Object.assign({},figVB,{c,h}); kick(); } }, _fig:time=>{ if(!figSrc||!data) return null; const S=figPose(time),bi=data.bi,g=n=>S.X[bi[n]].slice(); return {k:figK,gripErr:Object.assign({},gripErr),all:Object.fromEntries(data.names.map((n,i)=>[n,S.X[i].slice()])),props:figProps,X:{hand_l:g('hand_l'),hand_r:g('hand_r'),foot_l:g('foot_l'),foot_r:g('foot_r'),thigh_l:g('thigh_l'),upperarm_l:g('upperarm_l'),lowerarm_l:g('lowerarm_l')}}; }, _setYaw:v=>{ yaw=v; t0=0; vyaw=0; kick(); }, _span:()=>Q?span(Q):null, _measure:()=>Q?measure(Q,J0,H):null, _face:()=>Q?faceMeasure(Q):null, _fdisp:fc=>{ if(!mdl) return 0; const a=faceShape({}),b=faceShape(fc); let m=0; for(let i=0;i<a.length;i+=3) m=Math.max(m,Math.hypot(b[i]-a[i],b[i+1]-a[i+1],b[i+2]-a[i+2])); return m; }, _width:(y0,y1)=>{ let lo=1e9,hi=-1e9; for(let i=0;i<Q.length;i+=3){ if(Q[i+1]<y0||Q[i+1]>y1) continue; lo=Math.min(lo,Q[i]); hi=Math.max(hi,Q[i]); } return hi-lo; }, _joint:n=>J0?jp(J0,data.bi[n]):null, _lm:()=>{ const y=n=>J0[3*data.bi[n]+1],k=H/(mdl?1:1); return {hips:y("pelvis"),waist:(y("spine_01")+y("spine_02"))/2}; }};
})();

// what the other files use from this one
export { AV3 };
