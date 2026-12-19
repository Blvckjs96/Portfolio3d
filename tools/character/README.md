# Character pipeline

Builds `public/models/jason.glb` from the Tripo multi-view export (not in git, about 180 MB).

1. Put the export at `g1/raw.glb` in a working folder and copy these scripts there.
2. Run `blender -b --python sN.py` for s1 to s4: weld and colour, cut the glasses, repair the head and open the eye sockets, cloth folds.
3. `s5.py` reduces to about 52k triangles, unwraps and bakes; `tex.py` (numpy, scipy, Pillow) cleans the textures.
4. `s6.py` adds eyes, glasses, sleeve hems, the rig and the shape keys (`blink`, `lookX`, `lookY`), then exports `jason_raw.glb`.
5. `node pack.mjs jason_raw.glb jason.glb` applies meshopt and KTX2. It needs `@gltf-transform/{core,extensions,functions}`, `meshoptimizer`, `ktx2-encoder` and `sharp`, which are not site dependencies.
