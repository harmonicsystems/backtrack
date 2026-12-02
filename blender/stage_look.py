"""Puts the kit on a stage: a dark room, three coloured spotlights, and a glowing ring on every drum and cymbal,
each piece in its own colour. If animate_sticking.py has run, each ring flashes when its piece is struck, as
loud as the stroke, so you can watch the beat as light.

Order: build_kit.py, then (optionally) animate_sticking.py, then this. It leaves the shells' colour alone, so a
finish you chose in build_kit.py stays. To see it: hover the 3D view, press Z, choose Rendered (or Material
Preview, which shows the glow but not the spotlights' colours as strongly). Space plays the beat.

Change the colours in COLOURS below: one (red, green, blue) per piece, each 0 to 1. GLOW is how bright a ring
rests, FLASH how bright it gets on an accent, DECAY how long a flash takes to fade (seconds).
"""
import json
import math
import os

import bpy

COLOURS = {                 # one colour per piece: a starting palette, not a rule
    'kick':  (0.90, 0.10, 0.12),   # deep red: the lowest, heaviest sound
    'floor': (0.55, 0.15, 0.95),   # violet
    'rack':  (0.95, 0.20, 0.65),   # magenta
    'snare': (1.00, 0.62, 0.10),   # amber: the backbeat
    'hat':   (0.10, 0.85, 0.95),   # cyan: the bright, busy one
    'ride':  (0.20, 0.95, 0.55),   # green
    'crash': (1.00, 0.90, 0.35),   # gold
}
GLOW = 1.5
FLASH = 30.0
DECAY = 0.25
# which kit piece each stroke lights (machine.js STROKES pieces, plus the feet)
LIGHTS = {'hat': 'hat', 'snare': 'snare', 'xstick': 'snare', 'rack': 'rack', 'floor': 'floor',
          'ride': 'ride', 'bell': 'ride', 'crash': 'crash', 'kick': 'kick'}


def glow_material(piece):
    name = f'glow {piece}'
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    b.inputs['Emission Color'].default_value = (*COLOURS[piece], 1)
    b.inputs['Emission Strength'].default_value = GLOW
    return m


def ring(piece):
    """A thin glowing torus round the piece's edge: the batter head's rim, or a cymbal's edge."""
    obj = bpy.data.objects.get(piece)
    if not obj:
        raise LookupError(f'No "{piece}" in the scene: run build_kit.py first')
    old = bpy.data.objects.get(f'{piece} ring')
    if old:
        bpy.data.objects.remove(old)
    dims = obj.data.vertices
    r = max(v.co.x for v in dims)                      # the piece's radius, in its own coordinates
    top = max(v.co.z for v in dims)
    bottom = min(v.co.z for v in dims)
    cymbal = piece in ('hat', 'ride', 'crash')
    bpy.ops.mesh.primitive_torus_add(major_radius=r * 1.01, minor_radius=0.004 if cymbal else 0.006,
                                     major_segments=96, minor_segments=8)
    t = bpy.context.object
    t.name = f'{piece} ring'
    t.data.materials.append(glow_material(piece))
    t.parent = obj
    t.location = (0, 0, bottom if cymbal else top)     # a cymbal glows at its edge, a drum at its hoop
    return t


def stage():
    scene = bpy.context.scene
    world = scene.world or bpy.data.worlds.new('stage')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.004, 0.004, 0.008, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1
    floor = bpy.data.materials.get('floor')
    if floor:   # a dark, slightly glossy stage floor that catches the lights
        b = floor.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (0.02, 0.02, 0.025, 1)
        b.inputs['Roughness'].default_value = 0.3
    plane = bpy.data.objects.get('floor plane')
    if plane:   # wide enough that its edge never shows in the dark
        plane.scale = (5, 5, 1)
    sun = bpy.data.objects.get('sun')
    if sun:
        sun.data.energy = 0.15
    # three spots: magenta from the left, cyan from the right, warm from behind the kit
    spots = [('spot left', (-2.0, 0.2, 2.6), (0.95, 0.25, 0.75)),
             ('spot right', (2.0, 0.4, 2.6), (0.2, 0.7, 1.0)),
             ('spot back', (0.2, 2.4, 3.0), (1.0, 0.7, 0.4))]
    aim = bpy.data.objects.get('snare')
    for name, loc, rgb in spots:
        old = bpy.data.objects.get(name)
        if old:
            bpy.data.objects.remove(old)
        light = bpy.data.lights.new(name, 'SPOT')
        light.energy = 300
        light.color = rgb
        light.spot_size = math.radians(55)
        light.spot_blend = 0.6
        obj = bpy.data.objects.new(name, light)
        scene.collection.objects.link(obj)
        obj.location = loc
        if aim:
            c = obj.constraints.new('TRACK_TO')
            c.target = aim
            c.track_axis = 'TRACK_NEGATIVE_Z'
            c.up_axis = 'UP_Y'


def strokes_json():
    here = [os.path.dirname(os.path.abspath(__file__))] if '__file__' in globals() else []
    here += [os.path.dirname(bpy.path.abspath(t.filepath)) for t in bpy.data.texts if t.filepath]
    for d in here:
        p = os.path.join(d, 'sticking.json')
        if os.path.exists(p):
            return json.load(open(p))
    return None


def fcurves(action):
    if hasattr(action, 'fcurves'):
        return list(action.fcurves)
    out = []   # Blender 4.4+ layered actions
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                out += list(bag.fcurves)
    return out


def flashes():
    """Each ring flashes on its piece's strokes: up at once, as bright as the stroke is loud, fading over DECAY."""
    scene = bpy.context.scene
    beat = scene.get('backtrack_beat')
    data = strokes_json()
    if not beat or not data or beat not in data:
        print('No beat animated yet: the rings glow without flashing (run animate_sticking.py, then this again)')
        return
    bpm, bars, fps = float(scene['backtrack_bpm']), int(scene['backtrack_bars']), scene.render.fps
    per16 = 60 / bpm / 4 * fps
    hits = {p: [] for p in COLOURS}
    for limb, strokes in data[beat]['limbs'].items():
        for s in strokes:
            piece = 'hat' if limb == 'F' else LIGHTS.get(s['piece'])
            lv = s['lv'] * (0.5 if limb == 'F' else 1)        # a foot's chick is softer
            for b in range(bars):
                hits[piece].append(((b * 16 + s['t']) * per16, lv))
    decay = DECAY * fps
    for piece, hs in hits.items():
        if not hs:
            continue
        inp = bpy.data.materials[f'glow {piece}'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
        hs.sort()
        if hs[0][0] > 0:
            inp.default_value = GLOW
            inp.keyframe_insert('default_value', frame=0)
        for n, (f, lv) in enumerate(hs):
            nxt = hs[n + 1][0] if n + 1 < len(hs) else None
            inp.default_value = GLOW + (FLASH - GLOW) * lv
            inp.keyframe_insert('default_value', frame=f)
            end = f + decay
            if nxt is None or nxt > end:
                inp.default_value = GLOW
                inp.keyframe_insert('default_value', frame=end)
        # a flash jumps up on its stroke and fades; between flashes the ring rests at GLOW
        mat = bpy.data.materials[f'glow {piece}'].node_tree
        for fc in fcurves(mat.animation_data.action):
            for kp in fc.keyframe_points:
                kp.interpolation = 'CONSTANT' if abs(kp.co.y - GLOW) < 1e-6 else 'LINEAR'
    print(f'Rings flash on {data[beat]["name"]}\'s strokes')


def main():
    stage()
    for piece in COLOURS:
        ring(piece)
    flashes()


if __name__ == '__main__':
    main()
