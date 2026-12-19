"""Draws frames of one film.  blender -b --python film.py -- <film> <out dir> <first> <step> <offset> <percent> <samples> [frame,frame,...]
Frames are numbered at 30 a second; this job draws first, first + step x jobs ... (see the workflow). Background clear, saved as webp."""
import importlib, json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, kit, math
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
film, out, start, step, pct, samples, pick = sys.argv[sys.argv.index("--") + 1:][:7]
os.makedirs(out, exist_ok=True)
scene = kit.start(); F = importlib.import_module(film); F.build()
cd = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cd); scene.collection.objects.link(cam); scene.camera = cam; cd.lens = 56; cd.clip_start, cd.clip_end = .5, 30000
w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True
for n in w.node_tree.nodes:
    if n.type == "BACKGROUND": n.inputs[1].default_value = 0
r, c = scene.render, scene.cycles if hasattr(scene, "cycles") else None
r.engine = "CYCLES"; c = scene.cycles
c.device, c.samples, c.use_adaptive_sampling, c.use_denoising = "CPU", int(samples), False, False
c.max_bounces, c.transparent_max_bounces = 0, 128
c.min_transparent_bounces = 128                            # no random cut-offs: every layer is counted, so nothing is grainy
r.film_transparent = True; r.filter_size = 1.35; r.use_persistent_data = False      # kept data went stale on some runners: a part lost its colour, or was gone for one frame
r.resolution_x, r.resolution_y, r.resolution_percentage = 1080, 1920, int(pct)
scene.view_settings.view_transform = "Standard"
r.image_settings.file_format, r.image_settings.color_mode, r.image_settings.color_depth, r.image_settings.compression = "PNG", "RGBA", "8", 5
total = int(F.END * 30 + .999)
frames = [int(x) for x in pick.split(",")] if pick != "-" else range(int(start), total, int(step))
tracks, t0 = {}, time.time()
for k, f in enumerate(frames):
    (tgt, dist, az, el), tr = F.update(f / 30)
    az, el, T = math.radians(az), math.radians(el), Vector(tgt)
    cam.location = T + dist * Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))); cam.rotation_euler = (T - cam.location).to_track_quat("-Z", "Y").to_euler()
    kit.depth(dist, dist * .42); kit.flush(); r.filepath = os.path.join(os.path.abspath(out), f"{f:05d}.png")
    bpy.ops.render.render(write_still=True)
    print(f"frame {f} {time.time() - t0:.0f}s", flush=True)
json.dump({"end": F.END, "frames": total}, open(os.path.join(out, "film.json"), "w"))
for f in (range(0, total) if start == "0" else frames):                       # where the labels go, every frame
    (tgt, dist, az, el), tr = F.update(f / 30); az, el, T = math.radians(az), math.radians(el), Vector(tgt)
    cam.location = T + dist * Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))); cam.rotation_euler = (T - cam.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    tracks[f] = {n: [round(q.x * 1080, 1), round((1 - q.y) * 1920, 1)] for n, v in tr.items() for q in [world_to_camera_view(scene, cam, Vector(v))]}
json.dump(tracks, open(os.path.join(out, "tracks.json" if start == "0" else f"tracks-{start}.json"), "w"))
