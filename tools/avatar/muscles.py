# Adds the muscle layer to avatar.bin.gz: every superficial muscle as a sheet of fascicles laid on the two bodies.
# A muscle is given by a few of its fibres, side by side, each from origin to insertion through points on the skin of the
# rest pose (arms out, palms down). Points: ('t',angle,y) trunk, round its axis; ('f',x,y) / ('b',x,y) trunk, from the front
# / the back; ('a',t,angle) arm, t 0 the shoulder, 1 the elbow, 2 the wrist; ('l',angle,y) leg. Angles: trunk and leg 0
# the front, 90 the outside, 180 the back, 270 the inside; arm 0 the front, 90 up (the outside when it hangs), 180 the back,
# 270 down. Heights and widths are the man's, in cm; the woman's follow by her own landmarks.
# Past a muscle's edge c and l run straight on, so its border can be drawn inside a triangle.
# For every point of the drawn mesh (the vertices, then the middles of the edges, in the app's order) near a muscle the
# file holds (read off the rest pose and, for the larger part, off the standing body in hang.bin): c, the place across the fibres (0…1 inside), l, the place along them (0 origin … 1 insertion), the muscle's
# width there in cm, and how clearly it shows (less under the breast). The app's shader draws the fibres from these.
# Usage: python3 muscles.py ../../avatar.bin.gz   (numpy and scipy; rewrites the file, then bump ?v= in AV3's SRC)
import sys,os,json,struct,gzip
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
F=sys.argv[1]; raw=gzip.open(F).read(); hl=struct.unpack('<I',raw[:4])[0]; H=json.loads(raw[4:4+hl]); body=raw[4+hl:]
if 'mus' in H: body=body[:H['mus']['at']]; del H['mus']

t=lambda *a:('t',)+a
f=lambda *a:('f',)+a
b=lambda *a:('b',)+a
a=lambda *q:('a',)+q
l=lambda *q:('l',)+q
# name, group (the app's muscle map; '' none), single muscle, look {tendon at the origin / insertion as a share of the
# length, pen: fibres' slant toward a middle tendon}, fibres. In drawing order, the deep ones first
M=[]
def mus(name,grp,head,look,*fib): M.append((name,grp,head,look,fib))
# back
mus('latissimus','Lats','',dict(o=.16,i=.06),
    [b(.8,127.5),b(9,132),b(16.5,135.5),a(.1,222)],[b(1.2,119),b(8.5,124.5),b(15.5,131),a(.1,245)],
    [b(4,110.5),b(10,117.5),t(110,126.5),a(.1,268)],[b(8.5,104.8),t(121,113),t(100,123),t(90,131),a(.1,288)])
mus('teres major','Lats','',dict(o=.05,i=.1),[b(9.2,130.8),b(15,133.2),b(19.3,137.2)],[b(9,133.4),b(14.8,136),b(19.2,139.5)],[b(9.2,136),b(15,138.8),b(19.2,142)])
mus('rhomboids','Upper Back','Middle Traps',dict(o=.05,i=.02),[b(1.2,146),b(4,143),b(8.6,140)],[b(1,139),b(4.4,134),b(9.8,129)])
mus('infraspinatus','Upper Back','Rotator Cuff',dict(o=.05,i=.2),[b(7.2,146.8),b(13,147.5),b(19,148.4)],[b(7.6,141.8),b(13,144),b(19,146.8)],[b(8.8,136.4),b(14,140.2),b(19,144.8)])
mus('thoracolumbar fascia','','',dict(ten=1),[b(.2,121),b(.2,108),b(.2,94)],[b(4,118),b(6,108),b(3,95.5)],[b(6.5,113.5),b(9.5,106),b(5.6,99.5)])
mus('erector spinae','Lower Back','',dict(o=.12,i=.1),[b(1,95.5),b(1,106),b(1,117),b(1,123)],[b(2.2,96.5),b(3.3,106),b(3,117),b(1.8,123.5)],[b(3.6,98.5),b(6.2,106),b(5.2,116),b(2.6,124)])
mus('lower trapezius','Upper Back','Lower Traps',dict(o=.06,i=.12),[b(.3,142.5),b(5,144),b(10.5,147)],[b(.3,132.5),b(4.6,138.2),b(9.4,144.6)],[b(.3,120.5),b(4.2,131),b(8,142)])
mus('middle trapezius','Upper Back','Middle Traps',dict(o=.14,i=.06),[b(.3,153),b(7,150.4),b(15.5,150)],[b(.3,148),b(7,147.6),b(14,148.6)],[b(.3,142.5),b(5,144),b(10.5,147)])
mus('upper trapezius','Upper Back','Upper Traps',dict(o=.06,i=.06),[b(2.6,163.5),t(122,158.5),t(98,154.4),t(84,152.4)],[b(1.6,162),b(5,156.8),b(10,153.2),b(15.4,152)],[b(.4,158),b(5,153.8),b(10,151.6),b(15.6,151)],[b(.3,153),b(7,150.4),b(15.5,150)])
# neck
mus('neck side','Neck','',dict(o=.1,i=.1),[t(108,162.5),t(92,157.5),t(74,153.6)],[t(130,162),t(112,157.5),t(94,154.4)])
mus('strap muscles','Neck','',dict(o=.3,i=.05),[f(.35,155.8),f(.35,153),f(.4,150.6)],[f(2.6,155.8),f(2.2,153),f(1.6,150.8)])
mus('sternocleidomastoid','Neck','',dict(o=.12,i=.12),[t(98,162),t(62,156),f(1.1,150.5)],[t(116,162),t(82,156),f(5.4,151.5)])
# trunk, front and side
mus('external oblique','Core','Obliques',dict(o=.04,i=.16),[t(50,127.5),t(42,122.5),t(33,118)],[t(66,121),t(50,114),t(35,108)],[t(84,116.5),t(64,107.5),t(40,98)],[t(103,114),t(93,107.5),t(72,101.5)],[t(127,109.5),t(119,105.8),t(108,102.8)])
for y in (118.2,122,126,130.2,134): mus('serratus','Core','Serratus',dict(o=.05,i=.02),[t(58,y+.8),t(76,y+2.6),t(98,y+6)],[t(55,y),t(76,y+.6),t(98,y+3.7)],[t(58,y-.9),t(76,y-1.4),t(98,y+1.5)])
for (y1,x1),(y0,x0) in (((107.6,7.2),(92.5,2.2)),((114.4,7.5),(107.9,7.25)),((121,7.3),(114.7,7.5)),((128.6,6.2),(121.3,7.3))): mus('rectus abdominis','Core','Abs',dict(o=.03,i=.03,box=1),[f(.35,y1),f(.35,(y0+y1)/2),f(.35,y0)],[f(x1*.52,y1),f((x0+x1)*.26,(y0+y1)/2),f(x0*.52,y0)],[f(x1,y1),f((x0+x1)/2+.25,(y0+y1)/2),f(x0,y0)])
mus('pectoralis sternal','Chest','Lower Chest',dict(o=.05,i=.12),[f(.9,148),f(8,144.4),f(15,142),a(.12,322),a(.3,348)],[f(.8,142),f(8,139.6),f(15,139.4),a(.08,312),a(.28,342)],[f(.8,135),f(8,133.6),t(56,136.2),a(.05,301),a(.26,336)],[f(1.6,129.6),f(7,128),t(53,131.6),t(72,137),a(.02,293),a(.25,331)])
mus('pectoralis clavicular','Chest','Upper Chest',dict(o=.05,i=.12),[f(1.4,148.4),f(8,144.8),f(15,142.4),a(.12,326),a(.3,350)],[f(6,149.8),f(11.5,146.6),f(17,143.6),a(.15,336),a(.32,355)],[f(10.6,150.6),f(14.5,147.3),f(18.5,144.6),a(.17,344),a(.34,0)])
# upper arm
mus('brachialis','Biceps','Brachialis',dict(o=.05,i=.1),[a(.48,58),a(.75,42),a(1.0,12)],[a(.5,76),a(.75,60),a(1.0,28)],[a(.5,92),a(.75,80),a(.98,46)])
mus('coracobrachialis','','',dict(o=.1,i=.1),[a(.03,322),a(.25,312),a(.5,303)],[a(.03,284),a(.25,282),a(.5,286)])
mus('brachialis inner','Biceps','Brachialis',dict(o=.05,i=.1),[a(.62,322),a(.8,316),a(1.0,345)],[a(.62,298),a(.8,292),a(.98,322)])
mus('triceps medial','Triceps','Triceps Medial Head',dict(o=.05,i=.12),[a(.5,294),a(.8,284),a(.98,240)],[a(.55,262),a(.78,240),a(.94,200)])
mus('triceps medial','Triceps','Triceps Medial Head',dict(o=.05,i=.12),[a(.72,84),a(.88,96),a(.98,128)],[a(.74,122),a(.86,136),a(.96,160)])
mus('triceps tendon','','',dict(ten=1),[a(.55,160),a(.8,148),a(1.0,160)],[a(.55,180),a(.8,178),a(1.02,178)],[a(.55,200),a(.8,204),a(1.0,198)])
mus('triceps long','Triceps','Triceps Long Head',dict(o=.1,i=.14),[a(.04,206),a(.4,182),a(.62,176),a(.88,178)],[a(.03,238),a(.4,225),a(.6,216),a(.86,190)],[a(.03,274),a(.4,270),a(.62,256),a(.86,206)])
mus('triceps lateral','Triceps','Triceps Lateral Head',dict(o=.05,i=.16),[a(.28,112),a(.6,88),a(.78,98),a(.9,140)],[a(.2,136),a(.55,122),a(.74,128),a(.88,158)],[a(.16,166),a(.5,160),a(.7,164),a(.86,174)])
mus('biceps short','Biceps','Biceps Brachii',dict(o=.12,i=.14),[a(.14,320),a(.6,301),a(.84,313),a(1.04,350)],[a(.17,345),a(.62,332),a(.86,342),a(1.04,355)],[a(.2,3),a(.65,3),a(.88,2),a(1.04,358)])
mus('biceps long','Biceps','Biceps Brachii',dict(o=.12,i=.14),[a(.2,3),a(.65,3),a(.88,2),a(1.04,358)],[a(.22,16),a(.63,26),a(.86,22),a(1.04,1)],[a(.24,30),a(.62,48),a(.84,40),a(1.04,5)])
mus('deltoid front','Front Delts','',dict(o=.05,i=.12),[f(11.4,150.4),f(16.5,145.7),a(.15,346),a(.34,20),a(.53,64)],[f(13.5,151.5),f(18.5,148.8),a(.15,16),a(.33,40),a(.54,69)],[f(16,152.5),a(-.05,52),a(.14,49),a(.33,58),a(.55,74)])
mus('deltoid rear','Rear Delts','',dict(o=.05,i=.12),[b(9,147.5),b(14,144),a(.1,202),a(.3,168),a(.53,108)],[b(12.5,149.4),b(18,147),a(.14,164),a(.34,143),a(.54,102)],[b(16.5,151.8),a(-.05,130),a(.14,132),a(.33,124),a(.55,96)])
mus('deltoid side','Side Delts','',dict(o=.05,i=.12),[f(16,152.5),a(-.05,52),a(.14,49),a(.33,58),a(.55,74)],[a(-.17,88),a(0,90),a(.2,90),a(.36,90),a(.58,85)],[b(16.5,151.8),a(-.05,130),a(.14,132),a(.33,124),a(.55,96)])
# forearm
mus('flexor pollicis','Forearms','Forearm Flexors',dict(o=.05,i=.2),[a(1.35,300),a(1.6,302),a(1.95,312)],[a(1.35,345),a(1.6,342),a(1.95,340)])
mus('pronator teres','Forearms','Forearm Flexors',dict(o=.08,i=.1),[a(.95,288),a(1.15,312),a(1.42,338)],[a(.96,266),a(1.18,290),a(1.44,320)])
mus('flexor carpi ulnaris','Forearms','Forearm Flexors',dict(o=.06,i=.3),[a(1.03,196),a(1.25,174),a(1.55,182),a(1.95,212)],[a(1.0,224),a(1.25,210),a(1.55,214),a(1.95,232)])
mus('flexor digitorum','Forearms','Forearm Flexors',dict(o=.06,i=.34),[a(1.0,224),a(1.25,210),a(1.55,214),a(1.95,234)],[a(.98,248),a(1.25,252),a(1.55,262),a(1.95,268)])
mus('flexor carpi radialis','Forearms','Forearm Flexors',dict(o=.06,i=.4),[a(.98,248),a(1.25,252),a(1.55,262),a(1.95,270)],[a(.97,268),a(1.2,288),a(1.5,299),a(1.95,298)])
mus('extensor carpi ulnaris','Forearms','Forearm Extensors',dict(o=.06,i=.34),[a(1.03,118),a(1.25,114),a(1.55,102),a(1.95,90)],[a(1.05,142),a(1.3,146),a(1.55,136),a(1.95,118)])
mus('extensor digitorum','Forearms','Forearm Extensors',dict(o=.06,i=.36),[a(1.0,96),a(1.25,80),a(1.55,60),a(1.95,48)],[a(1.03,118),a(1.25,114),a(1.55,102),a(1.95,86)])
mus('extensor carpi radialis','Forearms','Forearm Extensors',dict(o=.06,i=.42),[a(.88,72),a(1.15,50),a(1.45,26),a(1.95,20)],[a(.98,96),a(1.22,80),a(1.5,56),a(1.95,38)])
mus('brachioradialis','Forearms','Brachioradialis',dict(o=.06,i=.42),[a(.8,40),a(1.08,10),a(1.35,348),a(1.95,352)],[a(.81,54),a(1.08,30),a(1.35,6),a(1.95,358)],[a(.83,68),a(1.1,48),a(1.36,24),a(1.95,6)])
# hip and thigh
mus('iliotibial band','','',dict(ten=1),[l(74,86),l(82,74),l(74,62),l(50,51)],[l(98,86),l(102,74),l(94,62),l(68,50)],[l(120,84),l(122,74),l(110,62),l(84,50)])
mus('iliopsoas','','',dict(o=.1,i=.1),[l(20,99.5),l(352,94),l(338,87)],[l(332,97),l(322,91.5),l(320,85.5)])
mus('adductor magnus','Adductors','',dict(o=.05,i=.12),[l(300,89.5),l(300,78),l(296,66)],[l(275,89),l(272,76),l(276,63)],[l(238,86.5),l(248,75),l(262,60)])
mus('gracilis','Adductors','',dict(o=.05,i=.2),[l(284,89.5),l(276,76),l(270,63),l(276,51)],[l(262,89),l(258,76),l(256,63),l(264,51)])
mus('adductor longus','Adductors','',dict(o=.08,i=.08),[l(318,93.5),l(326,86),l(334,78)],[l(300,91.5),l(312,83),l(326,74)],[l(284,89.8),l(298,80),l(316,70)])
mus('semimembranosus','Hamstrings','Semitendinosus',dict(o=.1,i=.12),[l(204,84),l(206,71),l(200,60),l(214,52)],[l(230,84),l(244,71),l(244,60),l(248,51)])
mus('biceps femoris','Hamstrings','Biceps Femoris',dict(o=.06,i=.14),[l(186,85.5),l(180,73),l(172,63),l(142,55),l(108,49.5)],[l(172,84.5),l(155,73),l(144,63),l(122,55),l(102,49.5)],[l(158,83),l(130,73),l(119,63),l(103,55),l(97,50)])
mus('semitendinosus','Hamstrings','Semitendinosus',dict(o=.06,i=.26),[l(186,85.5),l(180,73),l(182,63),l(212,53.5),l(250,47.5)],[l(208,85.5),l(212,73),l(212,63),l(230,54),l(258,48.5)])
mus('vastus medialis','Quads','Vastus Medialis',dict(o=.05,i=.14),[l(336,80),l(338,68),l(350,58.5)],[l(318,75),l(314,65),l(338,56.5)],[l(302,69),l(290,60.5),l(322,54)])
mus('vastus lateralis','Quads','Vastus Lateralis',dict(o=.06,i=.14),[l(30,93),l(28,76),l(24,66),l(20,58)],[l(62,94),l(60,79),l(52,67),l(34,57)],[l(98,92),l(98,78),l(90,66),l(56,56.5)])
mus('quadriceps tendon','','',dict(ten=1),[l(338,60.5),l(334,54),l(350,46.5)],[l(3,61),l(3,54),l(5,46)],[l(28,60.5),l(32,54),l(20,46.5)])
mus('rectus femoris','Quads','Rectus Femoris',dict(o=.05,i=.05,pen=.55),[l(13,97),l(352,84),l(340,71),l(354,59.5)],[l(17,97),l(5,84),l(6,71),l(3,59.3)],[l(22,97),l(20,84),l(32,71),l(12,59.5)])
mus('sartorius','','',dict(o=.04,i=.1),[l(33,101.5),l(348,91),l(314,80),l(290,68),l(264,56),l(284,48.5)],[l(44,101),l(359,89),l(325,77.5),l(300,66.5),l(276,55),l(296,47.8)])
mus('gluteus medius','Glute Med','',dict(o=.05,i=.12),[l(66,102.5),l(80,97),l(93,91)],[l(95,105.8),l(98,98),l(98,90.5)],[l(122,105.8),l(116,98),l(104,91)],[b(9.3,105.4),l(138,100.2),l(114,90.5)])
mus('tensor fasciae latae','Glute Med','',dict(o=.05,i=.01),[l(42,101),l(47,93),l(60,83)],[l(66,102.5),l(76,94),l(82,85.5)])
mus('gluteus maximus','Glutes','',dict(o=.05,i=.1),[b(7.8,103.4),l(146,99.2),l(120,92.5),l(106,86)],[b(4,100),l(158,93),l(131,85.5),l(113,79.5)],[b(1.6,95.5),l(182,89.5),l(150,82),l(121,76)],[b(1.4,90.5),b(5,86),l(178,82),l(138,75)])
# lower leg
mus('soleus','Calves','Soleus',dict(o=.05,i=.22,pen=.55),[l(98,44),l(102,31),l(152,15)],[l(140,42),l(142,30),l(168,14)],[l(180,41),l(180,30),l(180,14)],[l(222,42),l(222,30),l(194,14)],[l(266,43),l(262,31),l(208,15)])
mus('peroneals','','',dict(o=.05,i=.3),[l(84,49.5),l(82,36),l(96,23),l(116,11)],[l(106,49.5),l(104,37),l(116,23),l(134,11)])
mus('extensor digitorum longus','','',dict(o=.05,i=.3),[l(56,49),l(50,36),l(34,22),l(14,11)],[l(84,49.5),l(80,36),l(66,22),l(40,11)])
mus('tibialis anterior','','Tibialis Anterior',dict(o=.05,i=.32),[l(14,48.5),l(4,38),l(350,25),l(322,12)],[l(34,49),l(28,38),l(8,25),l(334,12)],[l(56,49),l(50,38),l(28,25),l(346,12)])
mus('achilles tendon','','',dict(ten=1),[l(160,27),l(158,19),l(160,8)],[l(180,27.5),l(180,19),l(180,7)],[l(202,27),l(204,19),l(202,8)])
mus('gastrocnemius outer','Calves','Outer Gastrocnemius',dict(o=.05,i=.01),[l(179,54),l(179,46),l(179,38.5),l(176,33.6)],[l(154,54),l(146,46),l(146,38.5),l(166,33.4)],[l(130,53),l(110,45),l(114,38.5),l(152,34)])
mus('gastrocnemius inner','Calves','Inner Gastrocnemius',dict(o=.05,i=.01),[l(181,54),l(181,46),l(181,37),l(184,31)],[l(206,54),l(218,45),l(216,36),l(196,30.6)],[l(230,53),l(260,44),l(254,36),l(212,31)])

YM=[0,8.7,54.2,89.5,97.1,107.2,117.8,131.1,139,145.6,152.1,157.5,164,181]
YF=[0,7.1,53.5,87,94.4,105.5,116.4,129.1,135.6,141.8,147.8,152.4,158.8,176.7]
XR=([90,97,103,110,120,131,139,146,152,158],[1.08,1.07,1,.87,.81,.78,.76,.74,.78,.85])
def grab(m,key,ty,n): return np.frombuffer(body,ty,n,m[key])
NG=41; NL=61; EX=.5       # the sheet's grid across and along, and how far it runs on past its edges (share of width / cm)
out=[]; blobs=b''
def bake(sex):
    m=H['models'][sex]; P=grab(m,'pos','<f4',3*m['n']).reshape(-1,3).astype(float); T=grab(m,'tri','<u2',3*m['tris']).reshape(-1,3).astype(int); part=grab(m,'part','u1',m['n']); jt=grab(m,'jt','u1',4*m['n']).reshape(-1,4)
    J={q['name']:np.array(q['h']) for q in m['bones']}; nm=[q['name'] for q in m['bones']]; dom=np.array([nm[k] for k in jt[:,0]])
    Tb=T[part[T[:,0]]==0]; arm=np.char.find(dom.astype(str),'arm_')>0; hand=np.array([any(s in d for s in('hand','index','middle','ring','pinky','thumb')) for d in dom]); arm|=hand; leg=np.array([any(s in d for s in('thigh','calf','foot','ball')) for d in dom]); head=dom=='Head'
    yw=lambda y:y if sex=='m' else float(np.interp(y,YM,YF)); xw=lambda x,y:x if sex=='m' else x*float(np.interp(y,*XR))
    A,B,C=P[Tb[:,0]],P[Tb[:,1]],P[Tb[:,2]]; ta=arm[Tb]; low=np.array([d.startswith('lowerarm') for d in dom])
    cls={'trunk':~(low|hand)[Tb].any(1)&~(ta.all(1)&(np.abs((A+B+C)[:,0]/3)>J['upperarm_l'][0]-1)),'arm':((A+B+C)[:,0]/3>J['upperarm_l'][0]-9)&((A+B+C)[:,1]/3>J['upperarm_l'][1]-14),'leg':((A+B+C)[:,0]>0)&((A+B+C)[:,1]/3<J['spine_01'][1]+4)&~ta.any(1)}
    def ray(o,d,c):
        s=cls[c]; a0=A[s]; e1=B[s]-a0; e2=C[s]-a0; p=np.cross(d,e2); det=(e1*p).sum(1); ok=np.abs(det)>1e-9; inv=1/np.where(ok,det,1); q=o-a0; u=(q*p).sum(1)*inv; r=np.cross(q,e1); v=(r@d)*inv; w=(e2*r).sum(1)*inv
        h=ok&(u>-1e-4)&(v>-1e-4)&(u+v<1.0002)&(w>0); return o+d*w[h].max() if h.any() else None
    body_v=np.unique(Tb)
    def armc(s):   # the middle of the arm's section
        S,E,W=J['upperarm_l'],J['lowerarm_l'],J['hand_l']; x=S+(E-S)*s if s<1 else E+(W-E)*(s-1)
        v=body_v[(np.abs(P[body_v,0]-x[0])<1.8)&arm[body_v]] if s>.35 else []
        return np.array([x[0],(P[v,1].min()+P[v,1].max())/2,(P[v,2].min()+P[v,2].max())/2]) if len(v)>5 else x
    def legc(y):
        v=body_v[(np.abs(P[body_v,1]-y)<2)&leg[body_v]&(P[body_v,0]>0)] if y<yw(84) else []
        h=J['thigh_l']; return np.array([(P[v,0].min()+P[v,0].max())/2,y,(P[v,2].min()+P[v,2].max())/2]) if len(v)>5 else np.array([h[0],y,h[2]])
    def pt(q):
        k,u,v=q; r=np.pi/180
        if k=='a': o=armc(u); return ray(o,np.array([0,np.sin(v*r),np.cos(v*r)]),'arm')
        y=yw(v)
        if k=='l': o=legc(y); return ray(o,np.array([np.sin(u*r),0,np.cos(u*r)]),'leg')
        if k=='t': vv=body_v[(np.abs(P[body_v,1]-y)<2)&(np.abs(P[body_v,0])<4)]; z=(P[vv,2].min()+P[vv,2].max())/2 if len(vv) else 0; return ray(np.array([.01,y,z]),np.array([np.sin(u*r),0,np.cos(u*r)]),'trunk')
        s=1 if k=='f' else -1; return ray(np.array([xw(u,v),y,-4.]),np.array([0,0,float(s)]),'trunk')
    # the skin as a dense cloud of points with normals, to lay the sheets on
    g=[(i/6,j/6) for i in range(7) for j in range(7-i)]; Sp=np.concatenate([A+(B-A)*u+(C-A)*v for u,v in g]); n=np.cross(B-A,C-A); n/=np.linalg.norm(n,axis=1)[:,None]+1e-12; Sn=np.concatenate([n]*len(g))
    So=np.tile(np.arange(len(A)),len(g)); keep=Sp[:,0]>-9; Sp=Sp[keep]; Sn=Sn[keep]; So=So[keep]; tree=cKDTree(Sp)
    TA,TB,TC=A,B,C
    # the drawn points: vertices, then edge middles in the app's order (fineOf), each lifted like there is not needed
    E={}; ea=[]; eb=[]
    for x in T:
        for p,q in ((x[0],x[1]),(x[1],x[2]),(x[2],x[0])):
            k=(min(p,q),max(p,q))
            if k not in E: E[k]=len(ea); ea.append(p); eb.append(q)
    ea=np.array(ea); eb=np.array(eb); VN=np.zeros_like(P); 
    fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); [np.add.at(VN,T[:,k],fn) for k in range(3)]
    # (seams of the file's mesh: points at the same place share their normal)
    key=np.unique(np.round(P,2),axis=0,return_inverse=True)[1].ravel(); G=np.zeros((key.max()+1,3)); np.add.at(G,key,VN); VN=G[key]; VN/=np.linalg.norm(VN,axis=1)[:,None]+1e-12
    FP=np.concatenate([P,(P[ea]+P[eb])/2]); FN=np.concatenate([VN,VN[ea]+VN[eb]]); FN/=np.linalg.norm(FN,axis=1)[:,None]+1e-12
    # the same body standing with its arms down (hang.bin)
    hb=np.fromfile(os.path.join(os.path.dirname(os.path.abspath(__file__)),'hang.bin'),'<i2').reshape(-1,3)/100.; n0m=H['models']['m']['n']; HP=hb[:n0m] if sex=='m' else hb[n0m:]; assert len(HP)==len(P)
    HF=np.concatenate([HP,(HP[ea]+HP[eb])/2]); hn=np.zeros_like(HP); fh=np.cross(HP[T[:,1]]-HP[T[:,0]],HP[T[:,2]]-HP[T[:,0]]); [np.add.at(hn,T[:,k],fh) for k in range(3)]; G=np.zeros((key.max()+1,3)); np.add.at(G,key,hn); hn=G[key]; hn/=np.linalg.norm(hn,axis=1)[:,None]+1e-12
    tR=cKDTree(((A+B+C)/3)); HA,HB,HC=HP[Tb[:,0]],HP[Tb[:,1]],HP[Tb[:,2]]
    def placed(x,A_,B_,C_,tr):   # each point's nearest place on its own list of triangles: which one, and where in it
        a0=A_[tr]; ab=B_[tr]-a0; ac=C_[tr]-a0; ap=x[:,None]-a0
        d00=(ab*ab).sum(-1);d01=(ab*ac).sum(-1);d11=(ac*ac).sum(-1);d20=(ap*ab).sum(-1);d21=(ap*ac).sum(-1);de=d00*d11-d01*d01+1e-12
        v=(d11*d20-d01*d21)/de; w=(d00*d21-d01*d20)/de; inn=(v>=0)&(w>=0)&(v+w<=1); bv=np.where(inn,v,0);bw=np.where(inn,w,0); bd=np.where(inn,np.linalg.norm(a0+ab*v[...,None]+ac*w[...,None]-x[:,None],axis=-1),1e9)
        for m_ in range(3):
            o_,e_=((a0,ab),(a0,ac),(a0+ab,ac-ab))[m_]; t_=np.clip(((x[:,None]-o_)*e_).sum(-1)/((e_*e_).sum(-1)+1e-12),0,1); dd=np.linalg.norm(o_+e_*t_[...,None]-x[:,None],axis=-1); b_=dd<bd; bd=np.where(b_,dd,bd); vv,ww=((t_,0*t_),(0*t_,t_),(1-t_,t_))[m_]; bv=np.where(b_,vv,bv); bw=np.where(b_,ww,bw)
        k=bd.argmin(1); q=np.arange(len(x)); return tr[q,k],bv[q,k],bw[q,k]
    on=lambda A_,B_,C_,f_,v_,w_:A_[f_]*(1-v_-w_)[:,None]+B_[f_]*v_[:,None]+C_[f_]*w_[:,None]
    same=np.unique(np.round(FP,2),axis=0,return_inverse=True)[1].ravel()   # the mesh's seams: points at one place count as one
    FT=[]
    n0=len(P); em={k:n0+i for k,i in E.items()}; mid=lambda p,q:em[(min(p,q),max(p,q))]
    for x,y,z in T:
        u,v,w=mid(x,y),mid(y,z),mid(z,x); FT+=[(x,u,w),(u,y,v),(w,v,z),(u,v,w)]
    FT=np.array(FT)
    EF=np.concatenate([FT[:,[0,1]],FT[:,[1,2]],FT[:,[2,0]]]); EF=np.unique(np.sort(same[EF],1),axis=0); SP0=np.zeros((same.max()+1,3)); SP0[same]=FP
    SPH=np.zeros_like(SP0); SPH[same]=HF
    def planes(X):   # for every point the weights that read a plane fitted to its neighbours at the point itself
        adj=[[] for _ in range(len(X))]
        for x_,y_ in EF:
            if x_!=y_: adj[x_].append(y_); adj[y_].append(x_)
        I_=[];J_=[];V_=[]; full=np.zeros(len(X),bool)
        for v_,ns in enumerate(adj):
            if len(ns)<4 or X[v_,0]==0 and not len(ns): continue
            D=X[ns]-X[v_]; u_,sv,vt=np.linalg.svd(D-D.mean(0),full_matrices=False); D2=D@vt[:2].T; w_=1/(np.linalg.norm(D,axis=1)+.3); A_=np.c_[D2,np.full(len(ns),1.)]*w_[:,None]; co=np.linalg.pinv(A_,rcond=.08)[2]*w_
            if abs(co.sum()-1)>.2 or np.abs(co).max()>1.2: continue
            I_+=[v_]*len(ns); J_+=ns; V_+=list(co/co.sum()); full[v_]=True
        return csr_matrix((V_,(I_,J_)),shape=(len(X),len(X))),full
    e_=EF[EF[:,0]!=EF[:,1]]; ADJ=csr_matrix((np.ones(2*len(e_)),(np.r_[e_[:,0],e_[:,1]],np.r_[e_[:,1],e_[:,0]])),shape=(len(SP0),len(SP0)))
    PR,fR=planes(SP0); PH,fH=planes(SPH)
    def mend(cand,r,L):
        # points that do not fit in with their neighbours take the neighbours' reading (carried to their own place by the
        # plane through them); small ripples are then evened out the same way over the standing body, which leaves straight
        # fibres straight; and an island read as inside, away from the muscle's one piece, is put outside
        nS=len(SP0); V=np.full((nS,2),np.nan); V[same[cand]]=r[:,:2]; W0=np.full(nS,1.); W0[same[cand]]=np.maximum(r[:,2],.8)
        ok=~np.isnan(V[EF[:,0],0])&~np.isnan(V[EF[:,1],0]); e=EF[ok]
        for _ in range(4):
            est=PR@V; d_=np.hypot((V[:,0]-est[:,0])*W0,(V[:,1]-est[:,1])*L); q_=fR&~np.isnan(d_)&(d_>1.1)
            # at the edge of the skin looked at, the plain mean of the neighbours there are, and only when far off
            has=~np.isnan(V[:,0]); V1=np.where(has[:,None],V,0); cn=ADJ@has.astype(float); em=(ADJ@V1)/np.maximum(cn,1)[:,None]; dm=np.hypot((V[:,0]-em[:,0])*W0,(V[:,1]-em[:,1])*L); qm=has&np.isnan(d_)&(cn>2)&(dm>2.5); est[qm]=em[qm]; q_|=qm
            if not q_.any(): break
            V[q_]=est[q_]
        ed=np.minimum(np.minimum(V[:,0],1-V[:,0])*W0,np.minimum(V[:,1],1-V[:,1])*L); ed=np.clip(np.nan_to_num(ed)-.3,0,1.5)/3   # the rim stays as laid
        for _ in range(12):
            est=PH@V; q_=fH&~np.isnan(est[:,0])&~np.isnan(V[:,0]); d_=np.hypot((V[:,0]-est[:,0])*W0,(V[:,1]-est[:,1])*L); q_&=np.nan_to_num(d_,nan=9.)<1.5; V[q_]+=ed[q_][:,None]*(est[q_]-V[q_])
        inn=(V[:,0]>0)&(V[:,0]<1)&(V[:,1]>0)&(V[:,1]<1); par=np.arange(nS); ei=e[inn[e].all(1)]
        for _ in range(300):
            lo=par[ei].min(1); q2=par.copy(); np.minimum.at(q2,ei[:,0],lo); np.minimum.at(q2,ei[:,1],lo)
            if (q2==par).all(): break
            par=q2
        vi=np.nonzero(inn)[0]
        if len(vi): keep=np.bincount(par[vi]).argmax(); bad=vi[par[vi]!=keep]; V[bad,0]=np.where(V[bad,0]<.5,-.6/W0[bad],1+.6/W0[bad])
        r=r.copy(); r[:,:2]=V[same[cand]]; return r
    def fitp(x,i,ex,GN,W,L):
        cc=np.tile(np.linspace(0,1,NG)[:,None],(1,NL)); ll=np.tile(np.linspace(0,1,NL),(NG,1)); WW=np.tile(W,(NG,1)); cf,lf,wf=cc.ravel(),ll.ravel(),WW.ravel(); G2=ex.reshape(-1,3)
        nr,nc=ex.shape[:2]; ri,ci=np.divmod(i,nc); wl=WW.ravel()[i]; sr=np.maximum(1,np.round(.5/np.maximum(wl/(NG-1),.02)).astype(int)); sc=np.maximum(1,int(round(.5/max(.05,L/(NL-1)))))
        I=np.stack([np.clip(ri+sr*u,0,nr-1)*nc+np.clip(ci+sc*v,0,nc-1) for u in(-2,-1,0,1,2) for v in(-2,-1,0,1,2)],1)
        Pn=G2[I]; dd=np.linalg.norm(Pn-x[:,None],axis=2); Wt=np.exp(-((dd-dd.min(1)[:,None])/.7)**2)[...,None]+1e-6; val=np.stack([cf[I],lf[I],wf[I]],-1); sw=Wt.sum(1,keepdims=True); m0=(val*Wt).sum(1,keepdims=True)/sw; mp=(Pn*Wt).sum(1,keepdims=True)/sw; D=Pn-mp; AtA=np.einsum('nki,nkj->nij',D*Wt/sw,D)+np.eye(3)*3e-4; Atb=np.einsum('nki,nkj->nij',D*Wt/sw,val-m0); g_=np.linalg.solve(AtA,Atb); of=x-mp[:,0]; gn=GN[i]; of-=gn*(of*gn).sum(1)[:,None]; r=m0[:,0]+np.einsum('ni,nij->nj',of,g_); r[:,2]=wl
        # a point clearly past the sheet's rim reads as outside, by at least most of its distance
        do=np.linalg.norm(of,axis=1)-.7; q_=do>0; lo=q_&(ci==0); hi=q_&(ci==nc-1); r[lo,1]=np.minimum(r[lo,1],-.7*do[lo]/L); r[hi,1]=np.maximum(r[hi,1],1+.7*do[hi]/L)
        lo=q_&(ri==0)&(ci>0)&(ci<nc-1); hi=q_&(ri==nr-1)&(ci>0)&(ci<nc-1); wm=np.maximum(wl,.8); r[lo,0]=np.minimum(r[lo,0],-.7*do[lo]/wm[lo]); r[hi,0]=np.maximum(r[hi,0],1+.7*do[hi]/wm[hi])
        return r
    okv=np.concatenate([part==0,(part[ea]==0)&(part[eb]==0)]); res=[]; miss=[]; slid=[]
    for name,grp,hd,look,fib in M:
        rows=[]
        for fb in fib:
            Q=[]
            for q in fb:
                r=pt(q); k=0
                while r is None and k<12:
                    k+=1; q2=(q[0],q[1],q[2]-.4*k) if q[0]!='a' else q; r=pt(q2)
                    if r is not None: slid.append((name,q,round(.4*k,1)))
                Q.append(r)
            for q,r in zip(fb,Q):
                if r is None: miss.append((name,q))
            Q=np.array([r for r in Q if r is not None]); s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]); rows.append(PchipInterpolator(s,Q)(np.linspace(0,s[-1],NL)) if len(Q)>2 else Q[0]+(Q[-1]-Q[0])*np.linspace(0,1,NL)[:,None])
        rows=np.array(rows); K=len(rows); GR=PchipInterpolator(np.linspace(0,1,K),rows,axis=0)(np.linspace(0,1,NG)) if K>2 else rows[0]+(rows[1]-rows[0])*np.linspace(0,1,NG)[:,None,None]
        def lay(X):   # the nearest point of the skin itself, over the triangles round the nearest samples
            x=X.reshape(-1,3); _,i=tree.query(x,k=8); tr=So[i]; a0=TA[tr]; ab=TB[tr]-a0; ac=TC[tr]-a0; ap=x[:,None]-a0
            d00=(ab*ab).sum(-1);d01=(ab*ac).sum(-1);d11=(ac*ac).sum(-1);d20=(ap*ab).sum(-1);d21=(ap*ac).sum(-1);de=d00*d11-d01*d01+1e-12
            v=(d11*d20-d01*d21)/de; w=(d00*d21-d01*d20)/de; inn=(v>=0)&(w>=0)&(v+w<=1); best=a0+ab*v[...,None]+ac*w[...,None]; bd=np.where(inn,np.linalg.norm(best-x[:,None],axis=-1),1e9)
            for o,e in ((a0,ab),(a0,ac),(TB[tr],TC[tr]-TB[tr])):
                t_=np.clip(((x[:,None]-o)*e).sum(-1)/((e*e).sum(-1)+1e-12),0,1); q_=o+e*t_[...,None]; dd=np.linalg.norm(q_-x[:,None],axis=-1); m_=dd<bd; best=np.where(m_[...,None],q_,best); bd=np.where(m_,dd,bd)
            return best[np.arange(len(x)),bd.argmin(1)].reshape(X.shape)
        for it in range(36):
            if it%6==0: GR=lay(GR)
            S=GR.copy(); S[1:-1,1:-1]=(GR[:-2,1:-1]+GR[2:,1:-1]+GR[1:-1,:-2]+GR[1:-1,2:])/4; S[1:-1,[0,-1]]=(GR[:-2,[0,-1]]+GR[2:,[0,-1]])/2; S[[0,-1],1:-1]=(GR[[0,-1],:-2]+GR[[0,-1],2:])/2; GR=.5*GR+.5*S
        GR=lay(GR)
        W=np.linalg.norm(np.diff(GR,axis=0),axis=2).sum(0); L=np.linalg.norm(np.diff(GR,axis=1),axis=2).sum(1).mean()
        ex=GR; WW=np.tile(W,(NG,1)); cc=np.tile(np.linspace(0,1,NG)[:,None],(1,NL)); ll=np.tile(np.linspace(0,1,NL),(NG,1))
        G2=ex.reshape(-1,3); gt=cKDTree(G2); _,gi=tree.query(G2); GN=Sn[gi]
        cf,lf,wf=cc.ravel(),ll.ravel(),WW.ravel(); per=[]
        for sx in (1,-1):   # the left side, then the right one with the body mirrored
            X=FP*[sx,1,1]; Nn=FN*[sx,1,1]; cand=np.nonzero(okv&(X[:,0]>-6))[0]; d,i=gt.query(X[cand],k=1)
            near=(d<4.2)&((GN[i]*Nn[cand]).sum(1)>-.1); cand=cand[near]; i=i[near]; x=X[cand]
            # a plane fitted to 5 × 5 points of the sheet round the nearest one, spread over about a centimetre either way:
            # c and l read off it at the point itself
            r=fitp(x,i,ex,GN,W,L)
            # laid out again on the standing body: the sheet's points carried there by the triangle they lie on, evened out over
            # that surface (only its own neighbourhood of the skin, so a sheet never jumps between the arm and the ribs)
            g0=GR.reshape(-1,3)*[sx,1,1]; _,tr=tR.query(g0,k=10); f_,v_,w_=placed(g0,A,B,C,tr); GH=on(HA,HB,HC,f_,v_,w_).reshape(GR.shape); own=np.unique(np.concatenate([x_ for x_ in tR.query_ball_point(g0[::7],5.)]).astype(int)); ce=(HA[own]+HB[own]+HC[own])/3; tH=cKDTree(ce)
            for it in range(120):
                S=GH; S=S.copy(); S[1:-1,1:-1]=(GH[:-2,1:-1]+GH[2:,1:-1]+GH[1:-1,:-2]+GH[1:-1,2:])/4; S[1:-1,[0,-1]]=(GH[:-2,[0,-1]]+GH[2:,[0,-1]])/2; S[[0,-1],1:-1]=(GH[[0,-1],:-2]+GH[[0,-1],2:])/2; GH=.4*GH+.6*S
                if it%12==11: q_=GH.reshape(-1,3); f_,v_,w_=placed(q_,HA,HB,HC,own[tH.query(q_,k=min(10,len(own)))[1]]); GH=on(HA,HB,HC,f_,v_,w_).reshape(GR.shape)
            HNt=np.cross(HB-HA,HC-HA); HNt/=np.linalg.norm(HNt,axis=1)[:,None]+1e-12; gnh=HNt[f_]; xh=HF[cand]; dh,ih=cKDTree(GH.reshape(-1,3)).query(xh); Wh=np.linalg.norm(np.diff(GH,axis=0),axis=2).sum(0); Lh=np.linalg.norm(np.diff(GH,axis=1),axis=2).sum(1).mean()
            # (the sheet's place nearest in the standing body must be near in the other one too: else the point keeps its first reading)
            rh=fitp(xh,ih,GH,gnh,Wh,Lh); df_=np.abs(rh[:,1]-r[:,1])*L+np.abs(rh[:,0]-r[:,0])*np.maximum(r[:,2],.8); bl_=(np.clip((18-df_)/7,0,1))[:,None]; r=r*(1-bl_)+rh*bl_
            r=mend(cand,r,L)
            fade=np.ones(len(cand))
            if sex=='f' and grp=='Chest': fade=1-.8*np.clip(1-np.linalg.norm((x-[7.3,132.,11.])/[7.5,8,9],axis=1),0,.34)/.34
            # only the triangles the muscle reaches into
            cv=np.full(len(FP),np.nan); lv=cv.copy(); wv=cv.copy(); cv[cand]=r[:,0]; lv[cand]=r[:,1]; wv[cand]=np.maximum(r[:,2],.8); ov=.5/np.nanmin(np.where(np.isnan(wv[FT]),99,wv[FT]),1); tc,tl=cv[FT],lv[FT]; use=np.zeros(len(FP),bool)
            hit=~np.isnan(tc).any(1)&(tc.min(1)<1+ov)&(tc.max(1)>-ov)&(tl.min(1)<1+.5/L)&(tl.max(1)>-.5/L)&(tl.max(1)-tl.min(1)<.9)&(tc.max(1)-tc.min(1)<.9+8/np.where(np.isnan(wv[FT]),99,wv[FT]).min(1)); 
            hf=FT[hit]; hw=same[hf]; par=np.arange(same.max()+1)   # one piece only: whatever reads as inside somewhere else on the skin is left out
            for _ in range(200):
                lo=par[hw].min(1); np2=par.copy(); [np.minimum.at(np2,hw[:,q_],lo) for q_ in range(3)]
                if (np2==par).all(): break
                par=np2
            if len(hf): lab=par[hw[:,0]]; hf=hf[lab==np.bincount(lab).argmax()]
            use[hf.ravel()]=True; k_=use[cand]
            per.append((cand[k_],r[k_,0],r[k_,1],r[k_,2],fade[k_]))
        res.append(dict(per=per,L=L,W=float(np.max(W))))
    print(sex,'points off the body:',miss,'slid:',slid); return res,len(ea)
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(2) as TP: R=dict(zip('mf',TP.map(bake,'mf'))); at=len(body); 
pad=(-at)%4; bl=b'\0'*pad; at0=at; info={'at':at0,'list':[dict(name=n,grp=g,head=h,**k) for n,g,h,k,_ in M],'m':[],'f':[]}
for s in 'mf':
    for q in R[s][0]:
        idx=np.concatenate([p[0] for p in q['per']]).astype('<u2'); v=np.stack([np.concatenate([p[k] for p in q['per']]) for k in (1,2,3,4)],1)
        o=len(bl)+at0; bl+=np.diff(idx.astype(int),prepend=0).astype('<i2').tobytes()+np.clip(np.round(v[:,:2]*2048),-32767,32767).astype('<i2').T.tobytes()+np.clip(np.round(v[:,2]*10),1,255).astype('u1').tobytes()+np.clip(np.round(v[:,3]*255),0,255).astype('u1').tobytes()
        info[s].append(dict(at=o,n=len(idx),L=round(q['L'],2),W=round(q['W'],2),nl=int(len(q['per'][0][0]))))
H['mus']=info; hd=json.dumps(H,separators=(',',':')).encode(); hd+=b' '*((-len(hd)-4)%4)
data=struct.pack('<I',len(hd))+hd+body+bl
with open(F,'wb') as fo:
    with gzip.GzipFile(filename='',mode='wb',fileobj=fo,compresslevel=9,mtime=0) as z: z.write(data)
print('muscles',len(M),'entries',[sum(q['n'] for q in info[s]) for s in 'mf'],'added',len(bl),'file',len(open(F,'rb').read()))
