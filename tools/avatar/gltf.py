# minimal glTF (.glb or .gltf with its .bin) reader: node hierarchy, rest TRS, skins, animations sampled to global rotations/positions
import json,struct,math,os
import numpy as np
def qmul(a,b):
    x1,y1,z1,w1=a; x2,y2,z2,w2=b
    return np.array([w1*x2+x1*w2+y1*z2-z1*y2, w1*y2-x1*z2+y1*w2+z1*x2, w1*z2+x1*y2-y1*x2+z1*w2, w1*w2-x1*x2-y1*y2-z1*z2])
def qinv(q): return np.array([-q[0],-q[1],-q[2],q[3]])/np.dot(q,q)
def qrot(q,v):
    p=np.array([v[0],v[1],v[2],0.0]); r=qmul(qmul(q,p),qinv(q)); return r[:3]
def qnorm(q): return q/np.linalg.norm(q)
def slerp(a,b,t):
    d=np.dot(a,b)
    if d<0: b=-b; d=-d
    if d>.9995: return qnorm(a+(b-a)*t)
    th=math.acos(d); return (math.sin((1-t)*th)*a+math.sin(t*th)*b)/math.sin(th)
class GLB:
    def __init__(s,path):
        if path.lower().endswith('.gltf'):
            # a .gltf (JSON) with its buffer in a .bin beside it
            s.j=json.load(open(path)); s.bin=open(os.path.join(os.path.dirname(path),s.j['buffers'][0]['uri']),'rb').read()
        else:
            b=open(path,'rb').read(); L=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+L]); o=20+L
            L2=struct.unpack('<I',b[o:o+4])[0]; s.bin=b[o+8:o+8+L2]
        s.nodes=s.j['nodes']; s.parent={}
        for i,n in enumerate(s.nodes):
            for c in n.get('children',[]): s.parent[c]=i
        s.name={n.get('name'):i for i,n in enumerate(s.nodes)}
    def acc(s,i):
        a=s.j['accessors'][i]; bv=s.j['bufferViews'][a['bufferView']]; n={'SCALAR':1,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
        dt={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8}[a['componentType']]
        off=bv.get('byteOffset',0)+a.get('byteOffset',0); cnt=a['count']
        return np.frombuffer(s.bin,dtype=dt,count=cnt*n,offset=off).reshape(cnt,n) if n>1 else np.frombuffer(s.bin,dtype=dt,count=cnt,offset=off)
    def rest(s,i):
        n=s.nodes[i]; return np.array(n.get('translation',[0,0,0]),float),np.array(n.get('rotation',[0,0,0,1]),float),np.array(n.get('scale',[1,1,1]),float)
    def anim(s,name):
        a=[x for x in s.j['animations'] if x.get('name')==name][0]; ch={}
        for c in a['channels']:
            smp=a['samplers'][c['sampler']]; ch[(c['target']['node'],c['target']['path'])]=(s.acc(smp['input']),s.acc(smp['output']))
        dur=max(v[0][-1] for v in ch.values()); return ch,dur
    def local_at(s,ch,i,t):
        T,Rq,S=s.rest(i)
        def samp(path,dflt):
            if (i,path) not in ch: return dflt
            ts,vs=ch[(i,path)]
            if t<=ts[0]: return np.array(vs[0],float)
            if t>=ts[-1]: return np.array(vs[-1],float)
            k=np.searchsorted(ts,t)-1; u=(t-ts[k])/(ts[k+1]-ts[k])
            return slerp(np.array(vs[k],float),np.array(vs[k+1],float),u) if path=='rotation' else np.array(vs[k],float)*(1-u)+np.array(vs[k+1],float)*u
        return samp('translation',T),qnorm(samp('rotation',Rq)),samp('scale',S)
    def globals(s,ch=None,t=0):
        G={}
        def g(i):
            if i in G: return G[i]
            T,Q,S=s.local_at(ch,i,t) if ch is not None else s.rest(i)
            if i in s.parent:
                pT,pQ,pS=g(s.parent[i]); G[i]=(pT+qrot(pQ,T*pS),qnorm(qmul(pQ,Q)),pS*S)
            else: G[i]=(T,Q,S)
            return G[i]
        for i in range(len(s.nodes)): g(i)
        return G
