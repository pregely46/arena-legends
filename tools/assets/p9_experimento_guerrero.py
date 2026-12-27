# EXPERIMENTO (paquete 09, fase 2): agrega piezas blindadas esqueletizadas al Knight.glb con Blender como módulo de Python (bpy 5.3, gratuito).
# Resultado documentado en docs/PERSONAJES_V010.md: se descartó del juego (a escala de combate no es claramente perceptible). Las rutas son de la máquina de trabajo; ajustarlas para reutilizarlo.
import sys; sys.path.insert(0,'/tmp/claude-0/s/554411137306/scratchpad/bpylib')
import bpy, bmesh, math
from mathutils import Vector, Matrix, Euler
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/home/user/arena-legends/assets-src/kaykit-al8/characters/Knight.glb')
arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
ico=bpy.data.objects.get('Icosphere')
if ico: bpy.data.objects.remove(ico)
mat=bpy.data.materials['knight__AL8_armor']
img=[n.image for n in mat.node_tree.nodes if n.type=='TEX_IMAGE' and n.image.name=='knight_texture'][0]
W,H=img.size; px=list(img.pixels)
def col(u,v):
    x=min(W-1,int(u*W)); y=min(H-1,int(v*H)); i=(y*W+x)*4; return tuple(round(c*255) for c in px[i:i+3])
# paleta (u,v en espacio Blender): acero, acero brillante, rojo, oro (buscar bronce/amarillo en la hoja)
STEEL=(0.428,0.894); STEEL_HI=(0.425,0.921); RED=(0.047,0.613)
best=None
for iu in range(64):
    for iv in range(64):
        u=(iu+.5)/64; v=(iv+.5)/64; r,g,b=col(u,v)
        if r>190 and 130<g<190 and b<90 and (best is None or r+g-b>best[0]): best=(r+g-b,u,v,(r,g,b))
GOLD=(best[1],best[2]) if best else STEEL_HI; print('oro',best)
print('colores',col(*STEEL),col(*STEEL_HI),col(*RED),col(*GOLD))
helm=bpy.data.objects['Knight_Helmet']; hv=[helm.matrix_world@v.co for v in helm.data.vertices]
hb=(min(v.x for v in hv),max(v.x for v in hv),min(v.y for v in hv),max(v.y for v in hv),min(v.z for v in hv),max(v.z for v in hv)); print('helmet bbox',[round(x,3) for x in hb])
def piece(name, bone, builder, uv, material=mat):
    me=bpy.data.meshes.new(name); bm=bmesh.new(); builder(bm); 
    uvl=bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        for l in f.loops: l[uvl].uv=uv
    bm.normal_update(); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(material)
    vg=o.vertex_groups.new(name=bone); vg.add(list(range(len(me.vertices))),1.0,'REPLACE')
    mod=o.modifiers.new('Armature','ARMATURE'); mod.object=arm
    o.parent=arm; o.matrix_parent_inverse=arm.matrix_world.inverted()
    return o
def ell(c,r,rot=(0,0,0),seg=16,rings=10,cut=None):
    def b(bm):
        bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=rings,radius=1.0)
        bmesh.ops.scale(bm,vec=Vector(r),verts=bm.verts)
        bmesh.ops.rotate(bm,cent=(0,0,0),matrix=Euler([math.radians(a) for a in rot],"XYZ").to_matrix(),verts=bm.verts)
        bmesh.ops.translate(bm,vec=Vector(c),verts=bm.verts)
        if cut:
            dl=[f for f in bm.faces if cut(f.calc_center_median())]
            bmesh.ops.delete(bm,geom=dl,context='FACES')
    return b
def torus(c,R,r,seg=24,rs=8,scale=(1,1,1)):
    def b(bm):
        for i in range(seg):
            for j in range(rs): pass
        verts=[]
        for i in range(seg):
            a=2*math.pi*i/seg; row=[]
            for j in range(rs):
                t=2*math.pi*j/rs
                x=(R+r*math.cos(t))*math.cos(a)*scale[0]; y=(R+r*math.cos(t))*math.sin(a)*scale[1]; z=r*math.sin(t)*scale[2]
                row.append(bm.verts.new((x+c[0],y+c[1],z+c[2])))
            verts.append(row)
        for i in range(seg):
            for j in range(rs): bm.faces.new((verts[i][j],verts[(i+1)%seg][j],verts[(i+1)%seg][(j+1)%rs],verts[i][(j+1)%rs]))
    return b
out=[]
for s,sx in (('l',1),('r',-1)):
    # hombreras: cúpula doble (plancha + reborde dorado)
    out.append(piece(f'Knight_Pauldron_{s}',f'upperarm.{s}',ell((sx*0.40,0.02,1.255),(0.27,0.25,0.12),rot=(0,sx*-14,0),seg=20,rings=10,cut=lambda p:(p.z-1.255)<-0.035),STEEL))
    out.append(piece(f'Knight_PauldronRim_{s}',f'upperarm.{s}',torus((sx*0.40,0.02,1.215),0.24,0.022,seg=24,rs=6,scale=(1.0,0.95,1.0)),GOLD))
    # rodilleras
    out.append(piece(f'Knight_Kneecop_{s}',f'lowerleg.{s}',ell((sx*0.171,-0.095,0.30),(0.105,0.085,0.115),seg=14,rings=8,cut=lambda p:p.y>-0.095+0.02),STEEL_HI))
    # brazales (antebrazo)
    out.append(piece(f'Knight_Vambrace_{s}',f'lowerarm.{s}',ell((sx*0.585,0.0,1.12),(0.17,0.175,0.175),seg=16,rings=8),STEEL))
# gorjal
out.append(piece('Knight_Gorget','chest',torus((0,0.09,1.285),0.30,0.05,seg=28,rs=8,scale=(1.0,1.0,0.8)),STEEL_HI))
# emblema del pecho (rombo dorado) y cinturón
out.append(piece('Knight_ChestGem','chest',ell((0,-0.325,0.86),(0.085,0.04,0.115),seg=4,rings=2),GOLD))
out.append(piece('Knight_Belt','hips',torus((0,0.0,0.60),0.37,0.035,seg=28,rs=6,scale=(1.0,0.93,1.0)),GOLD))
# cresta del yelmo
cy=(hb[2]+hb[3])/2
out.append(piece('Knight_Crest','head',ell((0,cy,hb[5]-0.12),(0.03,0.34,0.15),seg=10,rings=8,cut=lambda p:p.z<hb[5]-0.12-0.02),RED))
print('piezas',[o.name for o in out])
bpy.ops.export_scene.gltf(filepath='/tmp/claude-0/s/554411137306/scratchpad/Knight_p9.glb',export_format='GLB',export_animations=False,export_skins=True,export_apply=False)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/claude-0/s/554411137306/scratchpad/Knight_p9.blend')
