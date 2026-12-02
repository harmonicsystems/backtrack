"""Plays one of BackTrack's Machine beats on the 3D kit, from the app's own sticking (blender/sticking.json).

Four markers, one per limb, as in the Sticking view: R and L (the stick tips: R dark, L light), K (the kick foot),
F (the hi-hat foot). Each lands on its piece exactly on its stroke and is lifted in between: higher for a louder
next stroke and for a longer gap, as the Kit picture's limbs are. Swing is in the stroke times already.

These markers are what a rigged drummer's hands and feet will follow later (inverse kinematics: the arm works out
its own elbow and shoulder from where the hand must be). rig_drummer.py hooks a character up to them.

Run build_kit.py first (it makes the landing points), then this. In Blender: Scripting tab > Open > Run Script,
then press Space in the 3D view to play. From a terminal:
  blender --background --python blender/build_kit.py --python blender/animate_sticking.py -- --beat funk --save funk.blend
Change BEAT / BPM / BARS below when running it inside Blender.
"""
import json
import os
import sys

import bpy

BEAT = 'funk'      # rock funk boombap njs shuffle disco house techno electro break trap dnb onedrop bossa clave
BPM = None         # None = the beat's usual tempo
BARS = 4
FPS = 60
JSON = None        # None = sticking.json next to this script (run `node blender/sticking-json.mjs` to refresh it)


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    get = lambda k, d: a[a.index(k) + 1] if k in a else d
    return get('--beat', BEAT), get('--bpm', BPM), int(get('--bars', BARS)), get('--save', None)


def find_json():
    if JSON:
        return JSON
    here = os.path.dirname(bpy.data.filepath) if bpy.data.filepath else ''
    candidates = [os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sticking.json')] if '__file__' in globals() else []
    candidates += [os.path.join(here, 'sticking.json'), os.path.join(here, 'blender', 'sticking.json')]
    # inside Blender's text editor __file__ is the text block's name; its own path is the reliable one
    for t in bpy.data.texts:
        if t.filepath:
            candidates.append(os.path.join(os.path.dirname(bpy.path.abspath(t.filepath)), 'sticking.json'))
    for c in candidates:
        if os.path.exists(c):
            return c
    raise FileNotFoundError('sticking.json not found: set JSON at the top of this script to its full path')


def marker(name, shape, size, rgb):
    old = bpy.data.objects.get(name)
    if old:
        bpy.data.objects.remove(old)
    if shape == 'ball':
        bpy.ops.mesh.primitive_uv_sphere_add(radius=size, segments=24, ring_count=12)
    else:
        bpy.ops.mesh.primitive_cube_add(size=size)
    obj = bpy.context.object
    obj.name = name
    m = bpy.data.materials.get(f'limb {name}') or bpy.data.materials.new(f'limb {name}')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*rgb, 1)
    obj.data.materials.append(m)
    return obj


def landing(limb, piece):
    e = bpy.data.objects.get(f'land.{limb}.{piece}')
    if not e:
        raise LookupError(f'No landing point land.{limb}.{piece}: run build_kit.py first')
    return e.matrix_world.translation.copy()


def key(obj, frame, loc):
    obj.location = loc
    obj.keyframe_insert('location', frame=frame)


def set_eases(obj, eases):
    """Down into a stroke speeds up (ease in), the rebound slows as it rises (ease out)."""
    fcurves = []
    act = obj.animation_data.action
    if hasattr(act, 'fcurves'):
        fcurves = list(act.fcurves)
    else:   # Blender 4.4+ layered actions
        for layer in act.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    fcurves += list(bag.fcurves)
    for fc in fcurves:
        for kp, ease in zip(fc.keyframe_points, eases):
            kp.interpolation = 'QUAD'
            kp.easing = ease


def animate(beat, bpm, bars):
    data = json.load(open(find_json()))
    if beat not in data:
        raise KeyError(f'{beat}: choose one of {", ".join(data)}')
    B = data[beat]
    bpm = float(bpm or B['bpm'])
    frames_per_16th = 60 / bpm / 4 * FPS
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 0, round(bars * 16 * frames_per_16th) - 1

    looks = {'R': ('ball', .022, (0.10, 0.09, 0.08)), 'L': ('ball', .022, (0.95, 0.93, 0.88)),
             'K': ('box', .05, (0.10, 0.09, 0.08)), 'F': ('box', .05, (0.95, 0.93, 0.88))}
    for limb, (shape, size, rgb) in looks.items():
        obj = marker(limb, shape, size, rgb)
        strokes = B['limbs'][limb]
        if not strokes:   # the hi-hat foot in most beats: resting on its pedal, the hat closed
            obj.location = landing('F', 'hat') if limb == 'F' else landing(limb, 'kick')
            continue
        foot = limb in 'KF'
        # every stroke over the bars, plus the next bar's first one so the last lift is right
        hits = [(b * 16 + s['t'], s) for b in range(bars + 1) for s in strokes]
        eases = []
        for n, (t, s) in enumerate(hits):
            pos = landing(limb, s['piece'])
            frame = t * frames_per_16th
            if frame > scene.frame_end + 1:
                break
            key(obj, frame, pos)
            eases.append('EASE_OUT')
            if n + 1 < len(hits):
                t2, s2 = hits[n + 1]
                gap = (t2 - t) * 60 / bpm / 4                       # seconds to the next stroke
                nxt = landing(limb, s2['piece'])
                mid = (pos + nxt) / 2
                lift = (0.03 + min(gap, .5) * 0.25) * (0.5 + 0.5 * s2['lv'])
                mid.z += lift * (0.4 if foot else 1)                 # a foot rocks on the pedal, a hand rises
                key(obj, (t + t2) / 2 * frames_per_16th, mid)
                eases.append('EASE_IN')
        set_eases(obj, eases)
    # remembered on the scene, so stage_look.py can flash the pieces on the same strokes
    scene['backtrack_beat'], scene['backtrack_bpm'], scene['backtrack_bars'] = beat, bpm, bars
    print(f'{B["name"]} at {bpm:g} bpm, {bars} bars: {scene.frame_end + 1} frames at {FPS} fps')


def main():
    beat, bpm, bars, save = args()
    animate(beat, bpm, bars)
    if save:
        bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(save))


if __name__ == '__main__':
    main()
