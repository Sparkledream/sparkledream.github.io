import bpy,sys,math,random,time
from mathutils import Vector
which,W,H,spp,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),sys.argv[5]
night=which.endswith('night');kind=which.split('_')[0]
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene;S.render.engine='CYCLES';C=S.cycles;C.device='CPU';C.samples=spp;C.use_denoising=True;C.denoiser='OPENIMAGEDENOISE';C.use_adaptive_sampling=True;C.adaptive_threshold=.02;C.max_bounces=8
S.render.resolution_x,S.render.resolution_y=W,H;S.render.image_settings.file_format='PNG';S.render.filepath=out
S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=0
random.seed(4)
def hexc(h):return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in(1,3,5))+(1,)
def mat(name,a,b,rough=.9,bump=.25,scale=2.2,fine=38,coat=0,sheen=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;p=n['Principled BSDF']
    tc=n.new('ShaderNodeTexCoord');nz=n.new('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=scale;nz.inputs['Detail'].default_value=9;nz.inputs['Roughness'].default_value=.62;nz.inputs['Distortion'].default_value=.7
    l.new(tc.outputs['Object'],nz.inputs['Vector']);r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.32;r.color_ramp.elements[1].position=.7;r.color_ramp.elements[0].color=hexc(a);r.color_ramp.elements[1].color=hexc(b)
    l.new(nz.outputs['Fac'],r.inputs['Fac']);l.new(r.outputs['Color'],p.inputs['Base Color']);p.inputs['Roughness'].default_value=rough
    f=n.new('ShaderNodeTexNoise');f.inputs['Scale'].default_value=fine;f.inputs['Detail'].default_value=8;f.inputs['Roughness'].default_value=.7;l.new(tc.outputs['Object'],f.inputs['Vector'])
    ad=n.new('ShaderNodeMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=2.2;l.new(nz.outputs['Fac'],ad.inputs[0]);l.new(f.outputs['Fac'],ad.inputs[2])
    bp=n.new('ShaderNodeBump');bp.inputs['Strength'].default_value=bump;bp.inputs['Distance'].default_value=.02;l.new(ad.outputs[0],bp.inputs['Height']);l.new(bp.outputs['Normal'],p.inputs['Normal'])
    if coat:p.inputs['Coat Weight'].default_value=coat;p.inputs['Coat Roughness'].default_value=.12
    if sheen:p.inputs['Sheen Weight'].default_value=sheen
    return m
plaster=mat('plaster','#c9ab90','#e3cdb8');floorm=mat('floor','#a98467','#cfb196',.42,.1,1.6,60);wine=mat('wine','#3c0d19','#6a2030',.82,.32,2.6,34)
caramel=mat('caramel','#7a3a16','#b8692f',.3,.06,3,90,.7);clay=mat('clay','#8d5433','#b87b52',.75,.4,5,70);stone=mat('stone','#d5bda5','#efe0d0',.6,.5,3.4,46);leaf=mat('leaf','#6b4a2c','#a97e4e',.8,.1,6,40);dark=mat('dark','#20100b','#3a2017',.6,.1)
def add(o,m,smooth=False):
    if not o.users_collection:S.collection.objects.link(o)
    o.data.materials.clear();o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons:p.use_smooth=True
    return o
def mesh(name,v,f,m,smooth=True):
    d=bpy.data.meshes.new(name);d.from_pydata(v,[],f);d.update();return add(bpy.data.objects.new(name,d),m,smooth)
def archpts(cx,r,spring,base=-.02,n=64):
    return [(cx-r,base)]+[(cx-r*math.cos(math.pi*i/n),spring+r*math.sin(math.pi*i/n)) for i in range(n+1)]+[(cx+r,base)]
def wall(arches,x0=-12,x1=12,z1=9,th=.5):
    c=bpy.data.curves.new('wall','CURVE');c.dimensions='2D';c.fill_mode='BOTH';c.extrude=th/2-.03;c.bevel_depth=.03;c.bevel_resolution=5
    for pts in [[(x0,-1),(x1,-1),(x1,z1),(x0,z1)]]+arches:
        s=c.splines.new('POLY');s.points.add(len(pts)-1)
        for p,q in zip(s.points,pts):p.co=(q[0],q[1],0,1)
        s.use_cyclic_u=True
    o=bpy.data.objects.new('wall',c);S.collection.objects.link(o);c.materials.append(plaster);o.rotation_euler=(math.pi/2,0,0);o.location=(0,th/2,0);return o
def niche(pts,depth,m,y0=.12):
    # slightly wider than the opening so its edge hides behind the wall lip
    n=len(pts);v=[(x,y0,z) for x,z in pts]+[(x,depth,z) for x,z in pts];f=[(i,i+1,n+i+1,n+i) for i in range(n-1)]
    mesh('side',v,f,m);mesh('back',[(x,depth,z) for x,z in pts],[tuple(range(n))],m,False)
def lathe(prof,loc,m,seg=128,noise=0):
    v=[(r*math.cos(2*math.pi*j/seg),r*math.sin(2*math.pi*j/seg),z) for r,z in prof for j in range(seg)]
    f=[(i*seg+j,i*seg+(j+1)%seg,(i+1)*seg+(j+1)%seg,(i+1)*seg+j) for i in range(len(prof)-1) for j in range(seg)]
    o=mesh('lathe',v,f,m);o.location=loc;return o
def smoothprof(P,n=14):
    r=[]
    for i in range(len(P)-1):
        p0,p1,p2,p3=P[max(0,i-1)],P[i],P[i+1],P[min(len(P)-1,i+2)]
        for k in range(n):
            t=k/n;r.append(tuple(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3) for a,b,c,d in zip(p0,p1,p2,p3)))
    return r+[P[-1]]
def plinth(loc,r,h,m=stone):
    e=.035;pr=[(0,0),(r-e,0)]+[(r-e+e*math.sin(a*math.pi/12),e-e*math.cos(a*math.pi/12)) for a in range(7)]+[(r-e+e*math.cos(a*math.pi/12),h-e+e*math.sin(a*math.pi/12)) for a in range(7)]+[(r*.5,h),(0,h)]
    return lathe([(max(x,1e-4),z) for x,z in pr],loc,m)
def ball(loc,r,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128,ring_count=64,radius=r,location=loc);return add(bpy.context.object,m,True)
def vase(loc,s=1,m=clay):
    P=[(.17,0),(.25,.04),(.335,.25),(.33,.46),(.22,.66),(.105,.8),(.092,.9),(.125,.98)]
    o=smoothprof(P);i=[(max(r-.022,.01),z) for r,z in reversed(o)][:-6]
    lathe([(1e-4,0)]+[(max(r,1e-4),z) for r,z in o]+[(P[-1][0]-.011,.99)]+i,loc,m).scale=(s,)*3
def branch(loc,h,lean,seed,leaves=30):
    random.seed(seed);pts=[];x=y=0
    for i in range(16):
        t=i/15;pts.append(Vector((loc[0]+lean[0]*t**1.7+.03*math.sin(5*t+seed),loc[1]+lean[1]*t**1.7,loc[2]+h*t)))
    c=bpy.data.curves.new('b','CURVE');c.dimensions='3D';c.bevel_depth=.007;s=c.splines.new('POLY');s.points.add(15)
    for i,(p,q) in enumerate(zip(s.points,pts)):p.co=(*q,1);p.radius=1.2-.9*i/15
    o=bpy.data.objects.new('b',c);S.collection.objects.link(o);c.materials.append(leaf)
    for k in range(leaves):
        t=.42+.58*k/leaves;i=min(14,int(t*15));b=pts[i].lerp(pts[i+1],t*15-i) if t<1 else pts[-1]
        side=1 if k%2 else -1;L=.13*(1.15-.55*t)*random.uniform(.8,1.2);ang=side*random.uniform(.5,1.0);tw=random.uniform(-.9,.9)
        d=Vector((math.sin(ang),math.sin(tw)*.6,math.cos(ang))).normalized();n=d.cross(Vector((.2*side,1,.1))).normalized();u=d.cross(n)
        v=[];f=[]
        for a in range(9):
            q=a/8;w=.24*L*math.sin(math.pi*q**.8);cc=b+d*L*q-u*.25*L*q*q
            v+=[cc-n*w,cc+u*w*.35,cc+n*w]
            if a:f+=[(3*a-3,3*a-2,3*a+1,3*a),(3*a-2,3*a-1,3*a+2,3*a+1)]
        mesh('l',v,f,leaf)
mesh('floor',[(-14,-14,0),(14,-14,0),(14,2,0),(-14,2,0)],[(0,1,2,3)],floorm,False)
# lights: low sun through a paned arched window plus soft sky fill
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(1,.86,.74,1) if not night else (.5,.3,.25,1);bg.inputs[1].default_value=.55 if not night else .035
def area(loc,to,size,e,col):
    d=bpy.data.lights.new('a','AREA');d.size=size;d.energy=e;d.color=col;o=bpy.data.objects.new('a',d);S.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
def sun(d,e,ang=.018,col=(1,.8,.58)):
    l=bpy.data.lights.new('s','SUN');l.energy=e;l.angle=ang;l.color=col;o=bpy.data.objects.new('s',l);S.collection.objects.link(o);o.rotation_euler=Vector(d).to_track_quat('-Z','Y').to_euler()
def gobo(cx,cz,d,w,h,dist=7,mull=True):
    # opaque screen with a window cut in it, placed upstream of the wall point (cx,cz)
    d=Vector(d).normalized();c=Vector((cx,0,cz))-d*dist;cu=bpy.data.curves.new('g','CURVE');cu.dimensions='2D';cu.fill_mode='BOTH'
    holes=[]
    rows=3;cols=2;gp=.09
    for i in range(cols):
        for j in range(rows):
            x0=-w/2+i*w/cols+gp/2;x1=-w/2+(i+1)*w/cols-gp/2;z0=-h/2+j*h/rows+gp/2;z1=-h/2+(j+1)*h/rows-gp/2;holes.append([(x0,z0),(x1,z0),(x1,z1),(x0,z1)])
    for p in [[(-16,-12),(16,-12),(16,14),(-16,14)]]+holes:
        s=cu.splines.new('POLY');s.points.add(len(p)-1)
        for q,z in zip(s.points,p):q.co=(z[0],z[1],0,1)
        s.use_cyclic_u=True
    o=bpy.data.objects.new('g',cu);S.collection.objects.link(o);cu.materials.append(dark);o.location=c;o.rotation_euler=(math.pi/2,0,0)
    o.visible_camera=False;o.visible_diffuse=False;o.visible_glossy=False
def cam(x,z,width,tz,dist=9,res=W/H):
    c=bpy.data.cameras.new('c');c.sensor_fit='HORIZONTAL';c.lens=36*dist/width;o=bpy.data.objects.new('c',c);S.collection.objects.link(o);o.location=(x,-dist,z);o.rotation_euler=(math.pi/2,0,0);c.shift_y=(tz-z)/width;S.camera=o

def lancet(cx,a,sp,base,off=0,n=40):
    A=a+off;R=2*a+off;L=[(cx-A,base)]
    top=math.acos(a/R)
    arc=[(cx+a-R*math.cos(top*i/n),sp+R*math.sin(top*i/n)) for i in range(n+1)]
    return L+arc+[(2*cx-x,z) for x,z in reversed(arc[:-1])]+[(cx+A,base)]
def tube(pts,r,y,m,cyc=False):
    c=bpy.data.curves.new('t','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=6;q=c.splines.new('POLY');q.points.add(len(pts)-1)
    for p,z in zip(q.points,pts):p.co=(z[0],y,z[1],1)
    q.use_cyclic_u=cyc;q.use_smooth=True;o=bpy.data.objects.new('t',c);S.collection.objects.link(o);c.materials.append(m)
def circ(cx,cz,r,n=48):return [(cx+r*math.cos(2*math.pi*i/n),cz+r*math.sin(2*math.pi*i/n)) for i in range(n)]
def woodmat(i):
    m=bpy.data.materials.new('oak%d'%i);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;p=n['Principled BSDF']
    g=n.new('ShaderNodeNewGeometry');mp=n.new('ShaderNodeMapping');mp.inputs['Location'].default_value=(i*7.3,i*3.1,i*5.7);mp.inputs['Scale'].default_value=(1,1,.07) if i<8 else (.07,1,1);l.new(g.outputs['Position'],mp.inputs['Vector'])
    A=n.new('ShaderNodeTexNoise');A.inputs['Scale'].default_value=9;A.inputs['Detail'].default_value=6;A.inputs['Distortion'].default_value=1.6;l.new(mp.outputs[0],A.inputs['Vector'])
    B=n.new('ShaderNodeTexNoise');B.inputs['Scale'].default_value=75;B.inputs['Detail'].default_value=6;B.inputs['Roughness'].default_value=.75;l.new(mp.outputs[0],B.inputs['Vector'])
    M=n.new('ShaderNodeMath');M.operation='MULTIPLY_ADD';M.inputs[1].default_value=.55;l.new(B.outputs['Fac'],M.inputs[0]);H=n.new('ShaderNodeMath');H.operation='MULTIPLY';H.inputs[1].default_value=.5;l.new(A.outputs['Fac'],H.inputs[0]);l.new(H.outputs[0],M.inputs[2])
    r=n.new('ShaderNodeValToRGB');e=r.color_ramp.elements;e[0].position=.38;e[0].color=hexc('#1f130c');e[1].position=.66;e[1].color=hexc(['#7d5a3c','#6e4f35','#866445'][i%3]);x=e.new(.51);x.color=hexc(['#4e3524','#432d1e','#563c29'][i%3])
    l.new(M.outputs[0],r.inputs['Fac']);l.new(r.outputs[0],p.inputs['Base Color']);p.inputs['Roughness'].default_value=.46;p.inputs['Coat Weight'].default_value=.15;p.inputs['Coat Roughness'].default_value=.35
    k=n.new('ShaderNodeBump');k.inputs['Strength'].default_value=.4;k.inputs['Distance'].default_value=.006;l.new(M.outputs[0],k.inputs['Height']);l.new(k.outputs[0],p.inputs['Normal']);return m
V=[woodmat(i) for i in range(8)];R=[woodmat(i) for i in range(8,12)]
def stoneblocks():
    m=mat('blocks','#8d7d6a','#c4b49c',.92,.55,2.4,40);n=m.node_tree.nodes;l=m.node_tree.links;p=n['Principled BSDF']
    g=n.new('ShaderNodeNewGeometry');sx=n.new('ShaderNodeSeparateXYZ');cb=n.new('ShaderNodeCombineXYZ');l.new(g.outputs['Position'],sx.inputs[0]);l.new(sx.outputs['X'],cb.inputs[0]);l.new(sx.outputs['Z'],cb.inputs[1])
    b=n.new('ShaderNodeTexBrick');b.inputs['Scale'].default_value=1;b.inputs['Brick Width'].default_value=.78;b.inputs['Row Height'].default_value=.38;b.inputs['Mortar Size'].default_value=.011;b.inputs['Mortar Smooth'].default_value=.6
    b.inputs['Color1'].default_value=(1,1,1,1);b.inputs['Color2'].default_value=(.68,.66,.63,1);b.inputs['Mortar'].default_value=(.42,.38,.33,1);l.new(cb.outputs[0],b.inputs['Vector'])
    old=p.inputs['Base Color'].links[0].from_socket;mx=n.new('ShaderNodeMix');mx.data_type='RGBA';mx.blend_type='MULTIPLY';mx.inputs[0].default_value=1;l.new(old,mx.inputs[6]);l.new(b.outputs['Color'],mx.inputs[7]);l.new(mx.outputs[2],p.inputs['Base Color'])
    k=n.new('ShaderNodeBump');k.invert=True;k.inputs['Strength'].default_value=.9;k.inputs['Distance'].default_value=.02;l.new(b.outputs['Fac'],k.inputs['Height']);l.new(p.inputs['Normal'].links[0].from_socket,k.inputs['Normal']);l.new(k.outputs[0],p.inputs['Normal']);return m
SB=stoneblocks();ST=mat('dressed','#a4937d','#d2c3ab',.88,.4,3,50);LD=mat('lead','#14110f','#2a2521',.5,.1)
GL=[]
for i,(c,e) in enumerate([('#ffe9c4',5.2),('#ffdca6',4.4),('#fff3dd',5.8),('#f3cf9a',3.6),('#dfe3d2',4.6),('#e9b98a',3.2)]):
    m=bpy.data.materials.new('gl%d'%i);m.use_nodes=True;p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(0,0,0,1);p.inputs['Emission Color'].default_value=hexc(c);p.inputs['Emission Strength'].default_value=e*.38;p.inputs['Roughness'].default_value=.15;GL.append(m)
def box(x0,x1,z0,z1,y0,y1,m,b=.012):
    o=mesh('b',[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m,False)
    d=o.modifiers.new('b','BEVEL');d.width=b;d.segments=3;return o
def window(cx,a,sp,base):
    for off,y,r in((.02,-.0,.05),(.16,-.03,.06),(.31,-.05,.045)):tube(lancet(cx,a,sp,base,off),r,y,ST)
    for off,y,r in((-.05,.12,.055),(-.12,.24,.05)):tube(lancet(cx,a,sp,base,off),r,y,ST)
    y=.33;h=a/2;tube([(cx,base),(cx,sp+a*.25)],.05,y,ST)
    for sgn in(-1,1):
        for off,r in((-.03,.045),(-.1,.025)):tube(lancet(cx+sgn*h,h,sp-.12,base,off),r,y,ST)
    c=(cx,sp+a*.98);tube(circ(*c,a*.43),.045,y,ST,True)
    for k in range(4):tube(circ(c[0]+a*.17*math.cos(k*math.pi/2+math.pi/4),c[1]+a*.17*math.sin(k*math.pi/2+math.pi/4),a*.17),.022,y,ST,True)
    box(cx-a-.42,cx+a+.42,base-.2,base,-.16,.4,ST,.03)
    w=.085;q=.135;random.seed(9);nx=int(a/w)+2;nz=int((sp+1.8*a-base)/q)+3;B={i:([],[]) for i in range(6)}
    for i in range(-nx,nx+1):
        for j in range(-1,nz*2):
            if (i+j)%2:continue
            X=cx+i*w;Z=base+j*q;g=.93;v,f=B[random.choice([0,0,1,1,2,2,3,4,5])];n=len(v);t=random.uniform(-.004,.004)
            v+=[(X-w*g,.4+t,Z),(X,.4,Z-q*g),(X+w*g,.4-t,Z),(X,.4,Z+q*g)];f.append((n,n+1,n+2,n+3))
    for i,(v,f) in B.items():mesh('gl',v,f,GL[i],False)
    mesh('ld',[(cx-a-1,.43,base-1),(cx+a+1,.43,base-1),(cx+a+1,.43,sp+3*a),(cx-a-1,.43,sp+3*a)],[(0,1,2,3)],LD,False)
def stonewall(hole):
    o=wall([hole],th=.9);o.data.materials.clear();o.data.materials.append(SB)
def oak(x0,x1,z1,cols,rows,arch=True,y=-.1):
    # frame-and-panel oak: planks behind, rails and stiles, a pointed moulding at the top of each bay
    st=.13;bw=(x1-x0-st)/cols
    for i in range(cols+1):box(x0+i*bw,x0+i*bw+st,0,z1,y-.09,y+.05,V[i%8],.02)
    zs=[0]+rows+[z1]
    for k,z in enumerate(zs):
        h=.24 if k==0 else .15;zz=z if k==0 else z-h
        for i in range(cols):box(x0+i*bw+st-.004,x0+(i+1)*bw+.004,zz,zz+h,y-.075,y+.05,R[(i+k)%4],.018)
    for i in range(cols):
        xa,xb=x0+i*bw+st,x0+(i+1)*bw;n=3
        for j in range(n):box(xa+(xb-xa)*j/n,xa+(xb-xa)*(j+1)/n,.1,z1-.05,y+.015,y+.05,V[(i*3+j*2+1)%8],.009)
        for k in range(len(zs)-1):
            lo=zs[k]+(.24 if k==0 else 0);hi=zs[k+1]-.15;cx=(xa+xb)/2;a=(xb-xa)/2-.035
            if arch and k==len(zs)-2 and hi-lo>2.2*a:
                for off,r in((0,.02),(-.05,.012)):tube(lancet(cx,a,hi-1.78*a,lo+.02,off),r,y-.005,V[(i+k)%8])
            else:tube([(xa+.03,lo+.03),(xb-.03,lo+.03),(xb-.03,hi-.03),(xa+.03,hi-.03)],.016,y-.0,V[(i+k)%8],True)
    for dz,dy,h in((0,.16,.07),(.07,.22,.09),(.16,.27,.06)):box(x0-.05,x1+.05,z1+dz,z1+dz+h,y-dy,y+.1,R[1],.022)
def pier(cx,z1,y=-.15):
    for dx,dy,r in((0,-.1,.2),(-.27,.05,.13),(.27,.05,.13)):
        P=[(r*1.75,0),(r*1.75,.22),(r*1.45,.3),(r*1.6,.4),(r*1.2,.47),(r,.55),(r,z1-.6),(r*1.2,z1-.55),(r*1.05,z1-.48),(r*1.35,z1-.25),(r*1.85,z1-.1),(r*1.85,z1)]
        v=[]
        for i in range(len(P)-1):
            for k in range(3):v.append(tuple(p+(q-p)*k/3 for p,q in zip(P[i],P[i+1])))
        lathe([(1e-4,0)]+v+[P[-1],(1e-4,z1)],(cx+dx,y+dy,0),ST,64)
    box(cx-.62,cx+.62,z1,z1+.2,y-.45,.1,ST,.03)
def tracerygobo(cx,cz,d,a,h,dist=7):
    d=Vector(d).normalized();c=Vector((cx,0,cz))-d*dist;cu=bpy.data.curves.new('g','CURVE');cu.dimensions='2D';cu.fill_mode='BOTH';H=a/2
    holes=[lancet(sg*H,H*.9,h*.28,-h/2) for sg in(-1,1)]+[circ(0,h*.28+a*1.04,a*.36)]
    for p in [[(-16,-12),(16,-12),(16,14),(-16,14)]]+holes:
        q=cu.splines.new('POLY');q.points.add(len(p)-1)
        for u,z in zip(q.points,p):u.co=(z[0],z[1],0,1)
        q.use_cyclic_u=True
    o=bpy.data.objects.new('g',cu);S.collection.objects.link(o);cu.materials.append(dark);o.location=c;o.rotation_euler=(math.pi/2,0,0);o.visible_camera=o.visible_diffuse=o.visible_glossy=False
bg.inputs[0].default_value=(.8,.78,.82,1);bg.inputs[1].default_value=.16
SD=(.66,.6,-.45)
if kind=='room':
    stonewall(lancet(-4.68,.68,3.6,.95));window(-4.68,.68,3.6,.95)
    oak(-3.52,3.86,4.55,8,[1.35]);pier(4.66,5.2);oak(5.3,8,4.55,3,[1.35])
    tracerygobo(.35,2.6,SD,1.7,3.4);sun(SD,5.5,.03,(1,.76,.5));area((-4.7,-.6,3.2),(-1,-3,0),2,70,(1,.82,.6));area((-3,-8,6),(1,0,2),5,330,(1,.86,.7))
    cam(0,1.7,10.8,2.55)
else:
    stonewall(lancet(0,1.3,3.55,2.0));window(0,1.3,3.55,2.0);oak(-3.3,3.3,1.6,6,[],False)
    area((-3,-8,6),(0,0,2),5,330,(1,.86,.7));area((0,-1,3.6),(0,-3,0),2,60,(1,.82,.6));sun(SD,1.6,.05,(1,.76,.5));cam(0,1.9,4.7,2.75)
t=time.time();bpy.ops.render.render(write_still=True);print(out,round(time.time()-t))
