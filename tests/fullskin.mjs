// An exercise in full screen, and how transparent the mannequin's skin is.
import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'}),pg=s.pg,until=(f,a)=>pg.waitForFunction(f,a,{timeout:30000}).then(()=>true,()=>false);
const look=()=>pg.evaluate(()=>{ const h=document.querySelector('#infoFig'),b=document.querySelector('#infoFig .exfig-fig').getBoundingClientRect(),f=document.querySelector('.figfull'); return {full:!!f,inside:!!f&&f.contains(h),w:b.width,h:b.height,vw:innerWidth,vh:innerHeight,name:f&&f.firstChild.textContent,lab:h.querySelector('.fsbtn').getAttribute('aria-label'),zoom:h.querySelector('.zoombtn').textContent,home:!!document.querySelector('#sheetInfo .sheetbody>#infoFig:first-child')}; });
const plays=()=>pg.evaluate(async()=>{ const f=()=>document.querySelector('#infoFig svg g').innerHTML,a=f(); for(let i=0;i<40;i++){ await new Promise(r=>setTimeout(r,150)); if(f()!==a) return true; } return false; });
await pg.evaluate(()=>openInfo('Back Squat')); await until(()=>document.querySelector('#infoFig.is3d')); await pg.waitForTimeout(600);
const a=await look(); await pg.locator('#infoFig .fsbtn').click(); await pg.waitForTimeout(400); const b=await look(); await pg.screenshot({path:'full-3d.png'});
ok('the button opens the exercise over the whole screen, with its name', !a.full&&a.home&&b.full&&b.inside&&b.name==='Back Squat'&&b.w>=b.vw-1&&b.h>b.vh*.75&&b.h>a.h*2, {a,b});
ok('it keeps playing, on the 3D body at the new size', await plays()&&await until(()=>{ const c=document.querySelector('#infoFig .exfig-cv'); return c&&!c.hidden&&Math.abs(c.height/c.width-c.clientHeight/c.clientWidth)<.02&&c.clientHeight>innerHeight*.7; }));
// every button stands clear of the others and of the edges, and is what a tap there meets
const hit=await pg.evaluate(()=>[...document.querySelectorAll('.figfull button')].filter(x=>x.offsetWidth&&!x.classList.contains('exfig-fig')).map(x=>{ const r=x.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return [x.className,x.contains(e),r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight]; }));
ok('zoom, full screen, 2D and common mistake can all be tapped', hit.length===4&&hit.every(x=>x[1]&&x[2]), hit);
await pg.locator('#infoFig .zoombtn').click(); await pg.locator('#infoFig .exfig-bad').click(); await pg.waitForTimeout(300);
const c=await pg.evaluate(()=>[document.querySelector('#infoFig .zoombtn').textContent,document.querySelector('#infoFig .exfig-bad').getAttribute('aria-pressed')]); ok('zoom and common mistake work in full screen', c.join()==='2×,true', c);
await pg.locator('#infoFig .exfig-3d').click(); await pg.waitForTimeout(300); const fl=await pg.evaluate(()=>document.querySelector('#infoFig svg').getBoundingClientRect().height/innerHeight); await pg.screenshot({path:'full-flat.png'});
ok('the flat figure fills the screen too and plays', fl>.7&&await plays(), fl);
await pg.locator('#infoFig .fsbtn').click(); await pg.waitForTimeout(300); const d=await look();
ok('the same button brings it back into the sheet at its old size', !d.full&&d.home&&Math.abs(d.h-a.h)<2&&d.zoom==='1×'&&a.lab==='Full screen'&&b.lab==='Leave full screen'&&d.lab==='Full screen', {a,d});
await pg.locator('#infoFig .exfig-3d').click(); await until(()=>document.querySelector('#infoFig.is3d')); await pg.locator('#infoFig .fsbtn').click(); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); const e=await look();
ok('Escape leaves full screen and nothing else', !e.full&&e.home&&await pg.evaluate(()=>document.getElementById('sheetInfo').classList.contains('show')), e);
await pg.locator('#infoFig .fsbtn').click(); await pg.evaluate(()=>openInfo('Pull-Up')); await until(()=>document.querySelector('#infoFig.is3d')); const g=await look(); ok('another exercise starts in the sheet', !g.full&&g.home, g);
await pg.evaluate(()=>{ closeSheet('Info'); __peek.open('Romanian Deadlift'); }); await pg.waitForTimeout(700); await pg.locator('#peekFig .fsbtn').click(); await pg.waitForTimeout(300);
const pk=await pg.evaluate(()=>!!document.querySelector('.figfull>#peekFig')); await pg.locator('#peekFig .fsbtn').click(); await pg.waitForTimeout(200);
ok('the press-and-hold preview goes to full screen and back too', pk&&await pg.evaluate(()=>!document.querySelector('.figfull')&&!!document.querySelector('.peek-card>#peekFig')&&!document.querySelector('.peek').hidden));
await pg.evaluate(()=>__peek.close());
// ---- the skin
await pg.evaluate(()=>{ showTab('me'); openBodyView(null,'adj'); document.querySelector('#bvParts [data-p="fat"]').click(); AV3.fatView(false); });   // the skin over the muscles as everywhere else (this page shows the whole fat layer between them: fat.mjs)
 await pg.waitForTimeout(1500);
const k0=await pg.evaluate(()=>({t:AV3._skinT(),fat:avatarBody().est.fat,v:+$('bva_skin').value,lab:$('bvSk').textContent,saved:settings.avatarSkin??null,reset:$('bvReset').hidden}));
ok('the skin starts at 60%, drawn as designed', k0.v===60&&k0.lab==='60%'&&k0.saved===null&&k0.reset&&k0.t.solid===0&&k0.t.op[0]>=.36&&k0.t.op[0]<=.44&&Math.abs(k0.t.op[1]-.86)<1e-9&&k0.t.op[2]===1&&!k0.t.col, {...k0,t:k0.t.op});
await pg.evaluate(()=>{ AV3._freeze(1); AV3._setYaw(0); AV3.select('Chest'); window.pic=()=>new Promise(res=>{ AV3.redraw(); requestAnimationFrame(()=>requestAnimationFrame(()=>{ AV3.redraw(); requestAnimationFrame(()=>{ const c=$('bvCanvas'),o=document.createElement('canvas'); o.width=c.width; o.height=c.height; const x=o.getContext('2d'); x.drawImage(c,0,0); const p=x.getImageData(0,0,o.width,o.height).data,w=o.width; let warm=0,edge=0,n=0; for(let i=0;i<p.length-4*w-4;i+=4){ if(p[i+3]<250||p[i+7]<250||p[i+4*w+3]<250) continue; n++; if(p[i]-p[i+2]>35) warm++; edge+=Math.abs(p[i]-p[i+4])+Math.abs(p[i]-p[i+4*w]); } res({warm:warm/n,edge:edge/n,n}); }); })); });
  window.setSkin=v=>{ const r=$('bva_skin'); r.value=v; r.dispatchEvent(new Event('input',{bubbles:true})); r.dispatchEvent(new Event('change',{bubbles:true})); }; });
const r=[]; for(const v of [0,30,60,85,100]){ r.push(await pg.evaluate(async v=>{ setSkin(v); AV3.select('Chest'); const p=await pic(); return {v,...p,op:AV3._skinT().op,lab:$('bvSk').textContent,saved:settings.avatarSkin}; },v)); await pg.locator('.bvstage').screenshot({path:'skin-'+v+'.png'}); }
ok('the more transparent the skin, the more of the fibres shows, from a smooth solid skin to the bare muscles', r.every((x,i)=>!i||x.edge>r[i-1].edge)&&r[4].edge>r[0].edge*1.25&&r[0].op.join()==='1,1,1'&&r[4].op.join()==='0,0,0', r);
ok('a chosen muscle keeps its colour at every setting, on the skin when that is solid', r.every(x=>x.warm>.02), r.map(x=>x.warm));
ok('the number follows the slider and is saved; the body and its fat stay the same', r.every(x=>x.lab===x.v+'%'&&x.saved===x.v)&&await pg.evaluate(f=>avatarBody().est.fat===f&&!('skin' in (settings.bodyAdj||{})),k0.fat));
const ex=await pg.evaluate(async()=>{ setSkin(20); closeBodyView(); await new Promise(r=>setTimeout(r,900)); openInfo('Back Squat'); return true; })&&await until(()=>document.querySelector('#infoFig.is3d'))&&await pg.evaluate(()=>AV3._skinT().t); ok('the exercises show the same skin', ex===.2, ex);
await pg.evaluate(()=>{ closeSheet('Info'); openBodyView(null,'adj'); }); await pg.waitForTimeout(900); await pg.locator('#bvReset').click(); await pg.waitForTimeout(400);
const z=await pg.evaluate(()=>[settings.avatarSkin??null,$('bvSk').textContent,AV3._skinT().t]); ok('the reset brings the standard skin back', z.join()===',60%,0.6', z);
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
