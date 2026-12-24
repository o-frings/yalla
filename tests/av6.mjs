import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'}); const pg=s.pg;
await pg.evaluate(()=>{ showTab('me'); });
await pg.waitForFunction(()=>document.querySelector('#meBody .avfig.ready'),null,{timeout:20000}).catch(()=>{});
const r=await pg.evaluate(async()=>{ const c=$("meBody").querySelector('canvas'),out={};
  const at=async(sex,adj)=>{ settings.sex=sex; settings.bodyAdj=adj; const b=avatarBody(); await AV3.show(c,b,{},()=>{}); const m=AV3._measure(); return {b,m:{...m,acro:2*m.shx+(sex==='female'?3:3.4),delt:2*(m.shx+m.dth)-2.6}}; };
  for(const sex of ['male','female']){ const {b,m}=await at(sex,{}); out['fit_'+sex]=['acro','delt','forearm','arm','chest','waist','hips','neck'].map(k=>[k,b.cm[k],+m[k].toFixed(1)]); }
  const base=(await at('male',{})).m, dir={};
  const MAP={shoulders:'delt',chest:'chest',waist:'waist',hips:'hips',arms:'arm',forearms:'forearm',thighs:'thigh',calves:'calf',neck:'neck',armlen:'armL'};
  for(const [k,site] of Object.entries(MAP)){ const up=(await at('male',{[k]:1})).m[site],dn=(await at('male',{[k]:-1})).m[site]; dir[k]=[+dn.toFixed(1),+base[site].toFixed(1),+up.toFixed(1)]; }
  { const up=(await at('male',{legs:1})).m,dn=(await at('male',{legs:-1})).m; dir.legs=[+dn.knee.toFixed(1),+base.knee.toFixed(1),+up.knee.toFixed(1)]; }
  out.dir=dir;
  // face: head height and nose tip forward
  const head=async adj=>{ await at('male',adj); const P=AV3._pose(0).P; const I=AV3._info(),hj=I.J0[3*I.bi.Head+1]; let top=-1e9,nz=-1e9; for(let v=0;v<P.length/3;v++){ const y=P[3*v+1]; if(y>top) top=y; } return {top:top-hj}; };
  out.size=[(await head({f_size:-1})).top,(await head({})).top,(await head({f_size:1})).top].map(x=>+x.toFixed(1));
  { const fm=async adj=>{ await at('male',adj); return AV3._face(); }, st=await fm({}), T=avatarBody().cm.face; const rng=async(k,f)=>[f(await fm({[k]:-1})),f(await fm({[k]:1}))];
    const sz=await rng('f_size',x=>x.circ),ch=await rng('f_chin',x=>x.msl),ey=await rng('f_eyes',x=>x.ipd),jw=await rng('f_jaw',x=>x.gon/x.biz),pj=await rng('f_proj',x=>x.proj),mh=await rng('f_mouth',x=>x.lm);
    // the shape-only settings each move the face (their largest move at full setting, cm), and none at rest
    const sh=Object.fromEntries(['nosew','lips','mouthw','cheeks','forehead','crown'].map(k=>[k,+AV3._fdisp({[k]:1}).toFixed(2)])),sh0=AV3._fdisp({});
    settings.bodyAdj={}; const T0=avatarBody().cm.face;
    out.face={fit:[+st.circ.toFixed(1),+st.msl.toFixed(2),+st.ipd.toFixed(2),+(st.gon/st.biz).toFixed(3),+st.proj.toFixed(2),+st.lm.toFixed(2)],T:T0,sz,ch,ey,jw,pj,mh,sh,sh0,
      ok:Math.abs(st.circ-T0.circ)<.5&&Math.abs(st.msl-T0.msl)<.15&&Math.abs(st.ipd-T0.ipd)<.1&&Math.abs(st.gon/st.biz-T0.jaw)<.02&&Math.abs(st.proj-T0.proj)<.15&&Math.abs(st.lm-T0.lm)<.15&&mh[0]<st.lm-.3&&mh[1]>st.lm+.3&&Object.values(sh).every(v=>v>=.4)&&sh0===0&&sz[0]<st.circ-1&&sz[1]>st.circ+1&&ch[0]<st.msl-.5&&ch[1]>st.msl+.5&&ey[0]<st.ipd-.3&&ey[1]>st.ipd+.3&&jw[0]<st.gon/st.biz-.03&&jw[1]>st.gon/st.biz+.03&&pj[0]<st.proj-.4&&pj[1]>st.proj+.05}; }
  // hairstyles: each merges onto both bodies; the faded undercut fades (its density from 0 at the hairline to 1 on top)
  out.hair={};
  for(const sex of ['male','female']) for(const st of ['buzz','short','undercut','long','buns']){ settings.sex=sex; settings.bodyAdj={}; settings.avatarHair={style:st,beard:st==='short'}; await AV3.show(c,avatarBody(),{},()=>{}); out.hair[sex+':'+st]=AV3._state().n; }
  settings.avatarHair={}; await AV3.show(c,avatarBody(),{},()=>{}); out.hair.none=AV3._state().n;
  // flexing: holding the double-biceps pose swells the upper arm
  { const I=AV3._info(),bi=I.bi,armR=()=>{ const st=AV3._pose(AV3._info().clock),X=st.X,P=st.P,a=X[bi.upperarm_l],e=X[bi.lowerarm_l],d=[e[0]-a[0],e[1]-a[1],e[2]-a[2]],L=Math.hypot(...d);let s=0,k=0;
      for(let v=0;v<I.n;v++){ if(I.wi[4*v]!==bi.upperarm_l) continue; const q=[P[3*v]-a[0],P[3*v+1]-a[1],P[3*v+2]-a[2]],u=(q[0]*d[0]+q[1]*d[1]+q[2]*d[2])/(L*L); if(Math.abs(u-.55)>.15) continue; s+=Math.hypot(q[0]-d[0]*u,q[1]-d[1]*u,q[2]-d[2]*u); k++; } return s/k; };
    const r0=armR(); AV3._startPose("frontDoubleBiceps"); AV3._sim(3.2,1/30); const r1=armR(); AV3._sim(6,1/30); out.flex=[+r0.toFixed(2),+r1.toFixed(2),+armR().toFixed(2)]; }
  // sizing one muscle: it grows its own measure and leaves the others; a taped group's slider rests
  { const mm=async adj=>{ settings.sex='male'; settings.bodyAdj=adj; settings.avatarHair={}; await AV3.show(c,avatarBody(),{},()=>{}); const x=AV3._measure(); return {arm:x.arm,chest:x.chest,calf:x.calf,hips:x.hips,waist:x.waist}; };
    const st=await mm({}),bi=await mm({m_Biceps:1}),ch=await mm({m_Chest:1}),ca=await mm({m_Calves:-1}),gl=await mm({m_Glutes:1}),co=await mm({m_Core:-1});
    out.msz={arm:[st.arm,bi.arm],chest:[st.chest,ch.chest],calf:[st.calf,ca.calf],hips:[st.hips,gl.hips],waist:[st.waist,co.waist],others:[Math.abs(bi.chest-st.chest),Math.abs(ch.arm-st.arm),Math.abs(ca.arm-st.arm),Math.abs(gl.chest-st.chest)].map(x=>+x.toFixed(2))};
    measures.push({d:Date.now(),site:"arm",v:34}); const tp=await mm({m_Biceps:1}); out.msz.lock=Math.abs(tp.arm-34)<.6; }
  // arms clear at the heaviest build: each hand outside the hips' half-width
  const {m:mh}=await at('male',{build:1}); out.armx=AV3._info().armx;
  // a taped part: its slider rests, and a taped waist stays whatever the body fat says
  measures.push({d:Date.now(),site:"waist",v:88},{d:Date.now(),site:"knee",v:55}); settings.bodyAdj={fat:28}; const tw=avatarBody().cm.waist; settings.bodyAdj={}; openBodyView(null,"adj"); await new Promise(r=>setTimeout(r,600));
  document.querySelector('#bvParts [data-p="frame"]').click(); document.querySelector('[data-split="x_legs"]').click(); out.taped={waist:tw, shin:$("bva_b_shin").disabled, thigh:$("bva_b_thigh").disabled};
  $("bvFaceBtn").click(); out.taped.face=document.querySelectorAll('#bvAdj input[data-k^="f_"]').length; out.taped.faceN=BODY_FACE.length;
  closeBodyView(); return out; });
for(const sex of ['male','female']){ const bad=r['fit_'+sex].filter(([k,t,m])=>Math.abs(t-m)>Math.max(1,t*.025)); ok(sex+': with no tape the body fits the standard fit adult of its height (shoulder breadths, forearm, arm, chest, waist, hips, neck within 2.5%)', !bad.length, bad.length?bad:undefined); }
{ const bad=Object.entries(r.dir).filter(([k,[d,b,u]])=>!(d<b-.3&&u>b+.3)); ok('each proportion slider moves its own part the right way (smaller at −1, bigger at +1)', !bad.length, bad.length?bad:r.dir); }
ok("Head size changes the head (its height above the head joint: smaller, standard, bigger)", r.size[0]<r.size[1]-.3&&r.size[2]>r.size[1]+.3, r.size);
ok('at the heaviest build the arms open out to clear the body', r.armx>.2, r.armx);
{ const f=r.face; ok('the face fits the median (head circumference, nose root to chin, eye spacing, jaw over face width, the chin on the lip line, the mouth\'s height) and each face setting moves its own measure or the face', f&&f.ok, f); }
{ const h=r.hair,base=h.none,bad=Object.entries(h).filter(([k,v])=>k!=='none'&&!(v>base)); ok('every hairstyle (buzz, short with a beard, faded undercut, long, buns) merges onto both bodies', !bad.length, bad.length?bad:undefined); }
ok('holding a flex pose swells the upper arm (about the 9% a biceps gains flexed) and it relaxes after', r.flex[1]>r.flex[0]*1.05&&r.flex[1]<r.flex[0]*1.15&&r.flex[2]<r.flex[1], r.flex);
{ const m=r.msz,up=(p)=>p[1]>p[0]+1,dn=(p)=>p[1]<p[0]-1; ok('each muscle can be sized on its own: biceps, chest and glutes grow their girths, calves and core shrink theirs, the others stay; a taped girth holds', up(m.arm)&&up(m.chest)&&up(m.hips)&&dn(m.calf)&&dn(m.waist)&&m.others.every(x=>x<.3)&&m.lock, m); }
ok('a part set by tape rests its slider (knee height taped: the shins; the thighs are free), a taped waist holds at any body fat; the face has all its sliders ('+r.taped.faceN+')', r.taped.waist===88&&r.taped.shin&&!r.taped.thigh&&r.taped.face===r.taped.faceN&&r.taped.faceN>=16, r.taped);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
