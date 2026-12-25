import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { boot } from './lib.mjs';
// What a tap sets off, and breaking. On five different bodies, over every movement: no arm or leg goes into the rest of the
// body, nothing goes through the floor, a planted foot or hand stays where it is, nothing jumps, and all
// of it stays in the picture (balance, jumps and forces: physics.mjs); a tap in the middle of anything carries over without a jump; every muscle
// has its movement; the skin answers at the very spot that was tapped, and in Adjust nothing but the spot does.
// node moves.mjs app [k/n]: the movements shared out over n runs, the taps in the last of them
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const src=fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)),'poses.mjs'),'utf8'),measure=(0,eval)('('+src.slice(src.indexOf('const measure=')+14,src.indexOf('const BODIES=')).trim().replace(/;$/,'')+')');
const [part,parts]=(process.argv[3]||'1/1').split('/').map(Number);
const BODIES=[['man','male',{}],['woman','female',{}],['heavy man','male',{fat:30}],['muscular man','male',{muscle:.9}],['heavy woman','female',{build:.8}]];
const runs=await Promise.all(BODIES.map(async([name,sex,adj],bodyNo)=>{ const s=await boot(process.argv[2],{w:400,h:600}),pg=s.pg; await pg.evaluate(measure);
  const r=await pg.evaluate(async([sex,adj,part,parts,bodyNo])=>{ measures.length=0; if(window.bw) bw.length=0; settings.bodyfatPct=0; settings.sex=sex; settings.heightCm=sex==='male'?175.5:162.6; settings.avatarHair={}; settings.bodyAdj=adj; openInfo('Back Squat'); const c=document.createElement('canvas'); c.style.cssText='position:fixed;left:0;top:0;width:200px;height:300px;z-index:99999'; document.body.appendChild(c);
    const show=o=>AV3.show(c,avatarBody(),{},()=>{},()=>{},o||{}); await show(); AV3._freeze(true);
    const bi=AV3._info().bi,D=1/40,len=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]),PARTS=['Head','pelvis','hand_l','hand_r','foot_l','foot_r','lowerarm_l','lowerarm_r','calf_l','calf_r'],floor={},k=settings.heightCm/170; { const f=AV3._sim(D-1e-9,D)[0]; for(const q of ['l','r']) floor[q]=f.X[bi['ball_'+q]][1]; }
    const rest=()=>{ for(let g=0;g<600&&AV3._idle().pose;g++) AV3._sim(.25,1/20); AV3._sim(.3,1/20); };
    // one movement, watched: deepest entry, fastest part, sharpest jolt, furthest slide of a planted foot or hand in a frame, lowest point
    const watch=async(go,act,at)=>{ let F0=AV3._sim(D-1e-9,D)[0].X,V0=null; go(); let p=AV3._idle().pose; const o={pen:[0],fast:[0],jolt:[0],slide:[0],hand:[0],low:[0],end:p.end,top:0,names:[p.name]}; let did=false,k=0;
      for(let i=0;i<1100&&(AV3._idle().pose||k++<14);i++){ if(act&&!did&&p.e>=at){ did=true; await act(p); } const f=AV3._sim(D-1e-9,D)[0],X=f.X,q0=AV3._idle().pose; if(q0&&q0!==p){ p=q0; o.names.push(p.name); } const e=p.name+' '+p.e.toFixed(2),V={};
        for(const b of PARTS){ V[b]=sub(X[bi[b]],F0[bi[b]]).map(x=>x/D/100); const v=len(V[b]); if(v>o.fast[0]) o.fast=[+v.toFixed(1),b,e]; if(V0){ const a=len(sub(V[b],V0[b])); if(a>o.jolt[0]) o.jolt=[+a.toFixed(1),b,e]; } }
        for(const q of ['l','r']){ const a=F0[bi['ball_'+q]],b=X[bi['ball_'+q]]; if(Math.max(a[1],b[1])<floor[q]+.3){ const d=Math.hypot(a[0]-b[0],a[2]-b[2]); if(d>o.slide[0]) o.slide=[+d.toFixed(1),q,e]; } const h=F0[bi['hand_'+q]],j=X[bi['hand_'+q]]; if(Math.max(h[1],j[1])<5.6*k){ const d=Math.hypot(h[0]-j[0],h[2]-j[2]); if(d>o.hand[0]) o.hand=[+d.toFixed(1),q,e]; } }
        F0=X; V0=V; if(i%6===0){ const P=AV3._pose(AV3._info().clock).P,d=PEN(P); for(const q in d) if(d[q][0]>o.pen[0]) o.pen=[d[q][0],q,d[q][2],e]; let y=0,w=0; for(let v=0;v<P.length;v+=3){ if(P[v+1]<y){ y=P[v+1]; w=v/3; } if(P[v+1]>o.top) o.top=P[v+1]; } if(y<o.low[0]) o.low=[+y.toFixed(1),AV3._info().skel[AV3._info().wi[4*w]],e]; const g=AV3._frame(); o.pic=Math.max(o.pic||0,g.x,-g.lo,g.hi); } } o.end=p.e; o.left=!!AV3._idle().pose; return o; };
    const out={acts:{},cut:{},list:AV3.ACTS,ms:0}; const t0=performance.now();
    const L=AV3.ACTS.filter((n,i)=>i%parts===part-1); for(const n of L){ rest(); AV3._setYaw(.6); out.acts[n]=await watch(()=>AV3._startAct(n)); }
    // tapped in the middle: another movement is asked for a third and two thirds of the way in
    const all=AV3.ACTS; for(const [k,n] of L.entries()) if((k+bodyNo)%2===0){ rest(); const m=all[(all.indexOf(n)*5+3+bodyNo)%all.length],at=AV3._idle().pose?0:(k%4<2?.35:.65); let e=0; const o=await watch(()=>{ e=AV3._startAct(n).end*at; },()=>AV3.perform(m===n?'curls':m),e=1.2+at*2.4); out.cut[n+'>'+(m===n?'curls':m)]=o; }
    return out; },[sex,adj,part,parts,bodyNo]);
  const errs=s.errs.slice(); await s.close(); return {name,r,errs}; }));
for(const {name,r,errs} of runs){ const A=Object.entries(r.acts),C=Object.entries(r.cut),bad=(f,k,L=A)=>L.filter(([n,o])=>f(o,n)).map(([n,o])=>[n,o[k]]),deep=n=>/headspin|footwork/.test(n)?5.6:3.4;
  let b=bad((o,n)=>o.pen[0]>deep(n),'pen'); ok(name+': no arm or leg goes into the body in any movement', !b.length, b);
  b=bad(o=>o.low[0]<-3,'low'); ok(name+': nothing goes through the floor', !b.length, b);
  b=bad(o=>o.slide[0]>2.8,'slide').concat(bad(o=>o.hand[0]>1,'hand')); ok(name+': a planted foot or hand stays where it is', !b.length, b);
  b=bad(o=>o.fast[0]>11.6,'fast').concat(bad(o=>o.jolt[0]>5.2,'jolt')); ok(name+': nothing jumps', !b.length, b);
  b=bad(o=>o.pic>1,'pic'); ok(name+': the whole movement stays in the picture', !b.length, b);
  b=bad(o=>o.left||o.names.length<2,'names',C); ok(name+': another movement asked for in the middle of one comes next, and ends', !b.length, b);
  b=bad(o=>o.fast[0]>12.5,'fast',C).concat(bad(o=>o.jolt[0]>8,'jolt',C)).concat(bad(o=>o.low[0]<-4,'low',C)); ok(name+': and it carries over without a jump', !b.length, b);
  ok(name+': no page errors', !errs.length, errs); }
if(part===parts){
  const open=async(tab,o)=>{ const s=await boot(process.argv[2],{w:390,h:844}),pg=s.pg; await pg.evaluate(async tab=>{ settings.sex='male'; settings.bodyAdj={fat:16}; openBodyView(null,tab); },tab); await pg.waitForFunction(()=>{ try{ return AV3._on($('bvCanvas'))&&!!AV3._idle(); }catch(e){ return false; } },null,{timeout:60000}); await pg.waitForTimeout(800); await pg.evaluate(()=>{ AV3._freeze(true); for(let g=0;g<400&&AV3._idle().pose;g++) AV3._sim(.25,1/20); }); return s; };
  // where each muscle is in the picture, from the front, the back and the side: a spot well inside its patch
  const find=pg=>pg.evaluate(()=>{ const c=$('bvCanvas'),w=c.clientWidth,h=c.clientHeight,o={}; for(const y of [0,.8,Math.PI/2,Math.PI]){ AV3._setYaw(y); AV3._pose(AV3._info().clock); const G={}; for(let b=4;b<h;b+=5) for(let a=4;a<w;a+=5) G[a+','+b]=AV3._pickAt(a,b); for(const [k,g] of Object.entries(G)){ if(!(g>0)||g===99) continue; const [a,b]=k.split(',').map(Number),n=AV3.NAMES[g]; let r=0; while(r<6&&[[1,0],[-1,0],[0,1],[0,-1]].every(([i,j])=>G[(a+5*(r+1)*i)+','+(b+5*(r+1)*j)]===g)) r++; if(!o[n]||r>o[n].r) o[n]={r,x:a,y:b,yaw:y}; } } return o; });
  const [M,A]=await Promise.all([open('mus'),open('adj')]);
  const [spots,here]=await Promise.all([find(M.pg),find(A.pg)]);
  const got=await M.pg.evaluate(spots=>{ const o={}; for(const [n,q] of Object.entries(spots)){ for(let g=0;g<400&&AV3._idle().pose;g++) AV3._sim(.25,1/20); AV3._setYaw(q.yaw); AV3._pose(AV3._info().clock); const m=AV3._poke(AV3._pickAt(q.x,q.y)); AV3._sim(.05,.025); const p=AV3._idle().pose; o[n]=[m,p&&p.name]; } return o; },spots);
  ok('every muscle on the map has a movement of its own that starts at the tap', Object.keys(got).length>=17&&Object.values(got).every(([m,p])=>m&&m===p)&&new Set(Object.values(got).map(x=>x[0])).size>=15, got);
  ok('buttocks: the leg is driven back; thighs: a squat jump; calves: hops; chest: push-ups', got.Glutes&&got.Glutes[0]==='kickback'&&got.Quads[0]==='squatJump'&&got.Calves[0]==='calfHops'&&got.Chest[0]==='pushups', got);
  // Adjust: the ring is drawn round the very pixel that was tapped, the skin moves there first, the feet and the rest stay
  const loc=[]; for(const n of ['Chest','Core','Quads','Biceps','Lats','Calves','Glutes']){ const q=here[n]; if(!q) continue; const r=await A.pg.evaluate(q=>{ for(let i=0;i<40;i++) AV3._sim(.1,.05); AV3._setYaw(q.yaw); AV3._pose(AV3._info().clock); const P0=AV3._pose(AV3._info().clock).P.slice(),m=AV3._poke(AV3._pickAt(q.x,q.y)); AV3._sim(.045-1e-9,.015); const P=AV3._pose(AV3._info().clock).P; AV3.redraw(); const h=AV3._info().hit; let feet=0; for(let i=0;i<P.length;i+=3) if(P0[i+1]<4) feet=Math.max(feet,Math.hypot(P[i]-P0[i],P[i+1]-P0[i+1],P[i+2]-P0[i+2])); const b=$('bvCanvas').getBoundingClientRect(); return {m,pose:!!AV3._idle().pose,near:h&&h.near,n:AV3._info().n,feet,x:b.x+q.x,y:b.y+q.y}; },q); await A.pg.waitForTimeout(250);
    const png=(await A.pg.screenshot({clip:{x:r.x-40,y:r.y-40,width:80,height:80}})).toString('base64');
    const c=await A.pg.evaluate(async png=>{ const i=new Image(); i.src='data:image/png;base64,'+png; await i.decode(); const c=document.createElement('canvas'); c.width=i.width; c.height=i.height; const x=c.getContext('2d'); x.drawImage(i,0,0); const d=x.getImageData(0,0,c.width,c.height).data; let n=0,a=0,b=0; for(let k=0;k<d.length;k+=4) if(d[k]-d[k+2]>70){ n++; a+=(k/4)%c.width; b+=Math.floor(k/4/c.width); } const f=80/c.width; return n?[n*f*f,a/n*f-40,b/n*f-40]:null; },png); loc.push([n,r,c]); }
  ok('Adjust: a glow and a ring at the tapped spot itself, within 4 points', loc.length>=6&&loc.every(([n,r,c])=>c&&c[0]>8&&Math.hypot(c[1],c[2])<4), loc.map(([n,r,c])=>[n,c]));
  ok('Adjust: only the skin round it is pressed in, and no movement starts', loc.every(([n,r])=>r.near>0&&r.near<r.n*.12&&!r.m&&!r.pose), loc.map(([n,r])=>[n,r.near,r.m,r.pose]));
  const two=await A.pg.evaluate(q=>{ const at=(x,y)=>{ for(let i=0;i<40;i++) AV3._sim(.1,.05); AV3._setYaw(q.yaw); AV3._pose(AV3._info().clock); AV3._poke(AV3._pickAt(x,y)); return AV3._info().hit.q; },a=at(q.x-6,q.y),b=at(q.x+6,q.y),c=at(q.x-6,q.y); return [Math.hypot(...a.map((v,i)=>v-b[i])),Math.hypot(...a.map((v,i)=>v-c[i]))]; },here.Quads);
  ok('two taps a finger apart on one muscle answer at two spots, the same tap at the same spot', two[0]>2&&two[1]<1.2, two);
  // enlarged, only the spot answers; with less motion asked for, nothing moves
  const z=await M.pg.evaluate(q=>{ for(let g=0;g<400&&AV3._idle().pose;g++) AV3._sim(.25,1/20); AV3.zoom(2); return new Promise(r=>setTimeout(()=>{ AV3._freeze(true); AV3._pose(AV3._info().clock); let g=-1,c=$('bvCanvas'); for(let y=.3;y<.7&&g<=0;y+=.05) g=AV3._pickAt(c.clientWidth/2+10,c.clientHeight*y); const m=AV3._poke(g); r({g,m,hit:!!AV3._info().hit,z:AV3._state().zoom.z}); },900)); });
  ok('enlarged: the spot answers, no movement starts', z.g>0&&z.m===null&&z.hit&&z.z>1.5, z);
  await M.pg.emulateMedia({reducedMotion:'reduce'}); const rd=await M.pg.evaluate(()=>{ AV3.zoom(1); AV3._pose(AV3._info().clock); return [AV3._poke(5),AV3.perform('Chest')]; }); ok('with reduced motion a tap moves nothing', rd[0]===null&&rd[1]===false, rd);
  // reshaped in the middle of a movement
  const rs=await M.pg.evaluate(async()=>{ const c=document.createElement('canvas'); c.style.cssText='position:fixed;left:0;top:0;width:200px;height:300px'; document.body.appendChild(c); const show=()=>AV3.show(c,avatarBody(),{},()=>{},()=>{},{}); await show(); AV3._freeze(true); AV3._startAct('pushups'); AV3._sim(2,1/30); const a=AV3._idle().pose&&AV3._idle().pose.name; settings.bodyAdj={fat:26}; let err=''; try{ await show(); AV3._sim(9,1/30); }catch(e){ err=String(e); } return {a,err,left:!!(AV3._idle().pose&&AV3._idle().pose.name==='pushups')}; });
  ok('the body can be reshaped in the middle of a movement', rs.a==='pushups'&&!rs.err&&!rs.left, rs);
  ok('no page errors while tapping', !M.errs.length&&!A.errs.length, [M.errs,A.errs]); await Promise.all([M.close(),A.close()]); }
