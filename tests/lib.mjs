import { webkit } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { makeSeed } from './seed.mjs';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png'};
export async function boot(appDir, {w=390,h=844,theme='light'}={}){
  const srv=http.createServer((q,r)=>{ let p=decodeURIComponent(q.url.split('?')[0]); if(p==='/') p='/index.html';
    fs.readFile(path.join(appDir,p),(e,b)=>{ if(e){r.writeHead(404);r.end();return;} r.writeHead(200,{'content-type':MIME[path.extname(p)]||'application/octet-stream'}); r.end(b); }); });
  await new Promise(res=>srv.listen(0,res)); const port=srv.address().port; const b=await webkit.launch();
  const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const seed=makeSeed(Date.now()); seed.settings.theme=theme;
  await ctx.addInitScript(([sd,th])=>{ for(const [k,v] of Object.entries(sd)) localStorage.setItem(k,JSON.stringify(v)); localStorage.setItem('yallaTheme',th); }, [seed,theme]);
  await ctx.route('**/*', rt=> rt.request().url().startsWith('http://localhost:'+port) ? rt.continue() : rt.abort());
  const pg=await ctx.newPage(); pg.setDefaultTimeout(90000); const errs=[]; pg.on('pageerror',e=>errs.push(String(e)));
  await pg.goto('http://localhost:'+port+'/'); await pg.waitForTimeout(1800);
  await pg.waitForFunction(()=>document.querySelector('#exlist .group'),null,{timeout:30000}).catch(()=>{});   // the app's start has ended: it fills the Workout page and opens Home in one go, and on a slow machine that can come after the wait
  await pg.evaluate(()=>{ document.querySelectorAll('.splash').forEach(x=>x.remove()); });
  return { b, srv, pg, errs, close: async()=>{ await b.close(); srv.close(); } };
}
