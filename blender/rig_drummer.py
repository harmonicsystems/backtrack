"""Seats a rigged character on the throne and lets the sticking drive it (the step after animate_sticking.py).

Give it any humanoid with a skeleton: a .glb/.gltf (Quaternius, MakeHuman/MPFB, your own) or an .fbx (Mixamo). It
  1. imports the character, turns it to face the kit and scales it to about 1.75 m;
  2. lowers the hips to the throne;
  3. gives each hand a stick whose tip is the R or L marker, and adds inverse kinematics (IK) so the arm reaches for
     the stick's grip and the legs reach for the K and F markers on the pedals. Blender then works out every elbow,
     shoulder and knee for each frame.

Order: build_kit.py, animate_sticking.py, then this. Set CHARACTER below (inside Blender), or from a terminal:
  blender --background --python blender/build_kit.py --python blender/animate_sticking.py \
          --python blender/rig_drummer.py -- --character ~/Downloads/character.glb --save drummer.blend

Skeletons name their bones differently. This looks for bones whose names say hand / forearm / foot / shin and
right / left in the usual ways (mixamorig:RightHand, hand.R, Hand_R, ...). If it can't find one, it prints every
bone's name: put the right ones in BONES below.

Expect a rough first result: the knees may point the wrong way (that needs a "pole target") and the wrists will
want turning. Tuning those by eye, in Blender's Pose mode, is the exploring part.
"""
import math
import os
import re
import sys

import bpy
from mathutils import Vector

CHARACTER = ''           # full path to a .glb, .gltf or .fbx
HEIGHT = 1.75            # metres
SEAT = 0.56              # where the hips sit (the throne's top is 0.54)
BONES = {}               # e.g. {'hand.R': 'mixamorig:RightHand', 'hand.L': ..., 'foot.R': ..., 'foot.L': ...}
STICK = 0.40             # a 16-inch stick
GRIP = (0.0, -0.30, 0.10)   # the grip relative to the stick's tip: back toward the drummer and up


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    get = lambda k, d: a[a.index(k) + 1] if k in a else d
    return os.path.expanduser(get('--character', CHARACTER)), get('--save', None)


def import_character(path):
    before = set(bpy.data.objects)
    ext = os.path.splitext(path)[1].lower()
    if ext in ('.glb', '.gltf'):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == '.fbx':
        bpy.ops.import_scene.fbx(filepath=path)
    else:
        raise ValueError('Use a .glb, .gltf or .fbx file')
    new = [o for o in bpy.data.objects if o not in before]
    arms = [o for o in new if o.type == 'ARMATURE']
    if not arms:
        raise LookupError('No skeleton (armature) in that file: it needs to be a rigged character')
    return arms[0], new


SIDE = {'R': r'(right|(^|[^a-z])r([^a-z]|$))', 'L': r'(left|(^|[^a-z])l([^a-z]|$))'}


def find_bone(arm, part, side):
    """hand / foot, R / L: by BONES, else by name."""
    if f'{part}.{side}' in BONES:
        return arm.data.bones[BONES[f'{part}.{side}']]
    hits = [b for b in arm.data.bones
            if re.search(part, b.name.lower()) and re.search(SIDE[side], b.name.lower().replace('mixamorig:', ''))
            and not re.search(r'(index|middle|ring|pinky|thumb|toe|end|twist|ik|pole)', b.name.lower())]
    if not hits:
        print('Bones in this skeleton:\n  ' + '\n  '.join(b.name for b in arm.data.bones))
        raise LookupError(f'No {part} bone on the {side} side: name it in BONES at the top of rig_drummer.py')
    return min(hits, key=lambda b: len(b.name))   # the plainest name: "RightHand" over "RightHandIndex1"


def world(arm, v):
    return arm.matrix_world @ v


def place(arm, objects, hand_r):
    """Face the kit (+Y), stand at full HEIGHT, then sit: the hips to SEAT over the throne."""
    roots = [o for o in objects if o.parent is None]
    zs = [world(arm, b.head_local).z for b in arm.data.bones] + [world(arm, b.tail_local).z for b in arm.data.bones]
    scale = HEIGHT / max(1e-6, max(zs) - min(zs))
    facing_away = world(arm, hand_r.head_local).x > 0   # the right hand on +X: already faces +Y, away from the camera
    for o in roots:
        o.scale = [s * scale for s in o.scale]
        if not facing_away:
            o.rotation_euler.z += math.pi
    bpy.context.view_layer.update()
    thigh = hand_parent_chain_root(arm)
    hip_z = world(arm, thigh.head_local).z if thigh else (max(zs) - min(zs)) * scale * 0.53
    for o in roots:
        o.location.z += SEAT - hip_z
        o.location.y += -0.04
    bpy.context.view_layer.update()
    return scale


def hand_parent_chain_root(arm):
    try:
        foot = find_bone(arm, 'foot', 'R')
    except LookupError:
        return None
    b = foot
    for _ in range(2):
        b = b.parent or b
    return b   # the thigh


def stick(name, tip):
    """A grip empty that follows the tip marker, and a stick from the grip that always points at the tip."""
    grip = bpy.data.objects.get(f'{name} grip') or bpy.data.objects.new(f'{name} grip', None)
    if grip.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(grip)
    grip.parent = tip
    grip.location = GRIP
    old = bpy.data.objects.get(f'{name} stick')
    if old:
        bpy.data.objects.remove(old)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.007, depth=STICK, location=(0, 0, 0))
    s = bpy.context.object
    s.name = f'{name} stick'
    for v in s.data.vertices:        # the origin at the grip end, the stick along +Z
        v.co.z += STICK / 2 - 0.06   # 6 cm of stick behind the hand
    s.parent = grip
    s.location = (0, 0, 0)
    c = s.constraints.new('DAMPED_TRACK')
    c.target = tip
    c.track_axis = 'TRACK_Z'
    return grip


def ik(arm, bone_name, target, chain=2):
    pb = arm.pose.bones[bone_name]
    c = pb.constraints.get('BackTrack IK') or pb.constraints.new('IK')
    c.name = 'BackTrack IK'
    c.target = target
    c.chain_count = chain
    c.use_tail = True


def main():
    path, save = args()
    if not path:
        raise ValueError('Set CHARACTER at the top (or pass --character path)')
    for need in ('R', 'L', 'K', 'F'):
        if need not in bpy.data.objects:
            raise LookupError('Run build_kit.py and animate_sticking.py first')
    arm, objects = import_character(path)
    hand_r, hand_l = find_bone(arm, 'hand', 'R'), find_bone(arm, 'hand', 'L')
    foot_r, foot_l = find_bone(arm, 'foot', 'R'), find_bone(arm, 'foot', 'L')
    scale = place(arm, objects, hand_r)
    grip_r, grip_l = stick('R', bpy.data.objects['R']), stick('L', bpy.data.objects['L'])
    # the forearm's tail is the wrist: IK on the forearm (hand's parent) brings the wrist to the grip
    ik(arm, hand_r.parent.name, grip_r)
    ik(arm, hand_l.parent.name, grip_l)
    # the shin's tail is the ankle: the right foot on the kick (K), the left on the hi-hat pedal (F)
    ik(arm, foot_r.parent.name, bpy.data.objects['K'])
    ik(arm, foot_l.parent.name, bpy.data.objects['F'])
    for name in ('R stick', 'L stick'):
        bpy.data.objects[name].hide_render = False
    print(f'Drummer seated: scaled ×{scale:.3g}; IK on {hand_r.parent.name}, {hand_l.parent.name}, '
          f'{foot_r.parent.name}, {foot_l.parent.name}')
    if save:
        bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(save))


if __name__ == '__main__':
    main()
