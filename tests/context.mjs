// The system may take the 3D drawing context away at any time (low memory, a graphics restart). The figure on screen must come
// back by itself from the same side and at the same zoom, and a loss on a canvas that is not on show must change nothing.
import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'}),pg=s.pg;
await pg.evaluate(()=>{ const get=HTMLCanvasElement.prototype.getContext; window.cvs=new Map(); window.dieNext=false;
  HTMLCanvasElement.prototype.getContext=function(t,...a){ const c=get.call(this,t,...a); if(c&&t==='webgl'){ if(!cvs.has(this)) cvs.set(this,c.getExtension('WEBGL_lose_context')); if(dieNext){ dieNext=false; const x=cvs.get(this); x.loseContext(); setTimeout(()=>x.restoreContext(),700); } } return c; };
  // painted: the share of the canvas with something on it, read right after a frame is drawn
  window.painted=cv=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{ const d=document.createElement('canvas'); d.width=d.height=60; const x=d.getContext('2d'); AV3._pickAt(1,1); x.drawImage(cv,0,0,60,60); const p=x.getImageData(0,0,60,60).data; let n=0; for(let i=3;i<p.length;i+=4) if(p[i]>20) n++; r(n/3600); }))); });
const cv='#infoFig .exfig-cv', on=()=>pg.waitForFunction(c=>{ const e=document.querySelector(c); return !!e&&document.querySelector('#infoFig').classList.contains('is3d')&&AV3._on(e); },cv,{timeout:20000}).then(()=>true,()=>false);
const inks=()=>pg.evaluate(async c=>{ let m=0; for(let i=0;i<12;i++) m=Math.max(m,await painted(document.querySelector(c))); return m; },cv);
await pg.evaluate(()=>{ showTab('me'); }); await pg.waitForFunction(()=>document.querySelector('#meBody.is3d canvas')&&AV3._on(document.querySelector('#meBody canvas')),null,{timeout:20000});
await pg.evaluate(()=>openInfo('Romanian Deadlift')); ok('the exercise shows in 3D', await on());
await pg.evaluate(c=>{ const cur=document.querySelector(c); cvs.forEach((x,k)=>{ if(k!==cur) x.loseContext(); }); },cv); await pg.waitForTimeout(400);
ok('a canvas elsewhere losing its context leaves the exercise alone', await pg.evaluate(c=>[cvs.size>1,AV3._on(document.querySelector(c))].join(),cv)==='true,true');
await pg.evaluate(()=>{ AV3.zoom(2); AV3._setYaw(1.2); }); await pg.waitForFunction(()=>Math.abs(AV3._state().zoom.z-2)<.01,null,{timeout:20000});
await pg.evaluate(c=>cvs.get(document.querySelector(c)).loseContext(),cv); const off=await pg.waitForFunction(c=>!AV3._on(document.querySelector(c)),cv,{timeout:20000}).then(()=>false,()=>true);
await pg.evaluate(c=>cvs.get(document.querySelector(c)).restoreContext(),cv); const re=await on(), st=await pg.evaluate(()=>{ const z=AV3._state(); return {z:z.zoom.z,yaw:z.yaw,b:document.querySelector('#infoFig .zoombtn').textContent}; });
ok('lost on screen: drawn again from the same side and at the same zoom', !off&&re&&Math.abs(st.z-2)<.01&&Math.abs(st.yaw-1.2)<.05&&st.b==='2×', {off,re,st});
const ink=await inks(); ok('and there is a figure on it', ink>.02, ink);
await pg.evaluate(()=>{ closeSheet('Info'); openInfo('Back Squat'); }); await on(); const nx=await pg.evaluate(()=>{ const z=AV3._state(); return [z.zoom.z,document.querySelector('#infoFig .zoombtn').textContent,Math.abs(z.yaw-1.2)>.05]; }); ok('the next exercise starts from its own side at 1×', nx.join()==='1,1×,true', nx);
await pg.evaluate(()=>{ closeSheet('Info'); dieNext=true; openBodyView(null,'mus'); }); const bv=await pg.waitForFunction(()=>!dieNext&&AV3._on(document.getElementById('bvCanvas'))&&AV3._state().n>0,null,{timeout:20000}).then(()=>true,()=>false);
ok('lost while the body view is being set up: it waits and then shows it', bv&&await pg.evaluate(()=>!av3Failed&&bvOpen));
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
