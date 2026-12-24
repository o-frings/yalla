import { webkit } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { makeSeed } from './seed.mjs';
const app=process.argv[2];
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const srv=http.createServer((q,r)=>{ let p=decodeURIComponent(q.url.split('?')[0]); if(p==='/') p='/index.html';
  fs.readFile(path.join(app,p),(e,b)=>{ if(e){r.writeHead(404);r.end();return;} r.writeHead(200,{'content-type':MIME[path.extname(p)]||'application/octet-stream'}); r.end(b); }); });
await new Promise(res=>srv.listen(0,res)); const port=srv.address().port; const b=await webkit.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
await ctx.addInitScript((sd)=>{ for(const [k,v] of Object.entries(sd)) localStorage.setItem(k,JSON.stringify(v));
  const fake=new EventTarget(); fake.h=null;
  Object.defineProperty(fake,'height',{get(){ return fake.h==null?innerHeight:fake.h; }}); Object.defineProperty(fake,'offsetTop',{get(){ return 0; }});
  Object.defineProperty(fake,'width',{get(){ return innerWidth; }}); Object.defineProperty(fake,'offsetLeft',{get(){ return 0; }}); Object.defineProperty(fake,'scale',{get(){ return 1; }});
  Object.defineProperty(window,'visualViewport',{configurable:true, get(){ return fake; }});
  window.__kb=(px)=>{ fake.h = px ? innerHeight-px : null; fake.dispatchEvent(new Event('resize')); };
}, makeSeed(Date.now()));
await ctx.route('**/*', rt=> rt.request().url().startsWith('http://localhost:'+port) ? rt.continue() : rt.abort());
const pg=await ctx.newPage(); pg.setDefaultTimeout(90000); const errs=[]; pg.on('pageerror',e=>errs.push(String(e)));
await pg.goto('http://localhost:'+port+'/'); await pg.waitForTimeout(1800); await pg.waitForFunction(()=>document.querySelector('#exlist .group'),null,{timeout:30000}).catch(()=>{});   // the app's start has ended: it fills the Workout page and opens Home in one go, and on a slow machine that can come after the wait
await pg.evaluate(()=>{ document.querySelectorAll('.splash').forEach(x=>x.remove()); showTab('workout'); }); await pg.waitForTimeout(600);
// rest pill
const row2=()=>pg.evaluate(()=>{ const r=document.querySelectorAll('#exlist .group')[0].querySelectorAll('.setrow')[1]; const rb=document.getElementById('restBar'); return {y:Math.round(r.getBoundingClientRect().top), rest:rb.classList.contains('show'), inTitle:!!rb.closest('#largeTitle .ltmain'), restTop:Math.round(rb.getBoundingClientRect().top)}; });
// (a slow machine, as CI's, may still be laying out the workout page: wait for the first set field before tapping it)
await pg.locator('#exlist .group .setrow').first().locator('.w').waitFor({state:'visible',timeout:60000});
await pg.locator('#exlist .group .setrow').first().locator('.w').tap({timeout:60000}); await pg.waitForTimeout(150);
const a=await row2();
await pg.locator('#exlist .group').first().locator('.setrow').nth(1).locator('.w').tap(); await pg.waitForTimeout(400);
const c=await row2();
ok('rest pill shows in the Workout title row, at the top', c.rest && c.inTitle && c.restTop<100, c);
ok('starting rest leaves the next set field where it was', Math.abs(a.y-c.y)<=1, {a,c});
await pg.evaluate(()=>document.activeElement.blur()); await pg.evaluate(()=>{ document.getElementById('pageWorkout').scrollTop=500; }); await pg.waitForTimeout(300);
const d0=await row2(); await pg.locator('#restSkip').tap(); await pg.waitForTimeout(300); const d1=await row2();
ok('skipping rest leaves the cards where they were', !d1.rest && Math.abs(d0.y-d1.y)<=1, {d0,d1});
// search
await pg.evaluate(()=>openAdd('plan')); await pg.waitForTimeout(600);
const inp=()=>pg.evaluate(()=>Math.round(document.getElementById('addSearch').getBoundingClientRect().top));
const i0=await inp();
await pg.locator('#addSearch').tap(); await pg.evaluate(()=>window.__kb(380)); await pg.waitForTimeout(200);
const ys=[]; for(const q of ['b','ben','bench','benchxyz']){ await pg.locator('#addSearch').fill(q); await pg.waitForTimeout(120); ys.push(await inp()); }
ok('search field never moves while typing, keyboard up', ys.every(y=>y===i0), {i0,ys});
const sb=await pg.evaluate(()=>Math.round(document.getElementById('sheetAdd').getBoundingClientRect().bottom));
ok('sheet stands on the keyboard', Math.abs(sb-(844-380))<=1, sb);
await pg.locator('#addSearch').fill('bench'); await pg.waitForTimeout(150);
const firstRes=await pg.evaluate(()=>Math.round(document.querySelector('#addList > *').getBoundingClientRect().top));
ok('results start right under the field', firstRes < i0+120, {i0,firstRes});
ok('no page errors', errs.length===0, errs);
await b.close(); srv.close();
