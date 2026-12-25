import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2]); const pg=s.pg;
await pg.evaluate(()=>{ showTab('me'); }); await pg.waitForFunction(()=>document.querySelector('#meBody .avfig.ready'),null,{timeout:20000});
const r=await pg.evaluate(()=>{ AV3._freeze(1); const I=AV3._info(),b=n=>I.bi[n],sub=(a,c)=>[a[0]-c[0],a[1]-c[1],a[2]-c[2]],dot=(a,c)=>a[0]*c[0]+a[1]*c[1]+a[2]*c[2],len=a=>Math.hypot(...a);
  const ang=(a,c)=>Math.acos(Math.max(-1,Math.min(1,dot(a,c)/len(a)/len(c))))*180/Math.PI;
  // Winter's segment masses (share of body mass) at their centres along each segment
  const seg=[["pelvis","neck_01",.497,.5],["upperarm_l","lowerarm_l",.028,.436],["upperarm_r","lowerarm_r",.028,.436],["lowerarm_l","hand_l",.016,.43],["lowerarm_r","hand_r",.016,.43],
    ["thigh_l","calf_l",.1,.433],["thigh_r","calf_r",.1,.433],["calf_l","foot_l",.0465,.433],["calf_r","foot_r",.0465,.433]];
  const com=X=>{ let m=0,c=[0,0,0]; const addp=(p,w)=>{ m+=w; for(let i=0;i<3;i++) c[i]+=p[i]*w; };
    seg.forEach(([a,e,w,f])=>{ const A=X[b(a)],E=X[b(e)]; addp([A[0]+(E[0]-A[0])*f,A[1]+(E[1]-A[1])*f,A[2]+(E[2]-A[2])*f],w); });
    addp(X[b("Head")],.081); ["l","r"].forEach(sd=>{ addp(X[b("hand_"+sd)],.006); addp(X[b("foot_"+sd)],.0145); }); return c.map(x=>x/m); };
  const res={slide:0,ankleY:0,kneeBack:0,kneeFlex:0,elbowBack:0,elbowFlex:[180,0],comOut:0,steps:0,frames:0,stepComOut:0,comAxis:null};
  // a body that turns for a pose: a leg's forward lies between where the pelvis and where its foot points; the feet's area on
  // the floor is the outline round both soles (5 cm behind the ankle to 18 in front, 4.5 to each side)
  const R3=Math.PI/180,HH=AV3._state().H,fwd=(fr,i)=>{ const a=((fr.psi||0)+(fr.fyaw?fr.fyaw[i]-(i===0?7:-7):0))/2*R3; return [Math.sin(a),0,Math.cos(a)]; };
  const sole=(fr,i,A)=>{ const a=(fr.fyaw?fr.fyaw[i]:0)*R3,z=[Math.sin(a),Math.cos(a)],x=[Math.cos(a),-Math.sin(a)]; return [[-4.5,-5],[4.5,-5],[4.5,18],[-4.5,18]].map(([u,v])=>[A[0]+x[0]*u+z[0]*v,A[2]+x[1]*u+z[1]*v]); };
  const outside=(pts,p)=>{ pts=pts.slice().sort((q,w)=>q[0]-w[0]||q[1]-w[1]); const cr=(o,q,w)=>(q[0]-o[0])*(w[1]-o[1])-(q[1]-o[1])*(w[0]-o[0]),h=L=>{ const o=[]; for(const q of L){ while(o.length>1&&cr(o[o.length-2],o[o.length-1],q)<=0) o.pop(); o.push(q); } o.pop(); return o; },H=h(pts).concat(h(pts.slice().reverse())); let m=-1e9; H.forEach((q,i)=>{ const w=H[(i+1)%H.length]; m=Math.max(m,-cr(q,w,p)/Math.hypot(w[0]-q[0],w[1]-q[1])); }); return m; };
  // (the shadowboxing rounds have a test of their own, mma: there a foot turns on its ball, and a knee is drawn up to strike)
  const POSES=new Set(AV3.POSES),check=(fr,prev,base)=>{ if(fr.pose&&!POSES.has(fr.pose)){ res.round=(res.round||0)+1; return; } if(prev&&prev.pose&&!POSES.has(prev.pose)) prev=null; const X=fr.X; res.frames++;
    ["l","r"].forEach((sd,i)=>{ const H=X[b("thigh_"+sd)],K=X[b("calf_"+sd)],A=X[b("foot_"+sd)];
      if(fr.step!==i&&prev&&prev.step!==i) res.slide=Math.max(res.slide,len(sub(A,prev.X[b("foot_"+sd)])));
      const up=(fr.heel?fr.heel[i]:0)*HH/170; if(fr.step!==i&&Math.abs(A[1]-base-up)>res.ankleY){ res.ankleY=Math.abs(A[1]-base-up); res.ayAt=[res.frames,fr.pose,fr.pb,i,fr.step,fr.free,fr.react?1:0]; }
      // the knee must sit in front of the hip–ankle line (a knee never bends backwards)
      const u=sub(A,H),l=len(u),kp=sub(K,H),t=dot(kp,u)/l/l,perp=[kp[0]-u[0]*t,kp[1]-u[1]*t,kp[2]-u[2]*t]; res.kneeBack=Math.min(res.kneeBack,dot(perp,fwd(fr,i)));
      if(!fr.pose&&fr.step!==i){ const kf=ang(sub(K,H),sub(A,K)); if(kf>res.kneeFlex){ res.kneeFlex=kf; res.kfAt=[res.frames,i,fr.react?1:0,fr.step]; } } else res.poseKnee=Math.max(res.poseKnee||0,ang(sub(K,H),sub(A,K)));
      const S_=X[b("upperarm_"+sd)],E=X[b("lowerarm_"+sd)],W=X[b("hand_"+sd)],ua=sub(W,S_),ue=sub(E,S_),te=dot(ue,ua)/dot(ua,ua),pe=[ue[0]-ua[0]*te,ue[1]-ua[1]*te,ue[2]-ua[2]*te];
      const fl=ang(sub(E,S_),sub(W,E)); if(!fr.react&&!fr.pose){ if(pe[2]>res.elbowBack){ res.elbowBack=pe[2]; res.ebAt=[res.frames,fr.pose,fr.pb,sd]; } res.elbowFlex=[Math.min(res.elbowFlex[0],fl),Math.max(res.elbowFlex[1],fl)]; } else if(fr.pose) res.poseElbow=Math.max(res.poseElbow||0,fl); });
    const c=com(X),fL=X[b("foot_l")],fR=X[b("foot_r")];
    let out;
    const c2=[c[0],c[2]]; if(fr.step>=0){ const o=1-fr.step; out=outside(sole(fr,o,o===0?fL:fR),c2); if(out>res.stepComOut){ res.stepComOut=out; res.comAxis=[fr.pose,fr.step,+out.toFixed(1)]; } }
    else{ out=outside(sole(fr,0,fL).concat(sole(fr,1,fR)),c2); res.comOut=Math.max(res.comOut,out); } };
  const base=I.J0[3*b("foot_l")+1];
  let prev=null; const idle=AV3._sim(40); idle.forEach(f=>{ check(f,prev,base); prev=f; }); res.steps=AV3._idle().steps;
  // taps, the spot alone answering
  const spot=g=>{ const c=document.querySelector('#meBody canvas'),w=c.clientWidth,h=c.clientHeight,o=[]; AV3._setYaw(0); AV3._pose(AV3._info().clock); for(let y=h*.05;y<h*.95;y+=4) for(let x=w*.2;x<w*.8;x+=4) if(AV3._pickAt(x,y)===g) o.push([x,y]); if(!o.length) return false; const [x,y]=o[o.length>>1]; AV3._pickAt(x,y); AV3._local(); return true; };
  for(let g=0;g<200&&AV3._idle().pose;g++) AV3._sim(.25).forEach(f=>{ f.react=f.pose; check(f,prev,base); prev=f; });   // (a pose under way can have turned an arm out of view: it ends first)
  res.taps={}; for(const g of ["Chest","Core","Biceps","Quads",99]){ res.taps[g]=spot(g===99?99:AV3.NAMES.indexOf(g)); AV3._sim(2).forEach(f=>{ f.react=1; check(f,prev,base); prev=f; }); }
  // every bodybuilding pose, start to finish
  res.poses={}; for(const n of AV3.POSES){ for(let g=0;g<40&&AV3._idle().pose;g++) AV3._sim(.25).forEach(f=>{ f.react=f.pose; check(f,prev,base); prev=f; }); AV3._startPose(n); const fr=AV3._sim(7); let err=0,held=0;
    fr.forEach(f=>{ f.react=f.pose; check(f,prev,base); prev=f; if(f.pb>=.999){ held++; ["l","r"].forEach((sd,i)=>{ const W=f.X[b("hand_"+sd)],T=f.tg[["L","R"][i]]; if(T) err=Math.max(err,len(sub(W,T))); }); } });
    res.poses[n]={held,err:+err.toFixed(2)}; }
  const sp=AV3._span(); res.height=+(sp[1]-sp[0]).toFixed(1);
  return res; });
console.log(JSON.stringify(r));
ok('the body is as tall as the person (180 cm standard)', Math.abs(r.height-180)<.3, r.height);
ok('feet that stand do not slide (under 0.05 cm a frame)', r.slide<.05, r.slide);
ok('standing ankles stay at their height, soles on the floor (within 0.2 cm)', r.ankleY<.2, [r.ankleY,r.ayAt]);
ok('the weight shifts and the free foot steps now and then', r.steps>=1, r.steps);
ok('knees never bend backwards; at ease they bend under 35°', r.kneeBack>-.3 && r.kneeFlex<35, [r.kneeBack,r.kneeFlex,r.kfAt]);
ok('hanging arms: the elbows bend only forward (the elbow behind the shoulder–wrist line), under 150°', r.elbowBack<.3 && r.elbowFlex[1]<150, [r.elbowBack,r.elbowFlex,r.ebAt]);
ok('chest, belly, arm, thigh and head are all found and tapped', Object.values(r.taps).every(Boolean), r.taps);
ok('with both feet down the centre of mass stays over them in every frame, idle and reactions', r.comOut<=0, r.comOut);
// (just before a stepping foot lands the body is already on its way to it, as in walking: the point where the floor pushes
// back is still under the foot that stands, which physics.mjs checks. The poses come in an order that differs by machine)
ok('during a step it is over the foot that stands, or at most 3 cm ahead of it', r.stepComOut<=3, [r.stepComOut,r.comAxis]);
ok('posing: knees under 60°, elbows under 150°', r.poseKnee<60 && r.poseElbow<150, [r.poseKnee,r.poseElbow]);
ok('every pose is reached and held, the hands on their marks within 1.5 cm', Object.values(r.poses).every(p=>p.held>40&&p.err<1.5), r.poses);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
