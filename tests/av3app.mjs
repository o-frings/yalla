import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const app=process.argv[2], theme=process.argv[3]||'light';
let s=await boot(app,{theme}); const pg=s.pg;
await pg.evaluate(()=>{ showTab('me'); window.scrollTo(0,0); });
await pg.waitForFunction(()=>document.querySelector('#meBody .avfig.ready'),null,{timeout:15000}).catch(()=>{});
const a=await pg.evaluate(()=>{ const b=$("meBody"), c=b.querySelector('canvas'), r=b.getBoundingClientRect(); return {is3d:b.classList.contains('is3d'), ready:!!b.querySelector('.avfig.ready'), cw:c&&c.clientWidth, ch:c&&c.clientHeight, w:c&&c.width, top:r.top, txt:b.querySelector('.avtxt').textContent, st:AV3._state()}; });
ok('the 3D body loads on Me', a.is3d && a.ready && a.ch>=280 && a.w>0, a);
ok('the card shows the week and the heat key, with the Adjust button in its corner and no Open button', /on target this week|light up as you train/.test(a.txt) && /Sets this week/.test(a.txt) && !/Open/.test(a.txt) && await pg.evaluate(()=>!!$("meBody").querySelector('#avAdjust')), a.txt);
// a turn takes a number of drawn pictures, so a slow machine needs longer: wait until the body faces y
const faces=y=>pg.waitForFunction(y=>{ const d=AV3._state().yaw-y; return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))<.01; },y,{timeout:30000}).catch(()=>{});
await pg.waitForTimeout(1300); await faces(.42);
const settled=await pg.evaluate(()=>AV3._state()); ok('the intro turn ends at rest', Math.abs(settled.yaw-.42)<.01, settled);
await pg.evaluate(()=>AV3._freeze(1));
await pg.locator('#meBody').screenshot({path:'av3-card-'+theme+'.png'});
// drag on the card turns the body and opens nothing
const pt0=await pg.evaluate(()=>{ const c=$("meBody").querySelector('canvas'),r=c.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height*.5}; });
// (a slow machine, as CI's, may still have something over the card for a moment: wait until the canvas is what a touch
// there meets, and give each move a moment)
await pg.waitForFunction(([x,y])=>{ const e=document.elementFromPoint(x,y); return e&&e.tagName==='CANVAS'&&e.closest('#meBody'); },[pt0.x-40,pt0.y],{timeout:15000}).catch(()=>{});
const y0=await pg.evaluate(()=>AV3._state().yaw);
await pg.mouse.move(pt0.x-40,pt0.y); await pg.mouse.down(); for(let i=1;i<=8;i++){ await pg.mouse.move(pt0.x-40+i*10,pt0.y); await pg.waitForTimeout(16); } await pg.mouse.up(); await pg.waitForTimeout(600);
const y1=await pg.evaluate(()=>({yaw:AV3._state().yaw, open:bvOpen}));
ok('a sideways drag on the card turns the body and opens nothing', y1.yaw-y0>.8 && !y1.open, {y0,...y1});
// a tap on empty space beside the figure opens the body view too; closing it leaves the card's body moving
await pg.evaluate(()=>AV3._setYaw(0)); await pg.waitForTimeout(150);
const ec=await pg.evaluate(()=>{ const c=$("meBody").querySelector('canvas').getBoundingClientRect(); return {x:c.left+10,y:c.top+16}; });
await pg.evaluate(()=>AV3._freeze(0)); await pg.mouse.click(ec.x,ec.y); await pg.waitForTimeout(700);
ok('a tap on empty space beside the figure opens the body view', await pg.evaluate(()=>bvOpen && $("sheetBody").classList.contains('show')));
await pg.evaluate(()=>closeBodyView()); await pg.waitForTimeout(900);
// (the clock adds at most .1 s for each picture drawn, so a slow machine needs longer for the same movement)
const k0=await pg.evaluate(()=>AV3._info().clock); await pg.waitForFunction(k=>AV3._info().clock-k>.8,k0,{timeout:20000}).catch(()=>{}); const k1=await pg.evaluate(()=>AV3._info().clock);
ok('after the view closes, the card body keeps moving (idle and poses run)', k1-k0>.8, [k0,k1]);
await pg.evaluate(()=>{ AV3._freeze(1); AV3._setYaw(0); }); await pg.waitForTimeout(150);
// a tap on the card's chest opens the body view with the chest picked
await pg.evaluate(()=>AV3._setYaw(0)); await pg.waitForTimeout(150);
const pt=await pg.evaluate(()=>{ const c=$("meBody").querySelector('canvas'); const w=c.clientWidth,h=c.clientHeight,ys=[]; for(let y=h*.15;y<h*.45;y+=2){ if(AV3.NAMES[AV3._pickAt(w/2+8,y)]==="Chest") ys.push(y); } if(!ys.length) return null; const r=c.getBoundingClientRect(),y=ys[Math.floor(ys.length/2)]; return {x:r.left+w/2+8,y:r.top+y}; });
ok('a chest point is found on the card', !!pt, pt);
await pg.mouse.click(pt.x,pt.y); await pg.waitForTimeout(700);
const v1=await pg.evaluate(()=>({open:bvOpen, sheet:$("sheetBody").classList.contains('show'), sel:bvSel, panel:($("bvMus").querySelector('.bvpick')||{}).textContent||"", rows:$("bvMus").querySelectorAll('.bvrow').length, mus:$("sheetMus").classList.contains('show')}));
ok('tapping the card opens the body view with that muscle picked and its panel', v1.open && v1.sheet && v1.sel==="Chest" && /Chest/.test(v1.panel) && /sets this week/.test(v1.panel) && !v1.mus, v1);
ok('the body view lists all 18 muscle-map groups', v1.rows===18, v1.rows);
await pg.waitForTimeout(600); await pg.screenshot({path:'av3-view-'+theme+'.png'});
// in the view, a poke sets off the muscle's movement and a second tap clears the pick
const q=await pg.evaluate(()=>{ AV3._setYaw(0); const c=$("bvCanvas"),w=c.clientWidth,h=c.clientHeight,ys=[]; for(let y=h*.15;y<h*.5;y+=2){ if(AV3.NAMES[AV3._pickAt(w/2+10,y)]==="Chest") ys.push(y); } if(!ys.length) return null; const r=c.getBoundingClientRect(),y=ys[Math.floor(ys.length/2)]; return {x:r.left+w/2+10,y:r.top+y}; });
await pg.evaluate(()=>{ bvSel=null; AV3.select(null); }); await pg.mouse.click(q.x,q.y); await pg.waitForTimeout(250);
const rx=await pg.evaluate(()=>{ const p=AV3._idle().pose,h=AV3._info().hit; return {m:p&&p.name, hit:h&&h.kind, sel:bvSel}; });
ok('in the view, a poke on the chest is answered at the spot, picks the muscle and starts push-ups', rx.m==="pushups" && rx.hit==="trunk" && rx.sel==="Chest", rx);
await pg.mouse.click(q.x,q.y); await pg.waitForTimeout(250);
ok('tapping it again clears the pick', await pg.evaluate(()=>bvSel===null && !$("bvMus").querySelector('.bvpick')));
// reactions answer where the poke landed: an arm swings, a leg moves the weight to the other foot, the head looks there
const pokeAt=async g=>{ const q=await pg.evaluate(g=>{ AV3._setYaw(0); const c=$("bvCanvas"),w=c.clientWidth,h=c.clientHeight; const ys=[];for(let y=h*.1;y<h*.95;y+=3) for(let x=w*.2;x<w*.8;x+=3){ if(AV3.NAMES[AV3._pickAt(x,y)]===g) ys.push([x,y]); } if(ys.length){ const [x,y]=ys[Math.floor(ys.length/2)];{ const r=c.getBoundingClientRect(); return {x:r.left+x,y:r.top+y}; } } return null; },g);
  if(!q) return null; await pg.mouse.click(q.x,q.y); await pg.waitForTimeout(120); return pg.evaluate(()=>AV3._info()); };
const ia=await pokeAt("Biceps"); ok('a poke on an arm swings that arm and turns the head toward it', ia && ia.hit && ia.hit.kind==="arm" && Math.abs(ia.lookTo[0])>8, ia&&{hit:ia.hit,look:ia.lookTo});
await pg.waitForTimeout(1200);
const iq=await pokeAt("Quads"); ok('a poke on a leg shifts the weight and turns the head down toward it', iq && iq.hit && iq.hit.kind==="leg" && iq.lookTo[1]>10, iq&&{hit:iq.hit,look:iq.lookTo});
await pg.waitForTimeout(1200); await pg.evaluate(()=>{ bvSel=null; AV3.select(null); renderBodyMus(); });
// a row selects its muscle and turns the body to face it
await pg.locator('#bvMus .bvrow[data-g="Hamstrings"]').click(); await faces(Math.PI-.95);
const hm=await pg.evaluate(()=>({sel:bvSel, yaw:AV3._state().yaw, pick:AV3.NAMES[AV3._state().pick]}));
ok('a row picks its muscle and turns the body to face it where its movement shows best (hamstrings: from behind, a little to the side)', hm.sel==="Hamstrings" && hm.pick==="Hamstrings" && Math.cos(hm.yaw)<-.5, hm);
// views
await pg.locator('#bvViews button[data-y="1.5708"]').click(); await faces(1.5708);
ok('Side turns the body side-on', await pg.evaluate(()=>Math.abs(Math.sin(AV3._state().yaw)-1)<.02));
// Measure from the panel: closes the view, opens the tape at the chest
await pg.locator('#bvMus .bvrow[data-g="Chest"]').click(); await pg.waitForTimeout(300);
await pg.locator('#bvMus [data-act="measure"]').click(); await pg.waitForFunction(()=>!bvOpen&&$("sheetMeasure").classList.contains('show'),null,{timeout:20000}).catch(()=>{}); await pg.waitForTimeout(500);
ok('Measure in the panel closes the view and opens the tape sheet at the chest', await pg.evaluate(()=>!bvOpen && $("sheetMeasure").classList.contains('show') && !!document.querySelector('#measureBody details.msite[data-site="chest"][open]')));
await pg.evaluate(()=>closeSheet("Measure")); await pg.waitForTimeout(300);
// Adjust: a slider reshapes the body live and is kept
await pg.locator('#meBody #avAdjust').click(); await pg.waitForTimeout(700);
const w0=await pg.evaluate(()=>({tab:!$("bvAdj").hidden, waist:AV3._measure().waist}));
await pg.locator('#bvParts [data-p="fat"]').click(); await pg.evaluate(()=>{ const r=$("bva_fat"); r.value=30; r.dispatchEvent(new Event('input',{bubbles:true})); r.dispatchEvent(new Event('change',{bubbles:true})); }); await pg.waitForTimeout(500);
const w1=await pg.evaluate(()=>({waist:AV3._measure().waist, adj:settings.bodyAdj}));
ok('Adjust opens the sliders; more body fat widens the waist and is saved', w0.tab && w1.waist>w0.waist*1.1 && w1.adj.fat===30, {w0,w1});
await pg.screenshot({path:'av3-adjust-'+theme+'.png'});
await pg.locator('#bvReset').click(); await pg.waitForTimeout(400);
ok('Reset returns to automatic', await pg.evaluate(()=>!Object.keys(settings.bodyAdj||{}).length));
// wait for the close itself (its animation runs about 320 ms; a slower machine takes longer), up to 5 s
const closedOk=()=>!bvOpen && !$("sheetBody").classList.contains('show') && $("meBody").querySelectorAll('canvas').length===1;
await pg.evaluate(()=>closeBodyView()); await pg.waitForFunction(closedOk,null,{timeout:5000}).catch(()=>{});
ok('closing the view puts the body back on the card', await pg.evaluate(closedOk));

// the body follows the person: height, weight, tape
const fitR=await pg.evaluate(async()=>{ settings.sex="female"; settings.heightCm=170; settings.bodyfatPct=""; await sset("settings",settings); bw.push({d:Date.now(),kg:72});
  const probe=()=>{ const sp=AV3._span(),lm=AV3._lm(),h=AV3._joint("pelvis"),n=AV3._joint("neck_01"),b=avatarBody();
    return {H:sp[1]-sp[0], waist:AV3._width(lm.waist-.6,lm.waist+.6), hips:AV3._width(lm.hips-.6,lm.hips+.6), torso:n[1]-h[1], kg:b.kg}; };
  renderDash(); await new Promise(r=>setTimeout(r,400)); const a=probe();
  measures.push({d:Date.now(),site:"waist",v:80},{d:Date.now(),site:"hips",v:104},{d:Date.now(),site:"sit",v:92});
  renderDash(); await new Promise(r=>setTimeout(r,400)); const b=probe();
  return {a,b,txt:$("meBody").querySelector('.avtxt').textContent}; });
const rel=(x,y)=>Math.abs(x/y-1);
ok('her 3D body is 170 cm tall, with or without tape', Math.abs(fitR.a.H-170)<.3 && Math.abs(fitR.b.H-170)<.3, [fitR.a.H,fitR.b.H]);
ok('her tape sets the waist and hips: each widens or narrows by the tape against the estimate (within 4%)', rel(fitR.b.waist/fitR.a.waist,fitR.b.kg.waist/fitR.a.kg.waist)<.04 && rel(fitR.b.hips/fitR.a.hips,fitR.b.kg.hips/fitR.a.kg.hips)<.04, fitR);
ok('a longer sitting height lengthens her trunk', fitR.b.torso>fitR.a.torso+1, [fitR.a.torso,fitR.b.torso]);
ok('the card knows the body is shaped to her (its Adjust button says so)', await pg.evaluate(()=>/shaped to you/.test($("avAdjust").getAttribute('aria-label'))));
await pg.locator('#meBody').screenshot({path:'av3-her-'+theme+'.png'});
ok('one WebGL canvas only after re-renders', await pg.evaluate(()=>{ renderDash(); renderDash(); return document.querySelectorAll('#meBody canvas').length===1; }));
ok('no page errors', s.errs.length===0, s.errs); await s.close();
// without WebGL the flat figure stays
s=await boot(app,{theme});
await s.pg.evaluate(()=>{ av3Failed=false; AV3.supported=()=>false; $("meBody").innerHTML=""; showTab('me'); renderAvatar(); }); await s.pg.waitForTimeout(300);
const f=await s.pg.evaluate(()=>{ const b=$("meBody"); return {is3d:b.classList.contains('is3d'), svg:!!b.querySelector('.avfig svg'), canvas:!!b.querySelector('canvas'), txt:b.textContent}; });
ok('without WebGL the flat figure shows', !f.is3d && f.svg && !f.canvas && !/Open/.test(f.txt), f);
ok('no page errors (fallback)', s.errs.length===0, s.errs); await s.close();
