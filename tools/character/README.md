# Character pipeline

Builds `public/models/jason.glb` from the Tripo multi-view export (not in git, about 180 MB).

1. Put the export at `g1/raw.glb` in a working folder and copy these scripts there.
2. Run `blender -b --python sN.py` for s1 to s4: weld and colour, cut the glasses, repair the head and open the eye sockets, cloth folds.
3. `s5.py` reduces to about 52k triangles, unwraps and bakes; `tex.py` (numpy, scipy, Pillow) cleans the textures.
4. `s6.py` adds eyes, glasses, sleeve hems, the rig and the shape keys (`blink`, `lookX`, `lookY`), then save the scene as `before.blend`.
5. `s7.py` (run on `before.blend`) cuts the sleeves from the torso, rebuilds the arms and their weights, adds the humerus and twist bones and the `bend` / `raise` shape keys, then exports `jason_raw.glb`. `pose.py` renders the test poses with elbow, wrist and sleeve close-ups.
6. `node pack.mjs jason_raw.glb jason.glb` applies meshopt and KTX2. It needs `@gltf-transform/{core,extensions,functions}`, `meshoptimizer`, `ktx2-encoder` and `sharp`, which are not site dependencies.
