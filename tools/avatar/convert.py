# Packs Yalla's 3D avatar into avatar.bin.gz: Quaternius's male and female mannequins (CC0 1.0, quaternius.com,
# shipped with the Universal Animation Library 2) and the reaction clips from the Universal Animation Library 1 and 2
# (CC0 1.0). Both mannequins share one 65-bone rig. Per model: positions (cm, y up, z forward), triangles, which part a
# vertex is on (the body or a joint ring), its four strongest bones and weights, and the muscle colouring (see regions). Clips are stored
# as each bone's world turn from the rest pose per frame (the app turns them into parent-relative turns); clips from
# library 1 (a Rigify rig with other bone names) are mapped onto this rig by name and carried over the same way.
# Usage: sh fetch.sh SRC && python3 -m venv v && v/bin/pip install numpy && v/bin/python convert.py SRC ../../avatar.bin.gz
# (then bump ?v= in AV3's SRC in app.js)
import json, struct, sys, os, re, math, gzip
import numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from gltf import GLB, qmul, qinv, qrot, qnorm
SRC=sys.argv[1]; OUT=sys.argv[2]
M_GLB=os.path.join(SRC,'ual2.glb'); F_GLB=os.path.join(SRC,'mannequin_f.glb'); U1=os.path.join(SRC,'ual1.glb')
REG={'Chest':1,'Shoulders':2,'Biceps':3,'Triceps':4,'Core':5,'Back':6,'Glutes':7,'Quads':8,'Hamstrings':9,'Calves':10,'Forearms':11,'Lower Back':12}

def model(path):
    g=GLB(path); G=g.globals(); sk=g.j['skins'][0]; J=sk['joints']
    # bones in parent-first order (the skin's joint list), each with its parent and rest head
    order=[]; seen=set()
    def visit(ni):
        if ni in seen: return
        if ni in g.parent and g.parent[ni] in J: visit(g.parent[ni])
        seen.add(ni); order.append(ni)
    for ni in J: visit(ni)
    idx={ni:k for k,ni in enumerate(order)}; skin2ord=[idx[ni] for ni in J]
    bones=[{'name':g.nodes[ni].get('name'),'parent':idx.get(g.parent.get(ni),-1),'h':[round(float(c)*100,3) for c in G[ni][0]]} for ni in order]
    pos=[];tri=[];part=[];jt=[];wt=[];nrm=[]
    mesh=[n for n in g.nodes if 'mesh' in n][0]; m=g.j['meshes'][mesh['mesh']]
    for pr in m['primitives']:
        base=len(pos)//3; a=pr['attributes']
        P=g.acc(a['POSITION'])*100; Nn=g.acc(a['NORMAL']); Jo=g.acc(a['JOINTS_0']); Wo=g.acc(a['WEIGHTS_0'])
        if Wo.dtype!=np.float32: Wo=Wo.astype(np.float32)/(255 if Wo.dtype==np.uint8 else 65535)
        I=g.acc(pr['indices']).astype(int)
        mat=g.j['materials'][pr['material']]['name'] if 'material' in pr else ''
        joint=1 if re.search('Joint',mat,re.I) else 0
        for v in range(len(P)):
            pos+=[float(x) for x in P[v]]; nrm.append(Nn[v]); part.append(joint)
            w=[(float(Wo[v][k]),skin2ord[int(Jo[v][k])]) for k in range(4)]; w.sort(reverse=True); tot=sum(x for x,_ in w) or 1
            q=[round(255*x/tot) for x,_ in w]; q[0]+=255-sum(q); jt+=[b if q[k] else 0 for k,(_,b) in enumerate(w)]; wt+=q
        tri+=[int(i)+base for i in I]
    return {'bones':bones,'pos':pos,'tri':tri,'part':part,'jt':jt,'wt':wt,'nrm':nrm,'g':g,'G':G,'order':order}

def regions(md):
    # the muscle colouring, drawn with smooth borders: each triangle names the four regions that can meet on it
    # (front-upper, front-lower, back-upper, back-lower) and each of its corners carries two values, t (how far to the
    # front: + front, − back) and s (how far up or along: + upper, − lower); the GPU picks the colour per pixel from those
    # two values, so the borders run as smooth curves across the faces. Which regions and which values depend on the body
    # part the triangle is on (its corners' strongest bone); the head, hands and feet stay plain.
    B=md['bones']; name=[b['name'] for b in B]; bi={n:k for k,n in enumerate(name)}
    H=lambda n: np.array(B[bi[n]]['h'])
    P=np.array(md['pos']).reshape(-1,3); N=np.array(md['nrm']); T=np.array(md['tri']).reshape(-1,3)
    hipY=H('thigh_l')[1]; chestY=H('spine_03')[1]; neckY=H('neck_01')[1]; R=REG
    from collections import Counter
    quads=[]; st=[]
    for f,(a,b_,c) in enumerate(T):
        b=name[Counter([md['jt'][4*a],md['jt'][4*b_],md['jt'][4*c]]).most_common(1)[0][0]]
        q=(0,0,0,0); rule=None   # joint rings get the colouring of the part they sit on (the app draws them a shade darker)
        if True:
            if b.startswith('upperarm'): q=(R['Biceps'],R['Shoulders'],R['Triceps'],R['Shoulders']); rule='arm'
            elif b.startswith('lowerarm'): q=(R['Forearms'],)*4; rule='flat'
            elif b.startswith('clavicle'): q=(R['Shoulders'],R['Chest'],R['Shoulders'],R['Back']); rule='clav'
            elif b=='spine_03': q=(R['Chest'],0,R['Back'],R['Back']); rule='chest'
            elif b=='spine_02': q=(R['Chest'],R['Core'],R['Back'],R['Back']); rule='mid'
            elif b=='spine_01': q=(R['Core'],R['Core'],R['Lower Back'],R['Lower Back']); rule='low'
            elif b=='pelvis' or b.startswith('thigh') or b.startswith('calf'):
                # two zones that agree where they meet (mid-thigh: quads in front, hamstrings behind), so the switch between
                # them cannot show: above, the hip (core over quads in front, glutes over hamstrings behind, the crease
                # with no seam); below, the knee (quads over plain shin in front, hamstrings over calves behind)
                sd_='l' if (P[a][0]+P[b_][0]+P[c][0])>=0 else 'r'; kn=H('calf_'+sd_)[1]; mid=(kn+H('thigh_'+sd_)[1])/2
                if (P[a][1]+P[b_][1]+P[c][1])/3>mid: q=(R['Core'],R['Quads'],R['Glutes'],R['Hamstrings']); rule='hip'
                else: q=(R['Quads'],0,R['Hamstrings'],R['Calves']); rule='knee'
        quads.append(q)
        for v in (a,b_,c):
            p=P[v]; nz=float(N[v][2]); x=float(p[0]); y=float(p[1]); side='l' if x>=0 else 'r'
            t=nz; s_=1.0
            if rule=='arm':
                S=H('upperarm_'+side); E=H('lowerarm_'+side); s_=float(np.dot(p-S,E-S)/np.dot(E-S,E-S))-.32
            elif rule=='clav': s_=abs(x)-(abs(H('upperarm_'+side)[0])-5)
            elif rule=='chest': t=nz-.25; s_=(neckY-6)-y
            elif rule=='mid': t=nz-.25; s_=y-(chestY-2)
            elif rule=='low': t=nz+.25
            elif rule=='hip':   # in front the hip crease 2 above the hip joint, behind the gluteal fold 12 below it, blended round the side
                fr=min(1,max(0,(nz+.3)/.6)); fr=fr*fr*(3-2*fr); s_=y-((hipY+2)*fr+(hipY-12)*(1-fr))
            elif rule=='knee': s_=y-(H('calf_'+side)[1]+1)
            st+=[max(-30000,min(30000,round(s_*100))),max(-30000,min(30000,round(t*1000)))]
    return quads,st

def clip_delta(g,name,bone_names,rename=None,fps=30):
    # each bone's world turn from rest per frame, and the pelvis's travel (cm)
    G0=g.globals(); ch,dur=g.anim(name); nf=max(2,int(round(float(dur)*fps))+1)
    src={ (rename or {}).get(nm,nm):i for nm,i in g.name.items() }
    drv=[k for k,nm in enumerate(bone_names) if nm in src]
    pel=src.get('pelvis'); q=[]; tr=[]
    for f in range(nf):
        G=g.globals(ch,min(float(dur),f/fps))
        for k in drv:
            i=src[bone_names[k]]; q.append(qnorm(qmul(G[i][1],qinv(G0[i][1]))))
        tr.append((G[pel][0]-G0[pel][0])*100)
    return drv,np.array(q),np.array(tr),float(dur),nf

def ual1_names():
    m={'DEF-hips':'pelvis','DEF-spine.001':'spine_01','DEF-spine.002':'spine_02','DEF-spine.003':'spine_03','DEF-neck':'neck_01','DEF-head':'Head'}
    for s,t in (('L','l'),('R','r')):
        m.update({f'DEF-shoulder.{s}':f'clavicle_{t}',f'DEF-upper_arm.{s}':f'upperarm_{t}',f'DEF-forearm.{s}':f'lowerarm_{t}',f'DEF-hand.{s}':f'hand_{t}',
                  f'DEF-thigh.{s}':f'thigh_{t}',f'DEF-shin.{s}':f'calf_{t}',f'DEF-foot.{s}':f'foot_{t}',f'DEF-toe.{s}':f'ball_{t}'})
        for a,b in (('f_index','index'),('f_middle','middle'),('f_ring','ring'),('f_pinky','pinky'),('thumb','thumb')):
            for k in '123': m[f'DEF-{a}.0{k}.{s}']=f'{b}_0{k}_{t}'
    return m

M=model(M_GLB); F=model(F_GLB)
assert [b['name'] for b in M['bones']]==[b['name'] for b in F['bones']], 'the two mannequins must share the rig'
names=[b['name'] for b in M['bones']]
M['q'],M['st']=regions(M); F['q'],F['st']=regions(F)
CLIPS=[(M['g'],'Yes',None,'yes'),(M['g'],'Idle_No_Loop',None,'no'),(GLB(U1),'Idle_Loop',ual1_names(),'idle'),(GLB(U1),'Hit_Chest',ual1_names(),'hitChest'),(GLB(U1),'Hit_Head',ual1_names(),'hitHead')]
blobs=[]
def add(b):
    b=b+b'\0'*((4-len(b)%4)%4); blobs.append(b); return sum(len(x) for x in blobs[:-1])
mods={}
for key,md in (('m',M),('f',F)):
    n=len(md['part']); print(key,'vertices',n,'triangles',len(md['tri'])//3)
    mods[key]={'n':n,'tris':len(md['tri'])//3,'bones':md['bones'],
      'pos':add(struct.pack('<%df'%len(md['pos']),*md['pos'])),'tri':add(struct.pack('<%dH'%len(md['tri']),*md['tri'])),
      'part':add(bytes(md['part'])),'jt':add(bytes(md['jt'])),'wt':add(bytes(md['wt'])),'quad':add(bytes([r for q in md['q'] for r in q])),'st':add(struct.pack('<%dh'%len(md['st']),*md['st']))}
clips=[]
for g,nm,ren,key in CLIPS:
    drv,q,tr,dur,nf=clip_delta(g,nm,names,ren)
    clips.append({'name':key,'src':nm,'fps':30,'frames':nf,'dur':round(dur,3),'bones':drv,
      'q':add(np.round(np.clip(q.reshape(-1),-1,1)*32767).astype('<i2').tobytes()),'tr':add(np.array(tr,dtype='<f4').reshape(-1).tobytes())})
    print('clip',key,nf,'frames',len(drv),'bones')
hdr=json.dumps({'v':4,'names':names,'models':mods,'clips':clips,'regions':REG,
  'source':'Quaternius mannequins and Universal Animation Library 1 and 2 (CC0 1.0), quaternius.com'},separators=(',',':')).encode()
hdr+=b' '*((4-(len(hdr)+4)%4)%4)
out=struct.pack('<I',len(hdr))+hdr+b''.join(blobs); gz=gzip.compress(out,9,mtime=0); open(OUT,'wb').write(gz)
print(OUT,len(out),'bytes; gzipped',len(gz))
from collections import Counter
for key,md in (('m',M),('f',F)): print(key,'faces by front-upper region',sorted(Counter(q[0] for q in md['q']).items()))
