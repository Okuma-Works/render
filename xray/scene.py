"""The X-ray house: one Blender script, five test frames.  blender -b --python scene.py -- <shot> <out>
Everything is see-through and lit from within: a material is brightest where a surface turns away from the camera, so
curved things draw their own outline. Writes raw.png (no type) and anchors.json (where the labels go, in pixels)."""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

SHOT, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
W, H = 1080, 1920
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- materials ----------
def rgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]

AMBER = "#F0A35A"
BLUE, PALE, CREAM, RED, DEEP, SEA = "#5F86B4", "#B9D3EE", "#FFE9C4", "#FF5A2E", "#2B4468", "#3E8FB0"
_m = {}
def xray(color, fill=.05, rim=.8, power=2.2, strength=1.0):
    key = (color, fill, rim, power, strength)
    if key in _m: return _m[key]
    m = bpy.data.materials.new("x")
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, mix = n.new("ShaderNodeOutputMaterial"), n.new("ShaderNodeMixShader")
    tr, em, lw = n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeEmission"), n.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = .5
    pw = n.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = power
    ml = n.new("ShaderNodeMath"); ml.operation = "MULTIPLY_ADD"; ml.use_clamp = True
    ml.inputs[1].default_value, ml.inputs[2].default_value = rim, fill
    em.inputs["Color"].default_value, em.inputs["Strength"].default_value = rgb(color), strength
    l.new(lw.outputs["Facing"], pw.inputs[0]); l.new(pw.outputs[0], ml.inputs[0]); l.new(ml.outputs[0], mix.inputs[0])
    l.new(tr.outputs[0], mix.inputs[1]); l.new(em.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], out.inputs["Surface"])
    _m[key] = m
    return m

def line(color, a=.9, s=1.0): return xray(color, a, 0, 1, s)

# ---------- drawing ----------
class Pen:
    """Draws in house metres at an origin and scale."""
    def __init__(self, o=(0, 0, 0), s=1.0, turn=0.0):
        self.o, self.s, self.c, self.sn, self.lines = Vector(o), s, math.cos(turn), math.sin(turn), {}
    def p(self, x, y, z):
        return self.o + self.s * Vector((x * self.c - y * self.sn, x * self.sn + y * self.c, z))
    def mesh(self, verts, faces, mat, smooth=False):
        me = bpy.data.meshes.new("m"); me.from_pydata([self.p(*v) for v in verts], [], faces)
        me.materials.append(mat)
        if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.update()
        ob = bpy.data.objects.new("m", me); scene.collection.objects.link(ob)
        return ob
    def path(self, pts, r, mat, closed=False):
        self.lines.setdefault((mat.name, r), (mat, []))[1].append(([self.p(*q) for q in pts], closed))
    def box(self, a, b, mat, edge=None, r=.018):
        (x0, y0, z0), (x1, y1, z1) = a, b
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        if mat: self.mesh(v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)
        if edge:
            self.path(v[:4], r, edge, True); self.path(v[4:], r, edge, True)
            for i in range(4): self.path([v[i], v[i + 4]], r, edge)
    def soft(self, a, b, mat, bevel=.12):
        """A rounded box: furniture."""
        c, d = [(p + q) / 2 for p, q in zip(a, b)], [abs(q - p) for p, q in zip(a, b)]
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = Vector((v.co.x * d[0], v.co.y * d[1], v.co.z * d[2]))
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(d) * .45), segments=5, profile=.5, affect="EDGES")
        verts = [(v.co.x + c[0], v.co.y + c[1], v.co.z + c[2]) for v in bm.verts]
        bm.verts.index_update()
        faces = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free()
        self.mesh(verts, faces, mat, True)
    def ball(self, c, r, mat):
        n, k = 20, 12
        v = [(c[0] + r * math.sin(math.pi * j / k) * math.cos(2 * math.pi * i / n), c[1] + r * math.sin(math.pi * j / k) * math.sin(2 * math.pi * i / n), c[2] + r * math.cos(math.pi * j / k)) for j in range(k + 1) for i in range(n)]
        self.mesh(v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(k) for i in range(n)], mat, True)
    def lathe(self, prof, c, axis, mat, n=96):
        """Spins a (radius, height) outline round the y axis (axis='y') or z axis."""
        v = []
        for r, h in prof:
            for i in range(n):
                a = 2 * math.pi * i / n
                v.append((c[0] + r * math.cos(a), c[1] + h, c[2] + r * math.sin(a)) if axis == "y" else (c[0] + r * math.cos(a), c[1] + r * math.sin(a), c[2] + h))
        self.mesh(v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)], mat, True)
    def ring(self, c, rad, r, mat, axis="y", n=96):
        self.path([(c[0] + rad * math.cos(2 * math.pi * i / n), c[1], c[2] + rad * math.sin(2 * math.pi * i / n)) if axis == "y" else (c[0] + rad * math.cos(2 * math.pi * i / n), c[1] + rad * math.sin(2 * math.pi * i / n), c[2]) for i in range(n)], r, mat, True)
    def sheet(self, x0, y0, x1, y1, f, mat, nx=60, ny=46):
        v = [(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, f(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny)) for j in range(ny + 1) for i in range(nx + 1)]
        self.mesh(v, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)], mat, True)
    def done(self):
        for mat, splines in self.lines.values():
            pass
        for (_, r), (mat, splines) in self.lines.items():
            cu = bpy.data.curves.new("c", "CURVE"); cu.dimensions = "3D"
            cu.bevel_depth, cu.bevel_resolution = r * self.s, 3
            for pts, closed in splines:
                sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1); sp.use_cyclic_u = closed
                for q, co in zip(sp.points, pts): q.co = (*co, 1)
            cu.materials.append(mat)
            scene.collection.objects.link(bpy.data.objects.new("c", cu))
        self.lines = {}

# ---------- the things ----------
def palm(d, x, y, z, h, lean, seed):
    rnd = random.Random(seed)
    trunk, vein = xray(PALE, .04, .75, 1.6), line(PALE, .75)
    pts = [(x + lean * (t / 14) ** 2, y + .25 * lean * (t / 14) ** 2, z + h * t / 14) for t in range(15)]
    d.path(pts, .11, trunk)
    for q in pts[1:]: d.ring(q, .125, .012, vein, "z", 20)
    top = pts[-1]
    for k in range(13):
        a = 2 * math.pi * k / 13 + rnd.uniform(-.15, .15); L = rnd.uniform(1.7, 2.3); up = rnd.uniform(.35, 1.0)
        rib = [(top[0] + L * t * math.cos(a), top[1] + L * t * math.sin(a), top[2] + up * t * 1.5 - 1.9 * t * t) for t in [i / 12 for i in range(13)]]
        d.path(rib, .014, vein)
        v, f = [], []
        for i in range(2, 13):
            for side in (-1, 1):
                w = .55 * math.sin(math.pi * min(1, .12 + i / 13)) + .08
                bx, by, bz = rib[i]; b0 = rib[i - 1]
                tip = (bx + side * w * -math.sin(a) + .22 * math.cos(a), by + side * w * math.cos(a) + .22 * math.sin(a), bz - .32 * w)
                v += [b0, (bx, by, bz), tip]; n = len(v); f.append((n - 3, n - 2, n - 1))
        d.mesh(v, f, xray(SEA, .30, .35, 1.2))

def deed(d, c, w, mat_fill, mat_line, tilt=.0, seal=RED):
    """The title: a sheet with ruled lines, a seal and a curled corner. Stands facing -y."""
    h = w * 1.35
    f = lambda u, v: (c[0] + (u - .5) * w, c[1] + tilt * (v - .5) * h + .06 * w * math.sin(u * 3.1 + v * 2), c[2] + (v - .5) * h)
    n = 24
    vs = [f(i / n, j / n) for j in range(n + 1) for i in range(n + 1)]
    d.mesh(vs, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], mat_fill, True)
    e = [f(i / n, 0) for i in range(n)] + [f(1, j / n) for j in range(n)] + [f(1 - i / n, 1) for i in range(n)] + [f(0, 1 - j / n) for j in range(n)]
    d.path(e, .012 * w, mat_line, True)
    def rule(v, a, b, r): d.path([(q[0], q[1] - .012 * w, q[2]) for q in (f(a + (b - a) * i / 12, v) for i in range(13))], r * w, mat_line)
    rule(.86, .24, .76, .020)
    for k, v in enumerate([.74, .67, .60, .53, .46, .39]): rule(v, .12, .88 if k % 3 < 2 else .6, .006)
    rule(.17, .12, .46, .006)
    s = f(.74, .19)
    for r in (.10, .075): d.ring((s[0], s[1] - .03 * w, s[2]), r * w, .009 * w, line(seal, .95, 1.4))
    d.ball((s[0], s[1] - .03 * w, s[2]), .045 * w, xray(seal, .35, .6, 1.5, 1.4))

def house(d, owned=True, plot=True, full=True, pool=True):
    """A two-storey beach villa, 12 x 8 m, on an 18 x 14 m plot. The sea is on the -y side."""
    glass, wall = xray(PALE, .006, .05, 2), xray(BLUE, .016, .10, 2)
    slab, edge, thin = xray(BLUE, .055, .16, 2), line(PALE, .80, .95), line(BLUE, .50)
    bone, soft = xray(PALE, .05, .62, 1.7, 1.0), xray(AMBER, .10, .85, 1.6, .95)
    water, power = line(SEA, .95, 1.5), line(CREAM, .95, 1.5)
    X, Y = 6, 4
    d.box((-X, -Y, -.3), (X, Y, 0), slab, edge, .03)                                 # ground slab
    d.box((-X - .4, -Y - 1.2, 3.0), (X + .4, Y + .2, 3.3), slab, edge, .03)          # first floor, with a balcony to the sea
    d.box((-X - .5, -Y - .6, 6.2), (2.9, Y + .4, 6.45), slab, edge, .03)             # roof of the upper floor
    for x in (-X + .2, -2, 2.2, X - .2):                                             # the skeleton
        for y in (-Y + .2, Y - .2):
            d.path([(x, y, -2.6 if plot else -.3), (x, y, 3)], .13, bone)
            if x < 2.5: d.path([(x, y, 3.3), (x, y, 6.2)], .11, bone)
            if plot: d.soft((x - .55, y - .55, -2.9), (x + .55, y + .55, -2.5), bone, .1)
    for y in (-Y + .2, Y - .2):
        d.path([(-X + .2, y, -.15), (X - .2, y, -.15)], .07, bone)
    for x0, x1, z0, z1, n in ((-X, X, 0, 3, 8), (-X, 2.5, 3.3, 6.2, 6)):             # glass to the sea, walls behind
        d.box((x0, -Y, z0), (x1, -Y + .06, z1), glass)
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n; d.path([(x, -Y, z0), (x, -Y, z1)], .022, edge)
        d.path([(x0, -Y, z0 + .95 * (z1 - z0)), (x1, -Y, z0 + .95 * (z1 - z0))], .014, thin)
        d.box((x0, Y - .2, z0), (x1, Y, z1), wall, thin, .018)
        d.box((x0, -Y, z0), (x0 + .2, Y, z1), wall, thin, .018)
        d.box((x1 - .2, -Y, z0), (x1, Y, z1), wall, thin, .018)
        for k in range(1, 9):                                                        # courses in the side wall
            z = z0 + (z1 - z0) * k / 9; d.path([(x1, -Y, z), (x1, Y, z)], .007, thin)
    d.box((-1.9, -1, 0), (-1.8, Y, 3), wall, thin, .014); d.box((-2.2, -2, 3.3), (-2.1, Y, 6.2), wall, thin, .014)
    for x in [-X - .3 + i * (2 * X + .6) / 22 for i in range(23)]:                   # balcony rail
        d.path([(x, -Y - 1.1, 3.3), (x, -Y - 1.1, 4.2)], .010, thin)
    d.path([(-X - .3, -Y - 1.1, 4.2), (X + .3, -Y - 1.1, 4.2)], .028, edge)
    for i in range(14):                                                              # stairs
        d.box((-1.4 + i * .26, 2.2, i * .22), (-1.14 + i * .26, 3.5, i * .22 + .2), xray(BLUE, .03, .2, 2), thin, .010)
    d.soft((3.2, -2.9, .15), (5.4, -2.0, .55), soft); d.soft((3.2, -2.1, .5), (5.4, -1.8, 1.1), soft)          # sofa
    d.soft((3.8, -3.6, .35), (4.9, -3.15, .45), soft, .05)
    d.soft((-5.3, .2, .0), (-2.5, 1.1, .95), soft, .06); d.soft((-5.6, 2.9, .0), (-2.4, 3.6, 2.2), soft, .06)  # kitchen
    for x in (-4.8, -3.9, -3.0): d.lathe([(.02, .62), (.2, .66), (.2, .72), (.02, .74)], (x, -.2, 0), "z", soft, 24); d.path([(x, -.2, 0), (x, -.2, .62)], .025, soft)
    d.soft((-5.2, -2.6, 3.5), (-3.0, .2, 3.95), soft, .15); d.soft((-5.2, -.3, 3.9), (-4.2, .1, 4.1), soft); d.soft((-4.0, -.3, 3.9), (-3.0, .1, 4.1), soft)
    d.soft((-5.3, .2, 3.4), (-2.9, .35, 4.7), soft, .06)
    d.soft((.2, 1.6, 3.35), (1.9, 2.5, 3.95), soft, .25)                             # bath
    # the circulation: water rises and branches, power runs to every lamp
    d.path([(-1.6, 3.7, -1.6 if plot else 0), (-1.6, 3.7, 5.6)], .045, water)
    for pts in ([(-1.6, 3.7, .5), (-5.4, 3.7, .5), (-5.4, 3.0, .5), (-5.4, 3.0, 1.0)], [(-1.6, 3.7, 3.6), (1.0, 3.7, 3.6), (1.0, 2.6, 3.6), (1.0, 2.6, 4.0)], [(-1.6, 3.7, 5.6), (1.6, 3.7, 5.6), (1.6, 2.2, 5.6)]): d.path(pts, .032, water)
    d.path([(5.7, 3.6, -.9 if plot else 0), (5.7, 3.6, 2.85)], .03, power)
    for z, xs in ((2.85, (-4, 0, 4.3)), (6.05, (-4, .6))):
        d.path([(5.7 if z < 3 else 2.2, 3.6, 2.85), (2.2, 3.6, 2.85)] if z > 3 else [(5.7, 3.6, z), (5.7, -1, z)], .018, power)
        if z > 3: d.path([(2.2, 3.6, 2.85), (2.2, 3.6, z), (2.2, -1, z)], .018, power)
        d.path([(5.7 if z < 3 else 2.2, -1, z), (xs[0], -1, z)], .018, power)
        for x in xs:
            d.path([(x, -1, z), (x, -1, z - .55)], .010, power); d.ball((x, -1, z - .66), .13, xray(CREAM, .85, .15, 1, 3.2))
    if pool: d.box((-4.6, -Y - 5.1, -1.5), (3.2, -Y - 2.2, -.12), xray(SEA, .05, .1, 2), line(SEA, .9, 1.1), .025)                # pool
    if pool: d.sheet(-4.6, -Y - 5.1, 3.2, -Y - 2.2, lambda x, y: -.28 + .05 * math.sin(2.1 * x + 1.3 * y) * math.sin(2.7 * y - x), xray(SEA, .18, .9, 1.6, 1.2), 60, 26)
    if not full: return
    palm(d, 7.2, -5.6, 0, 6.4, 1.0, 1); palm(d, -7.6, -4.2, 0, 5.2, -.9, 2); palm(d, 7.6, 1.5, 0, 7.4, .7, 3)
    if not plot: return
    # the land underneath: this is what the title is about
    col = CREAM if owned else RED
    G = (-9, -10, 9, 6)
    d.sheet(*G, lambda x, y: -.12 + .04 * math.sin(x * 1.2) * math.cos(y), xray(CREAM if owned else DEEP, .035 if owned else .10, .10, 2, 1.0))
    for k, z in enumerate((-1.3, -2.3, -3.4)):
        d.sheet(*G, lambda x, y, z=z, k=k: z + .22 * math.sin(.55 * x + k * 2) * math.cos(.5 * y + k), xray(col if owned else DEEP, .075 if owned else .07, .30 if owned else .5, 2.2, 1.0 if owned else .6))
    d.box((G[0], G[1], -4.2), (G[2], G[3], -.1), xray(col, .035 if owned else .010, 0, 1), line(col, .95, 1.3 if owned else 1.1), .05 if owned else .035)
    if not owned:                                                                    # hatching: not yours
        t = -24
        while t < 20:
            a, b = max(G[0], t), min(G[2], t + 4.1)
            if b > a: d.path([(a, G[1], -4.2 + (a - t)), (b, G[1], -4.2 + (b - t))], .016, line(RED, .75))
            a, b = max(G[1], t), min(G[3], t + 4.1)
            if b > a: d.path([(G[2], a, -4.2 + (a - t)), (G[2], b, -4.2 + (b - t))], .016, line(RED, .75))
            t += .9

# ---------- cameras and shots ----------
def camera(target, dist, az, el, lens=None, ortho=None, shift=(0, 0), fstop=None):
    cd = bpy.data.cameras.new("cam"); ob = bpy.data.objects.new("cam", cd); scene.collection.objects.link(ob); scene.camera = ob
    az, el = math.radians(az), math.radians(el); t = Vector(target)
    ob.location = t + dist * Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    ob.rotation_euler = (t - ob.location).to_track_quat("-Z", "Y").to_euler()
    cd.clip_end = 2000
    if ortho: cd.type = "ORTHO"; cd.ortho_scale = ortho
    else: cd.lens = lens
    cd.shift_x, cd.shift_y = shift
    if fstop: cd.dof.use_dof = True; cd.dof.focus_distance = dist; cd.dof.aperture_fstop = fstop
    return ob

anchors = {}
def mark(name, co): anchors[name] = Vector(co)

if SHOT == "hook":
    a, b = Pen((0, 0, 11.6)), Pen((0, 0, -10.4))
    house(a, True); house(b, False); a.done(); b.done()
    for z, mine in ((11.6, True), (-10.4, False)):                                   # the title, and the gap where it should be
        e = Pen((-6.9, -10.6, z + 2.6), 1.15, math.radians(24))
        if mine: deed(e, (0, 0, 0), 2.5, xray(CREAM, .50, .4, 1.5, 1.05), line("#7A4A1E", 1, .9)); e.path([(-1.25, 0, -1.7), (1.25, 0, -1.7), (1.25, 0, 1.7), (-1.25, 0, 1.7)], .035, line(CREAM, 1, 1.8), True)
        else:
            c = [(-1.25, -1.69), (1.25, -1.69), (1.25, 1.69), (-1.25, 1.69)]
            for (x0, z0), (x1, z1) in zip(c, c[1:] + c[:1]):
                n = 7 if x0 != x1 else 9
                for i in range(n): e.path([(x0 + (x1 - x0) * (i + q) / n, 0, z0 + (z1 - z0) * (i + q) / n) for q in (.15, .75)], .045, line(RED, 1, 1.7))
        e.done()
    camera((0, -2, 4.3), 200, 33, 21, ortho=53)
    mark("top", (-9, -10, 11.6 - 4.2)); mark("bottom", (-9, -10, -10.4 - 4.2))
elif SHOT == "house":
    d = Pen(); house(d, False); d.done()
    camera((.2, -2.6, 1.9), 52, 38, 19, lens=58, fstop=.5)
    mark("plot", (9, -10, -2.4))
elif SHOT == "strip":
    data = json.load(open("strip.json"))
    def land(polys, z, h, mat, ed, r):
        d = Pen()
        for rings in polys:
            cu = bpy.data.curves.new("s", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = h / 2
            for ring in rings:
                sp = cu.splines.new("POLY"); sp.points.add(len(ring) - 1); sp.use_cyclic_u = True
                for q, (x, y) in zip(sp.points, ring): q.co = (x, y, 0, 1)
                d.path([(x, y, z + h) for x, y in ring], r, ed, True)
                if h > .2: d.path([(x, y, z) for x, y in ring], r * .5, ed, True)
            if mat: cu.materials.append(mat)
            ob = bpy.data.objects.new("s", cu); ob.location.z = z + h / 2
            if mat: scene.collection.objects.link(ob)
        d.done()
    land(data["others"], 0, .05, xray(DEEP, .22, 0, 1, .8), line(BLUE, .6, .8), .018)
    land(data["inner"], 0, .35, xray(CREAM, .13, .5, 2, 1.0), line(CREAM, .9, 1.1), .022)
    land(data["strip"], 0, 1.5, xray(RED, .20, .55, 1.6, 1.15), line(RED, 1, 1.9), .032)
    g = Pen()
    for i in range(-30, 31):
        g.path([(i * 2, -60, -.02), (i * 2, 60, -.02)], .010, line(BLUE, .22)); g.path([(-60, i * 2, -.02), (60, i * 2, -.02)], .010, line(BLUE, .22))
    g.done()
    camera((.6, -.4, 0), 78, -14, 42, lens=69)
    mark("coast", (-3.1, -4.6, 1.5)); mark("border", (-2.0, 6.5, 1.5)); mark("inland", (-1.0, 0.2, .35))
elif SHOT == "vault":
    d = Pen()
    steel, rim, thin = xray(PALE, .035, .60, 1.9, 1.0), line(PALE, .85, 1.0), line(BLUE, .6)
    d.lathe([(3.1, 0), (3.1, 5.2)], (0, 0, 0), "y", xray(BLUE, .02, .35, 2)); d.lathe([(3.5, -.1), (3.5, .7)], (0, 0, 0), "y", steel)
    for y in (0, .7, 1.8, 2.9, 4.0, 5.2): d.ring((0, y, 0), 3.1, .022, thin)
    for rr in (3.1, 3.3, 3.5): d.ring((0, -.1, 0), rr, .03, rim)
    d.lathe([(0.01, 5.2), (3.1, 5.2)], (0, 0, 0), "y", xray(DEEP, .35, 0, 1, .9))
    for k in range(28):
        a = 2 * math.pi * k / 28; d.ball((3.3 * math.cos(a), -.12, 3.3 * math.sin(a)), .075, steel)
    for k in range(5):                                                               # deposit boxes on the back wall
        for j in range(5):
            x, z = -1.9 + j * .76, -1.9 + k * .76
            d.box((x, 5.0, z), (x + .68, 5.18, z + .68), xray(BLUE, .10, .2, 2), thin, .010); d.ball((x + .34, 4.97, z + .34), .05, steel)
    deed(d, (0, 1.3, .12), 2.35, xray(CREAM, .42, .5, 1.4, 1.15), line("#7A4A1E", 1, .9), .05)
    e = Pen((3.55, -.1, 0), 1, math.radians(-128))                                   # the door, swung open
    e.lathe([(.01, 0), (2.95, 0), (3.05, .12), (3.05, .75), (2.75, .85), (2.75, 1.15), (.01, 1.15)], (3.1, 0, 0), "y", steel)
    for y, rr in ((0, 2.95), (.12, 3.05), (.75, 3.05), (1.15, 2.75), (1.15, 1.9), (0, 1.5)): e.ring((3.1, y, 0), rr, .026, rim)
    for k in range(12):
        a = 2 * math.pi * k / 12
        e.path([(3.1 + 1.0 * math.cos(a), .95, math.sin(a)), (3.1 + 3.3 * math.cos(a), .95, 3.3 * math.sin(a))], .10, steel)
    for k in range(5):
        a = 2 * math.pi * k / 5; e.path([(3.1, -.5, 0), (3.1 + 1.15 * math.cos(a), -.5, 1.15 * math.sin(a))], .07, steel)
    e.ring((3.1, -.5, 0), 1.15, .08, steel); e.ball((3.1, -.5, 0), .26, steel); e.done()
    k = Pen((.4, -4.2, -5.0), 1.45, math.radians(18))                              # your key, outside
    km, kl = xray(CREAM, .22, .9, 1.3, 1.3), line(CREAM, 1, 1.7)
    k.ring((0, 0, 0), .62, .13, km, "y"); k.ring((0, 0, 0), .62, .02, kl, "y"); k.path([(.72, 0, 0), (3.0, 0, 0)], .11, km)
    for x, h in ((2.25, .5), (2.5, .36), (2.75, .56)): k.soft((x - .09, -.08, -h), (x + .09, .08, 0), km, .03)
    k.ring((.95, 0, 0), .05, .14, km, "y", 24); k.done(); d.done()
    camera((1.75, 0, -.6), 37, -14, 9, lens=56)
    mark("deed", (0, 1.3, 1.6)); mark("key", (.6, -4.2, -5.2))
elif SHOT == "whatif":
    # one block = US$5,000. Portugal 7.5% + 0.8%; Los Cabos 3%; Sydney 9% + duty + application fee; US 15% withheld at sale
    rows = [("cabos", 3.0, PALE), ("lisbon", 8.3, PALE), ("sydney", 14.78, PALE), ("usa", 15.0, RED)]
    for i, (name, n, col) in enumerate(rows):
        z = 10.2 - i * 6.9
        d = Pen((-5.6, 0, z), .40, math.radians(-8)); house(d, True, plot=False, full=False, pool=False); palm(d, 7.4, -3, -.3, 6.2, .9, i); palm(d, -7.2, -1.5, -.3, 5.0, -.8, i + 9); d.done()
        b = Pen((0, 0, z))
        b.path([(-9.4, -2.6, -.16), (9.6, -2.6, -.16)], .014, line(BLUE, .7))
        c = CREAM if col == PALE else RED
        for k in range(15):
            x = -.7 + k * .66; part = max(0, min(1, n - k))
            b.box((x, -1.4, 0), (x + .5, -.5, 1.5), xray(DEEP, .10, .1, 2), line(BLUE, .45), .010)
            if part > .02: b.box((x, -1.4, 0), (x + .5 * part, -.5, 1.5), xray(c, .30, .25, 1.4, 1.0), line(c, 1, 1.5), .022)
        b.done(); mark(name, (-.7, -1.4, z + 1.5)); mark(name + "_h", (-9.2, -2.6, z - .16))
    camera((0, 0, 2.7), 200, 9, 11, ortho=38.5)

# ---------- render ----------
w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND") if any(n.type == "BACKGROUND" for n in w.node_tree.nodes) else None
if bg: bg.inputs[0].default_value = (0, 0, 0, 1); bg.inputs[1].default_value = 0
r = scene.render
r.engine = "CYCLES"
c = scene.cycles
c.device, c.samples, c.use_adaptive_sampling = "CPU", 72, True
c.max_bounces, c.transparent_max_bounces = 0, 96
c.use_denoising = False
r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100
r.filter_size = 1.3
scene.view_settings.view_transform = "Standard"
r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGB"; r.image_settings.color_depth = "16"
r.filepath = os.path.abspath(os.path.join(OUT, "raw.png"))
bpy.context.view_layer.update()
px = {}
for k, v in anchors.items():
    q = world_to_camera_view(scene, scene.camera, v); px[k] = [round(q.x * W), round((1 - q.y) * H)]
json.dump(px, open(os.path.join(OUT, "anchors.json"), "w"))
bpy.ops.render.render(write_still=True)
print("drawn", SHOT, px)
