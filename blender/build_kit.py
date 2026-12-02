"""Builds BackTrack's drum kit in Blender: the same classic four-piece the Sticking view draws from above
(js/views.js KIT and LAND), now in 3D. Kick, snare, one rack tom, one floor tom, hi-hat with its pedal, a crash
on the left, the ride on the right, and a throne for the drummer. Right-handed, seen from the throne.

It also places an "empty" (an invisible marker) at every spot a stick or foot lands, named like the app's strokes:
land.R.hat, land.L.snare, land.R.bell, land.K.kick, land.F.hat ... animate_sticking.py moves the limbs to these.

Run it either way:
  - In Blender: Scripting tab > Open > this file > Run Script (the ▶ button). It clears the scene first.
  - From a terminal: blender --background --python blender/build_kit.py -- --save kit.blend --glb kit.glb

Units are metres. +Y points from the throne toward the kit, +X to the drummer's right, +Z up.
"""
import math
import sys

import bpy

# ---- The layout, copied from js/views.js (KIT: units 86 across, 64 down, the drummer at the bottom). ----
U = 0.019                    # metres per unit: the 22-inch kick is 29.3 units across
THRONE = (40, 68)            # where the drummer sits, in the same units (at the picture's bottom edge)

KIT = {                      # x, y (from views.js), radius or kick width/depth (units), height of the top (m), tilt (deg)
    'kick':  dict(x=46, y=17, w=29.3, h=18.7, z=0.28),
    'rack':  dict(x=35, y=20, r=8.7, z=0.80, depth=0.25, tilt=18),
    'snare': dict(x=31, y=50, r=9.3, z=0.65, depth=0.14, tilt=4),
    'floor': dict(x=70, y=51, r=10.7, z=0.58, depth=0.40, tilt=0),
    'hat':   dict(x=12, y=43, r=9.3, z=0.86, cym=True, tilt=0),
    'crash': dict(x=13, y=14, r=12, z=1.28, cym=True, tilt=16),
    'ride':  dict(x=71, y=16, r=13.3, z=1.05, cym=True, tilt=10),
}
# Where each hand lands on each stroke's piece: (kit piece, dx, dy) in units of the piece's radius from its centre,
# dy + = toward the drummer. Straight from views.js LAND, so the 3D hands land where the 2D ones do.
LAND = {
    'R': {'hat': ('hat', .5, .35), 'snare': ('snare', .32, .12), 'xstick': ('snare', .74, .5), 'rack': ('rack', .3, .3),
          'floor': ('floor', -.1, .2), 'ride': ('ride', -.38, .42), 'bell': ('ride', 0, 0), 'crash': ('crash', .4, .45)},
    'L': {'hat': ('hat', -.4, .45), 'snare': ('snare', -.3, .12), 'xstick': ('snare', -.74, .5), 'rack': ('rack', -.3, .3),
          'floor': ('floor', -.5, .25), 'ride': ('ride', -.62, .3), 'bell': ('ride', -.12, .06), 'crash': ('crash', .05, .55)},
}
PEDALS = {'kick': (46, 26.4, 5.2, 15.5), 'hat': (14, 47, 4.8, 14.5)}   # x, top, width, length (units), from views.js


def to_m(x, y):
    """App units (x right, y toward the drummer) to Blender metres, the throne at the origin."""
    return ((x - THRONE[0]) * U, (THRONE[1] - y) * U)


# ---- materials: the app's muted warm palette ----
def material(name, rgb, metal=0.0, rough=0.5):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    return m


def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def add(obj, name, mat=None, parent=None):
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def cylinder(name, r, depth, loc, mat, rot=(0, 0, 0), verts=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    return add(bpy.context.object, name, mat)


def build():
    clear_scene()
    shell = material('shell', (0.32, 0.15, 0.08), rough=0.35)        # a warm wood finish
    head = material('head', (0.92, 0.89, 0.82), rough=0.7)           # coated heads
    bronze = material('bronze', (0.78, 0.58, 0.28), metal=1, rough=0.3)
    steel = material('steel', (0.6, 0.6, 0.62), metal=1, rough=0.25)
    seat = material('seat', (0.12, 0.12, 0.12), rough=0.8)
    floor_mat = material('floor', (0.30, 0.27, 0.24), rough=0.9)

    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0.6, 0))
    add(bpy.context.object, 'floor plane', floor_mat)
    cylinder('throne', 0.18, 0.08, (0, 0, 0.50), seat)
    cylinder('throne stand', 0.02, 0.46, (0, 0, 0.23), steel, verts=12)

    pieces = {}
    for name, k in KIT.items():
        x, y = to_m(k['x'], k['y'])
        if name == 'kick':
            # on its side, the batter head facing the drummer
            r, d = k['w'] * U / 2, k['h'] * U
            obj = cylinder('kick', r, d, (x, y, r), shell, rot=(math.radians(90), 0, 0))
            cylinder('kick head', r * 0.97, 0.004, (0, 0, d / 2 + 0.001), head).parent = obj
        elif k.get('cym'):
            r = k['r'] * U
            bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=r, radius2=r * 0.15, depth=r * 0.12,
                                            location=(x, y, k['z']), rotation=(math.radians(k['tilt']), 0, 0))
            obj = add(bpy.context.object, name, bronze)
            if name == 'hat':   # the bottom hat, a hair below, upside down
                bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=r, radius2=r * 0.15, depth=r * 0.12,
                                                location=(x, y, k['z'] - r * 0.14), rotation=(math.pi, 0, 0))
                add(bpy.context.object, 'hat bottom', bronze)
            cylinder(f'{name} stand', 0.012, k['z'], (x, y, k['z'] / 2), steel, verts=12)
        else:
            r, d = k['r'] * U, k['depth']
            obj = cylinder(name, r, d, (x, y, k['z'] - d / 2), shell, rot=(math.radians(k['tilt']), 0, 0))
            cylinder(f'{name} head', r * 0.98, 0.004, (0, 0, d / 2 + 0.001), head).parent = obj
            if name != 'rack':   # the rack tom sits on the kick
                cylinder(f'{name} stand', 0.012, k['z'] - d, (x, y, (k['z'] - d) / 2), steel, verts=12)
        pieces[name] = obj

    for name, (px, top, w, length) in PEDALS.items():
        x, y = to_m(px, top + length / 2)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, 0.03))
        p = add(bpy.context.object, f'{name} pedal', steel)
        p.scale = (w * U, length * U, 0.02)

    bpy.context.view_layer.update()
    landings(pieces)
    camera_and_light()
    return pieces


def surface(piece, dx, dy):
    """A point on a piece's top surface, dx/dy in its radius, as a local offset (the piece may be tilted)."""
    k = KIT[piece]
    r = k['r'] * U
    top = (k['r'] * U * 0.06) if k.get('cym') else k['depth'] / 2 + 0.005
    return (dx * r, -dy * r, top)


def landings(pieces):
    """An empty on every landing point, parented to its piece so it follows a tilt or a move."""
    def empty(name, parent, local):
        e = bpy.data.objects.new(name, None)
        e.empty_display_type = 'SPHERE'
        e.empty_display_size = 0.015
        bpy.context.scene.collection.objects.link(e)
        e.parent = parent
        e.location = local
        return e

    for hand, table in LAND.items():
        for stroke, (piece, dx, dy) in table.items():
            empty(f'land.{hand}.{stroke}', pieces[piece], surface(piece, dx, dy))
    # the feet: on the pedals' far ends (where the ball of the foot presses)
    for limb, pedal in (('K', 'kick'), ('F', 'hat')):
        px, top, w, length = PEDALS[pedal]
        x, y = to_m(px, top + length * 0.35)
        e = bpy.data.objects.new(f'land.{limb}.{pedal}', None)
        e.empty_display_type = 'SPHERE'
        e.empty_display_size = 0.015
        e.location = (x, y, 0.05)
        bpy.context.scene.collection.objects.link(e)


def camera_and_light():
    scene = bpy.context.scene
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(cam)
    cam.location = (0.0, -1.6, 1.9)              # behind and above the throne, looking over the drummer's shoulders
    cam.rotation_euler = (math.radians(62), 0, 0)
    cam.data.lens = 32
    scene.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3
    sun.rotation_euler = (math.radians(40), math.radians(-20), math.radians(30))
    scene.collection.objects.link(sun)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    build()
    if '--save' in args:
        bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(args[args.index('--save') + 1]))
    if '--glb' in args:   # glTF binary: what a web page loads (three.js GLTFLoader)
        bpy.ops.export_scene.gltf(filepath=args[args.index('--glb') + 1], export_format='GLB', export_lights=False)
    print('BackTrack kit built:', ', '.join(KIT))


if __name__ == '__main__':
    main()
