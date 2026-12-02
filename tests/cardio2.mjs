import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2]);
await s.pg.evaluate(()=>{ showTab('workout'); renderCardioChips(); }); await s.pg.waitForTimeout(400);
const chips=await s.pg.evaluate(()=>[...document.querySelectorAll('#cdActChips .chip')].map(c=>c.textContent.trim()));
ok('cardio chips include Ski Erg and Air Bike', chips.some(c=>/Ski Erg/.test(c)) && chips.some(c=>/Air Bike/.test(c)), chips);
for(const n of ['Ski Erg','Air Bike']){
  await s.pg.evaluate(n=>{ const c=[...document.querySelectorAll('#cdActChips .chip')].find(c=>c.textContent.trim().includes(n)); c.click(); }, n); await s.pg.waitForTimeout(300);
  const cite=await s.pg.evaluate(()=>document.getElementById('cdCite').innerText);
  ok(n+': "Why these numbers" shows MET and both sources', /MET/.test(cite) && /Herrmann/.test(cite) && (n==='Ski Erg'? /Horyna/.test(cite) : /Huang/.test(cite)), cite);
}
ok('no page errors', s.errs.length===0, s.errs);
await s.close();
