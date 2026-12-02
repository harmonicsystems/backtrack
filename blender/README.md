# Blender: exploring a 3D drummer

A sandbox for trying BackTrack's Sticking view in 3D: a drum kit and a drummer whose hands and feet play a Machine
beat from the app's own sticking data. **Nothing here is part of the app.** No page links to this folder, the
service worker doesn't cache it, and `index.html` never loads it. (GitHub Pages does serve the files at
`/backtrack/blender/…`, like any file in the repo, but nobody is sent there.)

## What's here

| File | What it does |
|---|---|
| `build_kit.py` | Builds the kit from simple shapes: the same right-handed four-piece the Kit picture draws from above (`KIT` and `LAND` in `js/views.js`), now with heights and tilts. Puts an invisible marker on every spot a stick or foot lands (`land.R.hat`, `land.L.snare`, `land.R.bell`, `land.K.kick` …). |
| `animate_sticking.py` | Plays a beat: four markers (R, L stick tips, K kick foot, F hi-hat foot) land on their pieces on each stroke and lift in between, higher before a loud stroke or a long gap. |
| `stage_look.py` | A stage: dark room, three coloured spotlights, and a glowing ring on each drum and cymbal in its own colour. After `animate_sticking.py`, each ring flashes on its piece's strokes, as bright as the stroke is loud. Colours are in `COLOURS` at the top. View it with **Z ▸ Rendered**. |
| `rig_drummer.py` | Seats a rigged character on the throne, gives it sticks, and adds IK so its arms and legs follow the markers. Works with a `.glb`, `.gltf` or `.fbx`. |
| `sticking-json.mjs` | Writes `sticking.json` from `js/machine.js` (`stickingOf`). Run it after changing a sticking: `node blender/sticking-json.mjs`. |
| `sticking.json` | All 15 beats' strokes: time in sixteenths (swing included), piece, level. |

## Getting started (new to Blender)

1. Install **Blender** (free, from blender.org). Any version from 4.2 on works; these scripts were tested on 5.3.
2. Open Blender, choose **General**, and switch to the **Scripting** tab along the top.
3. In the text editor: **Open** → `blender/build_kit.py` → press **▶ Run Script**. The kit appears.
4. Open `animate_sticking.py` the same way, change `BEAT = 'funk'` at the top if you like, and run it.
5. Go back to the **Layout** tab, hover over the 3D view and press **Space**: the markers play the beat.
   Middle-mouse drag orbits the view; the numpad's 0 looks through the camera (behind the throne).

Handy keys in the 3D view: **Space** play/stop, **Shift+←** back to the start, **N** side panel, **Z** shading
(Material Preview shows the colours).

### Adding a drummer

Download a rigged character (see below), put it in `blender/characters/` (git ignores that folder), open
`rig_drummer.py`, set `CHARACTER` to the file's full path, and run it after the other two. Expect a rough first
pass: the knees may point the wrong way and the wrists need turning. That tuning, in Pose mode, is the part worth
doing by eye.

### From a terminal (optional)

```
blender --background --python blender/build_kit.py --python blender/animate_sticking.py -- --beat funk --save funk.blend
blender --background --python blender/build_kit.py -- --glb kit.glb      # the kit as glTF, for a web page
```

## The route to a 3D drummer in the app

**The recommendation:** build the kit by script (done here), take a free CC0 rigged character for the drummer, and
let the app move its limbs live with IK, reading `stickingOf()` exactly as the 2D Kit and Body pictures do. Blender
is where the model is made, posed and checked, then exported once as a `.glb`. The web page loads it with
**three.js**, a JavaScript 3D library, imported only when the 3D picture is chosen (as `lab.js` and `export.js`
are), so normal use never downloads it.

**The kit: build it, don't download it.** It's cylinders and cones, and building it from the app's own layout keeps
the 3D kit identical to the 2D one, with no licence to track. Ready-made kits (Sketchfab and the like) are mostly
CC-BY (credit required) or "editorial only", vary wildly in size and detail, and wouldn't match the Kit picture.

**The drummer: a CC0 character.** In order of preference:

- **Quaternius, Universal Base Characters** (quaternius.com): low-poly, already rigged with a standard humanoid
  skeleton, **CC0** (public domain: use, change, ship, no credit needed). The plain, calm look suits BackTrack.
- **MakeHuman / MPFB** (a free Blender add-on): you shape the body yourself, the output is **CC0**, rigged in
  Blender. More realistic and more work.
- **Mixamo** (Adobe, free with an account): a big library and an auto-rigger. Royalty-free in projects, but its
  terms forbid sharing the raw character files, and a `.glb` served by a web page can be downloaded by anyone, so
  it's a grey area for a public app. Fine for exploring on your own computer.

**Driving the limbs: live IK, not baked animation.** The sticking already says where each limb must be at every
moment (`limbAt` in views.js does this in 2D). In 3D the same targets go to an IK solver (three.js ships one, and a
two-bone arm or leg is a short formula), so the drummer follows the timeline exactly: tempo ramps, swing, a beat
changed mid-session, all 15 beats from one model. Baking an animation per beat in Blender would be simpler at first,
but it's 15 files to remake whenever a sticking changes, and it drifts from the timeline under a ramp.

**Effort, roughly:** the kit and these scripts: done. Picking a character, seating it and tuning the pose in
Blender: an evening or two, by eye (yours matters here: grip, wrist angle, how high a stick lifts). The three.js
picture in the app (load the `.glb`, the IK, lighting in day and night, a camera that works upright and sideways,
the phone's speed): a few days. three.js is about 170 KB compressed, fetched once and cached for offline.

**Not decided yet:** whether 3D beats the 2D Kit and Body pictures for practice at all. A good test before the
app: render a few bars here and watch them beside the real beat.
