// Writes hang.bin for muscles.py: both standard bodies standing with their arms down (each point's x, y, z in hundredths of a
// centimetre, the man's then the woman's), so the muscles' fibres can be laid out on the body as it is mostly seen.
// Usage: node hang.mjs [app folder]   (needs the tests' Playwright)
import { boot } from '../../tests/lib.mjs'; import fs from 'node:fs'; import path from 'node:path'; import url from 'node:url';
const here=path.dirname(url.fileURLToPath(import.meta.url)),s=await boot(process.argv[2]||path.join(here,'../..'),{});
const o=await s.pg.evaluate(async()=>{ const out=[]; measures.length=0; bw&&(bw.length=0); settings.bodyfatPct=0; settings.exp='beginner'; settings.avatarHair={}; settings.bodyAdj={}; openInfo('Back Squat'); const c=document.createElement('canvas'); c.style.cssText='position:fixed;left:0;top:0;width:300px;height:500px'; document.body.appendChild(c); AV3._freeze(true);
  for(const sex of ['male','female']){ settings.sex=sex; settings.heightCm=sex==='male'?175.5:162.6; await AV3.show(c,avatarBody(),{},()=>{},()=>{},{calm:true}); out.push(Array.from(AV3._pose(0).P).map(x=>Math.round(x*100))); } return out; });
fs.writeFileSync(path.join(here,'hang.bin'),Buffer.concat(o.map(a=>Buffer.from(Int16Array.from(a).buffer)))); console.log(o.map(a=>a.length/3)); await s.close();
