import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'}); const pg=s.pg;
await pg.evaluate(()=>{ showTab('me'); window.scrollTo(0,0); });
await pg.waitForFunction(()=>document.querySelector('#meBody .avfig.ready'),null,{timeout:20000}).catch(()=>{});
for(const sex of ['m','f']){
  const r=await pg.evaluate(async sex=>{ const c=$("meBody").querySelector('canvas'); await AV3.show(c,{...avatarBody(),sex},{Neck:1},()=>{}); AV3._freeze(1); AV3._setYaw(0);
    const w=c.clientWidth,h=c.clientHeight,col={}; for(let y=0;y<h;y+=2){ const g=AV3._pickAt(w/2,y); const k=g===99?'HEAD':(AV3.NAMES[g]||String(g)); (col[k]=col[k]||[]).push(y); }
    const I=AV3._info(), st=AV3._state(); return {order:Object.entries(col).map(([k,v])=>[k,Math.min(...v),Math.max(...v)]).sort((a,b)=>a[1]-b[1]), n:st.n, names:AV3.NAMES}; },sex);
  const ord=r.order.map(x=>x[0]), iH=ord.indexOf('HEAD'), iN=ord.indexOf('Neck'), iC=ord.indexOf('Chest');
  ok(sex+': down the front midline, head then neck then chest', iH>=0&&iN>iH&&iC>iN, r.order);
  ok(sex+': the neck is a narrow band, not the shoulders', iN>=0 && (r.order[iN][2]-r.order[iN][1])<r.order[iH][2]-r.order[iH][1], r.order);
}
const f=await pg.evaluate(async()=>{ const r=await fetch('avatar.bin.gz?v=8'); const ab=await new Response(new Blob([await r.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const dv=new DataView(ab),hl=dv.getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,4,hl))),o=4+hl;
  const parts=k=>{ const m=h.models[k],p=new Uint8Array(ab,o+m.part,m.n),c={}; p.forEach(x=>c[x]=(c[x]||0)+1); return c; };
  return {v:h.v, reg:h.regions, src:h.source, m:parts('m'), fm:parts('f')}; });
ok('the file is the smooth base characters, with the 18 muscle-map groups (the neck among them) and CC0 credit', f.v===8&&Object.keys(f.reg).length===18&&f.reg.Neck>0&&f.reg.Lats>0&&f.reg['Glute Med']>0&&/Base Characters/.test(f.src)&&/CC0/.test(f.src), f);
ok('each body has eyes and brows and no joint rings', ['m','fm'].every(k=>f[k][2]>100&&f[k][3]>100&&!f[k][1]), f);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
