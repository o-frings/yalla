import { boot } from './lib.mjs';
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'});
const NAMES=["Back Squat","Barbell Bench Press","Pull-Up"];
for(const n of NAMES){
  const r=await s.pg.evaluate(async n=>{ try{closeSheet('Info');}catch(_){} openInfo(n); await new Promise(r=>setTimeout(r,300));
    const b=document.querySelector('#infoFig .exfig-3d'); if(b.getAttribute('aria-pressed')!=='true') b.click();
    // the avatar loads its model first: up to 20 s on a slow machine (CI), at least 2.5 s
    await new Promise(r=>setTimeout(r,2500)); for(let w=0;w<70&&!document.getElementById('infoFig').classList.contains('is3d');w++) await new Promise(r=>setTimeout(r,250));
    const host=document.getElementById('infoFig'),out={is3d:host.classList.contains('is3d'),svgHidden:host.querySelector('svg').style.visibility==='hidden',grip:[],feet:[],hand:[]};
    const tm=FIG._of[n].tempo||FIG._fam[FIG._of[n].f].tempo,T=tm.reduce((a,b)=>a+b,0);
    for(let i=0;i<10;i++){const sec=T*i/10,P=FIG.pose3(n,sec,false);
      // freeze the figure at this moment and read the avatar's joints
      const f=await new Promise(res=>{const cur=AV3._fig;res(null);});
      const fs=await (async()=>{ const g=AV3._fig; return null; })();
      out._dummy=0;}
    return out;},n);
  // read the joints by driving the source directly
  const g=await s.pg.evaluate(async n=>{const tm=FIG._of[n].tempo||FIG._fam[FIG._of[n].f].tempo,T=tm.reduce((a,b)=>a+b,0),res={grip:[],tips:[],thumb:[],feet:0,knuck:[]};
    for(let i=0;i<10;i++){const sec=T*i/10,P=FIG.pose3(n,sec,false);
      await AV3.show(document.querySelector('#infoFig .exfig-cv'),avatarBody(),{},()=>{},()=>{},{fig:{vb:FIG._view3(n),yaw:1,at:()=>P,sample:c=>FIG.pose3(n,c,false)}});
      const f=AV3._fig(0);res.err=Math.max(res.err||0,...Object.values(f.gripErr));const A=f.all,bar=f.props.find(p=>p.col==='bar'),ax=[0,1,2].map(i=>bar.b[i]-bar.a[i]),al=Math.hypot(...ax),u=ax.map(x=>x/al);
      const dist=p=>{const d=[0,1,2].map(i=>p[i]-bar.a[i]),t=d[0]*u[0]+d[1]*u[1]+d[2]*u[2];return Math.hypot(...[0,1,2].map(i=>d[i]-u[i]*t));};
      ["l","r"].forEach(sd=>{res.knuck.push(dist(A["middle_01_"+sd]));["index","middle","ring","pinky"].forEach(fg=>{res.tips.push(dist(A[fg+"_04_leaf_"+sd]));res.grip.push(dist(A[fg+"_02_"+sd]));});["thumb_02","thumb_03","thumb_04_leaf"].forEach(t=>res.thumb.push(dist(A[t+"_"+sd])));});
      // planted feet: FIG's ankles (scaled) against the avatar's
      ["L","R"].forEach(sd=>{const a=P.J[sd].leg.an.map(x=>x*f.k),A2=A["foot_"+sd.toLowerCase()];if(P.J[sd].leg.an[1]<12) res.feet=Math.max(res.feet,Math.hypot(a[0]-A2[0],a[1]-A2[1],a[2]-A2[2]));});}
    const mn=a=>Math.round(Math.min(...a)*100)/100,mx=a=>Math.round(Math.max(...a)*100)/100;return {knuck:[mn(res.knuck),mx(res.knuck)],grip:[mn(res.grip),mx(res.grip)],tips:[mn(res.tips),mx(res.tips)],thumb:[mn(res.thumb),mx(res.thumb)],feet:Math.round(res.feet*100)/100,err:Math.round((res.err||0)*100)/100};},n);
  ok(n+' in 3D: the avatar replaces the flat figure', r.is3d&&r.svgHidden, r);
  ok(n+' in 3D: each hand closes round the bar (knuckles 2.4–5.3 cm from its centre: a pressed or carried bar lies over the heel of the palm, fingers and thumb on its 1.4 cm surface, none inside it); planted feet within 1 cm of the figure’s', g.knuck[0]>2.4&&g.knuck[1]<5.3&&g.grip[0]>=2&&g.grip[1]<4.2&&g.tips[0]>=1.6&&g.tips[1]<4.2&&g.thumb[0]>=2.2&&g.thumb[1]<4.5&&g.feet<1, g);
}
const back=await s.pg.evaluate(async()=>{ const b=document.querySelector('#infoFig .exfig-3d'); b.click(); await new Promise(r=>setTimeout(r,200));
  const host=document.getElementById('infoFig'),off={is3d:host.classList.contains('is3d'),svg:host.querySelector('svg').style.visibility,pref:localStorage.getItem('yallaFig3d'),cv:getComputedStyle(host.querySelector('.exfig-cv')).display};
  b.click(); await new Promise(r=>setTimeout(r,1500)); closeSheet('Info'); await new Promise(r=>setTimeout(r,1500));
  return {off,hero:AV3._on(document.querySelector('#ovFig canvas'))};});
ok('3D toggles off to the flat figure (the 3D canvas no longer shows over it) and the choice is remembered', !back.off.is3d&&back.off.svg===''&&back.off.pref==='0'&&back.off.cv==='none', back.off);
ok('closing the sheet hands the avatar back to the page on screen (the home card)', back.hero, back);
// the 3D canvas covers the figure's panel exactly: it does not spill past the card's edge
const fit=await s.pg.evaluate(async()=>{ openInfo('Back Squat'); await new Promise(r=>setTimeout(r,1500)); const f=document.querySelector('#infoFig .exfig-fig').getBoundingClientRect(),c=document.querySelector('#infoFig .exfig-cv').getBoundingClientRect(); closeSheet('Info'); await new Promise(r=>setTimeout(r,800)); return {f:[f.top,f.bottom],c:[c.top,c.bottom]}; });
ok('the 3D view sits inside the figure panel', Math.abs(fit.f[0]-fit.c[0])<1&&Math.abs(fit.f[1]-fit.c[1])<1, fit);
// the press-and-hold preview shows the 3D body too, and gives it back to the home card when it closes
const pk=await s.pg.evaluate(async()=>{ __peek.open('Back Squat'); await new Promise(r=>setTimeout(r,2500)); const h=document.getElementById('peekFig'),o={btn:!!h.querySelector('.exfig-3d'),is3d:h.classList.contains('is3d'),cv:!!h.querySelector('.exfig-cv')};
  __peek.close(); await new Promise(r=>setTimeout(r,1500)); o.hero=AV3._on(document.querySelector('#ovFig canvas')); return o; });
ok('the press-and-hold preview shows the exercise on the 3D body, and closing it hands the body back to the home card', pk.btn&&pk.is3d&&pk.cv&&pk.hero, pk);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
