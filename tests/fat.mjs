import { boot } from './lib.mjs';
// Body fat: a man's and a woman's standard spread over ten places, always 100% together; the layer has the thickness that
// follows from the fat mass; a changed share moves the body there; the Fat & skin page (sliders, tap, reset, both sexes)
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{w:402,h:874}),pg=s.pg;
const sh=await pg.evaluate(()=>{ const sum=a=>a.reduce((t,x)=>t+x,0),o={m:fatStd('m'),f:fatStd('f'),bad:[],n:0,ids:FAT_DEPOTS.map(d=>d[0]).join()===AV3.FATR.join()}; let r=7; const rnd=()=>(r=(r*16807)%2147483647)/2147483647;
  for(const sx of ['m','f']){ const E=fatStd(sx).map(fatEnd); let v=fatStd(sx); for(let i=0;i<4000;i++){ const j=Math.floor(rnd()*10),to=Math.round(E[j][0]+rnd()*(E[j][1]-E[j][0])),w=fatShift(v,j,to,sx); o.n++; if(sum(w)!==100||w.some((x,q)=>!Number.isInteger(x)||x<E[q][0]||x>E[q][1])||(w[j]!==to)) o.bad.push([sx,v,j,to,w]); v=i%25?w:fatStd(sx); } }
  const a=fatStd('m'),b=fatShift(a,4,a[4]+6,'m'); o.give=b.map((x,i)=>x-a[i]); settings.bodyAdj={d_m_belly:40}; o.half=fatShares('m').join()===a.join(); settings.bodyAdj={}; return o; });
ok('the standard shares are whole percents, 100 together, and differ between man and woman', [sh.m,sh.f].every(a=>a.length===10&&a.every(Number.isInteger)&&a.reduce((t,x)=>t+x,0)===100)&&sh.m.join()!==sh.f.join()&&sh.ids, sh);
{ const limb=a=>a[1]+a[7]+a[8]; ok('a woman carries more of it at the hips and limbs, a man on the trunk and inside the belly', limb(sh.f)>limb(sh.m)&&sh.f[6]>sh.m[6]&&sh.m[9]>sh.f[9]&&sh.m[3]>sh.f[3], [sh.m,sh.f]); }
ok('8000 random moves: always 100% together, whole, within each slider\'s ends, the moved one where it was put', sh.n===8000&&!sh.bad.length, [sh.bad.length,sh.bad[0]]);
ok('what one gains the others give, the larger ones more', sh.give[4]===6&&sh.give.every((x,i)=>i===4||x<=0)&&sh.give[7]<=sh.give[0], sh.give);
ok('saved shares that do not make 100 are not used', sh.half);
// the body
await pg.evaluate(()=>{ measures.length=0; if(window.bw) bw.length=0; settings.bodyfatPct=0; settings.avatarHair={}; delete settings.avatarSkin; showTab('me'); openBodyView(null,'adj'); }); await pg.waitForTimeout(900);
const g=await pg.evaluate(async()=>{ const o={}; AV3._freeze(true); const draw=async a=>{ settings.bodyAdj=a; await AV3.show($('bvCanvas'),avatarBody(),{},()=>{},()=>{},{calm:true}); return {Q:AV3._rest(),f:AV3._fat(),b:avatarBody()}; },own=(sx,i,v)=>Object.fromEntries(fatShift(fatStd(sx),i,v,sx).map((x,j)=>['d_'+sx+'_'+FAT_DEPOTS[j][0],x])),mv=(a,b)=>{ let m=0; for(let i=0;i<a.length;i+=3) m=Math.max(m,Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2])); return m; };
  for(const [sex,sx] of [['male','m'],['female','f']]){ settings.sex=sex; settings.heightCm=sex==='male'?175.5:162.6; const p=o[sx]={}; const d=await draw({}),W=d.f.w,mean=i=>{ let a=0,b=0; for(let v=0;v<W[i].length;v++) if(W[i][v]>.3){ a+=d.f.t[v]*W[i][v]; b+=W[i][v]; } return a/b*10; }; p.mm=FAT_DEPOTS.map((x,i)=>+mean(i).toFixed(1)); p.std=mv(d.Q,(await draw(Object.fromEntries(fatStd(sx).map((x,j)=>['d_'+sx+'_'+FAT_DEPOTS[j][0],x])))).Q);
    p.thick=[]; for(const i of [1,2,3,4,5,6,7,8]){ const e=fatEnd(fatStd(sx)[i]),u=await draw(own(sx,i,e[1])),n=await draw(own(sx,i,e[0])); let a=0,b=0,c=0; for(let v=0;v<W[i].length;v++) if(W[i][v]>.5){ a+=u.f.t[v]; b+=n.f.t[v]; c++; } p.thick.push([FAT_DEPOTS[i][0],+(a/c).toFixed(2),+(b/c).toFixed(2),+mv(u.Q,n.Q).toFixed(1)]); }
    const vi=await draw(own(sx,9,fatEnd(fatStd(sx)[9])[1])); p.visc=[mv(vi.Q,d.Q),Math.max(...vi.f.t)-Math.max(...d.f.t)];
    const F=await draw({fat:sex==='male'?30:45}); p.more=[F.b.fat.kg/d.b.fat.kg,F.f.t.reduce((a,x)=>a+x,0)/d.f.t.reduce((a,x)=>a+x,0)];
    // a taped waist keeps its girth wherever the fat sits
    measures.push({d:Date.now(),site:'waist',v:sex==='male'?86:76}); const w0=(await draw({}),AV3._measure().waist),w1=(await draw(own(sx,4,14)),AV3._measure().waist); p.tape=[w0,w1]; measures.length=0; }
  settings.bodyAdj={}; settings.sex='male'; AV3._freeze(false); return o; });
{ const R={m:{belly:[9,18],thighs:[5,10],arms:[3,8],chest:[4,10]},f:{belly:[14,24],thighs:[11,20],arms:[6,15],chest:[8,16]}},ix={arms:1,chest:2,belly:4,thighs:7}; for(const sx of ['m','f']) ok((sx==='m'?'man':'woman')+': the layer on the standard body is as thick as ultrasound finds at a normal weight', Object.entries(R[sx]).every(([k,[a,b]])=>g[sx].mm[ix[k]]>=a&&g[sx].mm[ix[k]]<=b), g[sx].mm); }
for(const [sx,n] of [['m','man'],['f','woman']]){ const p=g[sx];
  ok(n+': the standard shares set by hand are the standard body', p.std<.01, p.std);
  ok(n+': each place gets thicker with its share, and the body moves there', p.thick.every(([,a,b,m])=>a>1.5*b&&m>.4&&m<6), p.thick);
  ok(n+': fat inside the belly pushes the belly out without a thicker layer under the skin', p.visc[0]>.2&&p.visc[1]<.02, p.visc);
  ok(n+': more body fat is a thicker layer', p.more[0]>1.5&&p.more[1]>1.4, p.more);
  ok(n+': a taped waist keeps its girth wherever the fat sits (0.6 cm)', Math.abs(p.tape[0]-(sx==='m'?86:76))<.6&&Math.abs(p.tape[1]-(sx==='m'?86:76))<.6, p.tape); }
// the page
const px=async()=>{ const b=await pg.evaluate(()=>{ const r=$('bvCanvas').getBoundingClientRect(); return {x:r.left,y:r.top,width:r.width,height:r.height}; }),p=(await pg.screenshot({clip:b})).toString('base64'); return pg.evaluate(async p=>{ const i=new Image(); i.src='data:image/png;base64,'+p; await i.decode(); const c=document.createElement('canvas'); c.width=i.width; c.height=i.height; const q=c.getContext('2d'); q.drawImage(i,0,0); const d=q.getImageData(0,0,i.width,i.height).data; let fat=0,lit=0; for(let k=0;k<d.length;k+=4){ const x=d[k]-d[k+2]; if(x>95&&d[k]-d[k+1]>45) lit++; else if(x>28) fat++; } return {fat,lit}; },p); };
const until=async f=>{ let v; for(let i=0;i<40;i++){ v=await px(); if(f(v)) return v; await pg.waitForTimeout(250); } return v; };
await pg.evaluate(()=>bvDraw()); const mus=await until(v=>v.fat<800); await pg.locator('#bvParts [data-p="fat"]').click(); const fat=await until(v=>v.fat>8000);
ok('the page shows the whole layer, the muscles\' page does not', mus.fat<800&&fat.fat>8000&&fat.lit<200, [mus,fat]);
const read=()=>pg.evaluate(()=>{ const q=[...document.querySelectorAll('#bvAdj input[data-k^="d_"]')]; return {k:q.map(x=>x.dataset.k),v:q.map(x=>+x.value),l:q.map(x=>parseInt(document.getElementById('bvv_'+x.dataset.k).textContent)),t:$('bvFatSum').textContent,a:Object.keys(settings.bodyAdj||{}).length,fit:document.documentElement.scrollWidth<=innerWidth}; });
const slide=(k,v,end)=>pg.evaluate(([k,v,end])=>{ const e=document.getElementById('bva_'+k); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); if(end) e.dispatchEvent(new Event('change',{bubbles:true})); },[k,v,end]), sum=a=>a.reduce((t,x)=>t+x,0);
const r0=await read(); ok('ten sliders, one per place, at the standard and 100% together', r0.k.length===10&&new Set(r0.k).size===10&&sum(r0.v)===100&&r0.t==='100%'&&r0.a===0&&r0.fit, r0);
const seen=[]; for(const v of [9,11,14,10,16]){ await slide('d_m_belly',v); const r=await read(); seen.push([r.v[r.k.indexOf('d_m_belly')]===v,sum(r.v),r.v.join()===r.l.join()]); } const r1=await read(); await slide('d_m_belly',16,true);
ok('while one is dragged the others follow, on the sliders and in the numbers, 100% at every step', seen.every(([a,b,c])=>a&&b===100&&c)&&r1.a===10, seen);
const lit=await until(v=>v.lit>1500); ok('the place being set lights up on the body', lit.lit>1500, lit);
await slide('d_m_belly',8); const r2=await read(); await slide('d_m_belly',8,true); ok('dragged back by the same finger or a new one, the total stays 100%', sum(r2.v)===100, r2.v);
await slide('d_m_belly',14,true); await pg.waitForTimeout(300); const man=await pg.evaluate(()=>fatShares('m').join());
await pg.evaluate(()=>{ settings.sex='female'; renderBodyAdj(); }); const w0=await read(); await slide('d_f_hips',22,true); const w1=await read(); await pg.locator('#bvReset').click(); await pg.waitForTimeout(400); const w2=await read();
ok('a woman has her own shares, and the reset brings back hers and leaves the man\'s', w0.v.join()!==r0.v.join()&&sum(w1.v)===100&&w1.v.includes(22)&&w2.v.join()===w0.v.join()&&await pg.evaluate(m=>fatShares('m').join()===m&&fatStd('m').join()!==m,man), [w0.v,w1.v,w2.v]);
await pg.evaluate(()=>{ settings.sex='male'; settings.bodyAdj={}; renderBodyAdj(); return bvDraw(); }); await pg.locator('#bvViews button[data-y="0"]').click(); await pg.waitForFunction(()=>Math.cos(AV3._state().yaw)>.9999,null,{timeout:30000}).catch(()=>{});
const at=await pg.evaluate(()=>{ const b=$('bvCanvas').getBoundingClientRect(); return [b.left+b.width*.44,b.top+b.height*.6]; }); await pg.mouse.click(...at); await pg.waitForFunction(()=>document.querySelector('#bvAdj .arow.at'),null,{timeout:15000}).catch(()=>{}); await pg.waitForTimeout(900);
const tap=await pg.evaluate(()=>{ const r=document.querySelector('#bvAdj .arow.at'),st=document.querySelector('.bvstage').getBoundingClientRect(),b=r&&r.getBoundingClientRect(); return {k:r&&r.querySelector('input').dataset.k,free:!!b&&b.top>=st.bottom-1&&b.bottom<=innerHeight+1,part:document.querySelector('#bvParts .active').dataset.p}; });
ok('a tap on a thigh finds its slider on the same page, clear of the figure', tap.k==='d_m_thighs'&&tap.free&&tap.part==='fat', tap);
await pg.screenshot({path:'fat.png'});
await pg.evaluate(()=>{ AV3.light(null); settings.avatarSkin=0; AV3.skin(0); }); const solid=await until(v=>v.fat<300&&v.lit<300); await pg.evaluate(()=>{ settings.avatarSkin=100; AV3.skin(1); }); const bare=await until(v=>v.fat<300); ok('a solid skin covers the layer everywhere, and with the skin gone the muscles are bare', solid.fat<300&&bare.fat<300, [solid,bare]);
await pg.evaluate(()=>{ delete settings.avatarSkin; AV3.skin(.6); }); await until(v=>v.fat>8000); await pg.locator('#bvTabs [data-t="mus"]').click(); await pg.waitForTimeout(500); await pg.locator('#bvTabs [data-t="adj"]').click(); await pg.waitForTimeout(300); const back=await until(v=>v.fat>8000); await pg.locator('#bvParts [data-p="frame"]').click(); const off=await until(v=>v.fat<800);
ok('it comes back with its page and goes with it', back.fat>8000&&off.fat<800, [back,off]);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
