// Zooming the 3D body and the exercise figures: two fingers, the button, one finger once enlarged, and that taps still find
// the muscle under them.
import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'}),pg=s.pg;
// fingers on glass, as pointer events: each finger a list of points it passes, all moving together
await pg.evaluate(()=>{ window.touch=async(el,fingers)=>{ const ev=(k,i,p)=>el.dispatchEvent(new PointerEvent(k,{bubbles:true,cancelable:true,pointerId:50+i,isPrimary:i===0,pointerType:'touch',clientX:p[0],clientY:p[1]})),n=fingers[0].length;
    fingers.forEach((f,i)=>ev('pointerdown',i,f[0])); for(let k=1;k<n;k++){ fingers.forEach((f,i)=>ev('pointermove',i,f[k])); await new Promise(r=>requestAnimationFrame(r)); } fingers.forEach((f,i)=>ev('pointerup',i,f[n-1])); await new Promise(r=>setTimeout(r,60)); };
  window.path=(a,b)=>[...Array(9)].map((_,k)=>[a[0]+(b[0]-a[0])*k/8,a[1]+(b[1]-a[1])*k/8]);
  // where a point of the body as drawn is on the canvas: the chest's middle found by its muscle
  window.spot=(cv,name)=>{ const w=cv.clientWidth,h=cv.clientHeight,xs=[],ys=[]; for(let y=2;y<h;y+=5) for(let x=2;x<w;x+=5) if(AV3.NAMES[AV3._pickAt(x,y)]===name){ xs.push(x); ys.push(y); } const m=a=>a.reduce((p,q)=>p+q,0)/a.length; return {n:xs.length,x:m(xs),y:m(ys)}; }; });
await pg.evaluate(()=>{ showTab('me'); openBodyView(null,'mus'); }); await pg.waitForFunction(()=>AV3._state().n&&document.getElementById('bvCanvas').width>300,null,{timeout:20000}); await pg.waitForTimeout(1500);
await pg.evaluate(()=>{ AV3._freeze(1); AV3._setYaw(0); }); await pg.waitForTimeout(150);
const a=await pg.evaluate(async()=>{ const cv=$('bvCanvas'),r=cv.getBoundingClientRect(),c0=spot(cv,'Chest'),y0=AV3._state().yaw,b0=$('bvZoom').textContent,X=r.left+c0.x,Y=r.top+c0.y;
  await touch(cv,[path([X-40,Y],[X-100,Y]),path([X+40,Y],[X+100,Y])]); const st=AV3._state(),c1=spot(cv,'Chest'); return {c0,c1,b0,b:$('bvZoom').textContent,zoom:st.zoom,turn:st.yaw-y0,sel:bvSel,ta:cv.style.touchAction}; });
ok('two fingers spread on the chest enlarge the body about that point', a.b0==='1×'&&a.b==='2.5×'&&Math.abs(a.zoom.z-2.5)<.02&&Math.hypot(a.c1.x-a.c0.x,a.c1.y-a.c0.y)<12&&a.c1.n>a.c0.n*4.5, a);
ok('a pinch neither turns the body nor picks a muscle, and the page stays put while enlarged', a.turn===0&&a.sel==null&&a.ta==='none', a);
await pg.screenshot({path:'zoom-body.png'});
const b=await pg.evaluate(async()=>{ const cv=$('bvCanvas'),r=cv.getBoundingClientRect(),X=r.left+r.width/2,Y=r.top+r.height/2,z0=AV3._state();
  await touch(cv,[path([X,Y],[X,Y+60])]); const z1=AV3._state(); await touch(cv,[path([X-50,Y],[X-20,Y+40]),path([X+50,Y],[X+80,Y+40])]); const z2=AV3._state(); await touch(cv,[path([X,Y],[X,Y+900])]); const z3=AV3._state();
  const c=spot(cv,'Chest'),n=c.n; await touch(cv,[[[r.left+(c.x||0)+30,r.top+(c.y||0)]]]); return {h:r.height,w:r.width,z0,z1,z2,z3,n,sel:bvSel}; });
const cl=(v,m)=>Math.max(-m,Math.min(m,v)),m=1.5;
ok('once enlarged, one finger up or down moves the picture without tilting it', Math.abs(b.z1.zoom.y-cl(b.z0.zoom.y-120/b.h,m))<.02&&b.z1.pitch===b.z0.pitch&&b.z1.zoom.z===b.z0.zoom.z, b);
ok('two fingers moving together carry the picture along', Math.abs(b.z2.zoom.x-cl(b.z1.zoom.x+60/b.w,m))<.03&&Math.abs(b.z2.zoom.y-cl(b.z1.zoom.y-80/b.h,m))<.03&&Math.abs(b.z2.zoom.z-b.z1.zoom.z)<.01, b);
ok('the picture cannot be pushed out of the card', Math.abs(b.z3.zoom.y)<=1.5+1e-6&&b.n>0, b);
const q=await pg.evaluate(()=>{ const far=a=>Math.max(...a.map(o=>Math.abs(o.w))),end=AV3._sim(30).slice(-600),still={w:far(end),pose:end.some(o=>o.pose),step:end.some(o=>o.step>=0)}; AV3.zoom(1); return still; });
ok('while enlarged the body stands still in the middle, without weight shifts, steps or poses', q.w<.02&&!q.pose&&!q.step, q);
// (the picture glides back to 1× over some frames, which a slow machine draws slowly: ask until it is there)
const free=await pg.waitForFunction(()=>AV3._sim(20).some(o=>Math.abs(o.w)>.3||o.pose),null,{timeout:20000,polling:300}).then(()=>true,()=>false); ok('back at 1× it moves freely again', free);
const t=await pg.evaluate(async()=>{ AV3._setYaw(0); AV3.zoom(1); AV3.clear(); await new Promise(r=>setTimeout(r,900)); const cv=$('bvCanvas'),z=[]; for(let i=0;i<3;i++){ $('bvZoom').click(); await new Promise(r=>setTimeout(r,900)); z.push($('bvZoom').textContent); if(i===0){ const r=cv.getBoundingClientRect(),c=spot(cv,'Chest'); let q=null; for(let x=0;x<60&&!q;x+=4) if(AV3.NAMES[AV3._pickAt(c.x+x,c.y)]==='Chest') q=[r.left+c.x+x,r.top+c.y]; await touch(cv,[[q]]); z.push(bvSel); } } return {z,label:$('bvZoom').getAttribute('aria-label')}; });
ok('the button goes 2×, 4× and back to 1×, and a tap on the enlarged chest picks the chest', t.z.join()==='2×,Chest,4×,1×'&&/^Zoom 1×/.test(t.label), t);
const d=await pg.evaluate(async()=>{ $('bvZoom').click(); await new Promise(r=>setTimeout(r,900)); const z0=AV3._state().zoom.z,cv=$('bvCanvas'),r=cv.getBoundingClientRect(); let e=null; for(let x=3;x<r.width&&!e;x+=6) if(AV3._pickAt(x,6)<0) e=[r.left+x,r.top+6]; touch(cv,[[e]]); await touch(cv,[[e]]); await new Promise(r=>setTimeout(r,900)); const z1=AV3._state().zoom.z; $('bvZoom').click(); closeBodyView(); await new Promise(r=>setTimeout(r,1300)); return {z0,z1,z2:AV3._state().zoom.z}; });
ok('a double tap beside the body, and closing the view, return to 1×', d.z0===2&&d.z1===1&&d.z2===1, d);
// an exercise: the 3D figure, then the flat one
await pg.evaluate(()=>{ AV3._freeze(0); openInfo('Romanian Deadlift'); }); await pg.waitForFunction(()=>document.querySelector('#infoFig.is3d'),null,{timeout:20000}).catch(()=>{}); await pg.waitForTimeout(900);
const pin=(sel)=>pg.evaluate(async sel=>{ const el=document.querySelector(sel),r=el.getBoundingClientRect(),X=r.left+r.width/2,Y=r.top+r.height/2,w=()=>document.querySelector('#infoFig .zoombtn').textContent,was=w(); await touch(el,[path([X-30,Y],[X-75,Y]),path([X+30,Y],[X+75,Y])]); return {was,now:w(),clock:performance.now()}; },sel);
const e3=await pin('#infoFig .exfig-cv'),st=await pg.evaluate(()=>AV3._state().zoom); await pg.screenshot({path:'zoom-ex.png'});
ok('an exercise on the 3D body zooms with two fingers', e3.was==='1×'&&e3.now==='2.5×'&&Math.abs(st.z-2.5)<.02, {e3,st});
const run=()=>pg.evaluate(async()=>{ const f=()=>document.querySelector('#infoFig svg g').innerHTML,a=f(); await new Promise(r=>setTimeout(r,500)); const b=f(); await new Promise(r=>setTimeout(r,700)); return a!==b||b!==f(); });
ok('the exercise keeps playing after a pinch', await run());
await pg.locator('#infoFig .exfig-3d').click(); await pg.waitForTimeout(400);
const f0=await pg.evaluate(()=>({b:document.querySelector('#infoFig .zoombtn').textContent,w:document.querySelector('#infoFig svg').getBoundingClientRect().width}));
await pg.evaluate(()=>{ const b=document.querySelector('#infoFig .exfig-fig'); b.addEventListener('pointerup',e=>{ if(e.isPrimary) setTimeout(()=>b.click(),0); }); });   // as a phone may send a tap after the fingers lift
const f1=await pin('#infoFig .exfig-fig'),f2=await pg.evaluate(()=>{ const v=document.querySelector('#infoFig svg').getBoundingClientRect(),b=document.querySelector('#infoFig .exfig-fig'); return {w:v.width,clip:getComputedStyle(b).overflow}; });
await pg.screenshot({path:'zoom-flat.png'});
ok('the flat figure starts at 1× and zooms too, inside its card', f0.b==='1×'&&f1.now==='2.5×'&&Math.abs(f2.w/f0.w-2.5)<.03&&f2.clip==='hidden', {f0,f1,f2});
ok('the flat figure keeps playing after a pinch', await run());
const nx=await pg.evaluate(async()=>{ closeSheet('Info'); openInfo('Back Squat'); await new Promise(r=>setTimeout(r,900)); return [document.querySelector('#infoFig .zoombtn').textContent,document.querySelector('#infoFig svg').style.transform]; });
ok('the next exercise starts at 1×', nx.join()==='1×,', nx);
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
