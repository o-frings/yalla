# Retargets Quaternius Universal Animation Library clips (CC0) onto MakeHuman's default skeleton (CC0). Both rigs are Y up,
# facing +Z, the character's left at +X. Spine, neck and head take the source bone's world rotation change from its rest
# ("delta"), and so do the collarbones (the two rigs hold them about 25° apart at rest); limbs, hands and feet are matched by direction ("dir"): the target bone turns by the minimal rotation that
# lines its rest direction up with the source's rest direction, then follows the source's change from rest, so the
# T-pose of the source and the A-pose of MakeHuman both land in the same pose. Unmapped bones keep their parent's turn.
import numpy as np, math
from gltf import GLB, qmul, qinv, qrot, qnorm
def qbetween(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); c=np.cross(a,b); d=float(np.dot(a,b))
    if d<-0.9999:
        ax=np.cross(a,[1,0,0]);
        if np.linalg.norm(ax)<1e-6: ax=np.cross(a,[0,1,0])
        ax/=np.linalg.norm(ax); return np.array([ax[0],ax[1],ax[2],0.0])
    return qnorm(np.array([c[0],c[1],c[2],1+d]))
def lr(m):
    out={}
    for k,v in m.items():
        if '.L' in k or k.endswith('_l'):
            out[k]=v; out[k.replace('.L','.R')]=(v[0].replace('.L','.R').replace('_l','_r') if v[0] else v[0],v[1])
        else: out[k]=v
    return out
FING={'1':'thumb','2':'f_index','3':'f_middle','4':'f_ring','5':'f_pinky'}
def map_ual1():
    m={'root':('DEF-hips','delta'),'spine05':('DEF-hips','delta'),'pelvis.L':('DEF-hips','delta'),'spine04':('DEF-spine.001','delta'),'spine03':('DEF-spine.001','delta'),
       'spine02':('DEF-spine.002','delta'),'spine01':('DEF-spine.003','delta'),'neck01':('DEF-neck','delta'),'neck02':('DEF-neck','delta'),'neck03':('DEF-neck','delta'),'head':('DEF-head','delta'),
       'clavicle.L':('DEF-shoulder.L','delta'),'upperarm01.L':('DEF-upper_arm.L','dir'),'lowerarm01.L':('DEF-forearm.L','dir'),'wrist.L':('DEF-hand.L','dir'),
       'upperleg01.L':('DEF-thigh.L','dir'),'lowerleg01.L':('DEF-shin.L','dir'),'foot.L':('DEF-foot.L','dir')}
    for f,s in FING.items():
        for k in '123': m['finger%s-%s.L'%(f,k)]=('DEF-%s.0%s.L'%(s,k),'dir')
    for t in '12345': m['toe%s-1.L'%t]=('DEF-toe.L','dir')
    return lr(m)
UE={'1':'thumb','2':'index','3':'middle','4':'ring','5':'pinky'}
def map_ual2():
    m={'root':('pelvis','delta'),'spine05':('pelvis','delta'),'pelvis.L':('pelvis','delta'),'spine04':('spine_01','delta'),'spine03':('spine_01','delta'),
       'spine02':('spine_02','delta'),'spine01':('spine_03','delta'),'neck01':('neck_01','delta'),'neck02':('neck_01','delta'),'neck03':('neck_01','delta'),'head':('Head','delta'),
       'clavicle.L':('clavicle_l','delta'),'upperarm01.L':('upperarm_l','dir'),'lowerarm01.L':('lowerarm_l','dir'),'wrist.L':('hand_l','dir'),
       'upperleg01.L':('thigh_l','dir'),'lowerleg01.L':('calf_l','dir'),'foot.L':('foot_l','dir')}
    for f,s in UE.items():
        for k in '123': m['finger%s-%s.L'%(f,k)]=('%s_0%s_l'%(s,k),'dir')
    for t in '12345': m['toe%s-1.L'%t]=('ball_l','dir')
    return lr(m)
def src_dir(g,G,i):
    # a bone's direction: toward its first child's head if it has one, else its local +Y
    T,Q,S=G[i]; kids=[c for c in g.nodes[i].get('children',[])]
    for c in kids:
        d=G[c][0]-T
        if np.linalg.norm(d)>1e-4: return d/np.linalg.norm(d)
    return qrot(Q,[0,1,0])
def retarget(glb_path,clip,bones,mapping,fps=30,hipname='DEF-hips'):
    g=GLB(glb_path); G0=g.globals(); ch,dur=g.anim(clip); n=max(2,int(round(float(dur)*fps))+1)
    idx={b['name']:k for k,b in enumerate(bones)}
    drv=[(k,b,mapping[b['name']]) for k,b in enumerate(bones) if b['name'] in mapping and mapping[b['name']][0] in g.name]
    O={}
    for k,b,(s,mode) in drv:
        if mode=='dir':
            dt=b['t']-b['h']; ds=src_dir(g,G0,g.name[s]); O[k]=qbetween(dt,ds)
        else: O[k]=np.array([0,0,0,1.0])
    hip=g.name[hipname]; h0=G0[hip][0]
    frames=[]; trans=[]
    for f in range(n):
        t=min(float(dur),f/fps); G=g.globals(ch,t); row=[]
        for k,b,(s,mode) in drv:
            i=g.name[s]; D=qnorm(qmul(G[i][1],qinv(G0[i][1])))
            if mode=='dir':
                # the change from rest acting on the source's rest direction; for dir bones, also follow the actual direction
                R=qnorm(qmul(D,O[k]))
                dnow=src_dir(g,G,i); dt=b['t']-b['h']; got=qrot(R,dt/np.linalg.norm(dt)); R=qnorm(qmul(qbetween(got,dnow),R))
            else: R=D
            row.append(R)
        frames.append(row); trans.append((G[hip][0]-h0)*100)
    return [k for k,_,_ in drv],frames,trans,float(dur)
