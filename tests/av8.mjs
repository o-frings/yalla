import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x).slice(0,1500)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const r=await s.pg.evaluate(async()=>{ openInfo('Back Squat'); await new Promise(r=>setTimeout(r,300)); const cv=document.querySelector('#infoFig .exfig-cv');
  const names=Object.keys(FIG._of),errs=[],inside=[],open=[],feet=[];let grips=0;
  for(const n of names){ let P=null; try{ const v=FIG._view3(n); await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{fig:{vb:v,yaw:v.yaw,at:()=>P,sample:c=>FIG.pose3(n,c,false)}});
      const o=FIG._of[n],tm=o.tempo||FIG._fam[o.f].tempo,T=tm.reduce((a,b)=>a+b,0);
      for(let i=0;i<6;i++){ P=FIG.pose3(n,T*i/6+.05,false); const f=AV3._fig(0),A=f.all;
        // planted feet (the figure's ankle at the floor) stay where the figure has them, within 1.5 cm (the 3D pose uses the
        // avatar's own arms, so a straight-legged support such as the side plank sits at a slightly different angle). A
        // kneeling leg's ankle stays up off the floor, as far as an ankle bends, up to 7 cm over the flat figure's
        ["L","R"].forEach(sd=>{const g=P.J[sd].leg.an;if(g[1]<9){const a=g.map(x=>x*f.k),b=A["foot_"+sd.toLowerCase()],d=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);kn=P.J[sd].leg.kn;if(d>(kn&&kn[1]<16?7:1.5)) feet.push(n+' '+sd+' '+d.toFixed(1));}});
        // a gripping hand: its fingers and thumb on the handle's surface (r + 0.9 for their half-thickness), none inside
        const hs=f.props.filter(p=>p.grip&&p.k==='cyl');
        ["l","r"].forEach(sd=>{ const W=A["hand_"+sd]; let best=null,bd=1e9; hs.forEach(p=>{if(p.side&&p.side!==sd.toUpperCase()&&p.side!=='B'&&p.side!=='M') return;const ax=[0,1,2].map(k=>p.b[k]-p.a[k]),L=Math.hypot(...ax),u=ax.map(x=>x/L),d=[0,1,2].map(k=>W[k]-p.a[k]),t=d[0]*u[0]+d[1]*u[1]+d[2]*u[2];if(t<-6||t>L+6) return;const dd=Math.hypot(...[0,1,2].map(k=>d[k]-u[k]*t));if(dd<bd){bd=dd;best={p,u};}});
          if(!best||bd>14) return; grips++; const dist=q=>{const d=[0,1,2].map(k=>q[k]-best.p.a[k]),t=d[0]*best.u[0]+d[1]*best.u[1]+d[2]*best.u[2];return Math.hypot(...[0,1,2].map(k=>d[k]-best.u[k]*t));};
          const tips=["index","middle","ring","pinky"].map(g=>dist(A[g+"_04_leaf_"+sd])).concat([dist(A["thumb_04_leaf_"+sd])]),r=best.p.r;
          if(Math.min(...tips)<r+.5) inside.push(n+' '+sd+' '+Math.min(...tips).toFixed(1)+'/'+r.toFixed(1));
          if(Math.max(...tips.slice(0,4))>r+2.6) open.push(n+' '+sd+' '+Math.max(...tips.slice(0,4)).toFixed(1)+'/'+r.toFixed(1)); }); } }
    catch(e){ errs.push(n+': '+String(e)); } }
  const uniq=a=>[...new Set(a.map(x=>x.split(' ').slice(0,-2).join(' ')))];
  return {n:names.length,errs,grips,inside:uniq(inside),open:uniq(open),feet:uniq(feet),insideEx:inside.slice(0,6),openEx:open.slice(0,6),feetEx:feet.slice(0,6)}; });
ok('every exercise poses its avatar without errors ('+r.n+')', r.errs.length===0, r.errs);
ok('gripping hands (checked '+r.grips+' times): no fingertip or thumb inside the handle', r.inside.length===0, {list:r.inside,ex:r.insideEx});
ok('gripping hands: the fingers closed round the handle', r.open.length===0, {list:r.open,ex:r.openEx});
ok('planted feet within 1.5 cm of the figure’s (a kneeling ankle within 7)', r.feet.length===0, {list:r.feet,ex:r.feetEx});
ok('no page errors', s.errs.length===0, s.errs); await s.close();
