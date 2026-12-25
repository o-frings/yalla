import { boot } from './lib.mjs';
// Adjust: every muscle and every bone on its own. Each slider moves the skin of its own muscle and little else, a tape
// measurement keeps its girth whatever the muscles do, the bones share the person's height, and each part of the page
// has its own reset
const ok=(n,c,x)=>console.log((c?'PASS ':'FAIL ')+n+(c||x===undefined?'':' :: '+JSON.stringify(x)));
const s=await boot(process.argv[2],{theme:process.argv[3]||'light'}); const pg=s.pg;
const r=await pg.evaluate(async()=>{ const w=ms=>new Promise(r=>setTimeout(r,ms)),mk=g=>'m_'+g.replace(/ /g,'_'),out={},ids=BODY_MUS.flatMap(([,ms])=>ms.map(m=>m[0])),bones=BODY_BONE.flatMap(([,b])=>b.map(x=>x[0]));
  measures.length=0; settings.bodyAdj={}; openInfo('Back Squat'); await w(600); const cv=document.querySelector('#infoFig canvas');
  const at=async(sex,adj)=>{ settings.sex=sex; settings.bodyAdj=adj; await AV3.show(cv,avatarBody(),{},()=>{},()=>{},{}); return {q:AV3._rest(),m:AV3._measure(),armx:AV3._armx(),H:AV3._span()}; };
  // how far the skin moves for a setting, in cm, and how much of it moves
  const diff=(a,b)=>{ let mx=0,n=0; for(let i=0;i<a.length;i+=3){ const d=Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2]); if(d>mx) mx=d; if(d>.3) n++; } return {mx:+mx.toFixed(2),n}; };
  out.n=ids.length; out.uniq=new Set(ids).size; out.mus={}; out.armx={};
  for(const sex of ['male','female']){ const o=await at(sex,{}); for(const id of ids){ const u=await at(sex,{[mk(id)]:1}),d=await at(sex,{[mk(id)]:-1}); out.mus[sex+' '+id]=[diff(u.q,o.q),diff(d.q,o.q)]; if(d.armx>o.armx+1e-6) out.armx[sex+' '+id]=d.armx; } }
  // the whole group's old setting equals each of its muscles set alike
  { const g=await at('male',{m_Triceps:.6}),e=await at('male',{m_Triceps_Long_Head:.6,m_Triceps_Lateral_Head:.6,m_Triceps_Medial_Head:.6}); out.same=diff(g.q,e.q).mx; }
  // the bones: the measured joints
  const len=(a,b)=>{ const p=AV3._joint(a),q=AV3._joint(b); return Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]); }, X=n=>Math.abs(AV3._joint(n)[0]);
  const L={torso:()=>len('pelvis','neck_01'),neck:()=>len('neck_01','Head'),uarm:()=>len('upperarm_l','lowerarm_l'),farm:()=>len('lowerarm_l','hand_l'),hand:()=>len('hand_l','middle_03_l'),thigh:()=>len('thigh_l','calf_l'),shin:()=>len('calf_l','foot_l'),foot:()=>len('foot_l','ball_l'),shoulders:()=>X('upperarm_l'),pelvis:()=>X('thigh_l')};
  out.bone={}; out.H=[]; const b0=await at('male',{}); const base=Object.fromEntries(Object.keys(L).map(k=>[k,L[k]()]));
  for(const k of bones){ const key=k==='shoulders'?k:'b_'+k,v=[]; for(const x of [-1,1]){ const u=await at('male',{[key]:x}); out.H.push(+(u.H[1]-u.H[0]).toFixed(1)); v.push(L[k]?+(L[k]()/base[k]).toFixed(3):diff(u.q,b0.q).mx); } out.bone[k]=v; }
  out.H0=+(b0.H[1]-b0.H[0]).toFixed(1);
  // a taped arm and waist keep their girth with the muscles there at either end
  measures.push({d:Date.now(),site:'arm',v:34},{d:Date.now(),site:'waist',v:86}); out.tape=[];
  for(const x of [-1,1]){ const u=await at('male',{m_Biceps_Brachii:x,m_Triceps_Lateral_Head:x,m_Abs:x,m_Obliques:x}); out.tape.push([+u.m.arm.toFixed(1),+u.m.waist.toFixed(1)]); }
  measures.length=0; settings.sex='male'; settings.bodyAdj={}; return out; });
ok('there are at least 35 muscles, each with its own name', r.n>=35&&r.uniq===r.n, [r.n,r.uniq]);
{ const bad=Object.entries(r.mus).filter(([,[u,d]])=>!(u.mx>=.7&&u.mx<=4&&d.mx>=.6&&d.mx<=4)); ok('every muscle slider moves its skin by 0.7 to 4 cm at the ends (man and woman)', !bad.length, bad); }
{ const bad=Object.entries(r.mus).filter(([,[u]])=>u.n>1200); ok('each touches only its own part of the body', !bad.length, bad); }
ok('no smaller muscle pushes the arms out', !Object.keys(r.armx).length, r.armx);
ok('a group set in an older version looks the same as each of its muscles set alike', r.same<.01, r.same);
{ const w=Object.entries(r.bone),bad=w.filter(([k,[d,u]])=>['ribs','elbow','wrist','knee','ankle'].includes(k)?!(d>.15&&u>.15):!(d<.985&&u>1.015&&d>.85&&u<1.15)); ok('every bone slider changes its own length, breadth or joint (1.5 to 15% either way)', !bad.length, bad.length?bad:r.bone); }
ok('the height stays the same with every bone setting', r.H.every(h=>Math.abs(h-r.H0)<.3), [r.H0,...r.H]);
ok('a taped arm (34 cm) and waist (86 cm) keep their girth whatever the muscles do (within 0.6 cm)', r.tape.every(([a,w])=>Math.abs(a-34)<.6&&Math.abs(w-86)<.6), r.tape);
// the page: three parts, the lit muscle, a tap on the body, and a reset for each part alone
await pg.evaluate(()=>{ closeSheet('Info'); showTab('me'); openBodyView(null,'adj'); }); await pg.waitForTimeout(900);
const parts=await pg.evaluate(()=>[...document.querySelectorAll('#bvParts .s')].map(x=>x.textContent)); ok('Adjust has three parts', parts.join('|')==='Muscles|Fat & skin|Frame', parts);
// nothing is set in two places: whatever is split, every muscle and every bone has exactly one slider on the page, no slider
// says the same as another (the torso is what the legs leave), and body fat, its ten places and the skin's transparency have the only others
const once=await pg.evaluate(()=>{ const q=x=>[...document.querySelectorAll('#bvAdj '+x)],go=p=>document.querySelector('#bvParts [data-p="'+p+'"]').click(),covers=()=>q('input.rng').flatMap(i=>{ const it=bvItem(i.dataset.k); return it?it.subs.map(s=>s.k):[i.dataset.k]; }).filter(k=>k!=='height').sort().join(),
    M=BODY_MUS.flatMap(([,ms])=>ms.map(m=>'m_'+m[0].replace(/ /g,'_'))).sort().join(),B=['shoulders'].concat(BODY_BONE.flatMap(([,b])=>b.map(x=>x[0])).filter(k=>k!=='shoulders'&&k!=='torso').map(k=>'b_'+k)).sort().join(),out={}; settings.bodyAdj={};
  go('mus'); renderBodyAdj(); out.one=[q('input.rng').length,covers()===M]; q('[data-split="x_all"]')[0].click(); out.groups=[q('input.rng').length,covers()===M]; for(let i=0;i<40;i++){ const b=q('[data-split][aria-expanded="false"]')[0]; if(!b) break; b.click(); } out.single=[q('input.rng').length,covers()===M];
  for(let i=0;i<40;i++){ const b=q('.agrp [data-split]')[0]; if(!b) break; b.click(); } go('fat'); out.fat=covers(); out.want=FAT_DEPOTS.map(d=>'d_m_'+d[0]).concat('fat','skin').sort().join(); go('frame'); out.frame=[q('input.rng').length,covers()===B]; for(let i=0;i<9;i++){ const b=q('[data-split][aria-expanded="false"]')[0]; if(!b) break; b.click(); } out.bones=[q('input.rng').length,covers()===B]; return out; });
ok('every muscle and every bone has exactly one slider, however far the groups are split', once.one.join()==='1,true'&&once.groups.join()==='13,true'&&once.single.join()==='35,true'&&once.fat===once.want&&once.frame.join()==='9,true'&&once.bones[1], once);
// all muscles together make the whole body more or less muscular the measured way, and none of the three parts moves another's
const sep=await pg.evaluate(()=>{ const at=a=>{ settings.bodyAdj=a; return avatarBody(); },all=v=>Object.fromEntries(BV_ALL.subs.map(s=>[s.k,v])),o=at({}),u=at(all(1)),d=at(all(-1)),x=at(Object.assign(all(.6),{m_Soleus:1})),f=at({fat:25}); settings.bodyAdj={};
  return {arm:[d.cm.arm,o.cm.arm,u.cm.arm],msz:Object.keys(u.msz).length,odd:x.msz,fat:[d.est.fat,o.est.fat,u.est.fat],sit:[d.cm.sit,o.cm.sit,u.cm.sit,f.cm.sit],mus:[o.est.muscle,f.est.muscle]}; });
ok('one slider for all: the whole body grows or shrinks and only a muscle that differs is shaped alone', sep.arm[0]<sep.arm[1]-1.5&&sep.arm[2]>sep.arm[1]+3&&sep.msz===0&&JSON.stringify(sep.odd)==='{"Soleus":0.4}', sep);
ok('muscles leave the body fat and the frame alone, body fat leaves the muscles and the frame', new Set(sep.fat).size===1&&new Set(sep.sit).size===1&&sep.mus[0]===sep.mus[1], sep);
// what the earlier menu had set keeps the body as it was: a torso length becomes the legs'
const tidy=await pg.evaluate(()=>{ settings.bodyAdj={b_torso:.6}; const a=avatarBody().cm; renderBodyAdj(); const b=avatarBody().cm,k=Object.keys(settings.bodyAdj); settings.bodyAdj={}; renderBodyAdj(); return {d:Math.max(...['sit','knee','chest','arm','span'].map(x=>Math.abs(a[x]-b[x]))),k}; });
ok('a torso length from the earlier menu becomes the legs\' and the body stays the same', tidy.d<.3&&tidy.k.join()==='b_thigh,b_shin', tidy);
const set=(k,v)=>pg.evaluate(([k,v])=>{ const e=document.getElementById('bva_'+k); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); },[k,v]);
await pg.locator('#bvParts [data-p="frame"]').click(); await pg.waitForTimeout(200); await set('b_thigh',.5);
await pg.locator('#bvParts [data-p="mus"]').click(); await pg.waitForTimeout(200); await pg.locator('[data-split="x_lower_legs"]').click(); await set('m_Soleus',.5); await pg.waitForTimeout(300);
ok('settings from two parts are kept side by side', await pg.evaluate(()=>settings.bodyAdj.b_thigh===.5&&settings.bodyAdj.m_Soleus===.5));
await pg.screenshot({path:'bodyedit-'+(process.argv[3]||'light')+'.png'});
await pg.locator('#bvReset').click(); await pg.waitForTimeout(400);
ok('resetting the muscles leaves the bones', await pg.evaluate(()=>settings.bodyAdj.b_thigh===.5&&settings.bodyAdj.m_Soleus==null), await pg.evaluate(()=>settings.bodyAdj));
await pg.locator('#bvViews button[data-y="0"]').click(); await pg.waitForTimeout(1200); await pg.waitForFunction(()=>Math.cos(AV3._state().yaw)>.9999,null,{timeout:30000}).catch(()=>{});   // the turn takes longer on a slow machine
const jump=await pg.evaluate(async()=>{ const c=$('bvCanvas'),b=c.getBoundingClientRect(); let hit=null; for(let y=.2;y<.4&&!hit;y+=.01) for(let x=.4;x<.6&&!hit;x+=.02){ const g=AV3._pickAt(b.width*x,b.height*y); const in2=[[0,-.02],[0,.02],[-.02,0],[.02,0]].every(([p,q])=>{ const k=AV3._pickAt(b.width*(x+p),b.height*(y+q)); return k>0&&AV3.NAMES[k]==='Chest'; }); if(g>0&&AV3.NAMES[g]==='Chest'&&in2) hit=   // (inside the muscle, 2% from its edge on every side: the body breathes and sways between the look-up and the tap)
      [b.left+b.width*x,b.top+b.height*y]; } return hit; });
if(jump) await pg.mouse.click(jump[0],jump[1]); await pg.waitForTimeout(500);
ok('a tap on the chest jumps to the chest slider', !!jump&&await pg.evaluate(()=>/^x_chest$/.test((document.querySelector('#bvAdj .arow.at input')||{dataset:{}}).dataset.k||'')), jump);
{ const off=await pg.evaluate(()=>{ const c=$('bvCanvas'),b=c.getBoundingClientRect(),all=BODY_MUS.flatMap(([,ms])=>ms),bad=[]; let n=0; for(let y=.05;y<.98;y+=.01) for(let x=.2;x<.8;x+=.02){ const g=AV3._pickAt(b.width*x,b.height*y),G=g>0&&AV3.NAMES[g]; if(!G||!all.some(m=>m[3]===G)) continue; n++; const id=bvHead(G),m=all.find(m=>m[0]===id); if(!m||m[3]!==G) bad.push([G,id]); } return {n,bad}; });
  ok('every tap leads to a muscle of the group under the finger, at its edges too', off.n>200&&!off.bad.length, off); }
// a slider dragged while the body stands, shifts its weight or poses: the hips, knees and feet never jump
const jumps=await pg.evaluate(async()=>{ const bi=AV3._info().bi,J=['pelvis','thigh_l','calf_l','calf_r','foot_l','foot_r','ball_l','ball_r'],X=()=>{ const o=AV3._sim(1/60,1/60)[0].X; return J.map(j=>o[bi[j]].slice()); },far=(a,b)=>Math.max(...a.map((p,i)=>Math.hypot(...p.map((v,c)=>v-b[i][c])))),out={}; AV3._freeze(true);
  for(const key of ['b_torso','b_thigh']) for(const start of ['stand','weight on one leg','pose']){ settings.bodyAdj={}; if(start!=='stand'){ await AV3.show($('bvCanvas'),avatarBody(),{},()=>{},()=>{},{}); if(start==='pose'){ AV3._startPose('frontDoubleBiceps'); AV3._sim(2.2,1/30); } else for(let i=0;i<200&&Math.abs(AV3._idle().w)<.9;i++) AV3._sim(.1,1/30); }
    await bvDraw(); let a=X(),mx=0; for(let v=.05;v<=1.001;v+=.05){ settings.bodyAdj={[key]:+v.toFixed(2)}; await bvDraw(); const b=X(); mx=Math.max(mx,far(a,b)); a=b; } AV3._sim(5,1/30); out[key+', '+start]=[+mx.toFixed(2),+Math.abs(AV3._idle().w).toFixed(2),!!AV3._idle().pose]; }
  settings.bodyAdj={}; AV3._freeze(false); await bvDraw(); return out; });
ok('dragging a length slider never makes the legs jump (under 1.5 cm a step), and the body then stands evenly', Object.values(jumps).every(([m,w,p])=>m<1.5&&w<.02&&!p), jumps);
ok('no page errors', s.errs.length===0, s.errs); await s.close();
