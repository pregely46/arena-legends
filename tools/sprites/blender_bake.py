"""
EQUIVALENTE PARA BLENDER (NO PROBADO EN ESTA SESIÓN: en el entorno de desarrollo no había Blender instalado).
El pipeline verificado y usado para generar los sprites incluidos es tools/sprites/bake_char.py (three.js en Chrome).
Este script hace lo mismo con Blender 3.6+ / 4.x para quien prefiera Blender en su computadora (Mac o PC).

Uso (desde una terminal):
  blender -b -P tools/sprites/blender_bake.py -- tools/sprites/specs/warrior.json assets-blender/warrior

Genera PNG transparentes sueltos: <salida>/<animacion>/<direccion>_<cuadro>.png (direcciones N, NE, E, SE, S, SW, W, NW).
Luego se pueden empaquetar con el mismo empaquetador de bake_char.py (función pack) o con cualquier herramienta de atlas.
Parámetros de cámara iguales al pipeline verificado: ortográfica, elevación 22°, 56 px por unidad del mundo, celda 224 px.
"""
import bpy, sys, os, json, math

argv = sys.argv[sys.argv.index('--') + 1:]
spec = json.load(open(argv[0])); out = argv[1]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
KAY = os.path.join(ROOT, 'assets-src', 'kaykit')
R = spec['render']; CELL = R['cell']; PPU = R['pxPerUnit']; ELEV = math.radians(R['elevation'])
DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
ANG = [-math.pi / 2, -math.pi / 4, 0, math.pi / 4, math.pi / 2, 3 * math.pi / 4, math.pi, -3 * math.pi / 4]  # ángulos de pantalla (0 = este)

bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.engine = 'BLENDER_EEVEE_NEXT' if hasattr(bpy.types, 'EEVEE_NEXT') or bpy.app.version >= (4, 2, 0) else 'BLENDER_EEVEE'
scn.render.resolution_x = scn.render.resolution_y = CELL
scn.render.film_transparent = True
scn.render.image_settings.file_format = 'PNG'; scn.render.image_settings.color_mode = 'RGBA'
scn.render.filter_size = 1.0

# --- modelo y armas
bpy.ops.import_scene.gltf(filepath=os.path.join(KAY, spec['model']))
char = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'][0]
for a in spec['attach']:
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(KAY, a['file']))
    new = [o for o in bpy.context.scene.objects if o not in before]
    for o in new:
        if o.parent is None:
            o.parent = char; o.parent_type = 'BONE'; o.parent_bone = a['bone']
            o.matrix_parent_inverse.identity()

# --- animaciones (los GLB de animación traen su propia armadura con los mismos huesos: se copian las acciones por nombre de hueso)
actions = {}
for n in spec['animFiles']:
    before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.join(KAY, 'animations', f'Rig_Medium_{n}.glb'))
    for act in set(bpy.data.actions) - before: actions[act.name] = act
    # se descarta la armadura sobrante que importó el archivo de animaciones
    for o in [o for o in bpy.context.scene.objects if o.type == 'ARMATURE' and o is not char]: bpy.data.objects.remove(o, do_unlink=True)

# --- cámara ortográfica con la misma inclinación y escala que el pipeline three.js
cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = CELL / PPU
co = bpy.data.objects.new('cam', cam); scn.collection.objects.link(co); scn.camera = co
dist = 20
co.rotation_euler = (math.pi / 2 - ELEV, 0, 0)
anchor_up = (R['anchorY'] * CELL) / PPU / math.cos(ELEV)     # los pies quedan a anchorY (fracción) desde abajo
co.location = (0, -dist * math.cos(ELEV), dist * math.sin(ELEV) + (CELL / 2 / PPU - R['anchorY'] * CELL / PPU) / math.cos(ELEV))
# --- luces (equivalentes a hemisferio + principal + relleno frío)
for name, loc, energy, color in (('key', (-3, -4, 5), 3.0, (1, 0.96, 0.9)), ('fill', (4, -2, 2), 1.0, (0.7, 0.8, 1.0))):
    ld = bpy.data.lights.new(name, 'SUN'); ld.energy = energy; ld.color = color
    lo = bpy.data.objects.new(name, ld); lo.rotation_euler = (math.radians(55), 0, math.radians(35 if name == 'key' else -50)); scn.collection.objects.link(lo)
world = bpy.data.worlds.new('w'); scn.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.57, 0.65, 1); world.node_tree.nodes['Background'].inputs[1].default_value = 0.6

# --- render
for name, an in spec['anims'].items():
    for seg_i, seg in enumerate(an['segments']):
        act = actions[seg['clip']]
        char.animation_data_create(); char.animation_data.action = act
        fps = scn.render.fps; f0 = seg['t0'] * fps; f1 = seg['t1'] * fps
        for d, ang in enumerate(ANG):
            char.rotation_euler = (0, 0, -(math.atan2(math.cos(ang), math.sin(ang)) - math.pi))  # S mira a la cámara (-Y)
            for i in range(seg['frames']):
                t = i / max(1, seg['frames'] - (0 if an['loop'] and len(an['segments']) == 1 else 1))
                scn.frame_set(int(round(f0 + (f1 - f0) * t)))
                idx = sum(s['frames'] for s in an['segments'][:seg_i]) + i
                path = os.path.join(out, name); os.makedirs(path, exist_ok=True)
                scn.render.filepath = os.path.join(path, f'{DIRS[d]}_{idx:02d}.png'); bpy.ops.render.render(write_still=True)
print('listo:', out)
