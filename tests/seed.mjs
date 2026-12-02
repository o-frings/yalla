export function makeSeed(now){
  let s=12345; const rnd=()=>{ s=(s*1103515245+12345)&0x7fffffff; return s/0x7fffffff; };
  const DAY=86400000;
  const W={A:[["Back Squat",90,6],["Barbell Bench Press",72.5,8],["Seated Row",60,10],["Lateral Raise",10,14]],
           B:[["Romanian Deadlift",100,8],["Overhead Press",45,7],["Lat Pulldown",62.5,10],["Triceps Pushdown",27.5,12]],
           C:[["Leg Press",160,10],["Incline DB Press",26,9],["One-Arm DB Row",32,10],["Incline DB Curl",12,11]]};
  const hist={}, last={}; const order=["A","B","C"]; let k=0;
  for(let wk=12; wk>=0; wk--) for(const off of [0,2,4]){
    const d=now-(wk*7-off+1)*DAY-3600000*(18+Math.floor(rnd()*3)); if(d>now-DAY*0.5) continue;
    const w=order[k++%3], prog=1+0.012*(12-wk);
    for(const [n,w0,r0] of W[w]){ const kg=Math.round((w0*prog*(0.98+rnd()*0.04))*2)/2, r=Math.max(4,r0+Math.round(rnd()*2-1));
      (hist[n]=hist[n]||[]).push({d,w:String(kg),r:String(r),n:2,v:Math.round(kg*r*2)}); last[n]=[{w:String(kg),r:String(r)},{w:String(kg),r:String(Math.max(3,r-1))}]; } }
  const bw=[]; for(let i=84;i>=0;i-=3) bw.push({d:now-i*DAY,kg:Math.round((79.6+i*0.028+(rnd()-.5)*0.6)*10)/10});
  const extlog=[]; for(let i=60;i>=1;i-=6){ const mins=25+Math.floor(rnd()*20), dist=Math.round(mins/5.6*10)/10;
    extlog.push({d:now-i*DAY,kind:"cardio",name:"Running",cat:"cardio",zone:2,mins,vol:mins*30,muscles:["Quads","Hamstrings","Calves","Glutes"],src:"manual",cf:1,dist,pace:Math.round(mins/dist*10)/10}); }
  const settings={ objective:"muscle", focusAreas:["balanced"], name:"Alex", sex:"male", age:31, heightCm:180, bodyfatPct:17, exp:"intermediate",
    goalStart:82, goalTarget:77, sessions:37, timeTotal:37*52, beatTotal:24, sinceDeload:6, theme:"light", activePlanId:"ex-fullbody", pointers:{"ex-fullbody":k%3}, planStartAt:now-90*DAY,
    seenTips:{build:1,dmFriend:1,dmThread:1,editor:1,muscles:1,swipe:1,workout:1}, lastBackupAt:now-2*DAY, msgNotifDismissed:true, msgBackupDismissed:true, baseActivity:"light",
    stars:{v:1,on:true,introSeen:true} };
  return { settings, history:hist, lastsets:last, bodyweight:bw, extlog };
}
