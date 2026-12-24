import { boot } from './lib.mjs';
// The muscle layer: every muscle is drawn as bundles of fibres on both sides of both bodies, in one piece; the fibres
// carry the colour of an emphasised muscle; lines show clearly on a lean body and fade with body fat; a tap picks the
// muscle drawn there
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{w:700,h:1000}),pg=s.pg;
const d=await pg.evaluate(async()=>{ const src=/SRC="(avatar[^"]+)"/.exec(await (await fetch('av3.js')).text())[1],b=await new Response((await fetch(src)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),o={n:h.mus.list.length,miss:[],names:h.mus.list.map(l=>l.name),groups:[...new Set(h.mus.list.map(l=>l.grp).filter(Boolean))]};
  for(const sx of ['m','f']) h.mus[sx].forEach((q,k)=>{ const v=new Int16Array(b.slice(4+n+q.at,4+n+q.at+6*q.n)),inn=(a,z)=>{ let c=0; for(let i=a;i<z;i++){ const x=v[q.n+i]/2048,y=v[2*q.n+i]/2048; if(x>0&&x<1&&y>0&&y<1) c++; } return c; },l=inn(0,q.nl),r=inn(q.nl,q.n); if(l<2||r<2||Math.abs(l-r)>.25*Math.max(l,r)+4) o.miss.push([sx,h.mus.list[k].name,l,r]); });
  return o; });
ok('the file holds the superficial muscles, each on both sides of both bodies and about the same size', d.n>=60&&!d.miss.length, [d.n,d.miss]);
ok('every group that can be trained has its fibres', ['Chest','Lats','Quads','Hamstrings','Glutes','Calves','Biceps','Triceps','Side Delts','Core'].every(g=>d.groups.includes(g)), d.groups);
await pg.evaluate(()=>{ measures.length=0; if(window.bw) bw.length=0; settings.bodyfatPct=0; openInfo('Back Squat'); const c=document.createElement('canvas'); c.id='rc'; c.style.cssText='position:fixed;left:0;top:0;width:700px;height:1000px;z-index:999999;background:#f4f1ec'; document.body.appendChild(c); AV3._freeze(true); });
// draws one body and reads the picture back
const look=async(sex,fat,tint,spot,yaw)=>{ await pg.evaluate(async([sex,fat,tint,spot,yaw])=>{ settings.sex=sex; settings.heightCm=sex==='male'?175.5:162.6; settings.avatarHair={}; settings.bodyAdj={fat}; await AV3.show(document.getElementById('rc'),avatarBody(),tint,()=>{},()=>{},{calm:true}); AV3.light(spot||null); AV3._setYaw(yaw||0); },[sex,fat,tint,spot,yaw]); await pg.waitForTimeout(350);
  const b=(await pg.screenshot({clip:{x:0,y:0,width:700,height:1000}})).toString('base64');
  return pg.evaluate(async b=>{ const i=new Image(); i.src='data:image/png;base64,'+b; await i.decode(); const c=document.createElement('canvas'); c.width=700; c.height=1000; const g=c.getContext('2d'); g.drawImage(i,0,0,700,1000); const p=g.getImageData(0,0,700,1000).data; let or=0,fine=0,m=0,cx=0,cy=0;
    const Y=k=>.3*p[k]+.59*p[k+1]+.11*p[k+2];
    for(let y=1;y<999;y++) for(let x=1;x<699;x++){ const k=4*(y*700+x); if(p[k]-p[k+2]>70){ or++; cx+=x; cy+=y; } if(y>200&&y<560&&x>230&&x<470){ m++; fine+=Math.abs(4*Y(k)-Y(k-4)-Y(k+4)-Y(k-2800)-Y(k+2800)); } }
    return {or,fine:fine/m,x:cx/or,y:cy/or}; },b); };
for(const [sex,lo,hi] of [['male',8,34],['female',16,40]]){
  const lean=await look(sex,lo,{}),fat=await look(sex,hi,{}),mid=await look(sex,(lo+hi)/2,{});
  ok(sex+': the fibres show clearly on a lean body and fade as body fat goes up', lean.fine>1.6*fat.fine&&lean.fine>mid.fine&&mid.fine>fat.fine, [lean.fine,mid.fine,fat.fine]);
  const plain=lean.or,ch=await look(sex,lo,{Chest:1}),fatCh=await look(sex,hi,{Chest:1});
  ok(sex+': an emphasised muscle is coloured, also on a softer body', plain<150&&ch.or>4000&&fatCh.or>4000, [plain,ch.or,fatCh.or]);
  // each muscle is a body of its own: it stands out of the bed it lies in, under a thin skin, and the bed goes in, so the girths stay
  await look(sex,lo,{}); const bl=await pg.evaluate(()=>AV3._bellies()),bd=bl.filter(m=>!m.ten&&m.n); await look(sex,hi,{}); const sf=await pg.evaluate(()=>AV3._bellies());
  ok(sex+': every muscle is a belly with thickness, on both sides', bl.length>=130&&bl.every(m=>m.n>8)&&bd.every(m=>m.top>.2)&&bd.filter(m=>m.top>.8).length>40, bd.filter(m=>m.top<=.2||m.n<=8).map(m=>[m.name,m.top,m.n]));
  await look(sex,lo,{}); const sk=await pg.evaluate(()=>AV3._skin()); ok(sex+': a skin one can look through lies over all the muscles, none comes through it', sk&&sk.op>.2&&sk.op<.6&&sk.thru<.05&&sk.n>5000, sk);
  ok(sex+': the skin leaves the girths as measured (2 mm on average, 1.5 cm at most)', Math.abs(sk.net)<.2&&sk.far<1.5, sk);
  ok(sex+': under more body fat the bellies flatten', bd.every((m,i)=>sf.filter(m=>!m.ten&&m.n)[i].top<.5*m.top), 0);
  const one=await look(sex,lo,{},'Upper Chest'); ok(sex+': one head lit on its own colours only that head', one.or>500&&one.or<.7*ch.or, [one.or,ch.or]);
}
await look('male',8,{});
const tap=await pg.evaluate(()=>{ const o={}; for(const [n,x,y] of [['chest',310,285],['abs',335,410]]){ const g=AV3._pickAt(x,y); o[n]=[g,AV3.headAt()]; } return o; });

ok('a tap picks the muscle drawn there', /Chest/.test(tap.chest[1]||'')&&tap.abs[1]==='Abs', tap);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
